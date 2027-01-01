import { color, seats, toss } from "./src/lottery.ts";
import { randomBytes, randomInt } from "node:crypto";
import { act, create, expire } from "./src/match.ts";
import { parseAction, publicState } from "./src/validate.ts";
import type { Match, Side } from "./src/types.ts";
type Room = {
  state: Match;
  revision?: string;
  version: number;
  seats: { level?: number; name: string; token: string; last: number }[];
};
type Store = {
  get: (k: string) => Promise<unknown>;
  set: (k: string, v: unknown, opt: { ttl: number }) => Promise<void>;
};
type Request = {
  level?: number;
  name: string;
  code: string;
  token: string;
  revision?: string;
  version: number;
  action?: object;
  beat?: boolean;
};
const locks = new Map<string, Promise<unknown>>();
const bad = (error: string) => ({ error, fatal: true });
export async function exchange(cache: Store, input: Request): Promise<any> {
  if (
    !input ||
    typeof input.name !== "string" ||
    typeof input.token !== "string" ||
    typeof input.code !== "string" ||
    (input.code && !/^[A-Z0-9]{6}$/.test(input.code))
  )
    return bad("Проверьте код комнаты");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code =
    input.code ||
    Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(
      "",
    );
  async function work() {
    const key = "arcane3:" + code;
    const snapshot = (v: number) => key + ":v:" + v;
    const read = async (k: string) => (await cache.get(k)) as Room | null;
    let r = await read(key);
    // The mutable head can lag behind a just-written snapshot on another instance.
    if (input.code) {
      const stale = () =>
        !r ||
        input.version > r.version ||
        (input.token &&
          r.seats.length === 1 &&
          input.token !== r.seats[0].token);
      for (const delay of [0, 175, 450, 900]) {
        if (delay && !stale()) break;
        if (delay) await new Promise((done) => setTimeout(done, delay));
        const current = r?.version ?? 0;
        const latest = await read(
          snapshot(
            Math.max(
              current,
              Number.isSafeInteger(input.version) ? input.version : 0,
            ),
          ),
        );
        if (
          latest &&
          (!r ||
            latest.version > r.version ||
            (latest.version === r.version &&
              latest.seats.length > r.seats.length))
        )
          r = latest;
        if (stale()) {
          const retry = await read(key);
          if (retry && (!r || retry.version >= r.version)) r = retry;
        }
      }
      if (r && input.version > r.version) throw Error("snapshot pending");
      if (
        r &&
        (input.action ||
          !input.token ||
          r.state.phase === "play" ||
          input.version === r.version)
      ) {
        for (let step = 0; step < 4; step++) {
          const ahead = await read(snapshot(r.version + 1));
          if (!ahead) break;
          if (step === 3 && (await read(snapshot(ahead.version + 1))))
            throw Error("head pending");
          r = ahead;
        }
      }
    }
    if (!input.code) {
      if (r) return bad("Повторите создание комнаты");
      r = { state: toss(create()), version: 0, seats: [] };
    }
    if (!r) return bad("Комната не найдена или срок хранения истёк");
    let i = r.seats.findIndex((s) => s.token === input.token);
    let save = false,
      error = "";
    if (i < 0) {
      if (input.token || r.seats.length >= 2 || input.action)
        return bad("Комната занята или ключ входа неверен");
      i = r.seats.length;
      r.seats.push({
        name: input.name.trim().slice(0, 24) || "Игрок " + (i + 1),
        token: randomBytes(24).toString("hex"),
        last: -1,
      });
      save = true;
    }
    const seat = r.seats[i];
    if (
      Number.isSafeInteger(input.level) &&
      input.level! > 0 &&
      input.level! <= 99999 &&
      input.level !== seat.level
    ) {
      seat.level = input.level;
      save = true;
    }
    const initial = r.state;
    const expired = expire(initial);
    const conflict =
      input.version === r.version &&
      input.revision !== undefined &&
      input.revision !== r.revision;
    if (expired !== r.state) {
      r.state = expired;
      r.version++;
      for (const s of r.seats) s.last = r.version;
      save = true;
    } else if (input.action) {
      const a = input.action as Record<string, unknown>;
      const rebase =
        r.state.phase === "shop" &&
        ["buy", "ready"].includes(String(a.type)) &&
        input.version >= 0 &&
        input.version > seat.last &&
        input.version < r.version;
      if (conflict || (input.version !== r.version && !rebase))
        error = "Позиция изменилась. Повторите действие.";
      else
        try {
          const prev = r.state.phase;
          r.state = act(r.state, color(r.state, i), parseAction(a));
          seat.last = ++r.version;
          if (prev !== r.state.phase)
            for (const s of r.seats) s.last = r.version;
          save = true;
        } catch (e) {
          error = (e as Error).message || "Недопустимое действие";
        }
    }
    // Joining changes presence but does not invalidate pending moves.
    if (save && (!r.revision || input.action || expired !== initial))
      r.revision = randomBytes(12).toString("hex");
    const pulse = key + ":seat:";
    const [, , other] = await Promise.all([
      save
        ? cache
            .set(snapshot(r.version), r, { ttl: 300 })
            .then(() => cache.set(key, r!, { ttl: 86400 }))
        : null,
      input.beat || save || input.version === -1
        ? cache.set(pulse + i, Date.now(), { ttl: 60 })
        : null,
      cache.get(pulse + (1 - i)),
    ]);
    const online = [false, false];
    online[i] = true;
    online[1 - i] = Date.now() - Number(other) < 25000;
    const state =
      input.version === r.version && !conflict
        ? undefined
        : publicState(r.state, color(r.state, i));
    return {
      code,
      now: Date.now(),
      revision: r.revision,
      side: color(r.state, i),
      token: seat.token,
      levels: seats(r.state, [r.seats[0].level || 1, r.seats[1]?.level || 1]),
      names: seats(r.state, [r.seats[0].name, r.seats[1]?.name || ""]),
      online: seats(r.state, online),
      version: r.version,
      state,
      error,
    };
  }
  const task = (locks.get(code) || Promise.resolve()).then(work, work);
  locks.set(code, task);
  try {
    return await task;
  } finally {
    if (locks.get(code) === task) locks.delete(code);
  }
}

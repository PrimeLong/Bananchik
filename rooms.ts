import { randomBytes, randomInt } from "node:crypto";
import { act, create } from "./src/match.ts";
import { parseAction } from "./src/validate.ts";
import type { Match, Side } from "./src/types.ts";
type Room = {
  state: Match;
  version: number;
  seats: { name: string; token: string; last: number }[];
};
type Store = {
  get: (k: string) => Promise<unknown>;
  set: (k: string, v: unknown, opt: { ttl: number }) => Promise<void>;
};
type Request = {
  name: string;
  code: string;
  token: string;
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
    let r = (await cache.get(key)) as Room | null;
    if (!input.code) {
      if (r) return bad("Повторите создание комнаты");
      r = { state: create(), version: 0, seats: [] };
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
    if (input.action) {
      const a = input.action as Record<string, unknown>;
      const rebase =
        r.state.phase === "shop" &&
        ["buy", "ready"].includes(String(a.type)) &&
        input.version >= 0 &&
        input.version > seat.last &&
        input.version < r.version;
      if (input.version !== r.version && !rebase)
        error = "Позиция изменилась. Повторите действие.";
      else
        try {
          const prev = r.state.phase;
          r.state = act(r.state, i as Side, parseAction(a));
          seat.last = ++r.version;
          if (prev !== r.state.phase)
            for (const s of r.seats) s.last = r.version;
          save = true;
        } catch (e) {
          error = (e as Error).message || "Недопустимое действие";
        }
    }
    const pulse = key + ":seat:";
    const [, , other] = await Promise.all([
      save ? cache.set(key, r, { ttl: 86400 }) : null,
      input.beat || save || input.version === -1
        ? cache.set(pulse + i, Date.now(), { ttl: 60 })
        : null,
      cache.get(pulse + (1 - i)),
    ]);
    const online = [false, false];
    online[i] = true;
    online[1 - i] = Date.now() - Number(other) < 25000;
    const state =
      input.version === r.version
        ? undefined
        : {
            ...r.state,
            players: r.state.players.map((p, j) =>
              i === j ? p : { ...p, hand: p.hand.map(() => -1) },
            ),
          };
    return {
      code,
      side: i,
      token: seat.token,
      names: [r.seats[0].name, r.seats[1]?.name || ""],
      online,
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

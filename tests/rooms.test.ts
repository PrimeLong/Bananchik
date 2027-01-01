import { test } from "node:test";
import assert from "node:assert/strict";
import { exchange } from "../rooms.ts";
test("Vercel rooms: two seats, private hand, contested writes, legal moves and resume", async (t) => {
  const map = new Map();
  const store = {
    get: async (k: string) => structuredClone(map.get(k)),
    set: async (k: string, v: unknown) => {
      map.set(k, structuredClone(v));
    },
  };
  const request = (
    code: string,
    token: string,
    version = -1,
    action?: object,
  ) => exchange(store, { name: "Test", code, token, version, action });
  const first = await request("", ""),
    second = await request(first.code, "");
  const [a, b] = first.side ? [second, first] : [first, second];
  assert.equal(b.side, 1);
  assert.ok((await request(a.code, "")).fatal);
  const call = (side: number, v: number, type: string, extra = {}) =>
    request(a.code, side ? b.token : a.token, v, { type, ...extra });
  const conflict = await exchange(store, {
    code: a.code,
    name: "Test",
    token: a.token,
    version: 0,
    revision: "other",
    action: { type: "buy" },
  });
  assert.ok(conflict.error);
  assert.equal(conflict.state.players[0].hand.length, 0);
  assert.equal(conflict.revision, a.revision);
  const results = await Promise.all([call(0, 0, "buy"), call(0, 0, "buy")]);
  assert.equal(results.filter((r) => r.error).length, 1);
  assert.deepEqual(
    (await request(a.code, b.token)).state.players[0].hand,
    [-1],
  );
  await call(0, 1, "ready");
  await call(1, 2, "ready");
  assert.ok((await call(1, 3, "move", { id: "0p4", x: 4, y: 4 })).error);
  assert.equal(
    (await call(0, 3, "move", { id: "0p4", x: 4, y: 4 })).version,
    4,
  );
  // An expired cached head must not overwrite a newer, live position.
  const key = "arcane3:" + a.code;
  const active = map.get(key);
  const stale = structuredClone(map.get(key + ":v:3"));
  stale.state.since = Date.now() - 86400000;
  map.set(key, stale);
  const recovered = await request(a.code, b.token, 3);
  assert.equal(recovered.state.pos.turn, 1);
  assert.equal(recovered.state.phase, "play");
  map.set(key, active);
  const peer = await request(a.code, b.token);
  assert.equal(peer.state.pos.turn, 1);
  assert.ok(!("undo" in peer.state));
  assert.equal(peer.state.canUndo, true);
  assert.ok(Number.isFinite(peer.now));
  assert.ok((await call(1, 4, "tick")).error);
  await call(0, 4, "request");
  const declined = await call(1, 5, "decline");
  assert.equal(declined.state.request, undefined);
  const time = Date.now() + 86400000;
  t.mock.method(Date, "now", () => time);
  const end = await request(a.code, a.token, 6);
  assert.equal(end.state.phase, "end");
  assert.equal(end.state.winner, 0);
  assert.equal((await request(a.code, b.token, 7)).version, 7);
});
test("stale head must not roll back a newer purchase", async () => {
  const map = new Map<string, any>();
  const store = {
    get: async (k: string) => structuredClone(map.get(k)),
    set: async (k: string, v: unknown) => {
      map.set(k, structuredClone(v));
    },
  };
  const first = await exchange(store, {
    code: "",
    name: "A",
    version: -1,
    token: "",
  });
  const { token, code } = first;
  const key = "arcane3:" + code;
  const old = map.get(key);
  const buy = { code, token, name: "A", version: 0, action: { type: "buy" } };
  await exchange(store, buy);
  map.set(key, old);
  const duplicate = await exchange(store, buy);
  assert.ok(duplicate.error);
  const next = await exchange(store, { ...buy, version: 1 });
  assert.equal(next.version, 2);
  assert.equal(next.state.players[first.side].hand.length, 2);
});
test("Network duel hides faces and prizes, exposes levels and resumes play", async () => {
  const data = new Map();
  const store = {
    get: async (k: string) => structuredClone(data.get(k)),
    set: async (k: string, v: unknown) => {
      data.set(k, structuredClone(v));
    },
  };
  const call = (
    code = "",
    token = "",
    version = -1,
    action?: object,
    level = 7,
  ) => exchange(store, { name: "Player", code, token, version, action, level });
  const a = await call(),
    b = await call(a.code, "", -1, undefined, 12);
  assert.deepEqual(b.levels, a.side ? [12, 7] : [7, 12]);
  const m = data.get("arcane3:" + a.code).state;
  m.phase = "play";
  m.players[a.side].hand = [29];
  m.since = Date.now();
  m.clock = [600000, 600000];
  const start = await call(a.code, a.token, 0, { type: "card", index: 0 });
  assert.ok(start.state.duel);
  const view = await call(a.code, b.token, -1, undefined, 12);
  assert.deepEqual(view.state.duel.hands[a.side], Array(6).fill(-1));
  assert.equal(view.state.duel.trump, start.state.duel.trump);
  const loss = await call(a.code, b.token, 1, { type: "yield" }, 12);
  assert.deepEqual(loss.state.prize.choices, []);
  const prize = (await call(a.code, a.token)).state.prize.choices;
  assert.equal(prize.length, 3);
  const win = await call(a.code, a.token, 2, {
    type: "claim",
    index: prize[1],
  });
  assert.equal(win.state.players[a.side].hand.at(-1), prize[1]);
  assert.ok(win.state.since);
});

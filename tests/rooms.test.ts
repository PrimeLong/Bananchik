import { test } from "node:test";
import assert from "node:assert/strict";
import { exchange } from "../rooms.ts";
test("Vercel rooms: two seats, private hand, contested writes, legal moves and resume", async () => {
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
  const a = await request("", ""),
    b = await request(a.code, "");
  assert.equal(b.side, 1);
  assert.ok((await request(a.code, "")).fatal);
  const call = (side: number, v: number, type: string, extra = {}) =>
    request(a.code, side ? b.token : a.token, v, { type, ...extra });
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
  assert.equal((await request(a.code, b.token)).state.pos.turn, 1);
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
  assert.equal(next.state.players[0].hand.length, 2);
});

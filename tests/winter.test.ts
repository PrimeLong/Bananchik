import { test } from "node:test";
import assert from "node:assert/strict";
import { create, act, expire } from "../src/match.ts";
import { publicState } from "../src/validate.ts";
import { snow, ice, locked } from "../src/winter.ts";
import { legalMoves } from "../src/engine.ts";
import { rank } from "../src/rank.ts";
const start = () => {
  const m = create();
  m.phase = "play";
  return m;
};
const card = { type: "card" as const, index: 0 };
test("snow then symmetrical ice, wall and permanent warmth", () => {
  const m = start();
  m.players[0].hand = [31, 11, 4];
  const n = act(m, 0, card);
  const p = n.pos;
  assert.throws(() => act(n, 0, card));
  assert.equal(ice(p, 3, 3), true);
  assert.ok(!legalMoves(p, "0p3").some((a) => a.y === 4));
  for (let i = 0; i < 4; i++) snow(p);
  assert.deepEqual(p.ice, []);
  snow(p);
  assert.deepEqual(p.ice, [0, 63]);
  assert.equal(legalMoves(p, "0r7").length, 0);
  assert.equal(locked(p, 1, 0), false);
  for (let i = 0; i < 30; i++) snow(p);
  assert.equal(locked(p, 1, 0), true);
  assert.equal(p.ice?.length, 48);
  assert.ok(!ice(p, 2, 2));
});
test("secret succession survives fool's mate", () => {
  let m = create();
  m.players[0].hand = [32];
  m = act(m, 0, { ...card, id: "0p0" });
  const v = publicState(m, 1).pos.pieces.find((f) => f.id === "0p0")!;
  assert.ok(v.enhanced);
  assert.deepEqual(v.mods, []);
  m.phase = "play";
  for (const [id, x, y] of [
    ["0p5", 5, 5],
    ["1p4", 4, 3],
    ["0p6", 6, 4],
    ["1q3", 7, 4],
  ] as const)
    m = act(m, m.pos.turn, { type: "move", id, x, y });
  assert.equal(m.phase, "play");
  assert.equal(m.pos.pieces.find((f) => f.id === "0p0")!.t, "k");
  assert.equal(m.pos.pieces.filter((f) => f.t === "k").length, 2);
});
test("fog excludes distant pieces on both clients", () => {
  let m = start();
  m.players[0].hand = [33];
  m = act(m, 0, card);
  for (const s of [0, 1]) assert.equal(publicState(m, s).pos.pieces.length, 16);
  assert.equal(m.pos.pieces.length, 32);
});
test("private capped auction, timeout, winner loses turns", () => {
  let m = start();
  m.players[0].hand = [34];
  m = act(m, 0, card);
  assert.throws(() => act(m, 0, { type: "bid", index: 4 }));
  m = act(m, 0, { type: "bid", index: 2 });
  assert.equal(publicState(m, 1).auction!.bids[0], null);
  m = expire(m, m.auction!.until);
  assert.equal(m.players[0].hand.length, 1);
  assert.equal(m.pos.turn, 1);
  m = act(m, 1, { type: "move", id: "1p0", x: 0, y: 2 });
  assert.equal(m.pos.turn, 1);
  assert.equal(m.skips, undefined);
});
test("level thresholds", () => {
  assert.equal(rank(99).level, 1);
  assert.equal(rank(100).need, 120);
  assert.equal(rank(220).level, 3);
});

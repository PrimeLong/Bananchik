import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMove, check, key, legalMoves, outcome } from "../src/engine.ts";
import { advance } from "../src/events.ts";
import { create } from "../src/match.ts";
import type { Piece, Side } from "../src/types.ts";
const piece = (t: string, x: number, y: number, s: Side = 0): Piece => ({
  t,
  x,
  y,
  s,
  id: t + x + y,
  mods: [],
});
function game(...pieces: Piece[]) {
  const m = create();
  m.ply = 1;
  m.pos.pieces = [piece("k", 0, 7), piece("k", 7, 0, 1), ...pieces];
  return m;
}
test("Astral ascends in place and flies over ground and voids, landing on capture", () => {
  const p = game(piece("a", 2, 4), piece("p", 3, 4), piece("r", 6, 4, 1)).pos;
  p.holes = [36];
  assert.ok(legalMoves(p, "a24").some((a) => a.x === 4 && a.y === 2));
  assert.throws(() => applyMove(p, { id: "a24", x: 6, y: 4 }));
  const sky = applyMove(p, { id: "a24", x: 2, y: 4 });
  assert.equal(sky.turn, 1);
  assert.ok(sky.pieces.find((a) => a.id === "a24")?.high);
  sky.turn = 0;
  assert.notEqual(key(p), key(sky));
  assert.throws(() => applyMove(sky, { id: "a24", x: 4, y: 4 }));
  const land = applyMove(sky, { id: "a24", x: 6, y: 4 });
  assert.equal(land.pieces.length, p.pieces.length - 1);
  assert.equal(land.pieces.find((a) => a.id === "a24")?.high, false);
});
test("airborne pieces block flight, ground pieces do not block an aerial check", () => {
  const p = game({ ...piece("a", 2, 0), high: true }, piece("b", 3, 0, 1)).pos;
  assert.ok(check(p, 1));
  p.pieces.push({ ...piece("a", 5, 0, 1), high: true });
  assert.ok(!check(p, 1));
  assert.ok(!legalMoves(p, "a20").some((a) => a.x === 6 && a.y === 0));
});
test("neutral zombies cannot be controlled or attack, both sides can take them", () => {
  for (const s of [0, 1] as const) {
    const p = game(piece("r", 4, 4, s), piece("z", 4, 2), piece("z", 1, 6)).pos;
    p.turn = s;
    assert.ok(!check(p, 0));
    assert.deepEqual(legalMoves(p, "z42"), []);
    assert.equal(applyMove(p, { id: "r44", x: 4, y: 2 }).pieces.length, 4);
  }
});
test("single infection per active zombie, no cascading infection or king loss", () => {
  const m = game(piece("z", 2, 4), piece("p", 3, 4), piece("p", 4, 4, 1));
  advance(m);
  assert.equal(m.dead.length, 1);
  assert.equal(m.pos.pieces.filter((a) => a.t === "z").length, 2);
  assert.equal(m.pos.pieces.filter((a) => a.t === "k").length, 2);
});
test("zombie cannot uncover a line of attack against either king", () => {
  const m = game(piece("r", 0, 1, 1), piece("z", 0, 5), piece("p", 3, 5));
  advance(m);
  assert.equal(check(m.pos, 0), false);
});
test("tenth ply selects one safe event without altering the round setup", () => {
  for (const random of [0, 0.4, 0.75]) {
    const m = create();
    const start = key(m.start);
    m.ply = 10;
    advance(m, () => random);
    assert.ok(m.event);
    assert.equal(key(m.start), start);
    assert.ok(!check(m.pos, 0) && !check(m.pos, 1));
    assert.ok(
      m.pos.holes?.length ||
        m.pos.pieces.some((a) => a.t === "z") ||
        m.pos.pieces.length > 32,
    );
  }
});
test("checkmate takes priority over scheduled event and zombie infection", () => {
  const m = game(piece("q", 1, 6, 1), piece("k", 2, 5, 1), piece("z", 2, 6));
  m.pos.pieces = m.pos.pieces.filter((a) => a.id !== "k70");
  m.ply = 10;
  assert.equal(outcome(m.pos, [])?.reason, "Мат");
  const before = key(m.pos);
  advance(m);
  assert.equal(key(m.pos), before);
  assert.equal(m.dead.length, 0);
});
test("events protect en passant and defer newborn pursuit until the next turn", () => {
  const m = create();
  m.pos = applyMove(m.pos, { id: "0p4", x: 4, y: 4 });
  m.ply = 10;
  advance(m, () => 0.4);
  assert.equal(m.dead.length, 0);
  assert.ok(m.pos.pieces.some((a) => a.t === "z"));
  assert.ok(!m.pos.pieces.some((a) => a.x === 4 && a.y === 5));
  assert.ok(m.pos.ep);
});
test("zombies remain lethal even when only the kings remain", () => {
  const m = game(piece("z", 3, 3));
  assert.equal(outcome(m.pos, []), null);
});
test("a zombie advances one diagonal step towards its nearest victim", () => {
  const m = game(piece("z", 3, 3), piece("p", 5, 5, 1), piece("p", 0, 1));
  advance(m);
  const z = m.pos.pieces.find((a) => a.t === "z");
  assert.deepEqual([z?.x, z?.y], [4, 4]);
  assert.equal(m.dead.length, 0);
});
test("portals allow captures, protect friendly pieces and give check", () => {
  const p = game(piece("r", 2, 2), piece("n", 6, 4, 1)).pos;
  p.portals = [26, 38];
  assert.equal(applyMove(p, { id: "r22", x: 2, y: 3 }).pieces.length, 3);
  p.pieces.at(-1)!.s = 0;
  assert.throws(() => applyMove(p, { id: "r22", x: 2, y: 3 }));
  p.portals = [26, 7];
  assert.ok(check(p, 1));
});
test("anomaly transforms a visitor but never a king", () => {
  const p = game(piece("r", 2, 2)).pos;
  p.anomaly = 26;
  assert.notEqual(
    applyMove(p, { id: "r22", x: 2, y: 3 }).pieces.at(-1)?.t,
    "r",
  );
  p.anomaly = 48;
  assert.equal(applyMove(p, { id: "k07", x: 0, y: 6 }).pieces[0].t, "k");
});
test("frequency, seeded replay and disabled events", () => {
  const m = create();
  m.ply = 3;
  m.seed = 14;
  m.config = { frequency: 3 } as any;
  const replay = structuredClone(m);
  advance(m);
  advance(replay);
  assert.ok(m.event);
  assert.deepEqual(m, replay);
  m.config!.frequency = 0;
  m.ply = 10;
  advance(m);
  assert.equal(m.event, undefined);
});
test("Zombie approaches without biting and can infect the king on its next action", () => {
  const m = game(piece("z", 2, 5), piece("r", 6, 2));
  assert.equal(advance(m), undefined);
  assert.equal(m.dead.length, 0);
  assert.equal(advance(m), undefined);
  assert.equal(m.dead.length, 0);
  assert.equal(advance(m), 0);
  assert.equal(m.dead[0].t, "k");
});

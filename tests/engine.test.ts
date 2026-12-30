import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  applyMove,
  legalMoves,
  outcome,
  key,
  check,
} from "../src/engine.ts";
import type { Position, Piece } from "../src/types.ts";

const play = (p: Position, id: string, x: number, y: number) =>
  applyMove(p, { id, x, y });
const moves = (p: Position) => p.pieces.flatMap((a) => legalMoves(p, a.id));
const has = (p: Position, id: string, x: number, y: number) =>
  legalMoves(p, id).some((a) => a.x === x && a.y === y);
const sparse = (...ids: string[]) => {
  const p = initial();
  p.pieces = p.pieces.filter((a) => a.t === "k" || ids.includes(a.id));
  return p;
};
const get = (p: Position, id: string): Piece =>
  p.pieces.find((a) => a.id === id)!;
test("opening perft depth 3, immutable moves and illegal moves", () => {
  const p = initial(),
    k = key(p);
  const children = moves(p).map((a) => applyMove(p, a));
  const grandchildren = children.flatMap((b) =>
    moves(b).map((a) => applyMove(b, a)),
  );
  assert.deepEqual(
    [
      children.length,
      grandchildren.length,
      grandchildren.reduce((n, c) => n + moves(c).length, 0),
    ],
    [20, 400, 8902],
  );
  assert.equal(key(p), k);
  assert.throws(() => play(p, "0p0", 0, 3));
  assert.throws(() => play(p, "1p0", 0, 3));
});
test("fool’s mate", () => {
  let p = play(initial(), "0p5", 5, 5);
  p = play(p, "1p4", 4, 3);
  p = play(p, "0p6", 6, 4);
  p = play(p, "1q3", 7, 4);
  assert.deepEqual(outcome(p, []), { winner: 1, reason: "Мат" });
});
test("castle both ways, never through attack or hole", () => {
  const p = sparse("0r0", "0r7", "1r7");
  assert.equal(get(play(p, "0k4", 6, 7), "0r7").x, 5);
  assert.equal(get(play(p, "0k4", 2, 7), "0r0").x, 3);
  get(p, "1r7").x = 5;
  p.holes = [57];
  assert.equal(has(p, "0k4", 6, 7), false);
  assert.equal(has(p, "0k4", 2, 7), false);
});
test("en passant removes bypassed pawn, except when pinned", () => {
  const p = sparse("0p4", "1p3", "1r7");
  get(p, "1p3").y = 4;
  const next = play(p, "0p4", 4, 4);
  assert.equal(get(play(next, "1p3", 4, 5), "0p4"), undefined);
  next.pieces.push({ ...get(p, "1r7"), id: "pin", s: 0, x: 3, y: 7 });
  get(next, "1k4").x = 3;
  assert.equal(has(next, "1p3", 4, 5), false);
});
test("promotion choice", () => {
  const p = sparse("0p0");
  get(p, "0p0").y = 1;
  assert.equal(get(play(p, "0p0", 0, 0), "0p0").t, "q");
  assert.equal(
    get(applyMove(p, { id: "0p0", x: 0, y: 0, promotion: "n" }), "0p0").t,
    "n",
  );
  assert.throws(() => applyMove(p, { id: "0p0", x: 0, y: 0, promotion: "k" }));
});
test("combined movement, modified attacks, expanded board and holes", () => {
  const p = sparse("0p0", "0b2", "0r7");
  p.w = 12;
  get(p, "0p0").mods = ["step", "side", "knight"];
  assert.ok(
    [
      [0, 3],
      [1, 6],
      [2, 5],
    ].every(([x, y]) => has(p, "0p0", x, y)),
  );
  get(p, "0b2").mods = ["super"];
  assert.ok(has(p, "0b2", 3, 5));
  assert.ok(has(p, "0b2", 2, 0));
  assert.ok(has(p, "0r7", 11, 7));
  p.holes = [7 * 12 + 9];
  assert.ok(!has(p, "0r7", 11, 7));
  get(p, "0b2").y = 1;
  assert.ok(check(p, 1));
});
test("draw conditions", () => {
  assert.equal(outcome(sparse(), [])?.winner, null);
  const p = sparse("0q3");
  assert.equal(outcome(p, [key(p), key(p), key(p)])?.winner, null);
  assert.equal(outcome({ ...p, half: 100 }, [])?.winner, null);
  Object.assign(get(p, "0k4"), { x: 2, y: 2 });
  Object.assign(get(p, "0q3"), { x: 1, y: 2 });
  get(p, "1k4").x = 0;
  p.turn = 1;
  assert.equal(outcome(p, [])?.reason, "Пат");
});
test("repeated positions ignore knight move counters but retain castling rights", () => {
  let p = initial();
  const history = [key(p)];
  for (let i = 0; i < 2; i++) {
    for (const [id, x, y] of [
      ["0n1", 2, 5],
      ["1n1", 2, 2],
      ["0n1", 1, 7],
      ["1n1", 1, 0],
    ] as const) {
      p = play(p, id, x, y);
      history.push(key(p));
    }
  }
  assert.equal(outcome(p, history)?.reason, "Троекратное повторение");
  get(p, "0r7").moved = true;
  assert.notEqual(key(p), history[0]);
});
test("triple step can be intercepted at either passed square", () => {
  const p = sparse("0p4", "1p3", "1p5");
  get(p, "0p4").mods = ["step"];
  get(p, "1p3").y = 3;
  get(p, "1p5").y = 4;
  const next = play(p, "0p4", 4, 3);
  assert.notEqual(key(next), key({ ...next, ep: undefined }));
  for (const [id, y] of [
    ["1p3", 4],
    ["1p5", 5],
  ] as const) {
    const intercepted = play(next, id, 4, y);
    assert.equal(get(intercepted, "0p4"), undefined);
    assert.equal(intercepted.ep, undefined);
  }
});

test("Only paired castling rights distinguish repetition positions", () => {
  const p = sparse("0r0");
  const k = get(p, "0k4"),
    r = get(p, "0r0");
  const both = key(p);
  k.moved = true;
  const neither = key(p);
  assert.notEqual(both, neither);
  r.moved = true;
  k.moved = false;
  assert.equal(key(p), neither);
  p.pieces = p.pieces.filter((a) => a !== r);
  const noRooks = key(p);
  k.moved = true;
  assert.equal(key(p), noRooks);
});
test("pending revival prevents insufficient material draw only", () => {
  const p = sparse();
  assert.equal(outcome(p, [], true), null);
  assert.equal(
    outcome({ ...p, half: 100 }, [], true)?.reason,
    "Правило 50 ходов",
  );
});

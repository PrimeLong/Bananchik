import test from "node:test";
import assert from "node:assert/strict";
import { create, act } from "../src/match.ts";
import { publicState } from "../src/validate.ts";
test("large expansion works in both directions", () => {
  for (const axis of ["width", "height"] as const) {
    const m = create();
    m.players[0].hand = [11];
    const p = act(m, 0, { type: "card", index: 0, axis }).pos;
    assert.deepEqual([p.w, p.h], axis === "width" ? [12, 8] : [8, 12]);
  }
});
test("red guard waves persist as normal pawns after ten owner moves", () => {
  let m = create({
    color: 0,
    frequency: 0,
    minutes: 10,
    level: 3,
    wins: 3,
    disabled: [],
    points: 0,
  });
  m.players[0].hand = [30, 30];
  for (const s of [0, 1] as const) m = act(m, s, { type: "ready" });
  m = act(m, 0, { type: "card", index: 0 });
  assert.equal(publicState(m, 1).pos.red?.left, 10);
  assert.throws(() => act(m, 0, { type: "card", index: 0 }));
  for (let i = 0; i < 19; i++) {
    const s = m.pos.turn;
    const { legalMoves } = engine;
    const moves = m.pos.pieces
      .filter((v) => v.s === s)
      .flatMap((v) => legalMoves(m.pos, v.id))
      .filter((a) => !a.capture && !a.promotion);
    const move = moves.find((a) => a.id.startsWith(s + "p")) ?? moves[0];
    m = act(m, s, { type: "move", id: move.id, x: move.x, y: move.y });
    const count = 10 - Math.ceil((i + 1) / 2);
    assert.equal(m.pos.red?.left ?? 0, count);
    assert.equal(!!m.pos.order, !s);
    if (i === 8) assert.equal(m.pos.red?.ids.length, 6);
    if ([4, 10, 16].includes(i)) assert.ok(m.pos.red?.target !== undefined);
    if ([5, 11, 17].includes(i)) assert.ok(m.pos.impact);
  }
  assert.equal(m.pos.red, undefined);
});
import * as engine from "../src/engine.ts";
test("artillery can be dodged and only takes an exposed enemy pawn", () => {
  const m = create();
  m.phase = "play";
  m.pos.red = { side: 1, left: 7, ids: [], target: 52 };
  for (const x of [0, 4]) {
    const after = act(m, 0, { type: "move", id: "0p" + x, x, y: 5 });
    assert.equal(after.pos.impact?.hit, x === 0);
    assert.equal(after.pos.impact?.origin, 4);
    assert.equal(after.dead.length, x === 0 ? 1 : 0);
    assert.equal(after.pos.red?.left, 7);
  }
});
test("reinforcements leave the route of the moving guard clear", () => {
  let m = create();
  m.players[0].hand = [30];
  m = act(m, 0, { type: "card", index: 0 });
  for (const side of [0, 1] as const)
    m = act(m, side, { type: "ready", copy: 1 });
  const id = m.pos.red!.ids[0],
    p = m.pos.pieces.find((a) => a.id === id)!;
  m = act(m, 0, { type: "move", id, x: p.x, y: p.y - 1 });
  assert.equal(m.pos.red!.ids.length, 2);
  assert.ok(!m.pos.pieces.some((a) => a.x === p.x && a.y === p.y));
});
test("artillery follows the white king on expanded boards", () => {
  let m = create();
  m.players[0].hand = [11];
  m = act(m, 0, { type: "card", index: 0, axis: "width" });
  m.phase = "play";
  m.pos.turn = 1;
  m.pos.red = { side: 0, left: 7, ids: [], target: 18 };
  const king = m.pos.pieces.find((p) => p.s === 0 && p.t === "k")!;
  const after = act(m, 1, { type: "move", id: "1p0", x: 2, y: 2 });
  assert.equal(after.pos.impact?.origin, king.y * m.pos.w + king.x);
});

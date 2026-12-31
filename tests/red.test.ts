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
test("red guard waves persist as normal pawns after ten plies", () => {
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
  for (let i = 0; i < 10; i++) {
    const s = m.pos.turn,
      x = [0, 7, 1, 6, 5][i >> 1];
    m = act(m, s, { type: "move", id: s + "p" + x, x, y: s ? 2 : 5 });
    assert.equal(
      m.pos.pieces.length,
      33 + Math.min(2, Math.floor((i + 1) / 2)),
    );
    assert.equal(m.pos.red?.left ?? 0, 9 - i);
  }
  assert.equal(m.pos.red, undefined);
});

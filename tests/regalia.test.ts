import test from "node:test";
import assert from "node:assert/strict";
import { act, create } from "../src/match.ts";
import { toss, color } from "../src/lottery.ts";
import { gemSquare, legalMoves, applyMove, check } from "../src/engine.ts";
import { publicState, parseAction } from "../src/validate.ts";
function start(c: number) {
  const m = create();
  m.phase = "play";
  m.players[0].hand = [c];
  m.players[1].hand = [21, 36];
  return m;
}
test("scout is a private one-time snapshot", () => {
  const m = act(start(39), 0, { type: "card", index: 0 });
  m.players[1].hand.push(32);
  assert.deepEqual(publicState(m, 0).recon![0].cards, [21, 36]);
  assert.equal(publicState(m, 1).recon, undefined);
  assert.deepEqual(publicState(m, 0).players[1].hand, [-1, -1, -1]);
});
test("levels and crystal belong to the owner, jump unlocks after XP", () => {
  const m = act(start(41), 0, { type: "card", index: 0, id: "0n1" });
  const f = m.pos.pieces.find((f) => f.id === "0n1")!;
  const foe = publicState(m, 1).pos.pieces.find((t) => t.id === f.id)!;
  assert.equal(foe.xp, undefined);
  assert.ok(foe.enhanced);
  const g = gemSquare(m.pos, f)!;
  assert.equal(foe.gem, undefined);
  assert.deepEqual(
    publicState(m, 0).pos.pieces.find((t) => t.id === f.id)?.gem,
    g,
  );
  const n = act(m, 0, { type: "move", ...g });
  const h = n.pos.pieces.find((t) => t.id === f.id)!;
  assert.equal(h.xp, 4);
  const p = { ...n.pos, turn: 0 as const };
  assert.ok(legalMoves(p, f.id).some((t) => t.y === h.y - 1 && t.x === h.x));
  h.xp = 10;
  assert.ok(legalMoves(p, f.id).some((t) => t.y === h.y - 2 && t.x === h.x));
});
test("draughts on both sides, capture and crown", () => {
  const m = act(start(40), 0, { type: "card", index: 0, x: 3 });
  assert.equal(m.pos.pieces.filter((f) => f.t === "d").length, 2);
  const p = m.pos;
  p.pieces = p.pieces.filter((f) => ["d", "k"].includes(f.t));
  const f = p.pieces.find((f) => f.s === 0 && f.t === "d")!;
  f.x = 4;
  f.y = 2;
  const n = applyMove(p, { id: f.id, x: 2, y: 0 });
  assert.equal(n.pieces.length, 3);
  assert.ok(n.pieces.find((t) => t.id === f.id)?.checker);
});
test("draw response and player continuity across tosses", () => {
  const m = toss(start(40), 1);
  m.players[1].score = 1;
  const offer = act(m, 0, parseAction({ type: "draw" }));
  assert.throws(() => act(offer, 0, { type: "agree" }));
  assert.equal(act(offer, 1, { type: "reject" }).drawOffer, undefined);
  const end = act(offer, 1, { type: "agree" });
  assert.equal(end.winner, null);
  const next = act(end, 1, { type: "next" });
  for (const flip of [0, 0, 1, 1, 0] as const) {
    toss(next, flip);
    assert.equal(next.players[color(next, 0)].score, 1);
    assert.deepEqual(next.players[color(next, 0)].hand, [40]);
  }
});
test("capture awards extra XP", () => {
  const m = start(41);
  m.pos.pieces.find((t) => t.id === "1p2")!.y = 5;
  const n = act(m, 0, { type: "card", index: 0, id: "0n1" });
  assert.equal(
    act(n, 0, { type: "move", id: "0n1", x: 2, y: 5 }).pos.pieces.find(
      (f) => f.id === "0n1",
    )?.xp,
    3,
  );
});

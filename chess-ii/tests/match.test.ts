import { test } from "node:test";
import assert from "node:assert/strict";
import { act, create } from "../src/match.ts";
import { price, income, reserve } from "../src/balance.ts";
import { cards } from "../src/cards.ts";
import type { Match, Action } from "../src/types.ts";

const play = (m: Match) =>
  act(act(m, 0, { type: "ready" }), 1, { type: "ready" });
function card(m: Match, c: number, args: Partial<Action> = {}) {
  const state = structuredClone(m);
  state.players[0].hand.unshift(c);
  return act(state, 0, { type: "card", index: 0, ...args });
}

test("Shop, persistence, reserve, resets and match victory", () => {
  let m = create();
  const old = structuredClone(m);
  m = act(m, 0, { type: "buy" });
  assert.equal(m.players[0].points, income - price);
  assert.ok(cards[m.players[0].hand[0]]);
  assert.deepEqual(create(), old);
  m = play(card(card(m, 2), 1, { id: "0p0" }));
  assert.throws(() => act(m, 0, { type: "buy" }));
  assert.throws(() => act(m, 1, { type: "move", id: "0p0", x: 0, y: 3 }));
  m = act(m, 0, { type: "move", id: "0p0", x: 0, y: 3 });
  assert.equal(m.start.pieces.find((p) => p.id === "0p0")?.y, 6);
  for (let i = 1; i <= 3; i++) {
    m = act(m, 1, { type: "resign" });
    assert.equal(m.players[0].score, i);
    if (i < 3) {
      m = act(m, 0, { type: "next" });
      assert.deepEqual(m.pos, m.start);
      assert.equal(m.players[0].hand.length, 1);
      assert.equal(m.players[0].points, (i + 1) * income - price + reserve);
      assert.deepEqual(m.start.pieces.find((p) => p.id === "0p0")?.mods, [
        "step",
      ]);
      m = play(m);
    }
  }
  assert.equal(m.phase, "over");
  assert.throws(() => act(m, 0, { type: "next" }));
});

test("All upgrades, symmetry and rejection of invalid effects", () => {
  let m = card(create(), 0, { x: 0, y: 5 });
  assert.equal(m.pos.pieces.length, 33);
  m = card(m, 12, { x: 1, y: 3 });
  m = card(card(m, 4), 11);
  assert.equal(m.pos.w, 14);
  assert.deepEqual(m.pos.holes, [46, 65]);
  m = card(m, 5, { id: "0b2", id2: "0n1" });
  assert.equal(m.pos.pieces.find((p) => p.id === "0b2")?.x, 4);
  m = card(m, 7, { id: "0b2" });
  m = card(m, 6, { id: "0p0" });
  m = card(m, 9);
  m = card(m, 3, { id: "0r0" });
  m = card(m, 10);
  m = card(m, 13, { id: "0n1" });
  m = card(m, 14, { copy: 10 });
  assert.deepEqual(m.players[0].hand, [10]);
  assert.equal(m.pos.pieces.length, 35);
  assert.throws(() => card(m, 14, { copy: 14 }));
  assert.throws(() => card(m, 1, { id: "0p0" }));
  assert.throws(() => card(m, 1, { id: "1p0" }));
  assert.throws(() => card(m, 13, { id: "0k4" }));
  assert.throws(() => card(m, 0, { x: 0.5, y: 5 }));
  assert.throws(() => card(m, 0, { x: 0, y: 1 }));
  assert.throws(() => card(m, 12, { x: 4, y: 3 }));
  assert.throws(() => card(m, 5, { id: "0p1", id2: "0r0" }));
});

test("Recalling a captured pawn consumes the turn and the charge", () => {
  let m = play(card(create(), 8, { id: "0p4" }));
  m = act(m, 0, { type: "move", id: "0p4", x: 4, y: 4 });
  m = act(m, 1, { type: "move", id: "1p3", x: 3, y: 3 });
  m = act(m, 0, { type: "move", id: "0p0", x: 0, y: 5 });
  m = act(m, 1, { type: "move", id: "1p3", x: 4, y: 4 });
  assert.equal(m.dead[0].id, "0p4");
  assert.throws(() => act(m, 0, { type: "revive", id: "0p4", x: 4, y: 4 }));
  m = act(m, 0, { type: "revive", id: "0p4", x: 4, y: 6 });
  assert.equal(m.pos.turn, 1);
  assert.equal(m.dead.length, 0);
  assert.deepEqual(m.pos.pieces.find((p) => p.id === "0p4")?.mods, []);
  assert.deepEqual(m.start.pieces.find((p) => p.id === "0p4")?.mods, [
    "revive",
  ]);
});

test("A pending return postpones insufficient material but preserves the 50-move draw", () => {
  const m = play(create());
  m.pos.pieces = m.pos.pieces.filter((f) => f.t === "k");
  m.dead = [{ id: "extra", s: 1, t: "q", x: 3, y: 3, mods: ["revive"] }];
  m.pos.half = 98;
  const next = act(m, 0, { type: "move", id: "0k4", x: 4, y: 6 });
  assert.equal(next.phase, "play");
  const end = act(next, 1, { type: "move", id: "1k4", x: 4, y: 1 });
  assert.equal(end.reason, "Правило 50 ходов");
});

test("A knight-enhanced pawn can return and claim threefold repetition", () => {
  let m = play(card(create(), 6, { id: "0p0" }));
  for (let ply = 0; ply < 9; ply++) {
    const move = [
      { id: "0p0", x: 1, y: 4 },
      { id: "1n1", x: 2, y: 2 },
      { id: "0p0", x: 0, y: 6 },
      { id: "1n1", x: 1, y: 0 },
    ][ply % 4];
    m = act(m, m.pos.turn, { type: "move", ...move });
  }
  assert.equal(m.phase, "end");
  assert.equal(m.reason, "Троекратное повторение");
});

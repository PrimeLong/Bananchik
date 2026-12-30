import { test } from "node:test";
import assert from "node:assert/strict";
import { act, create, expire } from "../src/match.ts";
import { price, income, increment, startTime } from "../src/balance.ts";
import { cards, draw } from "../src/cards.ts";
import type { Match, Action } from "../src/types.ts";

const play = (m: Match) =>
  act(act(m, 0, { type: "ready" }), 1, { type: "ready" });
function card(m: Match, c: number, args: Partial<Action> = {}) {
  const state = structuredClone(m);
  state.players[0].hand.unshift(c);
  state.players[0].points = Math.max(0, state.players[0].points - price);
  return act(state, 0, { type: "card", index: 0, ...args });
}

test("Shop, persistence, exchange, resets and match victory", () => {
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
      assert.ok(m.players[0].hand.length > 0);
      assert.equal(m.players[0].points, income);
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

test("Three slots, automatic deal only when both ready, hand carryover", () => {
  let m = card(create(), 0, { x: 0, y: 5 });
  m = act(m, 0, { type: "ready" });
  assert.deepEqual(
    m.players.map((p) => p.hand.length),
    [0, 0],
  );
  m = act(m, 1, { type: "ready" });
  assert.deepEqual(
    m.players.map((p) => p.hand.length),
    [2, 3],
  );
  assert.deepEqual(
    m.players.map((p) => p.points),
    [0, 0],
  );
  m.players[1].hand = [2, 6, 6];
  m = act(m, 1, { type: "card", index: 0 });
  assert.equal(m.players[1].hand.length, 3);
  m.players[1].hand = [4, 14, 6];
  m = act(m, 1, { type: "card", index: 0 });
  assert.equal(m.pos.w, 10);
  assert.equal(m.start.w, 8);
  assert.equal(m.pos.turn, 0);
  m = act(m, 1, { type: "card", index: 0, copy: 4 });
  assert.ok(m.players[1].hand.includes(4));
  m = act(act(m, 0, { type: "resign" }), 1, { type: "next" });
  assert.equal(m.pos.w, 8);
  assert.deepEqual(
    m.players.map((p) => p.hand.length),
    [2, 2],
  );
  assert.equal(m.pos.pieces.length, 33);
});

test("Summons, zombie removal and live card limits", () => {
  let m = play(create());
  m = card(m, 15, { x: 0, y: 5 });
  m = card(m, 17, { x: 1, y: 5 });
  m = card(m, 18, { x: 2, y: 5 });
  m = card(m, 19);
  assert.equal(m.pos.pieces.filter((f) => f.t === "a").length, 3);
  assert.equal(m.pos.pieces.find((f) => f.x === 1 && f.y === 5)?.moved, true);
  assert.ok(m.pos.pieces.some((f) => f.t === "q" && f.mods.includes("super")));
  assert.throws(() => card(m, 16));
  m.pos.pieces.push({ id: "z", s: 0, t: "z", x: 2, y: 3, mods: [] });
  assert.throws(() => card(m, 13, { id: "z" }));
  m = card(m, 16);
  assert.ok(!m.pos.pieces.some((f) => f.t === "z"));
  assert.equal(
    new Set(m.pos.pieces.map((f) => f.id)).size,
    m.pos.pieces.length,
  );
  assert.throws(() => card(m, 17, { x: 4, y: 3 }));
});

test("En passant tracks expansion, no check or illegal castling rights from cards", () => {
  let m = play(create());
  m = act(m, 0, { type: "move", id: "0p4", x: 4, y: 4 });
  m = card(m, 4);
  assert.equal(m.pos.ep.x, 5);
  assert.equal(m.last?.x, 5);
  assert.throws(() => card(m, 1, { id: "0p4" }));
  m = card(m, 5, { id: "0p4", id2: "0p0" });
  assert.equal(m.pos.ep, undefined);
  m = card(m, 5, { id: "0r0", id2: "0n1" });
  assert.equal(m.pos.pieces.find((f) => f.id === "0r0")?.moved, true);
  const n = play(create());
  n.pos.pieces = n.pos.pieces.filter((f) => f.id !== "1p4");
  assert.throws(() => card(n, 17, { x: 4, y: 5 }));
});

test("Timed play, undo without refund, decline and invalidation", () => {
  let m = play(create());
  assert.deepEqual(m.clock, [startTime, startTime]);
  const now = m.since!;
  assert.equal(expire(m, now + 100), m);
  const timed = expire(m, now + startTime);
  assert.equal(timed.winner, 1);
  assert.equal(timed.clock?.[0], 0);
  assert.equal(timed.phase, "end");
  m.since = Date.now() - 5000;
  const move: Action = { type: "move", id: "0p4", x: 4, y: 4 };
  m = act(m, 0, move);
  assert.ok(m.clock![0] <= startTime - 5000 + increment);
  assert.throws(() => act(m, 1, { type: "request" }));
  const asked = act(m, 0, { type: "request" });
  assert.throws(() => act(asked, 0, { type: "accept" }));
  const declined = act(asked, 1, { type: "decline" });
  assert.throws(() => act(declined, 0, { type: "request" }));
  asked.since = Date.now() - 4000;
  const reset = act(asked, 1, { type: "accept" });
  assert.equal(reset.pos.turn, 0);
  assert.equal(reset.clock![0], m.clock![0] - increment);
  assert.ok(reset.clock![1] <= startTime - 4000);
  assert.equal(reset.ply, 0);
  assert.ok(act(reset, 0, move).clock![0] <= m.clock![0]);
  assert.throws(() => act(card(m, 4), 0, { type: "request" }));
});

test("A summon cannot block a pending en-passant square", () => {
  let m = play(create());
  m = act(m, 0, { type: "move", id: "0p4", x: 4, y: 4 });
  assert.throws(() => card(m, 17, { x: 4, y: 5 }));
});

test("No fourth purchase after spending shop slots, mythics at 0.2%", () => {
  let m = create();
  for (let i = 0; i < 3; i++) m = act(m, 0, { type: "buy" });
  m.players[0].hand = [4, 4, 4];
  for (let i = 0; i < 3; i++) m = act(m, 0, { type: "card", index: 0 });
  assert.throws(() => act(m, 0, { type: "buy" }));
  m = play(m);
  assert.equal(m.players[0].hand.length, 0);
  assert.equal(m.players[1].hand.length, 3);
  assert.equal(cards[draw(() => 0.9829)].rarity, 4);
  assert.equal(cards[draw(() => 0.9831)].rarity, 5);
});

test("The tenth ply schedules an event, undo restores the previous state", () => {
  let m = play(create());
  for (let i = 0; i < 9; i++) {
    const s = m.pos.turn,
      x = Math.floor(i / 2);
    m = act(m, s, { type: "move", id: s + "p" + x, x, y: s ? 2 : 5 });
  }
  let next = act(m, 1, { type: "move", id: "1p4", x: 4, y: 2 });
  assert.ok(next.event);
  assert.equal(next.ply, 10);
  next = act(act(next, 1, { type: "request" }), 0, { type: "accept" });
  assert.deepEqual(next.pos, m.pos);
  assert.equal(next.ply, 9);
  assert.equal(next.event, undefined);
  assert.equal(next.undo, undefined);
  const replay = act(next, 1, { type: "move", id: "1p4", x: 4, y: 2 });
  assert.deepEqual(
    replay.pos,
    act(m, 1, { type: "move", id: "1p4", x: 4, y: 2 }).pos,
  );
});

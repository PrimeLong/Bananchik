import { test } from "node:test";
import assert from "node:assert/strict";
import { act, create } from "../src/match.ts";
import { publicState, parseAction } from "../src/validate.ts";
import type { Match, Side } from "../src/types.ts";
const play = () =>
  act(act(create(), 0, { type: "ready" }), 1, { type: "ready" });
function card(m: Match, id: number, s: Side = 0) {
  m.players[s].hand = [id];
  return act(m, s, { type: "card", index: 0 });
}
const move = (m: Match, id: string, x: number, y: number, board = 0) =>
  act(m, m.pos.turn, { type: "move", id, x, y, board });
test("secret laws, rejection and cancellation", () => {
  let m = card(card(play(), 24), 26);
  assert.deepEqual(publicState(m, 1).laws, []);
  assert.deepEqual(publicState(m, 1).players[0].used, []);
  assert.equal(publicState(m, 1).players[0].plays, 2);
  m = move(move(m, "0p0", 0, 5), "1p0", 0, 2);
  assert.throws(() => move(m, "0p0", 0, 4));
  m = card(m, 28, 1);
  assert.throws(() => move(m, "0p0", 0, 4));
  m = card(m, 28, 1);
  assert.equal(move(m, "0p0", 0, 4).pos.turn, 1);
});
test("echo moves one reply later and survives undo deterministically", () => {
  let m = move(move(card(play(), 23), "0p0", 0, 5), "1p1", 1, 2);
  assert.equal(m.pos.pieces.find((f) => f.id === "0p0")?.y, 4);
  const back = act(act(m, 1, { type: "request" }), 0, { type: "accept" });
  assert.deepEqual(move(back, "1p1", 1, 2).pos, m.pos);
});
test("two worlds, transfer and cancellation", () => {
  let m = move(card(play(), 27), "0p0", 0, 4);
  m = move(m, "w2-1p1", 1, 2, 1);
  m = act(m, 0, parseAction({ type: "transfer", id: "0p0", board: 0 }));
  assert.ok(m.other?.pieces.some((f) => f.id === "0p0"));
  assert.equal(m.other?.turn, 1);
  m = card(m, 28);
  assert.equal(m.other, undefined);
});
test("holding center for three own turns", () => {
  let m = card(play(), 20);
  for (const [id, x, y] of [
    ["0p4", 4, 4],
    ["1p0", 0, 2],
    ["0p0", 0, 5],
    ["1p1", 1, 2],
    ["0p1", 1, 5],
  ] as const)
    m = move(m, id, x, y);
  assert.equal(m.winner, 0);
});

test("a forced quiet move and third turn alternation", () => {
  let m = card(card(play(), 25), 26);
  m = move(m, "0p4", 4, 4);
  m = move(m, "1p3", 3, 3);
  m = move(m, "0p4", 3, 3);
  m = move(m, "1p0", 0, 2);
  assert.throws(() => move(m, "0p4", 2, 2));
  assert.throws(() => move(m, "0p0", 0, 5));
  m = card(m, 28);
  assert.throws(() => move(m, "0p4", 2, 2));
  assert.equal(move(m, "0p0", 0, 5).pos.turn, 1);
});
test("winning first board leaves second playable, undo across boards", () => {
  let m = card(play(), 27);
  m = move(m, "0p5", 5, 5);
  m = move(m, "1p4", 4, 3);
  m = move(m, "0p6", 6, 4);
  m = move(m, "1q3", 7, 4);
  assert.deepEqual(m.results, [1, -1]);
  assert.equal(m.phase, "play");
  assert.throws(() => move(m, "0p0", 0, 5));
  const n = move(m, "w2-0p0", 0, 5, 1);
  const back = act(act(n, 0, { type: "request" }), 1, { type: "accept" });
  assert.deepEqual(back.other, m.other);
  const merged = card(m, 28);
  assert.equal(move(merged, "w2-0p0", 0, 5).pos.turn, 1);
});
test("goals require a fresh capture or breakthrough", () => {
  const state = play();
  state.pos.pieces = state.pos.pieces.filter(
    (f) => !["1p0", "1p1", "1p2", "1p3", "1r0"].includes(f.id),
  );
  state.pos.pieces.find((f) => f.id === "0p0")!.y = 1;
  const m = card(state, 22);
  assert.equal(m.phase, "play");
  assert.equal(move(m, "0p0", 0, 0).winner, 0);
  const n = card(state, 21);
  assert.equal(n.phase, "play");
  n.pos.pieces.find((f) => f.id === "1p4")!.x = 1;
  n.pos.pieces.find((f) => f.id === "1p4")!.y = 5;
  assert.equal(move(n, "0p2", 1, 5).winner, 0);
});

test("redacted view omits opponent upgrades, history, undo, seed and law metadata", () => {
  let m = card(play(), 23);
  m.players[0].hand = [1, 24];
  m = act(m, 0, { type: "card", index: 0, id: "0p0" });
  m = move(m, "0p0", 0, 5);
  const view = publicState(m, 1);
  assert.deepEqual(view.players[0].hand, [-1]);
  assert.deepEqual(view.history, []);
  assert.deepEqual(view.pos.pieces.find((f) => f.id === "0p0")!.mods, []);
  for (const k of ["history2", "memory", "seed", "undo"])
    assert.equal(k in view, false);
  assert.deepEqual(m.pos.pieces.find((f) => f.id === "0p0")!.mods, ["step"]);
});

test("disabled cards, round reset and odd point leftovers", () => {
  let m = create({
    points: 5,
    wins: 2,
    minutes: 4,
    level: 1,
    frequency: 10,
    color: 0,
    disabled: Array.from({ length: 29 }, (_, i) => i + 1),
  });
  m = act(act(m, 0, { type: "ready" }), 1, { type: "ready" });
  assert.deepEqual(m.players[0].hand, [0, 0]);
  assert.deepEqual(m.clock, [240000, 240000]);
  m = act(act(m, 1, { type: "resign" }), 0, { type: "next" });
  assert.equal(m.players[0].points, 6);
  assert.deepEqual(m.players[0].hand, [0, 0]);
});
test("Shared goals rank either player and update after a card", () => {
  for (const id of [20, 21, 22]) {
    const m = card(play(), id);
    assert.deepEqual(
      m.goals?.map((g) => g.s),
      [0, 1],
    );
    assert.throws(() => card(m, id, 1));
  }
  let m = play();
  m.pos.pieces = m.pos.pieces.filter((f) => f.id !== "0p0");
  m = card(m, 21);
  assert.deepEqual(
    m.goals?.map((g) => g.progress),
    [0, 1],
  );
  m.players[0].hand = [0];
  m = act(m, 0, { type: "card", index: 0, x: 0, y: 5 });
  assert.deepEqual(
    m.goals?.map((g) => g.progress),
    [0, 0],
  );
  const n = card(play(), 22, 1);
  n.pos.pieces = n.pos.pieces.filter((f) => !["1r0", "1p0"].includes(f.id));
  n.pos.pieces.find((f) => f.id === "0p0")!.y = 1;
  assert.equal(move(n, "0p0", 0, 0).winner, 0);
});
test("Opponent law is anonymous, rejected move explains why, next round clears memory", () => {
  let m = card(play(), 24, 1);
  const v = publicState(m, 0);
  assert.equal(v.hiddenLaws, 1);
  assert.deepEqual(v.laws, []);
  m = move(move(m, "0p0", 0, 5), "1p0", 0, 2);
  assert.throws(() => move(m, "0p0", 0, 4), /закона/);
  m = act(act(m, 0, { type: "resign" }), 0, { type: "next" });
  assert.equal(publicState(m, 0).hiddenLaws, 0);
  assert.equal(m.memory, undefined);
  m = act(act(m, 0, { type: "ready" }), 1, { type: "ready" });
  m = move(move(m, "0p0", 0, 5), "1p0", 0, 2);
  assert.equal(move(m, "0p0", 0, 4).pos.turn, 1);
});

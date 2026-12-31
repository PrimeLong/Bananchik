import test from "node:test";
import assert from "node:assert/strict";
import { create, act, expire } from "../src/match.ts";
import { publicState, parseAction } from "../src/validate.ts";
import { advance } from "../src/events.ts";
import { cards } from "../src/cards.ts";
const config = {
  level: 2,
  minutes: 1,
  points: 0,
  disabled: [],
  wins: 1,
  frequency: 0,
  color: 0,
};
const start = () =>
  act(act(create(config), 0, { type: "ready" }), 1, { type: "ready" });
test("height expansion shifts landmarks and en passant without widening board", () => {
  const m = act(start(), 0, { type: "move", id: "0p4", x: 4, y: 4 });
  m.pos.portals = [18, 29];
  m.pos.holes = [24];
  m.pos.anomaly = 26;
  m.players[1].hand = [4];
  const result = act(
    m,
    1,
    parseAction({ type: "card", axis: "height", index: 0 }),
  );
  assert.deepEqual([result.pos.w, result.pos.h], [8, 10]);
  assert.deepEqual(result.pos.portals, [26, 37]);
  assert.deepEqual(result.pos.holes, [32]);
  assert.equal(result.pos.anomaly, 34);
  assert.equal(result.last?.y, 5);
  assert.deepEqual(result.pos.ep.rows, [6]);
  assert.throws(() => parseAction({ type: "card", axis: "other" }));
});
test("portal entry and capture on the exit take a single move", () => {
  const m = start();
  m.pos.portals = [36, 9];
  const next = act(m, 0, { type: "move", id: "0p4", x: 4, y: 4 });
  assert.equal(next.dead[0].id, "1p1");
  assert.equal(next.pos.turn, 1);
  assert.equal(next.pos.ep, undefined);
  assert.equal(next.last?.x, 1);
  assert.equal(next.last?.y, 1);
  assert.equal(next.ply, 1);
});
test("private enhancement shows check and safe queen returns without naming attacker ability", () => {
  const m = start();
  m.pos.pieces = m.pos.pieces.filter((f) =>
    ["0k4", "1k4", "1r0"].includes(f.id),
  );
  const rook = m.pos.pieces.find((f) => f.id === "1r0")!;
  rook.mods = ["super"];
  rook.x = 1;
  rook.y = 4;
  m.dead = [{ s: 0, id: "q", x: 4, y: 2, t: "q", mods: ["revive"] }];
  const p = publicState(m, 0).pos;
  assert.equal(p.inCheck, true);
  assert.equal(p.pieces.find((f) => f.id === "1r0")?.enhanced, true);
  assert.deepEqual(p.pieces.find((f) => f.id === "1r0")?.mods, []);
  assert.deepEqual(p.recallSquares?.q?.slice().sort(), [42, 51]);
  assert.throws(() => act(m, 0, { type: "revive", id: "q", x: 0, y: 5 }));
  assert.equal(
    act(m, 0, { type: "revive", id: "q", x: 2, y: 5 }).dead.length,
    0,
  );
});
test("bot neither runs out of time nor receives increments", () => {
  const m = act(start(), 0, { type: "move", id: "0p4", x: 4, y: 4 });
  m.since = Date.now() - 500000;
  assert.equal(expire(m), m);
  const next = act(m, 1, { type: "move", id: "1p0", x: 0, y: 2 });
  assert.equal(next.clock?.[1], 60000);
  assert.equal(expire(next, Date.now() + 100000).winner, 1);
});
test("infection grants both players time and children also sleep", () => {
  const m = start();
  m.pos.pieces.push({ id: "z", x: 1, y: 2, s: 0, t: "z", mods: [], frozen: 2 });
  advance(m);
  advance(m);
  assert.equal(m.dead.length, 0);
  advance(m);
  assert.equal(m.dead.length, 1);
  assert.equal(
    m.pos.pieces.find((f) => f.id.startsWith("infection"))?.frozen,
    2,
  );
});
test("gift respects enabled cards and hides draw", () => {
  const m = create({
    ...config,
    frequency: 5,
    disabled: cards.map((_, i) => i).filter((i) => i !== 8),
  });
  m.ply = 5;
  advance(m, () => 0.98);
  assert.deepEqual(m.players[1].hand, [8]);
  assert.deepEqual(publicState(m, 0).players[1].hand, [-1]);
  assert.match(m.event!, /Подарок/);
});
test("Summoned tower waits for its owner's next turn", () => {
  let m = create();
  m.phase = "play";
  m.players[0].hand = [17];
  m = act(m, 0, { type: "card", index: 0, x: 2, y: 5 });
  const id = m.pos.pieces.at(-1)!.id;
  assert.throws(() => act(m, 0, { type: "move", id, x: 2, y: 4 }));
  m = act(m, 0, { type: "move", id: "0p4", x: 4, y: 4 });
  m = act(m, 1, { type: "move", id: "1p4", x: 4, y: 3 });
  assert.doesNotThrow(() => act(m, 0, { type: "move", id, x: 2, y: 4 }));
});

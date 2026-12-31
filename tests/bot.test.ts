import test from "node:test";
import assert from "node:assert/strict";
import { act, create } from "../src/match.ts";
import { publicState } from "../src/validate.ts";
import { decide } from "../src/bot.ts";
import { split } from "../src/laws.ts";
function setup(level: number) {
  return create({
    level,
    wins: 3,
    minutes: 0,
    points: 0,
    frequency: 0,
    disabled: [],
    color: 0,
  });
}
function play(level: number) {
  return act(act(setup(level), 0, { type: "ready" }), 1, { type: "ready" });
}
for (let level = 1; level <= 5; level++)
  test("Bot level " + level + " buys, upgrades, plays and adapts", () => {
    let m = setup(level);
    const choose = () => decide(publicState(m, 0), 0, []);
    m.players[0].points = 2;
    assert.equal(choose()?.type, "buy");
    m.players[0].points = 0;
    m.players[0].hand = [13];
    const upgrade = choose()!;
    assert.equal(upgrade.type, "card");
    m = act(m, 0, upgrade);
    assert.ok(m.start.pieces.some((f) => f.mods.includes("super")));
    m = act(m, 0, choose()!);
    assert.equal(choose(), null);
    m = act(m, 1, { type: "ready" });
    const first = choose()!;
    assert.equal(first.type, "move");
    const second = decide(publicState(m, 0), 0, [first])!;
    assert.notDeepEqual(first, second);
    m = act(m, 0, second);
    assert.equal(choose(), null);
  });
test("Bot uses second world and respects completed boards", () => {
  const m = play(3);
  split(m);
  m.results = [null, -1];
  const a = decide(publicState(m, 0), 0, [])!;
  assert.equal(a.board, 1);
  assert.equal(act(m, 0, a).pos.turn, 1);
});
test("Bot pursues a winning objective", () => {
  const m = play(5);
  m.goals = [{ id: 22, s: 0, target: 1, progress: 0 }];
  m.pos.pieces = m.pos.pieces.filter((f) =>
    ["0k4", "1k4", "0r0", "1r7"].includes(f.id),
  );
  const a = decide(publicState(m, 0), 0, [])!;
  assert.equal(act(m, 0, a).winner, 0);
});
test("Expert reserves points when ahead, spends them on match point", () => {
  let m = setup(5);
  m.players[0].points = 2;
  m.players[0].hand = [18];
  const choose = () => decide(publicState(m, 0), 0, [])!;
  m = act(m, 0, choose());
  const save = choose();
  assert.deepEqual(save, { type: "ready", copy: 1 });
  assert.equal(act(act(m, 0, save), 1, { type: "ready" }).players[0].points, 2);
  m.players[1].score = 2;
  assert.equal(choose().type, "buy");
});
test("Bot uses portal to reach far rank", () => {
  const m = play(4);
  m.pos.pieces = m.pos.pieces.filter((f) =>
    ["0k4", "1k4", "0n1", "1r7"].includes(f.id),
  );
  m.pos.portals = [42, 2];
  m.goals = [{ id: 22, s: 0, progress: 0, target: 1 }];
  const a = decide(publicState(m, 0), 0, [])!;
  assert.equal(a.x, 2);
  assert.equal(act(m, 0, a).winner, 0);
});

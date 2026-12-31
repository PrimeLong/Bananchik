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
  m.other!.pieces.push(...m.pos.pieces.splice(0));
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
test("Hard holds a tower, then blocks an immediate breakthrough on a wide board", () => {
  const setupState = setup(4);
  setupState.players[1].hand = [17];
  assert.equal(decide(publicState(setupState, 1), 1, [])?.type, "ready");
  const m = play(4);
  m.players[1].hand = [17];
  m.pos.w = 10;
  m.pos.turn = 1;
  m.pos.pieces = m.pos.pieces.filter(
    (f) => f.t === "k" || f.id === "0p0" || f.id === "1p7",
  );
  const pawn = m.pos.pieces.find((f) => f.id === "0p0")!;
  pawn.y = 1;
  pawn.moved = true;
  m.goals = [{ s: 0, id: 22, target: 1, progress: 0 }];
  const choice = decide(publicState(m, 1), 1, [])!;
  assert.deepEqual([choice.type, choice.x, choice.y], ["card", 0, 0]);
  assert.equal(act(m, 1, choice).pos.pieces.at(-1)?.frozen, 1);
});
test("Hard captures a queen threatening the far rank on the expanded board", () => {
  const m = play(4);
  m.pos.w = 10;
  m.pos.turn = 1;
  m.goals = [{ s: 0, id: 22, target: 1, progress: 0 }];
  m.pos.pieces = m.pos.pieces.filter(
    (f) => f.t === "k" || (f.t === "q" && f.s === 0) || f.id === "1r0",
  );
  const queen = m.pos.pieces.find((f) => f.t === "q")!;
  queen.x = 0;
  queen.y = 2;
  const result = act(m, 1, decide(publicState(m, 1), 1, [])!);
  assert.ok(result.dead.some((f) => f.id === queen.id));
});
import { snow } from "../src/winter.ts";
for (const level of [1, 2, 3, 4, 5])
  test("Winter evacuation on difficulty " + level, () => {
    let m = play(level);
    m.pos.winter = 0;
    m.pos.turn = 1;
    for (let i = 0; i < 10; i++) snow(m.pos);
    m.players[1].hand = [29, 30, 34];
    const choose = () => decide(publicState(m, 1), 1, [])!;
    const first = choose();
    assert.match(first.id!, /^1p[345]$/);
    m = act(m, 1, first);
    m = act(m, 0, { type: "move", id: "0p0", x: 0, y: 5 });
    const exit = choose();
    assert.equal(exit.id, "1k4");
    m = act(m, 1, exit);
    m = act(m, 0, { type: "move", id: "0p1", x: 1, y: 5 });
    m = act(m, 1, choose());
    assert.equal(m.pos.pieces.find((f) => f.id === "1k4")!.y, 2);
  });
test("Winter: last chance outranks a free queen", () => {
  const m = play(4);
  m.pos.winter = 0;
  m.pos.turn = 1;
  m.pos.pieces = m.pos.pieces.filter((f) => f.id !== "1p4");
  Object.assign(
    m.pos.pieces.find((f) => f.id === "0q3")!,
    { x: 0, y: 2 },
  );
  for (let i = 0; i < 17; i++) snow(m.pos);
  const choice = decide(publicState(m, 1), 1, [])!;
  assert.equal(choice.id, "1k4");
  assert.equal(act(m, 1, choice).phase, "play");
});

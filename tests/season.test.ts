import test from "node:test";
import assert from "node:assert/strict";
import { create, act, expire } from "../src/match.ts";
import { moves, autoDuel } from "../src/duel.ts";
import { parseAction, publicState } from "../src/validate.ts";
import { cards } from "../src/cards.ts";
function start() {
  const m = create();
  m.phase = "play";
  m.started = Date.now() - 120100;
  m.since = Date.now();
  m.clock = [100000, 100000];
  m.players[1].hand = [29];
  return m;
}
test("duel privacy, clocks and full games on all levels", () => {
  for (let i = 0; i < 60; i++) {
    let m = act(start(), 1, { type: "card", index: 0 });
    assert.equal(m.duel!.turn, 1);
    assert.deepEqual(
      m.duel!.hands.map((a) => a.length),
      [6, 6],
    );
    assert.equal(m.duel!.deck.length, 1);
    assert.equal(m.duel!.deck.at(-1), m.duel!.trump);
    const before = m.clock;
    assert.equal(m.since, undefined);
    assert.throws(() => act(m, 0, { type: "move", id: "0p1", x: 1, y: 4 }));
    assert.throws(() => act(m, 1, { type: "duel", index: 95 }));
    for (let t = 0; m.duel && t < 800; t++) {
      const s = m.duel.turn;
      const d = publicState(m, s).duel!;
      assert.ok(
        d.hands[1 - s].every((c) => c === -1) && d.deck.every((c) => c === -1),
      );
      const all = m.duel.deck.concat(...m.duel.hands, m.duel.table);
      assert.equal(new Set(all).size, all.length);
      m = act(m, s, parseAction({ ...autoDuel(d, 1 + ((i + s) % 5)) }));
    }
    assert.ok(!m.duel);
    if (m.prize) {
      const { side, choices } = m.prize;
      assert.equal(choices.length, 3);
      assert.deepEqual(publicState(m, (1 - side) as 0 | 1).prize?.choices, []);
      assert.throws(() => act(m, side, { type: "claim", index: 29 }));
      m = act(m, side, { type: "claim", index: choices[0] });
      assert.equal(m.players[side].hand.at(-1), choices[0]);
    }
    assert.ok(m.since);
    assert.deepEqual(m.clock, before);
    assert.equal(m.pos.turn, 0);
    assert.ok(m.players[0].points + m.players[1].points <= 14);
  }
});
test("extra cards on pickup and valid defence", () => {
  let m = act(start(), 1, { type: "card", index: 0 });
  const d = m.duel!;
  d.trump = 35;
  d.deck = [35];
  d.hands = [
    [1, 4, 23, 33],
    [0, 9, 16, 20],
  ];
  m = act(m, 1, { type: "duel", index: 0 });
  assert.deepEqual(moves(m.duel!), [1, 4, 33]);
  m = act(m, 0, { type: "pass" });
  assert.ok(m.duel!.hands[1].includes(35));
  assert.deepEqual(moves(m.duel!), [9]);
  m = act(m, 1, { type: "duel", index: 9 });
  m = act(m, 1, { type: "pass" });
  assert.ok(m.duel!.hands[0].includes(9));
  assert.ok(m.duel!.hands[1].includes(35));
  assert.equal(m.duel!.deck.length, 0);
  assert.equal(m.duel!.attack, 1);
});
test("XP only for wins, time and level affect award", () => {
  const m = start();
  assert.equal(act(m, 1, { type: "resign" }).awards![0].amount, 18);
  m.config = {
    level: 1,
    color: 0,
    minutes: 2,
    frequency: 10,
    points: 6,
    disabled: [],
    wins: 2,
  };
  assert.equal(act(m, 0, { type: "resign" }).awards, undefined);
  assert.equal(act(m, 1, { type: "resign" }).awards![0].amount, 7);
  m.config.level = 5;
  assert.equal(act(m, 1, { type: "resign" }).awards![0].amount, 25);
});
test("exchange can roll all rarities", () => {
  const m = create();
  m.players[0].hand = [2];
  const random = Math.random;
  try {
    for (const [r, n] of [0.1, 0.5, 0.8, 0.94, 0.98, 0.984, 0.99].entries()) {
      Math.random = () => n;
      assert.equal(
        cards[act(m, 0, { type: "card", index: 0 }).players[0].hand[0]].rarity,
        r,
      );
    }
  } finally {
    Math.random = random;
  }
});
test("short duel expires on server even without a chess clock", () => {
  let m = act(start(), 1, { type: "card", index: 0 });
  delete m.clock;
  const t = m.duel!.deadline;
  assert.equal(expire(m, t - 1), m);
  m = expire(m, t);
  assert.equal(m.duel?.turn, 0);
  assert.equal(m.duel?.deadline, t + 10000);
  for (let i = 1; i < 40 && m.duel; i++) m = expire(m, t + i * 10000);
  assert.ok(!m.duel);
  assert.ok(m.prize);
  assert.ok(!expire(m, m.prize!.started + 15000).prize);
});
test("successful defence leaves the trump on the side", () => {
  let m = act(start(), 1, { type: "card", index: 0 });
  Object.assign(m.duel!, {
    hands: [
      [1, 4],
      [0, 7],
    ],
    deck: [35],
    trump: 35,
  });
  m = act(m, 1, { type: "duel", index: 0 });
  m = act(m, 0, { type: "duel", index: 1 });
  m = act(m, 1, { type: "pass" });
  assert.deepEqual(m.duel!.deck, [35]);
  assert.deepEqual(m.duel!.hands, [[4], [7]]);
});

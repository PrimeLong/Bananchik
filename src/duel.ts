import type { Side, Match, Action } from "./types.ts";
export type Duel = {
  hands: number[][];
  deck: number[];
  trump: number;
  table: number[];
  attack: Side;
  turn: Side;
  limit: number;
  covered: number;
  taking: boolean;
  started: number;
};
export const suits = ["♠", "♥", "♣", "♦"],
  ranks = ["6", "7", "8", "9", "10", "В", "Д", "К", "Т"];
export const suit = (c: number) => Math.floor(c / 9);
export function deal(s: Side, now: number): Duel {
  const deck = Array.from({ length: 36 }, (_, i) => i);
  for (let i = 35; i; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const hands = [deck.splice(0, 6), deck.splice(0, 6)];
  return {
    deck,
    hands,
    trump: deck.at(-1)!,
    attack: s,
    turn: s,
    limit: 6,
    covered: 0,
    table: [],
    taking: false,
    started: now,
  };
}
export function moves(d: Duel) {
  const t = d.table,
    lead = t.at(-1)!;
  return d.hands[d.turn].filter((c) => {
    if (d.turn !== d.attack)
      return suit(c) === suit(lead) ? c > lead : suit(c) === suit(d.trump);
    return !t.length || t.some((v) => v % 9 === c % 9);
  });
}
export function autoDuel(d: Duel, level: number): Action {
  const options = moves(d);
  const cost = (c: number) => (c % 9) + (suit(c) === suit(d.trump) ? 15 : 0);
  options.sort((a, b) => cost(a) - cost(b));
  const c =
    options[level === 1 ? Math.floor(Math.random() * options.length) : 0];
  const save =
    level > 2 &&
    d.deck.length > 3 &&
    d.table.length > 0 &&
    cost(c) >= 15 &&
    (d.turn === d.attack || d.table.length === 1);
  return c === undefined || save
    ? { type: "pass" }
    : { type: "duel", index: c };
}
export function playDuel(m: Match, s: Side, a: Action, now: number) {
  const d = m.duel!;
  if (
    (s !== d.turn && a.type !== "yield") ||
    !["duel", "pass", "yield"].includes(a.type)
  )
    throw Error("Сначала завершите дуэль");
  const attacker = d.attack,
    defender = (1 - attacker) as Side;
  function finish(winner?: Side) {
    if (winner !== undefined) {
      const pool = Array.from({ length: 29 }, (_, i) => i)
        .filter((i) => !m.config?.disabled.includes(i))
        .map((i) => ({
          i,
          score:
            ([18, 19, 13, 14, 15, 12, 11].includes(i) ? 2 : 0) +
            Math.random(),
        }))
        .sort((a, b) => b.score - a.score);
      if (pool.length)
        m.prize = {
          side: winner,
          choices: pool.slice(0, 3).map((x) => x.i),
          started: now,
        };
      else m.players[winner].hand.push(29);
    }
    m.event =
      winner === undefined
        ? "Дурак · ничья"
        : "Дурак · " + (winner ? "Чёрные" : "Белые") + " выиграли дуэль";
    if (m.started) m.started += Math.max(0, now - d.started);
    if (!m.prize) m.since = now;
    delete m.duel;
  }
  if (a.type === "yield") return finish((1 - s) as Side);
  const t = d.table,
    hand = d.hands[s];
  if (a.type === "duel") {
    const c = a.index!;
    if (!moves(d).includes(c)) throw Error("Эта карта не подходит");
    hand.splice(hand.indexOf(c), 1);
    t.push(c);
    if (s === defender) d.covered++;
    if (s === attacker && !d.taking) {
      d.turn = defender;
      return;
    }
  } else if (!t.length) throw Error("Выберите карту для атаки");
  else if (s === defender) d.taking = true;
  d.turn = attacker;
  // A defender who takes may still receive matching ranks up to the attack limit.
  const attacks = t.length - d.covered;
  if (
    !(s === attacker && a.type === "pass") &&
    attacks < d.limit &&
    d.hands[attacker].length
  )
    return;
  if (d.taking) d.hands[defender].push(...t);
  for (const side of [attacker, defender])
    while (d.deck.length && d.hands[side].length < 6)
      d.hands[side].push(d.deck.shift()!);
  if (!d.hands[0].length || !d.hands[1].length)
    return finish(
      !d.hands[0].length && !d.hands[1].length
        ? undefined
        : d.hands[0].length
          ? 1
          : 0,
    );
  if (!d.taking) d.attack = defender;
  d.turn = d.attack;
  d.limit = Math.min(6, d.hands[1 - d.attack].length);
  d.table = [];
  d.covered = 0;
  d.taking = false;
}

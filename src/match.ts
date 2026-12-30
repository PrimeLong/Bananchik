import {
  applyMove,
  check,
  initial,
  key,
  legalMoves,
  outcome,
} from "./engine.ts";
import { draw } from "./cards.ts";
import {
  price,
  income,
  reserve,
  wins,
  maxWidth,
  maxMods,
  maxHoles,
  expansion,
  largeExpansion,
} from "./balance.ts";
import type {
  Match,
  Action,
  Side,
  Piece,
  Position,
  Move,
  Player,
} from "./types.ts";

function requireRule(
  valid: unknown,
  message = "Недопустимое действие",
): asserts valid {
  if (!valid) throw new Error(message);
}
export function create(): Match {
  const pos = initial();
  const player = (): Player => ({
    points: income,
    score: 0,
    ready: false,
    hand: [],
    used: [],
    bonus: 0,
  });
  return {
    pos,
    start: structuredClone(pos),
    round: 1,
    phase: "shop",
    players: [player(), player()],
    history: [],
    dead: [],
  };
}
const other = (s: Side): Side => (s === 0 ? 1 : 0);
const occupied = (p: Position, x: number, y: number) =>
  p.holes?.includes(y * p.w + x) ||
  p.pieces.some((f) => f.x === x && f.y === y);
function home(p: Position, s: Side, x: number, y: number, t: string) {
  const row = s ? p.h - y - 1 : y;
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    x < p.w &&
    row >= p.h - 3 &&
    row < p.h &&
    !(t === "p" && row === p.h - 1) &&
    !occupied(p, x, y)
  );
}
function* spaces(p: Position, s: Side, t: string) {
  for (let d = 0; d < 3; d++) {
    const y = s ? d : p.h - 1 - d;
    for (let x = 0; x < p.w; x++) if (home(p, s, x, y, t)) yield { x, y };
  }
}
function expand(p: Position, n: number) {
  requireRule(p.w + n <= maxWidth, `Предел ширины — ${maxWidth} клеток`);
  for (const f of p.pieces) f.x += n / 2;
  p.holes = p.holes?.map((i) => i + n * Math.floor(i / p.w) + n / 2);
  p.w += n;
}
function upgrade(f: Piece, mod: string) {
  requireRule(f.t !== "k", "Короля нельзя улучшить");
  requireRule(
    f.mods.length < maxMods,
    `Предел — ${maxMods} улучшения на фигуру`,
  );
  requireRule(
    !f.mods.includes(mod) && !(mod !== "revive" && f.mods.includes("super")),
    "Способность уже есть",
  );
  f.mods.push(mod);
}
function use(m: Match, s: Side, a: Action) {
  const p = m.pos,
    u = m.players[s],
    i = a.index!,
    x = a.x!,
    y = a.y!;
  requireRule(
    Number.isInteger(i) && i >= 0 && i < u.hand.length,
    "Выберите карту в руке",
  );
  const c = u.hand[i];
  function own(id?: string, t?: string) {
    const f = p.pieces.find((f) => f.id === id && f.s === s);
    requireRule(f && (!t || f.t === t), "Выберите подходящую свою фигуру");
    return f;
  }
  function add(t: string, x: number, y: number) {
    requireRule(home(p, s, x, y, t), "Выберите свободную клетку в своих рядах");
    p.pieces.push({ id: "extra" + p.pieces.length, s, t, x, y, mods: [] });
  }
  switch (c) {
    case 0:
      add("p", x, y);
      break;
    case 1:
      upgrade(own(a.id, "p"), "step");
      break;
    case 2:
      u.bonus += reserve;
      break;
    case 3: {
      const f = own(a.id);
      requireRule(f.t !== "q", "Ферзь уже так ходит");
      upgrade(f, "king");
      break;
    }
    case 4:
      expand(p, expansion);
      break;
    case 5: {
      const f = own(a.id),
        g = own(a.id2);
      requireRule(f !== g, "Выберите две разные фигуры");
      const old = { x: f.x, y: f.y };
      f.x = g.x;
      f.y = g.y;
      Object.assign(g, old);
      requireRule(
        [f, g].every((h) => h.t !== "p" || (h.y > 0 && h.y < p.h - 1)),
        "Пешке нельзя на крайний ряд",
      );
      break;
    }
    case 6:
      upgrade(own(a.id, "p"), "knight");
      break;
    case 7:
      upgrade(own(a.id, "b"), "knight");
      break;
    case 8:
      upgrade(own(a.id), "revive");
      break;
    case 9: {
      const pawns = p.pieces.filter(
        (f) =>
          f.s === s &&
          f.t === "p" &&
          !f.mods.some((v) => ["king", "side", "super"].includes(v)),
      );
      requireRule(pawns.length, "Все пешки уже ходят вбок");
      pawns.forEach((f) => upgrade(f, "side"));
      break;
    }
    case 10: {
      for (const t of ["n", "b"]) {
        const spot = spaces(p, s, t).next().value;
        requireRule(spot, "Нужно две свободные клетки");
        add(t, spot.x, spot.y);
      }
      break;
    }
    case 11:
      expand(p, largeExpansion);
      break;
    case 12: {
      requireRule(
        Number.isInteger(x) &&
          x >= 0 &&
          x < p.w &&
          Math.abs(y - (p.h - 1) / 2) === 0.5 &&
          Number.isInteger(y),
        "Выберите клетку двух средних рядов",
      );
      requireRule(
        !occupied(p, x, y) && !occupied(p, p.w - 1 - x, p.h - 1 - y),
        "Клетки заняты",
      );
      const holes = (p.holes ??= []);
      requireRule(holes.length + 2 <= maxHoles, "Больше клеток убрать нельзя");
      const n = p.w * y + x;
      holes.push(n, p.w * p.h - 1 - n);
      break;
    }
    case 13:
      upgrade(own(a.id), "super");
      break;
    case 14: {
      const choice = a.copy!;
      requireRule(
        choice !== 14 && u.used.includes(choice),
        "Выберите ранее применённую карту",
      );
      u.hand.push(choice);
      break;
    }
    default:
      throw new Error("Нет такой карты");
  }
  for (const side of [0, 1] as const) {
    requireRule(!check(p, side), "Нельзя начинать с шаха");
    requireRule(
      p.pieces.some(
        (f) => f.s === side && legalMoves({ ...p, turn: side }, f.id).length,
      ),
      "Нет допустимых ходов",
    );
  }
  u.used.push(c);
  u.hand.splice(i, 1);
  m.start = structuredClone(p);
}

function finish(m: Match, winner: Side | null, reason: string) {
  m.reason = reason;
  m.winner = winner;
  m.phase =
    winner !== null && ++m.players[winner].score >= wins ? "over" : "end";
}
function recall(p: Position, f: Piece, x: number, y: number): Position {
  return {
    ...p,
    turn: other(f.s),
    half: 0,
    ep: undefined,
    pieces: [
      ...p.pieces,
      { ...f, x, y, moved: true, mods: f.mods.filter((k) => k !== "revive") },
    ],
  };
}
function canRecall(m: Match) {
  for (const f of m.dead) {
    if (f.s !== m.pos.turn || !f.mods.includes("revive")) continue;
    for (const { x, y } of spaces(m.pos, f.s, f.t))
      if (!check(recall(m.pos, f, x, y), f.s)) return true;
  }
  return false;
}
function turn(m: Match, s: Side, a: Action) {
  requireRule(m.pos.turn === s, "Сейчас ход соперника");
  const previousCount = m.pos.pieces.length;
  const move: Move = { id: a.id!, x: a.x!, y: a.y! };
  if (a.type === "move") {
    if (a.promotion !== undefined) move.promotion = a.promotion;
    const next = applyMove(m.pos, move);
    m.dead.push(
      ...m.pos.pieces.filter((f) => !next.pieces.some((g) => g.id === f.id)),
    );
    m.pos = next;
  } else {
    const f = m.dead.find(
      (f) => f.id === a.id && f.s === s && f.mods.includes("revive"),
    );
    requireRule(
      f && home(m.pos, s, move.x, move.y, f.t),
      "Нельзя вернуть фигуру сюда",
    );
    m.pos = recall(m.pos, f, move.x, move.y);
    requireRule(!check(m.pos, s), "Король под шахом");
    m.dead.splice(m.dead.indexOf(f), 1);
  }
  m.last = move;
  // Enhanced pawns may move back, even though they reset the 50-move clock.
  // Captures and returns irreversibly change material or consume a return.
  if (m.pos.pieces.length !== previousCount) m.history = [];
  m.history.push(key(m.pos));
  const pending = m.dead.some((f) => f.mods.includes("revive"));
  const end = outcome(m.pos, m.history, pending);
  if (!end) return;
  if ((end.reason === "Мат" || end.reason === "Пат") && canRecall(m)) {
    if ((m.pos.half ?? 0) >= 100) finish(m, null, "Правило 50 ходов");
    else if (m.history.filter((k) => k === m.history.at(-1)).length >= 3)
      finish(m, null, "Троекратное повторение");
    return;
  }
  finish(m, end.winner, end.reason);
}

export function act(state: Match, s: Side, a: Action): Match {
  requireRule((s === 0 || s === 1) && a && typeof a === "object");
  const m = structuredClone(state),
    u = m.players[s];
  if (m.phase === "shop") {
    if (a.type === "ready") {
      u.ready = !u.ready;
      if (m.players.every((p) => p.ready)) {
        m.phase = "play";
        m.history = [key(m.pos)];
      }
    } else {
      requireRule(!u.ready, "Сначала отмените готовность");
      if (a.type === "buy") {
        requireRule(u.points >= price, "Недостаточно очков");
        u.points -= price;
        u.hand.push(draw());
      } else {
        requireRule(a.type === "card");
        use(m, s, a);
      }
    }
  } else if (m.phase === "play") {
    if (a.type === "resign") finish(m, other(s), "Сдача");
    else {
      requireRule(a.type === "move" || a.type === "revive");
      turn(m, s, a);
    }
  } else {
    requireRule(m.phase === "end" && a.type === "next");
    m.round++;
    m.phase = "shop";
    m.pos = structuredClone(m.start);
    m.dead = [];
    m.history = [];
    delete m.reason;
    delete m.winner;
    delete m.last;
    for (const p of m.players) {
      p.ready = false;
      p.points += income + p.bonus;
      p.bonus = 0;
    }
  }
  return m;
}

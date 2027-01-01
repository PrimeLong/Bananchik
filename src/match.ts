import { toss } from "./lottery.ts";
import { gemSquare } from "./engine.ts";
import { excluded } from "./cards.ts";
import {
  syncGoals,
  activate,
  allowed,
  echo,
  goal,
  remember,
  split,
  transfer,
} from "./laws.ts";
import { skip, bid, ice, locked, snow } from "./winter.ts";
import { advance } from "./events.ts";
import {
  applyMove,
  check,
  initial,
  key,
  legalMoves,
  outcome,
} from "./engine.ts";
import { deal, playDuel, autoDuel, decisionMs } from "./duel.ts";
import { cards, draw } from "./cards.ts";
import {
  price,
  income,
  startTime,
  increment,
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
export function create(config?: Match["config"]): Match {
  const pos = initial();
  const player = (): Player => ({
    points: config?.points ?? income,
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
    config,
    phase: "shop",
    players: [player(), player()],
    history: [],
    dead: [],
  };
}
const other = (s: Side): Side => (s === 0 ? 1 : 0);
const reserved = (p: Position, x: number, y: number) =>
  p.ep?.x === x && p.ep.rows.includes(y);
const occupied = (p: Position, x: number, y: number) =>
  ice(p, x, y) ||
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
function* spaces(p: Position, s: Side, t: string, forCard = false) {
  for (let d = 0; d < 3; d++) {
    const y = s ? d : p.h - 1 - d;
    for (let x = 0; x < p.w; x++)
      if (home(p, s, x, y, t) && (!forCard || !reserved(p, x, y)))
        yield { x, y };
  }
}
function reinforce(
  p: Position,
  dead: Piece[],
  freeze: boolean,
  route?: Position["order"],
) {
  const red = p.red!,
    s = red.side;
  const before = [check(p, 0), check(p, 1)];
  const spots = [...spaces(p, s, "p", true)].sort(
    (a, b) => Math.abs(a.x - (p.w - 1) / 2) - Math.abs(b.x - (p.w - 1) / 2),
  );
  for (const { x, y } of spots) {
    const cell = y * p.w + x;
    if (p.portals?.includes(cell) || cell === p.anomaly) continue;
    if (route) {
      const dx = (route.to % p.w) - (route.from % p.w),
        dy = Math.floor(route.to / p.w) - Math.floor(route.from / p.w);
      const u = x - (route.from % p.w),
        v = y - Math.floor(route.from / p.w);
      if (
        u * dy === v * dx &&
        u * dx + v * dy >= 0 &&
        u * dx + v * dy <= dx * dx + dy * dy
      )
        continue;
    }
    let id = "red-" + s + "-" + x + "-" + y;
    while ([...p.pieces, ...dead].some((u) => u.id === id)) id += "x";
    const pawn: Piece = { s, t: "p", id, x, y, moved: true, mods: [] };
    if (freeze) pawn.frozen = 1;
    p.pieces.push(pawn);
    if (
      check(p, 0) === before[0] &&
      check(p, 1) === before[1] &&
      p.pieces.some(
        (f) =>
          f.s === p.turn &&
          f.t !== "z" &&
          f.id !== id &&
          legalMoves(p, f.id).length,
      )
    ) {
      red.ids.push(id);
      return true;
    }
    p.pieces.pop();
  }
  return false;
}
function expand(
  m: Match,
  n: number,
  axis: Action["axis"] = "width",
  board = 0,
) {
  const p = m.pos,
    dx = axis === "width" ? n / 2 : 0,
    dy = axis === "height" ? n / 2 : 0;
  requireRule(
    dx + dy === n / 2 && p.w + 2 * dx <= maxWidth && p.h + 2 * dy <= maxWidth,
    "Предел доски — 16 × 16",
  );
  const shift = (i: number) =>
    (Math.floor(i / p.w) + dy) * (p.w + 2 * dx) + (i % p.w) + dx;
  if (p.red?.target !== undefined) p.red.target = shift(p.red.target);
  if (p.order) {
    p.order.from = shift(p.order.from);
    p.order.to = shift(p.order.to);
  }
  if (p.impact) {
    p.impact.cell = shift(p.impact.cell);
    if (p.impact.origin !== undefined) p.impact.origin = shift(p.impact.origin);
  }
  if (p.ep) {
    p.ep.x += dx;
    p.ep.rows = p.ep.rows.map((y: number) => y + dy);
  }
  if (m.last && (m.lastBoard ?? 0) === board) {
    m.last.x += dx;
    m.last.y += dy;
  }
  for (const f of [...p.pieces, ...m.dead]) {
    f.x += dx;
    f.y += dy;
  }
  if (p.anomaly !== undefined) p.anomaly = shift(p.anomaly);
  p.portals = p.portals?.map(shift);
  p.holes = p.holes?.map(shift);
  p.w += 2 * dx;
  p.h += 2 * dy;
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
  requireRule(!locked(p, c, i), "Карта скована льдом");
  const sealed = p.pieces
    .filter((f) => ice(p, f.x, f.y))
    .map((f) => JSON.stringify(f));

  const live = m.phase === "play";
  const wasChecked = [check(p, 0), check(p, 1)];
  function own(id?: string, t?: string) {
    const f = p.pieces.find((f) => f.id === id && f.s === s && f.t !== "z");
    requireRule(
      f && !ice(p, f.x, f.y) && (!t || f.t === t),
      "Выберите подходящую свою фигуру",
    );
    return f;
  }
  function add(t: string, x: number, y: number) {
    requireRule(
      !reserved(p, x, y) && home(p, s, x, y, t),
      "Выберите свободную клетку в своих рядах",
    );
    let n = 0;
    while (
      [
        ...p.pieces,
        ...m.dead,
        ...m.start.pieces,
        ...(m.other?.pieces ?? []),
      ].some((f) => f.id === "extra" + n)
    )
      n++;
    const f: Piece = { id: "extra" + n, s, t, x, y, mods: [] };
    if (live && p.turn === s) f.frozen = 1;
    if (t === "r" || (live && t === "p")) f.moved = true;
    p.pieces.push(f);
    return f;
  }
  switch (c) {
    case 39: {
      const hand = m.players[other(s)].hand;
      requireRule(hand.length, "У соперника пока нет карт");
      (m.recon ??= {})[s] = { id: crypto.randomUUID(), cards: [...hand] };
      break;
    }
    case 40: {
      const pawns = p.pieces.filter((f) => f.t === "p" && f.x === x);
      requireRule(pawns.length, "На этой вертикали нет пешек");
      for (const f of pawns) {
        f.t = "d";
        f.moved = true;
        if (p.ep?.id === f.id) delete p.ep;
      }
      break;
    }
    case 41: {
      const f = own(a.id);
      requireRule(f.xp === undefined, "Фигура уже набирает опыт");
      f.xp = 0;
      break;
    }
    case 35: {
      const target = a.copy!;
      requireRule(
        Number.isInteger(target) &&
          !!cards[target] &&
          !excluded(m).includes(target) &&
          excluded(m).length < cards.length - 1,
        "Выберите доступную карту. В колоде должна остаться хотя бы одна.",
      );
      (m.bans ??= []).push(target);
      break;
    }
    case 36:
      upgrade(own(a.id, "p"), "retreat");
      break;
    case 37:
      upgrade(own(a.id, "n"), "watch");
      break;
    case 38:
      upgrade(own(a.id, "b"), "vault");
      break;
    case 0:
      add("p", x, y);
      break;
    case 1:
      requireRule(!own(a.id, "p").moved, "Пешка уже ходила");
      upgrade(own(a.id, "p"), "step");
      break;
    case 2:
      u.hand = u.hand.map((id) =>
        m.bans?.includes(id) ? id : draw(Math.random, excluded(m)),
      );
      break;
    case 3: {
      const f = own(a.id);
      requireRule(f.t !== "q", "Ферзь уже так ходит");
      upgrade(f, "king");
      break;
    }
    case 4:
      expand(m, expansion, a.axis, a.board);
      break;
    case 5: {
      const f = own(a.id),
        g = own(a.id2);
      requireRule(f !== g, "Выберите две разные фигуры");
      if (live) {
        f.moved = g.moved = true;
        if (p.ep && [f.id, g.id].includes(p.ep.id)) delete p.ep;
      }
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
    case 19:
    case 10: {
      for (const t of c === 19 ? ["a", "a"] : ["n", "b"]) {
        const spot = spaces(p, s, t, true).next().value;
        requireRule(spot, "Нужно две свободные клетки");
        add(t, spot.x, spot.y);
      }
      break;
    }
    case 11:
      expand(m, largeExpansion, a.axis, a.board);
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
        !occupied(p, x, y) &&
          !occupied(p, p.w - 1 - x, p.h - 1 - y) &&
          !reserved(p, x, y) &&
          !reserved(p, p.w - 1 - x, p.h - 1 - y),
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
        choice !== 14 &&
          !excluded(m).includes(choice) &&
          u.used.includes(choice),
        "Выберите ранее применённую карту",
      );
      u.hand[i] = choice;
      break;
    }
    case 15:
      add("a", x, y);
      break;
    case 16:
      requireRule(
        p.pieces.some((f) => f.t === "z"),
        "На доске нет зомби",
      );
      p.pieces = p.pieces.filter((f) => f.t !== "z");
      break;
    case 17:
      add("r", x, y);
      break;
    case 18:
      upgrade(add("q", x, y), "super");
      break;
    case 31: {
      requireRule(p.winter === undefined, "Метель уже началась");
      for (const board of [p, m.other])
        if (board) {
          board.winter = 0;
          board.ice = [];
        }
      break;
    }
    case 32: {
      requireRule(!live, "Наследника выбирают при подготовке");
      const f = own(a.id);
      requireRule(
        f.t !== "k" &&
          !p.pieces.some((v) => v.s === s && v.mods.includes("heir")),
        "Выберите одного наследника",
      );
      upgrade(f, "heir");
      break;
    }
    case 34: {
      requireRule(
        live && !m.skips && m.request === undefined,
        "Дождитесь партии и завершения пропусков",
      );
      const pool = [12, 13, 18, 19, 30, 31].filter(
        (id) =>
          !excluded(m).includes(id) && (id !== 31 || p.winter === undefined),
      );
      requireRule(pool.length, "Нет доступных трофеев");
      m.auction = {
        turn: s,
        offer: 0,
        started: Date.now(),
        until: Date.now() + 15000,
        card: pool[Math.floor(Math.random() * pool.length)],
      };
      delete m.since;
      u.used.push(c);
      u.hand.splice(i, 1);
      clearUndo(m);
      return;
    }
    case 30:
      requireRule(!p.red, "Красная угроза уже действует");
      p.red = { side: s, left: 10, ids: [] };
      requireRule(
        reinforce(
          p,
          [...m.dead, ...(m.other?.pieces ?? [])],
          live && s === p.turn,
        ),
        "Нет безопасного места для пешки",
      );
      break;
    case 29:
      requireRule(
        live && !m.duel && m.request === undefined,
        "Дуэль доступна только во время игры",
      );
      m.duel = deal(s, Date.now());
      delete m.since;
      delete m.event;
      u.used.push(c);
      u.hand.splice(i, 1);
      clearUndo(m);
      return;
    default:
      requireRule(c === 33 || (c >= 20 && c <= 28));
      activate(m, c, s);
      u.used.push(c);
      u.hand.splice(i, 1);
      clearUndo(m);
      return;
  }
  requireRule(
    sealed.every((str) => p.pieces.some((f) => JSON.stringify(f) === str)),
    "Фигура скована льдом",
  );
  for (const side of [0, 1] as const) {
    if (p.parallel && !p.pieces.some((f) => f.s === side && f.t === "k"))
      continue;
    requireRule(
      (live && wasChecked[side]) || !check(p, side),
      "Картой нельзя поставить шах",
    );
    requireRule(
      p.pieces.some(
        (f) =>
          f.s === side &&
          f.t !== "z" &&
          legalMoves({ ...p, turn: side }, f.id).length,
      ),
      "Нет допустимых ходов",
    );
  }
  u.used.push(c);
  if (c !== 2 && c !== 14) u.hand.splice(i, 1);
  if (!live) {
    m.start = structuredClone(p);
    if (m.other) split(m);
  } else {
    clearUndo(m);
    if (c !== 2 && c !== 14) m.history = [key(p)];
  }
}

function finish(m: Match, winner: Side | null, reason: string) {
  clearUndo(m);
  delete m.since;
  m.reason = reason;
  m.winner = winner;
  if (winner !== null) {
    const time = Math.max(0, Date.now() - (m.started ?? Date.now()));
    const base = m.config ? ([0, 5, 8, 12, 17, 23][m.config.level] ?? 12) : 16;
    const rules = m.config;
    const variety =
      rules?.points === 0
        ? 0
        : 1 - (rules?.disabled.length ?? 0) / cards.length;
    const factor = rules
      ? (rules.wins === 1 ? 0.45 : 1 + 0.15 * (rules.wins - 2)) *
        (rules.minutes === 0 ? 0.92 : 1) *
        (rules.randomColor ? 1.08 : 1) *
        (0.15 + 0.85 * variety)
      : 1;
    const amount = Math.max(
      1,
      Math.round((base + Math.min(12, Math.floor(time / 60000))) * factor),
    );
    for (const side of [winner, other(winner)]) {
      if (rules && rules.color !== side) continue;
      const loss = side !== winner;
      if (loss && reason === "Сдача" && !m.ply) continue;
      (m.awards ??= []).push({
        id: crypto.randomUUID(),
        round: m.round,
        side,
        loss,
        amount: loss ? Math.max(1, Math.round(amount / 4)) : amount,
      });
    }
  }
  m.phase =
    winner !== null && ++m.players[winner].score >= (m.config?.wins ?? wins)
      ? "over"
      : "end";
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
export function recallSquares(m: Match, f: Piece, b: number) {
  const p = b ? m.other! : m.pos;
  return [...spaces(p, f.s, f.t)]
    .filter(
      ({ x, y }) =>
        allowed(m, f.s, { type: "revive", id: f.id, x, y, board: b }) &&
        !check(recall(p, f, x, y), f.s),
    )
    .map(({ x, y }) => y * p.w + x);
}
function canRecall(m: Match) {
  for (const f of m.dead) {
    if (f.s !== m.pos.turn || !f.mods.includes("revive")) continue;
    for (const { x, y } of spaces(m.pos, f.s, f.t))
      if (!check(recall(m.pos, f, x, y), f.s)) return true;
  }
  return false;
}
function swap(m: Match) {
  requireRule(m.other);
  const primary = m.pos;
  m.pos = m.other;
  m.other = primary;
  const history = m.history;
  m.history = m.history2 ?? [];
  m.history2 = history;
}
function playCard(m: Match, s: Side, a: Action) {
  const c = m.players[s].hand[a.index!];
  requireRule(!excluded(m).includes(c), "Карта запрещена до конца раунда");
  if (c >= 20 && c <= 35 && c !== 30) return use(m, s, a);
  requireRule(!m.results || m.results[a.board ?? 0] === -1);
  if (a.board) {
    requireRule(m.phase === "play");
    swap(m);
  }
  use(m, s, a);
  if (a.board) swap(m);
}
function turn(m: Match, s: Side, a: Action) {
  if (!allowed(m, s, a))
    throw Error(
      m.laws?.length && allowed({ ...m, laws: [] }, s, a)
        ? "Ход недоступен из-за действующего закона. Выберите другой ход."
        : "Ход недоступен",
    );
  const b = a.board ?? 0;
  if (b) swap(m);
  const f = (a.type === "revive" ? m.dead : m.pos.pieces).find(
    (f) => f.id === a.id,
  )!;
  requireRule(!f?.frozen, "Новая фигура сможет ходить со следующего хода");
  const origin = f.y * m.pos.w + f.x;
  const oldDead = m.dead.length;
  const previousCount = m.pos.pieces.length;
  const move: Move = { id: a.id!, x: a.x ?? f.x, y: a.y ?? f.y };
  if (a.type === "transfer") {
    requireRule(m.other && m.results?.[1 - b] === -1);
    transfer(m.pos, m.other, f);
    m.history2 = [];
  } else if (a.type === "move") {
    requireRule(Number.isInteger(a.x) && Number.isInteger(a.y));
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
    requireRule(
      !check(m.pos, s),
      "Возвращение сюда не защищает короля. Выберите отмеченную клетку.",
    );
    m.dead.splice(m.dead.indexOf(f), 1);
  }
  const capture = m.dead.length > oldDead;
  remember(m, f, a, capture);
  const landed = m.pos.pieces.find((t) => t.id === move.id);
  if (a.type === "move" && f.xp !== undefined && landed) {
    const prev = b ? m.undo?.other : m.undo?.pos;
    const gem = prev && gemSquare(prev, f);
    landed.xp =
      f.xp + 1 + (capture ? 2 : 0) + (gem?.x === a.x && gem?.y === a.y ? 3 : 0);
  }
  m.last = landed ? { ...move, x: landed.x, y: landed.y } : move;
  m.lastBoard = b;
  m.ply = (m.ply ?? 0) + 1;
  for (const pos of [m.pos, m.other])
    for (const unit of pos?.pieces ?? [])
      if (unit.t !== "z" && unit.s === s) delete unit.frozen;
  const lost = advance(m, () => {
    m.seed = (Math.imul(m.seed ?? 1, 1664525) + 1013904223) >>> 0;
    return m.seed / 4294967296;
  });
  if (lost !== undefined) {
    if (b) swap(m);
    finish(m, other(lost), "Зомби заразил короля");
    return;
  }
  if (m.pos.pieces.length !== previousCount) m.history = [];
  if (m.other) {
    m.other.turn = m.pos.turn;
    delete m.other.ep;
    if (a.type === "transfer") m.history2 = [key(m.other)];
  }
  if (b) swap(m);
  for (const [i, pos] of [m.pos, m.other].entries()) {
    if (!pos) continue;
    delete pos.order;
    delete pos.impact;
    const red = pos.red;
    if (!red || (m.results && m.results[i] !== -1)) continue;
    let changed = false;
    if (s === red.side) {
      if (i === b && a.type === "move" && landed)
        pos.order = {
          from: origin,
          to: landed.y * pos.w + landed.x,
          ply: m.ply,
        };
      if (--red.left <= 0) {
        delete pos.red;
        continue;
      }
      if (red.ids.length < 6)
        changed = reinforce(
          pos,
          [...m.dead, ...(i ? m.pos.pieces : (m.other?.pieces ?? []))],
          false,
          pos.order,
        );
      if ([7, 4, 1].includes(red.left)) {
        const targets = pos.pieces
          .filter((v) => v.s !== s && v.t === "p" && !ice(pos, v.x, v.y))
          .sort(
            (a, b) =>
              Math.abs(a.x - (pos.w - 1) / 2) - Math.abs(b.x - (pos.w - 1) / 2),
          );
        const victim = targets[(red.left + m.ply) % targets.length];
        if (victim) red.target = victim.y * pos.w + victim.x;
      }
    } else if (red.target !== undefined) {
      const cell = red.target;
      delete red.target;
      const victim = pos.pieces.find(
        (v) => v.t === "p" && v.s === s && v.y * pos.w + v.x === cell,
      );
      if (victim && !ice(pos, victim.x, victim.y)) {
        const candidate = {
          ...pos,
          pieces: pos.pieces.filter((v) => v !== victim),
        };
        if (
          !check(candidate, 0) &&
          !check(candidate, 1) &&
          !check(pos, 0) &&
          !check(pos, 1) &&
          candidate.pieces.some(
            (v) =>
              v.s === pos.turn &&
              v.t !== "z" &&
              legalMoves(candidate, v.id).length,
          )
        ) {
          pos.pieces = candidate.pieces;
          if (pos.ep?.id === victim.id) delete pos.ep;
          m.dead.push(victim);
          pos.half = 0;
          changed = true;
        }
      }
      const king = pos.pieces.find((v) => v.t === "k" && v.s === red.side);
      pos.impact = {
        cell,
        ply: m.ply,
        hit: changed,
        origin: king ? king.y * pos.w + king.x : undefined,
      };
    }
    if (changed) {
      if (i) m.history2 = [key(pos)];
      else m.history = [key(pos)];
    }
  }
  echo(m, other(s));
  const cold = new Set<Side>();
  for (const p of [m.pos, m.other])
    if (p) {
      snow(p);
      for (const f of p.pieces)
        if (f.t === "k" && ice(p, f.x, f.y)) cold.add(f.s);
    }
  if (cold.size)
    return finish(
      m,
      cold.size === 2 ? null : cold.has(0) ? 1 : 0,
      "Король замёрз",
    );

  const won = goal(m, s, a, capture);
  if (won) {
    finish(
      m,
      won.s,
      "Цель победы · " + cards[won.id].name + " — " + cards[won.id].desc,
    );
    return;
  }
  for (const i of m.other ? [0, 1] : [0]) {
    if (m.results && m.results[i] !== -1) continue;
    if (i) swap(m);
    if (i === b && m.history.at(-1) !== key(m.pos)) m.history.push(key(m.pos));
    let end = outcome(
      m.pos,
      m.history,
      m.dead.some((f) => f.mods.includes("revive")),
    );
    if (
      end?.reason === "Мат" &&
      m.other &&
      m.pos.pieces.some((f) => {
        if (f.s !== m.pos.turn || f.t === "z" || f.frozen) return false;
        const from = structuredClone(m.pos);
        try {
          transfer(
            from,
            structuredClone(m.other!),
            from.pieces.find((v) => v.id === f.id)!,
          );
          return true;
        } catch {
          return false;
        }
      })
    )
      end = null;
    if (end?.reason === "Мат" && !canRecall(m)) {
      const loser = m.pos.turn;
      for (const board of [m.pos, m.other])
        if (board) {
          const heir = board.pieces.find(
            (f) =>
              f.s === loser && f.mods.includes("heir") && !ice(board, f.x, f.y),
          );
          if (!heir) continue;
          m.pos.pieces = m.pos.pieces.filter(
            (f) => f.s !== loser || f.t !== "k",
          );
          heir.t = "k";
          heir.mods = [];
          heir.moved = true;
          delete heir.frozen;
          m.event = "Наследник · новый король";
          m.history = [];
          m.history2 = [];
          end = outcome(board, [], true);
          break;
        }
    }
    const rescued =
      end && (end.reason === "Мат" || end.reason === "Пат") && canRecall(m);
    if (i) swap(m);
    if (!end || rescued) continue;
    if (m.other && end.reason === "Пат") {
      const side = m.pos.turn;
      if (
        [m.pos, m.other].some((p, i) =>
          p.pieces.some((f) => {
            if (f.s !== side || f.t === "z" || f.frozen) return false;
            if (legalMoves(p, f.id).length) return true;
            try {
              const from = structuredClone(p);
              transfer(
                from,
                structuredClone(i ? m.pos : m.other!),
                from.pieces.find((v) => v.id === f.id)!,
              );
              return true;
            } catch {
              return false;
            }
          }),
        )
      )
        continue;
    }
    return finish(m, end.winner, end.reason);
  }
  skip(m);
}

function clearUndo(m: Match) {
  delete m.undo;
  delete m.request;
  delete m.canUndo;
}

function charge(m: Match, now: number) {
  if (!m.clock || m.since === undefined) return;
  if (!m.config || m.config.color === m.pos.turn)
    m.clock[m.pos.turn] = Math.max(
      0,
      m.clock[m.pos.turn] - Math.max(0, now - m.since),
    );
  m.since = Math.max(now, m.since);
}

export function expire(state: Match, now = Date.now()): Match {
  if (state.auction) {
    if (now < state.auction.until) return state;
    const m = structuredClone(state);
    bid(m, 0, now);
    return m;
  }
  if (state.phase === "play" && state.duel) {
    const d = state.duel;
    if (now < (d.deadline ?? d.started + decisionMs)) return state;
    const m = structuredClone(state);
    playDuel(
      m,
      d.turn,
      d.table.length ? { type: "pass" } : autoDuel(d, 2),
      now,
    );
    return m;
  }
  if (
    state.phase === "play" &&
    state.prize &&
    now >= state.prize.started + 15000
  ) {
    const m = structuredClone(state);
    const { side, choices, started } = state.prize;
    m.players[side].hand.push(choices[0]);
    if (m.started) m.started += Math.max(0, now - started);
    delete m.prize;
    m.since = now;
    return m;
  }
  const s = state.pos.turn;
  if (
    (state.config && state.config.color !== s) ||
    state.phase !== "play" ||
    !state.clock ||
    state.since === undefined ||
    now - state.since < state.clock[s]
  )
    return state;
  const m = structuredClone(state);
  charge(m, now);
  finish(m, other(s), "Время истекло");
  syncGoals(m);
  return m;
}

function buy(m: Match, p: Player) {
  requireRule(p.points >= price, "Недостаточно очков");
  p.points -= price;
  p.hand.push(draw(Math.random, excluded(m)));
}

export function act(state: Match, s: Side, a: Action): Match {
  requireRule((s === 0 || s === 1) && a && typeof a === "object");
  const now = Date.now();
  const expired = expire(state, now);
  if (expired !== state || a.type === "tick") return expired;
  const m = structuredClone(state),
    u = m.players[s];
  if (m.phase === "shop") {
    if (a.type === "ready") {
      u.ready = !u.ready;
      u.bonus = a.copy === 1 ? 1 : 0;
      if (m.players.every((p) => p.ready)) {
        for (const p of m.players)
          while (
            !p.bonus &&
            p.points >= price &&
            excluded(m).length < cards.length
          )
            buy(m, p);
        m.phase = "play";
        const time = m.config ? m.config.minutes * 60000 : startTime;
        if (time > 0) m.clock = [time, time];
        m.seed = Math.floor(Math.random() * 4294967296);
        if (m.other) split(m);
        m.since = now;
        m.roundId = crypto.randomUUID();
        m.started = now;
        m.ply = 0;
        m.history = [key(m.pos)];
      }
    } else {
      requireRule(!u.ready, "Сначала отмените готовность");
      if (a.type === "buy") buy(m, u);
      else {
        requireRule(a.type === "card");
        playCard(m, s, a);
      }
    }
  } else if (m.phase === "play") {
    if (m.auction) {
      const lot = m.auction;
      requireRule(
        a.type === "bid" &&
          lot.turn === s &&
          (a.index === 0 || a.index === lot.offer + 1) &&
          a.index <= 5,
        "Дождитесь очереди и повысьте цену на один ход или уступите",
      );
      bid(m, a.index!, now);
      return m;
    }
    if (m.prize) {
      const { side, choices, started } = m.prize;
      requireRule(
        s === side &&
          a.type === "claim" &&
          a.index !== undefined &&
          choices.includes(a.index),
      );
      m.players[s].hand.push(a.index!);
      if (m.started) m.started += Math.max(0, now - started);
      delete m.prize;
      m.since = now;
      return m;
    }
    if (m.duel) {
      playDuel(m, s, a, now);
      return m;
    }
    requireRule(
      !m.skips?.[s] || a.type === "resign",
      "Вы пропускаете ходы по итогам аукциона",
    );
    charge(m, now);
    switch (a.type) {
      case "draw":
        requireRule(
          !m.config && m.drawOffer === undefined && m.request === undefined,
          "Предложение уже отправлено",
        );
        m.drawOffer = s;
        break;
      case "agree":
        requireRule(m.drawOffer === other(s), "Нет предложения ничьей");
        delete m.drawOffer;
        finish(m, null, "Ничья по соглашению");
        break;
      case "reject":
        requireRule(m.drawOffer !== undefined, "Нет предложения ничьей");
        delete m.drawOffer;
        break;
      case "resign":
        finish(m, other(s), "Сдача");
        break;
      case "card":
        playCard(m, s, a);
        break;
      case "request":
        requireRule(
          m.drawOffer === undefined &&
            m.undo &&
            m.request === undefined &&
            s === m.undo.pos.turn,
          "Нельзя запросить отмену",
        );
        m.request = s;
        break;
      case "accept":
      case "decline": {
        requireRule(m.undo && m.request === other(s), "Нет запроса соперника");
        if (a.type === "accept") {
          const back = m.undo;
          back.clock = m.clock;
          back.since = m.since;
          if (back.clock && (!back.config || back.config.color === m.request))
            back.clock[m.request] -= increment;
          return back;
        }
        clearUndo(m);
        break;
      }
      case "transfer":
      case "move":
      case "revive": {
        clearUndo(m);
        delete m.drawOffer;
        m.undo = structuredClone(m);
        m.canUndo = true;
        if (m.clock && (!m.config || m.config.color === s))
          m.clock[s] += increment;
        turn(m, s, a);
        break;
      }
      default:
        throw new Error("Недопустимое действие");
    }
  } else {
    requireRule(m.phase === "end" && a.type === "next");
    if (m.flip !== undefined) toss(m);
    delete m.drawOffer;
    delete m.recon;
    m.round++;
    m.phase = "shop";
    m.pos = initial();
    m.start = structuredClone(m.pos);
    m.dead = [];
    m.history = [];
    delete m.pendingSkip;
    delete m.skips;
    delete m.auction;
    delete m.roundId;
    delete m.started;
    delete m.laws;
    delete m.hiddenLaws;
    delete m.goals;
    delete m.bans;
    delete m.memory;
    delete m.cancelled;
    delete m.other;
    delete m.results;
    delete m.history2;
    delete m.lastBoard;
    delete m.seed;
    delete m.event;
    delete m.ply;
    delete m.clock;
    delete m.since;
    delete m.reason;
    delete m.winner;
    delete m.last;
    for (const p of m.players) {
      p.ready = false;
      p.used = [];
      p.points += m.config?.points ?? income;
      p.bonus = 0;
    }
  }
  syncGoals(m);
  return m;
}

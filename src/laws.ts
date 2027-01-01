import type { Action, Match, Piece, Side, Position } from "./types.ts";
import { applyMove, legalMoves, key, check, gate } from "./engine.ts";

import { ice } from "./winter.ts";
export function split(m: Match) {
  const p = structuredClone(m.pos);
  m.pos.parallel = p.parallel = true;
  p.pieces = [];
  delete p.ep;
  delete p.red;
  delete p.impact;
  delete p.order;
  delete p.anomaly;
  delete p.portals;
  p.holes = [];
  m.other = p;
  m.results = [-1, -1];
  m.history2 = [key(p)];
}
function active(m: Match, id: number) {
  return m.laws?.some((l) => l.id === id);
}
export function activate(m: Match, id: number, s: Side) {
  if (id <= 22) {
    const goals = (m.goals ??= []);
    if (goals.some((g) => g.id === id)) throw Error("Цель уже действует");
    for (const s of [0, 1] as const)
      goals.push({ id, s, progress: 0, target: [3, 4, 1][id - 20] });
  } else if (id === 28) {
    const last = m.laws?.pop();
    if (!last) throw Error("Нет действующих законов");
    if (last.id === 27 && m.other) {
      if (m.other.pieces.some((f) => f.t === "k"))
        throw Error("Сначала верните королей в первый мир");
      delete m.pos.parallel;
      if (m.results?.[0] !== -1) {
        m.pos = m.other;
        m.history = m.history2 ?? [];
      }
      delete m.other;
      delete m.history2;
      delete m.results;
      delete m.last;
      for (const v of m.memory ?? [])
        if (v) {
          if (!m.pos.pieces.some((f) => f.id === v.id)) v.echo = false;
          v.board = 0;
        }
    }
    if (last.id === 23) for (const v of m.memory ?? []) if (v) v.echo = false;
    m.cancelled = (m.cancelled ?? 0) + 1;
  } else {
    if (active(m, id)) throw Error("Закон уже действует");
    (m.laws ??= []).push({ id, s });
    if (id === 27) {
      if (check(m.pos, 0) || check(m.pos, 1))
        throw Error("Сначала устраните шах");
      split(m);
    }
  }
}
export function allowed(m: Match, s: Side, a: Action): boolean {
  const b = a.board ?? 0,
    p = b ? m.other : m.pos,
    q = b ? m.pos : m.other;
  if (!p || p.turn !== s || (m.results && m.results[b] !== -1)) return false;
  if (q && m.results?.[1 - b] === -1 && check(q, s)) return false;
  const f = (a.type === "revive" ? m.dead : p.pieces).find(
    (x) => x.id === a.id && x.s === s && x.t !== "z",
  );
  if (!f) return false;
  const last = m.memory?.[s];
  if (!last) return true;
  const restricted = (v: Piece, x?: number, y?: number) => {
    if (active(m, 24) && v.id === last.id) return true;
    if (active(m, 26) && last.count % 3 === 2 && last.t === v.t) return true;
    if (active(m, 25) && last.capture && x !== undefined && y !== undefined) {
      return (
        p!.pieces.some(
          (t) =>
            t !== v &&
            ((v.t === "d" &&
              Math.abs(v.x - x) === 2 &&
              Math.abs(v.y - y) === 2 &&
              2 * t.x === v.x + x &&
              2 * t.y === v.y + y) ||
              (t.x === x && t.y === y) ||
              gate(p!, x, y) === t.x + p!.w * t.y),
        ) ||
        (v.t === "p" &&
          p!.ep?.x === x &&
          p!.ep.rows.includes(y) &&
          Math.abs(v.x - x) === 1 &&
          v.y + (s ? 1 : -1) === y)
      );
    }
    return false;
  };
  if (!restricted(f, a.x, a.y)) return true;
  // Do not immobilize a player when the laws exclude every normal reply.
  return !p.pieces.some(
    (v) =>
      v.s === s &&
      v.t !== "z" &&
      legalMoves(p, v.id).some((t) => !restricted(v, t.x, t.y)),
  );
}
export function remember(m: Match, f: Piece, a: Action, capture: boolean) {
  const memory = (m.memory ??= []);
  memory[f.s] = {
    id: f.id,
    t: f.t,
    board: a.board ?? 0,
    dx: (a.x ?? f.x) - f.x,
    dy: (a.y ?? f.y) - f.y,
    count: (memory[f.s]?.count ?? 0) + 1,
    capture,
    echo: !!active(m, 23) && a.type === "move",
  };
}
export function echo(m: Match, s: Side) {
  const v = m.memory?.[s];
  if (!v?.echo) return;
  v.echo = false;
  const p = v.board ? m.other : m.pos;
  if (
    !p ||
    (m.results && m.results[v.board] !== -1) ||
    (!v.dx && !v.dy) ||
    check(p, s)
  )
    return;
  const f = p.pieces.find((f) => f.id === v.id);
  if (!f) return;
  const move = legalMoves(p, v.id).find(
    (t) => t.x === f.x + v.dx && t.y === f.y + v.dy,
  );
  if (!move) return;
  const q = applyMove(p, move);
  if (check(q, q.turn)) return;
  q.turn = s;
  delete q.ep;
  if (!q.pieces.some((t) => t.s === s && legalMoves(q, t.id).length)) return;
  const victim = p.pieces.find((t) => !q.pieces.some((u) => u.id === t.id));
  if (victim) {
    m.dead.push(victim);
    v.capture = true;
  }
  if (v.board) {
    m.other = q;
    m.history2 = [key(q)];
  } else {
    m.pos = q;
    m.history = [key(q)];
  }
}

// Also upgrade saved rounds that predate shared objectives.
export function syncGoals(m: Match) {
  if (!m.goals?.length) return;
  const army = m.pos.pieces.filter((f) => f.t !== "z");
  for (const g of [...m.goals])
    if (!m.goals.some((o) => o.id === g.id && o.s !== g.s))
      m.goals.push({ ...g, s: g.s === 0 ? 1 : 0, progress: 0 });
  for (const g of m.goals) {
    if (g.id === 21)
      g.progress = Math.max(
        0,
        Math.min(
          4,
          army.reduce((n, f) => n + (f.s === g.s ? 1 : -1), 0),
        ),
      );
    if (
      g.id === 20 &&
      army
        .filter(
          (f) =>
            Math.abs(f.x - (m.pos.w - 1) / 2) < 1 &&
            Math.abs(f.y - (m.pos.h - 1) / 2) < 1,
        )
        .reduce((n, f) => n + (f.s === g.s ? 1 : -1), 0) <= 0
    )
      g.progress = 0;
  }
}
export function goal(m: Match, s: Side, a: Action, capture: boolean) {
  syncGoals(m);
  const p = m.pos;
  for (const g of m.goals ?? []) {
    const army = p.pieces.filter((f) => f.t !== "z");
    const advantage = (list: Piece[]) =>
      list.reduce((n, f) => n + (f.s === g.s ? 1 : -1), 0);
    if (g.id === 20) {
      const center = army.filter(
        (f) =>
          Math.abs(f.x - (p.w - 1) / 2) < 1 &&
          Math.abs(f.y - (p.h - 1) / 2) < 1,
      );
      if (advantage(center) <= 0) g.progress = 0;
      else if (g.s === s && !a.board) g.progress++;
    } else if (g.id === 21) {
      if (!capture || a.board || g.s !== s) continue;
    } else if (g.s === s && !a.board && a.type === "move") {
      const f = army.find((f) => f.id === a.id);
      if (f && f.t !== "k")
        g.progress = Math.max(
          g.progress,
          Math.round(((s ? f.y : p.h - 1 - f.y) / (p.h - 1)) * 100) / 100,
        );
    }
    if (g.progress >= g.target) return g;
  }
}

export function transfer(p: Position, q: Position, f: Piece) {
  if (
    !q ||
    ice(p, f.x, f.y) ||
    ice(q, f.x, f.y) ||
    f.x >= q.w ||
    f.y >= q.h ||
    q.holes?.includes(f.x + q.w * f.y) ||
    q.pieces.some((v) => v.x === f.x && v.y === f.y)
  )
    throw Error("Переброска недоступна");
  p.pieces = p.pieces.filter((v) => v.id !== f.id);
  q.pieces.push({ ...f, moved: true });
  if (check(p, f.s) || check(q, f.s)) throw Error("Король под шахом");
  p.turn = q.turn = f.s === 0 ? 1 : 0;
  if (check(p, p.turn) && check(q, q.turn))
    throw Error("Двойной шах на двух досках");
  delete p.ep;
  delete q.ep;
  p.half = q.half = 0;
}

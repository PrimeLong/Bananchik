import { excluded } from "./cards.ts";
import { front, ice, untilIce, iceStep } from "./winter.ts";
import type { Match, Side, Action, Piece, Position } from "./types.ts";
import { act } from "./match.ts";
import { check, legalMoves, gate } from "./engine.ts";
import { price } from "./balance.ts";
import { cards } from "./cards.ts";

const weights: Record<string, number> = {
  d: 150,
  p: 100,
  n: 315,
  b: 335,
  r: 500,
  q: 920,
  k: 0,
  z: 0,
  a: 570,
};
function worth(f: Piece) {
  const base = weights[f.t] ?? 100;
  return (
    (f.mods.includes("super") ? 1280 : base) +
    f.mods.reduce(
      (n, v) =>
        n +
        (v === "revive"
          ? base * 0.44
          : v === "knight"
            ? 195
            : v === "king"
              ? 95
              : v === "side"
                ? 35
                : 0),
      0,
    ) +
    (f.high ? 45 : 0)
  );
}
function center(p: Position, x: number, y: number) {
  return 8 - Math.abs(x - (p.w - 1) / 2) - Math.abs(y - (p.h - 1) / 2);
}
const schedules = new Map<string, number[]>();
function coldIn(p: Position, f: Piece) {
  const key = p.w + "x" + p.h;
  if (!schedules.has(key)) {
    const times = new Array(p.w * p.h).fill(Infinity);
    front(p).forEach(
      (cell, i) => (times[cell] = times[times.length - 1 - cell] = i),
    );
    schedules.set(key, times);
  }
  return (
    untilIce(p.winter!) +
    iceStep * (schedules.get(key)![f.x + p.w * f.y] - (p.ice?.length ?? 0) / 2)
  );
}
function distanceToHeat(p: Position, f: Piece) {
  return Math.max(
    0,
    Math.abs(f.x - (p.w - 1) / 2) - 1.5,
    Math.abs(f.y - (p.h - 1) / 2) - 1.5,
  );
}
// Score exits from the visible position. A blocked king needs an opening
// move before it can spend a turn walking into the last ring to freeze.
function evacuate(m: Match, s: Side, rejected: Action[]) {
  const boards = [m.pos, m.other];
  const location = boards.find((p) =>
    p?.pieces.some((f) => f.t === "k" && f.s === s),
  );
  const king = location?.pieces.find((f) => f.t === "k" && f.s === s);
  if (
    !location ||
    location.winter === undefined ||
    !king ||
    (!distanceToHeat(location, king) && coldIn(location, king) > 5)
  )
    return;
  const remaining = coldIn(location, king);
  if (
    distanceToHeat(location, king) > 1 &&
    remaining > Math.max(10, distanceToHeat(location, king) * 2 + 6)
  )
    return;
  let best: Action | undefined,
    score = -Infinity;
  for (const { a, rank } of moves(m, s, rejected)) {
    const child = simulate(m, s, a);
    if (!child) continue;
    if (child.winner === s) return a;
    if (child.winner !== undefined && child.winner !== null) continue;
    const p = [child.pos, child.other].find((p) =>
      p?.pieces.some((f) => f.id === king.id),
    );
    const f = p?.pieces.find((v) => v.id === king.id);
    if (!p || !f) continue;
    const left = coldIn(p, f),
      dist = distanceToHeat(p, f);
    let route = 0;
    if (dist > 0 && left > 1) {
      for (const step of legalMoves({ ...p, turn: s }, f.id)) {
        const exit = gate(p, step.x, step.y) ?? step.y * p.w + step.x;
        const next = { ...f, x: exit % p.w, y: Math.floor(exit / p.w) };
        if (coldIn(p, next) <= 3) continue;
        route = Math.max(route, distanceToHeat(p, next) < dist ? 3 : 1);
      }
    }
    const value =
      (dist === 0 ? 50000 : 0) +
      (left <= 1 ? -60000 : 0) -
      dist * 2200 +
      route * 1200 +
      Math.min(left, 14) * (remaining <= 5 ? 300 : 65) +
      Math.min(rank, 500) +
      (child.phase === "play" ? 0 : -10000);
    if (value > score) {
      score = value;
      best = a;
    }
  }
  return best;
}
function evaluate(m: Match, s: Side) {
  if (m.phase === "end" || m.phase === "over")
    return m.winner == null ? 0 : m.winner === s ? 100000 : -100000;
  let score = 0;
  for (const [b, p] of [m.pos, m.other].entries()) {
    if (!p) continue;
    const result = m.results?.[b];
    if (result !== undefined && result !== -1) {
      score += result === null ? 0 : result === s ? 9000 : -9000;
      continue;
    }
    const hazards = p.pieces.filter((f) => f.t === "z");
    for (const f of p.pieces) {
      if (f.t === "z") continue;
      const advancement = f.s ? f.y : p.h - 1 - f.y;
      let value =
        worth(f) +
        center(p, f.x, f.y) * (f.t === "k" ? -9 : f.t === "n" ? 9 : 4);
      if (f.t === "p") value += advancement ** 2 * 3;
      if (f.t === "k" && f.moved && (f.x === 2 || f.x === p.w - 2)) value += 48;
      if (
        hazards.some(
          (z) =>
            !z.frozen &&
            Math.max(Math.abs(z.x - f.x), Math.abs(z.y - f.y)) <= 1,
        )
      )
        value -= f.t === "k" ? 20000 : worth(f) * 0.65;
      if (p.winter !== undefined) {
        const left = coldIn(p, f);
        if (ice(p, f.x, f.y)) value = 0;
        else if (f.t === "k")
          value -=
            distanceToHeat(p, f) * 350 +
            (left <= 2 ? 40000 : left <= 5 ? 3000 : 0);
        else if (left <= 2) value *= 0.12;
      }
      score += f.s === s ? value : -value;
    }
    if (check(p, p.turn)) score += p.turn === s ? -45 : 45;
  }
  for (const g of m.goals ?? [])
    score += (g.s === s ? 1 : -1) * 450 * (g.progress / g.target) ** 2;
  return score;
}
function* empty(p: Position, s: Side, middle = false) {
  for (let d = 0; d < (middle ? 1 : 3); d++) {
    const y = middle ? Math.floor(p.h / 2) : s ? 2 - d : p.h - 3 + d;
    for (let x = 0; x < p.w; x++)
      if (
        !p.pieces.some((f) => f.x === x && f.y === y) &&
        !p.holes?.includes(y * p.w + x)
      )
        yield { x, y };
  }
}
function targets(m: Match, p: Position, s: Side, c: number): Partial<Action>[] {
  const army = p.pieces.filter((f) => f.s === s && f.t !== "z");
  if (c === 35)
    return cards
      .map((_, i) => i)
      .filter((i) => !excluded(m).includes(i) && !m.players[s].hand.includes(i))
      .sort((a, b) => priority(b) - priority(a))
      .map((copy) => ({ copy }));
  if (c === 39) return m.players[1 - s].hand.length ? [{}] : [];
  if (c === 40)
    return p.pieces
      .filter((f) => f.t === "p" && f.s === s)
      .map((f) => ({ x: f.x }));
  if (c === 41)
    return army
      .filter((f) => f.xp === undefined)
      .sort((a, b) => Number(b.t === "n") - Number(a.t === "n"))
      .map((f) => ({ id: f.id }));
  if (c >= 36)
    return army.filter((f) => f.t === "pnb"[c - 36]).map((f) => ({ id: f.id }));
  if ([0, 12, 15, 17, 18].includes(c))
    return [...empty(p, s, c === 12)].sort(
      (a, b) => center(p, b.x, b.y) - center(p, a.x, a.y),
    );
  if (c === 4 || c === 11) return [{ axis: "width" }, { axis: "height" }];
  if (c === 14)
    return [...new Set(m.players[s].used)]
      .filter((id) => id !== 14)
      .sort((a, b) => priority(b) - priority(a))
      .map((copy) => ({ copy }));
  if (c === 5)
    return army.flatMap((f, i) =>
      army
        .slice(i + 1)
        .filter((g) => g.t !== f.t && g.t !== "k" && f.t !== "k" && g.y === f.y)
        .map((g) => ({ id: f.id, id2: g.id })),
    );
  if ([1, 3, 6, 7, 8, 13, 32].includes(c))
    return army
      .filter(
        (f) =>
          f.t !== "k" &&
          (![1, 6, 7].includes(c) || f.t === (c === 7 ? "b" : "p")),
      )
      .sort(
        (a, b) =>
          (worth(b) - worth(a)) * (c === 8 ? 1 : -1) +
          center(p, b.x, b.y) -
          center(p, a.x, a.y),
      )
      .map(({ id }) => ({ id }));
  return [{}];
}
function priority(c: number) {
  return (
    [
      3, 3, 0, 5, 2, 1, 6, 6, 7, 7, 9, 2, 1, 10, 8, 6, 8, 7, 11, 10, 6, 5, 7, 4,
      3, 3, 3, 4, 5, 8, 10, 10, 8, 4, 7, 5, 3, 3, 6,
    ][c] ?? 0
  );
}
function simulate(m: Match, s: Side, a: Action) {
  try {
    return act(m, s, a);
  } catch {
    return null;
  }
}
function same(a: Action, b: Action) {
  return (
    a.type === b.type &&
    a.id === b.id &&
    a.id2 === b.id2 &&
    a.index === b.index &&
    a.x === b.x &&
    a.y === b.y &&
    a.copy === b.copy &&
    (a.board ?? 0) === (b.board ?? 0) &&
    a.promotion === b.promotion
  );
}
function card(
  m: Match,
  s: Side,
  level: number,
  rejected: Action[],
  until: number,
) {
  const u = m.players[s],
    shop = m.phase === "shop";
  const future =
    (m.config?.wins ?? 3) - Math.max(...m.players.map((p) => p.score));
  const strength = evaluate(m, s);
  for (const { c, index } of u.hand
    .map((c, index) => ({ c, index }))
    .sort((a, b) => priority(b.c) - priority(a.c))) {
    if (c < 0 || rejected.some((a) => a.type === "card" && a.index === index))
      continue;
    if (
      c === 2 &&
      (u.used.filter((v) => v === 2).length >= m.round ||
        u.hand.some((v) => priority(v) > 4))
    )
      continue;
    if (c === 28 && !m.hiddenLaws && !m.laws?.length && !rejected.length)
      continue;
    if (level >= 3) {
      if (
        [0, 10, 15, 17, 19].includes(c) &&
        (shop ||
          (strength > -130 &&
            !check(m.pos, s) &&
            !m.pos.inCheck &&
            !m.pos.pieces.some((f) => f.t === "z" && !f.frozen) &&
            m.pos.pieces.filter((f) => f.s === s && f.t !== "z").length > 7))
      )
        continue;
      if (c === 27 && (strength < 150 || m.other)) continue;
      if (c === 21 && strength < 0) continue;
      if (c === 5 || c === 12 || (c === 28 && m.laws?.at(-1)?.s === s))
        continue;
      if (
        !shop &&
        future > 1 &&
        strength > 250 &&
        [0, 1, 3, 6, 7, 8, 9, 10, 13, 15, 17, 18, 19].includes(c)
      )
        continue;
    }
    let best: Action | null = null,
      score = -Infinity;
    for (const [board, p] of [m.pos, m.other].entries()) {
      if (!p || (board && (shop || (c >= 20 && c < 36)))) continue;
      for (const args of targets(m, p, s, c).slice(0, level * 2 + 1)) {
        if (performance.now() > until) return best;
        const a: Action = { type: "card", index, board, ...args };
        const after = simulate(m, s, a);
        if (!after) continue;
        const value = evaluate(after, s);
        if (value > score) {
          score = value;
          best = a;
        }
        if (level <= 2 || c >= 20 || c === 14) return a;
      }
    }
    if (best) return best;
  }
  return null;
}

// Never consult hidden abilities. Test the opponent's visible routes to the final rank.
function breaches(m: Match, enemy: Side) {
  if (
    m.phase !== "play" ||
    !m.goals?.some((g) => g.s === enemy && g.id === 22) ||
    (m.results && m.results[0] !== -1)
  )
    return 0;
  const p = { ...m.pos, turn: enemy };
  let count = 0;
  for (const f of p.pieces) {
    if (f.s !== enemy || f.t === "k" || f.t === "z") continue;
    for (const move of legalMoves(p, f.id)) {
      const y = Math.floor(
        (gate(p, move.x, move.y) ?? move.y * p.w + move.x) / p.w,
      );
      if (y === (enemy ? p.h - 1 : 0)) count++;
    }
  }
  return count;
}
function moves(m: Match, s: Side, rejected: Action[]) {
  const list: { a: Action; rank: number }[] = [];
  for (const [board, p] of [m.pos, m.other].entries()) {
    if (!p || p.turn !== s || (m.results && m.results[board] !== -1)) continue;
    const q = board ? m.pos : m.other;
    if (q && m.results?.[1 - board] === -1 && check(q, s)) continue;
    const victim = (a: Action) => {
      const f = p.pieces.find((t) => t.id === a.id);
      return p.pieces.find(
        (v) =>
          v.s !== s &&
          ((v.x === a.x && v.y === a.y) ||
            (f?.t === "d" &&
              a.x !== undefined &&
              a.y !== undefined &&
              Math.abs(f.x - a.x) === 2 &&
              Math.abs(f.y - a.y) === 2 &&
              2 * v.x === f.x + a.x &&
              2 * v.y === f.y + a.y)),
      );
    };
    const failed = rejected.filter(
      (a) => a.type === "move" && (a.board ?? 0) === board,
    );
    const avoidCapture = failed.some(victim);
    const add = (a: Action, rank: number) => {
      if (!rejected.some((r) => same(r, a))) list.push({ a, rank });
    };
    for (const f of p.pieces) {
      if (f.s !== s || f.t === "z") continue;
      const suspect = failed.some((a) => a.id === f.id)
        ? 2000
        : failed.some((a) => p.pieces.find((v) => v.id === a.id)?.t === f.t)
          ? 300
          : 0;
      for (const move of legalMoves(p, f.id)) {
        const a: Action = { type: "move", board, ...move },
          v = victim(a);
        const gain = v
          ? worth(v) - worth(f) * 0.05 - (avoidCapture ? 1500 : 0)
          : 0;
        const goal =
          m.goals?.some((g) => g.id === 22 && g.s === s) &&
          !board &&
          Math.floor(
            (gate(p, move.x, move.y) ?? move.y * p.w + move.x) / p.w,
          ) === (s ? p.h - 1 : 0)
            ? 3000
            : 0;
        const portal = p.portals?.includes(move.y * p.w + move.x) ? 20 : 0;
        const threat = m.last?.id === v?.id && v ? 35 : 0;
        add(
          a,
          gain +
            (f.gem?.x === move.x && f.gem.y === move.y ? 65 : 0) +
            goal +
            portal +
            threat +
            center(p, move.x, move.y) * 5 +
            (move.promotion ? weights[move.promotion] : 0) -
            suspect,
        );
      }
      if (q && !q.pieces.some((v) => v.x === f.x && v.y === f.y))
        add({ type: "transfer", id: f.id, board }, 15);
    }
    for (const f of m.dead)
      if (f.s === s && f.mods.includes("revive"))
        for (const cell of empty(p, s))
          add(
            { type: "revive", board, id: f.id, ...cell },
            worth(f) * 0.65 + center(p, cell.x, cell.y),
          );
  }
  return list.sort((a, b) => b.rank - a.rank);
}

// Each solo worker owns one game. Infer movement upgrades only from public moves.
// Apply hypotheses to search replies, never to legality of the real root move.
let previous: Match | undefined;
const learned = new Map<string, string>();
function observe(m: Match, s: Side) {
  if (!previous || previous.round !== m.round || m.phase === "shop")
    learned.clear();
  const b = m.lastBoard ?? 0,
    p = b ? previous?.other : previous?.pos;
  const last = m.last;
  if (
    previous &&
    p &&
    last &&
    previous.round === m.round &&
    (m.ply ?? 0) > (previous.ply ?? 0)
  ) {
    const f = p.pieces.find((v) => v.id === last.id && v.s !== s);
    if (
      f &&
      !p.portals?.includes(f.x + f.y * p.w) &&
      !["a", "k", "z"].includes(f.t)
    ) {
      const dx = Math.abs(last.x - f.x),
        dy = Math.abs(last.y - f.y);
      const jump = dx * dy === 2;
      if (jump && f.t !== "n")
        learned.set(f.id, ["p", "b"].includes(f.t) ? "knight" : "super");
      else if (f.t === "p" && dy === 0 && dx === 1) learned.set(f.id, "side");
      else if (f.t === "p" && dy === 3 && !dx) learned.set(f.id, "step");
      else if (
        (dx === dy || !dx || !dy) &&
        Math.max(dx, dy) > 1 &&
        f.t !== "q" &&
        !(f.t === "r" && (!dx || !dy)) &&
        !(f.t === "b" && dx === dy) &&
        !(f.t === "p" && !dx && dy === 2)
      )
        learned.set(f.id, "super");
    }
  }
  previous = m;
}
export function decide(m: Match, s: Side, rejected: Action[]): Action | null {
  const level = Math.min(5, Math.max(1, m.config?.level ?? 3)),
    u = m.players[s];
  observe(m, s);
  if (m.phase === "shop") {
    if (u.ready) return null;
    const reserve =
      level >= 4 &&
      Math.max(...m.players.map((p) => p.score)) + 1 < (m.config?.wins ?? 3) &&
      u.points === price &&
      (evaluate(m, s) > 280 || u.hand.some((c) => priority(c) >= 9));
    if (
      !reserve &&
      u.points >= price &&
      excluded(m).length < cards.length &&
      !rejected.some((a) => a.type === "buy")
    )
      return { type: "buy" };
    return (
      card(m, s, level, rejected, performance.now() + 80) ??
      (reserve ? { type: "ready", copy: 1 } : { type: "ready" })
    );
  }
  if (m.phase !== "play") return null;
  if (m.request !== undefined)
    return m.request === s ? null : { type: level <= 3 ? "accept" : "decline" };
  if (m.pos.turn !== s) return null;
  const rescue = evacuate(m, s, rejected);
  if (rescue) return rescue;
  const left =
    m.clock && (!m.config || m.config.color === s)
      ? m.clock[s] - Math.max(0, Date.now() - (m.since ?? Date.now()))
      : Infinity;
  const until =
    performance.now() +
    Math.max(5, Math.min([0, 35, 75, 180, 380, 750][level], left / 20));
  const enemy = (1 - s) as Side;
  const pressure = level >= 3 ? breaches(m, enemy) : 0;
  if (pressure) {
    // Prefer a winning move or a defence that costs no card.
    let guard: Action | undefined,
      score = -Infinity;
    for (const { a } of moves(m, s, rejected)) {
      const next = simulate(m, s, a);
      if (!next) continue;
      if (next.winner === s) return a;
      if (!breaches(next, enemy) && evaluate(next, s) > score) {
        guard = a;
        score = evaluate(next, s);
      }
    }
    if (guard && score > -90000) return guard;
    let best = pressure,
      block: Action | undefined;
    for (const [index, c] of u.hand.entries()) {
      if (![0, 4, 10, 15, 17, 18, 19].includes(c)) continue;
      for (const args of targets(m, m.pos, s, c)) {
        const a: Action = { type: "card", index, ...args };
        if (rejected.some((r) => same(a, r))) continue;
        const next = simulate(m, s, a);
        if (!next) continue;
        const risk = breaches(next, enemy);
        if (risk < best) {
          best = risk;
          block = a;
          if (!best) return block;
        }
      }
    }
    if (block) return block;
  }
  if (!pressure && left > 1500 && u.hand.length) {
    const use = card(
      m,
      s,
      level,
      rejected,
      Math.min(until, performance.now() + 60),
    );
    if (use) return use;
  }
  // Simulate hypothetical futures from the visible position, without the server's random seed.
  const root = { ...m, clock: undefined, since: undefined };
  const choices = moves(root, s, rejected);
  const roots: { a: Action; child: Match; value: number }[] = [];
  for (const { a, rank } of choices) {
    if (roots.length >= (level >= 3 ? 32 : 1) && performance.now() > until)
      break;
    const child = simulate(root, s, a);
    if (!child) continue;
    if (level >= 3)
      for (const p of [child.pos, child.other])
        for (const f of p?.pieces ?? []) {
          const mod = learned.get(f.id);
          if (f.s !== s && mod && !f.mods.includes(mod)) f.mods.push(mod);
        }
    const noise = [0, 450, 120, 30, 5, 0][level] * Math.random();
    const value =
      evaluate(child, s) -
      (level >= 3 && breaches(child, enemy) ? 50000 : 0) +
      noise +
      Math.min(0, rank);
    if (value >= 90000) return a;
    roots.push({ a, child, value });
  }
  if (!roots.length) return null;
  roots.sort((a, b) => b.value - a.value);
  let best = roots[0].a;
  const width = [0, 1, 3, 5, 8, 12][level];
  // Only adopt completed search iterations so the time cut-off cannot bias a partial line.
  const stop = Symbol();
  function search(
    node: Match,
    depth: number,
    alpha: number,
    beta: number,
  ): number {
    if (!depth || node.phase !== "play") return evaluate(node, s);
    const side = node.pos.turn,
      max = side === s;
    let value = max ? -Infinity : Infinity,
      n = 0;
    for (const { a } of moves(node, side, [])) {
      if (performance.now() > until) throw stop;
      const next = simulate(node, side, a);
      if (!next) continue;
      const v = search(next, depth - 1, alpha, beta);
      if (max) {
        value = Math.max(value, v);
        alpha = Math.max(alpha, value);
      } else {
        value = Math.min(value, v);
        beta = Math.min(beta, value);
      }
      if (++n >= width || beta <= alpha) break;
    }
    return n ? value : evaluate(node, s);
  }
  try {
    for (
      let depth = 1;
      depth < level - 1 && performance.now() < until;
      depth++
    ) {
      let score = -Infinity,
        candidate = best;
      for (const r of roots.slice(0, width)) {
        const v =
          search(r.child, depth, score, Infinity) +
          Math.min(0, r.value - evaluate(r.child, s));
        if (v > score) {
          score = v;
          candidate = r.a;
        }
      }
      best = candidate;
    }
  } catch (e) {
    if (e !== stop) throw e;
  }
  return best;
}

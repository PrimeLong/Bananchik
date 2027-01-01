import type { Move, Piece, Position, Side } from "./types.ts";

const enemy = (s: Side): Side => (s === 0 ? 1 : 0);
const forward = (s: Side) => (s === 0 ? -1 : 1);
const home = (p: Position, s: Side) => (s === 0 ? p.h - 1 : 0);
const promotions = ["q", "r", "b", "n"];
const straight = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];
const diagonal = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const adjacent = [...straight, ...diagonal];
const jumps = diagonal.flatMap(([x, y]) => [
  [2 * x, y],
  [x, 2 * y],
]);

export function initial(): Position {
  const pieces: Piece[] = [];
  for (const s of [0, 1] as const) {
    for (const [row, rank] of ["rnbqkbnr", "pppppppp"].entries()) {
      Array.from(rank).forEach((t, x) =>
        pieces.push({ id: s + t + x, t, s, x, y: s ? row : 7 - row, mods: [] }),
      );
    }
  }
  return { pieces, w: 8, h: 8, turn: 0, holes: [], half: 0 };
}

type Candidate = Move & { rook?: Piece; capture?: Piece };
import { ice } from "./winter.ts";
function board(p: Position) {
  const cells = new Map(p.pieces.map((a) => [a.y * p.w + a.x, a]));
  const valid = (x: number, y: number) =>
    x >= 0 &&
    y >= 0 &&
    x < p.w &&
    y < p.h &&
    !ice(p, x, y) &&
    !p.holes?.includes(y * p.w + x);
  const at = (x: number, y: number) => cells.get(y * p.w + x);
  return { valid, at };
}

// Attack maps include defended squares and pinned attackers, but never pawn pushes.
function generate(
  p: Position,
  b: ReturnType<typeof board>,
  a: Piece,
  attacks = false,
) {
  const found = new Map<number, Candidate>();
  const mod = (name: string) => a.mods.includes(name);
  function add(x: number, y: number, victim?: Piece) {
    if (!b.valid(x, y)) return false;
    const occupant = b.at(x, y);
    if (
      attacks ||
      !occupant ||
      occupant.t === "z" ||
      (occupant.s !== a.s && occupant.t !== "k")
    ) {
      found.set(y * p.w + x, { id: a.id, x, y, capture: occupant ?? victim });
    }
    return !occupant;
  }
  function rays(dirs: number[][], slide = false) {
    for (const [dx, dy] of dirs) {
      let x = a.x,
        y = a.y;
      while (add((x += dx), (y += dy)) && slide) {
        /* continue until blocked */
      }
    }
  }
  if (a.t === "z" || ice(p, a.x, a.y)) return found;
  if ((a.xp ?? 0) >= 4) rays(straight);
  if ((a.xp ?? 0) >= 10) rays(straight.map(([x, y]) => [2 * x, 2 * y]));
  if ((a.xp ?? 0) >= 18) rays(diagonal.map(([x, y]) => [2 * x, 2 * y]));
  if (a.t === "d") {
    for (const [dx, dy] of diagonal) {
      const x = a.x + dx,
        y = a.y + dy,
        v = b.at(x, y);
      if (!b.valid(x, y)) continue;
      if (!v) {
        if (!attacks && (a.checker || dy === forward(a.s))) add(x, y);
        continue;
      }
      if (v.s === a.s && v.t !== "z") continue;
      if (!b.valid(x + dx, y + dy) || b.at(x + dx, y + dy)) continue;
      if (attacks) add(x, y);
      else if (v.t !== "k") add(x + dx, y + dy, v);
    }
  }
  if (a.t === "a") {
    // Both levels share a footprint. Change altitude in place for one turn.
    if (!attacks) found.set(a.y * p.w + a.x, { id: a.id, x: a.x, y: a.y });
    if (a.high) {
      for (const [dx, dy] of straight) {
        for (
          let x = a.x + dx, y = a.y + dy;
          x >= 0 && y >= 0 && x < p.w && y < p.h;
          x += dx, y += dy
        ) {
          add(x, y);
          if (b.at(x, y)?.high) break;
        }
      }
      return found;
    }
    rays(diagonal, true);
  }
  if (a.t === "r" || a.t === "q" || mod("super")) rays(straight, true);
  if (a.t === "b" || a.t === "q" || mod("super")) rays(diagonal, true);
  if (a.t === "n" || mod("knight") || mod("super")) rays(jumps);
  if (a.t === "k" || mod("king")) rays(adjacent);
  if (mod("vault")) rays(straight.map(([x, y]) => [2 * x, 2 * y]));
  if (!attacks && mod("watch"))
    for (const [dx, dy] of straight)
      if (!b.at(a.x + dx, a.y + dy)) add(a.x + dx, a.y + dy);
  if (a.t === "p") {
    const dy = forward(a.s);
    if (!attacks) {
      if (
        mod("retreat") &&
        a.y - dy > 0 &&
        a.y - dy < p.h - 1 &&
        !b.at(a.x, a.y - dy)
      )
        add(a.x, a.y - dy);
      const limit = a.moved ? 1 : mod("step") ? 3 : 2;
      for (let i = 1; i <= limit; i++) {
        const y = a.y + i * dy;
        if (!b.valid(a.x, y) || b.at(a.x, y)) break;
        add(a.x, y);
      }
      if (mod("side"))
        for (const x of [a.x - 1, a.x + 1]) if (!b.at(x, a.y)) add(x, a.y);
    }
    for (const x of [a.x - 1, a.x + 1]) {
      const y = a.y + dy;
      if (!b.valid(x, y)) continue;
      if (attacks || b.at(x, y)) add(x, y);
      else if (p.ep?.x === x && p.ep.rows.includes(y)) {
        const victim = p.pieces.find(
          (v) => v.id === p.ep.id && v.s !== a.s && v.t === "p",
        );
        if (victim && !ice(p, victim.x, victim.y)) add(x, y, victim);
      }
    }
  }
  return found;
}

export function check(p: Position, s: Side): boolean {
  const king = p.pieces.find((a) => a.s === s && a.t === "k");
  if (!king) return !p.parallel && !p.fog;
  const b = board(p);
  return p.pieces.some((a) => {
    if (a.s === s || a.t === "z") return false;
    if (generate(p, b, a, true).has(king.y * p.w + king.x)) return true;
    const entrance = gate(p, king.x, king.y);
    return (
      entrance !== undefined &&
      !b.at(entrance % p.w, Math.floor(entrance / p.w)) &&
      generate(p, b, a).has(entrance)
    );
  });
}

export function gate(p: Position, x: number, y: number) {
  const i = y * p.w + x;
  if (!p.portals?.includes(i)) return;
  return p.portals.find((j) => j !== i);
}
function resolve(p: Position, a: Piece, m: Candidate): Position {
  const exit = gate(p, m.x, m.y);
  const teleport = exit !== undefined && (m.x !== a.x || m.y !== a.y);
  if (teleport) {
    const x = exit % p.w,
      y = Math.floor(exit / p.w);
    m = {
      ...m,
      x,
      y,
      capture: m.capture ?? p.pieces.find((t) => t.x === x && t.y === y),
    };
  }
  const pieces = p.pieces
    .filter((v) => v !== m.capture)
    .map((v) => {
      if (
        v === a &&
        v.t !== "k" &&
        p.anomaly === m.y * p.w + m.x &&
        (v.x !== m.x || v.y !== m.y)
      ) {
        const cycle: Record<string, string> = {
          p: "n",
          n: "b",
          b: "r",
          r: "q",
          d: "b",
          q: "a",
          a: "n",
        };
        return {
          ...v,
          x: m.x,
          y: m.y,
          t: cycle[v.t] ?? "n",
          high: false,
          moved: true,
        };
      }
      if (v === a && v.t === "d")
        return {
          ...v,
          x: m.x,
          y: m.y,
          moved: true,
          checker: v.checker || m.y === home(p, enemy(v.s)),
        };
      if (v === a && v.t === "a")
        return {
          ...v,
          x: m.x,
          y: m.y,
          moved: true,
          high: m.x === a.x && m.y === a.y && !a.high,
        };
      if (v === a)
        return { ...v, x: m.x, y: m.y, moved: true, t: m.promotion ?? v.t };
      if (v === m.rook) return { ...v, x: (m.x + a.x) / 2, moved: true };
      return v;
    });
  const distance = (m.y - a.y) * forward(a.s);
  const ep =
    a.t === "p" &&
    !teleport &&
    !a.moved &&
    m.x === a.x &&
    p.anomaly !== m.y * p.w + m.x &&
    distance >= 2 &&
    distance <= (a.mods.includes("step") ? 3 : 2) &&
    !m.capture &&
    !m.promotion
      ? {
          id: a.id,
          x: a.x,
          rows: Array.from(
            { length: distance - 1 },
            (_, i) => a.y + (i + 1) * forward(a.s),
          ),
        }
      : undefined;
  return {
    ...p,
    pieces,
    turn: enemy(a.s),
    ep,
    half: a.t === "p" || m.capture ? 0 : (p.half ?? 0) + 1,
  };
}

function candidates(p: Position, id: string): Candidate[] {
  const a = p.pieces.find((v) => v.id === id && v.s === p.turn && v.t !== "z");
  if (!a || a.frozen || ice(p, a.x, a.y)) return [];
  const b = board(p);
  const options = generate(p, b, a);
  if (a.t === "k" && !a.moved && !check(p, a.s)) {
    for (const dir of [-1, 1]) {
      let x = a.x + dir;
      while (b.valid(x, a.y) && !b.at(x, a.y)) x += dir;
      if (!b.valid(x, a.y) || Math.abs(x - a.x) < 3) continue;
      const rook = b.at(x, a.y);
      if (!rook || rook.s !== a.s || rook.t !== "r" || rook.moved) continue;
      if (
        gate(p, a.x + dir, a.y) !== undefined ||
        gate(p, a.x + 2 * dir, a.y) !== undefined
      )
        continue;
      if (check(resolve(p, a, { id, x: a.x + dir, y: a.y }), a.s)) continue;
      const dest = a.x + 2 * dir;
      options.set(a.y * p.w + dest, { id, x: dest, y: a.y, rook });
    }
  }
  const result: Candidate[] = [];
  for (const m of options.values()) {
    const exit = gate(p, m.x, m.y);
    if (exit !== undefined && (a.x !== m.x || a.y !== m.y)) {
      if (ice(p, exit % p.w, Math.floor(exit / p.w))) continue;
      const at = b.at(exit % p.w, Math.floor(exit / p.w));
      if (at && (m.capture || at.t === "k" || (at.t !== "z" && at.s === a.s)))
        continue;
      if (
        a.t === "k" &&
        check(resolve({ ...p, portals: undefined }, a, m), a.s)
      )
        continue;
    }
    if (check(resolve(p, a, m), a.s)) continue;
    if (
      a.t === "p" &&
      (exit === undefined ? m.y : Math.floor(exit / p.w)) ===
        home(p, enemy(a.s))
    ) {
      for (const promotion of promotions) result.push({ ...m, promotion });
    } else result.push(m);
  }
  return result;
}

export function legalMoves(p: Position, id: string): Move[] {
  return candidates(p, id).map(({ x, y, promotion }) =>
    promotion ? { id, x, y, promotion } : { id, x, y },
  );
}

export function applyMove(p: Position, move: Move): Position {
  const m = candidates(p, move.id).find(
    (v) =>
      v.x === move.x &&
      v.y === move.y &&
      (v.promotion === move.promotion ||
        (v.promotion === "q" && move.promotion === undefined)),
  );
  if (!m) throw new Error("Недопустимый ход");
  return resolve(
    p,
    p.pieces.find((a) => a.id === m.id)!,
    m,
  );
}

export function key(p: Position): string {
  const ranks = p.pieces
    .map((a) => {
      // Each eligible rook records the pair's right. A king alone has none.
      const rights =
        !a.moved &&
        (a.t === "p" ||
          (a.t === "r" &&
            p.pieces.some(
              (k) =>
                k.s === a.s &&
                k.t === "k" &&
                !k.moved &&
                k.y === a.y &&
                Math.abs(k.x - a.x) >= 3,
            )));
      return [
        a.y * p.w + a.x,
        a.t,
        a.s,
        Number(!!a.high),
        +rights,
        ...(a.checker ? ["crown"] : []),
        ...(a.xp !== undefined ? ["xp" + Math.min(a.xp, 18)] : []),
        ...(a.frozen ? [a.frozen] : []),
        ...[...a.mods].sort(),
      ].join(".");
    })
    .sort();
  const ep =
    p.ep &&
    p.pieces.some(
      (a) =>
        a.s === p.turn &&
        a.t === "p" &&
        candidates(p, a.id).some(
          (m) => m.capture?.id === p.ep.id && m.capture?.y !== m.y,
        ),
    );
  return [
    p.w,
    p.h,
    p.turn,
    [...(p.holes ?? [])].sort().join(","),
    ep ? p.ep.x + "." + p.ep.rows.join(".") : "",
    p.portals?.join(".") ?? "",
    p.anomaly ?? "",
    ...ranks,
  ].join("|");
}

function insufficient(p: Position) {
  const material = p.pieces.filter((a) => a.t !== "k" && a.t !== "z");
  if (!material.length)
    return !p.pieces.some((a) => a.t === "z" || a.mods.includes("revive"));
  if (
    p.anomaly !== undefined ||
    p.portals?.length ||
    p.holes?.length ||
    p.pieces.some((a) => a.mods.length || a.t === "z")
  )
    return false;
  if (p.pieces.some((f) => f.xp !== undefined)) return false;
  if (material.length === 1 && material[0].t === "n") return true;
  const color = (a: Piece) => (a.x + a.y) % 2;
  return material.every((a) => a.t === "b" && color(a) === color(material[0]));
}

export function outcome(
  p: Position,
  history: string[],
  pendingRevive = false,
): null | { winner: Side | null; reason: string } {
  if (!p.pieces.some((a) => a.s === p.turn && candidates(p, a.id).length)) {
    return check(p, p.turn)
      ? { winner: enemy(p.turn), reason: "Мат" }
      : { winner: null, reason: "Пат" };
  }
  if (!p.parallel && !pendingRevive && insufficient(p))
    return { winner: null, reason: "Недостаточно материала" };
  if ((p.half ?? 0) >= 100) return { winner: null, reason: "Правило 50 ходов" };
  const current = key(p);
  if (history.filter((k) => k === current).length >= 3)
    return { winner: null, reason: "Троекратное повторение" };
  return null;
}

export function gemSquare(p: Position, f: Piece) {
  if (f.xp === undefined || f.s !== p.turn) return;
  const moves = legalMoves(p, f.id).filter(
    (m) =>
      (m.x !== f.x || m.y !== f.y) &&
      !p.pieces.some((o) => o.x === m.x && o.y === m.y),
  );
  return moves[(f.xp * 7 + f.x * 3 + f.y) % moves.length];
}

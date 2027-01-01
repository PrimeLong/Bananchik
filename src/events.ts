import { excluded } from "./cards.ts";
import { check, legalMoves, outcome, key } from "./engine.ts";
import { cards, draw } from "./cards.ts";
import { maxHoles } from "./balance.ts";
import type { Match, Piece, Position } from "./types.ts";

type Cell = { x: number; y: number };
function free(p: Position, { x, y }: Cell) {
  return (
    x >= 0 &&
    x < p.w &&
    y >= 0 &&
    y < p.h &&
    !ice(p, x, y) &&
    !p.holes?.includes(y * p.w + x) &&
    !p.pieces.some((a) => a.x === x && a.y === y) &&
    !(p.ep?.x === x && p.ep.rows.includes(y))
  );
}
function label(p: Position, c: Cell) {
  return String.fromCharCode(97 + c.x) + (p.h - c.y);
}
function distance(a: Cell, b: Cell) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
function nearest(a: Cell, b: Cell) {
  return distance(a, b) * 100 + Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}
// Every intermediate change must preserve both check states and at least one reply.
function safe(p: Position, next: Position) {
  return (
    check(next, 0) === check(p, 0) &&
    check(next, 1) === check(p, 1) &&
    next.pieces.some(
      (a) => a.s === next.turn && legalMoves(next, a.id).length > 0,
    )
  );
}

function hunt(m: Match, z: Piece) {
  const p = m.pos;
  const victims = p.pieces
    .filter((a) => a.t !== "z")
    .sort((a, b) => nearest(z, a) - nearest(z, b));
  const target = victims[0];
  if (!target) return;
  if (distance(target, z) === 1) {
    for (const v of victims) {
      if (ice(m.pos, v.x, v.y)) continue;
      if (distance(z, v) > 1) break;
      const infected: Piece = {
        frozen: 2,
        id: "infection-" + m.ply + "-" + v.id,
        t: "z",
        s: 0,
        x: v.x,
        y: v.y,
        mods: [],
      };
      const next = {
        ...p,
        pieces: p.pieces.map((a) => (a === v ? infected : a)),
        half: 0,
        ep: p.ep?.id === v.id ? undefined : p.ep,
      };
      if (v.t !== "k" && !safe(p, next)) continue;
      m.dead.push({ ...v, infected: true });
      m.pos = next;
      return label(p, v);
    }
    return;
  }
  const options: Cell[] = [];
  for (let x = z.x - 1; x <= z.x + 1; x++)
    for (let y = z.y - 1; y <= z.y + 1; y++) {
      const c = { x, y };
      if (free(p, c) && distance(c, target) < distance(z, target))
        options.push(c);
    }
  for (const c of options.sort(
    (a, b) => nearest(target, a) - nearest(target, b),
  )) {
    const next = {
      ...p,
      pieces: p.pieces.map((a) => (a === z ? { ...z, ...c } : a)),
    };
    if (!safe(p, next)) continue;
    m.pos = next;
    break;
  }
}

import { ice } from "./winter.ts";
function occurrence(m: Match, random: () => number) {
  const p = m.pos;
  const disabled = excluded(m);
  const roll = random();
  if (roll >= 5 / 6 && disabled.length < cards.length) {
    const s = random() < 0.5 ? 0 : 1;
    m.players[s].hand.push(draw(random, disabled));
    return (
      "Подарок · " + (s ? "Чёрные" : "Белые") + " получают случайную карту"
    );
  }
  const kinds = ["hole", "portal", "zombie", "anomaly", "pawns"];
  const first = Math.floor(roll * (disabled.length < cards.length ? 6 : 5));
  const cells = Array.from({ length: p.w * p.h }, (_, i) => ({
    x: i % p.w,
    y: Math.floor(i / p.w),
  })).filter(
    (c) =>
      c.y > 0 &&
      c.y < p.h - 1 &&
      !p.portals?.includes(c.y * p.w + c.x) &&
      p.anomaly !== c.y * p.w + c.x &&
      free(p, c),
  );
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  const id = "event-" + m.ply;
  for (let n = 0; n < kinds.length; n++) {
    const kind = kinds[(first + n) % kinds.length];
    for (const c of cells) {
      const square = label(p, c);
      if (kind === "portal") {
        const d = cells.find((v) => distance(v, c) >= 3);
        if (!d) continue;
        const next = { ...p, portals: [c.y * p.w + c.x, d.y * p.w + d.x] };
        if (!safe(p, next)) continue;
        m.pos = next;
        return "Порталы · " + square + " ↔ " + label(p, d);
      }
      if (kind === "anomaly") {
        const next = { ...p, anomaly: c.y * p.w + c.x };
        if (!safe(p, next)) continue;
        m.pos = next;
        return "Превращение · " + square;
      }
      if (kind === "pawns") {
        const mirror = { x: p.w - 1 - c.x, y: p.h - 1 - c.y };
        if (c.y < Math.ceil(p.h / 2) || !free(p, mirror)) continue;
        const army: Piece[] = [
          { ...c, id: id + "w", s: 0, t: "p", mods: [] },
          { ...mirror, id: id + "b", s: 1, t: "p", mods: [] },
        ];
        const next = { ...p, pieces: [...p.pieces, ...army], half: 0 };
        if (!safe(p, next)) continue;
        m.pos = next;
        return "Подкрепление · пешки на " + square + " и " + label(p, mirror);
      }
      if (kind === "hole") {
        if ((p.holes?.length ?? 0) >= maxHoles) break;
        if (Math.abs(c.y - (p.h - 1) / 2) > 1.5) continue;
        const next = { ...p, holes: [...(p.holes ?? []), c.x + c.y * p.w] };
        if (!safe(p, next)) continue;
        m.pos = next;
        return "Разлом · клетка " + square + " исчезла";
      }
      const z: Piece = { frozen: 2, ...c, t: "z", s: 0, id, mods: [] };
      const next = { ...p, pieces: [...p.pieces, z] };
      if (!safe(p, next)) continue;
      m.pos = next;
      return "Вторжение · зомби на " + square + " · сон на 2 хода";
    }
  }
  return "Затишье · нет безопасных клеток";
}

export function advance(
  m: Match,
  random: () => number = () => {
    m.seed = (Math.imul(m.seed ?? 1, 1664525) + 1013904223) >>> 0;
    return m.seed / 4294967296;
  },
) {
  delete m.event;
  const zombies = m.pos.pieces.filter((a) => a.t === "z");
  const frequency = m.config?.frequency ?? 10;
  const scheduled = frequency > 0 && !!m.ply && m.ply % frequency === 0;
  if (!scheduled && !zombies.length) return;
  if (
    outcome(
      m.pos,
      [...m.history, key(m.pos)],
      m.dead.some((a) => a.mods.includes("revive")),
    )
  )
    return;
  const events: string[] = [];
  // Each newborn waits for one move from both sides before hunting.
  let lost: Piece["s"] | undefined;
  const infected = zombies
    .map((z) => {
      if (ice(m.pos, z.x, z.y)) return;
      if (z.frozen) {
        z.frozen--;
        return;
      }
      if (lost !== undefined) return;
      const hit = hunt(m, z);
      // One action per full chess turn. The moved token may be a new object.
      const current = m.pos.pieces.find((f) => f.id === z.id);
      if (current && (hit || current.x !== z.x || current.y !== z.y))
        current.frozen = 1;
      if (hit && m.dead.at(-1)?.t === "k") lost = m.dead.at(-1)!.s;
      return hit;
    })
    .filter(Boolean);
  if (infected.length) events.push("Заражение · " + infected.join(", "));
  if (scheduled && lost === undefined) events.push(occurrence(m, random));
  if (events.length) m.event = events.join(" • ");
  return lost;
}

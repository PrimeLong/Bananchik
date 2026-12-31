import { check } from "./engine.ts";
import type { Position, Match, Side } from "./types.ts";
export function core(p: Position, x: number, y: number) {
  return Math.abs(2 * x + 1 - p.w) < 2 && Math.abs(2 * y + 1 - p.h) < 2;
}
export function front(p: Position) {
  const cells = Array.from(
    { length: Math.floor((p.w * p.h) / 2) },
    (_, i) => i,
  );
  const depth = (i: number) =>
    Math.min(i % p.w, p.w - 1 - (i % p.w), Math.floor(i / p.w));
  return cells
    .filter(
      (i) =>
        Math.abs(2 * (i % p.w) + 1 - p.w) > 3 ||
        Math.abs(2 * Math.floor(i / p.w) + 1 - p.h) > 3,
    )
    .sort(
      (a, b) =>
        depth(a) - depth(b) || ((a * 17) % 31) - ((b * 17) % 31) || a - b,
    );
}
export function ice(p: Position, x: number, y: number) {
  if (p.winter === undefined) return false;
  const i = x + y * p.w;
  return core(p, x, y) || !!p.ice?.includes(i);
}
export function locked(p: Pick<Position, "winter">, n: number, index: number) {
  return (
    p.winter !== undefined &&
    ([4, 11].includes(n) || index < Math.floor(p.winter / 6))
  );
}
export function snow(p: Position) {
  if (p.winter === undefined) return;
  const n = ++p.winter - 5;
  if (n < 0) return;
  const i = front(p)[n];
  if (i === undefined) return;
  p.ice ??= [];
  p.ice.push(i, p.w * p.h - 1 - i);
  if (p.portals?.some((i) => p.ice!.includes(i))) delete p.portals;
}
export function settle(m: Match, now: number) {
  const a = m.auction!;
  const [x, y] = a.bids.map((v) => v ?? 0);
  if (x !== y) {
    const s: Side = x > y ? 0 : 1;
    m.players[s].hand.push(a.card);
    m.skips = [0, 0];
    m.skips[s] = Math.max(x, y);
    m.event =
      "Аукцион · " + (s ? "Чёрные" : "Белые") + " пропускают " + m.skips[s];
  } else m.event = "Аукцион · равные предложения, карта остаётся в колоде";
  if (m.started) m.started += Math.max(0, now - a.until + 15000);
  delete m.auction;
  m.since = now;
  skip(m);
}
export function skip(m: Match) {
  const s = m.pos.turn;
  if (
    m.skips?.[s] &&
    m.phase === "play" &&
    !check(m.pos, s) &&
    (!m.other || !check(m.other, s))
  ) {
    m.skips[s]--;
    for (const p of [m.pos, m.other])
      if (p) {
        p.turn = s ? 0 : 1;
        delete p.ep;
      }
    if (!m.skips.some(Boolean)) delete m.skips;
  }
}

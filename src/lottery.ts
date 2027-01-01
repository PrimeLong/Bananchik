import type { Match, Side } from "./types.ts";
export function color(m: Match, seat: number): Side {
  return (seat ^ (m.flip ?? 0)) as Side;
}
export function seats<T>(m: Match, values: T[]) {
  return m.flip ? [values[1], values[0]] : values;
}
export function toss(
  m: Match,
  flip: Side = (crypto.getRandomValues(new Uint8Array(1))[0] % 2) as Side,
) {
  if ((m.flip ?? 0) !== flip) {
    m.players.reverse();
    for (const a of m.awards ?? []) a.side = (1 - a.side) as Side;
  }
  m.flip = flip;
  return m;
}

import type { Position, Match, Side } from "./types.ts";
function core(p: Position, x: number, y: number) {
  return Math.abs(2 * x + 1 - p.w) < 2 && Math.abs(2 * y + 1 - p.h) < 2;
}
const orders=new Map<number,readonly number[]>()
export const firstIce=10,iceStep=2,cardStep=10
export function untilIce(age:number){
 return age<firstIce?firstIce-age:iceStep-(age-firstIce)%iceStep
}
export function front(p: Position) {
 const key=p.w*100+p.h
 const cached=orders.get(key)
 if(cached)return cached
  const cells = Array.from(
    { length: Math.floor((p.w * p.h) / 2) },
    (_, i) => i,
  );
  const depth = (i: number) =>
    Math.min(i % p.w, p.w - 1 - (i % p.w), Math.floor(i / p.w));
  const inner = (i: number) =>
    Number(
      Math.abs(2 * (i % p.w) + 1 - p.w) <= 3 &&
        Math.abs(2 * Math.floor(i / p.w) + 1 - p.h) <= 3,
    );
  cells.sort(
    (a, b) =>
      Number(core(p, a % p.w, Math.floor(a / p.w))) -
        Number(core(p, b % p.w, Math.floor(b / p.w))) ||
      inner(a) - inner(b) ||
      depth(a) - depth(b) ||
      ((a * 17) % 31) - ((b * 17) % 31) ||
      a - b,
  );
 orders.set(key,cells);return cells
}
export function ice(p: Position, x: number, y: number) {
  if (p.winter === undefined) return false;
  const i = x + y * p.w;
  return !!p.ice?.includes(i);
}
export function locked(p: Pick<Position, "winter">, n: number, index: number) {
  return (
    p.winter !== undefined &&
    ([4, 11].includes(n) || index < Math.floor(p.winter / cardStep))
  );
}
export function snow(p: Position) {
  if (p.winter === undefined) return;
  const age=++p.winter
 if(age<firstIce||(age-firstIce)%iceStep!==0)return
 // Resume from the board itself, including matches saved at the earlier cadence.
 const n=(p.ice?.length??0)/2
  const i = front(p)[n];
  if (i === undefined) return;
  p.ice ??= [];
  p.ice.push(i, p.w * p.h - 1 - i);
  if (p.portals?.some((i) => p.ice!.includes(i))) delete p.portals;
}
export function bid(m: Match, price: number, now: number) {
  const lot = m.auction!;
  if (!lot.started) {
    delete m.auction;
    m.since = now;
    m.event = "Старые торги отменены";
    return;
  }
  if (price) {
    lot.offer = price;
    lot.leader = lot.turn;
  } else if (lot.offer === 0 && lot.leader === undefined) {
    // The first pass leaves the opening bid to the other side.
    lot.leader = lot.turn;
  }
  if (price < 5 && (price > 0 || (!lot.offer && lot.leader === lot.turn))) {
    lot.turn = lot.turn ? 0 : 1;
    lot.until = now + 15000;
    return;
  }
  if (lot.offer && lot.leader !== undefined) {
    const s = lot.leader;
    m.players[s].hand.push(lot.card);
    m.skips = [0, 0];
    m.skips[s] = lot.offer;
    m.event =
      "Аукцион · " +
      (s ? "Чёрные" : "Белые") +
      " выиграли карту за " +
      lot.offer +
      " " +
      (lot.offer === 1 ? "ход" : lot.offer === 5 ? "ходов" : "хода");
    if (m.pos.turn === s) passTurn(m, s);
    else m.pendingSkip = true;
  } else m.event = "Аукцион · оба отказались";
  if (m.started) m.started += Math.max(0, now - lot.started);
  delete m.auction;
  m.since = now;
}
function passTurn(m: Match, s: Side) {
  for (const p of [m.pos, m.other])
    if (p) {
      p.turn = s ? 0 : 1;
      delete p.ep;
    }
}
// Keep the winner locked until the opponent has completed the last free move.
export function skip(m: Match) {
  const s = m.pos.turn;
  if (!m.skips?.[s] || m.phase !== "play") return;
  if (m.pendingSkip) {
    delete m.pendingSkip;
    passTurn(m, s);
    return;
  }
  if (--m.skips[s]) passTurn(m, s);
  else delete m.skips;
}

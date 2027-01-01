import { useEffect, useState } from "react";
import { Unit } from "./Piece";
import type { Match, Side, Piece } from "./types";
const points: Record<string, number> = {
  d: 1,
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
  a: 5,
  z: 0,
};
function value(p: Piece) {
  return p.mods.includes("super") ? 12 : (points[p.t] ?? 0);
}
export function Material({ m }: { m: Match }) {
  if (m.pos.fog) return <div className="material">Материал скрыт</div>;
  const delta = [...m.pos.pieces, ...(m.other?.pieces ?? [])].reduce(
    (v, p) => v + value(p) * (p.s ? -1 : 1),
    0,
  );
  return (
    <div
      className="material"
      title="Пешка 1 · Конь и слон 3 · Ладья и Астрал 5 · Ферзь 9 · Сверхфигура 12"
    >
      {delta
        ? (delta > 0 ? "Белые" : "Чёрные") + " +" + Math.abs(delta)
        : "Материал равен"}
    </div>
  );
}
export function Time({ m, k, offset }: { m: Match; k: Side; offset: number }) {
  const [now, set] = useState(Date.now());
  const timed = !!m.clock && (!m.config || k === m.config.color);
  const active = timed && k === m.pos.turn;
  useEffect(() => {
    if (active) {
      const t = setInterval(() => set(Date.now()), 200);
      return () => clearInterval(t);
    }
  }, [active]);
  const remaining = Math.max(
    0,
    Math.ceil(
      ((m.clock?.[k] ?? 600000) -
        (active && m.since ? Math.max(0, now + offset - m.since) : 0)) /
        1000,
    ),
  );
  const lost = m.dead.filter((f) => f.s !== k && f.t !== "z" && !f.infected);
  return (
    <>
      {timed && (
        <time className={remaining <= 30 ? "urgent" : ""}>
          {String(Math.floor(remaining / 60)).padStart(2, "0")}:
          {String(remaining % 60).padStart(2, "0")}
        </time>
      )}
      {!!lost.length && (
        <div className="taken" title="Взятые фигуры">
          {lost.map((f) => (
            <Unit p={f} key={f.id} />
          ))}
        </div>
      )}
    </>
  );
}

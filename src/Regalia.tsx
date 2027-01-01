import { useRef, useEffect, useState } from "react";
import type { Piece, Side } from "./types";
import { Unit } from "./Piece";
import "./regalia.css";

export function Coin({
  room,
  round,
  side,
}: {
  room: string;
  round: number;
  side: Side;
}) {
  const key = "toss:" + room + ":" + round;
  const [show, set] = useState(() => !sessionStorage.getItem(key));
  useEffect(() => {
    if (!show) return;
    sessionStorage.setItem(key, "1");
    const t = setTimeout(() => set(false), 3550);
    return () => clearTimeout(t);
  }, [key, show]);
  if (!show) return null;
  return (
    <div
      className="lottery"
      data-color={side}
      onClick={() => set(false)}
      role="status"
    >
      <div className="roundCaption">Раунд {round}</div>
      <div className="coinStage">
        <div className="coinOrbit" />
        <div className="tossBody">
          {Array.from({ length: 15 }, (_, i) => (
            <i
              key={i}
              style={{ transform: "translateZ(" + (i - 7) * 0.004 + "em)" }}
            />
          ))}
          <div className="obverse" />
          <div className="reverse" />
        </div>
        <div className="glint" />
      </div>
      <div className="lotText">
        Вы играете {side ? "чёрными" : "белыми"}
        <small>Первый ход за {side ? "соперником" : "вами"}</small>
      </div>
    </div>
  );
}

export function Talent({ piece, name }: { piece: Piece; name: string }) {
  const xp = piece.xp!,
    thresholds = [4, 10, 18],
    next = thresholds.find((n) => n > xp),
    level = 1 + thresholds.filter((n) => xp >= n).length;
  return (
    <div className="talent" key={piece.id}>
      <header>
        <div>
          <Unit p={piece} />
        </div>
        <section>
          <strong>{name}</strong>Восхождение
        </section>
        <b>
          <span>{level}</span>
        </b>
      </header>
      <div className="talentStat">
        <span>Уровень {level}</span>
        <span>
          {xp}
          {next ? " / " + next : ""} XP
        </span>
      </div>
      <div className="talentBar">
        <i style={{ width: (next ? (100 * xp) / next : 100) + "%" }} />
      </div>
      {["Шаг по прямой", "Прыжок по прямой", "Прыжок по диагонали"].map(
        (label, i) => (
          <div
            className="talentMove"
            data-done={xp >= thresholds[i]}
            key={label}
          >
            <b>{xp >= thresholds[i] ? "✦" : "◇"}</b>
            {label}
            <small>{thresholds[i]} XP</small>
          </div>
        ),
      )}
      <footer>
        Ход +1　Взятие +2　<span>♦ +3 XP</span>
      </footer>
    </div>
  );
}
export function XPFlash({ xp }: { xp: number }) {
  const previous = useRef(xp),
    [delta, set] = useState(0);
  useEffect(() => {
    const n = xp - previous.current;
    previous.current = xp;
    set(n);
    if (n > 0) {
      const t = setTimeout(() => set(0), 1900);
      return () => clearTimeout(t);
    }
  }, [xp]);
  if (delta <= 0) return null;
  const up = [4, 10, 18].some((n) => xp - delta < n && xp >= n);
  return (
    <span className="xpFlash">
      +{delta} XP {up ? " ✦" : ""}
    </span>
  );
}

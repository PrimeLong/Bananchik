import { useState, useEffect, useRef } from "react";
import { Card, Face } from "./Card";
import { cards } from "./cards";
import type { Match, Side, Action } from "./types";
import { type Duel, suits, suit, decisionMs } from "./duel";
import { fx } from "./audio";

const labels = [
  "Обычные",
  "Необычные",
  "Редкие",
  "Эпические",
  "Легендарные",
  "Мифики",
  "Законы",
];
export function Collection({ back }: { back: () => void }) {
  const [filter, set] = useState(-1),
    [id, pick] = useState(29),
    [query, find] = useState("");
  const shown = cards
    .map((c, i) => i)
    .filter(
      (i) =>
        (filter < 0 || cards[i].rarity === filter) &&
        cards[i].name.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const n = shown.includes(id) ? id : shown[0];
  const index = shown.indexOf(n),
    wheel = useRef(0),
    touch = useRef(0);
  function step(delta: number) {
    if (shown.length)
      pick(shown[(index + delta + shown.length) % shown.length]);
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.key !== "Escape") return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
      if (e.key === "Escape") back();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  });
  return (
    <section className="collection">
      <header>
        <button onClick={back}>‹ Меню</button>
        <h2>Каталог карт</h2>
        <input
          aria-label="Поиск карт"
          placeholder="Поиск по названию"
          value={query}
          onChange={(e) => find(e.target.value)}
        />
      </header>
      <nav>
        {["Все · " + cards.length, ...labels].map((l, i) => (
          <button
            key={l}
            aria-pressed={i - 1 === filter}
            onClick={() => set(i - 1)}
          >
            {l}
          </button>
        ))}
      </nav>
      <div
        className="vault"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = touch.current - e.changedTouches[0].clientX;
          if (Math.abs(dx) > 44) step(Math.sign(dx));
        }}
        onWheel={(e) => {
          if (performance.now() - wheel.current > 200) {
            step(Math.sign(e.deltaY || e.deltaX));
            wheel.current = performance.now();
          }
        }}
      >
        <div className="album">
          {shown.map((i, k) => {
            const slot =
              ((k - index + Math.floor(shown.length / 2) + shown.length) %
                shown.length) -
              Math.floor(shown.length / 2);
            if (Math.abs(slot) > 2) return null;
            return (
              <button
                key={i}
                style={
                  {
                    "--slot": slot,
                    "--depth": Math.abs(slot),
                    zIndex: 3 - Math.abs(slot),
                  } as any
                }
                aria-pressed={i === n}
                aria-label={cards[i].name}
                onClick={() => pick(i)}
              >
                <Card id={i} />
              </button>
            );
          })}
        </div>
        {n === undefined ? (
          <p>Карты не найдены</p>
        ) : (
          <footer>
            <button aria-label="Предыдущая карта" onClick={() => step(-1)}>
              ←
            </button>
            <article key={n}>
              <small>
                {String(index + 1).padStart(2, "0")}　/　{shown.length}
              </small>
              <h3>{cards[n].name}</h3>
              <p>{cards[n].desc}</p>
            </article>
            <button aria-label="Следующая карта" onClick={() => step(1)}>
              →
            </button>
          </footer>
        )}
      </div>
    </section>
  );
}

import { rank, metal } from "./rank";
const level = (xp: number) => rank(xp).level;
export function Level({ xp }: { xp: number }) {
  return (
    <div className="level" data-metal={metal(level(xp))}>
      <b>{level(xp)}</b>
      <span>Уровень {level(xp)}</span>
      <span>
        {rank(xp).xp} / {rank(xp).need} XP
      </span>
      <div>
        <i style={{ width: rank(xp).percent + "%" }} />
      </div>
    </div>
  );
}
type Gain = { from: number; to: number; loss: boolean };
export function useXP(m?: Match, s?: Side) {
  const [xp, setXP] = useState(() => Number(localStorage.chessXP || 0)),
    [gain, set] = useState<Gain>();
  useEffect(() => {
    if (!m) {
      set(undefined);
      return;
    }
    let total = Number(localStorage.chessXP || 0);
    const from = total;
    let loss = false;
    for (const a of m.awards ?? []) {
      if (a.side !== s || localStorage.getItem("award:" + a.id)) continue;
      loss = !!a.loss;
      total += a.amount;
      localStorage.chessXP = String(total);
      localStorage.setItem("award:" + a.id, "1");
    }
    setXP(total);
    if (total > from) {
      set({ from, to: total, loss });
      fx("rare");
    }
  }, [m, s]);
  useEffect(() => {
    if (gain) {
      const timer = setTimeout(() => set(undefined), 6200);
      return () => clearTimeout(timer);
    }
  }, [gain]);
  return { xp, gain };
}
export function Reward({ gain }: { gain: Gain }) {
  const [v, show] = useState(gain.from);
  useEffect(() => {
    const start = performance.now() + 330;
    let id = 0;
    function tick(now: number) {
      const p = Math.min(1, Math.max(0, (now - start) / 1480));
      show(Math.round(gain.from + (gain.to - gain.from) * (1 - (1 - p) ** 3)));
      if (p < 1) id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [gain]);
  const up = level(v) > level(gain.from);
  return (
    <div
      role="status"
      data-metal={metal(level(v))}
      className={"reward" + (up ? " up" : "")}
    >
      <div key={String(up)} className="burst">
        {Array.from({ length: 32 }, (_, i) => (
          <i
            key={i}
            style={
              {
                "--angle": i * 11.25 + "deg",
                "--reach": 65 + ((i * 37) % 110) + "px",
                animationDelay: 0.25 + (i % 7) * 0.07 + "s",
              } as any
            }
          />
        ))}
      </div>
      <div
        className="medal"
        key={level(v)}
        style={{ "--fill": rank(v).percent * 3.6 + "deg" } as any}
      >
        <b>{level(v)}</b>
      </div>
      <span>
        {up
          ? "Новый уровень"
          : gain.loss
            ? "Опыт за поражение"
            : "Победа в раунде"}{" "}
        · {metal(level(v))}
      </span>
      <strong>+{v - gain.from} XP</strong>
      <div className="xpLine">
        <i style={{ width: rank(v).percent + "%" }} />
      </div>
      <small>
        {rank(v).xp} / {rank(v).need} XP
      </small>
    </div>
  );
}

function DuelClock({
  deadline,
  offset,
  name,
}: {
  deadline: number;
  offset: number;
  name: string;
}) {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => set(Date.now()), 60);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.min(decisionMs, deadline - now - offset));
  return (
    <span className="duelClock">
      <span>{name}</span>
      <time>{(Math.ceil(left / 100) / 10).toFixed(1)} с</time>
      <i style={{ width: (left / decisionMs) * 100 + "%" }} />
    </span>
  );
}
export function DuelBoard({
  offset,
  d,
  s,
  send,
  names,
}: {
  offset: number;
  d: Duel;
  s: Side;
  send: (a: Action) => void;
  names: string[];
}) {
  const mine = d.turn === s,
    attack = d.attack === s;
  const [confirm, ask] = useState(false);
  return (
    <section className="bout" role="dialog" aria-label="Подкидной дурак">
      <header>
        <span>♠　Дурак</span>
        <DuelClock
          deadline={d.deadline ?? d.started + decisionMs}
          offset={offset}
          name={mine ? "Ваш ход" : names[d.turn]}
        />
        <button onClick={() => ask(true)}>Уступить</button>
      </header>
      <div className="rival">
        {names[1 - s]} · {d.hands[1 - s].length} карт
      </div>
      <div className="backs">
        {d.hands[1 - s].map((_, i, all) => (
          <b
            key={i}
            style={
              {
                "--tilt":
                  (i - (all.length - 1) / 2) * Math.min(7, 44 / all.length) +
                  "deg",
                "--space": Math.min(7, 68 / all.length) + "cqmin",
              } as any
            }
          >
            ♛
          </b>
        ))}
      </div>
      <div className="felt">
        <div className="trump">
          {d.deck.length ? (
            <Face c={d.trump} />
          ) : (
            <b className={"trumpSuit color" + suit(d.trump)}>
              {suits[suit(d.trump)]}
            </b>
          )}
          <small>Козырь</small>
        </div>
        <div className="tricks">
          {d.table
            .filter((_, i) => i >= 2 * d.covered || i % 2 === 0)
            .map((c, i) => (
              <div key={c}>
                <Face c={c} />
                {i < d.covered && <Face c={d.table[i * 2 + 1]} />}
              </div>
            ))}
        </div>
      </div>
      <div className="duelAction">
        <strong>
          {!mine
            ? names[d.turn] + " решает…"
            : attack
              ? !d.table.length
                ? "Ваш первый ход"
                : d.taking
                  ? "Соперник берёт. Подкинуть?"
                  : "Подкиньте или завершите бой"
              : "Отбейте карту или возьмите"}
        </strong>
        {mine && !!d.table.length && (
          <button onClick={() => send({ type: "pass" })}>
            {attack ? (d.taking ? "Хватит" : "Бито") : "Беру"}
          </button>
        )}
      </div>
      {confirm && (
        <div className="shade">
          <div className="panel">
            <h2>Уступить дуэль?</h2>
            <p>
              Соперник выберет карту в награду. Шахматная партия продолжится.
            </p>
            <button onClick={() => send({ type: "yield" })}>
              Уступить дуэль
            </button>
            <button onClick={() => ask(false)}>Отмена</button>
          </div>
        </div>
      )}
    </section>
  );
}

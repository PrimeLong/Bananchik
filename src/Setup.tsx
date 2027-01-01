import { useState } from "react";
import { Unit } from "./Piece";
import { cards } from "./cards";
import { income, price, wins, startTime, increment } from "./balance";
import type { GameConfig } from "./types";
import "./setup.css";

const decks = [
  { label: "Дуэли", ids: [29, 34, 35, 39] },
  { label: "Усиления", ids: [1, 3, 6, 7, 8, 9, 13, 32, 36, 37, 38, 41] },
  { label: "Подкрепления", ids: [0, 10, 15, 17, 18, 19, 30] },
  { label: "Изменения доски", ids: [4, 5, 11, 12, 31, 40] },
  { label: "Обмен и очищение", ids: [2, 14, 16] },
  { label: "Условия победы", ids: [20, 21, 22] },
  { label: "Тайные законы", ids: [23, 24, 25, 26, 27, 28, 33] },
];
const defaults: GameConfig = {
  level: 3,
  color: 0,
  points: income,
  wins,
  minutes: startTime / 60000,
  frequency: 10,
  disabled: [],
};
const ranks = ["Новичок", "Лёгкий", "Средний", "Сложный", "Эксперт"];
export function Setup({
  start,
  back,
}: {
  start: (c: GameConfig) => void;
  back: () => void;
}) {
  const [c, set] = useState(defaults);
  const [open, show] = useState(-1);
  const [focus, inspect] = useState<number>();
  const count = cards.length - c.disabled.length;
  function toggle(ids: number[]) {
    const disabled = new Set(c.disabled);
    const enable = ids.some((i) => disabled.has(i));
    ids.forEach((i) => (enable ? disabled.delete(i) : disabled.add(i)));
    set({ ...c, disabled: Array.from(disabled) });
  }
  function choices(
    label: string,
    field: Exclude<keyof GameConfig, "disabled">,
    values: number[],
    labels?: string[],
  ) {
    return (
      <div className="s-choice" role="group" aria-label={label}>
        <div>{label}</div>
        <div className="s-options">
          {values.map((v, i) => (
            <button
              key={v}
              aria-pressed={c[field] === v}
              onClick={() => set({ ...c, [field]: v })}
            >
              {labels?.[i] ?? v}
            </button>
          ))}
        </div>
      </div>
    );
  }
  const disabled = !count || c.points === 0;
  return (
    <section className="s-setup" aria-label="Настройки партии">
      <header>
        <button onClick={back}>← Назад</button>
        <h1>Игра с ботом</h1>
        <button
          onClick={() => {
            set(defaults);
            show(-1);
            inspect(undefined);
          }}
        >
          Сбросить
        </button>
      </header>
      <div className="s-columns">
        <div className="s-opponent">
          <div className="s-emblem" aria-hidden="true">
            <svg
              viewBox="-100 -100 200 200"
              fill="none"
              stroke="currentColor"
              strokeWidth=".7"
            >
              <circle r="93" />
              <circle r="88" strokeDasharray="1 3" />
              <circle r="72" />
              {Array.from({ length: 8 }, (_, i) => (
                <path
                  key={i}
                  transform={"rotate(" + i * 45 + ")"}
                  d="M0 -99L6 -83 0 -57 -6 -83Z M-26 -67L0 -83 26 -67"
                  fill="#2a2147"
                />
              ))}
            </svg>
            <div key={c.level + "-" + c.color}>
              <Unit
                p={{
                  id: "bot",
                  t: "pnbrq"[c.level - 1],
                  x: 0,
                  y: 0,
                  s: c.color === 1 ? 0 : 1,
                  mods: [],
                }}
              />
            </div>
          </div>
          <h2 key={c.level}>{ranks[c.level - 1]}</h2>
          {choices("Сложность", "level", [1, 2, 3, 4, 5])}
          {choices(
            "Ваш цвет",
            "color",
            [0, -1, 1],
            ["Белые", "Случайно", "Чёрные"],
          )}
        </div>
        <div className="s-rules">
          <h2>Правила матча</h2>
          {choices("Побед для выигрыша", "wins", [1, 2, 3, 5])}
          {choices(
            "Время на игрока, мин",
            "minutes",
            [3, 5, 10, 15, 0],
            ["3", "5", "10", "15", "∞"],
          )}
          <p>
            {c.minutes
              ? "После хода +" + increment / 1000 + " секунды"
              : "Без ограничения времени"}
          </p>
          {choices("Очки за раунд", "points", [0, 2, 4, 6, 10])}
          <p>
            {disabled ? "Карты отключены" : "Карта стоит " + price + " очка"}
          </p>
          {choices(
            "Случайные события",
            "frequency",
            [0, 5, 10, 15, 20],
            ["Выкл.", "5", "10", "15", "20"],
          )}
          <p>
            {c.frequency
              ? "Каждые " + c.frequency + " ходов обоих игроков в сумме"
              : "Без случайных событий"}
          </p>
        </div>
        <div className="s-deck">
          <h2>
            Колода{" "}
            <span>
              {disabled ? 0 : count} / {cards.length}
            </span>
          </h2>
          <div className="s-groups">
            {decks.map(({ label, ids }, i) => {
              const selected = ids.filter(
                (id) => !c.disabled.includes(id),
              ).length;
              return (
                <div key={label}>
                  <div className="s-group">
                    <button
                      aria-expanded={open === i}
                      onClick={() => {
                        show(open === i ? -1 : i);
                        inspect(undefined);
                      }}
                    >
                      {label}
                      <span>{open === i ? "−" : "+"}</span>
                    </button>
                    <button
                      className="s-toggle"
                      disabled={!c.points}
                      aria-label={label}
                      role="checkbox"
                      aria-checked={
                        selected === ids.length
                          ? true
                          : selected
                            ? "mixed"
                            : false
                      }
                      onClick={() => toggle(ids)}
                    >
                      <i />
                    </button>
                  </div>
                  {open === i && (
                    <div className="s-details">
                      {ids.map((id) => (
                        <div key={id}>
                          <button
                            disabled={!c.points}
                            aria-pressed={!c.disabled.includes(id)}
                            onClick={() => toggle([id])}
                            onFocus={() => inspect(id)}
                            onMouseEnter={() => inspect(id)}
                          >
                            {cards[id].name}
                            <span>{c.disabled.includes(id) ? "−" : "✓"}</span>
                          </button>
                          {focus === id && <p>{cards[id].desc}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p>Нажмите на название группы, чтобы выбрать отдельные карты.</p>
        </div>
      </div>
      <footer>
        <button
          onClick={() =>
            start({
              ...c,
              points: disabled ? 0 : c.points,
              randomColor: c.color < 0,
              color: c.color < 0 ? Math.floor(Math.random() * 2) : c.color,
            })
          }
        >
          Начать партию
        </button>
      </footer>
    </section>
  );
}

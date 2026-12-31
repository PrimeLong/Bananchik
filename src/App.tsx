import { Collection, Level, Reward, useXP } from "./Collection";
import { Backdrop } from "./Gallery";
import { Setup } from "./Setup";
import { Table } from "./Table";
import { publicState } from "./validate";
import { useBrain } from "./useBrain";
import { Time, Material } from "./Hud";
import { useSyncExternalStore, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { motion } from "motion/react";
import { Card, Dust } from "./Card";
import { Board } from "./Board";
import { create, act } from "./match";
import { price, wins } from "./balance";
import { cards } from "./cards";
import { legalMoves, check } from "./engine";
import { connect, type Snapshot } from "./network";
import type { Side, Action, Match } from "./types";
import {
  fx,
  unlock,
  adjustMusic,
  tracks,
  themeName,
  musicState,
  subscribeMusic,
  playMusic,
  skipMusic,
  pauseMusic,
  dislike,
  blocked,
  restoreTracks,
} from "./audio";
import "./style.css";
import { rank } from "./rank";
import { spectrum } from "./audio";
function Spectrum() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => spectrum(ref.current!), []);
  return (
    <span className="equalizer" ref={ref} aria-hidden>
      {Array.from({ length: 32 }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}
const room = new URLSearchParams(location.search).get("room") || "";
const local = (state = create(), side: Side = 0): Snapshot => ({
  state,
  side,
  code: "",
  names: ["Белые", "Чёрные"],
  online: [true, true],
});
function App() {
  const statusMusic = useSyncExternalStore(subscribeMusic, musicState);
  const theme = themeName();
  const track = Math.floor((statusMusic % 100) / 2),
    paused = Boolean(statusMusic % 2);
  const [music, setMusic] = useState(Number(localStorage.music ?? 0.72));
  const [motionOn, setMotion] = useState(localStorage.chessMotion !== "off");
  const [game, set] = useState<Snapshot>(),
    [name, rename] = useState(localStorage.nick || ""),
    [code, edit] = useState(room),
    [status, note] = useState(""),
    [vol, volume] = useState(Number(localStorage.volume ?? 0.45)),
    [settings, toggle] = useState(false),
    [dark, setDark] = useState(localStorage.chessTheme !== "light");
  const { xp, gain } = useXP(game?.state, game?.side);
  const [progress, stats] = useState(false);
  const [menu, openMenu] = useState(room ? "net" : "home");
  const [setup, configure] = useState(false);
  function saveSolo(next: Snapshot) {
    set(next);
    localStorage.arcaneSolo = JSON.stringify(next);
  }
  const thinking = useBrain(game, saveSolo);
  const conn = useRef<ReturnType<typeof connect> | null>(null);
  useEffect(() => {
    if (!game || game.code) return;
    const d = game.state.duel,
      prize = game.state.prize;
    if (game.state.auction) {
      const t = setTimeout(
        () => send({ type: "tick" }),
        Math.max(0, game.state.auction.until - Date.now()) + 20,
      );
      return () => clearTimeout(t);
    }
    if (d || prize) {
      const until = d
        ? (d.deadline ?? d.started + 10000)
        : prize!.started + 15000;
      const t = setTimeout(
        () => send({ type: "tick" }),
        Math.max(0, until - Date.now()) + 15,
      );
      return () => clearTimeout(t);
    }
    if (
      game.state.phase !== "play" ||
      (game.state.config && game.state.config.color !== game.state.pos.turn) ||
      !game.state.clock ||
      !game.state.since
    )
      return;
    const m = game.state;
    const t = setTimeout(
      () => send({ type: "tick" }),
      Math.max(0, m.since! + m.clock![m.pos.turn] - Date.now()) + 20,
    );
    return () => clearTimeout(t);
  }, [game]);
  function join(c: string) {
    conn.current?.close();
    localStorage.nick = name;
    conn.current = connect(
      name,
      c,
      (d) => {
        set(d);
        localStorage.lastRoom = d.code;
        edit(d.code);
        history.replaceState(null, "", "?room=" + d.code);
      },
      note,
    );
  }
  function leave() {
    edit("");
    openMenu("home");
    if (game?.state.phase === "over" && game.code) delete localStorage.lastRoom;
    conn.current?.close();
    conn.current = null;
    set(undefined);
    note("");

    toggle(false);
    history.replaceState(null, "", location.pathname);
  }
  function send(a: Action) {
    if (!game) return;
    if (game.code) return conn.current?.send(a);
    saveSolo({ ...game, state: act(game.state, game.side, a) });
  }
  function change(v: number) {
    volume(v);
    localStorage.volume = v;
    adjustMusic();
  }
  return (
    <main
      className={
        (dark ? "night " : "") +
        (!game && !setup && menu === "home" ? "home" : "")
      }
      onPointerMove={(e) => {
        if (game || setup || menu !== "home") return;
        const x = e.clientX / innerWidth - 0.5,
          y = e.clientY / innerHeight - 0.5;
        const style = e.currentTarget.style;
        style.setProperty("--mx", x * 62 + "px");
        style.setProperty("--my", y * 39 + "px");
        style.setProperty("--mz", String(1.09 - Math.hypot(x, y) * 0.21));
      }}
      onPointerDown={unlock}
    >
      {gain && <Reward key={gain.to} gain={gain} />}
      <Backdrop
        motionOn={motionOn}
        dead={
          game && !setup
            ? game.state.dead.filter(
                (f) => f.s !== game.side && f.t !== "z" && !f.infected,
              )
            : []
        }
      />
      <div className="tools">
        <button
          aria-label="Тёмная тема"
          title="Тёмная тема"
          aria-pressed={dark}
          onClick={() => {
            localStorage.chessTheme = dark ? "light" : "dark";
            setDark(!dark);
          }}
        >
          {dark ? "☀" : "☾"}
        </button>
        <button
          aria-label="Следующий трек"
          title={(theme || tracks[track][0]) + " · Следующий трек"}
          onClick={() => skipMusic()}
        >
          ▶ǀ
        </button>
        <button title="Звук" onClick={() => change(vol ? 0 : 0.45)}>
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <path d="M3 9H7L12 5V19L7 15H3Z" />
            <path
              d={
                vol
                  ? "M16 9Q19 12 16 15 M19 5Q25 12 19 19"
                  : "M16 9L22 15M16 15L22 9"
              }
            />
          </svg>
        </button>
        <button
          title={!game && !setup && menu === "home" ? undefined : "Настройки"}
          onClick={() => toggle(true)}
        >
          ⚙
        </button>
      </div>
      {setup ? (
        <Setup
          back={() => configure(false)}
          start={(config) => {
            configure(false);
            const s = config.color as Side;
            const names = ["Оракул", "Оракул"];
            names[s] = name || "Вы";
            saveSolo({ ...local(create(config), s), names });
          }}
        />
      ) : !game && menu === "catalog" ? (
        <Collection back={() => openMenu("home")} />
      ) : !game ? (
        <section className={menu === "home" ? "landing" : "menu panel"}>
          {menu === "home" ? (
            <>
              <div className="hall" />
              <div className="empress">
                <Icon n={5} />
                <h1>
                  Шахматы <em>2</em>
                </h1>
                <p>Шахматы с новыми правилами</p>
              </div>
              <button className="mode" onClick={() => openMenu("net")}>
                <Icon n={0} />
                <span>По сети</span>
              </button>
              <button
                className="mode"
                onClick={() => {
                  conn.current?.close();
                  note("");
                  configure(true);
                }}
              >
                <Icon n={1} />
                Против бота
              </button>
              <button className="mode" onClick={() => openMenu("catalog")}>
                <Icon n={2} />
                Коллекция
              </button>
              <button className="mode" onClick={() => stats(true)}>
                <Icon n={3} />
                Прогресс
              </button>
              <button
                title="Настройки"
                className="mode"
                onClick={() => toggle(true)}
              >
                <Icon n={4} />
                Настройки
              </button>
              <button className="identity" onClick={() => stats(true)}>
                <strong>{name || "Игрок"}</strong>
                <Level xp={xp} />
              </button>
              <div className="spotlights">
                <button onClick={() => openMenu("catalog")}>
                  <i className="jesterThumb" />
                  <small>Мифическая карта</small>
                  <strong>Дурак</strong>
                  <p>Сыграйте за трофей прямо на доске.</p>
                  <b>→</b>
                </button>
                <button onClick={() => skipMusic()}>
                  <small>Сейчас играет</small>
                  <strong>{tracks[track][0]}</strong>
                  <p>{tracks[track][1]}　 ›</p>
                </button>
              </div>
              {progress && (
                <div className="shade" onClick={() => stats(false)}>
                  <div
                    className="panel ledger"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <h2>Прогресс</h2>
                    <Level xp={xp} />
                    <p>
                      Всего {xp} XP · до уровня {1 + rank(xp).level} ещё{" "}
                      {rank(xp).need - rank(xp).xp} XP
                    </p>
                    <p>
                      За победу в раунде по сети — 16 XP. Против бота — от 5 до
                      23 XP в зависимости от сложности. Каждая полная минута
                      добавляет 1 XP, максимум 12.
                    </p>
                    <button onClick={() => stats(false)}>Закрыть</button>
                  </div>
                </div>
              )}
              {(localStorage.arcaneSolo || localStorage.lastRoom) && (
                <button className="resume" onClick={() => openMenu("saved")}>
                  Продолжить игру ›
                </button>
              )}
            </>
          ) : (
            <>
              <small>
                {menu === "net" ? "Игра по сети" : "Сохранённые партии"}
              </small>
              {menu === "net" ? (
                <>
                  <input
                    placeholder="Ваше имя"
                    maxLength={24}
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                  />
                  {localStorage.lastRoom === code && code ? (
                    <button onClick={() => join(code)}>
                      Вернуться · {code}
                    </button>
                  ) : (
                    <div className="row">
                      <input
                        placeholder="Код"
                        maxLength={6}
                        value={code}
                        onChange={(e) =>
                          edit(e.target.value.toUpperCase().trim())
                        }
                      />
                      <button
                        disabled={code.length !== 6}
                        onClick={() => join(code)}
                      >
                        Войти
                      </button>
                    </div>
                  )}
                  <button className="solo" onClick={() => join("")}>
                    Создать комнату
                  </button>
                </>
              ) : (
                <>
                  {localStorage.arcaneSolo && (
                    <button
                      onClick={() => set(JSON.parse(localStorage.arcaneSolo))}
                    >
                      Против бота
                    </button>
                  )}
                  {localStorage.lastRoom && (
                    <button onClick={() => join(localStorage.lastRoom)}>
                      По сети · {localStorage.lastRoom}
                    </button>
                  )}
                </>
              )}
              <button
                className="resume"
                onClick={() => {
                  note("");
                  edit("");
                  openMenu("home");
                }}
              >
                ‹ Назад
              </button>
            </>
          )}
        </section>
      ) : (
        <Table
          {...game}
          thinking={thinking}
          state={game.code ? game.state : publicState(game.state, game.side)}

          send={send}
          leave={leave}
        />
      )}
      {status && <div className="notice">{status}</div>}
      {settings && (
        <div className="shade">
          <div className="panel settings">
            <h2>Настройки</h2>
            <label>
              <input
                type="checkbox"
                checked={motionOn}
                onChange={(e) => {
                  setMotion(e.target.checked);
                  localStorage.chessMotion = e.target.checked ? "on" : "off";
                }}
              />{" "}
              Движение фигур на фоне
            </label>
            <div
              className={
                "jukebox" + (paused || music * vol === 0 ? " quiet" : "")
              }
            >
              <i className="record" aria-hidden="true">
                <Icon n={5} />
              </i>
              <Spectrum />
              <small aria-live="polite">
                {paused
                  ? "На паузе"
                  : music * vol === 0
                    ? "Без звука"
                    : theme === "The City Must Survive"
                      ? "Münchner Rundfunkorchester"
                      : theme
                        ? "Красная угроза"
                        : tracks[track][1]}{" "}
                {theme ? "" : "· " + (track + 1) + " / " + tracks.length}
              </small>
              <select
                aria-label="Выбор музыки"
                value={theme ? -1 : track}
                onChange={(e) => playMusic(Number(e.target.value))}
              >
                {theme && <option value={-1}>{theme}</option>}
                {tracks.map(
                  ([name, genre], i) =>
                    !blocked.has(i) && (
                      <option value={i} key={name}>
                        {name}
                      </option>
                    ),
                )}
              </select>
              <div>
                <button
                  aria-label="Предыдущий трек"
                  onClick={() => skipMusic(-1)}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path d="M4 3h2v14H4zm12 0L6 10l10 7Z" />
                  </svg>
                </button>
                <button onClick={pauseMusic}>
                  {paused ? "Слушать" : "Пауза"}
                </button>
                <button
                  aria-label="Вперёд по плейлисту"
                  onClick={() => skipMusic()}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path d="M14 3h2v14h-2zM4 3l10 7-10 7Z" />
                  </svg>
                </button>
              </div>
              <button
                disabled={blocked.size === tracks.length - 1}
                onClick={dislike}
              >
                {theme ? "Вернуться к плейлисту" : "Не нравится · пропускать"}
              </button>
              {blocked.size > 0 && (
                <button onClick={restoreTracks}>
                  Вернуть скрытые треки ({blocked.size})
                </button>
              )}
            </div>
            <p>Громкость · {Math.round(vol * 100)}%</p>
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              value={vol}
              onChange={(e) => change(+e.target.value)}
            />
            <p>Музыка · {Math.round(music * 100)}%</p>
            <input
              aria-label="Музыка"
              type="range"
              min="0"
              max="1"
              step=".01"
              value={music}
              onChange={(e) => {
                setMusic(+e.target.value);
                localStorage.music = e.target.value;
                adjustMusic();
              }}
            />
            <details>
              <summary>Правила и управление</summary>
              <p>
                До {game?.state.config?.wins ?? wins} побед · прибавка 3 секунды
                за ход. Карты сохраняются между раундами. Можно сохранить очки
                или потратить их на карты. Бросьте карту на фигуру или клетку
                даже во время хода соперника. В бою эффект действует до конца
                раунда. ПКМ — отметить клетку. Протяните правой кнопкой, чтобы
                нарисовать стрелку. ПКМ по фигуре соперника открывает личные
                метки.
              </p>
            </details>
            {game && <button onClick={leave}>Главное меню</button>}
            <button onClick={() => toggle(false)}>Вернуться</button>
          </div>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
import "./studio.css";

import "./season.css";

import "@fontsource-variable/playfair-display";
import "@fontsource-variable/inter";
import "./court.css";
function Icon({ n }: { n: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill={n === 0 || n === 5 ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path
        d={
          [
            "M6 3L21 12L6 21Z",
            "M12 2v4M6 6h12q3 0 3 4v6q0 4-4 4H7q-4 0-4-4v-6q0-4 3-4M8 11v2m8-2v2M1 12v3m22-3v3",
            "M7 5l12-3 4 16-12 3Z M6 8H1v14h7",
            "M2 21v-8h4v8zm8 0V8h4v13zm8 0V3h4v18Z",
            "M10 2h4l1 3 3 1 3-1 2 4-3 2v2l3 2-2 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-2-4 3-2v-2L1 9l2-4 3 1 3-1ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0",
            "M2 7l6 5 4-9 4 9 6-5-2 11H4Zm2 14h16",
          ][n]
        }
      />
    </svg>
  );
}

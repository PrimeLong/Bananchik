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
const room = new URLSearchParams(location.search).get("room") || "";
const stored = () => localStorage.getItem("arcane2");
const local = (state = create(), side: Side = 0): Snapshot => ({
  state,
  side,
  code: "",
  names: ["Белые", "Чёрные"],
  online: [true, true],
});
function App() {
  const statusMusic = useSyncExternalStore(subscribeMusic, musicState);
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
    [veil, cover] = useState(false);
  const [menu, openMenu] = useState(room ? "net" : "home");
  const [setup, configure] = useState(false);
  function saveSolo(next: Snapshot) {
    set(next);
    localStorage.arcaneSolo = JSON.stringify(next);
  }
  const thinking = useBrain(game, saveSolo);
  const conn = useRef<ReturnType<typeof connect> | null>(null);
  useEffect(() => {
    if (
      !game ||
      game.code ||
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
    cover(false);
    toggle(false);
    history.replaceState(null, "", location.pathname);
  }
  function send(a: Action) {
    if (!game) return;
    if (game.code) return conn.current?.send(a);
    if (game.state.config) {
      saveSolo({ ...game, state: act(game.state, game.side, a) });
      return;
    }
    const m = act(
        game.state,
        a.type === "request"
          ? ((1 - game.state.pos.turn) as Side)
          : a.type === "accept" || a.type === "decline" || a.type === "resign"
            ? game.state.pos.turn
            : game.side,
        a,
      ),
      s =
        m.phase === "play"
          ? m.pos.turn
          : m.phase === "shop"
            ? m.players[0].ready
              ? 1
              : 0
            : game.side;
    if (s !== game.side && m.phase === "shop") cover(true);
    const next = local(m, s);
    set(next);
    localStorage.arcane2 = JSON.stringify(next);
  }
  function change(v: number) {
    volume(v);
    localStorage.volume = v;
    adjustMusic();
  }
  return (
    <main onPointerDown={unlock}>
      <Backdrop
        motionOn={motionOn}
        dead={
          game && !veil && !setup
            ? game.state.dead.filter(
                (f) =>
                  ((!game.code && !game.state.config) || f.s !== game.side) &&
                  f.t !== "z" &&
                  !f.infected,
              )
            : []
        }
      />
      <div className="tools">
        <button
          aria-label="Следующий трек"
          title={tracks[track][0] + " · Следующий трек"}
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
        <button title="Настройки" onClick={() => toggle(true)}>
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
      ) : !game ? (
        <section className="menu panel">
          <h1>CHESS II</h1>
          {menu === "home" ? (
            <>
              <small>Выберите режим игры</small>
              <button
                className="mode"
                onClick={() => {
                  conn.current?.close();
                  note("");
                  configure(true);
                }}
              >
                <i>♞</i>
                <span>Против бота</span>
                <em>5 уровней сложности</em>
              </button>
              <button className="mode" onClick={() => openMenu("net")}>
                <i>◎</i>
                <span>По сети</span>
                <em>Создать комнату или войти по коду</em>
              </button>
              <button
                className="mode"
                onClick={() => {
                  conn.current?.close();
                  note("");
                  set(local());
                }}
              >
                <i>♙</i>
                <span>За одним экраном</span>
                <em>Вдвоём на одном устройстве</em>
              </button>
              {(stored() ||
                localStorage.arcaneSolo ||
                localStorage.lastRoom) && (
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
                  {stored() && (
                    <button
                      onClick={() => {
                        set(JSON.parse(stored()!));
                        cover(true);
                      }}
                    >
                      За одним экраном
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
      ) : veil ? (
        <div className="panel">
          <h2>{game.names[game.side]}</h2>
          <button onClick={() => cover(false)}>Открыть доску</button>
        </div>
      ) : (
        <Table
          {...game}
          thinking={thinking}
          state={game.code ? game.state : publicState(game.state, game.side)}
          swap={() => set({ ...game, side: game.side === 1 ? 0 : 1 })}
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
            <div className="jukebox">
              <small aria-live="polite">
                {paused
                  ? "На паузе"
                  : music * vol === 0
                    ? "Без звука"
                    : tracks[track][1]}{" "}
                · {track + 1} / {tracks.length}
              </small>
              <select
                aria-label="Выбор музыки"
                value={track}
                onChange={(e) => playMusic(Number(e.target.value))}
              >
                {tracks.map(
                  ([name, genre], i) =>
                    !blocked.has(i) && (
                      <option value={i} key={name}>
                        {name} — {genre}
                      </option>
                    ),
                )}
              </select>
              <div>
                <button
                  aria-label="Предыдущий трек"
                  onClick={() => skipMusic(-1)}
                >
                  ǀ◀
                </button>
                <button onClick={pauseMusic}>
                  {paused ? "Слушать" : "Пауза"}
                </button>
                <button
                  aria-label="Вперёд по плейлисту"
                  onClick={() => skipMusic()}
                >
                  ▶ǀ
                </button>
              </div>
              <button
                disabled={blocked.size === tracks.length - 1}
                onClick={dislike}
              >
                Не нравится · пропускать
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
            <p>
              До {game?.state.config?.wins ?? wins} побед · прибавка 3 секунды
              за ход. Карты сохраняются между раундами. Можно сохранить очки или
              потратить их на карты. Бросьте карту на фигуру или клетку даже во
              время хода соперника. В бою эффект действует до конца раунда. ПКМ
              — отметить клетку. Протяните правой кнопкой, чтобы нарисовать
              стрелку. ПКМ по фигуре соперника открывает личные метки.
            </p>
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

import { Coin } from "./Regalia";
import { Storm } from "./Storm";
import { locked, untilIce } from "./winter";
import { rank, metal } from "./rank";
import { moves as playable, suit } from "./duel";
import { DuelBoard } from "./Collection";
import { Signals } from "./Gallery";
import { Time, Material } from "./Hud";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { motion } from "motion/react";
import { Card, Dust, Hand } from "./Card";
import { Board } from "./Board";
import { create, act } from "./match";
import { price, wins } from "./balance";
import { cards } from "./cards";
import { legalMoves, check } from "./engine";
import { connect, type Snapshot } from "./network";
import type { Side, Action, Match } from "./types";
import { prepareCity, eventMusic, fx, unlock, adjustMusic } from "./audio";
import "./style.css";
import "./worlds.css";
function movesWord(n: number) {
  return n % 100 >= 11 && n % 100 <= 14
    ? "ходов"
    : n % 10 === 1
      ? "ход"
      : n % 10 >= 2 && n % 10 <= 4
        ? "хода"
        : "ходов";
}
export function Table({
  state: m,
  offset = 0,

  side: s,
  levels,
  names,
  code: roomCode,
  thinking,
  online,
  send,
  leave,
}: Snapshot & {
  send: (a: Action) => void;
  leave: () => void;
}) {
  const [idx, select] = useState(-1),
    [id, choose] = useState(""),
    [preview, show] = useState<Action>(),
    [error, warn] = useState(""),
    [reveal, flip] = useState<number>(),
    [promote, promo] = useState<Action>(),
    [revive, rev] = useState(""),
    [resign, ask] = useState(false),
    [page, go] = useState(0),
    [copied, copy] = useState(false);
  const prev = useRef(m);
  const [focus, setFocus] = useState(0);
  const [botBuy, setBotBuy] = useState(0);
  // Cache only positions already visible to this seat, one per completed move.
  const ledgerKey = "chess:ledger:" + (roomCode || "solo") + ":" + s;
  const [frames, record] = useState<Match[]>(() => {
    if (!m.roundId) return [];
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(ledgerKey) || "[]",
      ) as Match[];
      return saved.filter(
        (f) => f.roundId === m.roundId && (f.ply ?? 0) < (m.ply ?? 0),
      );
    } catch {
      return [];
    }
  });
  useEffect(() => {
    if (!m.roundId || !frames.length || frames.at(-1)?.roundId !== m.roundId)
      return;
    try {
      sessionStorage.setItem(
        ledgerKey,
        JSON.stringify(
          frames.map(
            ({
              pos,
              other,
              goals,
              laws,
              hiddenLaws,
              bans,
              roundId,
              round,
              ply,
              event,
              last,
              lastBoard,
              reason,
            }) => ({
              pos,
              other,
              goals,
              laws,
              hiddenLaws,
              bans,
              roundId,
              round,
              ply,
              event,
              last,
              lastBoard,
              reason,
            }),
          ),
        ),
      );
    } catch {
      /* Full storage should not interrupt the live game. */
    }
  }, [frames, ledgerKey, m.roundId]);
  const [dialog, modal] = useState<"log" | "ban">(),
    [query, search] = useState("");
  const [cursor, seek] = useState<number>();
  useEffect(() => {
    if (m.phase === "shop") {
      record([]);
      seek(undefined);
      return;
    }
    record((old) => [
      ...old.filter((f) => f.round === m.round && (f.ply ?? 0) < (m.ply ?? 0)),
      m,
    ]);
  }, [m]);
  const past =
    cursor !== undefined && cursor < frames.length - 1
      ? frames[cursor]
      : undefined;
  const shown = past ?? m;
  const anthem =
    m.phase !== "shop" && m.phase !== "play"
      ? false
      : m.pos.winter !== undefined || m.other?.winter !== undefined
        ? "city"
        : m.pos.red || m.other?.red
          ? "shadow"
          : false;
  const hasCity = m.players[s].hand.includes(31);
  useEffect(() => {
    if (hasCity && !anthem) prepareCity();
  }, [hasCity, anthem]);
  useLayoutEffect(() => {
    if (!anthem) return;
    eventMusic(anthem);
    return () => eventMusic(false, true);
  }, [anthem]);
  const code = roomCode || m.config;
  const frequency = m.config?.frequency ?? 10;
  const world =
    m.other && m.phase === "play"
      ? m.results?.[focus] === -1
        ? focus
        : 1 - focus
      : 0;
  const dual = !!shown.other && !m.duel && !m.prize;
  const pos = (b: number) => (b && m.other ? m.other : m.pos);
  const [trail, setTrail] = useState(0);

  const u = m.players[s],
    p = pos(world),
    shop = m.phase === "shop",
    play = m.phase === "play",
    myTurn = play && s === p.turn,
    card = u.hand[idx],
    c = cards[card],
    foe = (1 - s) as Side;
  function reset() {
    modal(undefined);
    select(-1);
    choose("");
    show(undefined);
    warn("");
    promo(undefined);
    rev("");
    ask(false);
  }
  useEffect(() => {
    const old = prev.current;
    prev.current = m;
    if (m.config && shop && old.players[foe].points > m.players[foe].points)
      setBotBuy((t) => t + 1);
    if (
      m.other &&
      old.other &&
      old.ply !== m.ply &&
      m.last &&
      [0, 1].some(
        (b) =>
          pos(b).pieces.some((f) => f.id === m.last!.id) &&
          !(b ? old.other! : old.pos).pieces.some((f) => f.id === m.last!.id),
      )
    )
      setTrail((t) => t + 1);
    if (!dual || shop) setFocus(0);
    if (dual !== !!old.other) {
      reset();
      fx("rare");
    }
    if (m.duel && !old.duel) {
      reset();
      seek(undefined);
    }
    if (m.cancelled !== old.cancelled) fx("rare");

    if (m.event && old.ply !== m.ply) {
      fx("rare");
      if (u.hand.length > old.players[s].hand.length)
        go(Math.max(0, u.hand.length - 3));
    }
    if (old.pos.turn !== m.pos.turn) {
      choose("");
      show(undefined);
      promo(undefined);
      rev("");
    }
    if (old.phase !== m.phase) {
      reset();
      flip(undefined);
      go(0);
      fx(m.phase);
      if (play && u.hand.some((n) => cards[n]?.rarity === 5)) fx("rare");
      return;
    }
    if (
      shop &&
      old.players[s].points > u.points &&
      u.hand.length > old.players[s].hand.length
    ) {
      const n = u.hand.at(-1)!;
      flip(n);
      go(Math.max(0, u.hand.length - 3));
      fx(cards[n]?.rarity >= 2 ? "rare" : "buy");
    } else if (
      (shop || play) &&
      m.players.some((v, i) => v.used.length > old.players[i].used.length)
    ) {
      reset();
      fx("card");
    } else if (play && old.ply !== m.ply)
      fx(m.dead.length > old.dead.length ? "capture" : "move");
  }, [m]);
  function run(a: Action) {
    if (past && !m.duel) return;
    if (a.type === "move") {
      promo(undefined);
      choose("");
    }
    try {
      send(a);
      reset();
    } catch (e) {
      warn((e as Error).message);
    }
  }
  function test(a: Action) {
    try {
      act(m, s, a);
      show(a);
      warn("");
    } catch (e) {
      show(undefined);
      warn((e as Error).message);
    }
  }
  function pick(i: number, x?: number, y?: number, dropped = false, b = world) {
    if (shop) b = 0;
    const n = u.hand[i];
    if (m.bans?.includes(n)) return warn("Карта запрещена до конца раунда");
    if (locked(pos(b), n, i)) return warn("Карта скована льдом");
    select(i);
    rev("");
    show(undefined);
    warn("");
    choose("");
    const a: Action = { type: "card", index: i, x, y, board: b };
    if (n === 4 || n === 11) {
      if (dropped && x !== undefined && y !== undefined) {
        const { w, h } = pos(b);
        return run({
          ...a,
          axis:
            Math.min(y, h - 1 - y) < Math.min(x, w - 1 - x)
              ? "height"
              : "width",
        });
      }
      test({
        ...a,
        axis: pos(b).w <= (n === 11 ? 12 : 14) ? "width" : "height",
      });
      return;
    }
    if (n === 29 && shop) {
      warn("Дуэль можно начать после подготовки");
      return;
    }
    if (n === 32 && shop === false)
      return warn("Наследника выбирают при подготовке");
    if (n === 39) return dropped ? run(a) : show(a);
    if (n === 35) {
      search("");
      modal("ban");
      return;
    }
    if (n >= 20 && n < 35 && n !== 32) return dropped ? run(a) : show(a);
    if ([2, 9, 10, 11, 16, 19].includes(n)) return dropped ? run(a) : test(a);
    if (n === 14 || x === undefined) return;
    const target = pos(b).pieces.find((f) => f.x === x && f.y === y);
    if (n === 5) {
      if (!id || i !== idx) {
        if (target?.s === s && target.t !== "z") choose(target.id);
        else warn("Выберите свою фигуру");
        return;
      }
      a.id = id;
      a.id2 = target?.id;
    } else a.id = target?.id;
    run(a);
  }
  const squares = p.recallSquares?.[revive] ?? [];
  const moves = myTurn && !c && id ? legalMoves(p, id) : [];
  function cell(x: number, y: number, b: number) {
    if (past || (!shop && !play)) return;
    if (m.results && m.results[b] !== -1 && play) return;
    if (shop) b = 0;
    if (b !== world) {
      setFocus(b);
      choose("");
      show(undefined);
    }

    if ((play || (shop && !u.ready)) && c) return pick(idx, x, y, false, b);
    if (!myTurn) return;
    if (revive) {
      if (!squares.includes(y * p.w + x))
        return warn("Выберите отмеченную клетку в своих трёх рядах");
      return run({ type: "revive", id: revive, x, y, board: b });
    }
    const f = pos(b).pieces.find((v) => v.x === x && v.y === y);

    const move = b === world && moves.find((v) => v.x === x && v.y === y);
    if (!move && f?.s === s && f.t !== "z")
      return choose(id === f.id ? "" : f.id);
    if (move) {
      if (move.promotion) promo({ type: "move", id, x, y, board: b });
      else run({ type: "move", id, x, y, board: b });
    } else choose("");
  }
  let view = p;
  if (preview && card < 20)
    try {
      const next = act(m, s, preview);
      view = world ? next.other! : next.pos;
    } catch {}
  const hand = u.hand;
  const [duelOffset, slide] = useState(0);
  const d = m.duel;
  const playing = d
    ? [...d.hands[s]].sort(
        (a, b) =>
          Number(suit(a) === suit(d.trump)) -
            Number(suit(b) === suit(d.trump)) || a - b,
      )
    : [];
  const throwCard = (i: number) => run({ type: "duel", index: playing[i] });
  function profile(k: Side) {
    return (
      <div
        data-metal={metal(k === s ? rank().level : levels?.[k] || 1)}
        className={"profile " + (play && p.turn === k ? "active" : "")}
      >
        <div className={"face f" + k} />
        <div className="name">
          <span>{names[k] || "Ожидание"}</span>
          {(roomCode || k === s) && names[k] && (
            <b className="rankSeal">
              Ур. {k === s ? rank().level : levels?.[k] || 1}
            </b>
          )}
        </div>
        {k === foe && thinking && <span className="mind">Обдумывает ход…</span>}
        {k === foe && shop && botBuy > 0 && (
          <span className="botbuy" key={botBuy}>
            ✦ Карта
          </span>
        )}
        {(play || end) && <Time m={m} k={k} offset={offset} />}
        <small>
          {!online[k]
            ? "Нет связи"
            : shop
              ? m.players[k].ready
                ? "Готов"
                : "Выбор карт"
              : !end && k === p.turn
                ? "Ходит"
                : " "}
        </small>
      </div>
    );
  }
  const top = code ? foe : 1,
    bottom = code ? s : 0;
  const end = !shop && !play;
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        reset();
        inspect(false);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const report = m.recon?.[s];
  const [scout, inspect] = useState(false);
  useEffect(() => {
    inspect(!!report);
  }, [report?.id]);
  const goals = shown.goals ?? [];
  const ids = [...new Set(goals.map((g) => g.id))];

  return (
    <div
      className={
        "table " +
        m.phase +
        (shown.pos.w > 8 && shown.pos.w > shown.pos.h ? " wide" : "") +
        (past ? " replay" : "")
      }
    >
      {roomCode && shop && m.flip !== undefined && (
        <Coin key={m.round} room={roomCode} round={m.round} side={s} />
      )}
      {report && scout && !m.duel && !m.auction && (
        <div className="archiveShade" onClick={() => inspect(false)}>
          <section
            className="archive"
            role="dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <header>
              <div>
                <small>РАЗВЕДКА · РАУНД {m.round}</small>
                <h2>Карты соперника</h2>
              </div>
              <button aria-label="Закрыть" onClick={() => inspect(false)}>
                ×
              </button>
            </header>
            <p>На момент разведки · {report.cards.length}</p>
            <div className="banShelf">
              {report.cards.map((n, i) => (
                <div key={i}>
                  <Card id={n} />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      {shown.pos.winter !== undefined && !m.duel && !m.prize && (
        <Storm age={shown.pos.winter} />
      )}
      {m.auction && (
        <Auction
          lot={m.auction}
          side={s}
          names={names}
          offset={offset}
          submit={(index) => run({ type: "bid", index })}
        />
      )}
      <Signals m={m} foe={foe} />
      {d && (
        <Hand
          legal={d.turn === s ? playable(d) : []}
          hand={playing}
          chosen={-1}
          start={Math.min(duelOffset, Math.max(0, playing.length - 6))}
          scroll={slide}
          pick={throwCard}
          drop={throwCard}
        />
      )}
      {!d &&
        !m.auction &&
        !m.skips?.[s] &&
        !m.prize &&
        !past &&
        (play || (shop && !u.ready)) &&
        hand.length > 0 && (
          <Hand
            key={m.round + "-" + s + "-" + m.phase}
            bans={m.bans}
            hand={hand}
            winter={p.winter}
            chosen={idx}
            start={page}
            scroll={go}
            pick={pick}
            drop={(index, x, y, b) => {
              if (!shop) setFocus(b);
              pick(index, x, y, true, b);
            }}
          />
        )}
      <aside>
        <h1>Шахматы 2</h1>
        <div className="air" />
        {profile(top)}
        <div className="score">
          {m.players[top].score}　·　{m.players[bottom].score}
        </div>
        {profile(bottom)}
        {!shop ? (
          <Material m={shown} />
        ) : (
          <div className="points" key={u.points}>
            ✦ {u.points} очк.
          </div>
        )}
      </aside>
      <div className={"arena planes" + (dual ? " split" : "")}>
        {(dual ? [0, 1] : [0]).map((b) => {
          const result = play ? m.results?.[b] : undefined;
          const done = result !== undefined && result !== -1;
          const active = b === world;
          const board = past
            ? b
              ? past.other!
              : past.pos
            : active
              ? view
              : pos(b);
          return (
            <div
              key={b}
              data-world={b}
              className={
                "plane" + (active ? " focused" : "") + (done ? " finished" : "")
              }
            >
              {dual && (
                <button
                  className="planeTitle"
                  disabled={done || shop}
                  onClick={() => {
                    reset();
                    setFocus(b);
                  }}
                >
                  {b ? "Мир II" : "Мир I"} ·{" "}
                  {shop
                    ? "Подготовка"
                    : done
                      ? result === null
                        ? "Ничья"
                        : names[result as Side] + " выиграл"
                      : board.inCheck || check(board, board.turn)
                        ? "Шах"
                        : active
                          ? "Выбран"
                          : "Выбрать"}
                </button>
              )}
              <Board
                key={m.round}
                replay={!!past}
                draggableSide={s}
                pos={board}
                side={code ? s : 0}
                fileMode={card === 40}
                selected={active ? id : undefined}
                targets={
                  active
                    ? revive
                      ? squares.map((i) => ({
                          x: i % p.w,
                          y: Math.floor(i / p.w),
                        }))
                      : moves
                    : []
                }
                onCell={(x, y) => cell(x, y, b)}
                last={(shown.lastBoard ?? 0) === b ? shown.last : undefined}
              >
                {d && (
                  <DuelBoard
                    offset={offset}
                    d={d}
                    s={s}
                    send={run}
                    names={names}
                  />
                )}
                {m.prize && (
                  <section className="bout trophies">
                    <h2>
                      {m.prize.side === s
                        ? "Выберите трофей · 15 с"
                        : "Соперник выбирает трофей…"}
                    </h2>
                    <div>
                      {m.prize.choices.map((i) => (
                        <button
                          key={i}
                          onClick={() => run({ type: "claim", index: i })}
                        >
                          <Card id={i} />
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </Board>{" "}
            </div>
          );
        })}
        {dual && trail > 0 && (
          <i
            key={trail}
            className="transferFlare"
            style={{ animationDirection: m.lastBoard ? "reverse" : "normal" }}
          />
        )}
        {!!m.cancelled && (
          <div className="law-shatter" key={"cancel" + m.cancelled}>
            Закон снят
          </div>
        )}
      </div>
      <section className="right">
        {d || m.prize ? (
          <>
            <h2>Дурак</h2>
            <p>Шахматные часы на паузе</p>
            <p>
              На решение 10 секунд. Отбейте старшей картой той же масти или
              козырем. При первом взятии козырь получает атакующий.
            </p>
          </>
        ) : (
          <>
            <div className="round">Раунд {m.round}</div>
            {frames.length > 1 && (
              <nav className="replayBar">
                <button
                  title="Предыдущий ход"
                  disabled={cursor === 0}
                  onClick={() => {
                    reset();
                    seek((past ? cursor! : frames.length - 1) - 1);
                  }}
                >
                  ‹
                </button>
                <button
                  title={past ? "К текущей позиции" : "Все ходы раунда"}
                  onClick={() => {
                    reset();
                    if (past) seek(undefined);
                    else modal("log");
                  }}
                >
                  {past ? "К игре" : "История"} · {shown.ply ?? 0}
                </button>
                <button
                  title="Следующий ход"
                  disabled={!past}
                  onClick={() =>
                    seek(
                      cursor! + 1 >= frames.length - 1
                        ? undefined
                        : cursor! + 1,
                    )
                  }
                >
                  ›
                </button>
              </nav>
            )}
            {past && (
              <button className="logReturn" onClick={() => modal("log")}>
                Все ходы
              </button>
            )}
            {past && (
              <small>Просмотр позиции {play ? "· время идёт" : ""}</small>
            )}
            {!end && !past && (
              <h2 key={m.phase}>
                {shop
                  ? "Улучшения"
                  : play
                    ? p.inCheck || check(p, p.turn)
                      ? "Шах"
                      : myTurn
                        ? code
                          ? "Ваш ход"
                          : "Ход · " + names[p.turn]
                        : code
                          ? "Ход соперника"
                          : "Ход · " + names[p.turn]
                    : "Итоги"}
              </h2>
            )}
            {roomCode && (
              <button
                className="link"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href);
                    copy(true);
                    setTimeout(() => copy(false), 2000);
                  } catch {
                    warn("Код комнаты · " + roomCode);
                  }
                }}
              >
                {copied ? "Ссылка скопирована" : "Комната " + roomCode + " ⧉"}
              </button>
            )}
            {dual &&
              id &&
              !c &&
              myTurn &&
              p.pieces.some((f) => f.id === id) &&
              m.results?.every((r) => r === -1) && (
                <button
                  className="teal"
                  onClick={() => run({ type: "transfer", id, board: world })}
                >
                  Перебросить в мир {world ? "I" : "II"}
                </button>
              )}
            {p.winter !== undefined && (
              <div className="forecast">
                <strong>Город должен жить</strong>
                <div className="hearth" />
                <span>
                  ❄　
                  {p.winter < 5 ? "Снег" : p.winter < 12 ? "Метель" : "Буран"}
                  　·　 До льда {untilIce(p.winter)}{" "}
                  {movesWord(untilIce(p.winter))}
                </span>
                <small>
                  Светящиеся клетки замёрзнут следующими. Центр замёрзнет
                  последним.
                </small>
              </div>
            )}
            {p.fog && <div>Туман войны</div>}
            {m.skips && (
              <div>
                {m.skips[s] ? "Вы пропускаете" : "Соперник пропускает"} ·{" "}
                {Math.max(...m.skips)} {movesWord(Math.max(...m.skips))}
              </div>
            )}
            <div className="worldStats">
              {ids.map((id) => (
                <div key={id} className="objective">
                  <strong>Общая цель · {cards[id].name}</strong>
                  {goals
                    .filter((g) => g.id === id)
                    .sort((a, b) => b.progress - a.progress)
                    .map((g) => (
                      <div key={g.s} className="standing">
                        <span>{names[g.s]}</span>
                        <b>
                          {id === 22
                            ? Math.round(g.progress * 100) + "%"
                            : g.progress + "/" + g.target}
                        </b>
                        <progress max={g.target} value={g.progress} />
                      </div>
                    ))}
                  <small>
                    {id === 21
                      ? "Победа после взятия с перевесом от 4 фигур"
                      : id === 20
                        ? "Контроль центра три своих хода подряд"
                        : "Дойти до дальнего ряда любой фигурой, кроме короля"}
                  </small>
                </div>
              ))}
              {report && !past && (
                <button onClick={() => inspect(true)}>Отчёт разведки</button>
              )}
              {shown.bans?.map((n) => (
                <div key={"ban" + n} className="edict">
                  Запрет · {cards[n].name}
                </div>
              ))}
              {!!shown.hiddenLaws && (
                <div className="veilLaw">
                  ◆ Тайные законы соперника · {shown.hiddenLaws}
                  <small>Могут ограничивать ходы</small>
                </div>
              )}
              {shown.laws
                ?.filter((l) => l.s === s)
                .map((l) => (
                  <details key={l.id}>
                    <summary>✧ {cards[l.id]?.name}</summary>
                    {cards[l.id]?.desc}
                  </details>
                ))}
            </div>
            {play && (
              <div
                className={"omen " + (m.event ? "happened" : "")}
                key={m.ply}
              >
                {m.event?.includes("зомби") ||
                m.event?.includes("Заражение") ? (
                  <i />
                ) : null}
                {m.event ||
                  (frequency
                    ? "Событие через " +
                      (frequency - ((m.ply ?? 0) % frequency)) +
                      " " +
                      movesWord(frequency - ((m.ply ?? 0) % frequency))
                    : "Без событий")}
              </div>
            )}
            {play &&
              m.request !== undefined &&
              (m.request === s && code ? (
                <p>Ожидаем согласия на отмену</p>
              ) : (
                <div className="consent">
                  <p>{names[m.request]} · отменить ход?</p>
                  <div className="row">
                    <button onClick={() => run({ type: "accept" })}>
                      Принять
                    </button>
                    <button onClick={() => run({ type: "decline" })}>
                      Отклонить
                    </button>
                  </div>
                </div>
              ))}
            {(shop && !u.ready) || play ? (
              <>
                {!hand.length &&
                  (play || u.points < price ? (
                    <small>Карты разыграны</small>
                  ) : (
                    <div className="hand">
                      <div
                        className="deck"
                        onClick={() => run({ type: "buy" })}
                      >
                        <span>✧</span>
                      </div>
                    </div>
                  ))}{" "}
                <p>
                  {c
                    ? c.desc
                    : play
                      ? p.pieces.find((f) => f.id === id)?.t === "a"
                        ? "Нажмите ещё раз на Астрала, чтобы сменить высоту."
                        : !code
                          ? names[s] +
                            " · " +
                            (hand.length
                              ? "Перетащите карту на доску"
                              : "Сделайте ход")
                          : hand.length
                            ? "Бросьте карту на доску в любой момент."
                            : "В руке нет карт."
                      : (!code ? names[s] + " · " : "") +
                        "«Готов» тратит остаток очков на карты. Можно сберечь очки."}
                </p>
                {card === 14 && (
                  <div className="copies">
                    {[
                      ...new Set(
                        u.used.filter((n) => n !== 14 && !m.bans?.includes(n)),
                      ),
                    ].map((n) => (
                      <button
                        key={n}
                        onClick={() =>
                          run({
                            type: "card",
                            index: idx,
                            copy: n,
                            board: world,
                          })
                        }
                      >
                        {cards[n].name}
                      </button>
                    ))}
                    {!u.used.length && "Нет использованных карт"}
                  </div>
                )}
                {card === 5 && id && <small>Выберите вторую фигуру</small>}
              </>
            ) : shop ? (
              <p>Ожидаем готовности соперника</p>
            ) : null}
            {play && (
              <>
                {myTurn &&
                  m.dead
                    .filter((f) => f.s === s && f.mods.includes("revive"))
                    .map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          reset();
                          rev(f.id);
                        }}
                      >
                        Вернуть ·{" "}
                        {
                          (
                            {
                              p: "пешка",
                              q: "ферзь",
                              r: "ладья",
                              a: "Астрал",
                              n: "конь",
                              b: "слон",
                            } as any
                          )[f.t]
                        }
                      </button>
                    ))}
                {revive && (
                  <p>
                    {squares.length
                      ? "Нажмите на отмеченную клетку для возвращения"
                      : "Сейчас нет допустимых клеток для возвращения"}
                  </p>
                )}
              </>
            )}
            {error && <p className="error">{error}</p>}
            {(card === 4 || card === 11) && (
              <div className="axis">
                {(["width", "height"] as const).map((axis) => (
                  <button
                    key={axis}
                    aria-pressed={preview?.axis === axis}
                    onClick={() =>
                      test({
                        type: "card",
                        index: idx,
                        board: shop ? 0 : world,
                        axis,
                      })
                    }
                  >
                    {axis === "width" ? "↔ В ширину" : "↕ В высоту"}
                  </button>
                ))}
              </div>
            )}
            {preview && (
              <button className="teal" onClick={() => run(preview)}>
                Применить
              </button>
            )}
            {(c || revive) && <button onClick={reset}>Отмена</button>}
            {shop && !c && !u.ready && (
              <button
                disabled={u.points < price}
                onClick={() => run({ type: "buy" })}
              >
                Купить карту · {price} ✦
              </button>
            )}
            {shop && !c && (
              <button className="teal" onClick={() => run({ type: "ready" })}>
                {u.ready ? "Отменить готовность" : "Готов"}
              </button>
            )}
            {shop && !u.ready && !c && u.points >= price && (
              <button
                className="link"
                onClick={() => run({ type: "ready", copy: 1 })}
              >
                Готов · сберечь очки
              </button>
            )}
            {play &&
              m.drawOffer === undefined &&
              m.canUndo &&
              m.request === undefined &&
              (!code || s !== p.turn) && (
                <button
                  className="link"
                  onClick={() => run({ type: "request" })}
                >
                  Попросить отмену хода
                </button>
              )}
            {play &&
              roomCode &&
              !revive &&
              m.request === undefined &&
              (m.drawOffer === undefined ? (
                <button
                  className="propose"
                  onClick={() => run({ type: "draw" })}
                >
                  Предложить ничью
                </button>
              ) : (
                <div className="peace">
                  <span>
                    {m.drawOffer === s
                      ? "Ничья предложена"
                      : "Соперник предлагает ничью"}
                  </span>
                  <div>
                    {m.drawOffer !== s && (
                      <button onClick={() => run({ type: "agree" })}>
                        Принять ничью
                      </button>
                    )}
                    <button onClick={() => run({ type: "reject" })}>
                      {m.drawOffer === s ? "Отозвать" : "Отклонить"}
                    </button>
                  </div>
                </div>
              ))}
            {play && !revive && (
              <button className="link" onClick={() => ask(true)}>
                Сдать раунд
              </button>
            )}
            {end && (
              <div className="result verdict" data-win={m.winner === s}>
                <div className="panel">
                  <small>
                    {m.phase === "over" ? "МАТЧ ЗАВЕРШЁН" : "ИТОГ РАУНДА"}
                  </small>
                  <h2>
                    {m.winner == null
                      ? "Ничья"
                      : code
                        ? m.winner === s
                          ? "Победа"
                          : "Поражение"
                        : "Победа · " + names[m.winner]}
                  </h2>
                  <p>{m.reason}</p>
                  <div className="scoreRibbon">
                    <span>{names[0]}</span>
                    <b>
                      {m.players[0].score} · {m.players[1].score}
                    </b>
                    <span>{names[1]}</span>
                  </div>
                  <button
                    onClick={() =>
                      m.phase === "end" ? run({ type: "next" }) : leave()
                    }
                  >
                    {m.phase === "end" ? "Следующий раунд" : "В меню"}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
      {dialog && (
        <div className="archiveShade" onClick={reset}>
          <section
            className="archive"
            role="dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <header>
              <div>
                <small>РАУНД {m.round}</small>
                <h2>{dialog === "ban" ? "Запрет" : "История ходов"}</h2>
              </div>
              <button aria-label="Закрыть" onClick={reset}>
                ×
              </button>
            </header>
            {dialog === "ban" ? (
              <>
                <p>Запретите одну карту для обоих игроков до конца раунда.</p>
                <input
                  placeholder="Поиск по каталогу"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="banShelf">
                  {cards.map(
                    (v, n) =>
                      v.name
                        .toLowerCase()
                        .includes(query.trim().toLowerCase()) &&
                      !m.config?.disabled.includes(n) && (
                        <button
                          key={n}
                          disabled={m.bans?.includes(n)}
                          title={v.desc}
                          onClick={() => {
                            modal(undefined);
                            run({ type: "card", index: idx, copy: n });
                          }}
                        >
                          <Card id={n} banned={m.bans?.includes(n)} />
                        </button>
                      ),
                  )}
                </div>
              </>
            ) : (
              <>
                {play && <small>Время партии идёт</small>}
                <div className="moveList">
                  {frames.map((f, i) => {
                    const move = f.last,
                      b = f.lastBoard ?? 0,
                      board = b ? f.other : f.pos;
                    const prev = frames[i - 1],
                      old = b ? prev?.other : prev?.pos;
                    const origin = old?.pieces.find((p) => p.id === move?.id);
                    const square = (v: { x: number; y: number }, h: number) =>
                      String.fromCharCode(97 + v.x) + (h - v.y);
                    return (
                      <button
                        key={i}
                        aria-current={i === (cursor ?? frames.length - 1)}
                        onClick={() => {
                          seek(i === frames.length - 1 ? undefined : i);
                          modal(undefined);
                        }}
                      >
                        <small>{f.ply || 0}</small>
                        <span>
                          {!f.ply ? "Начало" : origin ? names[origin.s] : "Ход"}
                          {f.other ? " · " + (b + 1) : ""}
                        </span>
                        <b>
                          {move && board
                            ? (origin && old
                                ? square(origin, old.h) + " → "
                                : "") + square(move, board.h)
                            : f.ply
                              ? "Скрыт"
                              : "◆"}
                        </b>
                        {(f.reason || f.event) && (
                          <em>{f.reason || f.event}</em>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {reveal !== undefined && (
        <div
          className={"shade " + (cards[reveal].rarity >= 5 ? "mythic" : "")}
          onClick={() => flip(undefined)}
        >
          <Dust r={cards[reveal].rarity} />
          <div className="reveal purchase">
            <div className="flipScene">
              <div className="flipBody">
                <div className="deck buying">
                  <span>✧</span>
                </div>
                <div className="faceUp">
                  <Card id={reveal} />
                </div>
              </div>
            </div>
            <p>{cards[reveal].desc}</p>
            <button>В руку</button>
          </div>
        </div>
      )}
      {promote && (
        <div
          className="shade"
          onClick={(e) => {
            if (e.target === e.currentTarget) reset();
          }}
        >
          <div
            className="panel promotion"
            role="dialog"
            aria-label="Превращение"
          >
            <button
              className="dismiss"
              aria-label="Закрыть превращение"
              onClick={reset}
            >
              ×
            </button>
            <h2>Превращение</h2>
            {["Ферзь", "Ладья", "Слон", "Конь"].map((v, i) => (
              <button
                key={v}
                onClick={() => run({ ...promote, promotion: "qrbn"[i] })}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      )}
      {resign && (
        <div className="shade">
          <div className="panel">
            <h2>Сдать раунд?</h2>
            <button onClick={() => run({ type: "resign" })}>Сдаться</button>
            <button onClick={reset}>Продолжить</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Auction({
  lot,
  side,
  names,
  offset,
  submit,
}: {
  lot: NonNullable<Match["auction"]>;
  side: Side;
  names: string[];
  offset: number;
  submit: (n: number) => void;
}) {
  const [time, tick] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.min(15000, lot.until - time - offset));
  const mine = side === lot.turn,
    price = lot.offer + 1;
  const leader = lot.leader === side ? "Вы" : names[1 - side] || "Соперник";
  return (
    <section className="shade bids" role="dialog" aria-label="Аукцион будущего">
      <article>
        <header>Аукцион будущего</header>
        <div className="prizeGlow">
          <Card id={lot.card} />
        </div>
        <p>{cards[lot.card].desc}</p>
        <strong key={lot.offer}>
          {lot.offer
            ? leader + " · " + lot.offer + " " + movesWord(lot.offer)
            : "Стартовая цена · 1 ход"}
        </strong>
        <div className="ladder">
          {[1, 2, 3, 4, 5].map((n) => (
            <b
              key={n}
              className={n <= lot.offer ? "paid" : n === price ? "asking" : ""}
            >
              {n}
            </b>
          ))}
        </div>
        <small>
          {mine ? "Ваше решение" : "Решает " + (names[lot.turn] || "соперник")}{" "}
          · {Math.ceil(left / 1000)} с
        </small>
        <div className="bidTimer">
          <i style={{ width: left / 150 + "%" }} />
        </div>
        <footer>
          <button disabled={!mine} onClick={() => submit(0)}>
            Пас
          </button>
          <button disabled={!mine} onClick={() => submit(price)}>
            {mine
              ? "Пропустить " + price + " " + movesWord(price)
              : "Ждём соперника"}
          </button>
        </footer>
        <small>При ставке 5 торги завершатся сразу</small>
      </article>
    </section>
  );
}

import { useEffect, useRef, useState } from "react";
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
import { fx, unlock } from "./audio";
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
  const [game, set] = useState<Snapshot>(),
    [name, rename] = useState(localStorage.nick || ""),
    [code, edit] = useState(room),
    [status, note] = useState(""),
    [vol, volume] = useState(Number(localStorage.volume ?? 0.45)),
    [settings, toggle] = useState(false),
    [veil, cover] = useState(false);
  const conn = useRef<ReturnType<typeof connect> | null>(null);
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
    const m = act(game.state, game.side, a),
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
  }
  return (
    <main onPointerDown={unlock}>
      <div className="tools">
        <button title="Звук" onClick={() => change(vol ? 0 : 0.45)}>
          {vol ? "◖))" : "×"}
        </button>
        <button title="Настройки" onClick={() => toggle(true)}>
          ⚙
        </button>
      </div>
      {!game ? (
        <section className="menu panel">
          <div className="sigil">✧</div>
          <h1>CHESS II</h1>
          <small>Ш А Х М А Т Ы　 2</small>
          <input
            placeholder="Ваше имя"
            maxLength={24}
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          {localStorage.lastRoom && (
            <button onClick={() => join(localStorage.lastRoom)}>
              Вернуться · {localStorage.lastRoom}
            </button>
          )}
          <button className="teal" onClick={() => join("")}>
            Создать комнату
          </button>
          <div className="row">
            <input
              placeholder="Код"
              maxLength={6}
              value={code}
              onChange={(e) => edit(e.target.value.toUpperCase().trim())}
            />
            <button disabled={code.length !== 6} onClick={() => join(code)}>
              Войти
            </button>
          </div>
          <div className="rule">✦</div>
          {stored() && (
            <button
              onClick={() => {
                set(JSON.parse(stored()!));
                cover(true);
              }}
            >
              Продолжить партию
            </button>
          )}
          <button
            onClick={() => {
              conn.current?.close();
              note("");
              set(local());
            }}
          >
            За одним экраном
          </button>
        </section>
      ) : veil ? (
        <div className="panel">
          <h2>{game.names[game.side]}</h2>
          <button onClick={() => cover(false)}>Открыть доску</button>
        </div>
      ) : (
        <Table {...game} send={send} leave={leave} />
      )}
      {status && <div className="notice">{status}</div>}
      {settings && (
        <div className="shade">
          <div className="panel">
            <h2>Настройки</h2>
            <p>Громкость · {Math.round(vol * 100)}%</p>
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              value={vol}
              onChange={(e) => change(+e.target.value)}
            />
            <p>
              До {wins} побед. Перед раундом покупайте карты за очки, затем
              нажмите «Готов». Чтобы применить карту, выберите её и укажите цель
              на доске. Очки, карты и улучшения сохраняются.
            </p>
            {game && <button onClick={leave}>Главное меню</button>}
            <button onClick={() => toggle(false)}>Вернуться</button>
          </div>
        </div>
      )}
    </main>
  );
}
function Table({
  state: m,
  side: s,
  names,
  code,
  online,
  send,
  leave,
}: Snapshot & { send: (a: Action) => void; leave: () => void }) {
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
  const u = m.players[s],
    p = m.pos,
    shop = m.phase === "shop",
    play = m.phase === "play",
    myTurn = play && s === p.turn,
    card = u.hand[idx],
    c = cards[card],
    foe = (1 - s) as Side;
  function reset() {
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
    if (old.phase !== m.phase) {
      reset();
      flip(undefined);
      go(0);
      fx(m.phase);
      return;
    }
    if (shop && old.players[s].points > u.points) {
      const n = u.hand.at(-1)!;
      flip(n);
      go(Math.floor((u.hand.length - 1) / 3));
      fx(cards[n].rarity >= 2 ? "rare" : "buy");
    } else if (
      shop &&
      m.players.some((v, i) => v.used.length > old.players[i].used.length)
    ) {
      reset();
      fx("card");
    } else if (play && old.pos.turn !== m.pos.turn)
      fx(m.dead.length > old.dead.length ? "capture" : "move");
  }, [m]);
  function run(a: Action) {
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
  function pick(i: number, x?: number, y?: number) {
    const n = u.hand[i];
    select(i);
    show(undefined);
    warn("");
    choose("");
    const a: Action = { type: "card", index: i, x, y };
    if ([2, 4, 9, 10, 11].includes(n)) return test(a);
    if (n === 14 || x === undefined) return;
    const target = p.pieces.find((f) => f.x === x && f.y === y);
    if (n === 5) {
      if (!id || i !== idx) {
        if (target?.s === s) choose(target.id);
        else warn("Выберите свою фигуру");
        return;
      }
      a.id = id;
      a.id2 = target?.id;
    } else a.id = target?.id;
    test(a);
  }
  const moves = myTurn && id ? legalMoves(p, id) : [];
  function cell(x: number, y: number) {
    if (shop && c && !u.ready) return pick(idx, x, y);
    if (!myTurn) return;
    if (revive) return test({ type: "revive", id: revive, x, y });
    const f = p.pieces.find((v) => v.x === x && v.y === y);
    if (f?.s === s) return choose(f.id);
    const move = moves.find((v) => v.x === x && v.y === y);
    if (move) {
      if (move.promotion) promo({ type: "move", id, x, y });
      else run({ type: "move", id, x, y });
    } else choose("");
  }
  let view = p;
  if (preview)
    try {
      view = act(m, s, preview).pos;
    } catch {}
  const group = Math.min(page, Math.max(0, Math.ceil(u.hand.length / 3) - 1)),
    hand = u.hand.slice(group * 3, group * 3 + 3);
  function profile(k: Side) {
    return (
      <div className={"profile " + (play && p.turn === k ? "active" : "")}>
        <div className={"face f" + k} />
        <div className="name">{names[k] || "Ожидание"}</div>
        <small>
          {!online[k]
            ? "Нет связи"
            : shop
              ? m.players[k].ready
                ? "Готов"
                : "Выбор карт"
              : k === p.turn
                ? "Ходит"
                : " "}
        </small>
      </div>
    );
  }
  const top = code ? foe : 1,
    bottom = code ? s : 0;
  const end = !shop && !play;
  return (
    <div className="table">
      <aside>
        <h1>CHESS II</h1>
        {profile(top)}
        <div className="score">
          {m.players[top].score}　·　{m.players[bottom].score}
        </div>
        {profile(bottom)}
        <div className="points" key={u.points}>
          ✦ {u.points} очк.
        </div>
      </aside>
      <div className="arena">
        <Board
          draggableSide={s}
          pos={view}
          side={code ? s : 0}
          selected={id}
          targets={moves}
          onCell={cell}
          last={m.last}
        />
      </div>
      <section className="right">
        <div className="round">Раунд {m.round}</div>
        <h2 key={m.phase}>
          {shop
            ? "Улучшения"
            : play
              ? check(p, p.turn)
                ? "Шах"
                : myTurn
                  ? "Ваш ход"
                  : "Ход соперника"
              : "Итоги"}
        </h2>
        {code && (
          <button
            className="link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(location.href);
                copy(true);
                setTimeout(() => copy(false), 2000);
              } catch {
                warn("Код комнаты · " + code);
              }
            }}
          >
            {copied ? "Ссылка скопирована" : "Комната " + code + " ⧉"}
          </button>
        )}
        {shop && !u.ready ? (
          <>
            <div className="hand">
              {hand.length ? (
                hand.map((n, j) => (
                  <Card
                    key={j + ":" + n}
                    id={n}
                    i={j}
                    count={hand.length}
                    chosen={idx === group * 3 + j}
                    pick={() => pick(group * 3 + j)}
                    drop={(x, y) => pick(group * 3 + j, x, y)}
                  />
                ))
              ) : (
                <div className="deck" onClick={() => run({ type: "buy" })}>
                  <span>✧</span>
                </div>
              )}
            </div>
            {u.hand.length > 3 && (
              <div className="row">
                <button disabled={!group} onClick={() => go(group - 1)}>
                  ‹
                </button>
                {group + 1}/{Math.ceil(u.hand.length / 3)}
                <button
                  disabled={(group + 1) * 3 >= u.hand.length}
                  onClick={() => go(group + 1)}
                >
                  ›
                </button>
              </div>
            )}
            <p>
              {c
                ? c.desc
                : !code
                  ? names[s] +
                    " выбирают карты. Остаток очков и карты перейдут в следующий раунд."
                  : "Выберите карту или сохраните очки до следующего раунда."}
            </p>
            {card === 14 && (
              <div className="copies">
                {[...new Set(u.used.filter((n) => n !== 14))].map((n) => (
                  <button
                    key={n}
                    onClick={() => test({ type: "card", index: idx, copy: n })}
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
        ) : (
          <>
            <h3>{names[p.turn]}</h3>
            <p>Улучшения · {u.used.length}</p>
            <div className="used">
              {u.used.map((n, i) => (
                <span key={i} title={cards[n].desc}>
                  {cards[n].name}
                </span>
              ))}
            </div>
            {myTurn &&
              m.dead
                .filter((f) => f.s === s && f.mods.includes("revive"))
                .map((f) => (
                  <button key={f.id} onClick={() => rev(f.id)}>
                    Вернуть ·{" "}
                    {
                      (
                        {
                          p: "пешка",
                          q: "ферзь",
                          r: "ладья",
                          n: "конь",
                          b: "слон",
                        } as any
                      )[f.t]
                    }
                  </button>
                ))}
            {revive && <p>Выберите свободную клетку в своих трёх рядах</p>}
          </>
        )}
        {error && <p className="error">{error}</p>}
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
        {play && !revive && (
          <button onClick={() => ask(true)}>Сдать раунд</button>
        )}
      </section>
      {reveal !== undefined && (
        <div className="shade" onClick={() => flip(undefined)}>
          <Dust r={cards[reveal].rarity} />
          <motion.div
            className="deck"
            style={{ position: "absolute", width: "min(34vh,62vw)" }}
            initial={{ scaleX: 1, rotate: 8 }}
            animate={{ scaleX: 0, rotate: 0 }}
            transition={{ duration: 0.32 }}
          >
            <span>✧</span>
          </motion.div>
          <motion.div
            className="reveal"
            initial={{ scaleX: 0, rotate: -12 }}
            animate={{ scaleX: 1, rotate: 0 }}
            transition={{ duration: 0.42, delay: 0.32 }}
          >
            <Card id={reveal} />
            <p>{cards[reveal].desc}</p>
            <button>В руку</button>
          </motion.div>
        </div>
      )}
      {promote && (
        <div className="shade">
          <div className="panel">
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
      {end && (
        <div className="shade">
          <Dust r={m.phase === "over" ? 4 : 2} />
          <div className="panel">
            <small>
              {m.phase === "over" ? "МАТЧ ЗАВЕРШЁН" : "РАУНД " + m.round}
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
            <h2>
              {m.players[0].score} : {m.players[1].score}
            </h2>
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
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

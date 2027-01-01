import { front, ice } from "./winter";
import { Bombardment, flightMs } from "./Bombardment";
import { AnimatePresence, motion } from "motion/react";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Unit } from "./Piece.tsx";
import { Talent, XPFlash } from "./Regalia";
import { check, gemSquare } from "./engine.ts";
import type { Move, Position, Side } from "./types.ts";
import "./board.css";

function Glyph({ symbol }: { symbol: string }) {
  const path: Record<string, string> = {
    "♞": "M5 20h14l-2-11-5-6-1 3-7 6 3 3 5-3-6 8M12 9h.2",
    "♛": "M4 17 2 6l6 5 4-8 4 8 6-5-2 11ZM5 21h14",
    "↻": "M4 11a8 8 0 1 1 2 7M4 4v7h7",
    "⚡": "M14 2 4 14h7l-1 8 10-12h-7Z",
    "★": "M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z",
    "?": "M7 8a5 5 0 1 1 8 4q-3 2-3 4M12 20v.5",
    "×": "M6 6l12 12M18 6 6 18",
  };
  return (
    <svg
      aria-hidden="true"
      width="68%"
      height="68%"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path[symbol]} />
    </svg>
  );
}
const abilities: Record<string, string> = {
  retreat: "Отступление без взятия",
  watch: "Шаг по прямой без взятия",
  vault: "Прыжок на две клетки по прямой",
  step: "Первый ход до трёх клеток",
  king: "Шаг короля",
  knight: "Прыжок коня",
  heir: "Тайный наследник",
  side: "Шаг вбок без взятия",
  super: "Ходы ферзя и коня",
  revive: "Возвращение после взятия",
};
const names: Record<string, string> = {
  a: "Астрал",
  z: "Зомби · за ход шагает или заражает соседа. Потеря короля завершает раунд",
  k: "Король",
  q: "Ферзь",
  b: "Слон",
  n: "Конь",
  r: "Ладья",
  d: "Шашка",
  p: "Пешка",
};
const file = (x: number) => String.fromCharCode(x + 97);
type Props = {
  pos: Position;
  side: Side;
  draggableSide?: Side;
  fileMode?: boolean;
  selected?: string;
  targets: { x: number; y: number }[];
  onCell: (x: number, y: number) => void;
  last?: Move;
};
type Gesture = {
  id: string;
  x: number;
  y: number;
  startX: number;
  startY: number;
  pointer: number;

  repeat: boolean;
};
export function Board({
  pos,
  side,
  draggableSide = side,
  fileMode,
  selected,
  targets,
  onCell,
  last,
  children,
  replay = false,
}: Props & { replay?: boolean; children?: React.ReactNode }) {
  const { w, h, pieces } = pos;
  const gesture = useRef<Gesture | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number }>();
  const [hover, setHover] = useState<string>();
  const checked = pos.inCheck || check(pos, pos.turn);
  type Mark = { from: number; to: number };
  const [marks, mark] = useState<Mark[]>([]);
  const [wheel, open] = useState<{ id: string; x: number; y: number }>();
  const [tags, tag] = useState<Record<string, string>>({});
  const dims = useRef([w, h]);
  useEffect(() => {
    const [a, b] = dims.current;
    dims.current = [w, h];
    const shift = (v: number) =>
      (Math.floor(v / a) + (h - b) / 2) * w + (v % a) + (w - a) / 2;
    mark((list) =>
      list
        .map(({ from, to }) => ({ from: shift(from), to: shift(to) }))
        .filter(
          (v) => v.from >= 0 && v.to >= 0 && v.to < w * h && v.from < w * h,
        ),
    );
  }, [w, h]);
  const [draw, stroke] = useState<Mark>();
  const pen = useRef<{ from: number; pointer: number } | undefined>(undefined);
  function point(e: PointerEvent) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) * w) / rect.width),
      y = Math.floor(((e.clientY - rect.top) * h) / rect.height);
    return x < 0 || x >= w || y < 0 || y >= h ? -1 : y * w + x;
  }
  function toggle(to: number, e: PointerEvent) {
    const from = pen.current!.from;
    const foe = pieces.find(
      (p) =>
        p.x === col(to % w) &&
        p.y === row(Math.floor(to / w)) &&
        p.s !== draggableSide &&
        p.t !== "z",
    );
    if (from === to && foe) open({ id: foe.id, x: e.clientX, y: e.clientY });
    else if (to >= 0)
      mark((list) =>
        list.some((v) => v.from === from && v.to === to)
          ? list.filter((v) => v.from !== from || v.to !== to)
          : [...list, { from, to }],
      );
    pen.current = undefined;
    stroke(undefined);
  }

  const [column, highlight] = useState<number>();
  const chosenPiece = pieces.find(
    (f) => f.id === selected && f.s === draggableSide,
  );
  const info =
    pieces.find(
      (f) => f.id === hover && f.s === draggableSide && f.xp !== undefined,
    ) ?? chosenPiece;
  const gem =
    chosenPiece?.xp !== undefined && !replay
      ? chosenPiece.gem === undefined
        ? gemSquare(pos, chosenPiece)
        : chosenPiece.gem
      : undefined;
  const upcoming =
    pos.winter === undefined
      ? undefined
      : front(pos)[(pos.ice?.length ?? 0) / 2];
  const col = (x: number) => (side ? w - 1 - x : x);
  const row = (y: number) => (side ? h - 1 - y : y);
  const [curtain, setCurtain] = useState(!!pos.red);
  useEffect(() => {
    if (pos.red) {
      setCurtain(true);
      return;
    }
    const t = setTimeout(() => setCurtain(false), 920);
    return () => clearTimeout(t);
  }, [!!pos.red]);
  const step =
    "min(" + (curtain ? "71" : "90") + "cqw / " + w + ",90cqh / " + h + ")";
  function down(e: PointerEvent<HTMLDivElement>, x: number, y: number) {
    if (e.button === 2) {
      e.preventDefault();
      const from = row(y) * w + col(x);
      pen.current = { from, pointer: e.pointerId };
      stroke({ from, to: from });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (!e.isPrimary || e.button !== 0) return;

    const piece = pieces.find((p) => p.x === x && p.y === y);
    if (piece && piece.t !== "z" && piece.s === draggableSide) {
      gesture.current = {
        id: piece.id,
        x,
        y,
        startX: e.clientX,
        startY: e.clientY,
        pointer: e.pointerId,
        repeat: piece.id === selected,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (!piece || piece.id !== selected) onCell(x, y);
  }
  function move(e: PointerEvent) {
    if (pen.current?.pointer === e.pointerId) {
      const to = point(e);
      if (to >= 0) stroke({ from: pen.current.from, to });
      return;
    }
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const x = e.clientX - g.startX,
      y = e.clientY - g.startY;
    if (Math.hypot(x, y) > 4 || drag) setDrag({ id: g.id, x, y });
  }
  function cancel() {
    pen.current = undefined;
    stroke(undefined);
    gesture.current = null;
    setDrag(undefined);
    setHover(undefined);
  }
  function up(e: PointerEvent) {
    if (pen.current?.pointer === e.pointerId) {
      toggle(point(e), e);
      return;
    }
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const dest = document
      .elementsFromPoint(e.clientX, e.clientY)
      .find((el) => el.matches(".board [data-x][data-y]")) as
      HTMLElement | undefined;
    const x = Number(dest?.dataset.x),
      y = Number(dest?.dataset.y);
    if (dest && (g.x !== x || g.y !== y || (g.repeat && !drag))) onCell(x, y);
    cancel();
  }
  const unitW = 100 / w + "%",
    unitH = 100 / h + "%";
  return (
    <div className="board-holder">
      {info?.xp !== undefined &&
        !drag &&
        createPortal(
          <Talent piece={info} name={names[info.t]} />,
          document.body,
        )}
      {wheel &&
        createPortal(
          <div
            className="wheelMask"
            onClick={() => open(undefined)}
            onContextMenu={(e) => {
              e.preventDefault();
              open(undefined);
            }}
          >
            <div
              className="wheel"
              role="menu"
              style={{
                left: Math.max(99, Math.min(innerWidth - 99, wheel.x)),
                top: Math.max(99, Math.min(innerHeight - 99, wheel.y)),
              }}
            >
              {[
                "♞ Прыжок",
                "♛ Сила",
                "↻ Возвращение",
                "⚡ Угроза",
                "★ Важно",
                "? Неизвестно",
                "× Снять",
              ].map((label, i) => (
                <button
                  key={label}
                  title={label.slice(2)}
                  aria-label={label.slice(2)}
                  style={{
                    left: 82 + (i === 6 ? 0 : 64 * Math.sin((i * Math.PI) / 3)),
                    top: 82 - (i === 6 ? 0 : 64 * Math.cos((i * Math.PI) / 3)),
                  }}
                  onClick={() =>
                    tag((old) => ({
                      ...old,
                      [wheel.id]: i === 6 ? "" : label[0],
                    }))
                  }
                >
                  <Glyph symbol={label[0]} />
                </button>
              ))}
            </div>
          </div>,
          document.body,
        )}
      {marks.length > 0 && (
        <button className="erasePlan" onClick={() => mark([])}>
          Стереть стрелки
        </button>
      )}
      <div
        className={
          "board" +
          (pos.winter !== undefined ? " tundra" : "") +
          (pos.red ? " revolution" : curtain ? " retreat" : "")
        }
        style={{
          width: "calc(" + step + " * " + w + ")",
          height: "calc(" + step + " * " + h + ")",
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onPointerLeave={() => {
          setHover(undefined);
          highlight(undefined);
        }}
      >
        {pos.winter !== undefined && (
          <div
            className="rime"
            style={{ opacity: Math.min(1, 0.24 + pos.winter * 0.09) }}
          >
            {[0, 1, 2, 3].map((n) => (
              <i key={n} />
            ))}
          </div>
        )}
        {(pos.red || curtain) && (
          <>
            <i className="silk west" />
            <i className="silk east" />
            <span className="redTimer">
              ★{" "}
              {pos.red?.target !== undefined
                ? "Артобстрел · после ответа"
                : pos.red?.side === side
                  ? "Ваших ходов"
                  : "Ходов соперника"}{" "}
              · {pos.red?.left ?? 0}
            </span>
          </>
        )}
        {(pos.order || pos.red?.target !== undefined) && (
          <svg
            className="orders"
            aria-hidden="true"
            viewBox={"0 0 " + w + " " + h}
          >
            {pos.order &&
              (() => {
                const { from, to, ply } = pos.order,
                  x = col(from % w) + 0.5,
                  y = row(Math.floor(from / w)) + 0.5,
                  dx = col(to % w) + 0.5 - x,
                  dy = row(Math.floor(to / w)) + 0.5 - y,
                  l = Math.hypot(dx, dy);
                if (!l) return null;
                return (
                  <g
                    key={ply}
                    transform={`translate(${x} ${y}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
                  >
                    <g className="march">
                      <circle
                        r=".115"
                        fill="#ffd3a6"
                        stroke="#a00613"
                        strokeWidth=".055"
                      />
                      <path
                        d={`M.09 -.066 Q${l * 0.48} -.19 ${l - 0.44} -.14 L${l - 0.48} -.31 L${l - 0.05} 0 L${l - 0.48} .31 L${l - 0.44} .14 Q${l * 0.48} .19 .09 .066Z`}
                        fill="#ec1c2d"
                        stroke="#ffbf8b"
                        strokeWidth=".022"
                      />
                      <path
                        d={`M.16 0 H${l - 0.24}`}
                        stroke="#85101a"
                        strokeWidth=".035"
                        strokeDasharray=".11 .06"
                      />
                    </g>
                  </g>
                );
              })()}
            {pos.red?.target !== undefined && (
              <g
                transform={`translate(${col(pos.red.target % w) + 0.5} ${row(Math.floor(pos.red.target / w)) + 0.5})`}
              >
                <g
                  className="sight"
                  fill="none"
                  stroke="#ff361a"
                  strokeWidth=".055"
                >
                  <circle r=".395" />
                  <path d="M-.5 0H-.27M.5 0H.27M0 -.5V-.27M0 .5V.27" />
                </g>
              </g>
            )}
          </svg>
        )}
        <Bombardment pos={pos} side={side} replay={replay} />
        <i className="expandFlash" key={w + "x" + h} />
        <div className="board-rail">
          {[0, 90, 180, 270].map((d) => (
            <svg
              key={d}
              viewBox="0 0 40 40"
              style={{
                left: d === 90 || d === 180 ? "100%" : 0,
                top: d >= 180 ? "100%" : 0,
                transform: "translate(-50%,-50%) rotate(" + d + "deg)",
              }}
            >
              <path
                d="M7 33 Q16 30 20 20 Q30 16 33 7 L37 20 Q22 22 20 37Z"
                fill="#241832"
                stroke="#e8ba85"
              />
              <path
                d="M13 13L22 16 16 22Z M16 16L30 30"
                stroke="#ffe3aa"
                fill="#fbd99c"
              />
            </svg>
          ))}
        </div>
        <div
          className="board-grid"
          style={{
            gridTemplateColumns: "repeat(" + w + ",1fr)",
            gridTemplateRows: "repeat(" + h + ",1fr)",
          }}
        >
          {Array.from({ length: w * h }, (_, i) => {
            const x = col(i % w),
              y = row(Math.floor(i / w));
            const v = pieces.find((p) => p.x === x && p.y === y);
            const hole = pos.holes?.includes(y * w + x);
            const target = targets.some((m) => m.x === x && m.y === y);
            const alert = v?.t === "k" && v.s === pos.turn && checked;
            const text = v
              ? [
                  v.frozen
                    ? v.t === "z"
                      ? "Зомби спит · осталось ходов " + v.frozen
                      : names[v.t] + " · ходит со следующего хода"
                    : names[v.t],
                  ...(v.t === "a"
                    ? [
                        v.high
                          ? "В воздухе. Летит по прямой и приземляется"
                          : "На земле. Ходит по диагонали",
                        "Повторный клик меняет высоту за ход",
                      ]
                    : []),
                  ...v.mods.map((m) => abilities[m]),
                ].join(" · ")
              : "";
            return (
              <div
                key={x + "-" + y}
                data-x={x}
                data-y={y}
                role="button"
                tabIndex={hole ? -1 : 0}
                aria-label={file(x) + (h - y) + " " + text}
                className={[
                  "tile",
                  fileMode && column === x ? "fileGlow" : "",
                  pos.fog &&
                  !pieces.some(
                    (a) =>
                      a.s === draggableSide &&
                      a.t !== "z" &&
                      Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) <= 1,
                  )
                    ? "mist"
                    : "",
                  ice(pos, x, y)
                    ? "ice"
                    : upcoming === Math.min(y * w + x, w * h - 1 - y * w - x)
                      ? "nextIce"
                      : "",
                  hole ? "void" : (x + y) % 2 ? "dark" : "light",
                  last?.x === x && last.y === y ? "recent" : "",
                  v && v.id === selected ? "chosen" : "",
                  alert ? "danger" : "",
                  target
                    ? v
                      ? v.id === selected
                        ? "change-height"
                        : "take"
                      : "available"
                    : "",
                ].join(" ")}
                onPointerDown={(e) => !ice(pos, x, y) && !hole && down(e, x, y)}
                onPointerEnter={() => {
                  setHover(v?.id);
                  if (fileMode) highlight(x);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onCell(x, y);
                  }
                }}
              >
                {gem && gem.x === x && gem.y === y && (
                  <svg
                    className="xpGem"
                    viewBox="0 0 60 80"
                    aria-label="Кристалл +3 XP"
                  >
                    <path fill="#218d89" d="M30 3 55 39 30 77 5 39Z" />
                    <path
                      fill="#e2fff5"
                      d="M30 3 22 35 5 39ZM22 35 40 35 30 77Z"
                    />
                    <path
                      fill="#54ffcb"
                      d="M30 3 40 35 22 35ZM40 35 55 39 30 77Z"
                    />
                    <path
                      fill="none"
                      stroke="white"
                      strokeWidth="2"
                      d="M30 3 55 39 30 77 5 39Z M5 39 22 35H40L55 39"
                    />
                  </svg>
                )}
                {pos.portals?.includes(y * w + x) && (
                  <i
                    className="gate"
                    title="Переход на парную клетку за тот же ход"
                  />
                )}
                {pos.anomaly === y * w + x && (
                  <i className="morph-zone" title="Аномалия превращения">
                    ✧
                  </i>
                )}
                {col(x) === 0 && <span className="rank-label">{h - y}</span>}
                {row(y) === h - 1 && (
                  <span className="file-label">{file(x)}</span>
                )}
                {v &&
                v.xp === undefined &&
                (v.mods.length > 0 || v.t === "a" || v.t === "z") &&
                hover === v.id &&
                !drag ? (
                  <span
                    className="ability-tip"
                    style={{
                      [row(y) < 2 ? "top" : "bottom"]: "105%",
                      left: col(x) < 2 ? "0" : col(x) > w - 3 ? "auto" : "50%",
                      right: col(x) > w - 3 ? "0" : "auto",
                      transform:
                        col(x) >= 2 && col(x) <= w - 3
                          ? "translateX(-50%)"
                          : "",
                    }}
                  >
                    {text}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="marble-grain" />
        {children}
        <svg
          className="board-orbit"
          viewBox="0 0 800 800"
          preserveAspectRatio="none"
        >
          <g fill="none" stroke="#fbc383" strokeWidth="1.1">
            {[285, 342, 372].map((r, i) => (
              <ellipse
                key={r}
                cx="400"
                cy="400"
                rx={r}
                ry={r * 0.77}
                strokeDasharray={i === 1 ? "3 7" : undefined}
              />
            ))}
          </g>
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              transform={
                "translate(" +
                (400 + 342 * Math.cos((i * Math.PI) / 6)) +
                " " +
                (400 + 263 * Math.sin((i * Math.PI) / 6)) +
                ")"
              }
              d="M0 -13L3 -3 10 0 3 3 0 13 -3 3 -10 0 -3 -3Z"
              fill="#ffe5af"
            />
          ))}
        </svg>
        <svg
          aria-hidden="true"
          className="plans"
          viewBox={"0 0 " + w + " " + h}
        >
          {[...marks, ...(draw ? [draw] : [])].map(({ from, to }, i) => {
            const x = (from % w) + 0.5,
              y = Math.floor(from / w) + 0.5,
              dx = (to % w) + 0.5 - x,
              dy = Math.floor(to / w) + 0.5 - y,
              l = Math.hypot(dx, dy);
            return l === 0 ? (
              <circle
                key={i}
                cx={x}
                cy={y}
                r=".414"
                strokeWidth=".085"
                stroke="currentColor"
                fill="none"
              />
            ) : (
              <path
                key={i}
                transform={
                  "translate(" +
                  x +
                  " " +
                  y +
                  ") rotate(" +
                  (Math.atan2(dy, dx) * 180) / Math.PI +
                  ")"
                }
                d={
                  "M0 -.075 H" +
                  (l - 0.4) +
                  " V-.22 L" +
                  l +
                  " 0 L" +
                  (l - 0.4) +
                  " .22 V.075 H0Z"
                }
                fill="currentColor"
              />
            );
          })}
        </svg>
        <AnimatePresence initial={false} custom={pos.impact}>
          {pieces.map((p) => {
            const held = drag?.id === p.id;
            const chosen = selected === p.id;
            return (
              <motion.div
                key={p.id}
                className={ice(pos, p.x, p.y) ? "unit glazed" : "unit"}
                style={{
                  width: unitW,
                  height: unitH,
                  zIndex: held ? 8 : chosen ? 6 : last?.id === p.id ? 5 : 3,
                }}
                initial={{
                  opacity: 0,
                  scale: 0.25,
                  x: col(p.x) * 100 + "%",
                  y: row(p.y) * 100 + "%",
                }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  x: col(p.x) * 100 + "%",
                  y: row(p.y) * 100 + "%",
                }}
                exit="gone"
                variants={{
                  gone: (shot: Position["impact"]) => ({
                    opacity: 0,
                    scale: 0.3,
                    rotate: 25,
                    filter: "brightness(3) blur(3px)",
                    transition: {
                      duration: 0.18,
                      delay:
                        shot?.hit && shot.cell === p.y * w + p.x
                          ? flightMs / 1000
                          : 0,
                    },
                  }),
                }}
                transition={{ duration: 0.29, ease: [0.22, 0.75, 0.25, 1] }}
              >
                <div
                  className={
                    "lift" + (chosen ? " raised" : "") + (held ? " held" : "")
                  }
                  style={
                    held
                      ? {
                          transform:
                            "translate(" +
                            drag.x +
                            "px," +
                            drag.y +
                            "px) scale(1.14)",
                        }
                      : {}
                  }
                >
                  <div
                    key={
                      p.mods.join(".") +
                      p.t +
                      (last?.id === p.id && pos.portals?.includes(p.y * w + p.x)
                        ? p.x + "-" + p.y
                        : "")
                    }
                    className={
                      (p.mods.length ? "enchanted" : "") +
                      (p.high ? " airborne" : "") +
                      (last?.id === p.id && pos.portals?.includes(p.y * w + p.x)
                        ? " warp"
                        : "") +
                      (last?.id === p.id &&
                      pos.anomaly === p.y * w + p.x &&
                      p.t !== "k"
                        ? " morphing"
                        : "")
                    }
                  >
                    <Unit p={p} />
                    {pos.red?.side === p.s && p.t === "k" && (
                      <div className="commander">
                        <i />
                        <svg viewBox="0 0 100 30">
                          <path
                            d="M50 8C29 -12 17 24 1 9Q12 39 50 18Q88 39 99 9C83 24 71 -12 50 8"
                            fill="#161012"
                            stroke="#9e7250"
                            strokeWidth="1.4"
                          />
                        </svg>
                      </div>
                    )}
                    {p.t === "p" && pos.red?.ids.includes(p.id) && (
                      <div className="guard">★</div>
                    )}
                    {tags[p.id] && (
                      <b className="pieceNote" data-symbol={tags[p.id]}>
                        <Glyph symbol={tags[p.id]} />
                      </b>
                    )}
                    {chosen &&
                      p.t === "a" &&
                      targets.some((t) => t.x === p.x && t.y === p.y) && (
                        <span className="alt-tag">
                          {p.high ? "Вниз" : "Вверх"}
                        </span>
                      )}
                    {p.xp !== undefined && !replay && <XPFlash xp={p.xp} />}
                    {(p.xp !== undefined ||
                      p.mods.length > 0 ||
                      p.enhanced) && (
                      <i className="sigil" aria-label="Улучшенная фигура" />
                    )}
                    {!!p.frozen && <span className="ice">{p.frozen}</span>}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}

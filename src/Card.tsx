import { useRef, useEffect, useState, type PointerEvent } from "react";
import { locked } from "./winter";
import { motion } from "motion/react";
import { cards } from "./cards";
import { ranks, suits, suit } from "./duel";
export function Face({ c }: { c: number }) {
  return (
    <span className={"playingCard color" + suit(c)}>
      <b>{ranks[c % 9]}</b>
      <i>{suits[suit(c)]}</i>
    </span>
  );
}
export const hues = [
  "#ced7f4",
  "#68f1bb",
  "#68bcff",
  "#d886ff",
  "#ffca56",
  "#ff598b",
  "#6af7ee",
];
export function Card({
  banned = false,
  icy = false,
  id,
  i = 0,
  count = 1,
  chosen = false,
  index,
}: {
  banned?: boolean;
  icy?: boolean;
  id: number;
  i?: number;
  count?: number;
  chosen?: boolean;
  index?: number;
}) {
  const c = cards[id],
    a = i - (count - 1) / 2;
  return (
    <motion.div
      className={
        (icy ? "glazed " : "") +
        "card rank" +
        c.rarity +
        " " +
        (id >= 31
          ? id === 33
            ? "law "
            : ""
          : id === 30
            ? "redCard "
            : id === 29
              ? "trick "
              : id >= 23
                ? "law "
                : id >= 20
                  ? "victory "
                  : "") +
        (c.rarity === 5 ? "myth " : "") +
        (chosen ? "chosen" : "")
      }
      style={{ "--hue": hues[c.rarity], zIndex: chosen ? 30 : i + 1 } as any}
      initial={
        index === undefined
          ? { opacity: 0, scale: 0.6 }
          : { opacity: 0, scale: 0.94, x: i === 0 ? -48 : 48 }
      }
      transition={{ duration: 0.28, ease: [0.2, 0.72, 0.3, 1] }}
      animate={{
        x: 0,
        opacity: 1,
        scale: chosen ? 1.1 : 1,
        rotate: chosen ? 0 : a * 8,
        y: chosen ? -15 : Math.abs(a) * 11,
      }}
      whileHover={{ scale: 1.12, y: -26, rotate: 0, zIndex: 40 }}
      layout={index === undefined ? false : "position"}
      layoutDependency={i}
      data-index={index}
      draggable={false}
      title={c.desc}
    >
      {banned && (
        <span className="ironSeal" aria-label="Запрещено до конца раунда">
          <BanLock />
          Запрещено
        </span>
      )}
      {id >= 39 ? (
        <div
          className="art"
          style={{
            backgroundImage: "url(/ascend.webp)",
            backgroundSize: "300% 100%",
            backgroundPosition: (id - 39) * 50 + "% 0%",
          }}
        />
      ) : id >= 31 ? (
        <div
          className="art"
          style={{
            backgroundImage:
              id >= 35 ? "url(/edicts.webp)" : "url(/winter.webp)",
            backgroundSize: "200% 200%",
            backgroundPosition:
              ((id - 31) % 2) * 100 +
              "% " +
              ((id - 31) % 4 >= 2 ? 100 : 0) +
              "%",
          }}
        />
      ) : id === 30 ? (
        <div className="redArt" />
      ) : id === 29 ? (
        <div className="jesterArt" />
      ) : id >= 20 ? (
        <div
          className="art"
          style={{
            backgroundImage: "url(/laws.webp)",
            backgroundSize: "300% 300%",
            backgroundPosition:
              ((id - 20) % 3) * 50 +
              "% " +
              Math.floor((id - 20) / 3) * 50 +
              "%",
          }}
        />
      ) : (
        <div
          className="art"
          style={{
            backgroundImage: id >= 15 ? "url(/legends.webp)" : undefined,
            backgroundSize: id >= 15 ? "300% 200%" : undefined,
            backgroundPosition:
              id >= 15
                ? (id % 3) * 50 + "% " + Math.floor((id - 15) / 3) * 100 + "%"
                : (id % 5) * 25 + "% " + Math.floor(id / 5) * 50 + "%",
          }}
        />
      )}
      <strong>{c.name}</strong>
      <small>
        {id >= 20 && id <= 22
          ? "Цель победы"
          : id === 28
            ? "Отмена закона"
            : [
                "Обычная",
                "Необычная",
                "Редкая",
                "Эпическая",
                "Легендарная",
                "Мифик",
                "Тайный закон",
              ][c.rarity]}
      </small>
      <b>✦</b>
    </motion.div>
  );
}
export function Dust({ r = 3 }: { r?: number }) {
  return (
    <div className="dust">
      {Array.from({ length: 12 + r * 13 }, (_, i) => (
        <motion.i
          key={i}
          style={{ background: hues[r], color: hues[r] }}
          animate={{
            x: Math.sin(i * 31) * (90 + i * 3),
            y: Math.cos(i * 31) * (90 + i * 3),
            opacity: [0, 1, 0],
            scale: [0, 1 + r * 0.35, 0],
          }}
          transition={{
            duration: 1 + r * 0.24,
            delay: i * 0.008,
            repeat: Infinity,
          }}
        />
      ))}
    </div>
  );
}

type Grab = {
  pointer: number;
  index: number;
  banned?: boolean;
  icy?: boolean;
  id: number;
  x: number;
  y: number;
  drag: boolean;
  swipe: boolean;
};
export function Hand({
  bans,
  winter,
  legal,
  hand,
  chosen,
  start,
  scroll,
  pick,
  drop,
}: {
  bans?: number[];
  winter?: number;
  legal?: number[];
  hand: number[];
  chosen: number;
  start: number;
  scroll: (i: number) => void;
  pick: (i: number) => void;
  drop: (i: number, x: number, y: number, board: number) => void;
}) {
  const [open, show] = useState(false);
  const [held, hold] = useState<number>();
  const grab = useRef<Grab | null>(null);
  const target = useRef<HTMLElement | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const wheel = useRef(-Infinity);
  const capacity = () => (innerWidth >= 1280 ? 5 : innerWidth >= 980 ? 4 : 3);
  const [width, resize] = useState(capacity);
  useEffect(() => {
    const fit = () => resize(capacity());
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const size = legal ? hand.length : width;
  const last = Math.max(0, hand.length - size);
  const first = Math.min(start, last);
  const visible = hand.slice(first, first + size);
  function clear() {
    grab.current = null;
    target.current
      ?.closest(".board")
      ?.querySelectorAll(".fileDrop")
      .forEach((t) => t.classList.remove("fileDrop"));
    target.current?.classList.remove("dropAim");
    target.current = null;
    hold(undefined);
    show(false);
  }
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") clear();
    };
    window.addEventListener("blur", clear);
    window.addEventListener("keydown", escape);
    return () => {
      target.current
        ?.closest(".board")
        ?.querySelectorAll(".fileDrop")
        .forEach((t) => t.classList.remove("fileDrop"));
      target.current?.classList.remove("dropAim");
      window.removeEventListener("blur", clear);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  function shift(direction: number) {
    scroll(Math.max(0, Math.min(last, first + direction)));
  }
  function tile(x: number, y: number) {
    return (
      document
        .elementFromPoint(x, y)
        ?.closest<HTMLElement>(".board .tile[data-x][data-y]") ?? null
    );
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || grab.current) return;
    if (!open && !legal) {
      show(true);
      return;
    }
    const card = (e.target as Element).closest<HTMLElement>("[data-index]");
    if (!card || card.matches(":disabled")) return;
    const index = Number(card.dataset.index);
    if (!legal && bans?.includes(hand[index])) return;
    grab.current = {
      index,
      id: hand[index],
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      drag: false,
      swipe: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = grab.current;
    if (!g) {
      if (e.pointerType === "mouse" && !e.buttons && !open) show(true);
      return;
    }
    if (g.pointer !== e.pointerId) return;
    const x = e.clientX,
      y = e.clientY,
      dx = x - g.x,
      dy = y - g.y;
    if (!g.drag && !g.swipe) {
      if (Math.hypot(dx, dy) < 6) return;
      if (e.pointerType === "touch" && last && Math.abs(dx) > 2 * Math.abs(dy))
        g.swipe = true;
      else {
        g.drag = true;
        hold(g.id);
        show(false);
      }
    }
    if (g.swipe) return;
    const el = tile(x, y);
    if (target.current !== el) {
      target.current
        ?.closest(".board")
        ?.querySelectorAll(".fileDrop")
        .forEach((t) => t.classList.remove("fileDrop"));
      target.current?.classList.remove("dropAim");
      el?.classList.add("dropAim");
      if (g.id === 40 && el)
        el.closest(".board")
          ?.querySelectorAll('[data-x="' + el.getAttribute("data-x") + '"]')
          .forEach((t) => t.classList.add("fileDrop"));
      target.current = el;
    }
    if (ghost.current) {
      // Keep the full target square visible even when aiming at its edge.
      const rect = el?.getBoundingClientRect();
      const right = Math.max(x + 36, (rect?.right ?? x) + 10);
      const left = Math.min(x - 92, (rect?.left ?? x) - 66);
      const gx = right + 64 < innerWidth ? right : left;
      const gy = Math.max(4, Math.min(innerHeight - 96, y - 46));
      ghost.current.style.transform = `translate3d(${gx}px,${gy}px,0)`;
    }
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const g = grab.current;
    if (!g || g.pointer !== e.pointerId) return;
    clear();
    if (hand[g.index] !== g.id) return;
    if (g.swipe) {
      shift(e.clientX < g.x ? 1 : -1);
      show(true);
      return;
    }
    if (!g.drag) return pick(g.index);
    if (legal) {
      if (document.elementFromPoint(e.clientX, e.clientY)?.closest(".bout"))
        pick(g.index);
      return;
    }
    const el = tile(e.clientX, e.clientY);
    if (el)
      drop(
        g.index,
        Number(el.dataset.x),
        Number(el.dataset.y),
        Number(el.closest("[data-world]")?.getAttribute("data-world") || 0),
      );
  }
  return (
    <>
      <div
        className={
          "fanDock" +
          (legal ? " myCards open" : open ? " open" : "") +
          (held !== undefined ? " carrying" : "")
        }
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse" && !grab.current && !e.buttons)
            show(true);
        }}
        onPointerLeave={(e) => {
          if (!grab.current && e.pointerType === "mouse") show(false);
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={clear}
        onLostPointerCapture={() => {
          if (grab.current) clear();
        }}
        onWheel={(e) => {
          if ((!open && !legal) || grab.current || !last) return;
          const delta =
            Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
          if (!delta || performance.now() - wheel.current < 135) return;
          wheel.current = performance.now();
          shift(Math.sign(delta));
        }}
      >
        <div className="hand">
          {visible.map((id, j) =>
            legal ? (
              <button
                key={id}
                data-index={first + j}
                data-held={id === held}
                disabled={!legal.includes(id)}
                style={
                  {
                    "--slot":
                      (j - (visible.length - 1) / 2) *
                      Math.min(0.87, 4.8 / Math.max(1, visible.length - 1)),
                    "--lift": Math.abs(j - (visible.length - 1) / 2) * 3 + "px",
                    "--tilt":
                      (j - (visible.length - 1) / 2) *
                        Math.min(5, 32 / visible.length) +
                      "deg",
                  } as any
                }
                onClick={(e) => {
                  if (e.detail === 0) pick(first + j);
                }}
              >
                <Face c={id} />
              </button>
            ) : (
              <Card
                banned={bans?.includes(id)}
                icy={locked({ winter }, id, first + j)}
                key={first + j + ":" + id}
                id={id}
                index={first + j}
                i={j}
                count={visible.length}
                chosen={chosen === first + j}
              />
            ),
          )}
          {!legal && open && (
            <span className="handCount" aria-label="Всего карт в руке">
              <svg
                width="16"
                height="16"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
              >
                <rect x="8" y="3" width="9" height="13" rx="2" />
                <path d="M6 5 3 6Q2 6 2 8L5 17Q5 19 8 18L10 17" />
              </svg>
              {hand.length}
            </span>
          )}
          {last > 0 && (
            <div className="fanTrack" aria-hidden="true">
              <i
                style={{
                  width: (100 * size) / hand.length + "%",
                  translate: (first * 100) / size + "% 0",
                }}
              />
            </div>
          )}
        </div>
      </div>
      <div ref={ghost} className="cardGhost" aria-hidden="true">
        {held !== undefined && (legal ? <Face c={held} /> : <Card id={held} />)}
      </div>
    </>
  );
}

function BanLock() {
  return (
    <svg
      viewBox="0 0 120 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d="M60 2 108 50 60 98 12 50Z M60 10 100 50 60 90 20 50Z"
        opacity=".36"
        strokeWidth="1"
      />
      <circle cx="60" cy="50" r="39" strokeDasharray="1 4" />

      <path
        d="M43 45V32a17 17 0 0 1 34 0v13h-6V32a11 11 0 0 0-22 0v13Z"
        fill="#392d24"
      />
      <path d="M35 42H85V70L60 84 35 70Z" fill="#271c19" />
      <path d="M40 47H80V67L60 78 40 67Z" />
      <path d="M58 62a5 5 0 1 1 4 0l2 8h-8Z" fill="currentColor" />
    </svg>
  );
}

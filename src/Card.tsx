import { useRef, useEffect, useState, type PointerEvent } from "react";
import { motion } from "motion/react";
import { cards } from "./cards";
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
  id,
  i = 0,
  count = 1,
  chosen = false,
  index,
}: {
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
        "card " +
        (id >= 23 ? "law " : id >= 20 ? "victory " : "") +
        (c.rarity === 5 ? "myth " : "") +
        (chosen ? "chosen" : "")
      }
      style={{ "--hue": hues[c.rarity], zIndex: chosen ? 30 : i + 1 } as any}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{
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
      {id >= 20 ? (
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
  id: number;
  x: number;
  y: number;
  drag: boolean;
  swipe: boolean;
};
export function Hand({
  hand,
  chosen,
  start,
  scroll,
  pick,
  drop,
}: {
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
  const last = Math.max(0, hand.length - 3);
  const first = Math.min(start, last);
  const visible = hand.slice(first, first + 3);
  function clear() {
    grab.current = null;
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
    if (!open) {
      show(true);
      return;
    }
    const card = (e.target as Element).closest<HTMLElement>("[data-index]");
    if (!card) return;
    const index = Number(card.dataset.index);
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
      target.current?.classList.remove("dropAim");
      el?.classList.add("dropAim");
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
          (open ? " open" : "") +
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
          if (!open || grab.current || !last) return;
          const delta =
            Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
          if (!delta || performance.now() - wheel.current < 135) return;
          wheel.current = performance.now();
          shift(Math.sign(delta));
        }}
      >
        <div className="hand">
          {visible.map((id, j) => (
            <Card
              key={first + j + ":" + id}
              id={id}
              index={first + j}
              i={j}
              count={visible.length}
              chosen={chosen === first + j}
            />
          ))}
          {last > 0 && (
            <div className="fanTrack" aria-hidden="true">
              <i
                style={{
                  width: 300 / hand.length + "%",
                  translate: (first * 100) / 3 + "% 0",
                }}
              />
            </div>
          )}
        </div>
      </div>
      <div ref={ghost} className="cardGhost" aria-hidden="true">
        {held !== undefined && <Card id={held} />}
      </div>
    </>
  );
}

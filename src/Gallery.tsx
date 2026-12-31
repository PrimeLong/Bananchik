import { useEffect, useRef, useState } from "react";
import type { Piece } from "./types";
import { Unit } from "./Piece";
const demo = ["r", "p", "q", "n", "k", "a", "b"].map(
  (t, i) =>
    ({
      id: "show" + i,
      t,
      s: i === 6 ? 0 : i % 2 ? 1 : i === 0 ? 1 : 0,
      mods: [],
      x: 0,
      y: 0,
    }) as Piece,
);
const names: Record<string, string> = {
  r: "Ладья",
  p: "Пешка",
  n: "Конь",
  b: "Слон",
  q: "Ферзь",
  k: "Король",
  a: "Астрал",
  z: "Зомби",
};
export function Gallery({ dead }: { dead: Piece[] }) {
  const list = dead.length ? dead : demo;
  const [index, set] = useState(0),
    [fallback, fail] = useState(false);
  const i = Math.min(index, list.length - 1),
    p = list[i];
  const el = useRef<HTMLDivElement>(null),
    angle = useRef(0),
    drag = useRef([0, 0]),
    current = useRef({ list, i });
  current.current = { list, i };
  function step(n: number) {
    set((v) => (v + n + list.length) % list.length);
  }
  useEffect(() => set(Math.max(0, dead.length - 1)), [dead.length]);
  useEffect(() => {
    let done = false,
      stop: undefined | (() => void);
    const node = el.current!;
    let last = 0;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (Date.now() - last > 180) {
        set(
          (v) =>
            (v + Math.sign(e.deltaY) + current.current.list.length) %
            current.current.list.length,
        );
        last = Date.now();
      }
    }
    node.addEventListener("wheel", wheel, { passive: false });
    import("./sculpt")
      .then(({ mount }) => {
        if (!done) stop = mount(node, current, angle);
      })
      .catch(() => fail(true));
    return () => {
      done = true;
      stop?.();
      node.removeEventListener("wheel", wheel);
    };
  }, []);
  return (
    <div className="gallery">
      <div
        className="museum"
        ref={el}
        aria-label="Вращайте мышью, листайте колёсиком"
        onPointerDown={(e) => {
          drag.current = [e.clientX, e.clientY];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.buttons) {
            angle.current += (e.clientX - drag.current[0]) * 0.022;
            drag.current[0] = e.clientX;
          }
        }}
        onPointerUp={(e) => {
          const y = e.clientY - drag.current[1];
          if (Math.abs(y) > 32) step(Math.sign(-y));
        }}
      >
        {fallback && (
          <div className="bust" key={p.id}>
            <Unit p={p} />
          </div>
        )}
      </div>
      <div className="pager">
        <button aria-label="Предыдущая фигура" onClick={() => step(-1)}>
          ‹
        </button>
        <span key={p.id}>
          {names[p.t]}{" "}
          <small>
            {i + 1} / {list.length}
          </small>
        </span>
        <button aria-label="Следующая фигура" onClick={() => step(1)}>
          ›
        </button>
      </div>
    </div>
  );
}

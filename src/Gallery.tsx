import { useRef, useEffect, useState } from "react";
import type { Match, Side, Piece } from "./types";
export function Backdrop({
  dead,
  motionOn,
}: {
  dead: Piece[];
  motionOn: boolean;
}) {
  const pieces = useRef(dead);
  pieces.current = dead;
  const ref = useRef<HTMLDivElement>(null);
  const visible = dead.length > 0;
  useEffect(() => {
    if (!visible) return;
    let active = true,
      stop: (() => void) | undefined;
    import("./sculpt")
      .then(({ mount }) => {
        if (active && ref.current) stop = mount(ref.current, pieces);
      })
      .catch(() => {
        /* Static studio remains on devices without WebGL. */
      });
    return () => {
      active = false;
      stop?.();
    };
  }, [visible]);
  return (
    <div
      aria-hidden="true"
      data-captures={dead.length}
      className="backdrop"
      data-moving={motionOn}
      ref={ref}
    />
  );
}
type Notice = { id: number; event?: string };
export function Signals({ m, foe }: { m: Match; foe: Side }) {
  const prev = useRef(m),
    serial = useRef(0);
  const [queue, set] = useState<Notice[]>([]);
  const first = queue[0];
  useEffect(() => {
    const old = prev.current;
    prev.current = m;
    if (old.round !== m.round) {
      set([]);
      return;
    }
    const added: Notice[] = [];
    const count = (state: Match) =>
      state.players[foe].plays ?? state.players[foe].used.length;
    for (let i = count(old); i < count(m); i++)
      added.push({ id: ++serial.current });
    if (m.event && (m.ply ?? 0) > (old.ply ?? 0))
      added.push({ id: ++serial.current, event: m.event });
    if (added.length) set((q) => [...q, ...added]);
  }, [m, foe]);
  useEffect(() => {
    if (!first) return;
    const timer = setTimeout(
      () => set((q) => q.slice(1)),
      first.event ? 4200 : 2000,
    );
    return () => clearTimeout(timer);
  }, [first]);
  if (!first) return null;
  return (
    <div
      role="status"
      key={first.id}
      className={"signal " + (first.event ? "incident" : "secret")}
    >
      {first.event ? (
        <>
          <small>СЛУЧАЙНОЕ СОБЫТИЕ</small>
          <i>
            {/зомби|Заражение/.test(first.event)
              ? "☣"
              : first.event.includes("Разлом")
                ? "◩"
                : "✦"}
          </i>
          <strong>{first.event}</strong>
        </>
      ) : (
        <>
          <div className="deck">
            <span>✧</span>
          </div>
          <strong>Соперник применил карту</strong>
        </>
      )}
    </div>
  );
}

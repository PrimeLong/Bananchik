import { useEffect, useRef, useState } from "react";
import { autoDuel } from "./duel";
import { act } from "./match";
import { legalMoves } from "./engine";
import { publicState } from "./validate";
import type { Snapshot } from "./network";
import type { Action, Side } from "./types";
export function useBrain(
  game: Snapshot | undefined,
  save: (g: Snapshot) => void,
) {
  const [thinking, set] = useState(false);
  const worker = useRef<Worker | null>(null);
  const solo = !!game?.state.config;
  useEffect(() => {
    if (!solo) return;
    worker.current = new Worker(new URL("./brain.worker.ts", import.meta.url), {
      type: "module",
    });
    return () => {
      worker.current?.terminate();
      worker.current = null;
    };
  }, [solo]);
  useEffect(() => {
    const w = worker.current;
    set(false);
    if (!w || !game?.state.config) return;
    const m = game.state,
      s = (1 - game.side) as Side;
    if (m.auction) {
      const lot = m.auction;
      if (lot.turn !== s) return;
      const risk =
        m.pos.inCheck || m.pos.pieces.filter((f) => f.s === s).length < 6;
      const ceiling = risk
        ? 1
        : ([18, 19, 30].includes(lot.card) ? 3 : 2) +
          (m.config!.level <= 2 ? 1 : 0);
      const timer = setTimeout(
        () =>
          save({
            ...game,
            state: act(m, s, {
              type: "bid",
              index: lot.offer < ceiling ? lot.offer + 1 : 0,
            }),
          }),
        1650,
      );
      return () => clearTimeout(timer);
    }
    if (m.prize) {
      if (m.prize.side !== s) return;
      set(true);
      const index = Math.max(...m.prize.choices);
      const timer = setTimeout(
        () => save({ ...game, state: act(m, s, { type: "claim", index }) }),
        1100,
      );
      return () => clearTimeout(timer);
    }
    if (m.duel) {
      if (m.duel.turn !== s) return;
      set(true);
      const action = autoDuel(publicState(m, s).duel!, m.config!.level);
      const wait = window.setTimeout(
        () => save({ ...game, state: act(m, s, action) }),
        650 + Math.random() * 400,
      );
      return () => window.clearTimeout(wait);
    }
    if (
      m.phase === "shop"
        ? m.players[s].ready
        : m.phase !== "play" || (m.pos.turn !== s && m.request !== game.side)
    )
      return;
    const view = publicState(m, s),
      rejected: Action[] = [];
    let disposed = false,
      timer = 0;
    function attempt(a: Action) {
      try {
        const state = act(m, s, a);
        save({ ...game!, state });
        return true;
      } catch {
        return false;
      }
    }
    function fallback() {
      if (disposed) return;
      if (m.phase === "shop") {
        attempt({ type: "ready" });
        return;
      }
      if (m.request === game!.side) {
        attempt({ type: "accept" });
        return;
      }
      for (const [board, pos] of [view.pos, view.other].entries())
        if (pos)
          for (const f of pos.pieces)
            if (f.s === s && f.t !== "z") {
              for (const move of legalMoves(pos, f.id))
                if (attempt({ ...move, board, type: "move" })) return;
              if (view.other && attempt({ type: "transfer", board, id: f.id }))
                return;
            }
      for (const f of view.dead)
        if (f.s === s && f.mods.includes("revive"))
          for (const [board, pos] of [view.pos, view.other].entries())
            if (pos)
              for (let y = 0; y < pos.h; y++)
                for (let x = 0; x < pos.w; x++)
                  if (attempt({ type: "revive", id: f.id, board, x, y }))
                    return;
      set(false);
    }
    const left =
      m.clock && m.config?.color === s
        ? m.clock[s] - (Date.now() - (m.since || Date.now()))
        : Infinity;
    set(true);
    let serial = 0;
    const ask = () => {
      w.postMessage({ view, side: s, rejected, serial: ++serial, stamp });
    };
    const stamp = Math.random();
    w.onmessage = ({ data }) => {
      if (disposed || data.stamp !== stamp || data.serial !== serial) return;
      const a = data.action;
      if (!a || rejected.length >= 6) return fallback();
      if (!attempt(a)) {
        rejected.push(a);
        ask();
      }
    };
    const delay = left < 6000 ? 30 : 400 + Math.random() * 420;
    timer = window.setTimeout(() => {
      ask();
      timer = window.setTimeout(
        fallback,
        Math.max(100, Math.min(4500, left / 6)),
      );
    }, delay);
    return () => {
      disposed = true;
      clearTimeout(timer);
      w.onmessage = null;
    };
  }, [game]);
  return thinking;
}

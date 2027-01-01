import { syncGoals } from "./laws.ts";
import { gemSquare, check } from "./engine.ts";
import { recallSquares } from "./match.ts";
import type { Action, Match } from "./types.ts";
export function parseAction(data: Record<string, unknown>): Action {
  if (
    typeof data.type !== "string" ||
    ![
      "draw",
      "agree",
      "reject",
      "bid",
      "claim",
      "duel",
      "pass",
      "yield",
      "buy",
      "ready",
      "next",
      "resign",
      "move",
      "card",
      "revive",
      "transfer",
      "request",
      "accept",
      "decline",
    ].includes(data.type)
  )
    throw Error();
  if (data.board !== undefined && data.board !== 0 && data.board !== 1)
    throw Error();
  if (
    data.axis !== undefined &&
    (data.type !== "card" || (data.axis !== "width" && data.axis !== "height"))
  )
    throw Error();
  for (const k of ["index", "copy", "x", "y"]) {
    const n = data[k];
    if (
      n !== undefined &&
      (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0)
    )
      throw Error();
  }
  for (const k of ["id", "id2"])
    if (data[k] !== undefined && typeof data[k] !== "string") throw Error();
  if (
    data.promotion !== undefined &&
    !["q", "b", "n", "r"].includes(String(data.promotion))
  )
    throw Error();
  if (data.promotion !== undefined && typeof data.promotion !== "string")
    throw Error();
  if (
    Object.keys(data).some(
      (k) =>
        ![
          "axis",
          "board",
          "type",
          "index",
          "copy",
          "x",
          "y",
          "id",
          "id2",
          "promotion",
        ].includes(k),
    )
  )
    throw Error();
  return data as Action;
}

// An undo snapshot includes both hands and never leaves the server.
export function publicState(state: Match, side: number): Match {
  const { undo, seed, memory, history2, ...rest } = state;
  const view = structuredClone({ ...rest, history: [] as string[] });

  if (state.laws?.some((l) => l.id === 33)) {
    delete view.last;
    for (const p of [view.pos, view.other, view.start])
      if (p) {
        p.fog = true;
        delete p.order;
        delete p.ep;
        const own = p.pieces.filter((f) => f.s === side && f.t !== "z");
        p.pieces = p.pieces.filter((f) =>
          own.some(
            (a) => Math.max(Math.abs(a.x - f.x), Math.abs(a.y - f.y)) <= 1,
          ),
        );
      }
  }
  if (view.prize && view.prize.side !== side) view.prize.choices = [];
  if (view.duel) {
    view.duel.deck.fill(-1);
    view.duel.hands[1 - side].fill(-1);
  }
  if (view.recon) {
    delete view.recon[1 - side];
    if (!view.recon[side]) delete view.recon;
  }
  syncGoals(view);
  view.hiddenLaws = view.laws?.filter((l) => l.s !== side).length ?? 0;
  view.canUndo = !!undo;
  view.laws = view.laws?.filter((l) => l.s === side);
  for (const [i, p] of view.players.entries())
    if (i !== side) {
      if (p.used.length) p.plays = p.used.length;
      p.hand.fill(-1);
      p.used = [];
    }
  for (const [i, p] of [view.pos, view.other].entries()) {
    if (!p) continue;
    const full = i ? state.other! : state.pos;
    if (state.phase === "play")
      for (const f of p.pieces)
        if (f.s === side && f.xp !== undefined)
          f.gem = gemSquare(full, f) ?? null;
    if (check(full, full.turn)) p.inCheck = true;
    if (state.phase === "play" && full.turn === side)
      for (const f of state.dead) {
        if (f.s === side && f.mods.includes("revive"))
          (p.recallSquares ??= {})[f.id] = recallSquares(state, f, i);
      }
  }
  for (const f of [
    ...view.dead,
    ...view.pos.pieces,
    ...view.start.pieces,
    ...(view.other?.pieces ?? []),
  ])
    if (f.s !== side) {
      if (f.mods.length || f.xp !== undefined) f.enhanced = true;
      delete f.xp;
      delete f.gem;
      f.mods = [];
    }
  return view;
}

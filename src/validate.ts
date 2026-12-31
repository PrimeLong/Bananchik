import type { Action, Match } from "./types.ts";
export function parseAction(data: Record<string, unknown>): Action {
  if (
    typeof data.type !== "string" ||
    ![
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
  view.canUndo = !!undo;
  view.laws = view.laws?.filter((l) => l.s === side);
  for (const [i, p] of view.players.entries())
    if (i !== side) {
      if (p.used.length) p.plays = p.used.length;
      p.hand.fill(-1);
      p.used = [];
    }
  for (const f of [
    ...view.dead,
    ...view.pos.pieces,
    ...view.start.pieces,
    ...(view.other?.pieces ?? []),
  ])
    if (f.s !== side) f.mods = [];
  return view;
}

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
      "request",
      "accept",
      "decline",
    ].includes(data.type)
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
        !["type", "index", "copy", "x", "y", "id", "id2", "promotion"].includes(
          k,
        ),
    )
  )
    throw Error();
  return data as Action;
}

// An undo snapshot includes both hands and never leaves the server.
export function publicState(state: Match, side: number): Match {
  const { undo, ...view } = state;
  return {
    ...view,
    canUndo: !!undo,
    players: view.players.map((p, i) =>
      i === side ? p : { ...p, hand: p.hand.map(() => -1) },
    ),
  };
}

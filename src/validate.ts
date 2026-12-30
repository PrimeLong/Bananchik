import type { Action } from "./types.ts";
export function parseAction(data: Record<string, unknown>): Action {
  if (
    typeof data.type !== "string" ||
    !["buy", "ready", "next", "resign", "move", "card", "revive"].includes(
      data.type,
    )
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

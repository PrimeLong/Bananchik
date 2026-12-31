export function rank(xp = Number(globalThis.localStorage?.chessXP || 0)) {
  let level = 1,
    need = 100;
  while (xp >= need && level < 10000) {
    xp -= need;
    level++;
    need += 20;
  }
  return { level, xp, need, percent: (xp * 100) / need };
}
export function metal(n: number) {
  return n >= 20
    ? "Аметист"
    : n >= 12
      ? "Платина"
      : n >= 6
        ? "Золото"
        : n >= 3
          ? "Серебро"
          : "Бронза";
}

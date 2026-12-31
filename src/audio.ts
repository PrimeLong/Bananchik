let ctx: AudioContext;
export function unlock() {
  ctx ??= new AudioContext();
  void ctx.resume();
  soundtrack();
}
export function fx(type: string) {
  if (!ctx) return;
  const tones: Record<string, number[]> = {
    move: [230, 125],
    capture: [185, 98, 60],
    buy: [440, 659],
    rare: [523, 784, 1046, 1318, 1568],
    card: [330, 494, 660],
    play: [262, 392, 523],
    end: [392, 330, 262],
    over: [330, 494, 660, 784, 988],
    shop: [523, 392],
  };
  (tones[type] || []).forEach((f, i) => {
    let o = ctx.createOscillator(),
      g = ctx.createGain(),
      t = ctx.currentTime + i * (f < 250 ? 0.035 : 0.095);
    o.type = f < 250 ? "triangle" : "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.00001, t);
    g.gain.exponentialRampToValueAtTime(
      0.00001 + Number(localStorage.volume ?? 0.45) * 0.18,
      t + 0.008,
    );
    g.gain.exponentialRampToValueAtTime(0.00001, t + (f < 250 ? 0.12 : 0.65));
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.7);
  });
}
export const tracks = [
  ["Неоновый гамбит", "Синтвейв"],
  ["Кофе на двоих", "Джаз-хоп"],
  ["Скоростная партия", "Ликвид-драм-н-бейс"],
  ["Венский вариант", "Камерный вальс"],
  ["Золотой час", "Диско-фанк"],
  ["Вне времени", "Дип-хаус"],
  ["Дуэль в пустыне", "Вестерн-блюз"],
  ["Рио, полдень", "Босанова"],
  ["Чёрный конверт", "Трип-хоп"],
  ["Пиксельный король", "Чиптюн"],
  ["За горизонтом", "Инди-рок"],
  ["Сад камней", "Эмбиент"],
  ["Зимняя партия", "Зимняя тема"],
  ["Ночной экспресс", "Акустический свинг"],
  ["Последний поезд", "Танго"],
  ["Бах · Прелюдия до мажор", "BWV 846"],
  ["Пахельбель · Канон ре мажор", "Вариации"],
  ["Петцольд · Менуэт соль мажор", "Вариации"],
  ["Бетховен · Ода к радости", "Вариации"],
  ["Моцарт · Анданте грациозо", "Вариации · K.331"],
  ["Дуэль смычков", "Оркестровая погоня"],
  ["Токийская развязка", "Джаз-рок"],
  ["Сломанный ритм", "Брейкбит"],
  ["После полуночи", "Тёмный синтвейв"],
  ["На пределе", "Драм-н-бейс"],
  ["Стальной дебют", "Симфонический метал"],
];
const ids = tracks.map((_, i) => i);
function shuffle(values: number[]) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}
const key = "chessMusicQueue";
export const blocked = new Set(
  (localStorage.getItem("chessHidden") || "")
    .split(",")
    .filter(Boolean)
    .map(Number)
    .filter((i) => ids.includes(i)),
);
if (blocked.size >= ids.length) blocked.clear();
let revision = 0;
function restore() {
  const q = (localStorage.getItem(key) || "").split(",").map(Number);
  if (
    q.length === ids.length - blocked.size &&
    ids.every((i) => blocked.has(i) || q.includes(i))
  )
    return q;
  const list = shuffle([...ids]);
  if (list[0] === 12) list.reverse();
  return list;
}
let order = restore().filter((i) => !blocked.has(i)),
  paused = localStorage.chessPaused === "1";
let current: HTMLAudioElement | undefined;
const bad = new Set<number>();
const listeners = new Set<() => void>();
export function subscribeMusic(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function musicState() {
  return order[0] * 2 + Number(paused) + revision * 100;
}
function announce() {
  listeners.forEach((fn) => fn());
}
function persist() {
  localStorage.setItem(key, [...order.slice(1), order[0]].join(","));
}
let special: HTMLAudioElement | undefined;
export function redMusic(active: boolean) {
  if (active) {
    current?.pause();
    special = new Audio("/shadow.mp3");
    special.loop = true;
    special.onerror = () => redMusic(false);
  } else {
    special?.pause();
    special = undefined;
  }
  soundtrack();
}
function soundtrack() {
  const volume = Math.max(
    0,
    Math.min(
      1,
      Number(localStorage.volume ?? 0.45) * Number(localStorage.music ?? 0.72),
    ),
  );
  if (special) {
    special.volume = volume;
    if (!volume || paused) special.pause();
    else if (special.paused) void special.play().catch(() => {});
    return;
  }
  if (!volume || paused) {
    current?.pause();
    return;
  }
  if (!current) {
    const id = order[0];
    const player = new Audio(
      id === 12 ? "/winter.mp3" : "/music/" + id + ".mp3",
    );
    current = player;
    player.onplaying = () => {
      if (current === player) {
        persist();
        bad.clear();
      }
    };
    player.onended = () => {
      if (current === player) skipMusic();
    };
    player.onerror = () => {
      if (current !== player) return;
      bad.add(id);
      if (order.every((i) => bad.has(i))) {
        paused = true;
        current = undefined;
        announce();
        return;
      }
      playMusic(order.find((n) => !bad.has(n))!);
    };
  }
  current.volume = volume;
  if (current.paused) void current.play().catch(() => {});
}
export function adjustMusic() {
  if (ctx) soundtrack();
}
export function dislike() {
  if (order.length <= 1) return;
  const wasPaused = paused;
  blocked.add(order.shift()!);
  localStorage.chessHidden = [...blocked].join(",");
  revision++;
  playMusic(order[0], wasPaused);
}
export function restoreTracks() {
  order.push(...blocked);
  blocked.clear();
  localStorage.removeItem("chessHidden");
  revision++;
  persist();
  announce();
}
export function playMusic(id: number, stayPaused = false) {
  if (!order.includes(id)) return;
  if (special) redMusic(false);
  if (current) {
    current.pause();
    current.onended = null;
    current.onerror = null;
    current = undefined;
  }
  const i = order.indexOf(id);
  order = [...order.slice(i), ...order.slice(0, i)];
  paused = stayPaused;
  localStorage.chessPaused = paused ? "1" : "0";
  announce();
  soundtrack();
}
export function skipMusic(direction = 1) {
  playMusic(order[direction < 0 ? order.length - 1 : 1 % order.length]);
}
export function pauseMusic() {
  paused = !paused;
  localStorage.chessPaused = paused ? "1" : "0";
  announce();
  soundtrack();
}

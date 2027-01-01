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
  ["Последнее тепло", "Оркестровая сюита"],
  ["Подними глаза", "Д. Нагиев и В. Сычев feat. SMART"],
  ...Array.from({ length: 18 }, (_, i) => [
    "Frostpunk · " + String(i + 1).padStart(2, "0"),
    "Music & Ambience",
  ]),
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
let waitingCity: HTMLAudioElement | undefined;
export function prepareCity() {
  if (waitingCity || special?.src.endsWith("/city.mp3")) return;
  waitingCity = new Audio("/city.mp3");
  waitingCity.preload = "auto";
}

export function themeName() {
  return special?.src.endsWith("/city.mp3")
    ? "The City Must Survive"
    : special
      ? "SHADOW"
      : "";
}
// Schedule on the audio clock so animation load and background tabs
// cannot turn the fade into a sequence of audible volume steps.
let transition: { enter: number; end: number; overlap: boolean } | undefined;
function resetGain(el?: HTMLAudioElement) {
  const gain = el && wired.get(el)?.gain;
  if (!gain) return;
  gain.cancelScheduledValues(ctx.currentTime);
  gain.setValueAtTime(1, ctx.currentTime);
}
export function eventMusic(active: false | "city" | "shadow", tail = false) {
  if (
    !active &&
    tail &&
    special &&
    !special.paused &&
    ctx &&
    wired.has(special)
  ) {
    if (transition) return;
    const gain = wired.get(special)!.gain,
      now = ctx.currentTime;
    gain.setValueAtTime(1, now + 4);
    gain.linearRampToValueAtTime(0, now + 10);
    const fade = { enter: 0, end: 0, overlap: false };
    transition = fade;
    fade.enter = window.setTimeout(() => {
      if (transition !== fade) return;
      fade.overlap = true;
      soundtrack();
      const next = current && wired.get(current)?.gain;
      if (next) {
        next.setValueAtTime(0, ctx.currentTime);
        next.linearRampToValueAtTime(1, ctx.currentTime + 3);
      }
    }, 7000);
    fade.end = window.setTimeout(() => {
      if (transition === fade) eventMusic(false);
    }, 10000);
    return;
  }
  if (transition) {
    clearTimeout(transition.enter);
    clearTimeout(transition.end);
    transition = undefined;
    resetGain(current);
  }
  if (special) {
    special.onerror = null;
    special.pause();
  }

  if (active) {
    current?.pause();
    special =
      active === "city" && waitingCity && !waitingCity.error
        ? waitingCity
        : new Audio("/" + active + ".mp3");
    if (active === "city") waitingCity = undefined;
    special.loop = true;
    special.onerror = () => eventMusic(false);
  } else {
    special?.pause();
    special = undefined;
  }
  revision++;
  announce();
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
    attach(special);
    special.volume = volume;
    if (!volume || paused) special.pause();
    else if (special.paused) void special.play().catch(() => {});
    if (!transition?.overlap) return;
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
  attach(current);
  current.volume = volume;
  if (current.paused) void current.play().catch(() => {});
}
export function adjustMusic() {
  if (ctx) soundtrack();
}
export function dislike() {
  if (special) {
    eventMusic(false);
    return;
  }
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
  if (special) eventMusic(false);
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

// Short, local effects. The impact and the whistle share the board's flight time.
export function artillerySound(impact: boolean) {
  if (!ctx || ctx.state !== "running") return;
  const volume = Number(localStorage.volume ?? 0.45);
  if (!volume) return;
  const start = ctx.currentTime;
  function layer(
    noise: boolean,
    hz: number,
    end: number,
    seconds: number,
    gain: number,
    delay = 0,
  ) {
    const t = start + delay,
      amp = ctx.createGain();
    amp.connect(ctx.destination);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain * volume + 0.0001, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    if (noise) {
      const buf = ctx.createBuffer(
          1,
          Math.ceil(ctx.sampleRate * seconds),
          ctx.sampleRate,
        ),
        data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      source.buffer = buf;
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(hz, t);
      filter.frequency.exponentialRampToValueAtTime(end, t + seconds);
      source.connect(filter).connect(amp);
      source.start(t);
    } else {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(hz, t);
      o.frequency.exponentialRampToValueAtTime(end, t + seconds);
      o.connect(amp);
      o.start(t);
      o.stop(t + seconds);
    }
  }
  if (impact) {
    layer(true, 8900, 270, 0.48, 0.68);
    layer(false, 145, 34, 0.93, 0.43);
    layer(true, 1100, 80, 1.55, 1.25, 0.035);
    layer(true, 2300, 180, 0.82, 0.31, 0.18);
  } else {
    layer(false, 115, 48, 0.36, 0.24);
    layer(true, 2500, 250, 0.42, 0.31);
    layer(false, 1460, 380, 0.58, 0.066, 0.13);
    layer(true, 4900, 520, 0.45, 0.18, 0.31);
  }
}
let meter: AnalyserNode | undefined;
const wired = new WeakMap<HTMLAudioElement, GainNode>();
function attach(el: HTMLAudioElement) {
  if (!ctx || wired.has(el)) return;
  if (!meter) {
    meter = ctx.createAnalyser();
    meter.fftSize = 2048;
    meter.smoothingTimeConstant = 0.68;
    meter.minDecibels = -88;
    meter.maxDecibels = -22;
    meter.connect(ctx.destination);
  }
  const gain = ctx.createGain();
  ctx.createMediaElementSource(el).connect(gain).connect(meter);
  wired.set(el, gain);
}
export function spectrum(node: HTMLElement) {
  const bars = Array.from(node.children) as HTMLElement[],
    bins = new Uint8Array(1024);
  const timer = setInterval(() => {
    if (document.hidden) return;
    bins.fill(0);
    meter?.getByteFrequencyData(bins);
    let start = 1;
    bars.forEach((bar, i) => {
      const end = Math.max(start + 1, Math.floor(Math.pow(750, (i + 1) / 32)));
      let peak = 0;
      for (let j = start; j < end; j++) peak = Math.max(peak, bins[j]);
      bar.style.height = 7 + 93 * (peak / 255) ** 1.6 + "%";
      start = end;
    });
  }, 40);
  return () => clearInterval(timer);
}

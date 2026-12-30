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
let winter: HTMLAudioElement | undefined;
export function adjustMusic() {
  if (!winter) return;
  winter.volume = Math.min(
    1,
    Number(localStorage.volume ?? 0.45) * Number(localStorage.music ?? 0.72),
  );
  if (winter.volume === 0) winter.pause();
  else if (winter.paused) void winter.play().catch(() => {});
}
function soundtrack() {
  if (!winter) {
    winter = new Audio("/winter.mp3");
    winter.loop = true;
  }
  adjustMusic();
}

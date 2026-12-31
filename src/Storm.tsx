import { useRef, useEffect } from "react";
export function Storm({ age }: { age: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const intensity = useRef(0);
  intensity.current = Math.min(1, 0.08 + age / 12);
  useEffect(() => {
    const canvas = ref.current!,
      c = canvas.getContext("2d");
    if (!c) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const flakes = Array.from({ length: 1300 }, () => ({
      x: Math.random(),
      y: Math.random(),
      d: Math.random(),
      phase: Math.random() * 6.28,
    }));
    let frame = 0,
      last = 0,
      wind = 0,
      clock = 0;
    function paint(now: number) {
      frame = requestAnimationFrame(paint);
      if (document.hidden || now - last < (reduced ? 65 : 32)) return;
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      clock += dt;
      wind += (intensity.current - wind) * Math.min(1, dt * 2);
      const w = innerWidth,
        h = innerHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const g = c!;
      g.clearRect(0, 0, w, h);
      const gust =
        (60 + wind * 330) *
        (1 + 0.34 * Math.sin(clock * 1.8)) *
        (reduced ? 0.35 : 1);
      g.fillStyle = "#effaff";
      for (let i = 0; i < Math.min(flakes.length, (w * h) / 1100) * wind; i++) {
        const p = flakes[i],
          d = 0.3 + p.d,
          dx = gust * d,
          dy = (80 + wind * 95) * d + 25 * Math.sin(clock + p.phase);
        p.x = (p.x + (dx * dt) / w) % 1;
        p.y = (p.y + (dy * dt) / h) % 1;
        const x = p.x * w,
          y = p.y * h;
        g.globalAlpha =
          (0.15 + 0.55 * p.d) *
          (0.35 + Math.min(0.65, Math.abs(p.x - 0.5) * 1.8));
        g.beginPath();
        g.ellipse(
          x,
          y,
          0.7 + p.d + dx * 0.013,
          0.4 + p.d,
          Math.atan2(dy, dx),
          0,
          6.29,
        );
        g.fill();
      }
    }
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas className="snowfall" ref={ref} aria-hidden />;
}

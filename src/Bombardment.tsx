import { useLayoutEffect, useRef, useState } from "react";
import { artillerySound } from "./audio";
import type { Position, Side } from "./types";

export const flightMs = 760;
type Strike = NonNullable<Position["impact"]>;
// Keep the shot alive even if the next network position arrives mid-flight.
export function Bombardment({
  pos,
  side,
  replay,
}: {
  pos: Position;
  side: Side;
  replay: boolean;
}) {
  const [shot, set] = useState<Strike>();
  const prev = useRef(pos.impact?.ply);
  useLayoutEffect(() => {
    const id = pos.impact?.ply;
    if (!replay && id !== undefined && id !== prev.current) set(pos.impact);
    prev.current = id;
    if (replay) set(undefined);
  }, [pos.impact?.ply, replay]);
  useLayoutEffect(() => {
    if (!shot) return;
    const t = setTimeout(() => set(undefined), flightMs + 1600);
    return () => clearTimeout(t);
  }, [shot]);
  if (!shot) return null;
  const cell = pos.impact?.ply === shot.ply ? pos.impact.cell : shot.cell;
  const origin = pos.impact?.ply === shot.ply ? pos.impact.origin : shot.origin;
  const king = pos.pieces.find((f) => f.s === pos.red?.side && f.t === "k");
  const ox = origin === undefined ? (king?.x ?? pos.w / 2) : origin % pos.w,
    oy = origin === undefined ? (king?.y ?? 0) : Math.floor(origin / pos.w);
  const x = ((cell % pos.w) + 0.5) / pos.w,
    y = (Math.floor(cell / pos.w) + 0.5) / pos.h;
  return (
    <StrikeLayer
      key={shot.ply}
      dx={(ox - (cell % pos.w)) * (side ? -1 : 1)}
      dy={(oy - Math.floor(cell / pos.w)) * (side ? -1 : 1)}
      x={side ? 1 - x : x}
      y={side ? 1 - y : y}
      w={pos.w}
      h={pos.h}
    />
  );
}
function StrikeLayer({
  dx,
  dy,
  x,
  y,
  w,
  h,
}: {
  dx: number;
  dy: number;
  x: number;
  y: number;
  w: number;
  h: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const node = canvas.current!,
      c = node.getContext("2d");
    if (!c) return;
    // Motion preferences disable board shake while retaining the hit cue.
    const reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
    const scale = Math.min(2, devicePixelRatio, 1500 / node.clientWidth);
    node.width = Math.round(node.clientWidth * scale);
    node.height = Math.round(node.clientHeight * scale);
    const u = node.width / (w * 1.5);
    c.setTransform(u, 0, 0, u, (x + 0.25) * w * u, (y + 0.25) * h * u);
    const particles = Array.from({ length: 92 }, (_, i) => {
      const a = i * 2.39996,
        speed = 0.55 + Math.random() * 2.4;
      return {
        dx: Math.cos(a) * speed,
        dy: Math.sin(a) * speed,
        life: 0.35 + Math.random() * 0.93,
        size: 0.12 + 0.25 * Math.random(),
      };
    });
    const start = performance.now();
    let frame = 0,
      fired = false;
    function glow(
      g: CanvasRenderingContext2D,
      x: number,
      y: number,
      r: number,
      color: string,
      outer: string,
    ) {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, color);
      grad.addColorStop(0.5, outer);
      grad.addColorStop(1, "transparent");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    artillerySound(false);
    const draw = (now: number) => {
      const t = (now - start - flightMs) / 1000;
      c.clearRect(-w * 2, -h * 2, w * 4, h * 4);
      c.globalAlpha = 1;
      if (t < 0) {
        const f = Math.max(0, 1 + (t * 1000) / flightMs),
          bend = Math.min(0.88, Math.hypot(dx, dy) * 0.12) * (x > 0.5 ? -1 : 1);
        const point = (k: number) => [
          dx * (1 - k) + bend * Math.sin(k * Math.PI),
          dy * (1 - k) - 0.28 * Math.sin(k * Math.PI),
        ];
        const [px, py] = point(f);
        c.save();
        c.translate(px, py);
        c.rotate(
          Math.atan2(
            -dy - 0.28 * Math.PI * Math.cos(f * Math.PI),
            -dx + bend * Math.PI * Math.cos(f * Math.PI),
          ),
        );
        const z = 0.68 + 0.57 * Math.sin(f * Math.PI);
        c.scale(z, z);
        const tail = c.createLinearGradient(-2.5, 0, 0, 0);
        tail.addColorStop(0, "transparent");
        tail.addColorStop(0.7, "#ff6418bd");
        tail.addColorStop(1, "#fffcd1");
        c.fillStyle = tail;
        c.beginPath();
        c.moveTo(-2.5, 0);
        c.lineTo(-0.32, -0.12);
        c.lineTo(-0.32, 0.12);
        c.fill();
        glow(c, -0.46, 0, 0.5, "#fffad0", "#ff6e19a6");
        c.fillStyle = "#231d1a";
        c.beginPath();
        c.moveTo(-0.26, 0);
        c.lineTo(-0.55, -0.23);
        c.lineTo(-0.49, 0);
        c.lineTo(-0.55, 0.23);
        c.fill();
        const body = c.createLinearGradient(0, -0.18, 0, 0.18);
        ["#171319", "#e5d1ad", "#5e5650", "#17151b", "#c48143"].forEach(
          (s, i) => body.addColorStop(i / 4, s),
        );
        c.fillStyle = body;
        c.beginPath();
        c.moveTo(-0.38, -0.17);
        c.lineTo(0.09, -0.17);
        c.quadraticCurveTo(0.35, -0.16, 0.52, 0);
        c.quadraticCurveTo(0.35, 0.16, 0.09, 0.17);
        c.lineTo(-0.38, 0.17);
        c.closePath();
        c.fill();
        c.strokeStyle = "#120d0b";
        c.lineWidth = 0.024;
        c.stroke();
        c.fillStyle = "#e1391f";
        c.fillRect(0.08, -0.17, 0.095, 0.34);
        c.fillStyle = "#ffc15e";
        c.fillRect(-0.32, -0.17, 0.045, 0.34);
        c.restore();
      } else {
        if (!fired) {
          fired = true;
          artillerySound(true);
          if (!reduce)
            node.parentElement?.animate(
              [
                { translate: "0" },
                { translate: "3px -4px" },
                { translate: "-4px 2px" },
                { translate: "2px -1px" },
                { translate: "0" },
              ],
              { duration: 245 },
            );
        }
        const k = 1 - Math.exp(-t * 6);
        c.globalAlpha = Math.max(0, 1 - t / 1.5);
        glow(c, 0, 0, 0.8, "#160e0c", "#371b10b0");
        for (const p of particles.slice(0, 23)) {
          const r = p.size * (1 + 1.4 * k);
          glow(
            c,
            p.dx * 0.42 * k,
            p.dy * 0.34 * k - t * 0.6,
            r,
            "#251f20e6",
            "#564338a0",
          );
        }
        c.globalCompositeOperation = "lighter";
        c.globalAlpha = Math.max(0, 1 - t / 0.48);
        glow(c, 0, 0, 1.8, "#ffffec", "#ff7f16b0");
        c.beginPath();
        c.arc(0, 0, 0.17 + k * 1.85, 0, Math.PI * 2);
        c.lineWidth = 0.055;
        c.strokeStyle = "#ffe8b1";
        c.stroke();
        for (const [i, p] of particles.entries()) {
          const life = Math.max(0, 1 - t / p.life);
          if (!life) continue;
          c.globalAlpha = life;
          if (i < 27) {
            glow(
              c,
              p.dx * k * 0.38,
              p.dy * k * 0.38 - t * 0.6,
              p.size * (1 + k) * life,
              "#ffec73",
              "#fb4516ca",
            );
            continue;
          }
          const d = 1 - Math.exp(-t * 3),
            a = p.dx * d,
            b = p.dy * d + t * t * 1.55;
          c.strokeStyle = i % 3 ? "#ffa037" : "#fff4b5";
          c.lineWidth = 0.012 + p.size * 0.05;
          c.beginPath();
          c.moveTo(a, b);
          c.lineTo(a - p.dx * 0.1 * life, b - p.dy * 0.1 * life - 0.09 * t);
          c.stroke();
        }
        c.globalCompositeOperation = "source-over";
      }
      if (t < 1.5) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <canvas
      data-launch={dx + "," + dy}
      ref={canvas}
      className="detonation"
      aria-hidden="true"
    />
  );
}

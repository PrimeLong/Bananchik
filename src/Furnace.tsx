import { useEffect, useRef } from "react";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function Furnace() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const context = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    if (!context) return emergencyFurnace(canvas);
    const renderer = new T.WebGLRenderer({
      canvas,
      context,
      alpha: true,
      antialias: true,
    });
    renderer.setSize(280, 280, false);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-1.62, 1.62, 1.62, -1.62, 0.1, 30);
    camera.position.set(0, 4.9, 8);
    camera.lookAt(0, 1.05, 0);
    const root = new T.Group();
    scene.add(root);
    const alloy = (color: number, roughness = 0.37) =>
      new T.MeshStandardMaterial({ color, metalness: 0.48, roughness });
    const iron = alloy(0x3c4350),
      rim = alloy(0x9298a3),
      brass = alloy(0xc68a4d),
      copper = alloy(0xa04e24),
      coal = alloy(0x15151b);
    const fire = new T.MeshStandardMaterial({
      color: 0xff5c0b,
      emissive: 0xff4603,
      emissiveIntensity: 3,
    });
    const light = new T.MeshBasicMaterial({
      color: 0xffed99,
      toneMapped: false,
    });
    const groups = new Map<T.Material, T.BufferGeometry[]>();
    function part(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
      const b = g.index ? g.toNonIndexed() : g;
      if (b !== g) g.dispose();
      b.translate(x, y, z);
      if (!groups.has(m)) groups.set(m, []);
      groups.get(m)!.push(b);
    }
    function drum(
      r: number,
      y: number,
      h: number,
      m: T.Material,
      top = r,
      x = 0,
      z = 0,
    ) {
      part(new T.CylinderGeometry(top, r, h, 36), m, x, y, z);
    }
    function band(r: number, y: number, d: number, m: T.Material) {
      part(new T.TorusGeometry(r, d, 10, 72).rotateX(Math.PI / 2), m, 0, y);
    }
    function ring(n: number, fn: (a: number, x: number, z: number) => void) {
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * Math.PI) / n;
        fn(a, Math.sin(a), Math.cos(a));
      }
    }
    function ribs(
      n: number,
      r: number,
      y: number,
      h: number,
      w: number,
      m: T.Material,
    ) {
      ring(n, (a, x, z) =>
        part(new T.BoxGeometry(w, h, 0.075).rotateY(a), m, x * r, y, z * r),
      );
    }
    function pipe(path: number[][], d: number, m: T.Material) {
      part(
        new T.TubeGeometry(
          new T.CatmullRomCurve3(
            path.map(([x, y, z]) => new T.Vector3(x, y, z)),
          ),
          32,
          d,
          12,
          false,
        ),
        m,
      );
    }
    // Concentric stepped iron plinth, brass-edged service ring and firebox
    drum(1.38, 0.09, 0.18, coal, 1.33);
    band(1.32, 0.16, 0.04, rim);
    drum(1.26, 0.21, 0.11, iron, 1.21);
    band(1.17, 0.27, 0.025, brass);
    drum(1.1, 0.32, 0.11, coal);
    drum(0.99, 0.43, 0.22, iron, 0.92);
    ring(36, (a, x, z) =>
      part(new T.SphereGeometry(0.028, 6, 4), brass, x * 1.26, 0.26, z * 1.26),
    );
    ribs(28, 0.99, 0.41, 0.16, 0.09, rim);
    drum(0.77, 0.85, 0.95, coal, 0.71);
    drum(0.731, 0.86, 0.6, fire);
    ribs(24, 0.752, 0.86, 0.66, 0.137, iron);
    for (const y of [0.54, 1.16]) {
      band(0.755, y, 0.057, iron);
      band(0.787, y + 0.03, 0.017, brass);
    }
    // Manifold bends and external exhaust stacks
    ring(8, (a, x, z) => {
      const dx = Math.sin(a + 0.38),
        dz = Math.cos(a + 0.38);
      pipe(
        [
          [dx * 0.53, 1.48, dz * 0.53],
          [dx * 0.83, 1.43, dz * 0.83],
          [dx * 0.98, 1.23, dz * 0.98],
          [dx * 0.99, 0.65, dz * 0.99],
          [dx * 0.89, 0.45, dz * 0.89],
        ],
        0.086,
        copper,
      );
      for (const y of [0.69, 1.12])
        drum(0.105, y, 0.069, brass, 0.105, dx * 0.99, dz * 0.99);
      drum(0.137, 0.52, 0.18, iron, 0.125, dx * 0.98, dz * 0.98);
    });
    drum(0.85, 1.26, 0.12, iron);
    band(0.86, 1.32, 0.023, brass);
    drum(0.81, 1.4, 0.16, rim, 0.57);
    drum(0.55, 1.79, 0.68, fire);
    ribs(18, 0.568, 1.79, 0.64, 0.125, iron);
    band(0.57, 1.54, 0.044, coal);
    band(0.57, 2.07, 0.048, iron);
    for (const y of [1.59, 2.01]) band(0.61, y, 0.017, brass);
    drum(0.68, 2.14, 0.09, iron);
    band(0.68, 2.18, 0.028, brass);
    drum(0.62, 2.27, 0.17, copper, 0.36);
    drum(0.36, 2.49, 0.36, iron, 0.29);
    band(0.35, 2.37, 0.025, brass);
    drum(0.36, 2.68, 0.08, coal);
    band(0.35, 2.72, 0.024, rim);
    drum(0.27, 2.728, 0.012, coal);
    band(0.266, 2.742, 0.008, copper);
    for (const x of [-0.72, 0.72]) {
      drum(0.087, 1.82, 0.95, iron, 0.069, x, -0.18);
      for (const y of [1.55, 1.96, 2.27])
        drum(0.1, y, 0.046, brass, 0.098, x, -0.18);
      drum(0.075, 2.31, 0.04, coal, 0.075, x, -0.18);
    }

    ring(16, (a, x, z) =>
      drum(0.014, 1.395, 0.18, brass, 0.014, 0.851 * x, 0.851 * z),
    );
    band(0.85, 1.49, 0.014, brass);
    // Arched furnace door with grate and incandescent core
    for (const [r, z, m] of [
      [0.333, 0.74, coal],
      [0.295, 0.79, brass],
      [0.259, 0.82, iron],
      [0.212, 0.851, fire],
      [0.159, 0.86, light],
    ] as const)
      part(
        new T.CylinderGeometry(r, r, 0.08, 48).rotateX(Math.PI / 2),
        m,
        0,
        0.78,
        z,
      );
    for (let i = -2; i <= 2; i++)
      part(new T.BoxGeometry(0.021, 0.34, 0.026), coal, i * 0.066, 0.78, 0.91);
    for (const [m, list] of groups) {
      const mesh = new T.Mesh(mergeGeometries(list), m);
      root.add(mesh);
      for (const g of list) g.dispose();
      list.length = 0;
    }
    const sky = new T.HemisphereLight(0xd5eaff, 0x57301e, 1.45);
    const sun = new T.DirectionalLight(0xffdfb7, 3.6);
    sun.position.set(-4, 6, 4);
    const back = new T.DirectionalLight(0x8acfff, 5);
    back.position.set(3, 2, -3);
    const flame = new T.PointLight(0xff6316, 3, 3);
    flame.position.set(0, 1, 1.36);
    scene.add(sky, sun, back, flame);
    let angle = 0,
      last = 0,
      id = 0;
    const move = (e: PointerEvent) => {
      angle = (e.clientX / innerWidth - 0.5) * 0.65;
    };
    window.addEventListener("pointermove", move);
    function render(now: number) {
      id = requestAnimationFrame(render);
      if (document.hidden || now - last < 65) return;
      last = now;
      root.rotation.y += (angle - root.rotation.y) * 0.12;
      const flicker =
        0.3 * Math.sin(now * 0.007) + 0.23 * Math.cos(now * 0.021);
      flame.intensity = 2.5 + flicker;
      fire.emissiveIntensity = 3 + flicker * 2;
      renderer.render(scene, camera);
    }
    render(100);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("pointermove", move);
      root.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
      for (const m of groups.keys()) m.dispose();
      renderer.dispose();
    };
  }, []);
  return <canvas className="reactor" ref={ref} aria-label="Реактор" />;
}

// A vector instrument for browsers without WebGL2. No static texture.
function emergencyFurnace(canvas: HTMLCanvasElement) {
  canvas.width = canvas.height = 320;
  const g = canvas.getContext("2d");
  if (!g) return;
  function draw() {
    if (!g || document.hidden) return;
    g.clearRect(0, 0, 320, 320);
    for (const [y, r, h] of [
      [255, 145, 21],
      [216, 117, 40],
      [135, 80, 84],
      [75, 61, 61],
      [20, 35, 53],
    ]) {
      const metal = g.createLinearGradient(160 - r, 0, 160 + r, 0);
      ["#12141a", "#9ca0a6", "#383946", "#101318", "#835239"].forEach((v, i) =>
        metal.addColorStop(i / 4, v),
      );
      g.fillStyle = metal;
      g.fillRect(160 - r, y, r * 2, h);
      for (const b of [y + h, y]) {
        g.beginPath();
        g.ellipse(160, b, r, r * 0.19, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "#bb905b";
        g.lineWidth = 4;
        g.stroke();
      }
      if (h > 55)
        for (let i = -3; i <= 3; i++) {
          g.fillStyle = "hsl(" + (22 + Math.random() * 14) + " 100% 58%)";
          g.fillRect(155 + i * 16, y + 15, 10, h - 21);
        }
    }
  }
  draw();
  const timer = setInterval(draw, 140);
  return () => clearInterval(timer);
}

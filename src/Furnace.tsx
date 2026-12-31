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
    renderer.setSize(332, 332, false);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-1.62, 1.62, 1.62, -1.62, 0.1, 30);
    camera.position.set(0, 4.18, 8);
    camera.lookAt(0, 1.13, 0);
    const root = new T.Group();
    scene.add(root);
    // Oxide, soot and snow follow surface slope and world position across seams.
    function alloy(color: number, roughness = 0.64) {
      const m = new T.MeshStandardMaterial({
        color,
        metalness: 0.28,
        roughness,
      });
      m.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "varying vec3 steelP; varying vec3 steelN;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n steelP=position;steelN=normal;",
          );
        shader.fragmentShader =
          `varying vec3 steelP; varying vec3 steelN;
       float grit(vec3 v){v=fract(v*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
       ` +
          shader.fragmentShader.replace(
            "#include <color_fragment>",
            `#include <color_fragment>
       float rust=grit(floor(steelP*27.));
       float scaleNoise=grit(floor(steelP*150.));
       diffuseColor.rgb*=.48+.54*rust+.53*scaleNoise;
       float frost=smoothstep(.57,.99,steelN.y)*smoothstep(.24,.81,rust*.6+scaleNoise*.4);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.63,.72),frost*.72);
       diffuseColor.rgb*=.54+.46*smoothstep(.0,.35,steelP.y);
       `,
          );
      };
      return m;
    }
    const iron = alloy(0x41464b),
      rim = alloy(0x838384),
      brass = alloy(0x957052),
      copper = alloy(0x664636),
      coal = alloy(0x191b20);
    const fire = new T.MeshStandardMaterial({
      color: 0xff4500,
      emissive: 0xff3902,
      emissiveIntensity: 4,
    });
    const light = new T.MeshBasicMaterial({
      color: 0xffd07a,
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
    // A terraced heat exchange sunk into the board. Twelve radial
    // buttresses carry a tapered combustion stack on two service galleries.
    function block(
      a: number,
      r: number,
      y: number,
      w: number,
      h: number,
      d: number,
      m: T.Material,
      lean = 0,
    ) {
      part(
        new T.BoxGeometry(w, h, d).rotateX(lean).rotateY(a),
        m,
        r * Math.sin(a),
        y,
        r * Math.cos(a),
      );
    }
    function gallery(r: number, y: number) {
      drum(r, y, 0.065, coal);
      band(r, y + 0.03, 0.016, rim);
      band(r - 0.01, y + 0.158, 0.009, rim);
      ring(24, (a) => block(a, r - 0.01, y + 0.087, 0.015, 0.14, 0.015, iron));
    }
    drum(1.42, 0.065, 0.13, coal, 1.34);
    drum(1.33, 0.145, 0.07, rim, 1.26);
    drum(1.23, 0.24, 0.19, iron, 1.01);
    ring(24, (a) => {
      block(a, 1.18, 0.204, 0.17, 0.12, 0.38, iron, 0.28);
      block(a, 1.196, 0.245, 0.034, 0.026, 0.3, rim, 0.28);
    });
    drum(0.91, 0.43, 0.33, coal, 0.78);
    drum(0.79, 0.63, 0.54, fire, 0.66);
    drum(0.679, 1.06, 0.44, fire, 0.53);
    ring(18, (a) => {
      block(a, 0.757, 0.66, 0.17, 0.61, 0.105, iron, -0.23);
      block(a, 0.641, 1.087, 0.123, 0.46, 0.115, iron, -0.3);
      block(a + 0.14, 0.771, 0.62, 0.018, 0.42, 0.027, light, -0.23);
    });
    band(0.717, 0.88, 0.038, coal);
    gallery(0.826, 0.925);
    ring(12, (a, x, z) => {
      block(a, 1, 0.52, 0.128, 0.73, 0.152, coal, -0.54);
      block(a, 0.995, 0.57, 0.082, 0.67, 0.18, rim, -0.54);
      block(a, 1.14, 0.31, 0.205, 0.21, 0.26, iron);
      block(a, 1.15, 0.33, 0.09, 0.115, 0.27, fire);
      const b = a + 0.185,
        dx = Math.sin(b),
        dz = Math.cos(b);
      pipe(
        [
          [dx * 0.49, 1.36, dz * 0.49],
          [dx * 0.69, 1.27, dz * 0.69],
          [dx * 0.78, 0.98, dz * 0.78],
          [dx * 0.89, 0.7, dz * 0.89],
          [dx * 1.08, 0.47, dz * 1.08],
          [dx * 1.14, 0.22, dz * 1.14],
        ],
        0.041,
        copper,
      );
    });
    drum(0.605, 1.285, 0.12, iron, 0.52);
    gallery(0.666, 1.345);
    drum(0.47, 1.702, 0.64, fire, 0.39);
    ring(14, (a) => {
      block(a, 0.447, 1.713, 0.126, 0.655, 0.086, iron, -0.126);
      block(a, 0.498, 1.528, 0.056, 0.3, 0.081, coal, -0.15);
      block(a + 0.225, 0.443, 1.715, 0.02, 0.492, 0.022, light, -0.123);
    });
    for (const [r, y] of [
      [0.495, 1.45],
      [0.467, 1.662],
      [0.428, 1.964],
    ])
      band(r, y, 0.022, iron);
    gallery(0.533, 2.041);
    drum(0.485, 2.14, 0.155, iron, 0.318);
    drum(0.324, 2.43, 0.5, coal, 0.272);
    ribs(18, 0.266, 2.423, 0.405, 0.051, iron);
    band(0.319, 2.27, 0.018, brass);
    band(0.302, 2.57, 0.022, iron);
    drum(0.325, 2.696, 0.093, iron, 0.356);
    drum(0.289, 2.745, 0.012, coal);
    band(0.32, 2.756, 0.023, rim);
    for (const side of [-1, 1]) {
      for (const [off, h, r] of [
        [0.74, 1.82, 0.055],
        [0.9, 1.28, 0.076],
        [0.635, 2.18, 0.039],
      ]) {
        const x = off * side;
        drum(r, h / 2 + 0.12, h, iron, r * 0.77, x, -0.32);
        for (const y of [h + 0.08, h - 0.24])
          drum(r * 1.16, y, 0.046, rim, r * 1.16, x, -0.32);
        drum(r * 0.65, h + 0.12, 0.018, coal, r * 0.65, x, -0.32);
        pipe(
          [
            [x, h, -0.32],
            [x * 0.96, h - 0.08, -0.25],
            [x * 0.72, h - 0.23, -0.04],
          ],
          0.027,
          iron,
        );
      }
    }
    // Fine steel stays between the upper deck and the outer anchors.
    ring(8, (a, x, z) =>
      pipe(
        [
          [x * 0.426, 2.05, z * 0.426],
          [x * 0.75, 1.01, z * 0.75],
          [x * 1.32, 0.2, z * 1.32],
        ],
        0.009,
        coal,
      ),
    );
    for (let k = 0; k < 7; k++)
      block(0, 1.426 - k * 0.07, 0.122 + k * 0.055, 0.28, 0.068, 0.088, iron);
    for (const [m, list] of groups) {
      const mesh = new T.Mesh(mergeGeometries(list), m);
      root.add(mesh);
      for (const g of list) g.dispose();
      list.length = 0;
    }
    const sky = new T.HemisphereLight(0xc9dfff, 0x57301e, 1.07);
    const sun = new T.DirectionalLight(0xffebce, 2.15);
    sun.position.set(-4, 6, 4);
    const back = new T.DirectionalLight(0xa8d4ff, 3.3);
    back.position.set(3, 2, -3);
    const flame = new T.PointLight(0xff720e, 2, 2);
    flame.position.set(0, 0.55, 1.63);
    scene.add(sky, sun, back, flame);
    let angle = 0,
      last = 0,
      id = 0;
    const move = (e: PointerEvent) => {
      angle = (e.clientX / innerWidth - 0.5) * 0.3;
    };
    window.addEventListener("pointermove", move);
    function render(now: number) {
      id = requestAnimationFrame(render);
      if (document.hidden || now - last < 65) return;
      last = now;
      root.rotation.y += (angle - root.rotation.y) * 0.12;
      const flicker =
        0.3 * Math.sin(now * 0.007) + 0.23 * Math.cos(now * 0.021);
      flame.intensity = 1.1 + flicker * 0.6;
      fire.emissiveIntensity = 4.2 + flicker * 2.9;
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

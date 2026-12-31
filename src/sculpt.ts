import { MarchingCubes } from "three/examples/jsm/objects/MarchingCubes.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import * as T from "three";
import type { Piece } from "./types";
export function sculpture(p: Pick<Piece, "t" | "s">, matcap?: T.Texture) {
  const group = new T.Group();
  const mat = matcap
    ? new T.MeshMatcapMaterial({ matcap })
    : new T.MeshStandardMaterial({
        color: p.s ? 0x343337 : 0xffedd1,
        metalness: p.s ? 0.46 : 0.12,
        roughness: p.s ? 0.32 : 0.29,
      });
  function add(g: T.BufferGeometry, y = 0, x = 0, z = 0, m = mat) {
    const mesh = new T.Mesh(g, m);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  // Sweep a continuous turned profile around the crenellated rim.
  function turned(profile: number[][], tower = false) {
    const curve = (points: number[][]) =>
      new T.CatmullRomCurve3(points.map(([r, h]) => new T.Vector3(r, h, 0)));
    const body = curve(profile).getPoints((profile.length - 1) * 3);
    const rim = curve([
      [0, 0.97],
      [0.22, 0.97],
      [0.288, 0.97],
      [0.308, 0.965],
      [0.317, 0.95],
      [0.32, 0.756],
      [0.33, 0.742],
      [0.35, 0.74],
      [Math.PI / 6, 0.74],
    ]);
    const count = tower ? 192 : 76,
      pos: number[] = [],
      indices: number[] = [];
    for (let i = 0; i < count; i++) {
      const sector = Math.floor(i / 32),
        k = i % 32;
      const t = Math.min(k, 32 - k) / 16;
      const pt = rim.getPoint(t),
        tangent = rim.getTangent(t);
      const sign = k <= 16 ? 1 : -1;
      const angle = tower
        ? ((sector + (k > 16 ? 1 : 0)) * Math.PI) / 3 + sign * pt.x
        : (i * 2 * Math.PI) / count;
      const start = pos.length / 3;
      function vertex(r: number, y: number, a = angle) {
        pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
      }
      for (const v of body) vertex(v.x, v.y);
      if (tower) {
        const length = Math.hypot(0.41 * tangent.x, tangent.y);
        function edge(r: number, d: number) {
          vertex(
            r,
            pt.y - (d * 0.41 * tangent.x) / length,
            angle + (sign * d * tangent.y) / (0.41 * length),
          );
        }
        for (let j = 0; j <= 6; j++) {
          const a = (j * Math.PI) / 12;
          edge(0.459 + 0.012 * Math.cos(a), 0.012 * (1 - Math.sin(a)));
        }
        for (let j = 0; j <= 6; j++) {
          const a = (j * Math.PI) / 12;
          edge(0.319 - 0.012 * Math.sin(a), 0.012 * (1 - Math.cos(a)));
        }
        vertex(0.307, 0.657);
        vertex(0.303, 0.642);
        vertex(0.29, 0.636);
        vertex(0, 0.636);
      }
      const stride = pos.length / 3 - start;
      for (let j = 0; j < stride - 1; j++) {
        const a = start + j,
          b = ((i + 1) % count) * stride + j;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    add(g);
  }
  const base = [
    [0, -1],
    [0.59, -1],
    [0.635, -0.998],
    [0.648, -0.989],
    [0.65, -0.966],
    [0.65, -0.823],
    [0.646, -0.808],
    [0.631, -0.8],
    [0.619, -0.795],
    [0.608, -0.783],
    [0.54, -0.678],
    [0.512, -0.64],
    [0.509, -0.616],
    [0.523, -0.603],
    [0.527, -0.586],
    [0.52, -0.565],
    [0.497, -0.55],
    [0.462, -0.546],
  ];
  const stem = [
    [0.39, -0.527],
    [0.322, -0.43],
    [0.252, -0.26],
    [0.206, -0.045],
    [0.195, 0.124],
    [0.217, 0.225],
    [0.26, 0.266],
    [0.347, 0.282],
    [0.373, 0.304],
    [0.374, 0.337],
    [0.35, 0.359],
    [0.271, 0.375],
    [0.25, 0.397],
  ];
  if (p.t === "r") {
    turned(
      [
        ...base,
        [0.436, -0.525],
        [0.397, -0.431],
        [0.351, -0.237],
        [0.331, -0.026],
        [0.33, 0.176],
        [0.347, 0.31],
        [0.369, 0.378],
        [0.39, 0.396],
        [0.401, 0.406],
        [0.403, 0.425],
        [0.413, 0.445],
        [0.455, 0.487],
        [0.47, 0.5],
        [0.471, 0.514],
        [0.471, 0.561],
      ],
      true,
    );
    return group;
  }
  if (p.t === "b" || p.t === "p" || p.t === "z") {
    turned([
      ...base,
      ...stem,
      ...(p.t === "b"
        ? [
            [0.298, 0.46],
            [0.36, 0.592],
            [0.345, 0.749],
            [0.281, 0.882],
            [0.152, 1.007],
            [0.06, 1.064],
            [0.075, 1.11],
            [0.055, 1.167],
            [0, 1.185],
          ]
        : [
            [0.335, 0.485],
            [0.399, 0.65],
            [0.378, 0.826],
            [0.29, 0.953],
            [0.163, 1.035],
            [0, 1.07],
          ]),
    ]);
    return group;
  }
  turned([
    ...base,
    ...(p.t === "n" ? [] : stem),
    [0, p.t === "n" ? -0.546 : 0.4],
  ]);
  function ball(r: number, y: number, x = 0, z = 0) {
    return add(new T.SphereGeometry(r, 64, 40), y, x, z);
  }
  if (p.t === "n") {
    // Blend the neck, brow, muzzle and ears in one signed distance field.
    const size = 84,
      field = new MarchingCubes(size, mat, false, false, 50000);
    field.isolation = 0;
    field.field.fill(-1);
    const blend = (a: number, b: number, w: number) =>
      Math.min(a, b) - Math.max(w - Math.abs(a - b), 0) ** 2 / (4 * w);
    for (let j = 2; j < size - 2; j++) {
      const y = (2 * j) / size - 0.72;
      const center = -0.19 + 0.52 * (y - 0.12) ** 2;
      const width = 0.294 + 0.27 * (y - 0.19) ** 2;
      for (let i = 2; i < size - 2; i++) {
        const x = (2 * i) / size - 1;
        const u = (x - 0.359) * 0.745 - (y - 0.515) * 0.667;
        const v = (x - 0.359) * 0.667 + (y - 0.515) * 0.745;
        for (let k = size / 2; k < size - 1; k++) {
          const z = (2 * k) / size - 1;
          function oval(
            dx: number,
            dy: number,
            dz: number,
            a: number,
            b: number,
            c: number,
          ) {
            return (
              (Math.sqrt((dx / a) ** 2 + (dy / b) ** 2 + (dz / c) ** 2) - 1) *
              Math.min(a, b, c)
            );
          }
          let d = Math.max(
            -0.56 - y,
            y - 0.58,
            oval(x - center, 0, z, width, 1, 0.178 + 0.33 * (y - 0.16) ** 2),
          );
          d = blend(
            d,
            oval(x - center + width, y - 0.122, z, 0.084, 0.68, 0.09),
            0.06,
          );
          d = blend(d, oval(x - 0.047, y - 0.617, z, 0.344, 0.28, 0.245), 0.14);
          d = blend(d, oval(u, v, z, 0.49, 0.194, 0.167), 0.105);
          d = blend(
            d,
            oval(x - 0.616, y - 0.254, z, 0.152, 0.139, 0.163),
            0.054,
          );
          d = blend(
            d,
            oval(
              x - 0.056 + 0.28 * (y - 0.88),
              y - 0.91,
              z - 0.124,
              0.084,
              0.214,
              0.055,
            ),
            0.043,
          );
          d = -blend(
            -d,
            oval(x - 0.291, y - 0.682, z - 0.203, 0.084, 0.051, 0.049),
            0.017,
          );
          d = -blend(
            -d,
            oval(x - 0.672, y - 0.292, z - 0.145, 0.044, 0.032, 0.042),
            0.01,
          );
          const index = i + size * j + (size * size * size) / 2,
            offset = (k - size / 2) * size * size;
          field.field[index + offset] = field.field[index - offset] = -d;
        }
      }
    }
    field.update();
    add(field.geometry, 0.28);
  } else if (p.t === "k") {
    ball(0.385, 0.61).scale.y = 0.74;
    add(new RoundedBoxGeometry(0.13, 0.5, 0.12, 4, 0.019), 1);
    add(new RoundedBoxGeometry(0.4, 0.13, 0.12, 4, 0.019), 1.06);
  } else if (p.t === "q") {
    turned([
      [0, 0.37],
      [0.28, 0.37],
      [0.41, 0.72],
      [0.45, 0.83],
      [0.32, 0.83],
      [0, 0.64],
    ]);
    for (let j = 0; j < 9; j++) {
      let a = (j * 6.283) / 9;
      ball(0.072, 0.86, 0.385 * Math.sin(a), 0.385 * Math.cos(a));
    }
    ball(0.18, 0.86);
  } else if (p.t === "a") {
    add(new T.OctahedronGeometry(0.44), 0.78).scale.y = 1.35;
  }
  return group;
}
// Rectangular studio lights reflected by both the board set and the backdrop.
export function studio(renderer: T.WebGLRenderer) {
  const room = new T.Scene();
  room.background = new T.Color(0.078, 0.082, 0.095);
  const plane = new T.PlaneGeometry();
  for (const [x, y, z, w, h, l] of [
    [-4, 2, 2, 2.5, 7, 9],
    [4, 1, -2, 1, 6, 12],
    [0, 5, -1, 6, 3, 4],
    [1, -4, 1, 5, 4, 0.45],
    [3, 0, 4, 2, 4, 0.7],
    [-4, 0, -3, 2, 5, 3],
  ]) {
    const lamp = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({ color: new T.Color(l, l * 0.98, l * 0.955) }),
    );
    lamp.position.set(x, y, z);
    lamp.scale.set(w, h, 1);
    lamp.lookAt(0, 0, 0);
    room.add(lamp);
  }
  const bake = new T.PMREMGenerator(renderer);
  const env = bake.fromScene(room, 0.035, 0.1, 20);
  bake.dispose();
  plane.dispose();
  room.children.forEach((o) =>
    ((o as T.Mesh).material as T.Material).dispose(),
  );
  return env;
}
export function mount(node: HTMLElement) {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  const scene = new T.Scene();
  const gl = renderer.getContext();
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const software =
    debug &&
    /swiftshader|llvmpipe|software/i.test(
      gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
    );
  const maps = [0, 1].map((i) => {
    const texture = new T.TextureLoader().load("/mat" + i + ".webp", () => {
      last = -100;
    });
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
  });
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
  camera.position.z = 9;
  const models = ["r", "p", "b"].map((t, i) => {
    const g = sculpture({ t, s: i === 2 ? 0 : 1 }, maps[i === 2 ? 0 : 1]);
    scene.add(g);
    return g;
  });
  node.append(renderer.domElement);
  let frame = 0,
    last = -100;
  let w = 1,
    h = 1,
    x = 0,
    y = 0,
    dx = 0,
    dy = 0;
  function size() {
    last = -100;
    w = node.clientWidth;
    h = node.clientHeight;
    if (!w || !h) return;
    renderer.setSize(
      w * Math.min(1.15, devicePixelRatio, (software ? 850 : 1600) / w),
      h * Math.min(1.15, devicePixelRatio, (software ? 850 : 1600) / w),
      false,
    );
    camera.left = -w / h;
    camera.right = w / h;
    camera.updateProjectionMatrix();
  }
  const resize = new ResizeObserver(size);
  resize.observe(node);
  size();
  function pointer(e: PointerEvent) {
    dx = e.clientX / innerWidth - 0.5;
    dy = e.clientY / innerHeight - 0.5;
  }
  window.addEventListener("pointermove", pointer, { passive: true });

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function render(now: number) {
    frame = requestAnimationFrame(render);
    if (document.hidden || now - last < (software ? 120 : 40) || !w || !h)
      return;
    if (reduced.matches && last > 0) return;
    last = now;
    const t = reduced.matches ? 0 : now * 0.001;
    x += (dx - x) * 0.11;
    y += (dy - y) * 0.11;
    const aspect = w / h;
    models.forEach((g, i) => {
      const scale = [0.38, 0.165, 0.29][i] * Math.min(1, aspect / 1.65);
      g.scale.setScalar(scale);
      g.position.set(
        [-0.756, 0.874, -0.96][i] * aspect + x * 0.07 * (i + 1),
        [0.09, 0.73, -0.69][i] + 0.037 * Math.sin(t * 0.65 + i) - y * 0.08,
        0,
      );
      g.rotation.set(
        -0.18 + 0.075 * Math.sin(t * 0.4 + i) + y * 0.26,
        t * (0.24 + i * 0.04) + x * 1.25 + i,
        [-0.29, 0.43, 0.57][i] + 0.08 * Math.sin(t * 0.55 + i),
        "ZXY",
      );
    });
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(render);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", pointer);
    resize.disconnect();
    scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    maps.forEach((m) => m.dispose());
    renderer.dispose();
    renderer.domElement.remove();
  };
}

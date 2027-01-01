import { MarchingCubes } from "three/examples/jsm/objects/MarchingCubes.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import * as T from "three";
import type { Piece } from "./types";
export function sculpture(p: Pick<Piece, "t" | "s">, matcap?: T.Texture) {
  const group = new T.Group();
  const mat = matcap
    ? new T.MeshMatcapMaterial({ matcap })
    : new T.MeshStandardMaterial({
        color: p.s ? 0x232938 : 0xf3e3c9,
        metalness: p.s ? 0.46 : 0.12,
        roughness: p.s ? 0.26 : 0.24,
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
    [0.265, -0.29],
    [0.223, -0.16],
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
  const trim = new T.MeshStandardMaterial({
    color: p.s ? 0xe4ab58 : 0xad6522,
    metalness: 0.72,
    roughness: 0.28,
  });
  function band(r: number, y: number, d = 0.026) {
    const ring = add(new T.TorusGeometry(r, d, 12, 72), y, 0, 0, trim);
    ring.rotation.x = Math.PI / 2;
  }
  if (p.t === "d") {
    add(new T.CylinderGeometry(0.69, 0.72, 0.38, 48));
    band(0.693, 0.15);
    band(0.715, -0.14);
    band(0.51, 0.194);
    return group;
  }
  band(0.638, -0.95, 0.013);
  band(0.51, -0.62, 0.011);
  if (p.t !== "n") band(0.363, 0.305, 0.009);
  band(0.633, -0.806, 0.027);
  band(0.506, -0.578, 0.024);
  if (p.t !== "n")
    band(p.t === "r" ? 0.392 : 0.356, p.t === "r" ? 0.407 : 0.326);
  if (p.t === "b") {
    turned([...base, ...stem, [0, 0.397]]);
    const mitre = new T.Shape();
    mitre.moveTo(-0.225, 0.38);
    mitre.bezierCurveTo(-0.58, 0.7, -0.2, 1.01, 0, 1.28);
    mitre.lineTo(0.18, 1.06);
    mitre.lineTo(-0.105, 0.64);
    mitre.lineTo(0.014, 0.64);
    mitre.lineTo(0.264, 0.947);
    mitre.bezierCurveTo(0.46, 0.71, 0.376, 0.55, 0.225, 0.38);
    mitre.closePath();
    const g = new T.ExtrudeGeometry(mitre, {
      depth: 0.23,
      bevelSegments: 6,
      bevelSize: 0.022,
      bevelThickness: 0.07,
      curveSegments: 32,
    });
    add(g, 0, 0, -0.115);
    band(0.28, 0.404, 0.032);
    return group;
  }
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
  if (p.t === "p" || p.t === "z") {
    turned([
      ...base,
      ...stem,
      [0.33, 0.47],
      [0.382, 0.65],
      [0.37, 0.83],
      [0.29, 0.96],
      [0.163, 1.035],
      [0, 1.07],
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
    ball(0.405, 0.61).scale.y = 0.72;
    band(0.39, 0.6, 0.021);
    add(new RoundedBoxGeometry(0.13, 0.5, 0.12, 4, 0.019), 1);
    add(new RoundedBoxGeometry(0.5, 0.13, 0.12, 4, 0.019), 1.06);
  } else if (p.t === "q") {
    // Continuous scalloped diadem with a rolled lip and a hollow interior.
    turned([
      [0, 0.37],
      [0.245, 0.37],
      [0.267, 0.424],
      [0.306, 0.467],
      [0.323, 0.5],
      [0.317, 0.54],
      [0.3, 0.55],
      [0, 0.55],
    ]);
    band(0.307, 0.483, 0.018);
    band(0.322, 0.542, 0.012);
    const segments = 192;
    const profile = [
      [0.305, 0.52, 0],
      [0.328, 0.56, 0],
      [0.345, 0.61, 0],
      [0.37, 0.69, 0.028],
      [0.39, 0.75, 0.11],
      [0.417, 0.79, 0.21],
      [0.425, 0.796, 0.22],
      [0.416, 0.806, 0.22],
      [0.39, 0.8, 0.21],
      [0.366, 0.77, 0.16],
      [0.335, 0.704, 0.038],
      [0.305, 0.595, 0],
      [0, 0.55, 0],
    ];
    const crown = new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      segments,
    );
    const v = crown.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const a = (Math.floor(i / profile.length) * Math.PI * 2) / segments;
      const rise =
        profile[i % profile.length][2] *
        Math.pow(0.5 + 0.5 * Math.cos(8 * a), 2);
      v.setXYZ(
        i,
        v.getX(i) * (1 + rise),
        v.getY(i) + rise,
        v.getZ(i) * (1 + rise),
      );
    }
    crown.computeVertexNormals();
    add(crown);
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4;
      add(
        new T.SphereGeometry(0.049, 20, 14),
        1.036,
        0.509 * Math.sin(a),
        0.509 * Math.cos(a),
        trim,
      );
    }
    ball(0.291, 0.756).scale.y = 1.04;
    band(0.125, 1.028, 0.016);
    add(new T.SphereGeometry(0.09, 32, 20), 1.113, 0, 0, trim);
  } else if (p.t === "a") {
    const crystal = new T.MeshMatcapMaterial({
      matcap: matcap ?? null,
      color: p.s ? 0x9453ed : 0xdab4ff,
      flatShading: true,
    });
    add(new T.OctahedronGeometry(0.345), 0.84, 0, 0, crystal).scale.y = 1.36;
    for (const sign of [-1, 1]) {
      const orbit = add(
        new T.TorusGeometry(0.42, 0.022, 8, 48),
        0.82,
        0,
        0,
        trim,
      );
      orbit.rotation.set(0.55, sign * 0.84, 0);
    }
    band(0.24, 0.42, 0.026);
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
export function mount(node: HTMLElement, pieces: { current: Piece[] }) {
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
  const models = new Map<string, T.Group>();
  const templates = new Map<string, T.Group>();
  const shade = document.createElement("canvas");
  shade.width = shade.height = 128;
  const ctx = shade.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "#12131c");
  grad.addColorStop(0.45, "#12131c80");
  grad.addColorStop(1, "#12131c00");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new T.CanvasTexture(shade);
  const shadows: T.Sprite[] = [];
  let signature = "";
  function sync() {
    const list = pieces.current;
    const next = list.map((f) => f.id + f.t + f.s).join("|");
    if (next === signature) return;
    signature = next;
    for (const g of models.values()) scene.remove(g);
    models.clear();
    for (const shadow of shadows) {
      scene.remove(shadow);
      shadow.material.dispose();
    }
    shadows.length = 0;
    list.forEach((f, i) => {
      const key = f.t + f.s;
      let template = templates.get(key);
      if (!template) {
        template = sculpture(f, maps[f.s]);
        templates.set(key, template);
        template.traverse((o) => {
          if (o instanceof T.Mesh && o.material.isMeshStandardMaterial)
            o.material = new T.MeshMatcapMaterial({
              matcap: maps[0],
              color: 0xe0ac68,
            });
        });
      }
      const g = template.clone();
      models.set(f.id, g);
      scene.add(g);
      const shadow = new T.Sprite(
        new T.SpriteMaterial({
          map: texture,
          transparent: true,
          depthWrite: false,
        }),
      );
      shadows.push(shadow);
      scene.add(shadow);
    });
  }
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

  function render(now: number) {
    frame = requestAnimationFrame(render);
    if (document.hidden || now - last < (software ? 105 : 42) || !w || !h)
      return;
    if (!pieces.current.length && !models.size && last > 0) return;
    const before = signature;
    sync();
    if (
      before === signature &&
      last > 0 &&
      (node.dataset.moving !== "true" || !models.size)
    )
      return;
    last = now;
    const t = now * 0.001;
    x += (dx - x) * 0.11;
    y += (dy - y) * 0.11;
    const aspect = w / h;
    // Keep each model in a stable orbit when another piece arrives.
    const anchors = [
      [-0.78, 0.36, 0.207],
      [0.81, -0.7, 0.192],
      [-0.61, 0.74, 0.112],
      [0.87, 0.76, 0.139],
      [-0.93, -0.19, 0.124],
      [0.57, -0.84, 0.107],
      [-0.58, -0.05, 0.092],
      [0.96, -0.32, 0.093],
    ];
    Array.from(models.values()).forEach((g, i) => {
      const [cx, cy, r] = anchors[i] ?? [
        (i % 2 ? 1 : -1) * (0.59 + 0.38 * ((i * 0.618) % 1)),
        0.88 - 1.7 * ((i * 0.382) % 1),
        0.072,
      ];
      const scale = r * Math.min(1, aspect * 0.43);

      const phase = t * 0.43 + i * 2.39;
      const lift = scale * (0.58 + 0.47 * Math.sin(phase));
      const px = cx * aspect + x * 0.09 + 0.069 * Math.cos(phase * 0.78);
      const py = cy - y * 0.06;
      g.scale.setScalar(scale);
      g.position.set(px, py + lift, scale * 3);
      g.rotation.set(
        0.13 + y * 0.19 + 0.25 * Math.cos(phase),
        (i % 2 ? -1 : 1) * t * 0.31 + i * 1.7 + x * 0.92,
        0.43 * Math.sin(phase * 0.72),
        "ZXY",
      );
      const shadow = shadows[i];
      shadow.position.set(px + 0.12 * scale, py - scale * 0.98, -1);
      shadow.scale.set(scale * 2.5 + lift, scale * 0.45 + lift * 0.32, 1);
      shadow.material.opacity = 0.42 - lift * 0.18;
    });
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(render);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", pointer);
    resize.disconnect();
    templates.forEach((template) =>
      template.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      }),
    );
    maps.forEach((m) => m.dispose());
    texture.dispose();
    shadows.forEach((s) => s.material.dispose());
    renderer.dispose();
    renderer.domElement.remove();
  };
}

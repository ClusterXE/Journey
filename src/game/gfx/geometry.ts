// Библиотека процедурной геометрии: сваренные сетки, гладкие нормали, цвет в вершинах.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { noise3, rng } from "../noise";
import { groundHeight, terrainSplat } from "../world";

export { mergeGeometries };

type V = [number, number, number];
const C = (c: string | THREE.Color) => (c instanceof THREE.Color ? c : new THREE.Color(c));

/** приводит деталь к виду: indexed + position/normal/color */
export function part(geo: THREE.BufferGeometry, color: string | THREE.Color | null, pos: V = [0, 0, 0], rot: V = [0, 0, 0], scale: V = [1, 1, 1]) {
  let g = geo.clone();
  g.deleteAttribute("uv");
  if (!g.index) g = mergeVertices(g);
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
  if (color !== null) {
    const c = C(color);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) c.toArray(col, i);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  }
  return g;
}

export function paint(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number, ny: number, out: THREE.Color) => void) {
  const p = g.attributes.position, n = g.attributes.normal;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    fn(p.getX(i), p.getY(i), p.getZ(i), n ? n.getY(i) : 0, c);
    c.toArray(col, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/** гранёный, но гладко затенённый камень из сваренной икосферы */
export function rockGeometry(seed: number, detail = 4) {
  const ico = new THREE.IcosahedronGeometry(1, detail);
  ico.deleteAttribute("uv");
  ico.deleteAttribute("normal");
  const g = mergeVertices(ico);
  const p = g.attributes.position;
  const rand = rng(seed * 97 + 5);
  const planes = Array.from({ length: 9 }, () => ({ n: new THREE.Vector3(rand() - 0.5, rand() - 0.3, rand() - 0.5).normalize(), d: 0.72 + rand() * 0.22 }));
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = (noise3(v.x * 1.6 + seed, v.y * 1.6, v.z * 1.6) - 0.5) * 0.55 + (noise3(v.x * 4.3, v.y * 4.3 + seed, v.z * 4.3) - 0.5) * 0.18 + (noise3(v.x * 11, v.y * 11, v.z * 11 + seed) - 0.5) * 0.05;
    v.multiplyScalar(1 + n);
    // сколы
    for (const pl of planes) {
      const d = v.dot(pl.n) - pl.d;
      if (d > 0) v.addScaledVector(pl.n, -d * 0.85);
    }
    p.setXYZ(i, v.x, v.y * 0.82, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const ground = new THREE.Color();
export function groundColor(x: number, z: number, out = ground) {
  const s = terrainSplat(x, z, groundHeight(x, z), 0);
  out.setRGB(0, 0, 0);
  const add = (hex: THREE.Color, w: number) => { out.r += hex.r * w; out.g += hex.g * w; out.b += hex.b * w; };
  add(GROUND_PALETTE.grass, s.grass); add(GROUND_PALETTE.dirt, s.dirt); add(GROUND_PALETTE.rock, s.rock); add(GROUND_PALETTE.sand, s.sand);
  out.lerp(GROUND_PALETTE.snow, s.snow);
  return out;
}
export const GROUND_PALETTE = {
  grass: new THREE.Color("#4c6e2c"),
  grass2: new THREE.Color("#76913b"),
  dirt: new THREE.Color("#6a4e34"),
  dirt2: new THREE.Color("#8a6a45"),
  rock: new THREE.Color("#77797a"),
  sand: new THREE.Color("#9c8a64"),
  snow: new THREE.Color("#e9eef4"),
};

/** смешение основания объекта с землёй (цвет вершин уже в мировых координатах) */
export function blendWithGround(g: THREE.BufferGeometry, height: number) {
  const p = g.attributes.position, c = g.attributes.color;
  const tmp = new THREE.Color(), gc = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const h = y - groundHeight(x, z) + (noise3(x * 3, y * 3, z * 3) - 0.5) * height * 0.8;
    const t = 1 - THREE.MathUtils.smoothstep(h, 0, height);
    if (t <= 0) continue;
    groundColor(x, z, gc);
    tmp.fromBufferAttribute(c, i).lerp(gc, t);
    c.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  return g;
}

export function worldRock(x: number, z: number, s: number, seed: number) {
  const g = rockGeometry(seed % 7, s > 1.4 ? 5 : 4);
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, groundHeight(x, z) + 0.28 * s, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, seed * 2.3, 0.08)), new THREE.Vector3(s, s, s)));
  g.computeVertexNormals();
  const a = new THREE.Color("#8b8c88"), b = new THREE.Color("#55585a"), moss = new THREE.Color("#55752c"), lichen = new THREE.Color("#b4b79a");
  paint(g, (px, py, pz, ny, c) => {
    c.copy(b).lerp(a, noise3(px * 1.7, py * 4.5, pz * 1.7));
    if (noise3(px * 5, py * 5, pz * 5) > 0.68) c.lerp(lichen, 0.45);
    const m = THREE.MathUtils.smoothstep(ny + (noise3(px * 2.2, py * 2.2, pz * 2.2) - 0.5) * 0.9, 0.55, 0.85);
    c.lerp(moss, m * 0.9);
  });
  return blendWithGround(g, 0.35 + s * 0.18);
}

/** изогнутая лента-лист вдоль кривой */
export function blade(points: V[], width: number, c0: string, c1: string, segs = 8, serrate = 0) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const pos: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = [];
  const a = C(c0), b = C(c1), c = new THREE.Color();
  const P = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    curve.getPoint(u, P); curve.getTangent(u, T);
    S.crossVectors(T, up);
    if (S.lengthSq() < 1e-4) S.set(1, 0, 0);
    S.normalize();
    N.crossVectors(S, T).normalize();
    let w = width * Math.sin(Math.PI * Math.min(0.97, 0.08 + u * 0.92));
    if (serrate && i % 2) w *= 1 - serrate;
    c.copy(a).lerp(b, u);
    for (const k of [-1, 0, 1]) {
      pos.push(P.x + S.x * w * k + N.x * Math.abs(k) * w * 0.35, P.y + S.y * w * k + N.y * Math.abs(k) * w * 0.35, P.z + S.z * w * k + N.z * Math.abs(k) * w * 0.35);
      nor.push(N.x, N.y, N.z);
      const m = k === 0 ? 1.18 : 1;
      col.push(c.r * m, c.g * m, c.b * m);
    }
    if (i < segs) {
      const v = i * 3;
      idx.push(v, v + 1, v + 3, v + 1, v + 4, v + 3, v + 1, v + 2, v + 4, v + 2, v + 5, v + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

export function fernGeometry() {
  const rand = rng(31);
  const parts: THREE.BufferGeometry[] = [];
  for (let f = 0; f < 8; f++) {
    const a = (f / 8) * Math.PI * 2 + rand() * 0.4;
    const L = 1.1 + rand() * 0.5, H = 0.8 + rand() * 0.5;
    const at = (u: number): V => [Math.cos(a) * L * u, H * Math.sin(u * 2.3) - u * u * 0.1, Math.sin(a) * L * u];
    parts.push(blade([at(0), at(0.35), at(0.7), at(1)], 0.022, "#33521f", "#6c8f2e", 8));
    for (let i = 2; i < 11; i++) {
      const u = i / 11;
      const p = at(u);
      for (const side of [-1, 1]) {
        const sa = a + side * 1.15;
        const len = 0.32 * (1 - u) + 0.07;
        parts.push(blade([p, [p[0] + Math.cos(sa) * len * 0.5, p[1] + 0.02, p[2] + Math.sin(sa) * len * 0.5], [p[0] + Math.cos(sa) * len, p[1] - 0.04, p[2] + Math.sin(sa) * len]], 0.05 * (1 - u * 0.6), "#3f6a22", "#83a83a", 4, 0.25));
      }
    }
  }
  return mergeGeometries(parts);
}

export function daisyGeometry() {
  const parts = [part(new THREE.CylinderGeometry(0.018, 0.028, 1, 7, 5), "#557a2a", [0, 0.5, 0])];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = (d: number, y: number): V => [Math.cos(a) * d, y, Math.sin(a) * d];
    parts.push(blade([r(0.05, 1), r(0.17, 1.045), r(0.3, 1)], 0.04, "#fbf7ea", "#ffffff", 5));
  }
  parts.push(part(new THREE.SphereGeometry(0.085, 16, 10), "#e9a812", [0, 1.02, 0], [0, 0, 0], [1, 0.55, 1]));
  parts.push(blade([[0, 0.05, 0], [0.18, 0.22, 0.05], [0.36, 0.18, 0.1]], 0.08, "#44661f", "#6f9132", 6));
  parts.push(blade([[0, 0.05, 0], [-0.16, 0.2, -0.06], [-0.3, 0.13, -0.12]], 0.07, "#44661f", "#6f9132", 6));
  return mergeGeometries(parts);
}

export function bellflowerGeometry() {
  const stem = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.04, 0.5, 0), new THREE.Vector3(0.12, 0.95, 0), new THREE.Vector3(0.32, 1.12, 0)]);
  const parts = [part(new THREE.TubeGeometry(stem, 16, 0.017, 6), "#4d6f28")];
  const bell = new THREE.LatheGeometry([[0.001, 0.11], [0.06, 0.1], [0.085, 0.03], [0.09, -0.03], [0.125, -0.085]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  for (const [u, o] of [[0.62, 0.11], [0.8, -0.09], [0.92, 0.07], [1, 0]]) {
    const p = stem.getPointAt(u);
    parts.push(part(bell, "#6f66d8", [p.x + o * 0.5, p.y - 0.13, p.z + o], [o, 0, 0.15]));
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7;
    parts.push(blade([[0, 0.02, 0], [Math.cos(a) * 0.18, 0.2, Math.sin(a) * 0.18], [Math.cos(a) * 0.36, 0.14, Math.sin(a) * 0.36]], 0.06, "#3f5f1e", "#6c8c30", 5));
  }
  return mergeGeometries(parts);
}

export function mushroomGeometry(cap: string, dots: boolean) {
  const v = (p: [number, number][]) => p.map(([x, y]) => new THREE.Vector2(x, y));
  const stem = new THREE.LatheGeometry(v([[0.001, 0], [0.13, 0.005], [0.11, 0.08], [0.075, 0.22], [0.066, 0.4], [0.07, 0.48]]), 20);
  const top = new THREE.LatheGeometry(v([[0.31, 0.43], [0.315, 0.465], [0.29, 0.53], [0.23, 0.6], [0.14, 0.65], [0.06, 0.672], [0.001, 0.676]]), 32);
  const gills = new THREE.LatheGeometry(v([[0.07, 0.46], [0.2, 0.425], [0.31, 0.43]]), 48);
  paint(gills, (x, _y, z, _n, c) => c.set(Math.sin(Math.atan2(z, x) * 24) > 0 ? "#d9c7a0" : "#a89472"));
  gills.deleteAttribute("uv");
  const parts = [part(stem, "#e6dbc2"), part(top, cap), gills];
  if (dots) {
    const rand = rng(3);
    for (let i = 0; i < 11; i++) {
      const a = rand() * 6.28, r = 0.04 + rand() * 0.22;
      const y = 0.675 - (r / 0.3) ** 2.2 * 0.17;
      parts.push(part(new THREE.SphereGeometry(0.025 + rand() * 0.018, 8, 6), "#f6efe0", [Math.cos(a) * r, y, Math.sin(a) * r], [Math.sin(a) * r * 2.2, 0, -Math.cos(a) * r * 2.2], [1, 0.4, 1]));
    }
  }
  return mergeGeometries(parts);
}

export function twigGeometry() {
  const main = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.7, 0.05, 0), new THREE.Vector3(-0.2, 0.1, 0.08), new THREE.Vector3(0.25, 0.05, -0.04), new THREE.Vector3(0.75, 0.04, 0.05)]);
  const side = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.1, 0.09, 0.06), new THREE.Vector3(0.1, 0.18, 0.24), new THREE.Vector3(0.22, 0.2, 0.42)]);
  return mergeGeometries([part(new THREE.TubeGeometry(main, 16, 0.045, 7), "#5a432d"), part(new THREE.TubeGeometry(side, 8, 0.025, 6), "#6b5238")]);
}

export function cattailGeometry() {
  const parts = [
    part(new THREE.CylinderGeometry(0.022, 0.035, 2.6, 7, 4), "#6e8334", [0, 1.3, 0]),
    part(new THREE.CapsuleGeometry(0.09, 0.45, 6, 14), "#5c3a1e", [0, 2.2, 0]),
    part(new THREE.ConeGeometry(0.018, 0.32, 6), "#a89a5a", [0, 2.75, 0]),
  ];
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + 0.3;
    parts.push(blade([[0, 0, 0], [Math.cos(a) * 0.18, 1.1, Math.sin(a) * 0.18], [Math.cos(a) * 0.55, 1.8 + i * 0.15, Math.sin(a) * 0.55]], 0.06, "#4a6a26", "#8ba143", 9));
  }
  return mergeGeometries(parts);
}

export function leafClusterGeometry(seed: number, count: number, leaf: number, c0: string, c1: string) {
  const rand = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const a = C(c0), b = C(c1), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const d = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(0.5 + rand() * 0.5);
    c.copy(a).lerp(b, Math.max(0, d.y) * 0.7 + rand() * 0.3);
    const yaw = rand() * 6.3, L = leaf * (0.7 + rand() * 0.6);
    const g = blade([[-L, 0, 0], [0, L * 0.25, 0], [L, -L * 0.1, 0]], L * 0.48, `#${c.getHexString()}`, `#${c.getHexString()}`, 3);
    g.applyMatrix4(new THREE.Matrix4().compose(d, new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() - 0.5, yaw, rand() - 0.5)), new THREE.Vector3(1, 1, 1)));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

export function acornGeometry() {
  const nut = new THREE.LatheGeometry([[0.001, -0.22], [0.02, -0.19], [0.1, -0.13], [0.13, -0.02], [0.12, 0.08], [0.001, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 22);
  const cap = new THREE.SphereGeometry(0.145, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.deleteAttribute("uv");
  const p = cap.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + Math.abs(Math.sin(Math.atan2(z, x) * 9) * Math.sin(y * 90)) * 0.09;
    p.setXYZ(i, x * k, y * 0.62, z * k);
  }
  cap.computeVertexNormals();
  return mergeGeometries([part(nut, "#b4752c"), part(cap, "#6d4a26", [0, 0.055, 0]), part(new THREE.CylinderGeometry(0.014, 0.022, 0.09, 8), "#4f361c", [0.012, 0.17, 0], [0, 0, -0.3])]);
}

/** пень с корой, годичными кольцами и корневыми наплывами */
export function stumpGeometry(r: number, h: number, seed: number) {
  const side = new THREE.CylinderGeometry(1, 1, 1, 96, 18, true);
  side.deleteAttribute("uv");
  const p = side.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i)), u = p.getY(i) + 0.5;
    const ridge = Math.abs(Math.sin(a * 13 + Math.sin(u * 7 + seed) + Math.sin(a * 3) * 2));
    const flare = Math.exp(-u * 5) * (0.2 + 0.55 * Math.max(0, Math.sin(a * 5 + seed)) ** 2);
    const rr = r * (1 + flare) + (ridge - 0.5) * 0.09 * r;
    p.setXYZ(i, Math.sin(a) * rr, u * h - 0.25 + (u > 0.98 ? noise3(a * 3, seed, 0) * h * 0.2 : 0), Math.cos(a) * rr);
  }
  side.computeVertexNormals();
  paint(side, (x, y, z, _n, c) => {
    c.set("#4a3424").lerp(new THREE.Color("#7a5c40"), noise3(x * 6, y * 1.5, z * 6));
    if (noise3(x * 1.3, y * 1.3, z * 1.3) > 0.6) c.lerp(new THREE.Color("#567a2c"), 0.75);
  });
  const top = new THREE.RingGeometry(0.001, 1, 96, 24);
  top.deleteAttribute("uv");
  const q = top.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i), y = q.getY(i), d = Math.hypot(x, y), a = Math.atan2(x, -y);
    const ridge = Math.abs(Math.sin(a * 13 + Math.sin(7 + seed) + Math.sin(a * 3) * 2));
    const rr = r * d * (1 + Math.exp(-5) * 0.3) + (ridge - 0.5) * 0.09 * r * d;
    q.setXYZ(i, Math.sin(a) * rr, h - 0.25 + noise3(a * 3, seed, 0) * h * 0.2 * d ** 6 + noise3(x * 4, y * 4, seed) * 0.05, Math.cos(a) * rr);
  }
  top.computeVertexNormals();
  if (top.attributes.normal.getY(20) < 0) {
    const ix = top.index!.array as Uint16Array;
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    top.computeVertexNormals();
  }
  paint(top, (x, _y, z, _n, c) => {
    const d = Math.hypot(x, z) + noise3(x * 2, z * 2, seed) * 0.15;
    c.set(Math.sin(d * 22 / Math.max(1, r * 0.6)) > 0.55 ? "#8d6a42" : "#b8935f");
    if (d > r * 0.92) c.set("#5a402a");
  });
  return mergeGeometries([side, top]);
}

/** полое бревно: внешняя кора, внутренняя поверхность и кольца торцов (ось — Z) */
export function hollowLogGeometry(r: number, len: number, seed: number) {
  const shell = (radius: number, inner: boolean) => {
    const g = new THREE.CylinderGeometry(1, 1, len, 72, 28, true);
    g.deleteAttribute("uv");
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, y);
      const ridge = Math.abs(Math.sin(a * 12 + Math.sin(z * 1.4 + seed) + Math.sin(a * 3) * 2));
      const jag = Math.abs(z) > len / 2 - 0.05 ? (noise3(a * 2.5, seed, z) - 0.5) * 0.7 : 0;
      const rr = radius + (ridge - 0.5) * (inner ? 0.05 : 0.13) + (noise3(x * 2, y * 2, z) - 0.5) * 0.12;
      p.setXYZ(i, Math.sin(a) * rr, Math.cos(a) * rr, z + jag);
    }
    if (inner) {
      const ix = g.index!.array as Uint16Array;
      for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    }
    g.computeVertexNormals();
    return paint(g, (x, y, z, _n, c) => {
      if (inner) c.set("#3a2718").lerp(new THREE.Color("#6e4d2e"), noise3(x * 4, y * 4, z * 0.8));
      else {
        c.set("#40291a").lerp(new THREE.Color("#77573a"), noise3(x * 7, y * 7, z * 1.3));
        if (y + (noise3(x * 2, y, z * 2) - 0.5) * r > r * 0.45) c.lerp(new THREE.Color("#57782a"), 0.85);
      }
    });
  };
  const parts = [shell(r, false), shell(r * 0.76, true)];
  for (const s of [-1, 1]) {
    const ring = new THREE.RingGeometry(r * 0.75, r * 1.0, 72, 3);
    ring.deleteAttribute("uv");
    const q = ring.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i), y = q.getY(i), a = Math.atan2(x, y);
      q.setZ(i, (noise3(a * 2.5, seed, (s * len) / 2) - 0.5) * 0.7 * s);
    }
    ring.computeVertexNormals();
    paint(ring, (x, y, _z, _n, c) => c.set(Math.sin(Math.hypot(x, y) * 45) > 0.3 ? "#8c6a43" : "#b28e5c"));
    if (s < 0) {
      const ix = ring.index!.array as Uint16Array;
      for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
      ring.computeVertexNormals();
    }
    ring.translate(0, 0, (s * len) / 2);
    parts.push(ring);
  }
  return mergeGeometries(parts);
}

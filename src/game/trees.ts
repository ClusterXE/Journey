// Процедурные деревья: ствол с корой и ветвями + крона из листовых пучков на концах веток
import * as THREE from "three";
import { paint, blade, leafClusterGeometry, mergeGeometries } from "./gfx/geometry";
import { rng, noise3 } from "./noise";
import type { TreeKind } from "./world";

interface Spec { h: number; r: number; bark: [string, string]; leaf?: [string, string]; size: number; n: number; from: number; len: number; rise: number; puff: number; flat?: number; hang?: number; cone?: boolean }
export const SPECIES: Record<TreeKind, Spec> = {
  oak:     { h: 14, r: 1.0,  bark: ["#3f2c1e", "#75563b"], leaf: ["#294a18", "#779a32"], size: 0.14, n: 11, from: 0.55, len: 5.5, rise: 0.45, puff: 2.5 },
  maple:   { h: 11, r: 0.7,  bark: ["#4a3428", "#7d5c46"], leaf: ["#8f2f14", "#e39a2c"], size: 0.15, n: 10, from: 0.5,  len: 4.2, rise: 0.6,  puff: 2.1 },
  birch:   { h: 13, r: 0.5,  bark: ["#cfccc0", "#f2efe4"], leaf: ["#5d8a26", "#d6e268"], size: 0.12, n: 9,  from: 0.5,  len: 2.8, rise: 0.9,  puff: 1.5 },
  willow:  { h: 10, r: 0.9,  bark: ["#4b3d28", "#7c6a47"], leaf: ["#4d7428", "#b4c95a"], size: 0.12, n: 10, from: 0.55, len: 5,   rise: 0.7,  puff: 1.6, hang: 4.5 },
  pine:    { h: 17, r: 0.75, bark: ["#4a2c1c", "#9a5a34"], leaf: ["#163520", "#4a7048"], size: 0.13, n: 14, from: 0.55, len: 3.8, rise: 0.15, puff: 1.6, flat: 0.45, cone: true },
  spruce:  { h: 14, r: 0.7,  bark: ["#33251b", "#59432f"], leaf: ["#0f2a1c", "#35603c"], size: 0.13, n: 26, from: 0.14, len: 4.2, rise: -0.1, puff: 1.35, flat: 0.4, cone: true },
  giant:   { h: 26, r: 1.8,  bark: ["#4b2a1d", "#8a4d33"], leaf: ["#1e421c", "#608a34"], size: 0.12, n: 15, from: 0.6,  len: 6.5, rise: 0.35, puff: 3 },
  sapling: { h: 4,  r: 0.14, bark: ["#4c3a26", "#7a6040"], leaf: ["#4f7d22", "#b5d052"], size: 0.2,  n: 5,  from: 0.45, len: 1.3, rise: 0.8,  puff: 0.8 },
  snag:    { h: 9,  r: 0.6,  bark: ["#5a5249", "#9b9185"], size: 0, n: 5, from: 0.4, len: 2.6, rise: 0.6, puff: 0 },
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** изогнутая сужающаяся ветка с бороздами коры */
function limb(pts: THREE.Vector3[], r0: number, r1: number, kind: TreeKind, radial: number) {
  const curve = new THREE.CatmullRomCurve3(pts), seg = 10;
  const g = new THREE.TubeGeometry(curve, seg, 1, radial);
  const p = g.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    const u = Math.floor(i / (radial + 1)) / seg, c = curve.getPointAt(u);
    v.fromBufferAttribute(p, i).sub(c);
    const flare = 1 + Math.max(0, 1 - c.y / 1.4) * 0.6; // комель
    v.multiplyScalar(THREE.MathUtils.lerp(r0, r1, u) * flare * (0.85 + noise3(v.x * 7, c.y * 0.8, v.z * 7) * 0.35)).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const [a, b] = SPECIES[kind].bark, dark = new THREE.Color(a), light = new THREE.Color(b), moss = new THREE.Color("#4f702a"), ink = new THREE.Color("#2a241e");
  return paint(g, (x, y, z, _n, col) => {
    col.copy(dark).lerp(light, noise3(x * 6, y * 1.2, z * 6));
    if (kind === "birch" && noise3(x * 2, y * 5, z * 2) > 0.68) col.copy(ink);
    if (y < 2.5 && noise3(x * 2.3, y * 2, z * 2.3) > 0.45 + y * 0.12) col.lerp(moss, 0.75);
  });
}

export function makeTree(kind: TreeKind, seed: number, quality: number) {
  const s = SPECIES[kind], r = rng(seed), radial = quality < 0.6 ? 7 : 12;
  const bend = () => (r() - 0.5) * s.h * 0.08;
  const top = V(bend(), s.h, bend());
  const trunk = [V(0, -0.3, 0), V(bend() * 0.5, s.h * 0.35, bend() * 0.5), V(bend(), s.h * 0.7, bend()), top];
  const curve = new THREE.CatmullRomCurve3(trunk);
  const wood = [limb(trunk, s.r, s.r * 0.18, kind, radial + 4)];
  // корни
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + r(), d = s.r * (1.8 + r());
    wood.push(limb([V(0, s.r * 0.9, 0), V(Math.cos(a) * d * 0.6, s.r * 0.25, Math.sin(a) * d * 0.6), V(Math.cos(a) * d, -0.25, Math.sin(a) * d)], s.r * 0.42, 0.03, kind, 6));
  }
  const leaves: THREE.BufferGeometry[] = [];
  const count = Math.round((s.size ? 110 : 0) * quality);
  const puff = (at: THREE.Vector3, rad: number, i: number) => {
    if (!s.leaf) return;
    const g = leafClusterGeometry(seed + i * 17, count, s.size / Math.sqrt(quality), s.leaf[0], s.leaf[1]);
    g.scale(rad, rad * (s.flat ?? 0.8), rad);
    g.translate(at.x, at.y, at.z);
    leaves.push(g);
  };
  for (let i = 0; i < s.n; i++) {
    const u = s.from + (i / s.n) * (0.96 - s.from), a = i * 2.4 + r();
    const taper = s.cone ? 1 - ((u - s.from) / (1 - s.from)) * 0.75 : 0.65 + r() * 0.45;
    const len = s.len * taper, base = curve.getPointAt(u), dir = V(Math.cos(a), 0, Math.sin(a));
    const mid = base.clone().addScaledVector(dir, len * 0.55).add(V(0, len * s.rise * 0.6, 0));
    const end = base.clone().addScaledVector(dir, len).add(V(0, len * s.rise, 0));
    wood.push(limb([base, mid, end], s.r * 0.32 * (1.15 - u * 0.6), s.r * 0.04, kind, 6));
    puff(end, s.puff * taper, i);
    if (!s.cone && s.leaf) puff(mid.clone().add(V(0, s.puff * 0.35, 0)), s.puff * 0.7, i + 40);
    if (s.hang && s.leaf)
      for (let k = 0; k < 9 * quality; k++) {
        const x = end.x + (r() - 0.5) * 2.6, z = end.z + (r() - 0.5) * 2.6, l = s.hang * (0.6 + r() * 0.7);
        leaves.push(blade([[x, end.y, z], [x + dir.x * 0.4, end.y - l * 0.5, z + dir.z * 0.4], [x + dir.x * 0.3, end.y - l, z + dir.z * 0.3]], 0.16, s.leaf[0], s.leaf[1], 6));
      }
  }
  puff(top, s.puff * (s.cone ? 0.6 : 1), 99);
  return { wood: mergeGeometries(wood), leaves: leaves.length ? mergeGeometries(leaves) : null };
}

/** ветер в листве: общий таймер, фаза зависит от положения дерева */
export const wind = { value: 0 };
export function leafMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  m.onBeforeCompile = function (sh, renderer) {
    THREE.MeshStandardMaterial.prototype.onBeforeCompile.call(this, sh, renderer); // сохраняем DDGI
    sh.uniforms.uWind = wind;
    sh.vertexShader = "uniform float uWind;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 root = instanceMatrix[3].xyz;
      #else
        vec3 root = modelMatrix[3].xyz;
      #endif
      float ph = root.x * 0.17 + root.z * 0.23;
      float gust = 0.6 + 0.4 * sin(uWind * 0.45 + ph);
      transformed.x += (sin(uWind * 1.1 + ph + position.y * 0.3) * 0.12 + sin(uWind * 4.0 + position.x * 3.0 + position.z * 2.0) * 0.035) * gust;
      transformed.z += cos(uWind * 0.9 + ph + position.x * 0.3) * 0.09 * gust;
      transformed.y += sin(uWind * 3.2 + position.x * 2.5 + position.z * 3.1) * 0.03 * gust;`);
  };
  m.customProgramCacheKey = () => "leaf-wind";
  return m;
}

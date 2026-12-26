// Процедурные деревья: ствол с ветвями и корнями + крона из карточек-веточек на концах веток (2 уровня детализации)
import * as THREE from "three";
import { paint, mergeGeometries } from "./gfx/geometry";
import { sprigCluster, type LeafShape } from "./gfx/foliageTextures";
import { rng, noise3 } from "./noise";
import type { TreeKind } from "./world";

export const LEAF_SHAPE: Record<TreeKind, LeafShape> = {
  oak: "oak", maple: "maple", birch: "birch", willow: "willow", pine: "needle", spruce: "needle", giant: "oak", sapling: "birch", snag: "oak",
};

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
function limb(pts: THREE.Vector3[], r0: number, r1: number, kind: TreeKind, radial: number, seg = 10) {
  const curve = new THREE.CatmullRomCurve3(pts);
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
  const [a, b] = SPECIES[kind].bark, dark = new THREE.Color(a), light = new THREE.Color(b), moss = new THREE.Color("#4f702a");
  return paint(g, (x, y, z, _n, col) => {
    col.copy(dark).lerp(light, noise3(x * 6, y * 1.2, z * 6));
    if (y < 2.5 && noise3(x * 2.3, y * 2, z * 2.3) > 0.45 + y * 0.12) col.lerp(moss, 0.75);
  });
}

export function makeTree(kind: TreeKind, seed: number, quality: number, far = false) {
  const s = SPECIES[kind], r = rng(seed), radial = far ? 5 : quality < 0.6 ? 8 : 14;
  const seg = far ? 5 : 14;
  const bend = () => (r() - 0.5) * s.h * 0.08;
  const top = V(bend(), s.h, bend());
  const trunk = [V(0, -0.3, 0), V(bend() * 0.5, s.h * 0.35, bend() * 0.5), V(bend(), s.h * 0.7, bend()), top];
  const curve = new THREE.CatmullRomCurve3(trunk);
  const wood = [limb(trunk, s.r, s.r * 0.18, kind, radial + 4, far ? 8 : 24)];
  // корни
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + r(), d = s.r * (1.8 + r() * 1.3);
    const g = limb([V(0, s.r * 1.1, 0), V(Math.cos(a) * d * 0.55, s.r * 0.3, Math.sin(a) * d * 0.55), V(Math.cos(a + 0.2) * d, -0.3, Math.sin(a + 0.2) * d)], s.r * 0.42, 0.03, kind, far ? 4 : 7, far ? 4 : 10);
    if (!far || i % 2 === 0) wood.push(g);
  }
  const leaves: THREE.BufferGeometry[] = [];
  const full = Math.round(10 + 18 * quality);
  const count = far ? Math.max(5, Math.round(full * 0.42)) : full;
  const grow = far ? 1.45 : 1;
  const puff = (at: THREE.Vector3, rad: number, i: number) => {
    if (!s.leaf) return;
    const small = kind === "sapling";
    const g = sprigCluster(seed + i * 17, small ? Math.ceil(count * 0.6) : count, (s.cone ? 0.95 : 0.82) * grow, s.flat ?? 0.8);
    const k = rad * (small ? 1.15 : 1.12);
    g.scale(k, k, k);
    g.translate(at.x, at.y, at.z);
    leaves.push(g);
  };
  for (let i = 0; i < s.n; i++) {
    const u = s.from + (i / s.n) * (0.96 - s.from), a = i * 2.4 + r();
    const taper = s.cone ? 1 - ((u - s.from) / (1 - s.from)) * 0.75 : 0.65 + r() * 0.45;
    const len = s.len * taper, base = curve.getPointAt(u), dir = V(Math.cos(a), 0, Math.sin(a));
    const mid = base.clone().addScaledVector(dir, len * 0.55).add(V(0, len * s.rise * 0.6, 0));
    const end = base.clone().addScaledVector(dir, len).add(V(0, len * s.rise, 0));
    wood.push(limb([base, mid, end], s.r * 0.32 * (1.15 - u * 0.6), s.r * 0.04, kind, far ? 4 : 7, seg));
    // мелкие сучья
    if (!far && quality >= 0.45)
      for (const side of [-1, 1]) {
        const b = base.clone().lerp(mid, 1.1);
        const t = b.clone().add(V(Math.cos(a + side * 1.1) * len * 0.3, len * 0.18, Math.sin(a + side * 1.1) * len * 0.3));
        wood.push(limb([b, b.clone().lerp(t, 0.5).add(V(0, len * 0.04, 0)), t], s.r * 0.07, s.r * 0.015, kind, 4, 5));
        if (side > 0 && !s.cone) puff(t, s.puff * 0.55, i + 70);
      }
    puff(end, s.puff * taper, i);
    if (!s.cone && s.leaf) puff(mid.clone().add(V(0, s.puff * 0.35, 0)), s.puff * 0.7, i + 40);
    // у ивы — свисающие плети
    if (s.hang && s.leaf)
      for (let k = 0; k < (far ? 2 : 5); k++) {
        const x = end.x + (r() - 0.5) * 2.6, z = end.z + (r() - 0.5) * 2.6, l = s.hang * (0.6 + r() * 0.7);
        const g = sprigCluster(seed + i * 31 + k, far ? 5 : 9, 0.9 * grow, 1);
        g.scale(0.75, l * 0.55, 0.75);
        g.translate(x, end.y - l * 0.5, z);
        leaves.push(g);
      }
  }
  puff(top, s.puff * (s.cone ? 0.6 : 1), 99);
  return { wood: mergeGeometries(wood), leaves: leaves.length ? mergeGeometries(leaves) : null };
}

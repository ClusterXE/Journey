import { MODEL_TREES } from "./Nature";
import { SPECIES, LEAF_SHAPE, makeTree } from "./trees";
import { barkMaterial, sprigMaterial, sprigCluster, wind } from "./gfx/foliageTextures";
import { cloverGeometry, broadleafGeometry, grassHeadGeometry, ivyRockGeometry } from "./gfx/plants";
import { terraceHeight, MESA_POINTS } from "./world";
// Растения и объекты поверхности: инстансинг по чанкам с отсечением по дистанции.
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  part, paint, mergeGeometries, blade, blendWithGround, worldRock, fernGeometry, daisyGeometry, bellflowerGeometry, mushroomGeometry,
  twigGeometry, cattailGeometry, stumpGeometry, hollowLogGeometry, rockGeometry,
} from "./gfx/geometry";
import { trunkGeometry } from "./Foliage";
import { rng, fbm2, noise3 } from "./noise";
import { WORLD, TREES, ROCKS, LOGS, STUMP, POND, PUDDLE, ITEMS, SEEDS, BURROW_PORTALS, groundHeight, pathDistance, streamDistance, pondLevel, type TreeKind } from "./world";

export interface Place { x: number; y: number; z: number; ry?: number; rx?: number; rz?: number; s: number; sy?: number; tint?: string }

/** инстансы, разбитые на квадраты; дальние квадраты не рисуются */
export function Scatter({ geo, mat, list, maxDist, minDist = 0, shadows = false, chunk = 24, noAO = false }: {
  geo: THREE.BufferGeometry; mat: THREE.Material; list: Place[]; maxDist: number; minDist?: number; shadows?: boolean; chunk?: number; noAO?: boolean;
}) {
  const group = useMemo(() => {
    const cells = new Map<string, Place[]>();
    for (const p of list) {
      const k = `${Math.floor(p.x / chunk)},${Math.floor(p.z / chunk)}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k)!.push(p);
    }
    const g = new THREE.Group();
    const d = new THREE.Object3D(), c = new THREE.Color();
    const tinted = list.some((p) => p.tint);
    for (const arr of cells.values()) {
      const m = new THREE.InstancedMesh(geo, mat, arr.length);
      arr.forEach((p, i) => {
        d.position.set(p.x, p.y, p.z);
        d.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
        d.scale.set(p.s, p.sy ?? p.s, p.s);
        d.updateMatrix();
        m.setMatrixAt(i, d.matrix);
        if (tinted) m.setColorAt(i, c.set(p.tint ?? "#ffffff"));
      });
      m.castShadow = shadows;
      m.receiveShadow = true;
      if (noAO) m.userData.noAO = true;
      m.computeBoundingSphere();
      // центр квадрата по самим инстансам — общий для всех уровней детализации
      m.userData.cx = arr.reduce((a, p) => a + p.x, 0) / arr.length;
      m.userData.cz = arr.reduce((a, p) => a + p.z, 0) / arr.length;
      g.add(m);
    }
    return g;
  }, [geo, mat, list, chunk, shadows, noAO]);
  useFrame((st) => {
    for (const m of group.children as THREE.InstancedMesh[]) {
      const b = m.boundingSphere!;
      const near = Math.hypot(m.userData.cx - st.camera.position.x, m.userData.cz - st.camera.position.z);
      // minDist > 0 — дальний уровень детализации: сменяет ближний ровно на этой границе
      m.visible = near >= minDist && (minDist > 0 ? near - b.radius < maxDist : near < maxDist);
    }
  });
  useEffect(() => () => group.children.forEach((m) => (m as THREE.InstancedMesh).dispose()), [group]);
  return <primitive object={group} />;
}

function blocked(x: number, z: number) {
  return (
    Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.8 ||
    streamDistance(x, z) < 2 ||
    Math.hypot(x - PUDDLE.x, z - PUDDLE.z) < PUDDLE.r + 2 ||
    BURROW_PORTALS.some((p) => Math.hypot(x - p.top.x, z - p.top.z) < 3) ||
    LOGS.some((l) => Math.hypot(x - l.x, z - l.z) < l.len / 2) ||
    ITEMS.some((i) => !i.under && Math.hypot(x - i.x, z - i.z) < 0.9) ||
    SEEDS.some((i) => !i.under && Math.hypot(x - i.x, z - i.z) < 0.8)
  );
}

/** куртинами: цветы и папоротники растут пятнами, а не равномерным шумом */
function clumps(seed: number, groups: number, per: number, spread: number, s: [number, number], opts: { path?: number; maxZ?: number; minZ?: number } = {}): Place[] {
  const rand = rng(seed);
  const b = WORLD.bounds;
  const out: Place[] = [];
  for (let g = 0; g < groups; g++) {
    const cx = b.x0 - 6 + rand() * (b.x1 - b.x0 + 12);
    const cz = (opts.minZ ?? -66) + rand() * ((opts.maxZ ?? b.z1 + 6) - (opts.minZ ?? -66));
    for (let i = 0; i < per; i++) {
      const a = rand() * 6.28, d = Math.sqrt(rand()) * spread;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const size = s[0] + rand() * (s[1] - s[0]);
      if (blocked(x, z) || pathDistance(x, z) < (opts.path ?? 1.6)) continue;
      out.push({ x, y: groundHeight(x, z) - 0.03, z, ry: rand() * 6.28, rx: (rand() - 0.5) * 0.18, rz: (rand() - 0.5) * 0.18, s: size });
    }
  }
  return out;
}

/** валуны и мох вдоль уступов — террасы читаются как скальные обнажения */
function CliffDressing({ geo, mat, far }: { geo: THREE.BufferGeometry; mat: THREE.Material; far: number }) {
  const list = useMemo(() => {
    const rand = rng(909);
    const out: Place[] = [];
    for (const m of MESA_POINTS) {
      for (let i = 0; i < m.r * 90 && out.length < 900; i++) {
        const a = rand() * 6.283, d = rand() * (m.r + 2);
        const x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d;
        const gx = groundHeight(x + 0.35, z) - groundHeight(x - 0.35, z);
        const gz = groundHeight(x, z + 0.35) - groundHeight(x, z - 0.35);
        // только крутые участки новых уступов, не чаще чем раз в ~1.1 м
        if (Math.hypot(gx, gz) < 0.62 || Math.abs(terraceHeight(x, z)) < 0.1 || blocked(x, z)) continue;
        if (out.some((p) => Math.abs(p.x - x) < 1.1 && Math.abs(p.z - z) < 1.1)) continue;
        const s = 0.35 + rand() * 0.45;
        out.push({ x, z, y: groundHeight(x, z) - s * 0.3, ry: Math.atan2(gx, gz), rz: (rand() - 0.5) * 0.3, s });
      }
    }
    return out;
  }, []);
  return <Scatter geo={geo} mat={mat} list={list} maxDist={far} shadows />;
}

function GroundFlora({ graphics }: { graphics: string }) {
  const q = graphics === "low" ? 0.4 : graphics === "medium" ? 0.65 : 1;
  const assets = useMemo(() => {
    const veg = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
    const hard = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
    const glossy = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.5 });
    return {
      veg, hard, glossy,
      fern: fernGeometry(), daisy: daisyGeometry(), bell: bellflowerGeometry(), twig: twigGeometry(),
      clover: cloverGeometry(), broad: broadleafGeometry(), seedhead: grassHeadGeometry(), ivy: ivyRockGeometry(),
      bush: sprigCluster(321, 26, 0.85, 0.7), bushMat: sprigMaterial("broad", "#1f3d16", "#6f9a34"),
      red: mushroomGeometry("#c22f22", true), orange: mushroomGeometry("#d98a28", false), brown: mushroomGeometry("#8a5a32", false),
      pebble: paint(rockGeometry(3, 2), (x, y, z, _n, c) => c.set("#6e6f6a").lerp(new THREE.Color("#a29c8c"), noise3(x * 3, y * 3, z * 3))),
    };
  }, []);
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  const lists = useMemo(() => {
    const n = (v: number) => Math.round(v * q);
    return {
      fern: clumps(11, n(130), 4, 3.5, [0.7, 1.5], { path: 2.6, minZ: -62 }),
      clover: clumps(21, n(260), 9, 2.4, [0.6, 1.25], { path: 1.3 }),
      broad: clumps(22, n(150), 4, 2.2, [0.55, 1.3], { path: 1.9, minZ: -70 }),
      seedhead: clumps(23, n(150), 6, 2.8, [0.8, 1.6], { path: 2 }),
      bush: clumps(24, n(110), 3, 3, [0.6, 1.7], { path: 4, minZ: -62 }).map((p) => ({ ...p, y: p.y + p.s * 0.45 })),
      daisy: clumps(12, n(90), 8, 2.6, [0.55, 1.25]),
      bell: clumps(13, n(70), 6, 2.2, [0.7, 1.35]),
      twig: clumps(14, n(200), 3, 4, [0.5, 1.7], { path: 0.6, minZ: -84 }),
      red: clumps(15, n(46), 4, 1.4, [0.5, 1.9], { minZ: -62 }),
      orange: clumps(16, n(44), 5, 1.2, [0.4, 1.3]),
      brown: clumps(17, n(60), 6, 1.6, [0.3, 1]),
      pebble: clumps(18, n(330), 7, 3, [0.05, 0.28], { path: 0, minZ: -100 }),
    };
  }, [q]);
  const far = graphics === "low" ? 38 : graphics === "medium" ? 50 : graphics === "high" ? 66 : 85;
  return (
    <group>
      <Scatter geo={assets.fern} mat={assets.veg} list={lists.fern} maxDist={far + 8} shadows={graphics === "ultra" || graphics === "high"} />
      <Scatter geo={assets.daisy} mat={assets.veg} list={lists.daisy} maxDist={far} />
      <Scatter geo={assets.clover} mat={assets.veg} list={lists.clover} maxDist={far * 0.7} noAO />
      <Scatter geo={assets.broad} mat={assets.veg} list={lists.broad} maxDist={far} />
      <Scatter geo={assets.seedhead} mat={assets.veg} list={lists.seedhead} maxDist={far * 0.75} noAO />
      <Scatter geo={assets.bush} mat={assets.bushMat} list={lists.bush} maxDist={far + 20} shadows={graphics !== "low"} noAO />
      <CliffDressing geo={assets.ivy} mat={assets.hard} far={far + 40} />
      <Scatter geo={assets.bell} mat={assets.veg} list={lists.bell} maxDist={far} />
      <Scatter geo={assets.twig} mat={assets.hard} list={lists.twig} maxDist={far * 0.75} />
      <Scatter geo={assets.red} mat={assets.glossy} list={lists.red} maxDist={far + 10} shadows />
      <Scatter geo={assets.orange} mat={assets.glossy} list={lists.orange} maxDist={far} shadows />
      <Scatter geo={assets.brown} mat={assets.hard} list={lists.brown} maxDist={far} />
      <Scatter geo={assets.pebble} mat={assets.hard} list={lists.pebble} maxDist={far * 0.75} />
    </group>
  );
}

// ── Деревья расширенной зоны ─────────────────────────────────────────────
export function treeAssets() {
  const birch = trunkGeometry(0.72, 13, false, 5);
  paint(birch, (x, y, z, _n, c) => {
    c.set("#d8d6c8").lerp(new THREE.Color("#b9b6a2"), noise3(x * 3, y * 0.6, z * 3));
    if (noise3(x * 4, y * 5.5, z * 4) > 0.67) c.set("#2a241e");
    if (y < 1.2) c.lerp(new THREE.Color("#4a3a2a"), 1 - y / 1.2);
  });
  const oak = trunkGeometry(1, 13, false, 9);
  const pine = trunkGeometry(0.68, 15, false, 3);
  const roots = () => {
    const rand = rng(61);
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.28 + rand() * 0.5, len = 1.6 + rand() * 1.6;
      const at = (d: number, y: number) => new THREE.Vector3(Math.sin(a + d * 0.1) * d, y, Math.cos(a + d * 0.1) * d);
      const curve = new THREE.CatmullRomCurve3([at(0.6, 1.1), at(0.9 + len * 0.3, 0.3), at(0.9 + len * 0.65, 0.14 * rand()), at(1 + len, -0.6)]);
      const g = new THREE.TubeGeometry(curve, 18, 1, 8);
      const pos = g.attributes.position, center = new THREE.Vector3(), v = new THREE.Vector3();
      for (let j = 0; j < pos.count; j++) {
        const u = Math.floor(j / 9) / 18;
        curve.getPointAt(u, center);
        v.fromBufferAttribute(pos, j).sub(center).multiplyScalar(0.33 * (1 - u * 0.85)).add(center);
        pos.setXYZ(j, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
      parts.push(part(g, "#4e3828"));
    }
    return mergeGeometries(parts);
  };
  const tiers: THREE.BufferGeometry[] = [];
  const rand = rng(17);
  for (let t = 0; t < 9; t++) {
    const u = t / 8, y = 5.5 + u * 11, R = 5.2 * (1 - u * 0.82);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.28 + t * 0.7 + rand() * 0.3, L = R * (0.75 + rand() * 0.4);
      const at = (d: number, dy: number): [number, number, number] => [Math.cos(a) * d, y + dy, Math.sin(a) * d];
      tiers.push(blade([at(0.2, 0.5), at(L * 0.55, 0.05), at(L, -0.65)], 0.55 * (1 - u * 0.5), "#16301a", "#3f6433", 10, 0.55));
    }
  }
  tiers.push(part(new THREE.ConeGeometry(0.75, 2.6, 12), "#2a4a26", [0, 16.8, 0]));
  return { birch, oak, pine, roots: roots(), needles: mergeGeometries(tiers) };
}

function ForestTrees({ graphics }: { graphics: string }) {
  const quality = graphics === "low" ? 0.18 : graphics === "medium" ? 0.3 : graphics === "ultra" ? 0.8 : 0.5;
  const assets = useMemo(() => {
    const kinds = Object.keys(SPECIES) as TreeKind[];
    return {
      bark: barkMaterial(),
      // по два варианта каждого вида, ближний и дальний уровни детализации
      trees: kinds.flatMap((kind, i) => {
        const l = SPECIES[kind].leaf;
        const leaf = l ? sprigMaterial(LEAF_SHAPE[kind], l[0], l[1]) : null;
        return [0, 1].map((v) => {
          const seed = 100 + i * 10 + v;
          return { kind, v, leaf, near: makeTree(kind, seed, quality), far: makeTree(kind, seed, quality, true) };
        });
      }),
    };
  }, [quality]);
  useEffect(() => () => {
    assets.bark.dispose();
    assets.trees.forEach((t) => { t.leaf?.dispose(); [t.near, t.far].forEach((l) => { l.wood.dispose(); l.leaves?.dispose(); }); });
  }, [assets]);
  useFrame(({ clock }) => { wind.value = clock.elapsedTime; });

  const lists = useMemo(() => {
    const out: Record<string, Place[]> = {};
    const rand = rng(555);
    for (const t of TREES) {
      if (t.hero || MODEL_TREES[t.kind]) continue;
      const tint = ["#ffffff", "#e4f2c4", "#fff0cf", "#cfe6d4"][Math.floor(rand() * 4)];
      (out[t.kind + Math.floor(rand() * 2)] ??= []).push({ x: t.x, y: groundHeight(t.x, t.z), z: t.z, ry: rand() * 6.28, s: t.s, tint });
    }
    return out;
  }, []);
  const far = graphics === "low" ? 110 : 190;
  const lod = graphics === "low" ? 30 : graphics === "medium" ? 40 : graphics === "high" ? 52 : 68;
  return (
    <group>
      {assets.trees.map((t) => {
        const list = lists[t.kind + t.v] ?? [];
        const heavy = graphics === "ultra" || graphics === "high";
        return (
          <group key={t.kind + t.v}>
            <Scatter geo={t.near.wood} mat={assets.bark} list={list} maxDist={lod} shadows={graphics !== "low"} chunk={24} />
            <Scatter geo={t.far.wood} mat={assets.bark} list={list} minDist={lod} maxDist={far} chunk={24} />
            {t.near.leaves && t.leaf && <Scatter geo={t.near.leaves} mat={t.leaf} list={list} maxDist={lod} shadows={heavy} chunk={24} noAO />}
            {t.far.leaves && t.leaf && <Scatter geo={t.far.leaves} mat={t.leaf} list={list} minDist={lod} maxDist={far} chunk={24} noAO />}
          </group>
        );
      })}
    </group>
  );
}

// ── Камни, брёвна, пень: смешаны с землёй ────────────────────────────────
function Solids() {
  const geos = useMemo(() => {
    const rocks = worldRock(0, -400, 0.1, 1); // крупные камни теперь из моделей (Nature)
    const extra: THREE.BufferGeometry[] = [];
    const rand = rng(303);
    // осыпь вокруг крупных камней — плавный переход к траве
    for (const r of ROCKS)
      for (let i = 0; i < 6; i++) {
        const a = rand() * 6.28, d = r.s * (1.05 + rand() * 0.7), s = 0.1 + rand() * 0.22 * r.s;
        extra.push(worldRock(r.x + Math.cos(a) * d, r.z + Math.sin(a) * d, s, i));
      }
    const logs = LOGS.map((l, i) => {
      const g = hollowLogGeometry(l.r, l.len, i + 1);
      g.translate(0, l.r * 0.72, 0);
      g.rotateY(l.rot);
      g.translate(l.x, groundHeight(l.x, l.z), l.z);
      return blendWithGround(g, 0.25);
    });
    const stump = stumpGeometry(STUMP.r, 3.6, 4);
    stump.translate(STUMP.x, groundHeight(STUMP.x, STUMP.z), STUMP.z);
    blendWithGround(stump, 0.55);
    return [rocks, mergeGeometries(extra), mergeGeometries(logs), stump];
  }, []);
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

// ── Пруд: вода, кувшинки, рогоз ──────────────────────────────────────────
function Pond() {
  const level = pondLevel();
  const assets = useMemo(() => {
    const water = new THREE.RingGeometry(0.01, POND.r + 1.6, 96, 30);
    water.rotateX(-Math.PI / 2);
    const pad = new THREE.CircleGeometry(1, 48, 0.35, Math.PI * 2 - 0.35);
    pad.rotateX(-Math.PI / 2);
    pad.deleteAttribute("uv");
    paint(pad, (x, _y, z, _n, c) => {
      const d = Math.hypot(x, z);
      c.set("#3c7d34").lerp(new THREE.Color("#72a842"), d * 0.5 + (Math.sin(Math.atan2(z, x) * 14) > 0.7 ? 0.5 : 0));
    });
    const rand = rng(440);
    const pads: Place[] = [], reeds: Place[] = [];
    for (let i = 0; i < 26; i++) {
      const a = rand() * 6.28, d = Math.sqrt(rand()) * (POND.r - 2);
      pads.push({ x: POND.x + Math.cos(a) * d, y: level + 0.035, z: POND.z + Math.sin(a) * d, ry: rand() * 6.28, s: 0.4 + rand() * 0.8 });
    }
    for (let i = 0; i < 130; i++) {
      const a = rand() * 6.28, d = POND.r - 0.8 + rand() * 2.2;
      const x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d;
      if (Math.abs(a - 4.2) < 0.55) continue; // проход к воде
      reeds.push({ x, y: groundHeight(x, z) - 0.05, z, ry: rand() * 6.28, s: 0.6 + rand() * 0.8 });
    }
    return {
      water, pad, pads, reeds,
      cattail: cattailGeometry(),
      veg: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }),
      wmat: new THREE.MeshPhysicalMaterial({ color: "#2f6678", roughness: 0.05, metalness: 0.15, clearcoat: 1, transparent: true, opacity: 0.84 }),
    };
  }, [level]);
  useFrame((st) => {
    const p = assets.water.attributes.position, n = assets.water.attributes.normal;
    if (Math.hypot(st.camera.position.x - POND.x, st.camera.position.z - POND.z) > 60) return;
    const t = st.clock.elapsedTime;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), a = x * 1.7 + z * 0.6 + t * 1.3, b = z * 2.3 - x * 0.4 - t;
      p.setY(i, Math.sin(a) * 0.012 + Math.sin(b) * 0.01);
      n.setXYZ(i, -Math.cos(a) * 0.05, 1, -Math.cos(b) * 0.05);
    }
    p.needsUpdate = true; n.needsUpdate = true;
  });
  return (
    <group>
      <mesh geometry={assets.water} material={assets.wmat} position={[POND.x, level, POND.z]} receiveShadow />
      <Scatter geo={assets.pad} mat={assets.veg} list={assets.pads} maxDist={70} />
      <Scatter geo={assets.cattail} mat={assets.veg} list={assets.reeds} maxDist={90} shadows />
    </group>
  );
}

/** брошенный людьми пикник — гигантские для крысы вещи */
function Picnic() {
  const x = -40, z = 60;
  const y = groundHeight(x, z);
  const label = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = 128;
    const c = cv.getContext("2d")!;
    c.fillStyle = "#a5362a"; c.fillRect(0, 0, 512, 128);
    c.fillStyle = "#e8d9b0"; c.fillRect(0, 18, 512, 8); c.fillRect(0, 102, 512, 8);
    c.font = "bold 46px serif"; c.textAlign = "center";
    for (const u of [128, 384]) c.fillText("ТОМАТЫ", u, 80);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const bottle = useMemo(() => new THREE.LatheGeometry([[0.001, 0], [0.62, 0], [0.7, 0.15], [0.7, 2.6], [0.62, 3], [0.28, 3.6], [0.24, 4.3], [0.29, 4.35], [0.29, 4.5], [0.2, 4.5]].map(([a, b]) => new THREE.Vector2(a, b)), 40), []);
  const cloth = useMemo(() => {
    const g = new THREE.PlaneGeometry(9, 8, 90, 80);
    g.rotateX(-Math.PI / 2);
    g.translate(x, 0, z);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), pz = p.getZ(i);
      p.setY(i, groundHeight(px, pz) + 0.05 + Math.max(0, fbm2(px * 0.9, pz * 0.9) - 0.55) * 0.5);
      const k = (Math.floor((px + 100) / 0.9) + Math.floor((pz + 100) / 0.9)) % 2;
      c.set(k ? "#b83d36" : "#e6dfce").multiplyScalar(0.85 + fbm2(px * 2, pz * 2) * 0.25);
      c.toArray(col, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={cloth} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      {/* консервная банка на боку */}
      <group position={[x + 2.5, y + 1.05, z - 1]} rotation={[0, 0.6, Math.PI / 2]}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[1.1, 1.1, 2.6, 48, 1, true]} />
          <meshStandardMaterial map={label} roughness={0.5} metalness={0.3} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[1.07, 1.07, 2.6, 48, 1, true]} />
          <meshStandardMaterial color="#77736a" roughness={0.4} metalness={0.85} side={THREE.BackSide} />
        </mesh>
        {[-1.3, -1.15, 1.15, 1.3].map((o) => (
          <mesh key={o} position={[0, o, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.11, 0.045, 10, 56]} />
            <meshStandardMaterial color="#c9c6bc" roughness={0.3} metalness={0.9} />
          </mesh>
        ))}
        <mesh position={[0, -1.29, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.1, 48]} />
          <meshStandardMaterial color="#aaa79e" roughness={0.35} metalness={0.9} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <mesh geometry={bottle} position={[x - 3, y + 0.75, z + 1.5]} rotation={[0, 0, -Math.PI / 2 - 0.08]} castShadow>
        <meshPhysicalMaterial color="#4f9a6a" roughness={0.06} metalness={0} transparent opacity={0.45} clearcoat={1} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* спичечный коробок и спички */}
      <group position={[x - 0.6, y + 0.4, z - 2.8]} rotation={[0, 0.35, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.9, 0.6, 1.25]} />
          <meshStandardMaterial color="#d8b450" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0, 0.64]}>
          <boxGeometry args={[1.9, 0.5, 0.03]} />
          <meshStandardMaterial color="#5a3522" roughness={1} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <group key={i} position={[1.4 + i * 0.25, -0.3, 0.3 - i * 0.45]} rotation={[Math.PI / 2, 0, 0.6 + i * 0.7]}>
            <mesh castShadow>
              <boxGeometry args={[0.09, 1.5, 0.09]} />
              <meshStandardMaterial color="#d9bd85" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.78, 0]} scale={[1, 1.5, 1]}>
              <sphereGeometry args={[0.085, 14, 10]} />
              <meshStandardMaterial color="#9c2a22" roughness={0.6} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

export function Flora({ graphics }: { graphics: string }) {
  return (
    <group>
      <GroundFlora graphics={graphics} />
      <ForestTrees graphics={graphics} />
      <Solids />
      <Pond />
      <Picnic />
    </group>
  );
}

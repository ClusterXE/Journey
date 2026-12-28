// Природа из отсканированных моделей Poly Haven: инстансинг с уровнями детализации
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { TREES, ROCKS, groundHeight, PATHS_CLEAR, pathDistance, streamDistance, type TreeKind } from "./world";
import { WALL } from "./trails";
import { TREE as OLD } from "./blight";
import { cx as gorgeX } from "./gorge";
import { loadGround } from "./gfx/ground";
import { mantelVariants } from "./mantel";
import { SOLIDS } from "./solids";
import { rng } from "./noise";
import { foliage, backLight } from "./gfx/foliageLight";
import { day } from "./DaySky";
import { refs } from "./store";
import { registerRock } from "./climb";

export const MODEL_TREES: Record<TreeKind, number> = { oak: 12, maple: 10, birch: 11, sapling: 4.5, giant: 22, willow: 10, pine: 14, spruce: 12, snag: 8 };
const NAMES = ["tree", "tree_far", "bush", "rocks_a", "rocks_b", "stump", "debris", "flower", "celandine", "grass_a", "grass_b", "grass_c", "moss"] as const;
/** новые наборы: каждая сетка — отдельный вариант */
const EXTRA = ["apples", "apple_bitten", "bolete", "wildshroom", "scattershroom", "redshroom", "spindle", "deadshrub", "poppy", "periwinkle", "everlasting", "xeric",
  "stump_us", "rock_m", "rock_s1", "rock_s2", "root_m", "root_s", "bank_a", "bank_b", "bank_c", "ledge_moss", "ledge_rock", "ledge_root"] as const;
type Name = (typeof NAMES)[number] | (typeof EXTRA)[number] | "mantel";
interface Variant { parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]; h: number; r: number }
type Place = { x: number; z: number; y: number; ry: number; s: number; w?: number };

/** каждый узел модели становится вариантом с опорой в начале координат */
function variants(root: THREE.Object3D, split = false): Variant[] {
  root.updateMatrixWorld(true);
  const list: THREE.Object3D[] = [];
  if (split) root.traverse((o) => { if ((o as THREE.Mesh).isMesh) list.push(o); });
  else list.push(...root.children);
  return list.map((node) => {
    const parts: Variant["parts"] = [], box = new THREE.Box3();
    node.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
      geo.computeBoundingBox();
      box.union(geo.boundingBox!);
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.alphaTest > 0) {
        mat.userData.plant = true;
        mat.alphaTest = 0.18; // тонкие стебли не пропадают вдали
        foliage(mat, !/tree|searsia/.test(mat.name));
      }
      for (const t of [mat.map, mat.normalMap]) if (t) t.anisotropy = 16;
      if (mat.alphaTest > 0) {
      }
      parts.push({ geo, mat });
    });
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const trunk = parts.find((p) => p.mat.name.includes("trunk"));
    if (trunk) {
      const a = trunk.geo.attributes.position;
      let x = 0, z = 0, n = 0;
      for (let i = 0; i < a.count; i++)
        if (a.getY(i) < box.min.y + size.y * 0.08) { x += a.getX(i); z += a.getZ(i); n++; }
      if (n) c.set(x / n, 0, z / n);
    }
    parts.forEach((p) => p.geo.translate(-c.x, -box.min.y, -c.z));
    return { parts, h: size.y || 1, r: Math.max(size.x, size.z) / 2 || 1 };
  });
}

const dummy = new THREE.Object3D();

/** поле копий: вблизи подробная модель, дальше упрощённая, за max ничего */
function Field({ v, far, places, near, max = near, shadows = false, hit = 0, sway = 0 }: { v: Variant[]; far?: Variant[]; places: Place[]; near: number; max?: number; shadows?: boolean; hit?: number; sway?: number }) {
  const levels = useMemo(() => [v, far].filter(Boolean).map((set, level) =>
    set!.map((variant, vi) => {
      const count = Math.max(1, Math.ceil(places.length / set!.length));
      return variant.parts.map((p) => {
        const m = new THREE.InstancedMesh(p.geo, p.mat, count);
        m.count = 0;
        // Матрицы меняются при LOD-перестроении и анимации касания, это не static VBO.
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false;
        m.castShadow = shadows && level === 0;
        m.receiveShadow = true;
        m.userData.vi = vi;
        return m;
      });
    })), [v, far, places, shadows]);
  const last = useRef("");
  const close = useRef<{ q: Place; set: THREE.InstancedMesh[]; slot: number; t: number }[]>([]);
  const uploads = useRef(new Map<THREE.InstancedMesh, { lo: number; hi: number }>());
  useEffect(() => {
    last.current = "";
    return () => levels.flat(2).forEach((m) => m.dispose());
  }, [levels]);
  useFrame(({ clock }) => {
    const p = refs.player, now = clock.elapsedTime, moving = Math.hypot(p.vx, p.vz) > 0.4 || !p.grounded;
    uploads.current.clear();
    for (const c of close.current) {
      const age = now - c.t;
      if (moving && age > 0.5 && Math.hypot(c.q.x - p.x, c.q.z - p.z) < hit * c.q.s + 0.45 && Math.abs(p.y - c.q.y) < 1.5) c.t = now;
      else if (age > 1.6) continue;
      const a = now - c.t, tilt = a < 1.5 ? Math.sin(a * 13) * sway * Math.exp(-a * 3) : 0;
      dummy.position.set(c.q.x, c.q.y, c.q.z);
      dummy.rotation.set(tilt, c.q.ry, tilt * 0.6);
      dummy.scale.set(c.q.s * (c.q.w ?? 1), c.q.s, c.q.s * (c.q.w ?? 1));
      dummy.updateMatrix();
      for (const m of c.set) {
        m.setMatrixAt(c.slot, dummy.matrix);
        const r = uploads.current.get(m);
        if (r) { r.lo = Math.min(r.lo, c.slot); r.hi = Math.max(r.hi, c.slot); }
        else uploads.current.set(m, { lo: c.slot, hi: c.slot });
      }
    }
    // Вместо загрузки всего мирового массива (десятки тысяч матриц) отправляем только
    // затронутый видимый диапазон. WebGLAttributes объединяет его в один bufferSubData.
    for (const [m, r] of uploads.current) {
      const a = m.instanceMatrix;
      a.clearUpdateRanges();
      a.addUpdateRange(r.lo * 16, (r.hi - r.lo + 1) * 16);
      a.needsUpdate = true;
    }
    const key = `${Math.floor(p.x / 6)},${Math.floor(p.z / 6)}`;
    if (key === last.current) return;
    last.current = key;
    close.current = [];
    const o = dummy;
    levels.forEach((set) => set.forEach((ms) => ms.forEach((m) => (m.count = 0))));
    places.forEach((q, i) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      const level = d < near ? 0 : d < max && levels[1] ? 1 : -1;
      if (level < 0) return;
      const set = levels[level];
      o.position.set(q.x, q.y, q.z);
      o.rotation.set(0, q.ry, 0);
      o.scale.set(q.s * (q.w ?? 1), q.s, q.s * (q.w ?? 1));
      o.updateMatrix();
      const ms = set[i % set.length];
      if (sway && level === 0 && d < 10) close.current.push({ q, set: ms, slot: ms[0].count, t: -9 });
      ms.forEach((m) => m.setMatrixAt(m.count++, o.matrix));
    });
    levels.flat(2).forEach((m) => {
      // Полное LOD-перестроение должно заменить частичные ranges, выставленные выше.
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.needsUpdate = true;
    });
  });
  return <>{levels.flat(2).map((m) => <primitive key={m.uuid} object={m} />)}</>;
}

export function Nature({ graphics }: { graphics: string }) {
  const [lib, setLib] = useState<Record<Name, Variant[]> | null>(null);
  useEffect(() => {
    let alive = true;
    const loader = new GLTFLoader();
    const load = (n: string, path: string, split: boolean) => loader.loadAsync(`./assets/${path}.glb`).then((g) => [n, variants(g.scene, split)] as const);
    Promise.all([
      ...NAMES.map((n) => load(n, n, false)),
      ...EXTRA.map((n) => load(n, `q/${n}`, true)),
      new THREE.TextureLoader().loadAsync("./assets/q/mantel.webp").then((t) => ["mantel", mantelVariants(t)] as const),
    ])
      .then((all) => alive && setLib(Object.fromEntries(all) as Record<Name, Variant[]>))
      .catch((e) => console.error("Модели не загрузились", e));
    loadGround();
    return () => { alive = false; };
  }, []);

  const k = graphics === "low" ? 0.25 : graphics === "medium" ? 0.55 : 1;
  const places = useMemo(() => {
    if (!lib) return null;
    const r = rng(909);
    /** высота нормируется по первой модели набора */
    const at = (x: number, z: number, s: number, sink = 0.02): Place => ({ x, z, s, y: groundHeight(x, z) - sink * s, ry: r() * 6.28 });
    const spread = (n: number, name: Name, size: number, onPath = false, cluster = 1) => {
      const out: Place[] = [], unit = size / Math.max(...lib[name].map((v) => v.h)); // по самому высокому варианту
      for (let tries = 0; out.length < n * k && tries < n * 6; tries++) {
        const cx = r() * 146 - 73, cz = r() * 148 - 58;
        for (let i = 0; i < cluster; i++) {
          const x = cx + (r() - 0.5) * cluster * 0.35, z = cz + (r() - 0.5) * cluster * 0.35;
          if (onPath || PATHS_CLEAR(x, z)) out.push(at(x, z, unit * (0.6 + r() * 0.8)));
        }
      }
      return out;
    };
    const tree = lib.tree[0].h;
    const turf = (p: Place) => pathDistance(p.x, p.z) > 1.3 && streamDistance(p.x, p.z) > 2.5;
    /** по ширине: для плоских и лежачих моделей */
    const wide = (n: number, name: Name, width: number, cluster = 1) =>
      spread(n, name, 1, false, cluster).map((p) => ({ ...p, s: (p.s * width * Math.max(...lib[name].map((v) => v.h))) / (2 * Math.max(...lib[name].map((v) => v.r))) }));
    /** у стволов: яблоки, корни, красные грибы */
    const byTrees = (name: Name, every: number, per: number, width: number, near: number) =>
      TREES.filter((t, i) => i % every === 0 && Math.abs(t.x) < 72).flatMap((t) => Array.from({ length: per }, () => {
        const a = r() * 6.28, d = near * (0.6 + r());
        return at(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, (width * (0.6 + r() * 0.7)) / (2 * Math.max(...lib[name].map((v) => v.r))), 0.01);
      })).filter((p) => pathDistance(p.x, p.z) > 1);
    const extra: [Name, Place[], number, number, number][] = [
      // модель, места, дальность, радиус касания (м), раскачивание
      ["apples", byTrees("apples", 9, 3, 0.55, 1.6), 40, 0.35, 0.25],
      ["apple_bitten", byTrees("apple_bitten", 13, 1, 0.5, 2.2), 40, 0.35, 0.25],
      ["redshroom", byTrees("redshroom", 7, 4, 0.55, 1.3), 40, 0.4, 0.2],
      ["root_m", byTrees("root_m", 6, 1, 3, 1), 55, 0, 0],
      ["root_s", byTrees("root_s", 5, 1, 2, 1.2), 45, 0, 0],
      ["bolete", spread(260, "bolete", 0.75, false, 5), 34, 0.35, 0.2],
      ["wildshroom", spread(220, "wildshroom", 0.9, false, 6), 34, 0.35, 0.2],
      ["scattershroom", spread(400, "scattershroom", 0.45, false, 8), 26, 0.3, 0.3],
      ["spindle", spread(260, "spindle", 2.6, false, 3), 48, 0.8, 0.09],
      ["deadshrub", spread(420, "deadshrub", 1.3, false, 4), 36, 0.6, 0.2],
      ["poppy", spread(900, "poppy", 1.5, false, 9), 30, 0.35, 0.4],
      ["periwinkle", spread(900, "periwinkle", 0.65, false, 9), 26, 0.3, 0.4],
      ["everlasting", spread(700, "everlasting", 1, false, 7), 28, 0.35, 0.4],
      ["xeric", spread(900, "xeric", 1.2, false, 6), 30, 0.45, 0.4],
      ["mantel", spread(1600, "mantel", 0.6, false, 9), 24, 0.3, 0.45],
      ["rock_s1", wide(200, "rock_s1", 1, 3), 50, 0, 0],
      ["rock_s2", wide(300, "rock_s2", 0.65, 4), 40, 0.3, 0.15],
      ["ledge_moss", wide(60, "ledge_moss", 2.6), 60, 0, 0],
    ];
    for (const kind of ["bank_a", "bank_b", "bank_c", "ledge_rock", "ledge_root", "rock_m", "stump_us"] as const) {
      const v = lib[kind][0];
      extra.push([kind, SOLIDS.filter((q) => q.kind === kind).map((q) => ({ x: q.x, z: q.z, ry: q.ry, s: q.w / (2 * v.r), y: groundHeight(q.x, q.z) - (v.h * q.w) / (2 * v.r) * 0.12 })), 140, 0, 0]);
    }
    return {
      extra,
      trees: [
        ...TREES.map((t) => at(t.x, t.z, (t.s * MODEL_TREES[t.kind]) / tree)),
        { ...at(OLD.x, OLD.z, 26 / tree), w: 3 }, // древо-прадед
      ],
      // стена леса за краем карты
      ring: Array.from({ length: Math.round(650 * k) }, (_, i) => {
        const side = i % 3;
        const x = side === 2 ? r() * 200 - 100 : (side ? 1 : -1) * (76 + r() * 46), z = side === 2 ? 97 + r() * 44 : r() * 170 - 60;
        return at(x, z, (10 + r() * 12) / tree);
      }),
      walls: WALL.map(([x, z]) => at(x, z, (1.25 + r() * 0.3) / lib.rocks_a[0].r, 0.25)), // то, что не пускает, — камни
      bushes: [...WALL.map(([x, z]) => at(x + r() - 0.5, z + r() - 0.5, (1.2 + r()) / lib.bush[0].h, 0.1)), ...spread(620, "bush", 1.3)],
      gorge: Array.from({ length: Math.round(2200 * k) }, (_, i) => {
        const z = -63 - r() * 76, x = gorgeX(z) + (i % 2 ? 1 : -1) * (1.6 + r() * 3.6);
        return at(x, z, z < -77 && z > -91 ? 0 : (1.1 * (0.6 + r() * 0.5)) / Math.max(...lib.grass_a.map((v) => v.h)));
      }),
      // поворот зависит только от номера: форма валуна (и лазанье по ней) не меняется с графикой
      rocks: ROCKS.map((q, i) => ({ ...at(q.x, q.z, (q.s * 1.15) / lib.rocks_a[0].r, 0.12), ry: i * 2.399 })),
      pebbles: spread(220, "rocks_b", 0.45, false, 3),
      stumps: spread(80, "stump", 0.9),
      debris: spread(350, "debris", (0.8 * lib.debris[0].h) / (2 * lib.debris[0].r), true),
      flower: spread(800, "flower", 0.6, false, 4),
      celandine: spread(2200, "celandine", 0.45, false, 6),
      grass_a: spread(38000, "grass_a", 2.0, true, 8).filter(turf),
      grass_b: spread(14000, "grass_b", 1.4, true, 5).filter(turf),
      grass_c: spread(7500, "grass_c", 0.22, true, 8),
      moss: spread(3500, "moss", 0.25, false, 10),
    };
  }, [lib, k]);

  useEffect(() => {
    if (!lib || !places) return;
    const o = new THREE.Object3D();
    places.rocks.forEach((q, i) => {
      o.position.set(q.x, q.y, q.z);
      o.rotation.set(0, q.ry, 0);
      o.scale.setScalar(q.s);
      o.updateMatrix();
      registerRock(i, lib.rocks_a[i % lib.rocks_a.length].parts.map((p) => p.geo), o.matrix);
    });
  }, [lib, places]);

  useFrame(() => backLight.uBackColor.value.copy(day.color).multiplyScalar(refs.player.underground ? 0 : day.light));
  if (!lib || !places) return null;
  const sh = graphics === "high" || graphics === "ultra";
  const fine = graphics === "ultra"; // тени от цветов, камешков и высокой травы
  return (
    <group>
      <Field v={lib.tree} far={lib.tree_far} places={places.trees} near={22 * k + 6} max={graphics === "low" ? 90 : 170} shadows={sh} hit={0.04} sway={0.012} />
      <Field v={lib.tree_far} places={places.ring} near={200} />
      <Field v={lib.rocks_a} places={places.rocks} near={140} shadows={sh} hit={1} sway={0.025} />
      <Field v={lib.rocks_a} places={places.walls} near={60} hit={1} sway={0.025} />
      <Field v={lib.bush} places={places.bushes} near={50} shadows={sh} hit={0.7} sway={0.22} />
      <Field v={lib.rocks_b} places={places.pebbles} shadows={fine} near={45} hit={0.4} sway={0.18} />
      <Field v={lib.stump} places={places.stumps} near={50} shadows={sh} hit={0.6} sway={0.06} />
      <Field v={lib.debris} places={places.debris} near={20} hit={0.2} sway={0.5} />
      <Field v={lib.flower} places={places.flower} shadows={fine} near={28} hit={0.4} sway={0.4} />
      <Field v={lib.celandine} places={places.celandine} shadows={fine} near={24} hit={0.25} sway={0.45} />
      <Field v={lib.grass_a} places={places.grass_a} near={20} hit={0.25} sway={0.5} />
      <Field v={lib.grass_a} places={places.gorge} near={30} hit={0.25} sway={0.5} />
      <Field v={lib.grass_b} places={places.grass_b} shadows={fine} near={26} hit={0.25} sway={0.5} />
      <Field v={lib.grass_c} places={places.grass_c} near={16} hit={0.15} sway={0.5} />
      {places.extra.map(([name, list, near, , sway]) => (
        <Field key={name} v={lib[name]} places={list} near={name.startsWith("bank") || name.startsWith("ledge") || name === "rock_m" ? near : near * (0.5 + k * 0.5)}
          shadows={sh && near > 34} hit={sway ? Math.max(...lib[name].map((v) => v.r)) * 0.6 : 0} sway={sway} />
      ))}
      <Field v={lib.moss} places={places.moss} near={14} hit={0.15} sway={0.4} />
    </group>
  );
}

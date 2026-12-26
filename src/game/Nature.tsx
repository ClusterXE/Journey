// Природа из отсканированных моделей Poly Haven: инстансинг с уровнями детализации
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { TREES, ROCKS, groundHeight, PATHS_CLEAR, type TreeKind } from "./world";
import { WALL, trailDist } from "./trails";
import { photo } from "./gfx/materials";
import { rng } from "./noise";
import { refs } from "./store";

export const MODEL_TREES: Partial<Record<TreeKind, number>> = { oak: 12, maple: 10, birch: 11, sapling: 4.5, giant: 22, willow: 10 };
const NAMES = ["tree", "tree_far", "bush", "rocks_a", "rocks_b", "stump", "debris", "flower", "celandine", "grass_a", "grass_b", "grass_c", "moss"] as const;
type Name = (typeof NAMES)[number];
interface Variant { parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]; h: number; r: number }
type Place = { x: number; z: number; y: number; ry: number; s: number };

/** каждый узел модели становится вариантом с опорой в начале координат */
function variants(root: THREE.Object3D): Variant[] {
  root.updateMatrixWorld(true);
  return root.children.map((node) => {
    const parts: Variant["parts"] = [], box = new THREE.Box3();
    node.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
      geo.computeBoundingBox();
      box.union(geo.boundingBox!);
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.alphaTest > 0) mat.userData.plant = true;
      parts.push({ geo, mat });
    });
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    parts.forEach((p) => p.geo.translate(-c.x, -box.min.y, -c.z));
    return { parts, h: size.y || 1, r: Math.max(size.x, size.z) / 2 || 1 };
  });
}

/** поле копий: вблизи подробная модель, дальше упрощённая, за max ничего */
function Field({ v, far, places, near, max = near, shadows = false }: { v: Variant[]; far?: Variant[]; places: Place[]; near: number; max?: number; shadows?: boolean }) {
  const levels = useMemo(() => [v, far].filter(Boolean).map((set, level) =>
    set!.map((variant, vi) => {
      const count = Math.max(1, Math.ceil(places.length / set!.length));
      return variant.parts.map((p) => {
        const m = new THREE.InstancedMesh(p.geo, p.mat, count);
        m.count = 0;
        m.frustumCulled = false;
        m.castShadow = shadows && level === 0;
        m.receiveShadow = true;
        m.userData.vi = vi;
        return m;
      });
    })), [v, far, places, shadows]);
  const last = useRef("");
  useEffect(() => {
    last.current = "";
    return () => levels.flat(2).forEach((m) => m.dispose());
  }, [levels]);
  useFrame(() => {
    const p = refs.player, key = `${Math.floor(p.x / 6)},${Math.floor(p.z / 6)}`;
    if (key === last.current) return;
    last.current = key;
    const o = new THREE.Object3D();
    levels.forEach((set) => set.forEach((ms) => ms.forEach((m) => (m.count = 0))));
    places.forEach((q, i) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      const level = d < near ? 0 : d < max && levels[1] ? 1 : -1;
      if (level < 0) return;
      const set = levels[level];
      o.position.set(q.x, q.y, q.z);
      o.rotation.y = q.ry;
      o.scale.setScalar(q.s);
      o.updateMatrix();
      set[i % set.length].forEach((m) => m.setMatrixAt(m.count++, o.matrix));
    });
    levels.flat(2).forEach((m) => (m.instanceMatrix.needsUpdate = true));
  });
  return <>{levels.flat(2).map((m) => <primitive key={m.uuid} object={m} />)}</>;
}

export function Nature({ graphics }: { graphics: string }) {
  const [lib, setLib] = useState<Record<Name, Variant[]> | null>(null);
  useEffect(() => {
    let alive = true;
    const loader = new GLTFLoader();
    Promise.all(NAMES.map((n) => loader.loadAsync(`./assets/${n}.glb`).then((g) => [n, variants(g.scene)] as const)))
      .then((all) => alive && setLib(Object.fromEntries(all) as Record<Name, Variant[]>))
      .catch((e) => console.error("Модели не загрузились", e));
    const tex = new THREE.TextureLoader();
    for (const [key, file] of [["uPhMud", "mud"], ["uPhLeaf", "leaves"]] as const)
      tex.load(`./assets/${file}.webp`, (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        photo[key].value = t;
        if (photo.uPhMud.value && photo.uPhLeaf.value) photo.uPhOn.value = 1;
      });
    return () => { alive = false; };
  }, []);

  const k = graphics === "low" ? 0.25 : graphics === "medium" ? 0.55 : 1;
  const places = useMemo(() => {
    if (!lib) return null;
    const r = rng(909);
    /** высота нормируется по первой модели набора */
    const at = (x: number, z: number, s: number, sink = 0.02): Place => ({ x, z, s, y: groundHeight(x, z) - sink * s, ry: r() * 6.28 });
    const spread = (n: number, name: Name, size: number, onPath = false, cluster = 1) => {
      const out: Place[] = [], unit = size / lib[name][0].h;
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
    return {
      trees: TREES.filter((t) => !t.hero && MODEL_TREES[t.kind]).map((t) => at(t.x, t.z, (t.s * MODEL_TREES[t.kind]!) / tree)),
      walls: [...WALL.map(([x, z]) => at(x, z, (1.8 + r()) / lib.bush[0].h, 0.1)), ...spread(350, "bush", 1.3).filter((p) => trailDist(p.x, p.z) > 3.5)],
      rocks: ROCKS.map((q) => at(q.x, q.z, (q.s * 1.15) / lib.rocks_a[0].r, 0.12)),
      pebbles: spread(220, "rocks_b", 0.35, false, 3),
      stumps: spread(45, "stump", 0.5),
      debris: spread(400, "debris", 0.16, true),
      flower: spread(320, "flower", 0.45, false, 4),
      celandine: spread(900, "celandine", 0.32, false, 6),
      grass_a: spread(5200, "grass_a", 0.5, false, 8),
      grass_b: spread(1600, "grass_b", 0.6, false, 5),
      grass_c: spread(2600, "grass_c", 0.09, true, 8),
      moss: spread(1500, "moss", 0.12, false, 10),
    };
  }, [lib, k]);

  if (!lib || !places) return null;
  const sh = graphics === "high" || graphics === "ultra";
  return (
    <group>
      <Field v={lib.tree} far={lib.tree_far} places={places.trees} near={26 * k + 6} max={graphics === "low" ? 90 : 170} shadows={sh} />
      <Field v={lib.bush} places={places.walls} near={55} shadows={sh} />
      <Field v={lib.rocks_a} places={places.rocks} near={140} shadows={sh} />
      <Field v={lib.rocks_b} places={places.pebbles} near={45} />
      <Field v={lib.stump} places={places.stumps} near={50} shadows={sh} />
      <Field v={lib.debris} places={places.debris} near={20} />
      <Field v={lib.flower} places={places.flower} near={28} />
      <Field v={lib.celandine} places={places.celandine} near={24} />
      <Field v={lib.grass_a} places={places.grass_a} near={26} />
      <Field v={lib.grass_b} places={places.grass_b} near={30} />
      <Field v={lib.grass_c} places={places.grass_c} near={16} />
      <Field v={lib.moss} places={places.moss} near={14} />
    </group>
  );
}

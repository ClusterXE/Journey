// Растительность и камни новых уголков рельефа
import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { groundHeight } from "./world";
import { Scatter, type Place } from "./Flora";
import { rng } from "./noise";
import { sprigCluster, sprigMaterial } from "./gfx/foliageTextures";

/** густые лиственные кусты из карточек-веточек */
function Shrubs({ x, z, r, n, seed }: { x: number; z: number; r: number; n: number; seed: number }) {
  const geo = useMemo(() => sprigCluster(seed, 30, 0.85, 0.75), [seed]);
  const mat = useMemo(() => sprigMaterial("broad", "#22421a", "#77a238"), []);
  const list = useMemo<Place[]>(() => {
    const rand = rng(seed);
    return Array.from({ length: n }, () => {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r, s = 0.55 + rand() * 0.7;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      return { x: px, y: groundHeight(px, pz) + s * 0.45, z: pz, ry: rand() * 6, s };
    });
  }, [x, z, r, n, seed]);
  return <Scatter geo={geo} mat={mat} list={list} maxDist={90} shadows noAO />;
}

function Patch({ x, z, r, n, size, lift, seed, color, children }: { x: number; z: number; r: number; n: number; size: number; lift: number; seed: number; color: string; children: ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!, o = new THREE.Object3D(), rand = rng(seed);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, s = size * (0.5 + rand());
      o.position.set(px, groundHeight(px, pz) + lift * s, pz);
      o.rotation.set((rand() - 0.5) * 0.25, rand() * 6, (rand() - 0.5) * 0.25);
      o.scale.setScalar(s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [x, z, r, n, size, lift, seed]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, n]} castShadow receiveShadow>
      {children}
      <meshStandardMaterial color={color} roughness={0.9} />
    </instancedMesh>
  );
}

export function Biomes({ graphics }: { graphics: string }) {
  const k = graphics === "low" ? 0.4 : graphics === "medium" ? 0.7 : 1;
  const c = (n: number) => Math.round(n * k);
  return (
    <group>
      {/* «хлебные крошки»: светлые цветы ведут по главной тропе */}
      {[24, 14, 4, -8, -30, -44, -58, -72].map((z, i) => <Patch key={z} x={i % 2 ? 2 : -2} z={z} r={0.8} n={7} size={0.8} lift={0.3} seed={50 + i} color="#ffe9a0"><icosahedronGeometry args={[0.13, 0]} /></Patch>)}
      {/* подлесок: кусты, папоротник, валежник, мухоморы */}
      {Array.from({ length: 22 }, (_, i) => {
        const x = ((i * 47) % 130) - 65 + (i % 3) * 3, z = ((i * 71) % 135) - 55;
        if (Math.abs(x) < 9) return null;
        return (
          <group key={"u" + i}>
            {i % 3 === 0 && <Shrubs x={x} z={z} r={4} n={c(16)} seed={100 + i} />}
            {i % 3 === 1 && <Patch x={x} z={z} r={5} n={c(60)} size={1.1} lift={0.45} seed={100 + i} color="#5d8a34"><coneGeometry args={[0.35, 1, 5, 1, true]} /></Patch>}
            {i % 3 === 2 && <Patch x={x} z={z} r={4} n={c(12)} size={0.9} lift={0.3} seed={100 + i} color="#b4472f"><sphereGeometry args={[0.28, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /></Patch>}
            <Patch x={x + 3} z={z - 2} r={4} n={c(10)} size={1} lift={0.08} seed={200 + i} color="#6b4a30"><boxGeometry args={[1.4, 0.09, 0.1]} /></Patch>
          </group>
        );
      })}
      {/* топь: камыш и рогоз */}
      <Patch x={58} z={68} r={11} n={c(260)} size={1.6} lift={0.5} seed={11} color="#6f8a3a"><cylinderGeometry args={[0.015, 0.04, 1, 5]} /></Patch>
      <Patch x={58} z={68} r={10} n={c(60)} size={1.6} lift={0.95} seed={12} color="#5a3b22"><capsuleGeometry args={[0.05, 0.16, 3, 8]} /></Patch>
      {/* овраг: грибы */}
      <Patch x={52} z={-12} r={8} n={c(50)} size={1.1} lift={0.3} seed={21} color="#e6dcc3"><cylinderGeometry args={[0.07, 0.1, 0.6, 8]} /></Patch>
      <Patch x={52} z={-12} r={8} n={c(50)} size={1.1} lift={0.55} seed={21} color="#b4472f"><sphereGeometry args={[0.28, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></Patch>
      {/* скальное плато */}
      <Patch x={-60} z={-18} r={13} n={c(45)} size={0.9} lift={0.2} seed={31} color="#87857c"><dodecahedronGeometry args={[0.8]} /></Patch>
      {/* цветущая гряда */}
      <Patch x={-58} z={74} r={13} n={c(220)} size={0.7} lift={0.6} seed={41} color="#d9b8ee"><icosahedronGeometry args={[0.13, 0]} /></Patch>
      <Patch x={-58} z={74} r={13} n={c(220)} size={0.7} lift={0.3} seed={41} color="#4f7a32"><cylinderGeometry args={[0.012, 0.02, 0.6, 4]} /></Patch>
    </group>
  );
}

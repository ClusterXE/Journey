// Анимации действий и плавания, удочка в лапах и разное убранство залов
import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CHAMBERS, LAKE, caveFloor, cavePlan } from "../cave";
import { POND } from "../world";
import { rng } from "../noise";
import { refs, useGame } from "../store";
import { playSplash } from "../audio";
import { HOLES } from "./burrows";

export function Actions() {
  const fx = useRef<THREE.Group>(null), rod = useRef<THREE.Group>(null);
  useFrame(({ clock }, raw) => {
    const p = refs.player, t = clock.elapsedTime, dt = Math.min(raw, 0.05);
    if (p.crawl) { if (p.actT > 0) p.actT -= dt; if (fx.current) fx.current.visible = false; return; }
    const water = p.underground ? Math.hypot(p.x - LAKE.x, p.z - LAKE.z) < LAKE.r - 0.6 : Math.hypot(p.x - POND.x, p.z - POND.z) < POND.r - 1;
    const swim = water && p.grounded && p.actT <= 0;
    if (swim && !p.swim) playSplash();
    p.swim = swim;
    let tilt = 0, sink = 0;
    const fishingNow = useGame.getState().panel === "fishing";
    if (p.actT > 0) {
      p.actT -= dt;
      if (p.act === "drink") { tilt = 0.75 + Math.sin(t * 7) * 0.08; sink = 0.08; }   // наклоняется и лакает
      else if (p.act === "eat") tilt = -0.2 + Math.sin(t * 11) * 0.06;
      else if (p.act === "bathe") { sink = 0.38 + Math.sin(t * 2) * 0.04; tilt = -0.35 + Math.sin(t * 0.9) * 0.12; p.yaw += Math.sin(t * 0.7) * dt * 0.8; }
      else if (p.act === "rest") { tilt = -0.6; sink = 0.12 + Math.sin(t * 1.4) * 0.015; }
    } else if (swim) {
      // плывёт: тело почти горизонтально, гребки и покачивание
      tilt = 1.05 + Math.sin(t * (p.speed > 0.3 ? 9 : 2.5)) * 0.1;
      sink = (p.underground ? 0.02 : 0.28) + Math.sin(t * 3) * 0.04;
    }
    p.tilt = THREE.MathUtils.damp(p.tilt, tilt, 8, dt);
    p.sink = THREE.MathUtils.damp(p.sink, sink, 8, dt);
    if (fx.current) {
      fx.current.visible = swim || p.act === "bathe" && p.actT > 0 || p.act === "drink" && p.actT > 0;
      fx.current.position.set(p.x, p.y + 0.16, p.z);
      fx.current.children.forEach((c, i) => { const u = (t * 0.8 + i / 3) % 1; c.scale.setScalar(0.3 + u * 1.4); ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.4 * (1 - u); });
    }
    if (rod.current) {
      rod.current.visible = fishingNow;
      rod.current.position.set(p.x + Math.sin(p.yaw) * 0.4, p.y + 0.6, p.z + Math.cos(p.yaw) * 0.4);
      rod.current.rotation.set(0, p.yaw, 0);
      rod.current.children[0].rotation.x = 0.9 + Math.sin(t * 1.5) * 0.06;
    }
  });
  return (
    <group>
      <group ref={fx}>{[0, 1, 2].map((i) => <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} userData={{ noAO: true }}><ringGeometry args={[0.55, 0.62, 24]} /><meshBasicMaterial color="#d8f4ff" transparent depthWrite={false} /></mesh>)}</group>
      <group ref={rod} visible={false}>
        <group><mesh position={[0, 0.8, 0]}><cylinderGeometry args={[0.015, 0.035, 1.7, 6]} /><meshStandardMaterial color="#8a6a3c" /></mesh></group>
        <mesh position={[0, 0.35, 1.35]}><cylinderGeometry args={[0.004, 0.004, 1.5, 3]} /><meshBasicMaterial color="#e8e8e8" /></mesh>
        <mesh position={[0, -0.42, 1.35]}><sphereGeometry args={[0.07, 8, 6]} /><meshStandardMaterial color="#d9483b" /></mesh>
      </group>
    </group>
  );
}

/** у каждого зала своя фактура: сталактиты, друзы, грибные гроздья, мох */
const THEMES: Record<string, [ceil: string, wall: string, glow: number]> = {
  home: ["#7a5a3c", "#c98a4a", 0.1], mushroom: ["#4a6a5a", "#7affc0", 0.8], forest: ["#4a5a30", "#8ac050", 0.2], lake: ["#3a5668", "#6ad0ff", 0.6],
  roots: ["#5a4028", "#a87a48", 0], crystal: ["#6a5a9a", "#d0a0ff", 1], market: ["#7a5236", "#ffb050", 0.6], quarry: ["#77726a", "#8fc4ff", 0.5],
  tavern: ["#6a3c26", "#ff7a3a", 0.5], pools: ["#3f6e68", "#60e0c8", 0.5], glow: ["#3c5a34", "#d8ff70", 0.9], echo: ["#4a4468", "#a890ff", 0.7], ice: ["#9ac0d8", "#dff4ff", 0.6],
};

function Cluster({ kind }: { kind: "ceil" | "wall" }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const list = CHAMBERS.filter((c) => THEMES[c.id]), N = 42;
  useLayoutEffect(() => {
    const m = ref.current!, o = new THREE.Object3D(), col = new THREE.Color(), r = rng(kind === "ceil" ? 61 : 62);
    list.forEach((c, ci) => {
      let cx = c.x, cz = c.z;
      for (let i = 0; i < N; i++) {
        if (i % 6 === 0) { // новое гнездо у стены
          const a = r() * 6.28; let d = c.r * 0.5;
          while (d < c.r + 2 && cavePlan(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d).d < -0.9) d += 0.25;
          cx = c.x + Math.cos(a) * d; cz = c.z + Math.sin(a) * d;
        }
        const x = cx + (r() - 0.5) * 1.3, z = cz + (r() - 0.5) * 1.3, s = 0.25 + r() * r() * 1.1;
        const up = kind === "ceil";
        o.position.set(x, caveFloor(x, z) + (up ? c.h * 0.82 - s * 0.4 : s * 0.25), z);
        o.rotation.set((up ? Math.PI : 0) + (r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5);
        const atHole = HOLES.some((h) => Math.hypot(x - h.x, z - h.z) < 2.6); // не загораживать лаз
        o.scale.set(s * 0.45, s, s * 0.45).multiplyScalar(atHole ? 0 : 1);
        o.updateMatrix();
        m.setMatrixAt(ci * N + i, o.matrix);
        m.setColorAt(ci * N + i, col.set(THEMES[c.id][up ? 0 : 1]).multiplyScalar(0.7 + r() * 0.5));
      }
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [kind]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, list.length * N]} frustumCulled={false}>
      {kind === "ceil" ? <coneGeometry args={[0.55, 1.8, 7]} /> : <octahedronGeometry args={[0.7]} />}
      <meshStandardMaterial roughness={0.45} flatShading emissive="#ffffff" emissiveIntensity={kind === "wall" ? 0.06 : 0} />
    </instancedMesh>
  );
}
export const Variety = () => <><Cluster kind="ceil" /><Cluster kind="wall" /></>;

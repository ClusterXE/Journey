// Физика действий (плавание, погружение), брызги, пар, рыбалка — и разное убранство залов
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CHAMBERS, LAKE, caveFloor, cavePlan } from "../cave";
import { rng } from "../noise";
import { FxPoints } from "../gfx/particles";
import { refs, useGame } from "../store";
import { playSplash } from "../audio";
import { HOLES } from "./burrows";
import { burst, fishing, rodTip, sparks, tickFishing } from "../anim/state";
import { FISH_SEAT, pierFloor, waterDepth, waterLevel } from "../water";

const MAX_SPARKS = 160;
const tint = new THREE.Color();

/** брызги, крошки камня и искорки — один общий набор частиц */
function Sparks() {
  const ref = useRef<THREE.Points>(null);
  const data = useMemo(() => [new Float32Array(MAX_SPARKS * 3), new Float32Array(MAX_SPARKS * 3)] as const, []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), g = ref.current!.geometry;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt; s.vy -= s.g * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    sparks.forEach((s, i) => {
      data[0].set([s.x, s.y, s.z], i * 3);
      tint.set(s.color).toArray(data[1], i * 3);
    });
    g.setDrawRange(0, sparks.length);
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
  });
  return (
    <FxPoints ref={ref} kind="drop" size={0.07} vertexColors opacity={0.9} frustumCulled={false} userData={{ noAO: true }}
      fallback={<pointsMaterial size={0.07} vertexColors transparent opacity={0.9} depthWrite={false} />}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data[0], 3]} />
        <bufferAttribute attach="attributes-color" args={[data[1], 3]} />
      </bufferGeometry>
    </FxPoints>
  );
}

export function Actions() {
  const fx = useRef<THREE.Group>(null), steam = useRef<THREE.Group>(null);
  const bobber = useRef<THREE.Mesh>(null), fish = useRef<THREE.Group>(null);
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#e8eef2", transparent: true, opacity: 0.8 }));
    l.frustumCulled = false; l.visible = false;
    return l;
  }, []);
  const st = useRef({ drip: 0, fishing: false });

  useFrame(({ clock }, raw) => {
    const p = refs.player, t = clock.elapsedTime, dt = Math.min(raw, 0.05), g = useGame.getState(), s = st.current;
    const fishingNow = g.panel === "fishing";
    if (fishingNow && !s.fishing) {
      // садимся на берегу лицом к воде
      p.x = FISH_SEAT.x; p.z = FISH_SEAT.z; p.y = pierFloor(p.x, p.z);
      p.vx = p.vz = p.speed = 0;
      p.yaw = Math.atan2(LAKE.x - p.x, LAKE.z - p.z);
    }
    s.fishing = fishingNow;
    if (fishingNow) tickFishing(dt);

    if (p.crawl) {
      if (p.actT > 0) p.actT -= dt;
      if (fx.current) fx.current.visible = false;
      if (steam.current) steam.current.visible = false;
      line.visible = false;
      return;
    }
    const depth = waterDepth(p.x, p.z, p.underground);
    const swim = g.phase === "playing" && !fishingNow && !p.climb && p.actT <= 0 && p.rollT <= 0 && p.y < waterLevel(p.underground) && depth > (p.swim ? 0.26 : 0.32);
    if (swim && !p.swim) { playSplash(); burst(p.x, waterLevel(p.underground), p.z, "#d8f4ff", 22, 1.8); }
    p.swim = swim;

    let tilt = 0, sink = 0;
    const bathing = p.actT > 0 && p.act === "bathe", drinking = p.actT > 0 && p.act === "drink";
    if (p.actT > 0) {
      p.actT -= dt;
      if (bathing) sink = 0.1 + Math.sin(t * 2) * 0.025;
    } else if (swim) {
      // пруд или озеро: на ходу тело почти горизонтально, на месте — держится «столбиком»
      tilt = p.speed > 0.4 ? 1.25 : 0.45;
      sink = 0.57 - depth + Math.sin(t * (p.speed > 0.4 ? 6 : 2.4)) * 0.025;
    }
    p.tilt = THREE.MathUtils.damp(p.tilt, tilt, 6, dt);
    p.sink = THREE.MathUtils.damp(p.sink, sink, 8, dt);

    s.drip -= dt;
    if (s.drip <= 0) {
      s.drip = 0.16;
      const fwdX = Math.sin(p.yaw), fwdZ = Math.cos(p.yaw);
      if (swim && p.speed > 0.4) burst(p.x + fwdX * 0.35, waterLevel(p.underground), p.z + fwdZ * 0.35, "#e4f8ff", 3, 0.9);
      else if (bathing && (8 - p.actT) % 4.4 > 2.2 && (8 - p.actT) % 4.4 < 4.1) burst(p.x, p.y + 0.9, p.z, "#bff4ee", 4, 1);
      else if (drinking) burst(p.x + fwdX * 0.45, p.y + 0.12, p.z + fwdZ * 0.45, "#bfe8ff", 2, 0.5);
    }

    if (fx.current) {
      fx.current.visible = swim || bathing || drinking;
      const ahead = drinking ? 0.55 : 0;
      fx.current.position.set(p.x + Math.sin(p.yaw) * ahead, swim ? waterLevel(p.underground) + 0.015 : p.y + 0.14, p.z + Math.cos(p.yaw) * ahead);
      fx.current.children.forEach((c, i) => {
        const u = (t * (p.speed > 0.4 ? 1.3 : 0.6) + i / 3) % 1;
        c.scale.setScalar((drinking ? 0.15 : 0.45) + u * (drinking ? 0.6 : 1.2));
        ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - u);
      });
    }
    if (steam.current) {
      steam.current.visible = bathing;
      steam.current.position.set(p.x, p.y, p.z);
      steam.current.children.forEach((c, i) => {
        const u = (t * 0.35 + i / 7) % 1;
        c.position.set(Math.sin(i * 2.4) * 0.6, 0.2 + u * 1.5, Math.cos(i * 2.4) * 0.6);
        c.scale.setScalar(0.3 + u * 0.7);
        ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.16 * Math.sin(u * Math.PI);
      });
    }

    // ── рыбалка: поплавок, леска, улов ──
    const b = bobber.current!, f = fish.current!;
    const phase = fishing.phase, ft = fishing.t, level = waterLevel(true);
    b.visible = line.visible = fishingNow && phase !== "win";
    f.visible = fishingNow && (phase === "win" || (phase === "pull" && fishing.then === "win"));
    if (!fishingNow) return;
    const wx = p.x + Math.sin(p.yaw) * 2.1, wz = p.z + Math.cos(p.yaw) * 2.1;
    const hang = [rodTip.x, rodTip.y - 0.35, rodTip.z] as const;
    if (phase === "wait" || phase === "bite") {
      const dip = phase === "bite" ? -0.05 - Math.abs(Math.sin(t * 13)) * 0.08 : Math.sin(t * 2.4) * 0.015;
      b.position.set(wx, level + 0.05 + dip, wz);
      if (phase === "bite" && Math.random() < dt * 9) burst(wx, level + 0.03, wz, "#e4f8ff", 5, 0.8);
    } else if (phase === "cast") {
      const u = THREE.MathUtils.clamp((ft - 0.42) / 0.36, 0, 1);
      b.position.set(...hang).lerp(tint0.set(wx, level + 0.05, wz), u);
      b.position.y += Math.sin(u * Math.PI) * 0.8;
    } else if (phase === "pull") {
      const u = THREE.MathUtils.clamp(ft / 0.55, 0, 1);
      b.position.set(wx, level, wz).lerp(tint0.set(...hang), u);
      b.position.y += Math.sin(u * Math.PI) * 0.9;
      if (ft < 0.08) burst(wx, level, wz, "#e4f8ff", 8, 1.5);
    } else b.position.set(...hang);
    if (f.visible) {
      if (phase === "win") f.position.set(p.x + Math.cos(p.yaw) * 0.2, p.y + 1.45 + Math.abs(Math.sin(ft * 8)) * 0.06, p.z - Math.sin(p.yaw) * 0.2);
      else f.position.copy(b.position).y -= 0.12;
      f.rotation.set(0, p.yaw + Math.PI / 2 + Math.sin(t * 18) * 0.35, Math.sin(t * 15) * 0.4);
    }
    const pos = line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, rodTip.x, rodTip.y, rodTip.z);
    pos.setXYZ(1, b.position.x, b.position.y, b.position.z);
    pos.needsUpdate = true;
  });

  return (
    <group>
      <Sparks />
      <group ref={fx}>{[0, 1, 2].map((i) => <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} userData={{ noAO: true }}><ringGeometry args={[0.55, 0.62, 28]} /><meshBasicMaterial color="#d8f4ff" transparent depthWrite={false} /></mesh>)}</group>
      <group ref={steam} visible={false}>{Array.from({ length: 7 }, (_, i) => <mesh key={i} userData={{ noAO: true }}><sphereGeometry args={[0.28, 8, 6]} /><meshBasicMaterial color="#e6f8f6" transparent opacity={0} depthWrite={false} /></mesh>)}</group>
      <primitive object={line} />
      <mesh ref={bobber} visible={false}><sphereGeometry args={[0.06, 10, 8]} /><meshStandardMaterial color="#d9483b" emissive="#5a140c" /></mesh>
      <group ref={fish} visible={false}>
        <mesh scale={[0.2, 0.09, 0.055]}><sphereGeometry args={[1, 14, 10]} /><meshStandardMaterial color="#9fc4d4" metalness={0.5} roughness={0.3} /></mesh>
        <mesh position={[-0.22, 0, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[1, 1, 0.3]}><coneGeometry args={[0.08, 0.11, 4]} /><meshStandardMaterial color="#6f98aa" /></mesh>
        <mesh position={[0.13, 0.025, 0.045]}><sphereGeometry args={[0.015, 6, 6]} /><meshBasicMaterial color="#101418" /></mesh>
      </group>
    </group>
  );
}
const tint0 = new THREE.Vector3();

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

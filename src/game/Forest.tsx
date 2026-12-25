// Густой многоярусный лес: папоротники, поляны, грибные круги, лучи света, листопад, грибы-батуты
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { fernGeometry, daisyGeometry, bellflowerGeometry, mushroomGeometry } from "./gfx/geometry";
import { groundHeight, pathDistance, streamDistance } from "./world";
import { rng } from "./noise";
import { refs } from "./store";
import { playJump } from "./audio";
import { dotTexture } from "./Foliage";

function Groves({ geo, groups, per, spread, size, seed }: { geo: THREE.BufferGeometry; groups: number; per: number; spread: number; size: number; seed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!, o = new THREE.Object3D(), rand = rng(seed);
    let cx = 0, cz = 0;
    for (let i = 0; i < groups * per; i++) {
      if (i % per === 0) { cx = rand() * 140 - 70; cz = rand() * 140 - 56; }
      const a = rand() * 6.28, d = Math.sqrt(rand()) * spread;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const free = pathDistance(x, z) > 2 && streamDistance(x, z) > 2.5;
      o.position.set(x, groundHeight(x, z) - 0.03, z);
      o.rotation.set(0, a * 3, 0);
      o.scale.setScalar(free ? size * (0.5 + rand()) : 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [geo, groups, per, spread, size, seed]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, groups * per]} receiveShadow>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.85} />
    </instancedMesh>
  );
}

const BOUNCE: [number, number][] = [[7, 16], [-18, 36], [-32, -6], [26, -34], [38, 30], [-44, 34]];

function Drift({ n, color, size, fall }: { n: number; color: string; size: number; fall: number }) {
  const ref = useRef<THREE.Points>(null);
  const base = useMemo(() => {
    const r = rng(n);
    return new Float32Array(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? r() * 6 : r() * 40 - 20)));
  }, [n]);
  const pos = useMemo(() => base.slice(), [base]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, p = refs.player;
    const wrap = (v: number, c: number) => c + ((((v - c) % 40) + 60) % 40) - 20;
    for (let i = 0; i < n; i++) {
      const x = wrap(base[i * 3] + Math.sin(t * 0.5 + i) * 1.2, p.x), z = wrap(base[i * 3 + 2] + Math.cos(t * 0.4 + i), p.z);
      pos.set([x, groundHeight(x, z) + ((((base[i * 3 + 1] - t * fall) % 6) + 6) % 6) + 0.2, z], i * 3);
    }
    if (ref.current) ref.current.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
      <pointsMaterial color={color} size={size} map={dotTexture()} transparent depthWrite={false} />
    </points>
  );
}

export function Forest({ graphics }: { graphics: string }) {
  const k = graphics === "low" ? 0.35 : graphics === "medium" ? 0.65 : 1;
  const g = useMemo(() => ({
    fern: fernGeometry(), daisy: daisyGeometry(), bell: bellflowerGeometry(),
    shroom: mushroomGeometry("#a8432f", true), pale: mushroomGeometry("#d9c08a", false), big: mushroomGeometry("#d8572f", true),
  }), []);
  useFrame(() => {
    const p = refs.player;
    if (p.underground || p.vy > 0) return;
    for (const [x, z] of BOUNCE) {
      const top = groundHeight(x, z) + 1.3;
      if (Math.hypot(p.x - x, p.z - z) < 0.8 && p.y < top) { p.vy = 12; p.grounded = false; p.doubled = false; playJump(); }
    }
  });
  return (
    <group>
      <Groves geo={g.fern} groups={Math.round(55 * k)} per={14} spread={5} size={1.5} seed={1} />
      <Groves geo={g.daisy} groups={Math.round(20 * k)} per={35} spread={4} size={1} seed={2} />
      <Groves geo={g.bell} groups={Math.round(18 * k)} per={22} spread={3} size={1.1} seed={3} />
      <Groves geo={g.shroom} groups={Math.round(16 * k)} per={9} spread={2} size={1.2} seed={4} />
      <Groves geo={g.pale} groups={Math.round(22 * k)} per={12} spread={1.5} size={0.6} seed={5} />
      {BOUNCE.map(([x, z]) => (
        <mesh key={x} geometry={g.big} position={[x, groundHeight(x, z), z]} scale={[2.8, 2, 2.8]} castShadow>
          <meshStandardMaterial vertexColors roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* лучи сквозь кроны */}
      {[[3, 20], [-8, -8], [14, 34], [-30, 16], [28, -20], [-20, -36], [34, 50], [-46, -4]].map(([x, z]) => (
        <mesh key={x} position={[x, groundHeight(x, z) + 7, z]} rotation={[0.25, 0, 0.3]} userData={{ noAO: true }}>
          <cylinderGeometry args={[0.4, 2.4, 15, 16, 1, true]} />
          <meshBasicMaterial color="#ffe7a8" transparent opacity={0.07} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <Drift n={Math.round(140 * k)} color="#d9a23c" size={0.16} fall={0.5} />
      <Drift n={Math.round(90 * k)} color="#fff6b0" size={0.09} fall={0.05} />
    </group>
  );
}

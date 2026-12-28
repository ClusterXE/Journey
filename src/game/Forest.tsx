// Густой многоярусный лес: папоротники, поляны, грибные круги, листопад, грибы-батуты
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { fernGeometry, daisyGeometry, bellflowerGeometry, mushroomGeometry } from "./gfx/geometry";
import { groundHeight, pathDistance, streamDistance } from "./world";
import { rng } from "./noise";
import { refs } from "./store";
import { playJump } from "./audio";
import { dotTexture } from "./Foliage";
import { FxPoints } from "./gfx/particles";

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

function Drift({ n, color, size, fall, kind }: { n: number; color: string; size: number; fall: number; kind: "leaf" | "mote" }) {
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
    <FxPoints key={n} ref={ref} kind={kind} size={kind === "leaf" ? size * 1.15 : size * 0.8} color={color} opacity={kind === "leaf" ? 1 : 0.75} frustumCulled={false}
      fallback={<pointsMaterial color={color} size={size} map={dotTexture()} transparent depthWrite={false} />}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
    </FxPoints>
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
      <Groves geo={g.shroom} groups={Math.round(16 * k)} per={9} spread={2} size={1.2} seed={4} />
      <Groves geo={g.pale} groups={Math.round(22 * k)} per={12} spread={1.5} size={0.6} seed={5} />
      {BOUNCE.map(([x, z]) => (
        <mesh key={x} geometry={g.big} position={[x, groundHeight(x, z), z]} scale={[2.8, 2, 2.8]} castShadow>
          <meshStandardMaterial vertexColors roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <Drift kind="leaf" n={Math.round((graphics === "ultra" ? 420 : 140) * k)} color="#d9a23c" size={0.16} fall={0.5} />
      <Drift kind="mote" n={Math.round((graphics === "ultra" ? 600 : 90) * k)} color="#fff6b0" size={0.09} fall={0.05} />
    </group>
  );
}

import { pom } from "./gfx/pom";
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { cx, HALF, baseY, CHASM, GATE_Z, STONES, SHROOM, LEDGE, CAIRNS, LEAVES, shadowAt, fail } from "./gorge";
import { fernGeometry, daisyGeometry, mushroomGeometry } from "./gfx/geometry";
import { groundHeight } from "./world";
import { rng } from "./noise";
import { refs, useGame } from "./store";
import { dotTexture } from "./Foliage";

/** рассыпает растения и валуны вдоль обеих стен */
function Edge({ geo, n, off, spread, size, seed, color }: { geo: THREE.BufferGeometry; n: number; off: number; spread: number; size: number; seed: number; color?: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!, o = new THREE.Object3D(), r = rng(seed);
    for (let i = 0; i < n; i++) {
      const z = -62 - r() * 78, x = cx(z) + (i % 2 ? 1 : -1) * (off + r() * spread);
      const wet = z < CHASM.from && z > CHASM.to;
      o.position.set(x, groundHeight(x, z), z);
      o.rotation.set(r() * 0.3, r() * 6, r() * 0.3);
      o.scale.setScalar(wet && Math.abs(x - cx(z)) < HALF ? 0 : size * (0.5 + r()));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [geo, n, off, spread, size, seed]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, n]} castShadow={!!color} receiveShadow>
      <meshStandardMaterial key={color ?? "v"} {...(color === "#6d7276" ? pom("rock", { scale: 0.8, depth: 0.1 }) : {})} color={color ?? "#ffffff"} vertexColors={!color} side={THREE.DoubleSide} roughness={0.9} flatShading={!!color} />
    </instancedMesh>
  );
}

export function Gorge() {
  const flags = useGame((s) => s.flags);
  const g = useMemo(() => ({
    fern: fernGeometry(), daisy: daisyGeometry(), rock: new THREE.DodecahedronGeometry(1, 1), moss: new THREE.IcosahedronGeometry(0.8, 1),
    cap: mushroomGeometry("#d8572f", true),
  }), []);
  const open = [0, 1, 2].every((i) => flags[`cairn${i}`]);
  const shadows = useRef<THREE.Group>(null), fall = useRef<THREE.Group>(null), gate = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    const p = refs.player, s = useGame.getState();
    const t = clock.elapsedTime;
    fall.current?.children.forEach((c, i) => { c.position.y = 6 - ((t * 5 + i * 1.3) % 9); });
    if (gate.current) gate.current.position.y = THREE.MathUtils.damp(gate.current.position.y, open ? -6 : 0, 2, dt);
    const live = s.phase === "playing" && !s.dialogue && !p.underground;
    shadows.current?.children.forEach((c, i) => {
      const h = shadowAt(t, i);
      c.position.set(h.x, groundHeight(h.x, h.z) + 0.15, h.z);
      if (live && Math.hypot(p.x - h.x, p.z - h.z) < 1.8 && !LEAVES.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 1.6)) fail("Ястреб заметил тебя! Жди под большими листьями");
    });
    if (!live) return;
    if (p.z < CHASM.from && p.z > CHASM.to && p.y < baseY(p.z) - 1.8) fail("Плюх! Прыгай с камня на камень");
    if (p.vy <= 0 && Math.hypot(p.x - SHROOM[0], p.z - SHROOM[1]) < 0.9 && p.y < groundHeight(...SHROOM) + 1.3) { p.vy = 11; p.grounded = false; p.doubled = false; }
    if (p.z < -63 && !s.flags.inGorge) s.set({ flags: { ...s.flags, inGorge: true } });
  });
  const midZ = (CHASM.from + CHASM.to) / 2;
  return (
    <group>
      <Edge geo={g.rock} n={130} off={HALF + 0.8} spread={2.5} size={1.3} seed={5} color="#6d7276" />
      <Edge geo={g.moss} n={120} off={HALF + 1.2} spread={4} size={1.2} seed={6} color="#4f7a34" />
      {/* вход: лиановая арка и водопады по бокам */}
      <group position={[0, baseY(-66), -66]}>
        <mesh><torusGeometry args={[6.4, 1.3, 8, 32, Math.PI]} /><meshStandardMaterial {...pom("rock", { scale: 0.7, depth: 0.12 })} color="#38452f" roughness={1} flatShading /></mesh>
        {Array.from({ length: 22 }, (_, i) => {
          const a = 0.35 + (i / 22) * 2.45;
          return <mesh key={i} position={[Math.cos(a) * 5.4, Math.sin(a) * 5.4 - 0.6 - (i % 3) * 0.4, 0.3]} rotation={[0, i, 0]}><coneGeometry args={[0.35, 1.6, 4]} /><meshStandardMaterial color="#4f7a32" /></mesh>;
        })}
      </group>
      <group ref={fall}>
        {Array.from({ length: 14 }, (_, i) => (
          <mesh key={i} position={[cx(midZ) + (i % 2 ? 1 : -1) * (HALF + 0.2), 0, midZ + (i % 7) - 3]} rotation={[0, Math.PI / 2, 0]} userData={{ noAO: true }}>
            <planeGeometry args={[0.8, 3]} /><meshBasicMaterial color="#cfeaf2" transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
      <mesh position={[cx(midZ), baseY(midZ) - 1.7, midZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[HALF * 3, CHASM.from - CHASM.to]} /><meshStandardMaterial color="#2f6f86" transparent opacity={0.85} roughness={0.05} metalness={0.4} />
      </mesh>
      {STONES.map(([x, z], i) => <mesh key={i} position={[x, baseY(z) - 1.25, z]} castShadow receiveShadow><cylinderGeometry args={[1.15, 0.8, 2.5, 9]} /><meshStandardMaterial {...pom("rock", { scale: 0.7, depth: 0.12 })} color="#7b8287" flatShading /></mesh>)}
      <mesh geometry={g.cap} position={[SHROOM[0], groundHeight(...SHROOM), SHROOM[1]]} scale={[2.8, 2, 2.8]}><meshStandardMaterial vertexColors side={THREE.DoubleSide} /></mesh>
      <mesh position={[LEDGE.x, groundHeight(LEDGE.x, LEDGE.z) + LEDGE.h - 0.25, LEDGE.z]} castShadow><cylinderGeometry args={[LEDGE.r, 0.7, 0.5, 10]} /><meshStandardMaterial {...pom("rock", { scale: 0.7, depth: 0.12 })} color="#6d7276" flatShading /></mesh>
      {CAIRNS.map(([x, z, lift], i) => (
        <group key={i} position={[x, groundHeight(x, z) + lift, z]}>
          {[0.45, 0.33, 0.23].map((r, k) => <mesh key={r} position={[0, 0.2 + k * 0.38, 0]} scale={[1, 0.6, 1]} castShadow><icosahedronGeometry args={[r, 1]} /><meshStandardMaterial color="#b9c0b4" emissive="#6fd8ff" emissiveIntensity={flags[`cairn${i}`] ? 0.8 : 0} flatShading /></mesh>)}
        </group>
      ))}
      {/* корневые ворота */}
      <group ref={gate}>
        {Array.from({ length: 9 }, (_, i) => {
          const x = cx(GATE_Z) - HALF + i * (HALF / 4);
          return <mesh key={i} position={[x, baseY(GATE_Z) + 1.8, GATE_Z - 0.4]} rotation={[0, 0, Math.sin(i * 3) * 0.25]} castShadow><cylinderGeometry args={[0.25, 0.55, 4.5, 7]} /><meshStandardMaterial {...pom("wood", { scale: 1.1, depth: 0.07 })} color="#5b4330" /></mesh>;
        })}
      </group>
      {LEAVES.map(([x, z], i) => (
        <group key={i} position={[x, groundHeight(x, z), z]}>
          <mesh position={[0, 0.8, 0]}><cylinderGeometry args={[0.08, 0.14, 1.6, 6]} /><meshStandardMaterial color="#4f7a32" /></mesh>
          <mesh position={[0, 1.65, 0]} scale={[1.7, 0.18, 1.5]} castShadow><sphereGeometry args={[1, 14, 8]} /><meshStandardMaterial color="#5d9138" /></mesh>
        </group>
      ))}
      <group ref={shadows}>
        {[0, 1].map((i) => <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} userData={{ noAO: true }}><circleGeometry args={[1.8, 24]} /><meshBasicMaterial color="#05070a" transparent opacity={0.55} depthWrite={false} /></mesh>)}
      </group>
      {/* туман в глубине */}
      {[-72, -92, -112, -132].map((z) => <sprite key={z} position={[cx(z), baseY(z) + 4, z]} scale={[22, 8, 1]} userData={{ noAO: true }}><spriteMaterial map={dotTexture()} color="#cfe0dc" transparent opacity={0.22} depthWrite={false} /></sprite>)}
    </group>
  );
}

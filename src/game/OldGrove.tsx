import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { TREE, PLATFORMS, BLIGHTS, ARCHES } from "./blight";
import { daisyGeometry, bellflowerGeometry } from "./gfx/geometry";
import { groundHeight } from "./world";
import { useGame } from "./store";
import { sprigCluster, sprigMaterial } from "./gfx/foliageTextures";

const BARK = "#5b4330", MOSS = "#5f7d35";

function Blight({ x, z, i }: { x: number; z: number; i: number }) {
  const clean = useGame((s) => !!s.flags[`blight${i}`]);
  const flowers = useMemo(() => [daisyGeometry(), bellflowerGeometry()], []);
  return (
    <group position={[x, groundHeight(x, z), z]}>
      {!clean && Array.from({ length: 16 }, (_, k) => {
        const a = k * 2.4, d = (k % 5) * 0.32;
        return (
          <group key={k} position={[Math.sin(a) * d, 0, Math.cos(a) * d]} rotation={[Math.sin(k) * 0.5, a, Math.cos(k) * 0.5]}>
            <mesh position={[0, 0.8, 0]} castShadow><coneGeometry args={[0.14, 1.6 + (k % 3) * 0.6, 5]} /><meshStandardMaterial color="#3a1420" emissive="#a1183a" emissiveIntensity={0.35} /></mesh>
          </group>
        );
      })}
      {!clean && <mesh position={[0, 0.5, 0]}><icosahedronGeometry args={[0.6, 0]} /><meshStandardMaterial color="#5a0f24" emissive="#ff2a55" emissiveIntensity={0.8} flatShading /></mesh>}
      {clean && Array.from({ length: 40 }, (_, k) => {
        const a = k * 2.4, d = Math.sqrt(k) * 0.45;
        return <mesh key={k} geometry={flowers[k % 2]} position={[Math.sin(a) * d, 0, Math.cos(a) * d]} scale={1.2}><meshStandardMaterial vertexColors side={THREE.DoubleSide} /></mesh>;
      })}
    </group>
  );
}

export function OldGrove() {
  const y = groundHeight(TREE.x, TREE.z);
  const top = PLATFORMS[PLATFORMS.length - 1];
  const heart = useRef<THREE.Mesh>(null);
  const awake = useGame((s) => [0, 1, 2, 3].every((i) => s.flags[`blight${i}`]));
  const crown = useMemo(() => sprigCluster(77, 60, 0.6, 0.75), []);
  const dim = useMemo(() => sprigMaterial("oak", "#1c3416", "#5c7e30"), []);
  const bright = useMemo(() => sprigMaterial("oak", "#3f7424", "#c4e66a"), []);
  useFrame(({ clock }) => {
    if (heart.current) heart.current.position.y = groundHeight(top.x, top.z) + top.h + 0.6 + Math.sin(clock.elapsedTime * 2) * 0.15;
  });
  return (
    <group>
      {/* древо-прадед */}
      <group position={[TREE.x, y, TREE.z]}>
        <mesh position={[0, 8, 0]} castShadow receiveShadow><cylinderGeometry args={[1.6, 2.6, 17, 18]} /><meshStandardMaterial color={BARK} roughness={1} /></mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} rotation={[0, i * 0.9, 0]} position={[Math.cos(i * 0.9) * 2.6, 0, -Math.sin(i * 0.9) * 2.6]} castShadow>
            <torusGeometry args={[1.5, 0.45, 8, 16, Math.PI]} /><meshStandardMaterial color={BARK} roughness={1} />
          </mesh>
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} position={[Math.sin(i * 2.4) * (3 + (i % 3) * 1.5), 15 + (i % 4), Math.cos(i * 2.4) * (3 + (i % 3) * 1.5)]} rotation={[0, i, 0]} scale={3.4} geometry={crown} material={awake ? bright : dim} castShadow userData={{ noAO: true }} />
        ))}
      </group>
      {PLATFORMS.map((p, i) => (
        <mesh key={i} position={[p.x, groundHeight(p.x, p.z) + p.h - 0.15, p.z]} castShadow receiveShadow>
          <cylinderGeometry args={[p.r, p.r * 0.45, 0.3, 14]} /><meshStandardMaterial color={i % 2 ? "#c58a4a" : "#d9a866"} roughness={0.8} />
        </mesh>
      ))}
      <mesh ref={heart} position={[top.x, 0, top.z]}>
        <octahedronGeometry args={[0.3, 0]} /><meshStandardMaterial color="#aef5c0" emissive="#6dffa0" emissiveIntensity={1.2} />
      </mesh>
      {ARCHES.map((z) => (
        <group key={z} position={[0, groundHeight(0, z) - 0.3, z]}>
          <mesh scale={[1, 1.1, 1]} castShadow><torusGeometry args={[4.2, 0.55, 10, 40, Math.PI]} /><meshStandardMaterial color={BARK} roughness={1} /></mesh>
          <mesh scale={[1, 1.1, 1]} position={[0, 0.25, 0]}><torusGeometry args={[4.25, 0.38, 6, 40, Math.PI]} /><meshStandardMaterial color={MOSS} roughness={1} /></mesh>
        </group>
      ))}
      {BLIGHTS.map(([x, z], i) => <Blight key={i} i={i} x={x} z={z} />)}
    </group>
  );
}

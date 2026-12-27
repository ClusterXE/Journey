import { pom } from "./gfx/pom";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PLATFORMS, BLIGHTS } from "./blight";
import { daisyGeometry, bellflowerGeometry } from "./gfx/geometry";
import { groundHeight } from "./world";
import { useGame } from "./store";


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
  const top = PLATFORMS[PLATFORMS.length - 1];
  const heart = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (heart.current) heart.current.position.y = groundHeight(top.x, top.z) + top.h + 0.6 + Math.sin(clock.elapsedTime * 2) * 0.15;
  });
  return (
    <group>
      {PLATFORMS.map((p, i) => (
        <mesh key={i} position={[p.x, groundHeight(p.x, p.z) + p.h - 0.15, p.z]} castShadow receiveShadow>
          <cylinderGeometry args={[p.r, p.r * 0.45, 0.3, 14]} /><meshStandardMaterial {...pom("wood", { scale: 1.6, depth: 0.04, top: "planks" })} color={i % 2 ? "#c58a4a" : "#d9a866"} roughness={0.8} />
        </mesh>
      ))}
      <mesh ref={heart} position={[top.x, 0, top.z]}>
        <octahedronGeometry args={[0.3, 0]} /><meshStandardMaterial color="#aef5c0" emissive="#6dffa0" emissiveIntensity={1.2} />
      </mesh>
      {BLIGHTS.map(([x, z], i) => <Blight key={i} i={i} x={x} z={z} />)}
    </group>
  );
}

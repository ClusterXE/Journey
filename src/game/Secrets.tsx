// Тайники, кроты и норы в холмах
import { pom } from "./gfx/pom";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { LOOT, live } from "./extras";
import { useGame } from "./store";
import { groundHeight } from "./world";

const MOLES: [number, number][] = [[18, 40], [-20, 22], [24, -6]];
const HOLES: [number, number, number][] = [[-55, 70, 0.6], [-13, -35, 0], [13, -35, 0], [-58, -13, 0]];

function Mole({ i }: { i: number }) {
  const g = useRef<THREE.Group>(null), head = useRef<THREE.Group>(null);
  const caught = useGame((s) => !!s.flags[`mole${i}`]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.35 + i * 2;
    const x = MOLES[i][0] + Math.sin(t) * 4, z = MOLES[i][1] + Math.cos(t * 0.8) * 4;
    const up = !caught && Math.sin(clock.elapsedTime * 1.1 + i * 2) > 0.4;
    live.moles[i] = { x, z, up };
    g.current?.position.set(x, groundHeight(x, z), z);
    if (head.current) head.current.position.y = THREE.MathUtils.lerp(head.current.position.y, up ? 0.35 : -0.4, 0.12);
  });
  return (
    <group ref={g}>
      <mesh scale={[1, 0.35, 1]} receiveShadow><sphereGeometry args={[0.7, 12, 8]} /><meshStandardMaterial {...pom("soil", { scale: 1.1, depth: 0.1 })} color="#4a321f" roughness={1} /></mesh>
      <group ref={head}>
        <mesh castShadow><sphereGeometry args={[0.28, 12, 10]} /><meshStandardMaterial color="#2e2a2c" /></mesh>
        <mesh position={[0, 0, 0.27]}><sphereGeometry args={[0.09, 8, 8]} /><meshStandardMaterial color="#d9898a" /></mesh>
      </group>
    </group>
  );
}

export function Secrets() {
  const flags = useGame((s) => s.flags);
  return (
    <group>
      {MOLES.map((_, i) => <Mole key={i} i={i} />)}
      {HOLES.map(([x, z, r]) => (
        <group key={x + "," + z} position={[x, groundHeight(x, z), z]} rotation={[0, r, 0]}>
          <mesh><torusGeometry args={[0.8, 0.28, 8, 20, Math.PI]} /><meshStandardMaterial {...pom("wood", { scale: 1.1, depth: 0.07 })} color="#5a3d24" roughness={1} /></mesh>
          <mesh position={[0, 0, -0.05]}><circleGeometry args={[0.75, 20, 0, Math.PI]} /><meshBasicMaterial color="#0d0804" side={THREE.DoubleSide} /></mesh>
        </group>
      ))}
      {LOOT.filter((l) => !flags[l.id]).map((l) => (
        <mesh key={l.id} position={[l.x, groundHeight(l.x, l.z) + 0.2, l.z]} rotation={[0.3, l.x, 0.2]} castShadow>
          {l.id.startsWith("page") ? <boxGeometry args={[0.45, 0.03, 0.6]} /> : <dodecahedronGeometry args={[0.2]} />}
          <meshStandardMaterial color={l.color} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

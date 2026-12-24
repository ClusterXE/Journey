import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { refs, useGame } from "./store";
import { groundHeight, burrowFloor, NPC_SPOTS } from "./world";

function useLook(group: React.RefObject<THREE.Group | null>, x: number, z: number) {
  useFrame((_, dt) => {
    if (!group.current) return;
    const p = refs.player;
    const d = Math.hypot(p.x - x, p.z - z);
    // стоят лицом друг к другу: NPC поворачивается заранее и быстро в диалоге
    const inDlg = !!useGame.getState().dialogue;
    if (d < (inDlg ? 14 : 9)) {
      const yaw = Math.atan2(p.x - x, p.z - z);
      let dy = yaw - group.current.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      group.current.rotation.y += dy * Math.min(1, (inDlg ? 7 : 3.5) * Math.min(dt, 0.05));
    }
  });
}

function Mark({ questFor, always }: { questFor: number[]; always?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const quest = useGame((s) => s.quest);
  const show = always || questFor.includes(quest);
  useFrame((st) => {
    if (ref.current) ref.current.position.y = 2.2 + Math.sin(st.clock.elapsedTime * 3) * 0.15;
  });
  if (!show) return null;
  return (
    <group ref={ref} position={[0, 2.2, 0]}>
      <mesh>
        <sphereGeometry args={[0.22, 10, 8]} />
        <meshBasicMaterial color="#ffd166" />
      </mesh>
      <mesh position={[0, 0.02, 0.2]}>
        <boxGeometry args={[0.07, 0.28, 0.02]} />
        <meshBasicMaterial color="#5a3a00" />
      </mesh>
    </group>
  );
}

// ── Старейшина ──
export function Elder() {
  const g = useRef<THREE.Group>(null);
  const { x, z } = NPC_SPOTS.elder;
  const y = groundHeight(x, z);
  useLook(g, x, z);
  const breathe = useRef<THREE.Group>(null);
  useFrame((st) => {
    if (breathe.current) breathe.current.position.y = Math.sin(st.clock.elapsedTime * 1.8) * 0.03;
  });
  return (
    <group ref={g} position={[x, y, z]}>
      <group ref={breathe}>
        <mesh castShadow position={[0, 0.55, 0]} scale={[1.15, 1.1, 1.25]}>
          <sphereGeometry args={[0.42, 16, 12]} />
          <meshStandardMaterial color="#8a8a90" roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.85, 0.3]} scale={[0.9, 0.85, 0.9]}>
          <sphereGeometry args={[0.26, 14, 12]} />
          <meshStandardMaterial color="#8a8a90" roughness={0.95} />
        </mesh>
        {/* борода */}
        <mesh position={[0, 0.65, 0.42]} scale={[0.8, 1.1, 0.5]}>
          <sphereGeometry args={[0.18, 10, 8]} />
          <meshStandardMaterial color="#e8e2d4" roughness={1} />
        </mesh>
        <mesh position={[0, 0.92, 0.48]}><sphereGeometry args={[0.05, 8, 6]} /><meshStandardMaterial color="#3a2f2b" /></mesh>
        {[-0.14, 0.14].map((ex, i) => (
          <mesh key={i} position={[ex, 0.95, 0.4]}><sphereGeometry args={[0.04, 8, 6]} /><meshStandardMaterial color="#14100e" roughness={0.2} /></mesh>
        ))}
        {/* уши большие */}
        {[-0.2, 0.2].map((ex, i) => (
          <mesh key={i} position={[ex, 1.1, 0.15]} scale={[1, 1.2, 0.3]}>
            <sphereGeometry args={[0.13, 10, 8]} />
            <meshStandardMaterial color="#7a7a80" roughness={0.9} />
          </mesh>
        ))}
        {/* посох */}
        <mesh position={[0.55, 0.6, 0.2]} rotation={[0, 0, 0.15]}>
          <cylinderGeometry args={[0.05, 0.06, 1.6, 6]} />
          <meshStandardMaterial color="#6b4f35" roughness={0.9} />
        </mesh>
        <mesh position={[0.53, 1.4, 0.2]}>
          <icosahedronGeometry args={[0.12, 0]} />
          <meshStandardMaterial color="#7fd4ff" emissive="#4fb8ff" emissiveIntensity={1.2} />
        </mesh>
      </group>
      <Mark questFor={[0]} />
    </group>
  );
}

export function Mila() {
  const g = useRef<THREE.Group>(null);
  const { x, z } = NPC_SPOTS.mila;
  const y = groundHeight(x, z);
  useLook(g, x, z);
  useFrame((st) => {
    if (g.current) g.current.position.y = y + Math.abs(Math.sin(st.clock.elapsedTime * 4)) * 0.03;
  });
  return (
    <group ref={g} position={[x, y, z]}>
      <mesh castShadow position={[0, 0.4, 0]} scale={[0.85, 0.8, 1.05]}>
        <sphereGeometry args={[0.3, 14, 12]} />
        <meshStandardMaterial color="#b08a6a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.6, 0.25]}>
        <sphereGeometry args={[0.18, 12, 10]} />
        <meshStandardMaterial color="#b08a6a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.62, 0.4]}><sphereGeometry args={[0.035, 8, 6]} /><meshStandardMaterial color="#3a2f2b" /></mesh>
      {[-0.1, 0.1].map((ex, i) => (
        <mesh key={i} position={[ex, 0.72, 0.3]}><sphereGeometry args={[0.035, 8, 6]} /><meshBasicMaterial color="black" /></mesh>
      ))}
      {[-0.14, 0.14].map((ex, i) => (
        <mesh key={i} position={[ex, 0.82, 0.15]} scale={[1, 1.1, 0.3]}>
          <sphereGeometry args={[0.1, 10, 8]} />
          <meshStandardMaterial color="#b08a6a" roughness={0.9} />
        </mesh>
      ))}
      {/* бантик */}
      <mesh position={[0.12, 0.85, 0.1]} rotation={[0, 0, 0.5]}>
        <boxGeometry args={[0.12, 0.08, 0.03]} />
        <meshStandardMaterial color="#f2a7c3" />
      </mesh>
      {/* хвост */}
      <mesh position={[0, 0.35, -0.35]} rotation={[0.6, 0, 0]}>
        <cylinderGeometry args={[0.03, 0.04, 0.5, 6]} />
        <meshStandardMaterial color="#d98f8f" />
      </mesh>
      <Mark questFor={[2]} />
    </group>
  );
}

export function Beetle() {
  const g = useRef<THREE.Group>(null);
  const { x, z } = NPC_SPOTS.beetle;
  const y = burrowFloor(x, z);
  useLook(g, x, z);
  const ant = useRef<THREE.Group>(null);
  useFrame((st) => {
    if (ant.current) ant.current.rotation.x = Math.sin(st.clock.elapsedTime * 5) * 0.2;
    if (g.current) g.current.position.y = y + Math.sin(st.clock.elapsedTime * 2) * 0.02;
  });
  return (
    <group ref={g} position={[x, y, z]}>
      <mesh castShadow position={[0, 0.35, 0]} scale={[1, 0.7, 1.4]}>
        <sphereGeometry args={[0.35, 14, 12]} />
        <meshStandardMaterial color="#2e3a5a" roughness={0.3} metalness={0.5} />
      </mesh>
      {/* панцирь полоса */}
      <mesh position={[0, 0.5, 0]} scale={[0.1, 0.15, 1.3]}>
        <boxGeometry args={[0.2, 0.2, 0.8]} />
        <meshStandardMaterial color="#1a2340" roughness={0.4} />
      </mesh>
      {/* голова */}
      <mesh position={[0, 0.3, 0.5]}>
        <sphereGeometry args={[0.18, 10, 8]} />
        <meshStandardMaterial color="#1e2a4a" roughness={0.4} />
      </mesh>
      {/* усики */}
      <group ref={ant} position={[0, 0.4, 0.6]}>
        {[-0.1, 0.1].map((ex, i) => (
          <mesh key={i} position={[ex, 0.15, 0.15]} rotation={[-0.6, 0, ex > 0 ? -0.4 : 0.4]}>
            <cylinderGeometry args={[0.02, 0.02, 0.4, 5]} />
            <meshStandardMaterial color="#11182e" />
          </mesh>
        ))}
      </group>
      {/* лапки */}
      {[-0.3, 0.3].map((ex) => [0.1, -0.1, -0.3].map((oz, i) => (
        <mesh key={`${ex}${i}`} position={[ex, 0.12, oz]} rotation={[0, 0, ex > 0 ? -0.7 : 0.7]}>
          <cylinderGeometry args={[0.03, 0.03, 0.3, 5]} />
          <meshStandardMaterial color="#11182e" />
        </mesh>
      )))}
      <Mark questFor={[1]} />
    </group>
  );
}

export function Frog() {
  const g = useRef<THREE.Group>(null);
  const throat = useRef<THREE.Mesh>(null);
  const { x, z } = NPC_SPOTS.frog;
  const y = groundHeight(x, z);
  useLook(g, x, z);
  useFrame((st) => {
    const s = 1 + Math.max(0, Math.sin(st.clock.elapsedTime * 1.4)) * 0.25;
    if (throat.current) throat.current.scale.set(s, s, s);
    if (g.current) g.current.position.y = y + Math.abs(Math.sin(st.clock.elapsedTime * 2.2)) * 0.08;
  });
  return (
    <group ref={g} position={[x, y, z]}>
      <mesh castShadow position={[0, 0.45, 0]} scale={[1.1, 0.85, 1]}>
        <sphereGeometry args={[0.45, 14, 12]} />
        <meshStandardMaterial color="#4da95e" roughness={0.6} />
      </mesh>
      {/* глаза */}
      {[-0.22, 0.22].map((ex, i) => (
        <group key={i} position={[ex, 0.85, 0.15]}>
          <mesh><sphereGeometry args={[0.16, 10, 8]} /><meshStandardMaterial color="#4da95e" roughness={0.6} /></mesh>
          <mesh position={[0, 0.03, 0.12]}><sphereGeometry args={[0.08, 8, 6]} /><meshBasicMaterial color="black" /></mesh>
          <mesh position={[0.02, 0.05, 0.17]}><sphereGeometry args={[0.025, 6, 4]} /><meshBasicMaterial color="white" /></mesh>
        </group>
      ))}
      {/* горло */}
      <mesh ref={throat} position={[0, 0.3, 0.38]}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshStandardMaterial color="#cfe8a8" roughness={0.7} />
      </mesh>
      {/* лапы */}
      {[-0.4, 0.4].map((ex, i) => (
        <mesh key={i} position={[ex, 0.12, 0.2]} rotation={[0, 0, ex > 0 ? -0.4 : 0.4]}>
          <cylinderGeometry args={[0.09, 0.11, 0.4, 6]} />
          <meshStandardMaterial color="#3d8a4a" roughness={0.7} />
        </mesh>
      ))}
      {/* кувшинка-плот */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.1, 16]} />
        <meshStandardMaterial color="#2e7038" roughness={0.8} />
      </mesh>
      <Mark questFor={[4]} />
    </group>
  );
}

export function Sparrow() {
  const g = useRef<THREE.Group>(null);
  const { x, z } = NPC_SPOTS.sparrow;
  const y = groundHeight(x, z);
  useLook(g, x, z);
  useFrame((st) => {
    if (g.current) {
      g.current.position.y = y + 1.2 + Math.abs(Math.sin(st.clock.elapsedTime * 5)) * 0.15;
      g.current.rotation.z = Math.sin(st.clock.elapsedTime * 3) * 0.08;
    }
  });
  return (
    <group ref={g} position={[x, y + 1.2, z]}>
      {/* ветка */}
      <mesh position={[0, -1.1, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.09, 0.12, 3, 7]} />
        <meshStandardMaterial color="#5a4232" roughness={1} />
      </mesh>
      <mesh castShadow position={[0, 0, 0]} scale={[0.9, 0.9, 1.1]}>
        <sphereGeometry args={[0.3, 12, 10]} />
        <meshStandardMaterial color="#8a6f52" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.25, 0.2]}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshStandardMaterial color="#8a6f52" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.24, 0.38]}><coneGeometry args={[0.06, 0.14, 6]} /><meshStandardMaterial color="#e8a93d" /></mesh>
      {[-0.1, 0.1].map((ex, i) => (
        <mesh key={i} position={[ex, 0.32, 0.28]}><sphereGeometry args={[0.045, 8, 6]} /><meshBasicMaterial color="black" /></mesh>
      ))}
      {/* крылья */}
      {[-0.28, 0.28].map((ex, i) => (
        <mesh key={i} position={[ex, 0.05, -0.05]} scale={[0.5, 0.15, 1]}>
          <boxGeometry args={[0.3, 0.1, 0.5]} />
          <meshStandardMaterial color="#6b563e" roughness={0.9} />
        </mesh>
      ))}
      {/* хвост */}
      <mesh position={[0, 0.05, -0.4]} rotation={[0.4, 0, 0]}>
        <boxGeometry args={[0.18, 0.05, 0.4]} />
        <meshStandardMaterial color="#5a4632" />
      </mesh>
      <Mark questFor={[5]} />
    </group>
  );
}

export function NPCs() {
  return (
    <group>
      <Elder />
      <Mila />
      <Beetle />
      <Frog />
      <Sparrow />
    </group>
  );
}

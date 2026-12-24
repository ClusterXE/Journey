import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { refs, useGame } from "./store";

// Скелет крысы: иерархия групп = кости, процедурная анимация + инерция хвоста
export function RatModel({ furLevel }: { furLevel: string }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const chest = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const jaw = useRef<THREE.Group>(null);
  const earL = useRef<THREE.Group>(null);
  const earR = useRef<THREE.Group>(null);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const tailSegs = useRef<(THREE.Group | null)[]>([]);
  const tailVel = useRef<number[]>([0, 0, 0, 0, 0, 0]);
  const tailAng = useRef<number[]>([0, 0, 0, 0, 0, 0]);
  const tailAngY = useRef<number[]>([0, 0, 0, 0, 0, 0]);
  const tailVelY = useRef<number[]>([0, 0, 0, 0, 0, 0]);
  const phase = useRef(0);
  const earTwitch = useRef(0);
  const nextTwitch = useRef(2);

  const mats = useMemo(() => ({
    fur: new THREE.MeshStandardMaterial({ color: "#6e5c50", roughness: 0.95, metalness: 0.0 }),
    furDark: new THREE.MeshStandardMaterial({ color: "#54463d", roughness: 0.95 }),
    belly: new THREE.MeshStandardMaterial({ color: "#d9c6b2", roughness: 0.9 }),
    pink: new THREE.MeshStandardMaterial({ color: "#d98f8f", roughness: 0.7 }),
    nose: new THREE.MeshStandardMaterial({ color: "#3a2f2b", roughness: 0.4 }),
    eye: new THREE.MeshStandardMaterial({ color: "#14100e", roughness: 0.15, metalness: 0.2 }),
    furShell: new THREE.MeshStandardMaterial({
      color: "#8a7668", roughness: 1, transparent: true, opacity: 0.35, depthWrite: false,
    }),
    furShell2: new THREE.MeshStandardMaterial({
      color: "#a08b7a", roughness: 1, transparent: true, opacity: 0.18, depthWrite: false,
    }),
  }), []);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const p = refs.player;
    const t = state.clock.elapsedTime;
    const speed = p.speed;
    const sneaking = p.sneaking;
    const sprinting = p.sprinting;
    const grounded = p.grounded;
    const gnawing = p.gnawing;
    const st = useGame.getState();
    const dialogue = st.dialogue;
    const chased = st.chased;

    // фаза шага
    const freq = sneaking ? 7 : sprinting ? 13 : 10;
    phase.current += dt * (2 + speed * freq * 0.55);
    const ph = phase.current;
    const speedF = Math.min(1, speed / 6);

    // --- тело: присед / бег ---
    if (body.current) {
      const crouch = sneaking ? 0.34 : sprinting ? 0.5 : 0.55;
      const bob = grounded ? Math.abs(Math.sin(ph)) * 0.06 * speedF : 0;
      const breathe = Math.sin(t * 3.2) * 0.012;
      body.current.position.y = THREE.MathUtils.lerp(body.current.position.y, crouch + bob + breathe, 0.2);
      const stretch = sprinting ? 1.12 : sneaking ? 0.92 : 1.0;
      body.current.scale.set(1, 1, stretch);
      body.current.rotation.x = sprinting ? -0.16 : sneaking ? 0.06 : grounded ? Math.sin(ph * 2) * 0.03 * speedF : 0.25;
    }
    const biteT = p.biteT > 0 ? p.biteT : 0;
    const biting = biteT > 0;
    if (chest.current) {
      chest.current.rotation.y = Math.sin(t * 0.6) * 0.04;
      chest.current.rotation.x = gnawing ? Math.sin(t * 22) * 0.06 : biting ? -0.25 * (biteT / 0.38) : 0;
    }
    // --- голова: выпад при укусе ---
    if (head.current) {
      const lookY = Math.sin(t * 0.7) * 0.18 + (chased ? 0.3 : 0);
      const lookX = gnawing ? 0.35 + Math.sin(t * 22) * 0.08 : biting ? 0.45 * (biteT / 0.38) : sprinting ? -0.1 : Math.sin(t * 1.1) * 0.06;
      head.current.rotation.y = THREE.MathUtils.lerp(head.current.rotation.y, lookY, 0.08);
      head.current.rotation.x = THREE.MathUtils.lerp(head.current.rotation.x, lookX, biting ? 0.5 : 0.15);
      head.current.position.z = THREE.MathUtils.lerp(head.current.position.z, biting ? 0.12 : 0, 0.4);
    }
    if (jaw.current) {
      let open = 0;
      if (biting) open = 0.9 * Math.max(0.25, biteT / 0.38);
      else if (gnawing) open = 0.35 + Math.abs(Math.sin(t * 22)) * 0.4;
      else if (dialogue) {
        const speakingHero = dialogue.lines[dialogue.index]?.speaker === "hero";
        if (speakingHero) open = 0.15 + Math.abs(Math.sin(t * 9)) * 0.3;
      }
      jaw.current.rotation.x = THREE.MathUtils.lerp(jaw.current.rotation.x, open, biting ? 0.6 : 0.3);
    }
    // уши: твитч + тревога
    nextTwitch.current -= dt;
    if (nextTwitch.current <= 0) {
      earTwitch.current = 0.3;
      nextTwitch.current = 2 + Math.random() * 4;
    }
    if (earTwitch.current > 0) earTwitch.current -= dt;
    const earBase = chased ? -0.5 : -0.15;
    if (earL.current) earL.current.rotation.z = earBase + (earTwitch.current > 0 ? Math.sin(t * 40) * 0.3 : Math.sin(t * 1.3) * 0.05);
    if (earR.current) earR.current.rotation.z = -earBase - (earTwitch.current > 0 ? Math.sin(t * 40) * 0.3 : 0);

    // --- ноги: рысь по диагонали ---
    const amp = grounded ? (0.15 + speedF * 0.85) * (sneaking ? 0.6 : 1) : 0.2;
    const offsets = [0, Math.PI, Math.PI, 0]; // FL, FR, BL, BR
    legs.current.forEach((leg, i) => {
      if (!leg) return;
      const off = offsets[i] ?? 0;
      let rx: number;
      if (!grounded) {
        rx = i < 2 ? -0.9 : 0.7; // поджаты в прыжке
      } else if (speed < 0.15) {
        rx = Math.sin(t * 1.5 + i) * 0.03; // idle переминание
      } else {
        rx = Math.sin(ph * 2 + off) * amp;
      }
      if (gnawing) rx *= 0.15;
      leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, rx, 0.35);
    });

    // --- хвост: пружинная инерция (6 костей) ---
    const yawVel = 0; // можно добавить поворот
    for (let i = 0; i < 6; i++) {
      const seg = tailSegs.current[i];
      if (!seg) continue;
      // цель: волна + подъём при беге + виляние при крадучести
      const wave = Math.sin(t * (sneaking ? 1.6 : 3.2) - i * 0.7) * (0.22 + speedF * 0.15);
      const lift = sprinting ? -0.28 : !grounded ? -0.4 : 0.12 + speedF * 0.1;
      const targetX = lift + Math.sin(t * 2 + i * 0.5) * 0.06;
      const targetY = wave + yawVel * (i + 1) * 0.06;
      // пружина
      const k = 90, d = 12;
      const ax = (targetX - tailAng.current[i]) * k - tailVel.current[i] * d;
      tailVel.current[i] += ax * dt;
      tailAng.current[i] += tailVel.current[i] * dt;
      const ay = (targetY - tailAngY.current[i]) * k - tailVelY.current[i] * d;
      tailVelY.current[i] += ay * dt;
      tailAngY.current[i] += tailVelY.current[i] * dt;
      seg.rotation.x = tailAng.current[i];
      seg.rotation.y = tailAngY.current[i];
      if (gnawing) seg.rotation.y += Math.sin(t * 18 + i) * 0.08;
    }
  });

  const showFur = furLevel === "ultra";
  const showFurLight = furLevel === "high" || furLevel === "ultra";

  return (
    <group ref={root}>
      {/* тело */}
      <group ref={body} position={[0, 0.55, 0]}>
        {/* таз */}
        <mesh castShadow material={mats.fur} position={[0, 0.05, -0.28]} scale={[1, 0.95, 1.15]}>
          <sphereGeometry args={[0.34, 24, 18]} />
        </mesh>
        {/* меховая оболочка (шерсть) */}
        {showFur && (
          <>
            <mesh material={mats.furShell} position={[0, 0.05, -0.28]} scale={[1.08, 1.03, 1.24]}>
              <sphereGeometry args={[0.34, 20, 14]} />
            </mesh>
            <mesh material={mats.furShell2} position={[0, 0.06, -0.28]} scale={[1.16, 1.1, 1.33]}>
              <sphereGeometry args={[0.34, 16, 12]} />
            </mesh>
          </>
        )}
        {/* грудь */}
        <group ref={chest} position={[0, 0.08, 0.1]}>
          <mesh castShadow material={mats.fur} position={[0, 0, 0.12]} scale={[0.9, 0.85, 1.05]}>
            <sphereGeometry args={[0.3, 24, 18]} />
          </mesh>
          {showFur && (
            <mesh material={mats.furShell} position={[0, 0.01, 0.12]} scale={[0.97, 0.92, 1.13]}>
              <sphereGeometry args={[0.3, 18, 12]} />
            </mesh>
          )}
          {/* живот */}
          <mesh material={mats.belly} position={[0, -0.14, 0.08]} scale={[0.62, 0.5, 0.95]}>
            <sphereGeometry args={[0.3, 18, 12]} />
          </mesh>
          {/* шея + голова */}
          <group position={[0, 0.18, 0.38]}>
            <group ref={head}>
              <mesh castShadow material={mats.fur} position={[0, 0.05, 0.1]}>
                <sphereGeometry args={[0.21, 22, 16]} />
              </mesh>
              {showFurLight && (
                <mesh material={mats.furShell} position={[0, 0.06, 0.1]} scale={[1.1, 1.1, 1.1]}>
                  <sphereGeometry args={[0.21, 14, 10]} />
                </mesh>
              )}
              {/* морда */}
              <mesh castShadow material={mats.fur} position={[0, -0.01, 0.3]} scale={[0.62, 0.55, 0.9]}>
                <sphereGeometry args={[0.16, 16, 12]} />
              </mesh>
              <mesh material={mats.nose} position={[0, 0.015, 0.45]}>
                <sphereGeometry args={[0.045, 12, 10]} />
              </mesh>
              {/* глаза */}
              <mesh material={mats.eye} position={[-0.11, 0.12, 0.22]}>
                <sphereGeometry args={[0.045, 12, 10]} />
              </mesh>
              <mesh material={mats.eye} position={[0.11, 0.12, 0.22]}>
                <sphereGeometry args={[0.045, 12, 10]} />
              </mesh>
              {/* блики */}
              <mesh position={[-0.1, 0.135, 0.255]}><sphereGeometry args={[0.012, 8, 8]} /><meshBasicMaterial color="white" /></mesh>
              <mesh position={[0.12, 0.135, 0.255]}><sphereGeometry args={[0.012, 8, 8]} /><meshBasicMaterial color="white" /></mesh>
              {/* уши */}
              <group ref={earL} position={[-0.14, 0.22, 0.02]}>
                <mesh castShadow material={mats.fur} scale={[1, 1.15, 0.35]}>
                  <sphereGeometry args={[0.11, 14, 12]} />
                </mesh>
                <mesh material={mats.pink} position={[0, 0.01, 0.035]} scale={[0.62, 0.75, 0.2]}>
                  <sphereGeometry args={[0.11, 12, 10]} />
                </mesh>
              </group>
              <group ref={earR} position={[0.14, 0.22, 0.02]}>
                <mesh castShadow material={mats.fur} scale={[1, 1.15, 0.35]}>
                  <sphereGeometry args={[0.11, 14, 12]} />
                </mesh>
                <mesh material={mats.pink} position={[0, 0.01, 0.035]} scale={[0.62, 0.75, 0.2]}>
                  <sphereGeometry args={[0.11, 12, 10]} />
                </mesh>
              </group>
              {/* усы */}
              {[-1, 1].map((s) => (
                <group key={s}>
                  {[0, 1, 2].map((i) => (
                    <mesh key={i} position={[s * (0.14 + i * 0.015), 0.02 - i * 0.025, 0.36]} rotation={[0.1 * i, s * (0.5 + i * 0.18), 0]}>
                      <cylinderGeometry args={[0.003, 0.003, 0.34, 5]} />
                      <meshBasicMaterial color="#e8ddd2" transparent opacity={0.85} />
                    </mesh>
                  ))}
                </group>
              ))}
              {/* челюсть */}
              <group ref={jaw} position={[0, -0.08, 0.12]}>
                <mesh material={mats.furDark} position={[0, -0.03, 0.14]} scale={[0.5, 0.3, 0.8]}>
                  <sphereGeometry args={[0.12, 12, 10]} />
                </mesh>
                {/* резцы */}
                <mesh position={[-0.025, -0.015, 0.27]}><boxGeometry args={[0.03, 0.05, 0.02]} /><meshStandardMaterial color="#fff6e8" /></mesh>
                <mesh position={[0.025, -0.015, 0.27]}><boxGeometry args={[0.03, 0.05, 0.02]} /><meshStandardMaterial color="#fff6e8" /></mesh>
              </group>
            </group>
          </group>
        </group>

        {/* ноги — 4 костистые лапы */}
        {[
          { p: [-0.2, -0.12, 0.3], front: true },
          { p: [0.2, -0.12, 0.3], front: true },
          { p: [-0.22, -0.1, -0.32], front: false },
          { p: [0.22, -0.1, -0.32], front: false },
        ].map((l, i) => (
          <group key={i} position={l.p as [number, number, number]}>
            <group ref={(el) => { legs.current[i] = el; }}>
              <mesh castShadow material={mats.furDark} position={[0, -0.12, 0]}>
                <cylinderGeometry args={[l.front ? 0.055 : 0.075, 0.045, 0.26, 8]} />
              </mesh>
              <mesh castShadow material={mats.pink} position={[0, -0.26, 0.06]}>
                <boxGeometry args={[0.09, 0.06, 0.2]} />
              </mesh>
              {/* пальцы */}
              {[-0.03, 0, 0.03].map((fx, j) => (
                <mesh key={j} material={mats.pink} position={[fx, -0.27, 0.16]}>
                  <sphereGeometry args={[0.022, 8, 6]} />
                </mesh>
              ))}
            </group>
          </group>
        ))}

        {/* хвост — 6 сегментов */}
        <group position={[0, 0.08, -0.58]}>
          <TailChain segs={tailSegs} pink={mats.pink} fur={mats.fur} />
        </group>
      </group>
    </group>
  );
}

function TailChain({ segs, pink, fur }: { segs: React.MutableRefObject<(THREE.Group | null)[]>; pink: THREE.Material; fur: THREE.Material }) {
  const lens = [0.34, 0.36, 0.38, 0.38, 0.36, 0.3];
  let parent: React.ReactNode = null;
  // строим вложенную цепочку с конца
  for (let i = 5; i >= 0; i--) {
    const inner = parent;
    const idx = i;
    parent = (
      <group
        key={idx}
        ref={(el) => { segs.current[idx] = el; }}
        position={[0, 0, idx === 0 ? 0 : -lens[idx - 1]]}
      >
        <mesh castShadow material={idx < 2 ? fur : pink} position={[0, 0, -lens[idx] / 2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.045 - idx * 0.005, 0.055 - idx * 0.005, lens[idx], 8]} />
        </mesh>
        {/* кисточка */}
        {idx === 5 && (
          <mesh material={pink} position={[0, 0, -lens[idx] - 0.04]}>
            <sphereGeometry args={[0.05, 10, 8]} />
          </mesh>
        )}
        {inner}
      </group>
    );
  }
  return <>{parent}</>;
}

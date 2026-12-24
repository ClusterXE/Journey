import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { refs, useGame } from "./store";
import { groundHeight, PREDATOR_HOME, TREES } from "./world";
import { playGrowl } from "./audio";

// деревья блокируют взгляд: дешёвая 2D-проверка отрезка
function blockedByTree(ax: number, az: number, bx: number, bz: number): boolean {
  for (const t of TREES) {
    const r = 0.9 * t.s;
    // проекция центра дерева на отрезок
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    if (len2 < 0.001) continue;
    let tt = ((t.x - ax) * dx + (t.z - az) * dz) / len2;
    tt = Math.max(0.08, Math.min(0.92, tt));
    const px = ax + dx * tt, pz = az + dz * tt;
    if (Math.hypot(t.x - px, t.z - pz) < r) return true;
  }
  return false;
}

function usePredEntry(id: string) {
  const entry = useMemo(() => ({ id, x: 0, z: 0, y: 0, alert: 0, chasing: false }), [id]);
  useMemo(() => {
    const i = refs.predators.findIndex((p) => p.id === id);
    if (i >= 0) refs.predators[i] = entry;
    else refs.predators.push(entry);
  }, [entry, id]);
  return entry;
}

// ── ЛИС ──
export function Fox({ id, waypoints, color = "#c96a2e" }: { id: string; waypoints: { x: number; z: number }[]; color?: string }) {
  const g = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const coneRef = useRef<THREE.Mesh>(null);
  const entry = usePredEntry(id);
  const st = useRef({ wp: 0, wait: 0, yaw: 0, alert: 0, chase: false, loseT: 0, growled: false, lunge: 0 });

  const lastReset = useRef(-1);
  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = st.current as any;
    const p = refs.player;
    const gs = useGame.getState();
    // кат-сцена (диалог): хищники полностью бездействуют
    if (gs.phase !== "playing" || gs.dialogue) return;
    // сброс после смерти/рестарта: назад на точку патруля, подальше от игрока
    if (lastReset.current !== refs.predReset) {
      lastReset.current = refs.predReset;
      s.wp = 0; s.alert = 0; s.chase = false; s.loseT = 0; s.fleeT = 0;
      if (g.current) {
        g.current.position.x = waypoints[0].x;
        g.current.position.z = waypoints[0].z;
        g.current.position.y = groundHeight(waypoints[0].x, waypoints[0].z);
      }
      s.yaw = Math.atan2(waypoints[1] ? waypoints[1].x - waypoints[0].x : 0, waypoints[1] ? waypoints[1].z - waypoints[0].z : 1);
    }

    const gx = g.current ? g.current.position.x : waypoints[0].x;
    const gz = g.current ? g.current.position.z : waypoints[0].z;

    // укус отпугивает: лис отпрыгивает и теряет интерес
    const scareFresh = refs.time - refs.scare.t < 0.6;
    if (scareFresh) {
      const sd = Math.hypot(refs.scare.x - gx, refs.scare.z - gz);
      if (sd < 4.5) {
        s.alert = Math.max(0, s.alert - 45);
        if (s.chase && s.alert < 40) { s.chase = false; s.loseT = 0; }
        s.fleeT = 1.2;
        s.fleeX = gx + (gx - refs.scare.x);
        s.fleeZ = gz + (gz - refs.scare.z);
      }
    }
    if (s.fleeT > 0) s.fleeT -= dt;

    // ── детекция (занижена, честная) ──
    let detect = 0;
    if (!p.underground) {
      const dx = p.x - gx, dz = p.z - gz;
      const dist = Math.hypot(dx, dz);
      let range = 12;
      if (p.sneaking) range *= 0.55;
      if (p.inGrass > 0.45 && p.sneaking) range *= 0.5;
      else if (p.inGrass > 0.45) range *= 0.75;
      if (p.sprinting) range *= 1.2;
      if (dist < range) {
        const angToP = Math.atan2(dx, dz);
        let diff = angToP - s.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const inFov = Math.abs(diff) < 0.78 || dist < 2.6 || (p.sprinting && dist < 5);
        if (inFov) {
          const closeness = 1 - dist / range;
          detect = (0.35 + closeness * 1.3) * (p.sneaking ? 0.55 : 1) * (p.sprinting ? 1.35 : 1);
          if (p.inGrass > 0.6 && p.sneaking && dist > 4) detect *= 0.2;
          // ствол между лисом и игроком — почти не видно
          if (dist > 3 && blockedByTree(gx, gz, p.x, p.z)) detect *= 0.15;
        }
      }
      // слух: спринт слышно только близко
      if (p.sprinting && Math.hypot(dx, dz) < 8) detect = Math.max(detect, 0.8);
    }

    if (detect > 0) {
      s.alert = Math.min(100, s.alert + detect * dt * 42);
      if (s.alert > 72 && !s.chase) {
        s.chase = true; s.loseT = 0;
        if (!s.growled) { playGrowl(); s.growled = true; setTimeout(() => (s.growled = false), 5000); }
      }
    } else {
      s.alert = Math.max(0, s.alert - dt * (s.chase ? 10 : 26));
      if (s.chase) {
        s.loseT += dt;
        if (s.loseT > 5 || s.alert <= 0) { s.chase = false; s.loseT = 0; }
      }
    }

    // ── движение ──
    let tx = gx, tz = gz, speed = 0;
    if (s.fleeT > 0) {
      tx = s.fleeX ?? gx; tz = s.fleeZ ?? gz; speed = 5.5;
    } else if (s.chase) {
      tx = p.x; tz = p.z; speed = 6.4;
      if (Math.hypot(p.x - gx, p.z - gz) < 1.6) s.lunge = 0.35;
    } else {
      const wp = waypoints[s.wp];
      tx = wp.x; tz = wp.z; speed = 3.2;
      if (Math.hypot(tx - gx, tz - gz) < 1) {
        s.wait -= dt;
        if (s.wait <= 0) { s.wp = (s.wp + 1) % waypoints.length; s.wait = 1 + Math.random() * 2; }
        speed = 0;
      }
    }
    if (s.lunge > 0) s.lunge -= dt;

    const dx = tx - gx, dz = tz - gz;
    const distT = Math.hypot(dx, dz);
    if (distT > 0.05 && speed > 0) {
      const vyaw = Math.atan2(dx, dz);
      let dy = vyaw - s.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      s.yaw += dy * Math.min(1, dt * 5);
      const step = Math.min(distT, speed * dt);
      const nx = gx + Math.sin(s.yaw) * step;
      const nz = gz + Math.cos(s.yaw) * step;
      if (g.current) {
        g.current.position.x = nx;
        g.current.position.z = nz;
      }
    }
    const fx = g.current ? g.current.position.x : gx;
    const fz = g.current ? g.current.position.z : gz;
    const fy = groundHeight(fx, fz);
    if (g.current) {
      g.current.position.y = fy;
      g.current.rotation.y = s.yaw;
      // беговая анимация
      const t = state.clock.elapsedTime;
      const run = speed > 0 ? 1 : 0;
      g.current.position.y += Math.abs(Math.sin(t * (s.chase ? 11 : 7))) * 0.08 * run;
      if (bodyRef.current) {
        bodyRef.current.rotation.x = s.lunge > 0 ? -0.4 : s.chase ? -0.1 : Math.sin(t * 7) * 0.03 * run;
        bodyRef.current.position.y = 0.75 + (s.chase ? 0.05 : Math.sin(t * 2) * 0.02);
      }
      if (tailRef.current) tailRef.current.rotation.y = Math.sin(t * (s.chase ? 6 : 2.5)) * 0.35;
      if (headRef.current) {
        headRef.current.rotation.y = s.chase ? 0 : Math.sin(t * 0.9) * 0.4;
        headRef.current.rotation.x = s.lunge > 0 ? 0.4 : 0;
      }
      if (coneRef.current) {
        const m = coneRef.current.material as THREE.MeshBasicMaterial;
        m.color.set(s.chase ? "#ff3b30" : s.alert > 30 ? "#ffb800" : "#7ee2a8");
        m.opacity = s.chase ? 0.28 : 0.12 + (s.alert / 100) * 0.15;
      }
    }
    entry.x = fx; entry.z = fz; entry.y = fy; entry.alert = s.alert; entry.chasing = s.chase;
  });

  const start = waypoints[0];
  return (
    <group ref={g} position={[start.x, groundHeight(start.x, start.z), start.z]}>
      <group ref={bodyRef} position={[0, 0.75, 0]}>
        {/* тело */}
        <mesh castShadow position={[0, 0, 0]} scale={[1, 0.9, 1.6]}>
          <sphereGeometry args={[0.5, 14, 12]} />
          <meshStandardMaterial color={color} roughness={0.9} />
        </mesh>
        {/* грудь белая */}
        <mesh position={[0, -0.15, 0.35]} scale={[0.7, 0.6, 0.9]}>
          <sphereGeometry args={[0.4, 12, 10]} />
          <meshStandardMaterial color="#f2e4d0" roughness={0.9} />
        </mesh>
        {/* голова */}
        <group ref={headRef} position={[0, 0.35, 0.75]}>
          <mesh castShadow scale={[0.9, 0.85, 0.9]}>
            <sphereGeometry args={[0.32, 14, 12]} />
            <meshStandardMaterial color={color} roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.05, 0.35]} scale={[0.55, 0.5, 0.9]}>
            <sphereGeometry args={[0.2, 10, 8]} />
            <meshStandardMaterial color="#f2e4d0" roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.02, 0.52]}>
            <sphereGeometry args={[0.06, 8, 6]} />
            <meshStandardMaterial color="#1a1210" roughness={0.4} />
          </mesh>
          {/* уши */}
          {[-0.18, 0.18].map((x, i) => (
            <mesh key={i} position={[x, 0.32, -0.05]} rotation={[0, 0, x > 0 ? -0.2 : 0.2]}>
              <coneGeometry args={[0.12, 0.3, 6]} />
              <meshStandardMaterial color={color} roughness={0.9} />
            </mesh>
          ))}
          {/* глаза */}
          {[-0.13, 0.13].map((x, i) => (
            <mesh key={i} position={[x, 0.1, 0.26]}>
              <sphereGeometry args={[0.05, 8, 6]} />
              <meshStandardMaterial color="#14100c" roughness={0.2} />
            </mesh>
          ))}
        </group>
        {/* ноги */}
        {[[-0.28, 0.4], [0.28, 0.4], [-0.28, -0.45], [0.28, -0.45]].map(([x, z], i) => (
          <mesh key={i} position={[x, -0.45, z]} castShadow>
            <cylinderGeometry args={[0.09, 0.07, 0.6, 6]} />
            <meshStandardMaterial color="#5a3319" roughness={1} />
          </mesh>
        ))}
        {/* хвост */}
        <group ref={tailRef} position={[0, 0.1, -0.75]}>
          <mesh castShadow position={[0, 0.1, -0.5]} rotation={[0.5, 0, 0]} scale={[1, 1, 1.6]}>
            <sphereGeometry args={[0.28, 12, 10]} />
            <meshStandardMaterial color={color} roughness={0.95} />
          </mesh>
          <mesh position={[0, 0.25, -1.15]}>
            <sphereGeometry args={[0.2, 10, 8]} />
            <meshStandardMaterial color="#f2e4d0" roughness={0.95} />
          </mesh>
        </group>
      </group>
      {/* конус зрения */}
      <mesh ref={coneRef} position={[0, 0.25, 4.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[7, 20, Math.PI / 2 - 0.55, 1.1]} />
        <meshBasicMaterial color="#7ee2a8" transparent opacity={0.12} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* знак ! */}
      <AlertMark getAlert={() => st.current.alert} getChase={() => st.current.chase} />
    </group>
  );
}

function AlertMark({ getAlert, getChase }: { getAlert: () => number; getChase: () => boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!ref.current) return;
    const a = getAlert();
    ref.current.visible = a > 25;
    ref.current.position.y = 2.6 + Math.sin(performance.now() * 0.005) * 0.12;
    ref.current.lookAt(refs.player.x, ref.current.getWorldPosition(new THREE.Vector3()).y, refs.player.z);
  });
  return (
    <group ref={ref} position={[0, 2.6, 0]}>
      <mesh>
        <sphereGeometry args={[0.28, 12, 10]} />
        <meshBasicMaterial color={getChase() ? "#ff3b30" : "#ffb800"} />
      </mesh>
    </group>
  );
}

// ── СОВА ──
export function Owl() {
  const g = useRef<THREE.Group>(null);
  const wingL = useRef<THREE.Group>(null);
  const wingR = useRef<THREE.Group>(null);
  const entry = usePredEntry("owl");
  const s = useRef({ ang: 0, alert: 0, swoop: 0, cd: 0, tx: 0, tz: 0, chasing: false });
  const lastReset = useRef(-1);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const p = refs.player;
    const gs = useGame.getState();
    // кат-сцена (диалог): сова полностью бездействует
    if (gs.phase !== "playing" || gs.dialogue || !g.current) return;
    if (lastReset.current !== refs.predReset) {
      lastReset.current = refs.predReset;
      s.current.alert = 0; s.current.swoop = 0; s.current.chasing = false; s.current.cd = 4;
    }
    const t = state.clock.elapsedTime;
    const st = s.current;
    const cx = PREDATOR_HOME.owlCenter.x, cz = PREDATOR_HOME.owlCenter.z;

    st.cd -= dt;
    const px = g.current.position.x, pz = g.current.position.z;

    // детекция: открытое место, ближе и честнее
    let detect = 0;
    if (!p.underground && st.cd <= 0 && st.swoop <= 0) {
      const d = Math.hypot(p.x - px, p.z - pz);
      const open = p.inGrass < 0.4;
      const underTree = blockedByTree(px, pz, p.x, p.z);
      if (d < 10 && open && !p.sneaking && !underTree) detect = 1.2;
      else if (d < 6 && open && !underTree) detect = 0.9;
      if (p.sneaking) detect *= 0.4;
    }
    if (detect > 0) {
      st.alert = Math.min(100, st.alert + detect * dt * 52);
      if (st.alert > 78) {
        st.swoop = 2.2; st.tx = p.x; st.tz = p.z; st.cd = 10; st.alert = 0; st.chasing = true;
        playGrowl();
      }
    } else st.alert = Math.max(0, st.alert - dt * 30);

    if (st.swoop > 0) {
      st.swoop -= dt;
      // пикирование к зафиксированной точке
      g.current.position.x = THREE.MathUtils.lerp(g.current.position.x, st.tx, dt * 3);
      g.current.position.z = THREE.MathUtils.lerp(g.current.position.z, st.tz, dt * 3);
      const gy = groundHeight(g.current.position.x, g.current.position.z) + 0.7;
      g.current.position.y = THREE.MathUtils.lerp(g.current.position.y, gy, dt * 4);
      if (st.swoop <= 0) st.chasing = false;
    } else {
      st.ang += dt * 0.35;
      const nx = cx + Math.cos(st.ang) * 20;
      const nz = cz + Math.sin(st.ang) * 20;
      g.current.position.x = nx; g.current.position.z = nz;
      g.current.position.y = groundHeight(nx, nz) + 13 + Math.sin(t * 0.8) * 1.5;
      g.current.rotation.y = Math.atan2(-Math.sin(st.ang), Math.cos(st.ang)) + Math.PI / 2;
      st.chasing = false;
    }
    // взмахи
    const flap = st.swoop > 0 ? 18 : 6;
    if (wingL.current) wingL.current.rotation.z = Math.sin(t * flap) * 0.7;
    if (wingR.current) wingR.current.rotation.z = -Math.sin(t * flap) * 0.7;

    entry.x = g.current.position.x; entry.z = g.current.position.z;
    entry.y = g.current.position.y; entry.alert = st.alert; entry.chasing = st.chasing;
  });

  return (
    <group ref={g} position={[20, 20, -30]}>
      <mesh castShadow>
        <sphereGeometry args={[0.55, 14, 12]} />
        <meshStandardMaterial color="#6b5a4a" roughness={0.9} />
      </mesh>
      {/* глаза */}
      {[-0.2, 0.2].map((x, i) => (
        <group key={i} position={[x, 0.15, 0.45]}>
          <mesh><sphereGeometry args={[0.16, 10, 8]} /><meshStandardMaterial color="#f5e9c8" /></mesh>
          <mesh position={[0, 0, 0.1]}><sphereGeometry args={[0.07, 8, 6]} /><meshBasicMaterial color="black" /></mesh>
        </group>
      ))}
      <mesh position={[0, -0.1, 0.5]}><coneGeometry args={[0.08, 0.18, 6]} /><meshStandardMaterial color="#e8a93d" /></mesh>
      {/* крылья */}
      <group ref={wingL} position={[-0.5, 0.1, 0]}>
        <mesh position={[-0.7, 0, 0]} scale={[1.6, 0.12, 0.9]}>
          <boxGeometry args={[1.2, 0.1, 0.8]} />
          <meshStandardMaterial color="#54463a" roughness={0.95} />
        </mesh>
      </group>
      <group ref={wingR} position={[0.5, 0.1, 0]}>
        <mesh position={[0.7, 0, 0]} scale={[1.6, 0.12, 0.9]}>
          <boxGeometry args={[1.2, 0.1, 0.8]} />
          <meshStandardMaterial color="#54463a" roughness={0.95} />
        </mesh>
      </group>
      {/* тень на земле */}
      <mesh position={[0, -12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.2, 16]} />
        <meshBasicMaterial color="black" transparent opacity={0.25} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ── ЗМЕЯ ──
export function Snake() {
  const g = useRef<THREE.Group>(null);
  const entry = usePredEntry("snake");
  const s = useRef({ alert: 0, chasing: false, yaw: 0, loseT: 0, phase: 0 });
  const home = PREDATOR_HOME.snake;

  const lastReset = useRef(-1);
  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const p = refs.player;
    const gs = useGame.getState();
    // кат-сцена (диалог): змея полностью бездействует
    if (gs.phase !== "playing" || gs.dialogue || !g.current) return;
    if (lastReset.current !== refs.predReset) {
      lastReset.current = refs.predReset;
      (s.current as any).alert = 0; (s.current as any).chasing = false; (s.current as any).loseT = 0;
      g.current.position.x = home.x; g.current.position.z = home.z;
    }
    const st = s.current;
    const gx = g.current.position.x, gz = g.current.position.z;
    st.phase += dt;

    let detect = 0;
    if (!p.underground) {
      const d = Math.hypot(p.x - gx, p.z - gz);
      if (d < 7) detect = (1 - d / 7) * 1.9 + (p.sprinting ? 0.7 : 0);
      if (p.sneaking && p.inGrass > 0.4) detect *= 0.35;
      if (d > 2.5 && blockedByTree(gx, gz, p.x, p.z)) detect *= 0.2;
    }
    if (detect > 0.1) {
      st.alert = Math.min(100, st.alert + detect * dt * 46);
      if (st.alert > 65) st.chasing = true;
    } else {
      st.alert = Math.max(0, st.alert - dt * 22);
      if (st.chasing) {
        st.loseT += dt;
        if (st.loseT > 4) { st.chasing = false; st.loseT = 0; }
      }
    }
    if (st.chasing) {
      const dx = p.x - gx, dz = p.z - gz;
      const d = Math.hypot(dx, dz);
      if (d > 0.6) {
        st.yaw = Math.atan2(dx, dz);
        g.current.position.x += (dx / d) * 5.2 * dt;
        g.current.position.z += (dz / d) * 5.2 * dt;
        // не уползает далеко
        const hd = Math.hypot(g.current.position.x - home.x, g.current.position.z - home.z);
        if (hd > 14) {
          g.current.position.x = home.x + (g.current.position.x - home.x) / hd * 14;
          g.current.position.z = home.z + (g.current.position.z - home.z) / hd * 14;
          st.chasing = false;
        }
      }
    } else {
      // покачивание на месте
      g.current.position.x = home.x + Math.sin(state.clock.elapsedTime * 0.4) * 1.5;
      g.current.position.z = home.z + Math.cos(state.clock.elapsedTime * 0.3) * 1.5;
      st.yaw += Math.sin(state.clock.elapsedTime * 0.5) * dt;
    }
    g.current.position.y = groundHeight(g.current.position.x, g.current.position.z);
    g.current.rotation.y = st.yaw;
    entry.x = g.current.position.x; entry.z = g.current.position.z;
    entry.y = g.current.position.y; entry.alert = st.alert; entry.chasing = st.chasing;
  });

  return (
    <group ref={g} position={[home.x, groundHeight(home.x, home.z), home.z]}>
      {/* тело — из сегментов */}
      {Array.from({ length: 7 }).map((_, i) => (
        <mesh key={i} position={[Math.sin(i * 0.9) * 0.35, 0.2 + (i === 0 ? 0.35 : 0), -i * 0.42]} castShadow scale={[1 - i * 0.08, 1 - i * 0.08, 1]}>
          <sphereGeometry args={[0.32, 12, 10]} />
          <meshStandardMaterial color={i % 2 ? "#3d5a2e" : "#4d7038"} roughness={0.7} />
        </mesh>
      ))}
      {/* голова */}
      <mesh position={[0, 0.62, 0.35]} scale={[1.1, 0.8, 1.3]} castShadow>
        <sphereGeometry args={[0.3, 12, 10]} />
        <meshStandardMaterial color="#557d3a" roughness={0.6} />
      </mesh>
      {[-0.14, 0.14].map((x, i) => (
        <mesh key={i} position={[x, 0.7, 0.55]}>
          <sphereGeometry args={[0.06, 8, 6]} />
          <meshBasicMaterial color="#ffdf3d" />
        </mesh>
      ))}
      {/* язык */}
      <mesh position={[0, 0.55, 0.75]} rotation={[0, 0, 0]}>
        <boxGeometry args={[0.04, 0.02, 0.3]} />
        <meshBasicMaterial color="#d94f6b" />
      </mesh>
    </group>
  );
}

export function Predators() {
  return (
    <group>
      <Fox id="fox1" waypoints={PREDATOR_HOME.fox1} />
      <Fox id="fox2" waypoints={PREDATOR_HOME.fox2} color="#a85a28" />
      <Owl />
      <Snake />
    </group>
  );
}

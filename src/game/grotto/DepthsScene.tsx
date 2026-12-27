// Новые залы, их обитатели и забавы, а также лазы в стенах
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { HOLES, NOOKS, CRAWL_Y, crawlPlan, climbIn, holeFloor, inHoleY, useHole } from "./burrows";
import { CHAMBERS, caveFloor } from "../cave";
import { SPOTS } from "./layout";
import { earn } from "./logic";
import { hunt } from "./hunt";
import { anim, burst, playAnim } from "../anim/state";
import { Actions, Variety } from "./Actions";
import { TunnelLife } from "./TunnelLife";
import { surfaceNets } from "../gfx/surfaceNets";
import { pom } from "../gfx/pom";
import { createRatRig, defaultInput, PALETTES, type Emote } from "../models/ratRig";
import { refs, useGame } from "../store";

const at = (id: string) => CHAMBERS.find((c) => c.id === id)!;
const around = (id: string, n: number, k = 0.6) => {
  const c = at(id);
  return Array.from({ length: n }, (_, i) => {
    const a = i * 2.4, r = c.r * k * (0.5 + ((i * 37) % 10) / 20);
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    return [x, caveFloor(x, z), z] as [number, number, number];
  });
};

function buildBurrows() {
  const V = 0.32, min: [number, number, number] = [-36, CRAWL_Y - 0.7, -40], max = [66, CRAWL_Y + 3.6, 66];
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / V) + 1);
  const field = (x: number, y: number, z: number, d: number, h: number) => {
    const R = 0.6, q = d + R, w = Math.abs(y - CRAWL_Y - h / 2) - h / 2 + R;
    return Math.hypot(Math.max(q, 0), Math.max(w, 0)) + Math.min(Math.max(q, w), 0) - R + Math.sin(x * 4.1 + y * 3) * Math.sin(z * 3.7) * 0.07;
  };
  const sdf = (x: number, y: number, z: number) => { const p = crawlPlan(x, z); return field(x, y, z, p.d, p.h); };
  const grid = new Float32Array(nx * ny * nz).fill(-1);
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++) {
      const x = min[0] + i * V, z = min[2] + k * V, p = crawlPlan(x, z);
      if (p.d > 1) continue;
      for (let j = 0; j < ny; j++) grid[i + nx * (j + ny * k)] = -field(x, min[1] + j * V, z, p.d, p.h);
    }
  const e = 0.1;
  const net = surfaceNets(min, [nx, ny, nz], V, grid, (x, y, z) => [sdf(x - e, y, z) - sdf(x + e, y, z), sdf(x, y - e, z) - sdf(x, y + e, z), sdf(x, y, z - e) - sdf(x, y, z + e)]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(net.positions, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(net.normals, 3));
  const P = net.positions, keep: number[] = [];
  for (let i = 0; i < net.indices.length; i += 3) {
    const [a, b, c] = net.indices.slice(i, i + 3);
    const x = (P[a * 3] + P[b * 3] + P[c * 3]) / 3, z = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3;
    if (!HOLES.some((h) => Math.hypot(x - h.x, z - h.z) < 2.6 && (x - h.x) * h.dx + (z - h.z) * h.dz < 0.1)) keep.push(a, b, c);
  }
  g.setIndex(keep);
  return g;
}

let burrowCache: THREE.BufferGeometry | null = null;
/** сетка лазов тяжёлая: строится один раз, под экраном загрузки при первом спуске */
export const prepareBurrows = () => (burrowCache ??= buildBurrows());

/** ползание и залезание: пока p.crawl, управление и камера здесь */
function Crawler() {
  const light = useRef<THREE.PointLight>(null), geo = useRef<THREE.Mesh>(null);
  const near = useRef<{ hole?: string; nook?: number }>({});
  const flame = useRef<THREE.Group>(null);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.code !== "KeyE" || e.repeat || !refs.player.crawl || climbIn.t >= 0 || useGame.getState().menu !== null) return;
      const s = useGame.getState(), n = near.current;
      if (n.hole) useHole(n.hole, true);
      else if (n.nook !== undefined) {
        const flags = { ...s.flags, [`nook${n.nook}`]: true };
        s.set({ flags });
        earn(3, `Нычка «${NOOKS[n.nook].name}»`);
        if (NOOKS.every((_, i) => flags[`nook${i}`])) s.set({ hearts: 12, toast: "Все нычки найдены! Теперь ты хозяин лазов" });
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  useFrame(({ camera }, raw) => {
    const p = refs.player, s = useGame.getState(), dt = Math.min(raw, 0.05);
    if (s.phase !== "playing") { p.crawl = false; climbIn.t = -1; }
    if (geo.current) geo.current.visible = p.crawl;
    // пещера видна из лаза только у самого отверстия
    refs.caveHidden = p.crawl && climbIn.t < 0 && !HOLES.some((h) => Math.hypot(p.x - h.x, p.z - h.z) < 2.2);
    if (light.current) light.current.intensity = p.crawl ? 5 + Math.sin(performance.now() * 0.02) * 0.7 : 0;
    if (flame.current) flame.current.visible = p.crawl && climbIn.t < 0;
    if (!p.crawl) return;
    if (geo.current && !geo.current.userData.built) { geo.current.geometry = prepareBurrows(); geo.current.userData.built = true; }
    if (climbIn.t >= 0) {
      const h = climbIn.hole, f = holeFloor(h), t = (climbIn.t += dt), floor = caveFloor(f.x, f.z), ledge = CRAWL_Y;
      const ex = h.x - h.dx * 0.75, ez = h.z - h.dz * 0.75; // перед самым краем
      const ss = (a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);
      if (!climbIn.out) {
        const jump = ss(0.25, 0.6), pull = ss(1.15, 1.8);
        p.yaw = Math.atan2(h.dx, h.dz);
        p.x = f.x + (ex - f.x) * jump + (h.x + h.dx * 0.5 - ex) * pull;
        p.z = f.z + (ez - f.z) * jump + (h.z + h.dz * 0.5 - ez) * pull;
        // присесть → прыгнуть → повиснуть на лапах под краем → подтянуться
        p.y = floor + (ledge - 0.75 - floor) * jump + 0.75 * ss(1.15, 1.55) + Math.sin(t * 14) * 0.02 * jump * (1 - pull);
        p.tilt = -1.15 * jump * (1 - ss(1.35, 1.8));
        p.sink = t < 0.25 ? Math.sin((t / 0.25) * Math.PI) * 0.15 : 0;
        p.grounded = t < 0.3 || pull > 0.7;
      } else {
        const go = ss(0, 0.5), drop = ss(0.45, 0.95);
        p.yaw = Math.atan2(-h.dx, -h.dz);
        p.x = h.x + (f.x - h.x) * (go * 0.4 + drop * 0.6);
        p.z = h.z + (f.z - h.z) * (go * 0.4 + drop * 0.6);
        p.y = ledge + (floor - ledge) * drop * drop + Math.sin(drop * Math.PI) * 0.35;
        p.tilt = Math.sin(drop * Math.PI) * 0.5;
        p.grounded = drop === 0 || drop === 1;
      }
      p.sneaking = false;
      camera.position.set(f.x - h.dx * 1.4 - h.dz * 0.9, floor + 1.8, f.z - h.dz * 1.4 + h.dx * 0.9);
      camera.lookAt(p.x, p.y + 0.4, p.z);
      if (t < (climbIn.out ? 1 : 1.85)) return;
      climbIn.t = -1; p.tilt = p.sink = 0;
      if (climbIn.out) { p.crawl = false; p.grounded = true; refs.camSnap = true; return; }
      p.y = CRAWL_Y; p.grounded = true;
      refs.cam.yaw = p.yaw;
      p.actT = 0.9; p.act = "strike"; // чиркает спичкой
    }
    const k = refs.keys, menu = s.menu !== null || !!s.dialogue || p.actT > 0;
    const fwd = menu ? 0 : (k["keyw"] || k["arrowup"] ? 1 : 0) - (k["keys"] || k["arrowdown"] ? 1 : 0);
    const turn = menu ? 0 : (k["keya"] || k["arrowleft"] ? 1 : 0) - (k["keyd"] || k["arrowright"] ? 1 : 0);
    refs.cam.yaw += turn * 2.4 * dt;
    p.yaw = refs.cam.yaw;
    const sx = Math.sin(p.yaw), sz = Math.cos(p.yaw), step = fwd * 2.3 * dt;
    for (const [nx, nz] of [[p.x + sx * step, p.z + sz * step], [p.x + sx * step, p.z], [p.x, p.z + sz * step]])
      if (crawlPlan(nx, nz).d < -0.3) { p.x = nx; p.z = nz; break; }
    p.speed = Math.abs(fwd) * 2.3; p.sneaking = true; p.grounded = true; p.y = CRAWL_Y;
    let back = 0.3;
    while (back < 2.3 && crawlPlan(p.x - sx * (back + 0.1), p.z - sz * (back + 0.1)).d < -0.2) back += 0.1;
    camera.position.set(p.x - sx * back, CRAWL_Y + 1.4, p.z - sz * back);
    camera.lookAt(p.x + sx * 0.8, CRAWL_Y + 0.35, p.z + sz * 0.8);
    const hx = p.x + sx * 0.35 - sz * 0.22, hz = p.z + sz * 0.35 + sx * 0.22;
    flame.current?.position.set(hx, CRAWL_Y + 0.35, hz);
    flame.current?.children[1].scale.setScalar(p.act === "strike" && p.actT > 0 ? Math.max(0.05, 1 - p.actT) : 0.85 + Math.random() * 0.3);
    light.current?.position.set(hx, CRAWL_Y + 0.95, hz);
    if (s.dialogue) { // в лазу камера сама смотрит на гостя
      camera.position.set(p.x - sx * 1.4, CRAWL_Y + 1.35, p.z - sz * 1.4);
      camera.lookAt(p.x + sx * 1.2, CRAWL_Y + 0.6, p.z + sz * 1.2);
    }
    const hole = HOLES.find((h) => Math.hypot(p.x - h.x, p.z - h.z) < 1);
    const nook = NOOKS.findIndex((n, i) => !s.flags[`nook${i}`] && Math.hypot(p.x - n.at[0], p.z - n.at[1]) < 1.1);
    near.current = { hole: hole?.id, nook: nook < 0 ? undefined : nook };
    const label = hole ? `Вылезти: ${hole.name}` : nook >= 0 ? `Обыскать: ${NOOKS[nook].name}` : null;
    refs.interact = (label ? { kind: "crawl", id: "c", x: p.x, y: p.y, z: p.z, label } : null) as typeof refs.interact;
  });
  return (
    <group>
      <pointLight ref={light} color="#ffb35c" distance={8} intensity={0} />
      <group ref={flame} visible={false}>
        <mesh position={[0, -0.14, 0]}><cylinderGeometry args={[0.018, 0.018, 0.3, 6]} /><meshStandardMaterial color="#c9a46a" /></mesh>
        <group><mesh position={[0, 0.08, 0]}><coneGeometry args={[0.055, 0.17, 8]} /><meshBasicMaterial color="#ffc247" /></mesh></group>
      </group>
      <mesh ref={geo} visible={false} frustumCulled={false} userData={{ noAO: true }}>
        <bufferGeometry />
        <meshStandardMaterial {...pom("soil", { scale: 0.9, depth: 0.08 })} color="#8a6444" roughness={1} side={THREE.DoubleSide} emissive="#2a1a0e" emissiveIntensity={0.12} />
      </mesh>
      {NOOKS.map((n, i) => (
        <group key={i} position={[n.at[0], CRAWL_Y, n.at[1]]}>
          {/* у каждой нычки свой цвет и свои вещицы */}
          {Array.from({ length: 9 }, (_, j) => (
            <mesh key={j} position={[Math.cos(j * 2.4 + i) * (1 + (j % 3) * 0.4), 0.1 + (j % 3) * 0.05, Math.sin(j * 2.4 + i) * (1 + (j % 3) * 0.4)]} rotation={[j, i, j * 0.5]}>
              {i % 3 === 0 ? <boxGeometry args={[0.3, 0.1, 0.22]} /> : i % 3 === 1 ? <dodecahedronGeometry args={[0.14]} /> : <coneGeometry args={[0.1, 0.45, 6]} />}
              <meshStandardMaterial color={`hsl(${i * 40}, 55%, 55%)`} emissive={`hsl(${i * 40}, 70%, 45%)`} emissiveIntensity={0.5} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

const FOLK: { id: keyof typeof SPOTS; look: "elder" | "mila"; size: number; pose: "sleep" | "chill"; emote: Emote }[] = [
  { id: "g_khrap", look: "elder", size: 1.1, pose: "sleep", emote: "idle" },
  { id: "g_duna", look: "mila", size: 0.9, pose: "chill", emote: "think" },
  { id: "g_bulk", look: "elder", size: 0.95, pose: "chill", emote: "laugh" },
  { id: "g_iskra", look: "mila", size: 0.7, pose: "chill", emote: "lookFar" },
  { id: "g_gul", look: "elder", size: 0.85, pose: "chill", emote: "explain" },
  { id: "g_zyab", look: "mila", size: 0.8, pose: "sleep", emote: "idle" },
  { id: "g_sosul", look: "elder", size: 0.9, pose: "chill", emote: "shrug" },
  { id: "g_lapa", look: "mila", size: 0.6, pose: "sleep", emote: "idle" },
];

function Resident({ f }: { f: (typeof FOLK)[number] }) {
  const s = SPOTS[f.id], y = caveFloor(s.x, s.z);
  const rat = useMemo(() => createRatRig("low", PALETTES[f.look], f.look), [f]);
  useEffect(() => () => rat.dispose(), [rat]);
  const body = useRef<THREE.Group>(null), zz = useRef<THREE.Group>(null), input = useRef(defaultInput());
  useFrame(({ clock, camera }, dt) => {
    if (Math.hypot(camera.position.x - s.x, camera.position.z - s.z) > 26) return;
    const t = clock.elapsedTime, talking = useGame.getState().dialogue?.npcId === f.id;
    const asleep = f.pose === "sleep" && !talking;
    input.current.emote = talking ? "explain" : f.emote;
    input.current.floorY = y;
    rat.update(Math.min(dt, 0.05), t * (asleep ? 0.35 : 1) + s.x, input.current);
    if (body.current) {
      body.current.rotation.z = asleep ? 1.35 : 0;
      body.current.rotation.x = f.pose === "chill" && !talking ? -0.35 : 0;
      body.current.position.y = asleep ? 0.28 + Math.sin(t * 1.3 + s.x) * 0.02 : 0;
    }
    zz.current?.children.forEach((c, i) => {
      const u = (t * 0.35 + i / 3) % 1;
      c.position.set(u * 0.5, 0.7 + u * 1.3, 0);
      c.scale.setScalar(asleep ? 0.5 + u : 0);
    });
  });
  return (
    <group position={[s.x, y, s.z]} rotation={[0, s.yaw, 0]} scale={f.size}>
      <group ref={body}><primitive object={rat.rig.group} /></group>
      {f.pose === "sleep" && <group ref={zz}>{[0, 1, 2].map((i) => <mesh key={i}><torusGeometry args={[0.07, 0.015, 6, 10]} /><meshBasicMaterial color="#cfe6ff" /></mesh>)}</group>}
    </group>
  );
}

function Halls() {
  const flies = useRef<THREE.Group>(null), steam = useRef<THREE.Group>(null);
  const c = at("glow");
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, p = refs.player;
    if (hunt.left > 0) {
      hunt.left -= dt;
      if (hunt.left <= 0) useGame.getState().set({ toast: `Время вышло: поймано ${hunt.got}/10` });
    }
    flies.current?.children.forEach((m, i) => {
      m.position.set(c.x + Math.sin(t * 0.5 + i * 2.1) * (2 + (i % 5)), caveFloor(c.x, c.z) + 0.7 + Math.sin(t * 1.7 + i) * 0.4, c.z + Math.cos(t * 0.4 + i * 1.3) * (2 + (i % 4)));
      // подбежал близко — взмах сачком; светлячок пойман в середине взмаха
      if (hunt.left > 0 && m.visible && anim.kind !== "swipe" && Math.hypot(p.x - m.position.x, p.z - m.position.z) < 0.95 && Math.abs(p.y + 0.6 - m.position.y) < 1.2) {
        const at = m.position.clone();
        playAnim("swipe", 0.55, { face: at, lock: false, at: 0.26, hit: () => {
          m.visible = false;
          burst(m.position.x, m.position.y, m.position.z, "#fff59a", 16, 1.3, 1.5);
          useGame.getState().set({ toast: `Светлячки: ${++hunt.got}/10` });
          if (hunt.got === 10) { hunt.left = 0; playAnim("cheer", 1.5); earn(10, "Все светлячки пойманы"); }
        } });
      }
      if (hunt.left <= 0) m.visible = true;
    });
    steam.current?.children.forEach((m, i) => {
      const u = (t * 0.25 + i * 0.17) % 1;
      m.position.y = caveFloor(m.position.x, m.position.z) + 0.2 + u * 2.2;
      m.scale.setScalar(0.3 + u * 0.8);
      ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.14 * (1 - u);
    });
  });
  return (
    <group>
      {/* тёплые купальни */}
      {around("pools", 4, 0.45).map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.09, 0]}><circleGeometry args={[1.5, 24]} /><meshStandardMaterial color="#3fb6b0" emissive="#1c6e70" emissiveIntensity={0.6} roughness={0.05} metalness={0.3} transparent opacity={0.85} /></mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]}><torusGeometry args={[1.55, 0.2, 7, 22]} /><meshStandardMaterial {...pom("rock", { scale: 1.2, depth: 0.05 })} color="#8a8178" /></mesh>
        </group>
      ))}
      <group ref={steam}>{around("pools", 14, 0.45).map(([x, y, z], i) => <mesh key={i} position={[x, y, z]} userData={{ noAO: true }}><sphereGeometry args={[0.5, 8, 6]} /><meshBasicMaterial color="#dff4f2" transparent opacity={0.1} depthWrite={false} /></mesh>)}</group>
      {/* светлячковый сад */}
      {around("glow", 40, 0.85).map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]}>
          <mesh position={[0, 0.35, 0]}><cylinderGeometry args={[0.03, 0.05, 0.7, 5]} /><meshStandardMaterial color="#3d6b4a" /></mesh>
          <mesh position={[0, 0.75, 0]}><icosahedronGeometry args={[0.14, 0]} /><meshStandardMaterial color="#d6ff8a" emissive={i % 3 ? "#9be84a" : "#ff9ad5"} emissiveIntensity={1.2} /></mesh>
        </group>
      ))}
      <group ref={flies}>{Array.from({ length: 10 }, (_, i) => <mesh key={i}><sphereGeometry args={[0.09, 8, 6]} /><meshBasicMaterial color="#fff59a" /></mesh>)}</group>
      {/* зал эха: поющие камни */}
      {around("echo", 16, 0.75).map(([x, y, z], i) => <mesh key={i} position={[x, y + 0.7 + (i % 4) * 0.3, z]} castShadow><cylinderGeometry args={[0.12, 0.42, 1.4 + (i % 4) * 0.6, 7]} /><meshStandardMaterial {...pom("rock", { scale: 1, depth: 0.06 })} color="#8d86a8" emissive="#5a4a9a" emissiveIntensity={0.25} /></mesh>)}
      {/* ледяная кладовая */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[at("ice").x, caveFloor(at("ice").x, at("ice").z) + 0.12, at("ice").z]}><circleGeometry args={[4, 28]} /><meshStandardMaterial color="#cfeaff" roughness={0.08} metalness={0.35} transparent opacity={0.8} /></mesh>
      {around("ice", 22, 0.85).map(([x, y, z], i) => <mesh key={i} position={[x, y + 0.4, z]} rotation={[Math.sin(i) * 0.3, i, Math.cos(i) * 0.3]}><coneGeometry args={[0.22, 0.8 + (i % 4) * 0.45, 5]} /><meshStandardMaterial color="#bfe6ff" emissive="#4f9fd8" emissiveIntensity={0.45} roughness={0.1} transparent opacity={0.85} /></mesh>)}
    </group>
  );
}

export function Depths() {
  return (
    <group>
      <Crawler />
      <Halls />
      <Actions />
      <TunnelLife />
      <Variety />
      {FOLK.map((f) => <Resident key={f.id} f={f} />)}
      {HOLES.map((h) => (
        <group key={h.id} position={[h.x - h.dx * 0.15, inHoleY() + 0.6, h.z - h.dz * 0.15]} rotation={[0, Math.atan2(-h.dx, -h.dz), 0]}>
          <mesh position={[0, 0.3, 0.05]}><torusGeometry args={[1.02, 0.17, 8, 24]} /><meshStandardMaterial {...pom("wood", { scale: 1.2, depth: 0.06 })} color="#7a5634" emissive="#ffb45a" emissiveIntensity={0.18} /></mesh>
          {[-0.85, -1.2, -1.55].map((y, i) => <mesh key={y} position={[i % 2 ? 0.25 : -0.2, y, 0.1]} rotation={[0, 0, 1.45]}><cylinderGeometry args={[0.07, 0.09, 0.6, 6]} /><meshStandardMaterial color="#6b4a30" /></mesh>)}
        </group>
      ))}
    </group>
  );
}

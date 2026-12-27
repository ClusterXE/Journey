// 3D-наполнение гротов: постройки, лавка, жители, рабочие и рабочие точки.
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { caveFloor } from "../cave";
import { refs, useGame } from "../store";
import { createRatRig, defaultInput, PALETTES, type Emote } from "../models/ratRig";
import { part, mergeGeometries, rockGeometry, mushroomGeometry } from "../gfx/geometry";
import { pom } from "../gfx/pom";
import { rng } from "../noise";
import { BEDS, CAMPFIRE, CRATES, GAMBLER_TABLE, MARKET_POST, PIER, SHOP, SPOTS, STALLS, TAVERN_COUNTER, VEINS, type GrottoNpcId } from "./layout";
import { grotto } from "./logic";

type V3 = [number, number, number];
const box = () => new THREE.BoxGeometry(1, 1, 1);
const cyl = (top = 1, bottom = 1, seg = 14) => new THREE.CylinderGeometry(top, bottom, 1, seg);

// ── Постройки: всё слито в четыре сетки по материалам ───────────────────
function buildStructures() {
  const rand = rng(2024);
  const wood: THREE.BufferGeometry[] = [], stone: THREE.BufferGeometry[] = [], cloth: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [];
  const b = box(), c = cyl(), rock = rockGeometry(3, 2), ball = new THREE.SphereGeometry(1, 12, 10);

  /** группа деталей в локальных координатах точки (x, z) с поворотом */
  const at = (x: number, z: number, yaw: number) => {
    const y = caveFloor(x, z);
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    return (list: THREE.BufferGeometry[], geo: THREE.BufferGeometry, color: string, pos: V3, scale: V3, rot: V3 = [0, 0, 0]) => {
      list.push(part(geo, color, pos, rot, scale).applyMatrix4(m));
    };
  };

  const lantern = (x: number, z: number, h = 2.4) => {
    const p = at(x, z, 0);
    p(wood, c, "#6e5037", [0, h / 2, 0], [0.07, h, 0.07]);
    p(wood, b, "#6e5037", [0.2, h, 0], [0.5, 0.07, 0.07]);
    p(glow, ball, "#ffcf7a", [0.4, h - 0.22, 0], [0.13, 0.17, 0.13]);
    p(wood, c, "#3a2a1c", [0.4, h - 0.05, 0], [0.14, 0.06, 0.14]);
  };

  const barrel = (x: number, z: number, s = 1) => {
    const p = at(x, z, rand() * 6);
    p(wood, cyl(0.85, 0.85), "#8a6440", [0, 0.42 * s, 0], [0.38 * s, 0.84 * s, 0.38 * s]);
    for (const h of [0.16, 0.68]) p(stone, cyl(1, 1, 18), "#55504a", [0, h * s, 0], [0.35 * s, 0.06 * s, 0.35 * s]);
  };

  const crate = (x: number, z: number, y = 0, s = 0.55) => {
    const p = at(x, z, rand() * 1.2);
    p(wood, b, "#a27c4e", [0, y + s / 2, 0], [s, s, s]);
    for (const h of [0.04, s - 0.04]) p(wood, b, "#6f5133", [0, y + h, 0], [s * 1.08, 0.07, s * 1.08]);
  };

  const stall = (x: number, z: number, yaw: number, canopy: string, goods: boolean) => {
    const p = at(x, z, yaw);
    p(wood, b, "#94704a", [0, 0.55, 0], [2.3, 0.12, 0.8]);
    p(wood, b, "#7c5b3a", [0, 0.27, 0.3], [2.2, 0.5, 0.1]);
    for (const sx of [-1.1, 1.1]) for (const sz of [-0.55, 0.55]) p(wood, c, "#6e5037", [sx, 1.05, sz], [0.065, 2.1, 0.065]);
    // полосатый навес
    for (let i = 0; i < 8; i++) p(cloth, b, i % 2 ? canopy : "#e8d9b4", [-1.14 + i * 0.326, 2.12, 0], [0.33, 0.05, 1.55], [0.16, 0, 0]);
    for (let i = 0; i < 8; i++) p(cloth, new THREE.ConeGeometry(1, 1, 3), i % 2 ? canopy : "#e8d9b4", [-1.14 + i * 0.326, 1.87, 0.77], [0.19, 0.22, 0.04], [Math.PI, 0, 0]);
    if (!goods) return;
    const colors = ["#c9453b", "#d9a441", "#7a3d8f", "#5d8f3a", "#b9773a"];
    for (let i = 0; i < 26; i++) {
      const s = 0.055 + rand() * 0.05;
      p(cloth, ball, colors[Math.floor((i / 26) * colors.length)], [-0.95 + (i % 13) * 0.158, 0.63 + s * 0.7, (i < 13 ? -0.14 : 0.16) + rand() * 0.06], [s, s, s]);
    }
  };

  // ── Подземный торг ──
  stall(SHOP.x, SHOP.z, Math.PI, "#b0493a", true);
  STALLS.forEach(([x, z, yaw, color]) => stall(x, z, yaw, color, true));
  barrel(36.2, 42.2); barrel(36.8, 41.2, 0.85); crate(32.2, 43); crate(32.9, 43.3, 0, 0.45); crate(32.3, 43, 0.55, 0.4);
  // общий фонарный столб с гирляндой
  {
    const p = at(MARKET_POST.x, MARKET_POST.z, 0);
    p(stone, c, "#76685a", [0, 0.18, 0], [0.6, 0.36, 0.6]);
    p(wood, c, "#6e5037", [0, 3.3, 0], [0.16, 6.6, 0.16]);
    p(glow, ball, "#ffd58a", [0, 6.8, 0], [0.34, 0.44, 0.34]);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.283 + 0.3;
      for (let i = 1; i < 14; i++) {
        const u = i / 14, r = u * 6.5, y = 6.4 - u * 1.5 - Math.sin(u * Math.PI) * 0.8;
        p(i % 2 ? glow : cloth, ball, i % 2 ? (i % 4 === 1 ? "#ffd27a" : "#8ae8c8") : "#c9453b", [Math.cos(a) * r, y, Math.sin(a) * r], i % 2 ? [0.06, 0.08, 0.06] : [0.04, 0.12, 0.09], [0, -a, 0]);
      }
    }
  }
  lantern(26, 41.5); lantern(40.5, 35, 2.2); lantern(24.5, 27);
  // стол напёрсточника
  {
    const p = at(GAMBLER_TABLE.x, GAMBLER_TABLE.z, 0);
    p(wood, c, "#8a6440", [0, 0.5, 0], [0.55, 0.08, 0.55]);
    p(wood, c, "#6e5037", [0, 0.24, 0], [0.12, 0.48, 0.12]);
    for (const dx of [-0.25, 0, 0.25]) p(cloth, new THREE.SphereGeometry(1, 12, 8, 0, 6.283, 0, Math.PI / 2), "#8a5a2c", [dx, 0.54, 0], [0.11, 0.13, 0.11]);
  }

  // ── Очаг-таверна ──
  {
    const p = at(CAMPFIRE.x, CAMPFIRE.z, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283;
      p(stone, rock, "#7d746a", [Math.cos(a) * 0.72, 0.08, Math.sin(a) * 0.72], [0.2, 0.15, 0.2], [rand(), rand() * 6, rand()]);
    }
    for (let i = 0; i < 5; i++) p(wood, c, "#4f3622", [0, 0.18, 0], [0.08, 1.05, 0.08], [Math.PI / 2 - 0.3, (i / 5) * 6.283, 0]);
    for (const a of [0.6, 2.3, 4.1]) p(wood, c, "#8a6440", [Math.sin(a) * 2.1, 0.22, Math.cos(a) * 2.1], [0.24, 1.6, 0.24], [0, a, Math.PI / 2]);
    // котелок на треноге
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283;
      p(wood, c, "#3a2a1c", [Math.cos(a) * 0.4, 0.75, Math.sin(a) * 0.4], [0.035, 1.7, 0.035], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]);
    }
    p(stone, new THREE.SphereGeometry(1, 18, 12, 0, 6.283, Math.PI * 0.35, Math.PI * 0.65), "#2e2b29", [0, 0.95, 0], [0.34, 0.3, 0.34]);
    const t = at(TAVERN_COUNTER.x, TAVERN_COUNTER.z, 2.2);
    t(wood, b, "#94704a", [0, 0.72, 0], [2.2, 0.12, 0.7]);
    t(wood, b, "#70502f", [0, 0.34, 0], [2, 0.68, 0.45]);
    for (let i = 0; i < 6; i++) t(cloth, c, i % 2 ? "#c9b28a" : "#8a5c3a", [-0.8 + i * 0.32, 0.9, 0], [0.085, 0.2, 0.085]);
    barrel(5.4, 56.4); barrel(5.2, 55.2, 0.9); barrel(8.2, 61, 1.1);
    lantern(17.2, 58.6); lantern(8.4, 50.4, 2.1);
  }

  // ── Каменоломня: ящики, крепи, рельсы ──
  crate(CRATES.x, CRATES.z, 0, 0.7); crate(CRATES.x + 0.7, CRATES.z + 0.4); crate(CRATES.x + 0.2, CRATES.z + 0.1, 0.7, 0.5);
  barrel(47.6, 20.8);
  for (const [x, z, yaw] of [[60.6, 11.8, -1.9], [57.8, 23.2, -0.7], [56.5, 6, 2.6]] as const) {
    const p = at(x, z, yaw);
    for (const sx of [-1, 1]) p(wood, c, "#7a5a3a", [sx, 1.3, 0], [0.13, 2.6, 0.13]);
    p(wood, b, "#8a6a46", [0, 2.65, 0], [2.5, 0.22, 0.28]);
    p(wood, b, "#6f5133", [0.55, 2.25, 0], [1.1, 0.1, 0.12], [0, 0, -0.75]);
    p(glow, ball, "#ffcf7a", [-0.6, 2.3, 0.1], [0.11, 0.15, 0.11]);
  }
  const track = new THREE.CatmullRomCurve3([[40, 30], [45.5, 25.5], [50, 20.5], [53, 16], [57, 11]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
  for (let i = 0; i <= 44; i++) {
    const q = track.getPointAt(i / 44), d = track.getTangentAt(i / 44);
    const p = at(q.x, q.z, Math.atan2(d.x, d.z));
    p(wood, b, "#6a4c30", [0, 0.025, 0], [0.9, 0.06, 0.18]);
    for (const sx of [-0.3, 0.3]) p(stone, b, "#8b8680", [sx, 0.08, 0], [0.06, 0.06, 0.56]);
  }
  for (let i = 0; i < 46; i++) {
    const a = rand() * 6.283, r = rand() * 1.2;
    const x = 58 + Math.cos(a) * r, z = 18 + Math.sin(a) * r, s = 0.1 + rand() * 0.22;
    at(x, z, rand() * 6)(stone, rock, rand() < 0.5 ? "#8a8178" : "#6c645c", [0, s * 0.6 + (1.2 - r) * 0.18, 0], [s, s * 0.75, s]);
  }

  // ── Мостки на озере ──
  for (let i = 0; i < 12; i++) {
    const x = PIER.x - i * 0.34;
    wood.push(part(b, i % 2 ? "#8a6a46" : "#7c5d3c", [x, caveFloor(PIER.x, PIER.z) + 0.06, PIER.z], [0, (rand() - 0.5) * 0.06, 0], [0.3, 0.07, 1.25]));
    if (i % 4 === 3) for (const dz of [-0.65, 0.65]) wood.push(part(c, "#5d432b", [x, caveFloor(PIER.x, PIER.z) - 0.1, PIER.z + dz], [0, 0, 0], [0.08, 0.8, 0.08]));
  }
  barrel(-8.4, 11.2, 0.7); lantern(-8.6, 5.6, 2);

  // ── Грядки грибницы ──
  for (const bed of BEDS) {
    const p = at(bed.x, bed.z, rand() * 6);
    p(stone, c, "#4a3424", [0, 0.02, 0], [0.5, 0.1, 0.5]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283;
      p(wood, c, "#7a5a3a", [Math.cos(a) * 0.52, 0.08, Math.sin(a) * 0.52], [0.045, 0.22, 0.045]);
    }
  }

  return { wood: mergeGeometries(wood), stone: mergeGeometries(stone), cloth: mergeGeometries(cloth), glow: mergeGeometries(glow) };
}

/** мощёная площадь торга: диск, повторяющий неровности пола */
function Paving() {
  const geo = useMemo(() => {
    const g = new THREE.RingGeometry(0.01, 9.5, 72, 28);
    g.rotateX(-Math.PI / 2);
    g.translate(MARKET_POST.x, 0, MARKET_POST.z);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const edge = THREE.MathUtils.smoothstep(Math.hypot(x - MARKET_POST.x, z - MARKET_POST.z), 8, 9.5);
      pos.setY(i, caveFloor(x, z) + 0.025 - edge * 0.04); // край уходит в землю
      c.set("#8d7258").multiplyScalar(1 - edge * 0.35).toArray(col, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.85} polygonOffset polygonOffsetFactor={-1} {...pom("cobble", { scale: 0.55, depth: 0.1 })} />
    </mesh>
  );
}

function Structures() {
  const g = useMemo(buildStructures, []);
  useEffect(() => () => Object.values(g).forEach((x) => x.dispose()), [g]);
  return (
    <group>
      <mesh geometry={g.wood} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.85} {...pom("planks", { scale: 0.9, depth: 0.035 })} />
      </mesh>
      <mesh geometry={g.stone} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.9} {...pom("rock", { scale: 1.2, depth: 0.05 })} />
      </mesh>
      <mesh geometry={g.cloth} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.75} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={g.glow}>
        <meshBasicMaterial vertexColors toneMapped />
      </mesh>
    </group>
  );
}

function Fire() {
  const ref = useRef<THREE.Group>(null);
  const y = caveFloor(CAMPFIRE.x, CAMPFIRE.z);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    ref.current?.children.forEach((c, i) => {
      c.scale.y = 0.75 + Math.sin(t * (9 + i * 2.3) + i) * 0.22;
      c.rotation.y = t * (1 + i * 0.3);
    });
  });
  return (
    <group ref={ref} position={[CAMPFIRE.x, y + 0.12, CAMPFIRE.z]}>
      {[[0, 0, 0.3, 0.8, "#ff6a1e"], [0.17, 0.08, 0.18, 0.55, "#ff9a2e"], [-0.14, -0.1, 0.17, 0.6, "#ffb23e"], [0.02, -0.04, 0.12, 0.45, "#ffe9a0"]].map(([x, z, r, h, color], i) => (
        <mesh key={i} position={[x as number, 0, z as number]}>
          <coneGeometry args={[r as number, h as number, 7, 1, true]} />
          <meshBasicMaterial color={new THREE.Color(color as string).multiplyScalar(3)} transparent opacity={0.75} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

// ── Рудные жилы и грибы на грядках ──────────────────────────────────────
function WorkSpots() {
  const veins = useRef<(THREE.Group | null)[]>([]);
  const beds = useRef<(THREE.Group | null)[]>([]);
  const geo = useMemo(() => ({
    rock: rockGeometry(9, 3),
    gem: new THREE.OctahedronGeometry(1, 0),
    stem: new THREE.CylinderGeometry(0.06, 0.09, 0.3, 10),
    cap: mushroomGeometry("#6fe0b0", false),
  }), []);
  useFrame((_, dt) => {
    grotto.veins.forEach((v, i) => {
      const g = veins.current[i];
      if (!g) return;
      v.shake = Math.max(0, v.shake - dt * 4);
      g.position.x = VEINS[i].x + Math.sin(v.shake * 40) * v.shake * 0.06;
      const ready = v.readyAt <= refs.time;
      g.children[0].scale.setScalar(ready ? 0.62 - v.hits * 0.04 : 0.32);
      for (let k = 1; k < g.children.length; k++) g.children[k].visible = ready && k > v.hits;
    });
    grotto.beds.forEach((readyAt, i) => {
      const g = beds.current[i];
      if (g) g.scale.setScalar(1 - THREE.MathUtils.clamp((readyAt - refs.time) / 35, 0, 1) * 0.85);
    });
  });
  return (
    <group>
      {VEINS.map((v, i) => (
        <group key={i} ref={(g) => { veins.current[i] = g; }} position={[v.x, caveFloor(v.x, v.z), v.z]}>
          <mesh geometry={geo.rock} position={[0, 0.3, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#6d645c" roughness={0.9} {...pom("rock", { scale: 1.3, depth: 0.1 })} />
          </mesh>
          {Array.from({ length: 5 }, (_, k) => {
            const a = k * 1.3 + i;
            return (
              <mesh key={k} geometry={geo.gem} position={[Math.cos(a) * 0.42, 0.45 + (k % 3) * 0.17, Math.sin(a) * 0.42]} rotation={[Math.sin(a) * 0.7, a, -Math.cos(a) * 0.7]} scale={[0.09, 0.24, 0.09]}>
                <meshStandardMaterial color="#ffc85a" emissive="#ff9a20" emissiveIntensity={1.1} roughness={0.2} metalness={0.4} />
              </mesh>
            );
          })}
        </group>
      ))}
      {BEDS.map((b, i) => (
        <group key={i} ref={(g) => { beds.current[i] = g; }} position={[b.x, caveFloor(b.x, b.z) + 0.06, b.z]}>
          {[[0, 0, 1], [0.24, 0.12, 0.6], [-0.18, 0.2, 0.7]].map(([x, z, s], k) => (
            <group key={k} position={[x, 0, z]} scale={s}>
              <mesh geometry={geo.stem} position={[0, 0.15, 0]}><meshStandardMaterial color="#d8cfb8" roughness={0.8} /></mesh>
              <mesh geometry={geo.cap} position={[0, 0.3, 0]} scale={0.55}><meshStandardMaterial color="#8af0c4" emissive="#3fd69a" emissiveIntensity={0.9} roughness={0.4} /></mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

// ── Жители ──────────────────────────────────────────────────────────────
type Gear = "apron" | "helmet" | "cap" | "shawl" | "straw" | "hood";

function dress(r: ReturnType<typeof createRatRig>, gear: Gear[], color: string) {
  const bones = r.rig.bones;
  const std = (c: string, extra?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...extra });
  const add = (bone: string, geo: THREE.BufferGeometry, mat: THREE.Material, pos: V3, rot: V3 = [0, 0, 0], sc: V3 = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos).sub(r.rig.bind[bone]);
    m.rotation.set(...rot);
    m.scale.set(...sc);
    m.castShadow = true;
    bones[bone].add(m);
  };
  const dome = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const g of gear) {
    if (g === "helmet") {
      add("head", dome, std("#e0a62c", { metalness: 0.4, roughness: 0.45 }), [0, 1.13, 0.14], [-0.15, 0, 0], [0.135, 0.11, 0.14]);
      add("head", new THREE.SphereGeometry(0.035, 10, 8), std("#fff3c0", { emissive: "#ffd060", emissiveIntensity: 2.5 }), [0, 1.17, 0.28]);
    }
    if (g === "cap") add("head", dome, std(color), [0, 1.13, 0.12], [-0.3, 0, 0], [0.13, 0.085, 0.15]);
    if (g === "straw") {
      add("head", new THREE.CylinderGeometry(0.22, 0.23, 0.02, 20), std("#d8b766"), [0, 1.16, 0.1], [-0.2, 0, 0]);
      add("head", dome, std("#c9a452"), [0, 1.165, 0.1], [-0.2, 0, 0], [0.11, 0.1, 0.11]);
    }
    if (g === "apron") add("chest", new THREE.CylinderGeometry(0.17, 0.23, 0.34, 18, 1, true, -1.1, 2.2), std(color, { side: THREE.DoubleSide }), [0, 0.52, 0.03]);
    if (g === "shawl") add("chest", new THREE.ConeGeometry(0.24, 0.22, 18, 1, true), std(color, { side: THREE.DoubleSide }), [0, 0.76, 0]);
    if (g === "hood") add("head", new THREE.SphereGeometry(1, 18, 12, Math.PI * 0.95, Math.PI * 1.1, 0, Math.PI * 0.65), std(color, { side: THREE.DoubleSide }), [0, 1.06, 0.1], [0, 0, 0], [0.17, 0.17, 0.17]);
  }
}

interface MouseProps {
  look: "elder" | "mila";
  scale: number;
  gear: Gear[];
  color?: string;
  seed: number;
  /** обновляет позу жителя; возвращает позицию и что он делает */
  drive: (t: number, dt: number) => { x: number; z: number; yaw: number; speed?: number; emote?: Emote; talking?: boolean; gnaw?: boolean };
  children?: ReactNode;
}

function Mouse({ look, scale, gear, color = "#8a5a3a", seed, drive, children }: MouseProps) {
  const graphics = useGame((s) => s.graphics);
  const rat = useMemo(() => {
    const r = createRatRig(graphics === "low" ? "low" : "medium", PALETTES[look], look);
    dress(r, gear, color);
    r.rig.group.scale.setScalar(scale);
    return r;
  }, [graphics, look]);
  useEffect(() => () => rat.dispose(), [rat]);
  const g = useRef<THREE.Group>(null);
  const input = useRef(defaultInput());
  useFrame((st, raw) => {
    const o = g.current, p = refs.player;
    if (!o || !p.underground) return;
    const dt = Math.min(raw, 0.05);
    const a = drive(st.clock.elapsedTime + seed, dt);
    const y = caveFloor(a.x, a.z);
    o.position.set(a.x, y, a.z);
    o.rotation.y += Math.atan2(Math.sin(a.yaw - o.rotation.y), Math.cos(a.yaw - o.rotation.y)) * Math.min(1, dt * 7);
    // далёких не анимируем — ради кадров
    if (Math.hypot(a.x - p.x, a.z - p.z) > 34) return;
    const inp = input.current;
    inp.speed = a.speed ?? 0;
    inp.floorY = y;
    inp.emote = a.emote ?? "idle";
    inp.talking = !!a.talking;
    inp.gnaw = !!a.gnaw;
    rat.update(dt, st.clock.elapsedTime + seed, inp);
  });
  return (
    <group ref={g}>
      <primitive object={rat.rig.group} />
      {children}
    </group>
  );
}

/** житель, с которым можно поговорить */
function Keeper({ id, ...props }: { id: GrottoNpcId; look: "elder" | "mila"; scale: number; gear: Gear[]; color?: string; seed: number; idle: Emote[] }) {
  const s = SPOTS[id];
  return (
    <Mouse
      {...props}
      drive={(t) => {
        const p = refs.player, d = useGame.getState().dialogue;
        const mine = d?.npcId === id;
        const near = mine || Math.hypot(p.x - s.x, p.z - s.z) < 4;
        const line = mine ? d!.lines[d!.index] : null;
        return {
          x: s.x, z: s.z,
          yaw: near ? Math.atan2(p.x - s.x, p.z - s.z) : s.yaw,
          emote: line ? (line.speaker === "npc" ? line.emote ?? "explain" : "nod") : near ? "wave" : props.idle[Math.floor(t / 5) % props.idle.length],
          talking: mine && refs.talking === "npc",
        };
      }}
    />
  );
}

/** рабочий с киркой у стены */
function Miner({ at, face, seed, look }: { at: [number, number]; face: [number, number]; seed: number; look: "elder" | "mila" }) {
  const pick = useRef<THREE.Group>(null);
  const spark = useRef<THREE.Mesh>(null);
  const yaw = Math.atan2(face[0] - at[0], face[1] - at[1]);
  return (
    <Mouse
      look={look}
      scale={0.82}
      gear={["helmet", "apron"]}
      color="#5a4a3a"
      seed={seed}
      drive={(t) => {
        // замах медленный, удар быстрый; время от времени — передышка
        const resting = t % 17 > 13.5;
        const c = (t % 1.25) / 1.25;
        const swing = resting ? 0.2 : c < 0.72 ? -1.15 * Math.sin((c / 0.72) * (Math.PI / 2)) : -1.15 + ((c - 0.72) / 0.28) * 2.45;
        if (pick.current) pick.current.rotation.x = swing;
        if (spark.current) spark.current.visible = !resting && c > 0.96;
        return { x: at[0], z: at[1], yaw, emote: resting ? "think" : "idle" };
      }}
    >
      <group ref={pick} position={[0.2, 0.55, 0.22]}>
        <mesh position={[0, 0.27, 0]} castShadow><cylinderGeometry args={[0.022, 0.028, 0.58, 8]} /><meshStandardMaterial color="#7a5636" roughness={0.9} /></mesh>
        <mesh position={[0, 0.55, 0.01]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.012, 0.045, 0.2, 6]} /><meshStandardMaterial color="#aeb4bc" metalness={0.85} roughness={0.35} /></mesh>
        <mesh position={[0, 0.55, 0.15]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.001, 0.028, 0.14, 6]} /><meshStandardMaterial color="#aeb4bc" metalness={0.85} roughness={0.35} /></mesh>
      </group>
      <mesh ref={spark} position={[0.2, 0.25, 0.75]} visible={false}>
        <icosahedronGeometry args={[0.07, 0]} />
        <meshBasicMaterial color={[6, 3.5, 1]} />
      </mesh>
    </Mouse>
  );
}

/** житель, ходящий по маршруту туда-обратно */
function Walker({ path, speed, pause, seed, look, gear, color, children }: { path: [number, number][]; speed: number; pause: number; seed: number; look: "elder" | "mila"; gear: Gear[]; color: string; children?: ReactNode }) {
  const s = useRef({ x: path[0][0], z: path[0][1], i: 1, dir: 1, wait: 0, yaw: 0 });
  return (
    <Mouse
      look={look}
      scale={0.8}
      gear={gear}
      color={color}
      seed={seed}
      drive={(_, dt) => {
        const q = s.current, p = refs.player;
        const [tx, tz] = path[q.i];
        const d = Math.hypot(tx - q.x, tz - q.z);
        if (Math.hypot(p.x - q.x, p.z - q.z) < 1.5) return { x: q.x, z: q.z, yaw: Math.atan2(p.x - q.x, p.z - q.z), emote: "wave" };
        if (q.wait > 0) { q.wait -= dt; return { x: q.x, z: q.z, yaw: q.yaw, emote: "think" }; }
        if (d < 0.15) {
          if (q.i === 0 || q.i === path.length - 1) { q.dir = -q.dir; q.wait = pause; }
          q.i += q.dir;
          return { x: q.x, z: q.z, yaw: q.yaw };
        }
        const m = Math.min(d, speed * dt);
        q.x += ((tx - q.x) / d) * m;
        q.z += ((tz - q.z) / d) * m;
        q.yaw = Math.atan2(tx - q.x, tz - q.z);
        return { x: q.x, z: q.z, yaw: q.yaw, speed };
      }}
    >
      {children}
    </Mouse>
  );
}

function Cart() {
  return (
    <group position={[0, 0, 0.75]}>
      <mesh position={[0, 0.34, 0]} castShadow><boxGeometry args={[0.55, 0.28, 0.7]} /><meshStandardMaterial color="#7a5a3a" {...pom("planks", { scale: 1.6, depth: 0.02 })} /></mesh>
      {[-0.31, 0.31].flatMap((x) => [-0.22, 0.22].map((z) => (
        <mesh key={`${x}${z}`} position={[x, 0.16, z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.13, 0.13, 0.06, 14]} /><meshStandardMaterial color="#48403a" metalness={0.6} roughness={0.4} /></mesh>
      )))}
      {[[-0.12, 0.1], [0.12, -0.08], [0.02, 0.2], [-0.08, -0.2], [0.14, 0.16]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.52, z]} rotation={[i, i * 2, 0]} scale={0.13}><dodecahedronGeometry /><meshStandardMaterial color={i % 2 ? "#8a8178" : "#c99a45"} roughness={0.7} flatShading /></mesh>
      ))}
    </group>
  );
}

/** ящик на спине Пипа во время доставки */
function CarriedCrate() {
  const ref = useRef<THREE.Mesh>(null);
  const carry = useGame((s) => s.carry);
  useFrame(() => {
    const p = refs.player;
    ref.current?.position.set(p.x - Math.sin(p.yaw) * 0.18, p.y + 1.45, p.z - Math.cos(p.yaw) * 0.18);
    if (ref.current) ref.current.rotation.y = p.yaw;
  });
  if (!carry) return null;
  return (
    <mesh ref={ref} castShadow userData={{ noFade: true }}>
      <boxGeometry args={[0.42, 0.34, 0.42]} />
      <meshStandardMaterial color="#a27c4e" {...pom("planks", { scale: 2, depth: 0.015 })} />
    </mesh>
  );
}

export function GrottoLife({ graphics }: { graphics: string }) {
  return (
    <group>
      <Structures />
      <Paving />
      <Fire />
      <WorkSpots />
      <CarriedCrate />
      <group userData={{ noFade: true }}>
        <Keeper id="g_frosya" look="mila" scale={0.92} gear={["shawl", "apron"]} color="#b0493a" seed={1} idle={["idle", "explain", "lookFar"]} />
        <Keeper id="g_kuzma" look="elder" scale={1} gear={["helmet", "apron"]} color="#3f4a58" seed={4} idle={["lookFar", "explain", "think"]} />
        <Keeper id="g_sonya" look="mila" scale={0.8} gear={["straw", "apron"]} color="#4f7a4a" seed={7} idle={["think", "idle", "nod"]} />
        <Keeper id="g_nalim" look="elder" scale={0.94} gear={["straw"]} seed={9} idle={["think", "idle", "lookFar"]} />
        <Keeper id="g_pelageya" look="mila" scale={0.98} gear={["apron", "cap"]} color="#c9a67a" seed={11} idle={["idle", "nod", "explain"]} />
        <Keeper id="g_nil" look="elder" scale={0.88} gear={["hood"]} color="#4a4468" seed={13} idle={["think", "think", "lookFar"]} />
        <Keeper id="g_us" look="elder" scale={0.82} gear={["cap", "shawl"]} color="#7a2f4a" seed={17} idle={["excited", "explain", "idle"]} />

        <Miner at={[60.7, 15.6]} face={[61.6, 15.5]} seed={0} look="elder" />
        <Miner at={[59.1, 20.5]} face={[59.8, 21.2]} seed={5.4} look="mila" />
        <Miner at={[53.8, 5.9]} face={[54, 5]} seed={11.8} look="elder" />

        {graphics !== "low" && (
          <>
            {/* возчик с тележкой: каменоломня ⇄ торг */}
            <Walker path={[[56, 12.6], [52, 17], [47.5, 23.5], [42, 29], [36, 33]]} speed={1.3} pause={4} seed={2} look="elder" gear={["cap"]} color="#40606a">
              <Cart />
            </Walker>
            {/* покупательница и посыльный */}
            <Walker path={[[34, 38.6], [27.5, 37], [26, 31], [33, 27]]} speed={0.9} pause={6} seed={6} look="mila" gear={["shawl"]} color="#3f6f9a" />
            <Walker path={[[10, 52.5], [17, 52.5], [22, 44], [27, 37]]} speed={1.7} pause={3} seed={8} look="mila" gear={["cap"]} color="#8a7a2a" />
          </>
        )}
      </group>
    </group>
  );
}

import { padLift } from "./pads";
// Предметы и мини-игры: семечки, жёлуди, кристаллы, диковинки, ягоды, паутины, забег.
import { pom } from "./gfx/pom";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { sprigCluster, sprigMaterial } from "./gfx/foliageTextures";
import { acornGeometry, part, mergeGeometries, blade, paint } from "./gfx/geometry";
import { ITEMS, SEEDS, GNAW_SPOTS, RACE_POINTS, NPC_SPOTS, groundHeight, type Item } from "./world";
import { caveFloor } from "./cave";
import { rng } from "./noise";
import { refs, useGame } from "./store";

const itemY = (x: number, z: number, under: boolean) => (under ? caveFloor(x, z) : groundHeight(x, z));

function useAssets() {
  return useMemo(() => {
    /** горстка подсолнечных и тыквенных семечек, лежащих на земле */
    const seed = () => {
      const base = new THREE.SphereGeometry(1, 28, 18);
      const rand = rng(7);
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 5; i++) {
        const g = base.clone();
        const pumpkin = i === 4;
        const pos = g.attributes.position;
        for (let k = 0; k < pos.count; k++) {
          // капля: острый носик спереди
          const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
          const taper = z > 0 ? 1 - z * z * 0.7 : 1;
          pos.setXYZ(k, x * 0.085 * taper, y * 0.038 * taper, z * 0.15);
        }
        g.computeVertexNormals();
        paint(g, (x, _y, z, _n, c) => {
          if (pumpkin) c.set(Math.abs(x) > 0.062 || Math.abs(z) > 0.125 ? "#b9a56e" : "#d8d2a8");
          else c.set(Math.sin(x * 150 + z * 4) > 0.45 ? "#c9bfa6" : "#2a231d");
        });
        const a = i * 1.45 + rand();
        const r = i === 0 ? 0 : 0.13 + rand() * 0.07;
        g.deleteAttribute("uv");
        g.rotateZ((rand() - 0.5) * 0.5);
        g.rotateY(rand() * 6.28);
        g.translate(Math.cos(a) * r, 0.036 + (i === 0 ? 0.035 : 0), Math.sin(a) * r);
        parts.push(g);
      }
      return mergeGeometries(parts);
    };
    const crystal = () => {
      const g = new THREE.OctahedronGeometry(1, 0);
      return mergeGeometries([part(g, "#bfe8ff", [0, 0, 0], [0, 0, 0], [0.13, 0.3, 0.13]), part(g, "#d6b8ff", [0.14, -0.1, 0.03], [0, 0, -0.5], [0.07, 0.18, 0.07]), part(g, "#c6fff0", [-0.13, -0.12, -0.02], [0.2, 0, 0.55], [0.06, 0.15, 0.06])]);
    };
    const ring = new THREE.TorusGeometry(0.19, 0.045, 14, 40);
    return {
      seed: seed(), acorn: acornGeometry(), crystal: crystal(), ring,
      ball: new THREE.SphereGeometry(0.19, 32, 24),
      bush: sprigCluster(91, 34, 0.85, 0.85),
      bushMat: sprigMaterial("broad", "#1d3812", "#5c8a2c"),
      berry: (() => {
        const rand = rng(14);
        const s = new THREE.SphereGeometry(0.055, 12, 10);
        const parts: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * 6.28 + rand(), y = 0.35 + rand() * 0.45, R = 0.66 + rand() * 0.18;
          for (let k = 0; k < 6; k++)
            parts.push(part(s, rand() < 0.3 ? "#8d1f55" : "#4a164a", [Math.cos(a) * R + (rand() - 0.5) * 0.12, y + (rand() - 0.5) * 0.12, Math.sin(a) * R + (rand() - 0.5) * 0.12]));
        }
        return mergeGeometries(parts);
      })(),
    };
  }, []);
}
type Assets = ReturnType<typeof useAssets>;

const TRINKET_COLOR = ["#c98a3a", "#66d6e0", "#9a7a52", "#dfe4ea", "#e0b23a"];

function Pickup({ id, x, z, under, kind, a, index }: { id: string; x: number; z: number; under: boolean; kind: "seed" | "acorn" | "crystal" | "trinket"; a: Assets; index: number }) {
  const ref = useRef<THREE.Group>(null);
  // предметы просто лежат на земле: без свечения, парения и вращения
  const y = itemY(x, z, under) + (under ? 0 : padLift(x, z)) + (kind === "seed" ? 0 : kind === "trinket" ? 0.08 : 0.17);
  useFrame(() => {
    if (ref.current) ref.current.visible = !refs.collectedSeeds.has(id);
  });
  return (
    <group ref={ref} position={[x, y, z]} rotation={[0, x * 3.1 + z, 0]}>
      {kind === "seed" && (
        <mesh geometry={a.seed} castShadow receiveShadow scale={1.15}>
          <meshStandardMaterial vertexColors roughness={0.55} />
        </mesh>
      )}
      {kind === "acorn" && (
        <mesh geometry={a.acorn} scale={1.15} castShadow receiveShadow rotation={[1.2, 0, 0.3]}>
          <meshPhysicalMaterial vertexColors roughness={0.45} clearcoat={0.4} />
        </mesh>
      )}
      {kind === "crystal" && (
        <mesh geometry={a.crystal} castShadow>
          <meshStandardMaterial vertexColors roughness={0.12} metalness={0.3} flatShading />
        </mesh>
      )}
      {kind === "trinket" && (
        <mesh geometry={index === 1 ? a.ball : a.ring} rotation={[index === 1 ? 0 : 1.35, 0, 0]} castShadow receiveShadow>
          <meshPhysicalMaterial color={TRINKET_COLOR[index]} roughness={0.3} metalness={index === 1 ? 0.1 : 0.85} clearcoat={0.6} />
        </mesh>
      )}
    </group>
  );
}

function Berry({ item, a }: { item: Item; a: Assets }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = (refs.berryReady[item.id] ?? 0) <= refs.time;
  });
  return (
    <group position={[item.x, groundHeight(item.x, item.z), item.z]}>
      <mesh geometry={a.bush} material={a.bushMat} position={[0, 0.5, 0]} scale={[0.8, 0.65, 0.8]} castShadow receiveShadow userData={{ noAO: true }} />
      <mesh ref={ref} geometry={a.berry} castShadow>
        <meshPhysicalMaterial vertexColors roughness={0.15} clearcoat={1} />
      </mesh>
    </group>
  );
}

// ── Паутина с пленной бабочкой ───────────────────────────────────────────
function webGeometry(seed: number) {
  const rand = rng(seed);
  const pts: number[] = [];
  const R = 1.1, N = 13;
  const p = (i: number, r: number) => {
    const a = (i / N) * 6.2832;
    return [Math.cos(a) * r, 1.15 + Math.sin(a) * r, Math.sin(i * 3 + r * 5) * 0.03];
  };
  for (let i = 0; i < N; i++) pts.push(0, 1.15, 0, ...p(i, R * 1.25));
  for (let k = 1; k <= 8; k++) {
    const r = (k / 8) * R;
    for (let i = 0; i < N; i++) {
      const a = p(i, r), b = p(i + 1, r * (0.95 + rand() * 0.08));
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.05 * (k / 8), 0];
      pts.push(...a, ...m, ...m, ...b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

function wingGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.1, 0.34, 0.46, 0.4, 0.42, 0.14);
  s.bezierCurveTo(0.4, 0.02, 0.2, 0.02, 0.2, 0);
  s.bezierCurveTo(0.34, -0.05, 0.34, -0.3, 0.14, -0.28);
  s.bezierCurveTo(0.04, -0.24, 0.01, -0.1, 0, 0);
  const g = new THREE.ShapeGeometry(s, 16);
  paint(g, (x, y, _z, _n, c) => {
    const d = Math.hypot(x, y);
    c.set(d > 0.36 ? "#1d1208" : "#ffffff");
    if (Math.hypot(x - 0.27, y - 0.17) < 0.055) c.set("#1d1208");
  });
  return g;
}

function Web({ id, x, z, color, wing }: { id: string; x: number; z: number; color: string; wing: THREE.BufferGeometry }) {
  const web = useRef<THREE.Group>(null);
  const fly = useRef<THREE.Group>(null);
  const wings = useRef<(THREE.Mesh | null)[]>([]);
  const freedAt = useRef(-1);
  const geo = useMemo(() => webGeometry(id.length * 31 + Math.round(x)), [id, x]);
  useEffect(() => () => geo.dispose(), [geo]);
  const y = groundHeight(x, z);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    const free = refs.gnawed.has(id);
    if (web.current) web.current.visible = !free;
    if (!fly.current) return;
    if (!free) {
      freedAt.current = -1;
      fly.current.position.set(0, 1.15 + Math.sin(t * 13) * 0.015, 0.08);
      wings.current.forEach((w, i) => w && (w.rotation.y = (i ? 1 : -1) * (0.25 + Math.abs(Math.sin(t * 2.5)) * 0.2) + (i ? 0 : Math.PI)));
    } else {
      if (freedAt.current < 0) freedAt.current = t;
      const k = Math.min(1, (t - freedAt.current) / 3);
      const a = t * 1.3 + x;
      fly.current.position.set(Math.cos(a) * 1.6 * k, 1.15 + k * 0.9 + Math.sin(t * 3.1) * 0.2, Math.sin(a) * 1.6 * k);
      fly.current.rotation.y = -a;
      wings.current.forEach((w, i) => w && (w.rotation.y = (i ? 1 : -1) * Math.sin(t * 16) * 1.1 + (i ? 0 : Math.PI)));
    }
  });
  return (
    <group position={[x, y, z]} rotation={[0, x, 0]}>
      <group ref={web}>
        <lineSegments geometry={geo}>
          <lineBasicMaterial color="#e8f0f4" transparent opacity={0.7} />
        </lineSegments>
        {[-1.35, 1.35].map((o) => (
          <mesh key={o} position={[o, 1, 0]} rotation={[0, 0, -o * 0.1]} castShadow>
            <cylinderGeometry args={[0.05, 0.1, 2.3, 8]} />
            <meshStandardMaterial {...pom("wood", { scale: 1.1, depth: 0.07 })} color="#5a432d" roughness={1} />
          </mesh>
        ))}
      </group>
      <group ref={fly}>
        <mesh>
          <capsuleGeometry args={[0.025, 0.22, 4, 8]} />
          <meshStandardMaterial color="#231a12" />
        </mesh>
        {[0, 1].map((i) => (
          <mesh key={i} ref={(m) => { wings.current[i] = m; }} geometry={wing}>
            <meshStandardMaterial color={color} vertexColors emissive={color} emissiveIntensity={0.18} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// ── Забег ────────────────────────────────────────────────────────────────
function Race() {
  const on = useGame((s) => s.raceOn);
  const idx = useGame((s) => s.raceIdx);
  const rings = useRef<THREE.Group>(null);
  useFrame((st) => {
    rings.current?.children.forEach((c) => (c.rotation.y = st.clock.elapsedTime * 1.2));
  });
  const flag = useMemo(() => {
    const x = NPC_SPOTS.snail.x + 1.8, z = NPC_SPOTS.snail.z - 1.4;
    const y = groundHeight(x, z);
    return mergeGeometries([
      part(new THREE.CylinderGeometry(0.04, 0.06, 2.2, 8), "#7a5a3a", [x, y + 1.1, z]),
      blade([[x, y + 1.95, z], [x + 0.45, y + 2, z + 0.05], [x + 0.95, y + 1.85, z]], 0.26, "#e2563a", "#f2b63a", 8),
    ]);
  }, []);
  return (
    <group>
      <mesh geometry={flag} castShadow>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
      {on && (
        <group ref={rings}>
          {RACE_POINTS.map(([x, z], i) =>
            i < idx || i > idx + 1 ? null : (
              <group key={i} position={[x, groundHeight(x, z) + 1.25, z]}>
                <mesh>
                  <torusGeometry args={[1.15, i === idx ? 0.09 : 0.05, 12, 48]} />
                  <meshBasicMaterial color={i === idx ? "#ffd34a" : "#8ab8ff"} toneMapped={false} />
                </mesh>
              </group>
            )
          )}
        </group>
      )}
    </group>
  );
}

export function SurfaceActivities() {
  const a = useAssets();
  const wing = useMemo(wingGeo, []);
  const webs = GNAW_SPOTS.filter((g) => g.id.startsWith("web"));
  return (
    <group>
      {SEEDS.filter((s) => !s.under).map((s, i) => <Pickup key={s.id} {...s} kind="seed" a={a} index={i} />)}
      {(["acorn", "trinket"] as const).map((kind) =>
        ITEMS.filter((i) => i.kind === kind).map((it, i) => <Pickup key={it.id} id={it.id} x={it.x} z={it.z} under={false} kind={kind} a={a} index={i} />)
      )}
      {ITEMS.filter((i) => i.kind === "berry").map((it) => <Berry key={it.id} item={it} a={a} />)}
      {webs.map((w, i) => <Web key={w.id} id={w.id} x={w.x} z={w.z} color={["#ff9a2a", "#59c4ff", "#f06ac0", "#ffe14a"][i]} wing={wing} />)}
      <Race />
    </group>
  );
}

export function CaveActivities() {
  const a = useAssets();
  return (
    <group>
      {SEEDS.filter((s) => s.under).map((s, i) => <Pickup key={s.id} {...s} kind="seed" a={a} index={i} />)}
      {ITEMS.filter((i) => i.kind === "crystal").map((it, i) => <Pickup key={it.id} id={it.id} x={it.x} z={it.z} under kind="crystal" a={a} index={i} />)}
    </group>
  );
}

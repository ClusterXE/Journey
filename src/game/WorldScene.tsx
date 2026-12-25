// Сборка мира: поверхность, норы, свет и атмосфера.
import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Grass, Litter, Tree, rng, dotTexture } from "./Foliage";
import { Puddle } from "./Cutscene";
import { Terrain } from "./Terrain";
import { Flora } from "./Flora";
import { Horizon } from "./Horizon";
import { Burrow } from "./Grotto";
import { SurfaceActivities, CaveActivities } from "./Activities";
import { SUN_DIR, SUN_COLOR, SUN_INTENSITY, FOG_COLOR } from "./gfx/env";
import { worldRock, mergeGeometries, blendWithGround } from "./gfx/geometry";
import { groundHeight, streamCenter, TREES, BURROW_PORTALS } from "./world";
import { Biomes } from "./Biomes";
import { Villagers } from "./Villagers";
import { fbm2 } from "./noise";
import { refs, useGame } from "./store";

const earthNoise = (x: number, z: number) => (fbm2(x, z) - 0.5) * 2;

// ── Ручей ──
function Stream() {
  const { geo, normals } = useMemo(() => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const N = 600, W = 6;
    for (let i = 0; i <= N; i++) {
      const x = -86 + (i / N) * 172;
      const zc = -20 - Math.sin(x * 0.08) * 3;
      const level = groundHeight(x, zc) + 0.3;
      for (let j = 0; j <= W; j++) {
        const z = zc + (j / W - 0.5) * 3.6;
        const bank = j === 0 || j === W ? -0.05 : 0.3;
        const sink = Math.max(0, Math.abs(x) - 74) * 0.08; // концы уходят в землю
        pos.push(x, Math.min(level, groundHeight(x, z) + bank) - sink, z);
        uv.push(x / 4, z / 4);
        if (i < N && j < W) {
          const a = i * (W + 1) + j, b = a + W + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // карта нормалей ряби
    const S = 128, data = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const a = (x / S) * Math.PI * 2, b = (y / S) * Math.PI * 2;
        const nx = Math.cos(a * 3 + b) * 0.25 + Math.cos(a * 5 - b * 4) * 0.18;
        const ny = Math.cos(b * 4 + a * 2) * 0.25 + Math.sin(b * 7 - a * 3) * 0.14;
        const l = Math.hypot(nx, ny, 1);
        data.set([((nx / l) * 0.5 + 0.5) * 255, ((ny / l) * 0.5 + 0.5) * 255, (1 / l) * 255, 255], (y * S + x) * 4);
      }
    const normals = new THREE.DataTexture(data, S, S);
    normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
    normals.magFilter = THREE.LinearFilter;
    normals.needsUpdate = true;
    return { geo, normals };
  }, []);
  useFrame((_, dt) => { normals.offset.x += dt * 0.12; normals.offset.y += dt * 0.04; });
  return (
    <group>
      <mesh geometry={geo} receiveShadow>
        <meshPhysicalMaterial color="#4f9fc8" transparent opacity={0.82} roughness={0.08} metalness={0.2} clearcoat={1} normalMap={normals} />
      </mesh>
      {/* кувшинки — платформа для прыжков */}
      {[-18, -14, -10, -6].map((x) => [x, streamCenter(x)]).map(([x, z], i) => (
        <mesh key={i} position={[x, groundHeight(x, z) + 0.32, z]} rotation={[-Math.PI / 2, 0, i * 2]} receiveShadow>
          <circleGeometry args={[0.9, 32, 0.3, Math.PI * 2 - 0.3]} />
          <meshStandardMaterial color="#3f8a4a" roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

// ── Порталы (норы-входы) ──
function Portals() {
  const mound = useMemo(() => {
    const g = new THREE.SphereGeometry(2.2, 72, 48);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const soil = new THREE.Color("#5f4a34"), light = new THREE.Color("#8a6e4c"), turf = new THREE.Color("#4d7434"), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = earthNoise(x * 3.1, z * 3.3 + y * 2) * 0.09 + (Math.sin(x * 9 + y * 7) * Math.sin(z * 8 - y * 5)) * 0.035;
      const k = 1 + n;
      pos.setXYZ(i, x * k, y * k * 0.46, z * k);
      c.copy(soil).lerp(light, THREE.MathUtils.clamp(0.5 + n * 5, 0, 1));
      c.lerp(turf, THREE.MathUtils.smoothstep(y / 2.2 + n * 2.5 - (z > 0 ? z * 0.12 : 0), 0.55, 0.9));
      c.toArray(col, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  // каждый холмик смешивается с цветом земли под ним
  const mounds = useMemo(() => BURROW_PORTALS.map((p) => {
    const y = groundHeight(p.top.x, p.top.z);
    const g = mound.clone().translate(p.top.x, y + 0.05, p.top.z);
    blendWithGround(g, 0.5);
    return g.translate(-p.top.x, -y - 0.05, -p.top.z);
  }), [mound]);
  return (
    <group>
      {BURROW_PORTALS.map((p, i) => {
        const y = groundHeight(p.top.x, p.top.z);
        return (
          <group key={p.id} position={[p.top.x, y, p.top.z]}>
            {/* холмик */}
            <mesh geometry={mounds[i]} position={[0, 0.05, 0]} castShadow receiveShadow>
              <meshStandardMaterial vertexColors roughness={1} />
            </mesh>
            {/* дыра */}
            <mesh position={[0, 0.55, 0.9]} rotation={[-0.5, 0, 0]}>
              <circleGeometry args={[0.85, 18]} />
              <meshBasicMaterial color="#050403" />
            </mesh>
            <mesh position={[0, 0.55, 0.92]} rotation={[-0.5, 0, 0]}>
              <torusGeometry args={[0.85, 0.16, 8, 18]} />
              <meshStandardMaterial color="#7a5c3e" roughness={0.9} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// ── Гора + город ──
function MountainAndCity() {
  const peakY = groundHeight(0, -92);
  const peakRocks = useMemo(() => mergeGeometries([[-6.5, -87, 2.2], [6.5, -90, 1.8], [7.5, -98, 2.5], [-7, -95, 1.4]].map(([x, z, s], i) => worldRock(x, z, s, i + 3))), []);
  return (
    <group>
      {/* скалы пика — гладко затенённые, слитые с землёй */}
      <mesh geometry={peakRocks} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      {/* смотровая площадка */}
      <mesh position={[0, peakY - 0.22, -92]} receiveShadow>
        <cylinderGeometry args={[3.4, 3.8, 0.5, 18]} />
        <meshStandardMaterial color="#a9adb6" roughness={0.9} />
      </mesh>
      {/* зарево Тёплого Города — видно из-за горы */}
      <sprite position={[0, peakY + 3, -175]} scale={[120, 42, 1]} userData={{ noAO: true }}>
        <spriteMaterial map={dotTexture()} color="#ff9c45" transparent opacity={0.4} depthWrite={false} fog={false} />
      </sprite>
      {/* город за горой */}
      <group position={[0, 1, -163]} scale={[1.25, 1.45, 1.25]}>
        <City />
      </group>
    </group>
  );
}

function City() {
  const baseY = 6;
  const buildings = useMemo(() => {
    const arr: { x: number; z: number; w: number; h: number; d: number; c: string }[] = [];
    for (let i = 0; i < 42; i++) {
      const x = (Math.random() - 0.5) * 90;
      const z = (Math.random() - 0.5) * 36;
      arr.push({
        x, z,
        w: 3 + Math.random() * 5,
        h: 4 + Math.random() * 12,
        d: 3 + Math.random() * 5,
        c: Math.random() > 0.5 ? "#3a4a63" : "#4a4258",
      });
    }
    return arr;
  }, []);
  // освещённые окна
  const windows = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = 64; cv.height = 128;
    const c = cv.getContext("2d")!;
    c.fillStyle = "#000"; c.fillRect(0, 0, 64, 128);
    const rand = rng(8);
    for (let y = 6; y < 122; y += 14)
      for (let x = 6; x < 58; x += 14) {
        if (rand() < 0.3) continue;
        c.fillStyle = rand() < 0.5 ? "#ffd27a" : "#ff9f4a";
        c.fillRect(x, y, 8, 9);
      }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <group position={[0, baseY, 0]}>
      {/* земля города */}
      <mesh position={[0, -3, 0]}>
        <boxGeometry args={[110, 6, 50]} />
        <meshStandardMaterial color="#2c3242" roughness={1} />
      </mesh>
      {buildings.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2 - 1, b.z]}>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial color={b.c} roughness={0.8} emissive="#ffffff" emissiveMap={windows} emissiveIntensity={1.5} />
        </mesh>
      ))}
      {/* два общих зарева вместо 42 источников */}
      <pointLight position={[-20, 10, 0]} intensity={120} distance={70} color="#ffbe6b" />
      <pointLight position={[20, 12, -5]} intensity={120} distance={70} color="#ffc98a" />
    </group>
  );
}

// ── Светлячки ──
function Fireflies({ count }: { count: number }) {
  const ref = useRef<THREE.Points>(null);
  const pos = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 120;
      const z = 40 - Math.random() * 100;
      arr[i * 3] = x;
      arr[i * 3 + 1] = groundHeight(x, z) + 0.5 + Math.random() * 2.5;
      arr[i * 3 + 2] = z;
    }
    return arr;
  }, [count]);
  useFrame((st) => {
    if (ref.current) {
      ref.current.rotation.y = Math.sin(st.clock.elapsedTime * 0.05) * 0.05;
      (ref.current.material as THREE.PointsMaterial).opacity = 0.6 + Math.sin(st.clock.elapsedTime * 2) * 0.3;
    }
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.22} map={dotTexture()} color="#ffe08a" transparent opacity={0.8} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

// ── Свет и атмосфера: солнце совпадает с солнцем на HDRI ──
const CAVE_FOG = new THREE.Color("#140e0a");
function Atmosphere({ graphics, surface, cave }: { graphics: string; surface: React.RefObject<THREE.Group | null>; cave: React.RefObject<THREE.Group | null> }) {
  const scene = useThree((s) => s.scene);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const lantern = useRef<THREE.PointLight>(null);
  const size = graphics === "ultra" ? 4096 : graphics === "high" ? 2048 : 1024;
  const half = graphics === "ultra" ? 34 : 28;

  useFrame((st) => {
    const l = sun.current;
    if (!l) return;
    const p = refs.player;
    const phase = useGame.getState().phase;
    const menu = phase === "menu";
    const under = st.camera.position.y < -8;
    // на поверхности пещеры не рисуются и наоборот
    if (surface.current) surface.current.visible = !under;
    if (cave.current) cave.current.visible = under;

    const x = menu ? 0 : Math.round(p.x), z = menu ? 0 : Math.round(p.z);
    const y = groundHeight(x, z);
    l.position.set(x + SUN_DIR.x * 50, y + SUN_DIR.y * 50, z + SUN_DIR.z * 50);
    l.target.position.set(x, y, z);
    l.target.updateMatrixWorld();
    l.intensity = under ? 0 : SUN_INTENSITY;
    scene.environmentIntensity = under ? 0.05 : 0.8;
    scene.backgroundIntensity = under ? 0 : 1;
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      fog.color.copy(under ? CAVE_FOG : FOG_COLOR);
      fog.near = under ? 9 : 40;
      fog.far = under ? 60 : 430;
    }
    if (hemi.current) hemi.current.intensity = under ? 1.15 : 0.4;
    // тёплый «свет грибов» рядом с героем, чтобы в норах всё читалось
    if (lantern.current) {
      lantern.current.intensity = under ? (useGame.getState().dialogue ? 9 : 4.5) : 0;
      lantern.current.position.set(p.x + 0.8, p.y + 2.4, p.z + 0.6);
    }
  });

  return (
    <>
      <fog attach="fog" args={["#8fa6ae", 40, 430]} />
      <hemisphereLight ref={hemi} args={["#bcd4ff", "#5a5232", 0.4]} />
      <pointLight ref={lantern} intensity={0} distance={13} color="#ffcf94" />
      <directionalLight
        key={size}
        ref={sun}
        intensity={SUN_INTENSITY}
        color={SUN_COLOR}
        castShadow={graphics !== "low"}
        shadow-mapSize={[size, size]}
        shadow-camera-left={-half} shadow-camera-right={half}
        shadow-camera-top={half} shadow-camera-bottom={-half}
        shadow-camera-near={1} shadow-camera-far={120}
        shadow-bias={-0.0002}
        shadow-normalBias={0.03}
      />
    </>
  );
}

// ── Мир целиком ──
export function World({ graphics }: { graphics: string }) {
  const fireCount = graphics === "low" ? 60 : graphics === "medium" ? 140 : 260;
  const surface = useRef<THREE.Group>(null);
  const cave = useRef<THREE.Group>(null);
  return (
    <group>
      <Atmosphere graphics={graphics} surface={surface} cave={cave} />
      <group ref={surface}>
        <Terrain graphics={graphics} />
        <Grass graphics={graphics} />
        <Litter count={graphics === "low" ? 500 : graphics === "medium" ? 1300 : 3000} />
        {TREES.filter((t) => t.hero).map((t, i) => <Tree key={i} x={t.x} z={t.z} s={t.s} hollow={t.hollow} />)}
        <Flora graphics={graphics} />
        <Biomes graphics={graphics} />
        <Villagers />
        <Horizon graphics={graphics} />
        <Portals />
        <Stream />
        <SurfaceActivities />
        <MountainAndCity />
        <Fireflies count={fireCount} />
      </group>
      <group ref={cave} visible={false}>
        <Burrow graphics={graphics} />
        <CaveActivities />
        <Puddle graphics={graphics} />
      </group>
    </group>
  );
}

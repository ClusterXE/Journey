// ── Система подземных гротов ─────────────────────────────────────────────
// Стены, пол и своды — одна замкнутая сетка из объёмного поля (surface nets).
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { surfaceNets } from "./gfx/surfaceNets";
import { caveMaterial } from "./gfx/materials";
import { part, paint, mergeGeometries, rockGeometry, mushroomGeometry, blade, acornGeometry } from "./gfx/geometry";
import { CAVE_BOUNDS, CAVE_GLOWS, CAVE_LIGHTS, CHAMBERS, LAKE, TUNNELS, caveField, caveFloor, cavePlan, caveSdf } from "./cave";
import { BURROW_PORTALS, UNDER_Y } from "./world";
import { fbm2, noise3, rng } from "./noise";
import { CAVE_CLEAR } from "./grotto/layout";
import { GrottoLife } from "./grotto/Life";
import { pom } from "./gfx/pom";
import { refs, useGame } from "./store";
import { FxPoints } from "./gfx/particles";

function buildCave(voxel: number) {
  const B = CAVE_BOUNDS;
  const nx = Math.ceil((B.x1 - B.x0) / voxel) + 1, ny = Math.ceil((B.y1 - B.y0) / voxel) + 1, nz = Math.ceil((B.z1 - B.z0) / voxel) + 1;
  const grid = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    const z = B.z0 + k * voxel;
    for (let i = 0; i < nx; i++) {
      const x = B.x0 + i * voxel;
      const plan = cavePlan(x, z);
      if (plan.d > 4.5) {
        for (let j = 0; j < ny; j++) grid[i + nx * (j + ny * k)] = -1;
        continue;
      }
      const floor = caveFloor(x, z);
      for (let j = 0; j < ny; j++) grid[i + nx * (j + ny * k)] = -caveField(x, B.y0 + j * voxel, z, plan.d, plan.h, floor);
    }
  }
  const e = 0.12;
  const net = surfaceNets([B.x0, B.y0, B.z0], [nx, ny, nz], voxel, grid, (x, y, z) => [
    caveSdf(x - e, y, z) - caveSdf(x + e, y, z),
    caveSdf(x, y - e, z) - caveSdf(x, y + e, z),
    caveSdf(x, y, z - e) - caveSdf(x, y, z + e),
  ]);

  // цвета: пол, слои стен, тёмный свод, оттенок зала
  const count = net.positions.length / 3;
  const colors = new Float32Array(count * 3);
  const floorA = new THREE.Color("#6b4e33"), floorB = new THREE.Color("#8d6c47"), wallA = new THREE.Color("#5a3f2a"), wallB = new THREE.Color("#7b5a3a"), roof = new THREE.Color("#372619");
  const moss = new THREE.Color("#3f5e2c"), wet = new THREE.Color("#2c3a3f"), slate = new THREE.Color("#4d4a63");
  const c = new THREE.Color();
  for (let v = 0; v < count; v++) {
    const x = net.positions[v * 3], y = net.positions[v * 3 + 1], z = net.positions[v * 3 + 2];
    const ny_ = net.normals[v * 3 + 1];
    const hgt = y - caveFloor(x, z);
    const n = fbm2(x * 0.35, z * 0.35);
    c.copy(wallA).lerp(wallB, noise3(x * 0.4, y * 1.6, z * 0.4));
    if (ny_ > 0.65) c.copy(floorA).lerp(floorB, n);
    c.lerp(roof, THREE.MathUtils.smoothstep(hgt, 1.8, 4.5));
    const near = (id: string) => {
      const ch = CHAMBERS.find((q) => q.id === id)!;
      return 1 - THREE.MathUtils.smoothstep(Math.hypot(x - ch.x, z - ch.z), ch.r - 1, ch.r + 3);
    };
    const cr = near("crystal");
    if (cr > 0) c.lerp(slate, cr * 0.75);
    const lk = near("lake");
    if (lk > 0) c.lerp(wet, lk * 0.6);
    const ms = near("mushroom");
    if (ms > 0 && noise3(x * 0.8, y * 0.8, z * 0.8) > 0.52) c.lerp(moss, ms * 0.8);
    const ld = Math.hypot(x - LAKE.x, z - LAKE.z);
    if (ld < LAKE.r + 1.2 && hgt < 0.8) c.lerp(wet, 0.6);
    // затенение в стыке пола и стены
    c.multiplyScalar(0.72 + 0.28 * THREE.MathUtils.smoothstep(-cavePlan(x, z).d, 0, 1.3));
    c.toArray(colors, v * 3);
  }

  // режем на секторы, чтобы отсекать невидимое
  const sectors = new Map<string, number[]>();
  for (let t = 0; t < net.indices.length; t += 3) {
    const a = net.indices[t];
    const key = `${Math.floor(net.positions[a * 3] / 16)},${Math.floor(net.positions[a * 3 + 2] / 16)}`;
    let arr = sectors.get(key);
    if (!arr) sectors.set(key, (arr = []));
    arr.push(net.indices[t], net.indices[t + 1], net.indices[t + 2]);
  }
  const position = new THREE.BufferAttribute(net.positions, 3);
  const normal = new THREE.BufferAttribute(net.normals, 3);
  const color = new THREE.BufferAttribute(colors, 3);
  return [...sectors.values()].map((index) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", position);
    g.setAttribute("normal", normal);
    g.setAttribute("color", color);
    g.setIndex(index);
    const box = new THREE.Box3(), p = new THREE.Vector3();
    for (const i of index) box.expandByPoint(p.fromBufferAttribute(position, i));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  });
}

const cache = new Map<number, THREE.BufferGeometry[]>();
function caveSectors(voxel: number) {
  let s = cache.get(voxel);
  if (!s) cache.set(voxel, (s = buildCave(voxel)));
  return s;
}

/** высота свода над точкой */
function ceilingAt(x: number, z: number) {
  const f = caveFloor(x, z);
  for (let y = f + 1; y < f + 12; y += 0.12) if (caveSdf(x, y, z) > 0) return y;
  return f + 3;
}

function CaveShell({ graphics }: { graphics: string }) {
  const voxel = graphics === "ultra" ? 0.33 : graphics === "high" ? 0.4 : graphics === "medium" ? 0.48 : 0.62;
  const sectors = useMemo(() => caveSectors(voxel), [voxel]);
  const mat = useMemo(() => caveMaterial(graphics !== "low"), [graphics]);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <group>
      {sectors.map((g, i) => <mesh key={`${voxel}-${i}`} geometry={g} material={mat} receiveShadow />)}
    </group>
  );
}

/** сталактиты, сталагмиты, галька и корни — по одной слитой сетке на тип */
function CaveDecor() {
  const geos = useMemo(() => {
    const rand = rng(808);
    const spike = (r: number, l: number, seed: number) => {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const u = i / 9;
        return new THREE.Vector2(Math.max(0.001, r * Math.pow(1 - u, 1.35) * (1 + Math.sin(u * 17 + seed) * 0.12)), u * l);
      });
      return new THREE.LatheGeometry(pts, 12);
    };
    const stone: THREE.BufferGeometry[] = [], pebbles: THREE.BufferGeometry[] = [], roots: THREE.BufferGeometry[] = [];
    const pebbleBase = [rockGeometry(1, 2), rockGeometry(2, 2)];

    const randomSpot = (pad: number): [number, number] | null => {
      const c = CHAMBERS[Math.floor(rand() * CHAMBERS.length)];
      const a = rand() * 6.28, d = Math.sqrt(rand()) * c.r;
      const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      return cavePlan(x, z).d < -pad && !CAVE_CLEAR.some((q) => Math.hypot(x - q.x, z - q.z) < q.r) ? [x, z] : null;
    };
    for (let i = 0; i < 320; i++) {
      const p = randomSpot(0.8);
      if (!p) continue;
      const l = 0.3 + rand() * rand() * 1.8;
      const top = ceilingAt(p[0], p[1]);
      if (top - caveFloor(p[0], p[1]) < l + 1.8) continue;
      stone.push(part(spike(0.09 + l * 0.14, l, i), "#59412c", [p[0], top + 0.15, p[1]], [Math.PI, 0, 0]));
    }
    // сталагмиты — только у стен, чтобы не мешать бегу
    for (let i = 0; i < 900 && stone.length < 500; i++) {
      const p = randomSpot(0.05);
      if (!p || cavePlan(p[0], p[1]).d < -0.7) continue;
      const l = 0.3 + rand() * 0.9;
      stone.push(part(spike(0.14 + l * 0.18, l, i), "#6a5036", [p[0], caveFloor(p[0], p[1]) - 0.08, p[1]]));
    }
    for (let i = 0; i < 1000; i++) {
      const p = randomSpot(0.2);
      if (!p) continue;
      const s = 0.05 + rand() * rand() * 0.22;
      pebbles.push(part(pebbleBase[i % 2], rand() < 0.5 ? "#80684d" : "#544233", [p[0], caveFloor(p[0], p[1]) + s * 0.3, p[1]], [rand(), rand() * 6, rand()], [s, s * 0.7, s]));
    }
    // корни: свисают из свода и пронизывают корневой собор
    const tube = (pts: THREE.Vector3[], r: number, color: string) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const g = new THREE.TubeGeometry(curve, 26, 1, 9);
      const pos = g.attributes.position, center = new THREE.Vector3(), v = new THREE.Vector3();
      for (let j = 0; j < pos.count; j++) {
        const u = Math.floor(j / 10) / 26;
        curve.getPointAt(u, center);
        v.fromBufferAttribute(pos, j).sub(center).multiplyScalar(r * (1 - u * 0.75) * (1 + Math.sin(u * 30) * 0.07)).add(center);
        pos.setXYZ(j, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
      roots.push(part(g, color));
    };
    const cathedral = CHAMBERS.find((c) => c.id === "roots")!;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.28 + rand() * 0.3;
      const x = cathedral.x + Math.cos(a) * (cathedral.r - 0.4), z = cathedral.z + Math.sin(a) * (cathedral.r - 0.4);
      const cx = cathedral.x + Math.cos(a + 0.7) * 2, cz = cathedral.z + Math.sin(a + 0.7) * 2;
      tube([
        new THREE.Vector3(cx, UNDER_Y + 10, cz),
        new THREE.Vector3((x + cx) / 2, UNDER_Y + 6 + rand(), (z + cz) / 2),
        new THREE.Vector3(x, UNDER_Y + 3 + rand() * 2, z),
        new THREE.Vector3(x + Math.cos(a) * 0.3, UNDER_Y - 0.4, z + Math.sin(a) * 0.3),
      ], 0.2 + rand() * 0.28, i % 2 ? "#7c5d3e" : "#94714c");
    }
    for (let i = 0; i < 460; i++) {
      const p = randomSpot(0.1);
      if (!p) continue;
      const top = ceilingAt(p[0], p[1]), l = 0.4 + rand() * 1.4;
      if (top - caveFloor(p[0], p[1]) < l + 1.5) continue;
      tube([new THREE.Vector3(p[0], top + 0.2, p[1]), new THREE.Vector3(p[0] + (rand() - 0.5) * 0.4, top - l * 0.5, p[1] + (rand() - 0.5) * 0.4), new THREE.Vector3(p[0] + (rand() - 0.5) * 0.7, top - l, p[1] + (rand() - 0.5) * 0.7)], 0.02 + rand() * 0.035, "#a2825c");
    }
    // корни-арки в тоннелях
    for (const t of TUNNELS) {
      for (let s = 0; s < t.pts.length - 1; s++) {
        const [ax, az] = t.pts[s], [bx, bz] = t.pts[s + 1];
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az);
        const px = -(bz - az) / len, pz = (bx - ax) / len, w = t.w + 0.25;
        if (rand() < 0.4) continue;
        const f = caveFloor(mx, mz);
        tube([
          new THREE.Vector3(mx + px * w, f - 0.3, mz + pz * w),
          new THREE.Vector3(mx + px * w * 0.8, f + t.h * 0.7, mz + pz * w * 0.8),
          new THREE.Vector3(mx + rand() * 0.6 - 0.3, f + t.h * 0.97, mz + rand() * 0.6 - 0.3),
          new THREE.Vector3(mx - px * w * 0.85, f + t.h * 0.55, mz - pz * w * 0.85),
        ], 0.14 + rand() * 0.12, "#7a5b3d");
      }
    }
    return [mergeGeometries(stone), mergeGeometries(pebbles), mergeGeometries(roots)];
  }, []);
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          {/* 0 — камни, 1 — галька, 2 — корни: у корней кора, а не кладка */}
          <meshStandardMaterial vertexColors roughness={0.9} {...(i === 2 ? pom("wood", { scale: 1.3, depth: 0.04 }) : pom("rock", { scale: 0.9, depth: 0.07 }))} />
        </mesh>
      ))}
    </group>
  );
}

function crystalShard() {
  const pts = [[0.001, 0], [0.16, 0.02], [0.19, 0.75], [0.001, 1.15]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 6).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

function Glows() {
  const { shroomStem, shroomCap, shard } = useMemo(() => {
    const full = mushroomGeometry("#ffffff", false);
    return {
      shroomStem: full,
      shroomCap: new THREE.SphereGeometry(0.33, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      shard: crystalShard(),
    };
  }, []);
  return (
    <group>
      {CAVE_GLOWS.map((g, i) => {
        const y = caveFloor(g.x, g.z) - 0.04;
        const rand = rng(i * 13 + 5);
        const n = g.kind === "crystal" ? 7 : 5;
        return (
          <group key={i} position={[g.x, y, g.z]}>
            {Array.from({ length: n }, (_, j) => {
              const a = (j / n) * 6.28 + rand();
              const d = j === 0 ? 0 : 0.25 + rand() * 0.45 * Math.sqrt(g.s);
              const s = g.s * (j === 0 ? 1.15 : 0.35 + rand() * 0.45);
              const p: [number, number, number] = [Math.cos(a) * d, 0, Math.sin(a) * d];
              return g.kind === "crystal" ? (
                <mesh key={j} position={p} scale={s} rotation={[Math.sin(a) * d * 0.8, rand() * 3, -Math.cos(a) * d * 0.8]} geometry={shard}>
                  <meshStandardMaterial color={g.color} emissive={g.color} emissiveIntensity={0.85} roughness={0.12} metalness={0.25} transparent opacity={0.92} />
                </mesh>
              ) : (
                <group key={j} position={p} scale={s * 1.1} rotation={[Math.sin(a) * d * 0.3, 0, -Math.cos(a) * d * 0.3]}>
                  <mesh geometry={shroomStem}>
                    <meshStandardMaterial color="#8d8677" roughness={0.8} />
                  </mesh>
                  <mesh geometry={shroomCap} position={[0, 0.45, 0]} scale={[1, 0.75, 1]}>
                    <meshStandardMaterial color={g.color} emissive={g.color} emissiveIntensity={1.5} roughness={0.4} />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })}
      <LightPool />
    </group>
  );
}

function LightPool() {
  const refsL = useRef<(THREE.PointLight | null)[]>([]);
  const order = useMemo(() => CAVE_LIGHTS.map((l) => ({ l, d: 0 })), []);
  useFrame((st) => {
    if (!refs.player.underground) return;
    const p = refs.player;
    for (const o of order) o.d = Math.hypot(o.l.x - p.x, o.l.z - p.z) - o.l.dist * 0.5;
    order.sort((a, b) => a.d - b.d);
    const edge = order[8]?.d ?? 1e9;
    const t = st.clock.elapsedTime;
    for (let i = 0; i < 8; i++) {
      const light = refsL.current[i], o = order[i];
      if (!light || !o) continue;
      const flicker = o.l.color === "#ff8a3c" ? 0.86 + Math.sin(t * 11) * 0.08 + Math.sin(t * 23) * 0.06 : 1;
      light.position.set(o.l.x, UNDER_Y + o.l.y, o.l.z);
      light.color.set(o.l.color);
      light.distance = o.l.dist;
      light.intensity = o.l.intensity * flicker * THREE.MathUtils.clamp((edge - o.d) / 4, 0, 1);
    }
  });
  return <>{Array.from({ length: 8 }, (_, i) => <pointLight key={i} ref={(l) => { refsL.current[i] = l; }} />)}</>;
}

/** домашняя зала: гнездо из соломы, кладовая, листья-лежанки */
function HomeNest() {
  const geo = useMemo(() => {
    const rand = rng(77);
    const parts: THREE.BufferGeometry[] = [];
    const at = (x: number, z: number, y = 0): [number, number, number] => [x, caveFloor(x, z) + y, z];
    const straw = (cx: number, cz: number, r: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const a = rand() * 6.28, d = r * (0.55 + rand() * 0.5);
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        parts.push(part(new THREE.CylinderGeometry(0.018, 0.022, 0.8 + rand() * 0.6, 5), rand() < 0.5 ? "#c9a455" : "#9c7a38", at(x, z, 0.08 + rand() * 0.18), [Math.PI / 2 + (rand() - 0.5) * 0.35, 0, -a + (rand() - 0.5) * 0.5]));
      }
    };
    straw(-5.6, 35.8, 1.3, 130);
    straw(3, 35.5, 0.9, 60);
    const acorn = acornGeometry();
    for (let i = 0; i < 22; i++) {
      const x = -8.2 + rand() * 1.3, z = 33 + rand() * 1.4;
      parts.push(part(acorn, null, at(x, z, 0.2 + (i > 14 ? 0.25 : 0)), [rand() * 2, rand() * 6, rand() * 2], [1.3, 1.3, 1.3]));
    }
    for (let i = 0; i < 9; i++) {
      const x = -5.6 + (rand() - 0.5) * 1.4, z = 35.8 + (rand() - 0.5) * 1.4, a = rand() * 6.28;
      const y = caveFloor(x, z) + 0.12 + i * 0.008;
      parts.push(blade([[x, y, z], [x + Math.cos(a) * 0.5, y + 0.05, z + Math.sin(a) * 0.5], [x + Math.cos(a), y + 0.1, z + Math.sin(a)]], 0.26, "#8a6a22", "#b7872d", 7, 0.15));
    }
    return mergeGeometries(parts);
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** подземное озеро с живой рябью */
function Lake() {
  const mat = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ color: "#1d4a5c", roughness: 0.04, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.82 });
    return m;
  }, []);
  const geo = useMemo(() => {
    const g = new THREE.RingGeometry(0.01, LAKE.r + 0.7, 72, 26);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  useFrame((st) => {
    const p = geo.attributes.position, n = geo.attributes.normal;
    const t = st.clock.elapsedTime;
    if (!refs.player.underground) return;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const a = x * 2.1 + t * 1.4, b = z * 2.7 - t * 1.1, r = Math.hypot(x, z) * 4 - t * 2.3;
      p.setY(i, Math.sin(a) * 0.012 + Math.sin(b) * 0.01 + Math.sin(r) * 0.008);
      n.setXYZ(i, -Math.cos(a) * 0.05 - Math.cos(r) * 0.02, 1, -Math.cos(b) * 0.05);
    }
    p.needsUpdate = true; n.needsUpdate = true;
  });
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  return <mesh geometry={geo} material={mat} position={[LAKE.x, UNDER_Y - 0.14, LAKE.z]} />;
}

function Drips() {
  const drops = useMemo(() => {
    const rand = rng(91);
    return CHAMBERS.flatMap((c) =>
      Array.from({ length: 4 }, () => {
        const x = c.x + (rand() - 0.5) * c.r, z = c.z + (rand() - 0.5) * c.r;
        return { x, z, top: ceilingAt(x, z), bottom: caveFloor(x, z), ph: rand() };
      })
    );
  }, []);
  const ref = useRef<THREE.InstancedMesh>(null);
  const d = useMemo(() => new THREE.Object3D(), []);
  useFrame((st) => {
    const m = ref.current;
    if (!m) return;
    drops.forEach((q, i) => {
      const ph = (st.clock.elapsedTime * 0.45 + q.ph) % 1;
      d.position.set(q.x, q.top + (q.bottom - q.top) * ph * ph, q.z);
      d.scale.set(1, 1 + ph * 2, 1);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, drops.length]} frustumCulled={false}>
      <sphereGeometry args={[0.03, 6, 6]} />
      <meshBasicMaterial color="#bfe0ff" transparent opacity={0.75} />
    </instancedMesh>
  );
}

function Dust() {
  const count = useGame((s) => (s.graphics === "ultra" ? 3200 : 900));
  const pos = useMemo(() => {
    const rand = rng(12);
    const arr: number[] = [];
    while (arr.length < count * 3) {
      const c = CHAMBERS[Math.floor(rand() * CHAMBERS.length)];
      const x = c.x + (rand() - 0.5) * c.r * 2, z = c.z + (rand() - 0.5) * c.r * 2;
      if (cavePlan(x, z).d < -0.5) arr.push(x, UNDER_Y + 0.3 + rand() * c.h * 0.8, z);
    }
    return new Float32Array(arr);
  }, [count]);
  const ref = useRef<THREE.Points>(null);
  useFrame((st) => {
    if (ref.current) ref.current.position.y = Math.sin(st.clock.elapsedTime * 0.25) * 0.18;
  });
  return (
    <FxPoints key={count} ref={ref} kind="mote" size={0.05} color="#ffe6b0" opacity={0.55}
      fallback={<pointsMaterial size={0.05} color="#ffe6b0" transparent opacity={0.55} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
    </FxPoints>
  );
}

/** световые шахты под выходами наружу */
function Shafts() {
  const volumetric = useGame((s) => s.graphics !== "low");
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.55, 1.35, 1, 24, 8, true);
    g.translate(0, 0.5, 0);
    return paint(g.clone(), (_x, y, _z, _n, c) => c.setScalar(0.04 + y * 0.2));
  }, []);
  return (
    <group>
      {BURROW_PORTALS.map((p) => {
        const f = caveFloor(p.bottom.x, p.bottom.z);
        return (
          <group key={p.id} position={[p.bottom.x, f, p.bottom.z]}>
            <mesh visible={!volumetric} geometry={geo} scale={[1, ceilingAt(p.bottom.x, p.bottom.z) - f + 0.2, 1]}>
              <meshBasicMaterial color="#ffe9ae" vertexColors transparent opacity={0.6} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
            </mesh>
            <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[1.05, 1.22, 40]} />
              <meshBasicMaterial color="#ffd98a" transparent opacity={0.35} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Blockage() {
  const done = useGame((s) => s.flags["blockageDone"]);
  const group = useRef<THREE.Group>(null);
  const y = caveFloor(6, 26) + 0.9;
  const geo = useMemo(() => {
    const rand = rng(64);
    const parts: THREE.BufferGeometry[] = [];
    const rock = rockGeometry(4, 3);
    for (let i = 0; i < 14; i++) {
      const s = 0.35 + rand() * 0.45;
      parts.push(part(rock, i % 2 ? "#5a432e" : "#77634c", [(rand() - 0.5) * 3, -0.8 + rand() * 1.4, (rand() - 0.5) * 0.8], [rand() * 3, rand() * 3, rand() * 3], [s, s, s]));
    }
    for (let i = 0; i < 24; i++) {
      parts.push(part(new THREE.CylinderGeometry(0.06, 0.1, 2.6 + rand() * 1.4, 8), i % 3 ? "#7a5a3c" : "#9a7a54", [(rand() - 0.5) * 2.6, (rand() - 0.5) * 2, (rand() - 0.5) * 0.9], [(rand() - 0.5) * 0.7, rand() * 0.6, 0.4 + rand() * 2.2]));
    }
    const g = mergeGeometries(parts);
    g.rotateY(Math.PI / 4);
    return g;
  }, []);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const sh = refs.gnaw.id === "blockage" ? refs.gnaw.shake : 0;
    g.position.set(6 + (Math.random() - 0.5) * sh * 0.12, y + (Math.random() - 0.5) * sh * 0.06, 26);
    g.scale.setScalar(Math.max(0.65, 1 - (refs.gnaw.id === "blockage" ? refs.gnaw.progress * 0.35 : 0)));
  });
  if (done) return null;
  return (
    <group ref={group} position={[6, y, 26]}>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} {...pom("wood", { scale: 1.1, depth: 0.05, top: "rock" })} />
      </mesh>
    </group>
  );
}

export function Burrow({ graphics }: { graphics: string }) {
  return (
    <group>
      <CaveShell graphics={graphics} />
      <CaveDecor />
      <Glows />
      <HomeNest />
      <Lake />
      <Shafts />
      <Drips />
      <Dust />
      <Blockage />
      <GrottoLife graphics={graphics} />
    </group>
  );
}

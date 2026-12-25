// Растительность: густая трава с ветром и примятием, опавшие листья, деревья.
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GRASS_PATCHES, groundHeight, NPC_SPOTS, PUDDLE } from "./world";
import { refs, useGame } from "./store";
import { stage } from "./cine";

/** детерминированный генератор — мир одинаков при каждом запуске */
export function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** круглая мягкая точка для частиц */
let dot: THREE.CanvasTexture | null = null;
export function dotTexture() {
  if (dot) return dot;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const c = cv.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.8)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  dot = new THREE.CanvasTexture(cv);
  return dot;
}

const uniforms = {
  uTime: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uPush: { value: 1 },
  uClearA: { value: new THREE.Vector3(0, 0, 0) }, // x, z, радиус
  uClearB: { value: new THREE.Vector3(0, 0, 0) },
};

/** пучок изогнутых травинок высотой ~1 */
function clumpGeometry(blades: number, segs: number) {
  const rand = rng(77);
  const pos: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = [];
  const base = new THREE.Color("#2c5424"), tip = new THREE.Color("#a9cf63"), c = new THREE.Color();
  for (let b = 0; b < blades; b++) {
    const a = rand() * Math.PI * 2;
    const ox = (rand() - 0.5) * 0.5, oz = (rand() - 0.5) * 0.5;
    const h = 0.65 + rand() * 0.45;
    const bend = 0.15 + rand() * 0.35;
    const w = 0.035 + rand() * 0.02;
    const dx = Math.cos(a), dz = Math.sin(a);
    const start = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const half = w * (1 - u * u * 0.95);
      const fx = ox + dx * bend * u * u, fz = oz + dz * bend * u * u, y = h * u * (1 - bend * 0.25 * u);
      pos.push(fx - dz * half, y, fz + dx * half, fx + dz * half, y, fz - dx * half);
      c.copy(base).lerp(tip, Math.pow(u, 1.2));
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      nor.push(dx * 0.35, 1, dz * 0.35, dx * 0.35, 1, dz * 0.35);
      if (s < segs) {
        const v = start + s * 2;
        idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function grassMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader =
      "uniform float uTime, uPush; uniform vec3 uPlayer, uClearA, uClearB;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = (instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
          float sc = length(instanceMatrix[1].xyz);
          float hw = transformed.y * transformed.y;
          // расчищаем вид: у камеры, у собеседников и в прологе
          float keep = smoothstep(1.2, 3.6, distance(root.xz, cameraPosition.xz));
          keep = min(keep, smoothstep(uClearA.z * 0.6, uClearA.z + 0.001, distance(root.xz, uClearA.xy)));
          keep = min(keep, smoothstep(uClearB.z * 0.6, uClearB.z + 0.001, distance(root.xz, uClearB.xy)));
          transformed.y *= mix(min(1.0, 0.22 / sc), 1.0, keep);
          // ветер
          float gust = sin(uTime*1.3 + root.x*0.23 + root.z*0.19);
          float sw = (sin(uTime*2.3 + root.x*0.9 + root.z*0.7) * 0.07 + gust * 0.09);
          vec3 off = vec3(sw, 0.0, sw * 0.6) * hw * sc;
          // трава расступается перед крысой
          vec3 away = root - uPlayer;
          float push = (1.0 - smoothstep(0.25, 1.35, length(away.xz))) * step(abs(away.y), 2.0) * uPush;
          off.xz += normalize(away.xz + 1e-4) * push * transformed.y * sc * 0.75;
          off.y -= push * transformed.y * sc * 0.35;
          // смещение в мировых координатах переводим в локальные
          transformed += transpose(mat3(instanceMatrix)) * off / (sc * sc);
        #endif`
      );
    // одинаковое освещение с обеих сторон
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\nnormal = normalize(vNormal);"
    );
  };
  return m;
}

export function Grass({ graphics }: { graphics: string }) {
  const count = graphics === "low" ? 1800 : graphics === "medium" ? 4000 : graphics === "high" ? 6500 : 10000;
  const meshes = useMemo(() => {
    const geo = clumpGeometry(graphics === "low" ? 4 : graphics === "ultra" ? 8 : 6, graphics === "low" ? 3 : 4);
    const mat = grassMaterial();
    const rand = rng(1234);
    const chunks = new Map<string, { m: THREE.Matrix4; c: THREE.Color }[]>();
    const d = new THREE.Object3D();
    let placed = 0, tries = 0;
    while (placed < count && tries++ < count * 12) {
      let x: number, z: number, tall = false;
      if (rand() < 0.6) {
        const p = GRASS_PATCHES[Math.floor(rand() * GRASS_PATCHES.length)];
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * p.r;
        x = p.x + Math.cos(a) * r; z = p.z + Math.sin(a) * r;
        tall = true;
      } else {
        x = (rand() - 0.5) * 110; z = 48 - rand() * 125;
      }
      if (Math.abs(x) < 2.2 && z > -80) continue; // тропа
      if (Math.abs(z + 20 + Math.sin(x * 0.08) * 3) < 2) continue; // ручей
      if (z < -72) continue;
      if (Math.hypot(x - PUDDLE.x, z - PUDDLE.z) < PUDDLE.r + 0.7) continue;
      // поляны вокруг собеседников: трава там низкая
      if (tall && Object.values(NPC_SPOTS).some((n) => Math.hypot(x - n.x, z - n.z) < 2.4)) tall = false;
      const s = tall ? 1.15 + rand() * 0.9 : 0.35 + rand() * 0.45;
      d.position.set(x, groundHeight(x, z) - 0.04, z);
      d.rotation.set(0, rand() * Math.PI * 2, 0);
      d.scale.set(tall ? 1.15 : 1, s, tall ? 1.15 : 1);
      d.updateMatrix();
      const c = new THREE.Color().setHSL(0.22 + rand() * 0.1, 0.25, 0.68 + rand() * 0.25);
      const key = `${Math.floor(x / 22)},${Math.floor(z / 22)}`;
      if (!chunks.has(key)) chunks.set(key, []);
      chunks.get(key)!.push({ m: d.matrix.clone(), c });
      placed++;
    }
    return [...chunks.values()].map((list) => {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, i) => { mesh.setMatrixAt(i, it.m); mesh.setColorAt(i, it.c); });
      mesh.receiveShadow = true;
      mesh.userData.noAO = true;
      mesh.computeBoundingSphere();
      return mesh;
    });
  }, [count, graphics]);

  useEffect(() => () => {
    meshes.forEach((m) => m.dispose());
    meshes[0]?.geometry.dispose();
    (meshes[0]?.material as THREE.Material | undefined)?.dispose();
  }, [meshes]);

  useFrame((_, dt) => {
    uniforms.uTime.value += dt;
    const p = refs.player;
    uniforms.uPlayer.value.set(p.x, p.y, p.z);
    uniforms.uPush.value = p.sneaking ? 0.3 : 1; // крадучись почти не тревожим траву
    const st = useGame.getState();
    if (st.phase === "intro") {
      uniforms.uClearA.value.set(PUDDLE.x, PUDDLE.z + 1, 5);
      uniforms.uClearB.value.set(PUDDLE.x, PUDDLE.z - 4, 3.5);
    } else if (st.dialogue && st.dialogue.npcId !== "peak") {
      uniforms.uClearA.value.set(stage.hx, stage.hz, 2.6);
      uniforms.uClearB.value.set(stage.nx, stage.nz, 2.6);
    } else {
      uniforms.uClearA.value.z = 0;
      uniforms.uClearB.value.z = 0;
    }
  });

  return <group>{meshes.map((m) => <primitive key={m.uuid} object={m} />)}</group>;
}

/** опавшие листья — подчёркивают крошечный масштаб героя */
export function Litter({ count }: { count: number }) {
  const mesh = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.5);
    s.quadraticCurveTo(0.42, -0.15, 0, 0.55);
    s.quadraticCurveTo(-0.42, -0.15, 0, -0.5);
    const geo = new THREE.ShapeGeometry(s, 8);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.abs(pos.getX(i)) * 0.35 + pos.getY(i) ** 2 * 0.2);
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, side: THREE.DoubleSide });
    const m = new THREE.InstancedMesh(geo, mat, count);
    const rand = rng(99), d = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 70, z = 48 - rand() * 115;
      const wet = Math.hypot(x - PUDDLE.x, z - PUDDLE.z) < PUDDLE.r;
      d.position.set(x, groundHeight(x, z) + 0.035, z);
      d.rotation.set((rand() - 0.5) * 0.3, rand() * 6.3, (rand() - 0.5) * 0.3);
      d.scale.setScalar(wet ? 0 : 0.25 + rand() * 0.5);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      m.setColorAt(i, c.setHSL(0.06 + rand() * 0.09, 0.55, 0.2 + rand() * 0.22));
    }
    m.receiveShadow = true;
    m.userData.noAO = true;
    return m;
  }, [count]);
  return <primitive object={mesh} />;
}

// ── Деревья ──
function trunkGeometry(s: number, h: number, hollow: boolean, seed: number) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 96, 60, true);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const barkA = new THREE.Color("#6e5440"), barkB = new THREE.Color("#32241b"), moss = new THREE.Color("#567a35"), dark = new THREE.Color("#080503"), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getX(i), pos.getZ(i));
    // кольца сгущены у земли, где их видит крыса
    const u = Math.pow(pos.getY(i) + 0.5, 1.9);
    const y = u * h;
    const ridge = Math.abs(Math.sin(a * 11 + Math.sin(y * 1.3 + seed) * 1.6 + Math.sin(a * 3 + y * 0.6)));
    const flare = Math.exp(-y / (1.1 * s)) * (0.3 + 0.55 * Math.pow(Math.max(0, Math.sin(a * 5 + seed)), 2));
    let r = (1.12 - 0.4 * u) * s * (1 + flare) + (ridge - 0.5) * 0.11 * s + Math.sin(a * 2 + y * 0.9) * 0.05 * s;
    c.copy(barkB).lerp(barkA, Math.pow(ridge, 0.7));
    const m = Math.sin(a * 2.3 + seed) * Math.sin(y * 1.7 + a * 4) + (1 - y / 3) * 0.6;
    if (y < 3.5 && m > 0.55) c.lerp(moss, Math.min(1, (m - 0.55) * 2));
    if (hollow) {
      for (const side of [0, Math.PI]) {
        const da = Math.atan2(Math.sin(a - side), Math.cos(a - side));
        const q = Math.hypot((da * s) / (0.68 * s), y / (1.95 * s));
        if (q < 1) {
          r *= 1 - 0.55 * THREE.MathUtils.smoothstep(1 - q, 0, 0.18);
          c.lerp(dark, THREE.MathUtils.smoothstep(1 - q, 0, 0.14));
        }
      }
    }
    pos.setXYZ(i, Math.sin(a) * r, y - 0.15, Math.cos(a) * r);
    c.toArray(col, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function rootsGeometry(s: number, x: number, z: number, hollow: boolean, seed: number) {
  const rand = rng(seed * 31 + 7);
  const parts: THREE.BufferGeometry[] = [];
  const y0 = groundHeight(x, z);
  for (let i = 0; i < 7; i++) {
    let a = (i / 7) * Math.PI * 2 + rand() * 0.5;
    if (hollow && Math.abs(Math.sin(a)) < 0.45) a += 0.55; // не перекрываем лаз
    const len = (2 + rand() * 1.7) * s;
    const pts = [0, 0.3, 0.6, 1].map((u, k) => {
      const d = 0.75 * s + len * u;
      const aa = a + Math.sin(u * 4 + i) * 0.16;
      const px = Math.sin(aa) * d, pz = Math.cos(aa) * d;
      const lift = [1.05 * s, 0.34 * s, 0.26 * s * rand(), -0.25][k];
      return new THREE.Vector3(px, groundHeight(x + px, z + pz) - y0 + lift, pz);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, 24, 1, 10);
    const pos = g.attributes.position, center = new THREE.Vector3(), v = new THREE.Vector3();
    for (let j = 0; j < pos.count; j++) {
      const u = Math.floor(j / 11) / 24;
      curve.getPointAt(u, center);
      v.fromBufferAttribute(pos, j).sub(center).multiplyScalar(0.33 * s * (1 - u * 0.88)).add(center);
      pos.setXYZ(j, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    parts.push(g);
  }
  return mergeGeometries(parts);
}

let canopyCache: THREE.BufferGeometry | null = null;
function canopyGeometry() {
  if (canopyCache) return canopyCache;
  const rand = rng(5);
  const leaves: THREE.BufferGeometry[] = [];
  const leaf = new THREE.OctahedronGeometry(1, 0);
  leaf.scale(0.17, 0.035, 0.1);
  const color = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 520; i++) {
    const v = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(0.55 + rand() * 0.5);
    const g = leaf.clone();
    m.compose(v, q.setFromEuler(e.set(rand() * 2 - 1, rand() * 6.3, rand() * 2 - 1)), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    color.setHSL(0.25 + rand() * 0.07, 0.45, 0.17 + Math.max(0, v.y) * 0.17 + rand() * 0.06);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) color.toArray(col, k);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    leaves.push(g);
  }
  canopyCache = mergeGeometries(leaves);
  return canopyCache;
}

export function Tree({ x, z, s, hollow }: { x: number; z: number; s: number; hollow: boolean }) {
  const y = groundHeight(x, z);
  const h = 13 * s;
  const seed = Math.abs(Math.round(x * 13 + z * 7)) + 1;
  const trunk = useMemo(() => trunkGeometry(s, h, hollow, seed), [s, h, hollow, seed]);
  const roots = useMemo(() => rootsGeometry(s, x, z, hollow, seed), [s, x, z, hollow, seed]);
  const canopy = useMemo(canopyGeometry, []);
  return (
    <group position={[x, y, z]}>
      <mesh geometry={trunk} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={roots} castShadow receiveShadow>
        <meshStandardMaterial color="#56402f" roughness={1} />
      </mesh>
      {[
        [0, h + 1.2 * s, 0, 3.6],
        [2.4 * s, h + 0.2 * s, 1, 2.5],
        [-2.2 * s, h + 0.6 * s, -1, 2.7],
        [0.5 * s, h + 3 * s, -0.5, 2.3],
      ].map(([px, py, pz, r], i) => (
        <group key={i} position={[px, py, pz]}>
          <mesh geometry={canopy} scale={r * s} rotation={[0, i * 1.9, 0]} castShadow userData={{ noAO: true }}>
            <meshStandardMaterial vertexColors roughness={0.85} />
          </mesh>
          <mesh scale={r * s * 0.62}>
            <icosahedronGeometry args={[1, 2]} />
            <meshStandardMaterial color="#28481f" roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

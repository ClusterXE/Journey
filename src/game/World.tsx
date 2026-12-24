import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Sky, Stars } from "@react-three/drei";
import { groundHeight, burrowFloor, TREES, ROCKS, BURROW_PORTALS, GNAW_SPOTS, SEEDS, GRASS_PATCHES, UNDER_Y } from "./world";
import { refs, useGame, objectiveFor } from "./store";

// ── Террейн с вертексными цветами ──
function Terrain() {
  const geo = useMemo(() => {
    const size = 240, seg = 150;
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cGrass = new THREE.Color("#4a7c3a");
    const cGrass2 = new THREE.Color("#6a9a4a");
    const cDirt = new THREE.Color("#6b543d");
    const cRock = new THREE.Color("#7a7d84");
    const cSnow = new THREE.Color("#eef2f5");
    const cSand = new THREE.Color("#9a8a68");
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = groundHeight(x, z);
      pos.setY(i, h);
      // цвет по высоте/зоне
      const streamD = Math.abs(z + 20 + Math.sin(x * 0.08) * 3);
      if (streamD < 2.2) tmp.copy(cSand).lerp(new THREE.Color("#5a8ab0"), 0.4);
      else if (h > 20) tmp.copy(cRock).lerp(cSnow, THREE.MathUtils.clamp((h - 20) / 12, 0, 1));
      else if (h > 12) tmp.copy(cRock).lerp(cGrass, 0.3);
      else {
        const n = Math.sin(x * 0.3) * Math.cos(z * 0.27);
        tmp.copy(cGrass).lerp(cGrass2, (n + 1) / 2);
        if (Math.abs(x) < 3 && z > -80 && z < 35) tmp.lerp(cDirt, 0.55); // тропа
        if (Math.hypot(x, z - 34) < 5) tmp.lerp(cDirt, 0.6);
      }
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
    </mesh>
  );
}

// ── Трава (instanced, ветер в шейдере) ──
function Grass({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const uTime = useMemo(() => ({ value: 0 }), []);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#5d9440", roughness: 0.9, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      (sh.uniforms as any).uTime = uTime;
      sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec4 gp = instanceMatrix * vec4(0.,0.,0.,1.);
          float sw = sin(uTime*2.0 + gp.x*0.9 + gp.z*0.7) * 0.16 * smoothstep(0.0,1.6,position.y);
          transformed.x += sw; transformed.z += sw*0.6;
          transformed.y -= abs(sw)*0.2;
        #endif`
      );
    };
    return m;
  }, [uTime]);

  const data = useMemo(() => {
    const arr: { x: number; y: number; z: number; s: number; r: number; c: THREE.Color }[] = [];
    let tries = 0;
    while (arr.length < count && tries < count * 8) {
      tries++;
      const x = (Math.random() - 0.5) * 150;
      const z = 45 - Math.random() * 135;
      if (Math.abs(x) < 2.2 && z > -80) continue; // тропа
      const streamD = Math.abs(z + 20 + Math.sin(x * 0.08) * 3);
      if (streamD < 2) continue;
      if (z < -72) continue; // гора лысая
      // плотность по патчам
      let inPatch = false;
      for (const p of GRASS_PATCHES) {
        if (Math.hypot(x - p.x, z - p.z) < p.r) { inPatch = true; break; }
      }
      if (!inPatch && Math.random() > 0.25) continue;
      const y = groundHeight(x, z);
      arr.push({
        x, y: y - 0.05, z,
        s: 0.7 + Math.random() * 1.1,
        r: Math.random() * Math.PI,
        c: new THREE.Color().setHSL(0.26 + Math.random() * 0.06, 0.55, 0.3 + Math.random() * 0.18),
      });
    }
    return arr;
  }, [count]);

  useFrame((_, dt) => { uTime.value += dt; });

  useMemo(() => {}, []);
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, Math.max(1, data.length)]}
      material={mat}
      frustumCulled={false}
    >
      <coneGeometry args={[0.09, 1.9, 4, 1, true]} />
      {data.map((d, i) => (
        <Instance key={i} x={d.x} y={d.y} z={d.z} s={d.s} r={d.r} c={d.c} />
      ))}
    </instancedMesh>
  );
}

function Instance({ x, y, z, s, r, c }: { x: number; y: number; z: number; s: number; r: number; c: THREE.Color }) {
  const ref = useRef<THREE.Object3D>(null);
  useFrame(() => {});
  return (
    <object3D
      ref={ref as any}
      position={[x, y + 0.9 * s, z]}
      rotation={[0, r, 0]}
      scale={[s, s * (0.9 + Math.random() * 0.4), s]}
    >
      <meshStandardMaterial color={c} roughness={0.9} />
    </object3D>
  );
}

// Правильный instancing через useEffect — упростим: задаём матрицы вручную
import { useEffect } from "react";
function GrassFixed({ count }: { count: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const uTime = useMemo(() => ({ value: 0 }), []);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 });
    m.onBeforeCompile = (sh) => {
      (sh.uniforms as any).uTime = uTime;
      sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec4 gp = instanceMatrix * vec4(0.,0.,0.,1.);
          float sw = sin(uTime*2.2 + gp.x*0.9 + gp.z*0.7) * 0.18 * smoothstep(0.0,1.8,position.y+0.9);
          transformed.x += sw; transformed.z += sw*0.5;
        #endif`
      );
    };
    return m;
  }, [uTime]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    let placed = 0; let tries = 0;
    const col = new THREE.Color();
    while (placed < count && tries < count * 10) {
      tries++;
      const x = (Math.random() - 0.5) * 150;
      const z = 45 - Math.random() * 135;
      if (Math.abs(x) < 2.2 && z > -80) continue;
      const streamD = Math.abs(z + 20 + Math.sin(x * 0.08) * 3);
      if (streamD < 2) continue;
      if (z < -72) continue;
      let inPatch = false;
      for (const p of GRASS_PATCHES) {
        if (Math.hypot(x - p.x, z - p.z) < p.r) { inPatch = true; break; }
      }
      if (!inPatch && Math.random() > 0.22) continue;
      const y = groundHeight(x, z);
      const s = 0.7 + Math.random() * 1.15;
      dummy.position.set(x, y + 0.85 * s, z);
      dummy.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * Math.PI, (Math.random() - 0.5) * 0.25);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      col.setHSL(0.24 + Math.random() * 0.08, 0.5 + Math.random() * 0.2, 0.28 + Math.random() * 0.2);
      mesh.setColorAt(placed, col);
      placed++;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [count, dummy]);

  useFrame((_, dt) => { uTime.value += dt; });
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} material={mat} frustumCulled={false} castShadow={false} receiveShadow>
      <coneGeometry args={[0.11, 1.9, 5, 1, true]} />
    </instancedMesh>
  );
}

// ── Дерево ──
function Tree({ x, z, s, hollow }: { x: number; z: number; s: number; hollow: boolean }) {
  const y = groundHeight(x, z);
  const h = 13 * s;
  return (
    <group position={[x, y, z]}>
      {/* ствол */}
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.75 * s, 1.15 * s, h, 10]} />
        <meshStandardMaterial color="#5a4232" roughness={0.95} />
      </mesh>
      {/* кора-полосы */}
      <mesh position={[0, h / 2, 0]} scale={[1.02, 1, 1.02]}>
        <cylinderGeometry args={[0.76 * s, 1.16 * s, h, 10, 1, true]} />
        <meshStandardMaterial color="#3e2d22" roughness={1} wireframe={false} transparent opacity={0.25} />
      </mesh>
      {/* корни */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * 1.3 * s, 0.35, Math.sin(a) * 1.3 * s]}
            rotation={[0.5, -a, 0.9]}
            castShadow
          >
            <cylinderGeometry args={[0.18 * s, 0.32 * s, 2.4 * s, 7]} />
            <meshStandardMaterial color="#4c382b" roughness={1} />
          </mesh>
        );
      })}
      {/* дупло / сквозной вход */}
      {hollow && (
        <group>
          <mesh position={[0, 1.1, 1.02 * s]} rotation={[0, 0, 0]}>
            <planeGeometry args={[1.5 * s, 2.1 * s]} />
            <meshBasicMaterial color="#0b0806" />
          </mesh>
          <mesh position={[0, 1.1, 1.04 * s]}>
            <torusGeometry args={[0.85 * s, 0.16 * s, 8, 18, Math.PI]} />
            <meshStandardMaterial color="#3a2a20" roughness={1} />
          </mesh>
          <mesh position={[0, 1.0, -1.02 * s]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.4 * s, 1.9 * s]} />
            <meshBasicMaterial color="#14100b" />
          </mesh>
          {/* тёплое свечение дупла без источника света (emissive-ободок) */}
          <mesh position={[0, 1.1, 1.06 * s]}>
            <torusGeometry args={[0.85 * s, 0.05 * s, 6, 18, Math.PI]} />
            <meshBasicMaterial color="#ff9d5a" transparent opacity={0.55} />
          </mesh>
        </group>
      )}
      {/* крона */}
      {[
        { px: 0, py: h + 1.5 * s, pz: 0, r: 3.4 * s },
        { px: 2.2 * s, py: h + 0.4 * s, pz: 1, r: 2.3 * s },
        { px: -2 * s, py: h + 0.7 * s, pz: -1, r: 2.5 * s },
        { px: 0.5 * s, py: h + 3 * s, pz: -0.5, r: 2 * s },
      ].map((c, i) => (
        <mesh key={i} position={[c.px, c.py, c.pz]} castShadow>
          <sphereGeometry args={[c.r, 12, 10]} />
          <meshStandardMaterial color={i % 2 ? "#3f7031" : "#4d8440"} roughness={0.9} />
        </mesh>
      ))}
      {/* мох */}
      <mesh position={[0.4 * s, 2.5, 0.8 * s]} scale={[1, 0.4, 1]}>
        <sphereGeometry args={[0.9 * s, 8, 6]} />
        <meshStandardMaterial color="#6fa050" roughness={1} />
      </mesh>
    </group>
  );
}

// ── Земляные гроты (копаные норы, не подвал) ──
function hash2(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function earthNoise(x: number, z: number) {
  return (
    Math.sin(x * 0.55) * Math.cos(z * 0.5) * 0.5 +
    Math.sin(x * 1.3 + z * 1.1) * 0.25 +
    Math.sin(x * 2.7 - z * 2.2) * 0.12
  );
}

function GrottoFloor() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(48, 58, 48, 56);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cA = new THREE.Color("#6a5138"); // сухая земля
    const cB = new THREE.Color("#3d2f22"); // влажные низины
    const cC = new THREE.Color("#8a6f4d"); // светлые бугры
    const cD = new THREE.Color("#54402c"); // утоптанная тропа
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + 5, z = pos.getZ(i) + 21;
      const n = earthNoise(x, z);
      pos.setY(i, n * 0.35);
      const t = (n + 0.87) / 1.74;
      tmp.copy(cB).lerp(cA, Math.min(1, t * 1.4));
      if (t > 0.62) tmp.lerp(cC, (t - 0.62) * 1.8);
      // утоптанная тропа между люками и завалом
      const pathD = Math.abs(x - 3) < 2.5 ? 0 : Math.min(Math.abs(x - 8), 3);
      if (pathD < 2 && z > 8 && z < 36) tmp.lerp(cD, 0.45);
      // влага у грибов
      tmp.offsetHSL(0, 0, (hash2(x, z) - 0.5) * 0.05);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo} position={[5, UNDER_Y, 21]} receiveShadow>
      <meshStandardMaterial vertexColors roughness={1} metalness={0} />
    </mesh>
  );
}

function GrottoCeiling() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(48, 58, 36, 42);
    g.rotateX(Math.PI / 2); // нормалью вниз
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cA = new THREE.Color("#4a3828");
    const cB = new THREE.Color("#2c2117");
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + 5, z = pos.getZ(i) + 21;
      const n = earthNoise(x * 1.2 + 7, z * 1.1);
      pos.setY(i, n * 0.28 - 0.1);
      tmp.copy(cA).lerp(cB, 0.35 + n * 0.3 + (hash2(x, z) - 0.5) * 0.3);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo} position={[5, -1.85, 21]}>
      <meshStandardMaterial vertexColors roughness={1} side={THREE.FrontSide} />
    </mesh>
  );
}

// комья слежавшейся земли вдоль границ — волнистые стены грота
function GrottoWalls() {
  const clod = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = 1 + (earthNoise(x * 2 + 3, z * 2 + y) * 0.28 + (hash2(x * 5, z * 5 + y * 3) - 0.5) * 0.22);
      pos.setXYZ(i, x * n, y * n * 0.85, z * n);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const spots = useMemo(() => {
    const arr: { x: number; y: number; z: number; s: number; ry: number; tint: string }[] = [];
    const push = (x: number, z: number, s = 1.7 + hash2(x * 1.7, z * 1.3) * 0.9) => {
      arr.push({
        x, z, s,
        y: UNDER_Y + 0.6 + s * 0.55,
        ry: hash2(x, z) * Math.PI * 2,
        tint: hash2(z, x) > 0.5 ? "#5d4936" : "#4c3a2a",
      });
    };
    // периметр главной залы
    for (let x = -15; x <= 25; x += 2.1) { push(x + (hash2(x, 1) - 0.5), 44.5); push(x + (hash2(x, 2) - 0.5), -3.2); }
    for (let z = -2; z <= 44; z += 2.1) { push(-16.2, z + (hash2(3, z) - 0.5)); push(26.2, z + (hash2(4, z) - 0.5)); }
    // изгибы внутри: ниши и выступы
    push(-9, 33, 2.2); push(13, 36, 2.4); push(-12, 14, 2.0); push(20, 8, 2.2);
    push(2, 6, 1.8); push(-2, 22, 1.6); push(11, 18, 1.7);
    return arr;
  }, []);
  return (
    <group>
      {spots.map((s, i) => (
        <group key={i}>
          <mesh geometry={clod} position={[s.x, s.y, s.z]} rotation={[0, s.ry, 0]} scale={[s.s * 1.15, s.s, s.s]} castShadow receiveShadow>
            <meshStandardMaterial color={s.tint} roughness={1} flatShading />
          </mesh>
          {/* мох на каждом третьем коме — грот живой */}
          {i % 3 === 0 && (
            <mesh position={[s.x + 0.3, s.y + s.s * 0.72, s.z + 0.2]} scale={[1, 0.32, 1]} rotation={[0, s.ry, 0]}>
              <sphereGeometry args={[s.s * 0.55, 8, 6]} />
              <meshStandardMaterial color={i % 2 ? "#5d8a44" : "#4a7340"} roughness={1} flatShading />
            </mesh>
          )}
        </group>
      ))}
      {/* земляные колонны-опоры (естественные, не балки) */}
      {[[-6, 30], [12, 32], [2, 12], [16, 2]].map(([x, z], i) => (
        <mesh key={`c${i}`} position={[x, UNDER_Y + 2.1, z]} rotation={[0.06 * (i - 1.5), 0, 0.05 * (i % 2 ? 1 : -1)]} castShadow>
          <cylinderGeometry args={[0.9 + (i % 2) * 0.3, 1.3, 4.6, 9, 3]} />
          <meshStandardMaterial color="#5a4632" roughness={1} flatShading />
        </mesh>
      ))}
      {/* сталактиты из слежавшейся земли */}
      {[
        [-4, 28, 1.4], [8, 34, 1.8], [0, 18, 1.2], [14, 20, 1.5], [6, 8, 1.3], [-10, 20, 1.1], [18, 28, 1.4],
      ].map(([x, z, l], i) => (
        <mesh key={`s${i}`} position={[x, -1.9 - l / 2, z]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.42, l, 8]} />
          <meshStandardMaterial color="#4e3b2a" roughness={1} flatShading />
        </mesh>
      ))}
      {/* сталагмиты */}
      {[
        [-7, 27, 0.7], [10, 30, 0.9], [3, 16, 0.6], [15, 15, 0.8],
      ].map(([x, z, h], i) => (
        <mesh key={`g${i}`} position={[x, burrowFloor(x, z) + h / 2, z]}>
          <coneGeometry args={[0.4, h, 8]} />
          <meshStandardMaterial color="#5d4a36" roughness={1} flatShading />
        </mesh>
      ))}
      {/* галька и комочки на полу */}
      {Array.from({ length: 46 }).map((_, i) => {
        const x = -13 + hash2(i, 7) * 36;
        const z = 0 + hash2(i, 13) * 40;
        const s = 0.08 + hash2(i, 29) * 0.22;
        return (
          <mesh key={`p${i}`} geometry={clod} position={[x, burrowFloor(x, z) + s * 0.4, z]} scale={[s, s * 0.7, s]}>
            <meshStandardMaterial color={hash2(i, 3) > 0.5 ? "#7a6248" : "#54402c"} roughness={1} flatShading />
          </mesh>
        );
      })}
    </group>
  );
}

// толстые изогнутые корни сквозь грот
function GrottoRoots() {
  const tubes = useMemo(() => {
    const mk = (pts: [number, number, number][], r: number) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      return new THREE.TubeGeometry(curve, 14, r, 6, false);
    };
    return [
      mk([[-12, -1.7, 34], [-8, -3.2, 30], [-6, -5.4, 28]], 0.16),
      mk([[10, -1.7, 38], [9, -3.4, 33], [10, -5.8, 30]], 0.2),
      mk([[2, -1.7, 16], [4, -3.5, 13], [3, -6, 11]], 0.14),
      mk([[-4, -1.7, 10], [-2, -3.8, 8], [-1, -6, 6]], 0.18),
      mk([[16, -1.7, 12], [15, -3.2, 9], [16, -5.6, 6]], 0.13),
      mk([[0, -2.2, 26], [3, -3.4, 25], [6, -4.5, 26]], 0.12),
    ];
  }, []);
  const hairs = useMemo(() => Array.from({ length: 30 }).map((_, i) => {
    const x = -13 + hash2(i, 51) * 36;
    const z = 0 + hash2(i, 77) * 42;
    const l = 0.5 + hash2(i, 99) * 1.8;
    const bend = (hash2(i, 111) - 0.5) * 0.5;
    return { x, z, l, bend };
  }), []);
  return (
    <group>
      {tubes.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color="#7a5f42" roughness={0.95} />
        </mesh>
      ))}
      {hairs.map((h, i) => (
        <mesh key={i} position={[h.x, -1.85 - h.l / 2, h.z]} rotation={[h.bend, 0, h.bend * 0.7]}>
          <cylinderGeometry args={[0.03, 0.055, h.l, 5]} />
          <meshStandardMaterial color="#8a6f4d" roughness={1} />
        </mesh>
      ))}
      {/* корешки-щупальца у пола */}
      {Array.from({ length: 12 }).map((_, i) => {
        const x = -10 + hash2(i, 5) * 28;
        const z = 4 + hash2(i, 9) * 32;
        return (
          <mesh key={`f${i}`} position={[x, burrowFloor(x, z) + 0.08, z]} rotation={[Math.PI / 2, 0, hash2(i, 2) * 3]}>
            <cylinderGeometry args={[0.04, 0.07, 1.2 + hash2(i, 4), 5]} />
            <meshStandardMaterial color="#6e563c" roughness={1} />
          </mesh>
        );
      })}
    </group>
  );
}

function GrottoLife() {
  return (
    <group>
      {/* светящиеся грибы-гроздья */}
      {[
        [-8, 30, "#7fd4ff"], [0, 36, "#7fd4ff"], [12, 28, "#b48aff"],
        [14, 12, "#7fd4ff"], [-6, 12, "#8affc1"], [6, 20, "#7fd4ff"], [-11, 24, "#b48aff"], [19, 22, "#8affc1"],
      ].map(([x, z, c], i) => (
        <group key={i} position={[x as number, burrowFloor(x as number, z as number), z as number]}>
          {[0, 1, 2].map((j) => (
            <group key={j} position={[(j - 1) * 0.28, 0, ((i + j) % 2) * 0.2]}>
              <mesh position={[0, 0.2 + j * 0.06, 0]}>
                <cylinderGeometry args={[0.05, 0.08, 0.4 + j * 0.1, 6]} />
                <meshStandardMaterial color="#cfc4ae" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.45 + j * 0.1, 0]}>
                <sphereGeometry args={[0.16 - j * 0.02, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
                <meshStandardMaterial color={c as string} emissive={c as string} emissiveIntensity={1.8} />
              </mesh>
            </group>
          ))}
          {/* ореол без источника света */}
          <mesh position={[0, 0.55, 0]}>
            <sphereGeometry args={[0.5, 10, 8]} />
            <meshBasicMaterial color={c as string} transparent opacity={0.12} depthWrite={false} />
          </mesh>
          {/* настоящие источники света — только 3 на весь грот */}
          {(i === 0 || i === 3 || i === 5) && (
            <pointLight position={[0, 0.9, 0]} intensity={4} distance={8} color={c as string} />
          )}
        </group>
      ))}
      {/* кристаллы соли */}
      {[
        [-5, 34], [9, 24], [13, 6],
      ].map(([x, z], i) => (
        <group key={`k${i}`} position={[x, burrowFloor(x, z), z]}>
          {[0, 1, 2].map((j) => (
            <mesh key={j} position={[(j - 1) * 0.22, 0.18 + j * 0.08, (j % 2) * 0.15]} rotation={[0.3, j * 1.2, 0.25]}>
              <octahedronGeometry args={[0.16, 0]} />
              <meshStandardMaterial color="#cfe8ff" emissive="#9fd4ff" emissiveIntensity={1.1} roughness={0.2} flatShading />
            </mesh>
          ))}
        </group>
      ))}
      {/* лужица — интерактивная (E — попить) */}
      <mesh position={[-3, burrowFloor(-3, 18) + 0.06, 18]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.3, 20]} />
        <meshStandardMaterial color="#3a4a5a" roughness={0.1} metalness={0.7} transparent opacity={0.85} />
      </mesh>
      <mesh position={[-3, burrowFloor(-3, 18) + 0.09, 18]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.35, 1.55, 24]} />
        <meshBasicMaterial color="#9fd4ff" transparent opacity={0.65} />
      </mesh>
      <mesh position={[-3, burrowFloor(-3, 18) + 0.7, 18]}>
        <sphereGeometry args={[0.14, 10, 8]} />
        <meshStandardMaterial color="#bfe6ff" emissive="#6fb8ff" emissiveIntensity={1.5} />
      </mesh>
      {/* тёплые отблески дневного света — 2 источника на грот */}
      <pointLight position={[-2, -3, 31]} intensity={14} distance={17} color="#ffdf9e" />
      <pointLight position={[16, -3, 3]} intensity={12} distance={16} color="#ffdf9e" />
    </group>
  );
}

// капли со свода — падают и исчезают
function GrottoDrips() {
  const drops = useMemo(() => [
    { x: -4, z: 28 }, { x: 8, z: 34 }, { x: 0, z: 18 },
    { x: 14, z: 20 }, { x: 6, z: 8 }, { x: -10, z: 20 },
  ], []);
  const ref = useRef<THREE.Group>(null);
  useFrame((st) => {
    if (!ref.current) return;
    const t = st.clock.elapsedTime;
    ref.current.children.forEach((child, i) => {
      const ph = ((t * 0.5 + i * 0.37) % 1);
      const top = -2.0;
      const bottom = burrowFloor(drops[i].x, drops[i].z) + 0.15;
      child.position.y = top + (bottom - top) * ph * ph;
      (child as THREE.Mesh).scale.setScalar(0.6 + ph * 0.7);
    });
  });
  return (
    <group ref={ref}>
      {drops.map((d, i) => (
        <mesh key={i} position={[d.x, -3, d.z]}>
          <sphereGeometry args={[0.05, 6, 6]} />
          <meshBasicMaterial color="#bfe0ff" transparent opacity={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function GrottoDust({ count = 90 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null);
  const pos = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = -13 + Math.random() * 38;
      arr[i * 3 + 1] = UNDER_Y + 0.4 + Math.random() * 3.6;
      arr[i * 3 + 2] = 0 + Math.random() * 42;
    }
    return arr;
  }, [count]);
  useFrame((st) => {
    if (ref.current) {
      ref.current.rotation.y = Math.sin(st.clock.elapsedTime * 0.04) * 0.04;
      (ref.current.material as THREE.PointsMaterial).opacity = 0.45 + Math.sin(st.clock.elapsedTime * 1.6) * 0.15;
    }
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.09} color="#ffe6b0" transparent opacity={0.5} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

// ── Подземелье ──
function Burrow() {
  return (
    <group>
      <GrottoFloor />
      <GrottoCeiling />
      <GrottoWalls />
      <GrottoRoots />
      <GrottoLife />
      <GrottoDust />
      <GrottoDrips />
      {/* световые шахты из люков — пробивают свод */}
      {BURROW_PORTALS.map((p) => (
        <group key={p.id} position={[p.bottom.x, UNDER_Y, p.bottom.z]}>
          <mesh position={[0, 2.3, 0]}>
            <cylinderGeometry args={[0.85, 1.5, 4.8, 12, 1, true]} />
            <meshBasicMaterial color="#ffedb5" transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <mesh position={[0, 2.3, 0]}>
            <cylinderGeometry args={[0.4, 0.7, 4.8, 10, 1, true]} />
            <meshBasicMaterial color="#fff8dc" transparent opacity={0.2} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          {/* земляной валик вокруг лаза */}
          <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.95, 1.7, 18]} />
            <meshStandardMaterial color="#6a5138" roughness={1} />
          </mesh>
          {Array.from({ length: 7 }).map((_, i) => {
            const a = (i / 7) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 1.5, 0.15, Math.sin(a) * 1.5]} scale={[1, 0.5, 1]}>
                <sphereGeometry args={[0.35, 8, 6]} />
                <meshStandardMaterial color="#5d4936" roughness={1} flatShading />
              </mesh>
            );
          })}
        </group>
      ))}
      <BurrowBlockage />
    </group>
  );
}

function BurrowBlockage() {
  const done = useGame((s) => s.flags["blockageDone"]);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (group.current) {
      const sh = refs.gnaw.shake;
      group.current.position.x = 6 + (Math.random() - 0.5) * sh * 0.12;
      group.current.position.y = burrowFloor(6, 26) + 0.75 + (Math.random() - 0.5) * sh * 0.06;
      const left = 1 - useGame.getState().gnawProgress * 0.5;
      group.current.scale.setScalar(done ? 0.001 : Math.max(0.55, left));
      if (done) group.current.visible = false; else group.current.visible = true;
    }
  });
  if (done) return null;
  return (
    <group ref={group} position={[6, burrowFloor(6, 26) + 0.75, 26]}>
      {/* земляная пробка */}
      <mesh position={[0, -0.3, 0]} scale={[1.6, 0.8, 0.7]}>
        <sphereGeometry args={[1.3, 12, 10]} />
        <meshStandardMaterial color="#4e3a28" roughness={1} flatShading />
      </mesh>
      {/* ветки, корни, камни */}
      {Array.from({ length: 11 }).map((_, i) => (
        <mesh
          key={i}
          position={[(hash2(i, 1) - 0.5) * 3.0, (hash2(i, 2) - 0.5) * 1.8, (hash2(i, 3) - 0.5) * 0.9]}
          rotation={[hash2(i, 4) * 0.9, 0, 0.3 + hash2(i, 5) * 1.0]}
          castShadow
        >
          <cylinderGeometry args={[0.08, 0.11, 2.4 + hash2(i, 6) * 1.2, 7]} />
          <meshStandardMaterial color={i % 3 ? "#6e5138" : "#7a6248"} roughness={1} />
        </mesh>
      ))}
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={`r${i}`} position={[(hash2(i, 11) - 0.5) * 2.6, -0.5 + hash2(i, 12) * 0.8, (hash2(i, 13) - 0.5) * 0.7]}>
          <dodecahedronGeometry args={[0.28 + hash2(i, 14) * 0.2, 0]} />
          <meshStandardMaterial color="#7a6a55" roughness={1} flatShading />
        </mesh>
      ))}
      {/* мох и метка */}
      <mesh position={[-0.6, 0.9, 0.2]}>
        <sphereGeometry args={[0.55, 8, 6]} />
        <meshStandardMaterial color="#4d7a3a" roughness={1} flatShading />
      </mesh>
      <mesh position={[0, 1.7, 0]}>
        <sphereGeometry args={[0.17, 10, 8]} />
        <meshStandardMaterial color="#ffcf4d" emissive="#ff9d2e" emissiveIntensity={1.6} />
      </mesh>
      <mesh position={[0, 1.7, 0]}>
        <sphereGeometry args={[0.34, 10, 8]} />
        <meshBasicMaterial color="#ffcf4d" transparent opacity={0.25} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ── Ручей ──
function Stream() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((st) => {
    if (ref.current) {
      (ref.current.material as THREE.MeshStandardMaterial).opacity = 0.75 + Math.sin(st.clock.elapsedTime * 2) * 0.08;
    }
  });
  const pts: [number, number][] = [];
  for (let x = -40; x <= 40; x += 2) {
    const z = -20 - Math.sin(x * 0.08) * 3;
    pts.push([x, z]);
  }
  return (
    <group>
      {pts.map(([x, z], i) => {
        const y = groundHeight(x, z) + 0.35;
        return (
          <mesh key={i} ref={i === 10 ? ref : undefined} position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.4, 3.4]} />
            <meshStandardMaterial color="#5fb2e8" transparent opacity={0.8} roughness={0.2} metalness={0.3} />
          </mesh>
        );
      })}
      {/* кувшинки — платформа для прыжков */}
      {[[-18, -19.2], [-14, -20.5], [-10, -19.4], [-6, -20.8]].map(([x, z], i) => (
        <mesh key={i} position={[x, groundHeight(x, z) + 0.45, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.9, 14]} />
          <meshStandardMaterial color="#3f8a4a" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

// ── Семечки ──
function Seeds() {
  return (
    <group>
      {SEEDS.map((s) => (
        <SeedMesh key={s.id} id={s.id} x={s.x} z={s.z} under={s.under} />
      ))}
    </group>
  );
}
function SeedMesh({ id, x, z, under }: { id: string; x: number; z: number; under: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const taken = useGame((s) => s.flags[`seed_${id}`]);
  useFrame((st) => {
    const g = ref.current;
    if (!g) return;
    const isTaken = refs.collectedSeeds.has(id);
    g.visible = !isTaken;
    if (!isTaken) {
      g.position.y += Math.sin(st.clock.elapsedTime * 3 + x) * 0.0015;
      g.rotation.y += 0.02;
    }
    void taken;
  });
  const y = under ? burrowFloor(x, z) + 0.5 : groundHeight(x, z) + 0.45;
  return (
    <group ref={ref} position={[x, y, z]}>
      <mesh castShadow>
        <icosahedronGeometry args={[0.22, 0]} />
        <meshStandardMaterial color="#ffcf4d" emissive="#ff9d2e" emissiveIntensity={1.4} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.02, 0]}>
        <sphereGeometry args={[0.34, 12, 10]} />
        <meshBasicMaterial color="#ffcf4d" transparent opacity={0.22} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ── Грызаемые на поверхности ──
function Gnawables() {
  const gnawed = refs.gnawed;
  void gnawed;
  const g1 = useGame((s) => s.flags["blockageDone"]);
  void g1;
  return (
    <group>
      {GNAW_SPOTS.filter((g) => !g.under).map((g) => (
        <GnawMesh key={g.id} id={g.id} x={g.x} z={g.z} />
      ))}
    </group>
  );
}
function GnawMesh({ id, x, z }: { id: string; x: number; z: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = !refs.gnawed.has(id);
  });
  const y = groundHeight(x, z);
  return (
    <group ref={ref} position={[x, y, z]}>
      <mesh position={[0, 0.5, 0]} rotation={[0, 0.4, Math.PI / 2.2]} castShadow>
        <cylinderGeometry args={[0.32, 0.4, 3.2, 8]} />
        <meshStandardMaterial color="#6b4f36" roughness={1} />
      </mesh>
      <mesh position={[0, 1.0, 0]}>
        <sphereGeometry args={[0.2, 8, 6]} />
        <meshBasicMaterial color="#ffcf4d" transparent opacity={0.0} depthWrite={false} />
      </mesh>
      {/* метка "грызи" */}
      <mesh position={[0, 1.4, 0]}>
        <sphereGeometry args={[0.16, 10, 8]} />
        <meshStandardMaterial color="#ffcf4d" emissive="#ff9d2e" emissiveIntensity={1.2} />
      </mesh>
    </group>
  );
}

// ── Порталы (норы-входы) ──
function Portals() {
  return (
    <group>
      {BURROW_PORTALS.map((p) => {
        const y = groundHeight(p.top.x, p.top.z);
        return (
          <group key={p.id} position={[p.top.x, y, p.top.z]}>
            {/* холмик */}
            <mesh position={[0, 0.1, 0]} scale={[1, 0.45, 1]}>
              <sphereGeometry args={[2.2, 14, 10]} />
              <meshStandardMaterial color="#6b5a44" roughness={1} />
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
            {/* трава вокруг */}
            {[0, 1, 2, 3].map((i) => (
              <mesh key={i} position={[(Math.random() - 0.5) * 3.5, 0.7, (Math.random() - 0.5) * 3]} rotation={[0, Math.random() * 3, 0.15]}>
                <coneGeometry args={[0.12, 1.4, 5]} />
                <meshStandardMaterial color="#5d9440" roughness={0.9} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

// ── Гора + город ──
function MountainAndCity() {
  const peakY = groundHeight(0, -92);
  return (
    <group>
      {/* снежная шапка */}
      <mesh position={[0, peakY + 0.4, -92]}>
        <sphereGeometry args={[7, 16, 12]} />
        <meshStandardMaterial color="#eef3f7" roughness={0.6} />
      </mesh>
      {/* скалы пика */}
      {[[-4, -88, 2.2], [4, -90, 1.8], [0, -96, 2.5], [-6, -94, 1.4]].map(([x, z, s], i) => (
        <mesh key={i} position={[x, groundHeight(x, z) + 0.6, z]} rotation={[0.4, i, 0.2]} castShadow>
          <dodecahedronGeometry args={[s as number, 0]} />
          <meshStandardMaterial color="#7d8188" roughness={0.95} flatShading />
        </mesh>
      ))}
      {/* смотровая площадка */}
      <mesh position={[0, peakY + 0.15, -92]} receiveShadow>
        <cylinderGeometry args={[3.4, 3.8, 0.5, 18]} />
        <meshStandardMaterial color="#8a8d94" roughness={0.9} />
      </mesh>
      {/* столб-маяк цели */}
      <ObjectiveBeacon />
      {/* город за горой */}
      <group position={[0, 0, -165]}>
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
  return (
    <group position={[0, baseY, 0]}>
      {/* земля города */}
      <mesh position={[0, -1, 0]}>
        <boxGeometry args={[110, 2, 50]} />
        <meshStandardMaterial color="#2c3242" roughness={1} />
      </mesh>
      {buildings.map((b, i) => (
        <group key={i} position={[b.x, b.h / 2 - 1, b.z]}>
          <mesh>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial color={b.c} roughness={0.8} emissive="#3a2c14" emissiveIntensity={0.35} />
          </mesh>
          {/* окна светятся сами (без источников света) */}
          <mesh position={[0, 0, b.d / 2 + 0.02]}>
            <planeGeometry args={[b.w * 0.8, b.h * 0.7]} />
            <meshBasicMaterial color="#ffcf7a" transparent opacity={0.6} />
          </mesh>
          <mesh position={[0, 0, -b.d / 2 - 0.02]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[b.w * 0.8, b.h * 0.7]} />
            <meshBasicMaterial color="#ffb86b" transparent opacity={0.35} />
          </mesh>
        </group>
      ))}
      {/* два общих зарева вместо 42 источников */}
      <pointLight position={[-20, 10, 0]} intensity={120} distance={70} color="#ffbe6b" />
      <pointLight position={[20, 12, -5]} intensity={120} distance={70} color="#ffc98a" />
      {/* зарево */}
      <mesh position={[0, 8, 0]}>
        <sphereGeometry args={[55, 16, 12]} />
        <meshBasicMaterial color="#ffb86b" transparent opacity={0.12} side={THREE.BackSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

function ObjectiveBeacon() {
  const quest = useGame((s) => s.quest);
  const obj = objectiveFor(quest);
  const ref = useRef<THREE.Mesh>(null);
  const grp = useRef<THREE.Group>(null);
  useFrame((st) => {
    if (ref.current) {
      (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(st.clock.elapsedTime * 2.5) * 0.1;
      ref.current.rotation.y += 0.01;
    }
    if (grp.current) {
      const under = refs.player.underground;
      const targetY = under ? UNDER_Y : groundHeight(obj.x, obj.z);
      grp.current.position.y = THREE.MathUtils.lerp(grp.current.position.y, targetY, 0.1);
    }
  });
  const y0 = groundHeight(obj.x, obj.z);
  return (
    <group ref={grp} position={[obj.x, y0, obj.z]}>
      <mesh ref={ref} position={[0, 6, 0]}>
        <cylinderGeometry args={[0.7, 1.1, 14, 12, 1, true]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.3} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.6, 0]}>
        <torusGeometry args={[1.1, 0.08, 8, 24]} />
        <meshBasicMaterial color="#ffd166" />
      </mesh>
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
      <pointsMaterial size={0.35} color="#ffe08a" transparent opacity={0.8} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

// ── Мир целиком ──
export function World({ graphics }: { graphics: string }) {
  const grassCount = graphics === "low" ? 1200 : graphics === "medium" ? 3500 : graphics === "high" ? 6500 : 10000;
  const fireCount = graphics === "low" ? 40 : graphics === "medium" ? 90 : 160;
  const shadow = graphics !== "low";
  return (
    <group>
      <Sky sunPosition={[60, 35, -80]} turbidity={6} rayleigh={1.2} />
      <Stars radius={300} depth={60} count={graphics === "low" ? 800 : 2500} factor={4} fade speed={0.6} />
      <fog attach="fog" args={["#a8c4d8", 45, 230]} />
      <hemisphereLight args={["#bcd8ff", "#4a5a3a", 0.75]} />
      <directionalLight
        position={[40, 55, -20]}
        intensity={1.9}
        color="#fff2d8"
        castShadow={shadow}
        shadow-mapSize={[graphics === "ultra" ? 4096 : graphics === "high" ? 2048 : 1024, graphics === "ultra" ? 4096 : graphics === "high" ? 2048 : 1024]}
        shadow-camera-left={-60} shadow-camera-right={60}
        shadow-camera-top={60} shadow-camera-bottom={-60}
        shadow-bias={-0.0004}
      />
      {/* контровой для DDGI-имитации */}
      <directionalLight position={[-30, 20, 40]} intensity={0.35} color="#9db8ff" />
      {(graphics === "high" || graphics === "ultra") && (
        <pointLight position={[0, 12, -92]} intensity={60} distance={40} color="#ffd9a0" />
      )}
      <Terrain />
      <GrassFixed count={grassCount} />
      {TREES.map((t, i) => <Tree key={i} x={t.x} z={t.z} s={t.s} hollow={t.hollow} />)}
      {/* поваленные брёвна */}
      <FallenLogs />
      {ROCKS.map((r, i) => (
        <mesh key={i} position={[r.x, groundHeight(r.x, r.z) + 0.3 * r.s, r.z]} rotation={[0.3, i * 1.3, 0.2]} castShadow receiveShadow>
          <dodecahedronGeometry args={[0.9 * r.s, 0]} />
          <meshStandardMaterial color="#83868d" roughness={0.95} flatShading />
        </mesh>
      ))}
      {/* грибы/цветы */}
      {Array.from({ length: 40 }).map((_, i) => {
        const x = (Math.random() - 0.5) * 100;
        const z = 35 - Math.random() * 95;
        const y = groundHeight(x, z);
        const red = Math.random() > 0.5;
        return (
          <group key={i} position={[x, y, z]}>
            <mesh position={[0, 0.15, 0]}>
              <cylinderGeometry args={[0.05, 0.07, 0.3, 6]} />
              <meshStandardMaterial color="#ddd2ba" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.34, 0]}>
              <sphereGeometry args={[0.14, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color={red ? "#d94f4f" : "#e8a94f"} roughness={0.6} />
            </mesh>
          </group>
        );
      })}
      <Portals />
      <Burrow />
      <Stream />
      <Seeds />
      <Gnawables />
      <MountainAndCity />
      <Fireflies count={fireCount} />
    </group>
  );
}

function FallenLogs() {
  return (
    <group>
      {[
        { x: -4, z: 14, r: 0.5 },
        { x: 10, z: -8, r: 0.2 },
      ].map((l, i) => {
        const y = groundHeight(l.x, l.z) + 0.5;
        return (
          <group key={i} position={[l.x, y, l.z]} rotation={[0, l.r, Math.PI / 2]}>
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[0.55, 0.65, 6, 10]} />
              <meshStandardMaterial color="#5f4633" roughness={1} />
            </mesh>
            {/* сквозной лаз */}
            <mesh position={[0, 0, 0]} rotation={[0, 0, 0]}>
              <torusGeometry args={[0.45, 0.1, 8, 16]} />
              <meshStandardMaterial color="#3a2c20" roughness={1} />
            </mesh>
            <mesh position={[0.1, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <circleGeometry args={[0.42, 14]} />
              <meshBasicMaterial color="#0a0705" />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// отдельный экспорт чтобы tree-shaking не ругался
export { Grass };

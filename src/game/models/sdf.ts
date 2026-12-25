// Процедурное моделирование: кости + SDF-примитивы → цельная гладкая сетка (surface nets)
// с вертексными цветами, весами скиннинга и длиной шерсти.
import * as THREE from "three";

export type V3 = [number, number, number];

export interface BoneDef {
  name: string;
  parent?: string;
  pos: V3; // позиция в bind-позе (в пространстве модели)
}

/** Капсула с двумя радиусами (b задан) или эллипсоид (r3 задан) */
export interface Prim {
  bone: string;
  a: V3;
  b?: V3;
  r: number;
  r2?: number;
  r3?: V3;
  color: string;
  fur?: number; // 0..1 — множитель длины шерсти
}

/** «Покраска» — эллипсоидальная область, меняющая цвет/шерсть без изменения формы */
export interface Paint {
  c: V3;
  r: V3;
  color: string;
  fur?: number;
  soft?: number;
}

export interface SkinSpec {
  bones: BoneDef[];
  prims: Prim[];
  paints?: Paint[];
  voxel: number;
  blend?: number;
}

function primDist(p: Prim, x: number, y: number, z: number): number {
  const ax = x - p.a[0], ay = y - p.a[1], az = z - p.a[2];
  if (p.r3) {
    const [rx, ry, rz] = p.r3;
    const k0 = Math.hypot(ax / rx, ay / ry, az / rz);
    const k1 = Math.hypot(ax / (rx * rx), ay / (ry * ry), az / (rz * rz));
    return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
  }
  const b = p.b ?? p.a;
  const bx = b[0] - p.a[0], by = b[1] - p.a[1], bz = b[2] - p.a[2];
  const l2 = bx * bx + by * by + bz * bz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, (ax * bx + ay * by + az * bz) / l2)) : 0;
  const r = p.r + ((p.r2 ?? p.r) - p.r) * t;
  return Math.hypot(ax - bx * t, ay - by * t, az - bz * t) - r;
}

function smin(a: number, b: number, k: number) {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

/**
 * Мягкость перехода весов скиннинга между костями (в долях от радиуса сглаживания primitives).
 * При 0.28 веса менялись почти ступенькой, и в беге/мытье на брюшке между лапами рёбра растягивались до 6× («конфетная обёртка»).
 * 0.8 — измеренный оптимум по растяжению рёбер (бег: 180 → 20 растянутых рёбер, ходьба и крадучка — 0).
 */
const SKIN_SOFT = 0.8;

const cache = new Map<string, THREE.BufferGeometry>();

export function buildSkinGeometry(key: string, spec: SkinSpec): THREE.BufferGeometry {
  const hit = cache.get(key);
  if (hit) return hit;
  const { prims, voxel, bones } = spec;
  const k = spec.blend ?? 0.06;

  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of prims) {
    const rad = p.r3 ? Math.max(...p.r3) : Math.max(p.r, p.r2 ?? p.r);
    for (const q of [p.a, p.b ?? p.a]) {
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], q[i] - rad);
        hi[i] = Math.max(hi[i], q[i] + rad);
      }
    }
  }
  for (let i = 0; i < 3; i++) { lo[i] -= voxel * 2.5; hi[i] += voxel * 2.5; }
  const nx = Math.ceil((hi[0] - lo[0]) / voxel) + 1;
  const ny = Math.ceil((hi[1] - lo[1]) / voxel) + 1;
  const nz = Math.ceil((hi[2] - lo[2]) / voxel) + 1;

  const field = (x: number, y: number, z: number) => {
    let d = 1e9;
    for (const p of prims) d = smin(d, primDist(p, x, y, z), k);
    return d;
  };

  const grid = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, l: number) => i + nx * (j + ny * l);
  for (let l = 0; l < nz; l++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        grid[id(i, j, l)] = field(lo[0] + i * voxel, lo[1] + j * voxel, lo[2] + l * voxel);

  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const positions: number[] = [];
  for (let l = 0; l < nz - 1; l++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (let c = 0; c < 8; c++) {
          for (const bit of [1, 2, 4]) {
            if (c & bit) continue;
            const c2 = c | bit;
            const v1 = grid[id(i + (c & 1), j + ((c >> 1) & 1), l + ((c >> 2) & 1))];
            const v2 = grid[id(i + (c2 & 1), j + ((c2 >> 1) & 1), l + ((c2 >> 2) & 1))];
            if (v1 < 0 === v2 < 0) continue;
            const t = v1 / (v1 - v2);
            sx += (c & 1) + (bit === 1 ? t : 0);
            sy += ((c >> 1) & 1) + (bit === 2 ? t : 0);
            sz += ((c >> 2) & 1) + (bit === 4 ? t : 0);
            n++;
          }
        }
        if (!n) continue;
        cellVert[id(i, j, l)] = positions.length / 3;
        positions.push(lo[0] + (i + sx / n) * voxel, lo[1] + (j + sy / n) * voxel, lo[2] + (l + sz / n) * voxel);
      }

  // нормали из градиента поля
  const count = positions.length / 3;
  const normals = new Float32Array(count * 3);
  const e = voxel * 0.5;
  const nv = new THREE.Vector3();
  for (let v = 0; v < count; v++) {
    const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
    nv.set(
      field(x + e, y, z) - field(x - e, y, z),
      field(x, y + e, z) - field(x, y - e, z),
      field(x, y, z + e) - field(x, y, z - e)
    ).normalize();
    nv.toArray(normals, v * 3);
  }

  const index: number[] = [];
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  const tri = (a: number, b: number, c: number) => {
    va.fromArray(positions, a * 3); vb.fromArray(positions, b * 3); vc.fromArray(positions, c * 3);
    vb.sub(va); vc.sub(va); vb.cross(vc);
    nv.fromArray(normals, a * 3);
    if (vb.dot(nv) >= 0) index.push(a, b, c);
    else index.push(a, c, b);
  };
  const dims = [nx, ny, nz];
  for (let l = 1; l < nz - 1; l++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const p = [i, j, l];
        const v0 = grid[id(i, j, l)];
        for (let axis = 0; axis < 3; axis++) {
          if (p[axis] + 1 >= dims[axis]) continue;
          const q = [...p]; q[axis]++;
          if (v0 < 0 === grid[id(q[0], q[1], q[2])] < 0) continue;
          const u = (axis + 1) % 3, w = (axis + 2) % 3;
          const cell = (du: number, dw: number) => {
            const c = [...p]; c[u] -= du; c[w] -= dw;
            return cellVert[id(c[0], c[1], c[2])];
          };
          const a = cell(0, 0), b = cell(1, 0), c = cell(1, 1), d = cell(0, 1);
          if (a < 0 || b < 0 || c < 0 || d < 0) continue;
          // диагональ квада — по более короткой паре вершин: без «ломаных» слайверов на изгибах
          const dist2 = (m: number, n: number) => (positions[m * 3] - positions[n * 3]) ** 2 + (positions[m * 3 + 1] - positions[n * 3 + 1]) ** 2 + (positions[m * 3 + 2] - positions[n * 3 + 2]) ** 2;
          if (dist2(a, c) <= dist2(b, d)) { tri(a, b, c); tri(a, c, d); }
          else { tri(a, b, d); tri(b, c, d); }
        }
      }

  // цвета, веса, длина шерсти
  const colors = new Float32Array(count * 3);
  const fur = new Float32Array(count);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const boneId = new Map(bones.map((b, i) => [b.name, i]));
  const primCol = prims.map((p) => new THREE.Color(p.color));
  const paints = (spec.paints ?? []).map((p) => ({ ...p, col: new THREE.Color(p.color) }));
  const col = new THREE.Color();
  const d = new Float32Array(prims.length);
  const bw = new Float32Array(bones.length);
  for (let v = 0; v < count; v++) {
    const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
    let dmin = 1e9;
    for (let i = 0; i < prims.length; i++) { d[i] = primDist(prims[i], x, y, z); if (d[i] < dmin) dmin = d[i]; }
    bw.fill(0);
    let r = 0, g = 0, b = 0, f = 0, cs = 0;
    for (let i = 0; i < prims.length; i++) {
      const w = Math.exp(-(d[i] - dmin) / (k * SKIN_SOFT));
      bw[boneId.get(prims[i].bone) ?? 0] += w;
      const cw = Math.exp(-(d[i] - dmin) / 0.012);
      r += primCol[i].r * cw; g += primCol[i].g * cw; b += primCol[i].b * cw;
      f += (prims[i].fur ?? 1) * cw; cs += cw;
    }
    col.setRGB(r / cs, g / cs, b / cs);
    let furV = f / cs;
    for (const p of paints) {
      const q = Math.hypot((x - p.c[0]) / p.r[0], (y - p.c[1]) / p.r[1], (z - p.c[2]) / p.r[2]);
      const soft = p.soft ?? 0.3;
      const a = 1 - THREE.MathUtils.smoothstep(q, 1 - soft, 1 + soft);
      if (a > 0) {
        col.lerp(p.col, a);
        if (p.fur !== undefined) furV += (p.fur - furV) * a;
      }
    }
    // лёгкая пестрота меха
    const n = Math.sin(x * 61.7 + y * 23.1) * Math.sin(z * 47.3 - y * 39.9);
    col.multiplyScalar(1 + n * 0.07);
    col.toArray(colors, v * 3);
    fur[v] = furV;

    const top = Array.from(bw.keys()).sort((i, j) => bw[j] - bw[i]).slice(0, 4);
    const sum = top.reduce((s, i) => s + bw[i], 0) || 1;
    for (let t = 0; t < 4; t++) {
      skinIndex[v * 4 + t] = top[t] ?? 0;
      skinWeight[v * 4 + t] = top[t] !== undefined ? bw[top[t]] / sum : 0;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("furLen", new THREE.BufferAttribute(fur, 1));
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(skinIndex, 4));
  geo.setAttribute("skinWeight", new THREE.BufferAttribute(skinWeight, 4));
  geo.setIndex(index);
  cache.set(key, geo);
  return geo;
}

export interface Rig {
  group: THREE.Group;
  bones: Record<string, THREE.Bone>;
  bind: Record<string, THREE.Vector3>;
  skeleton: THREE.Skeleton;
}

export function buildSkeleton(defs: BoneDef[]): Rig {
  const group = new THREE.Group();
  const bones: Record<string, THREE.Bone> = {};
  const bind: Record<string, THREE.Vector3> = {};
  const list: THREE.Bone[] = [];
  for (const d of defs) {
    const bone = new THREE.Bone();
    bone.name = d.name;
    bind[d.name] = new THREE.Vector3(...d.pos);
    bone.position.copy(bind[d.name]);
    if (d.parent) {
      bone.position.sub(bind[d.parent]);
      bones[d.parent].add(bone);
    } else group.add(bone);
    bones[d.name] = bone;
    list.push(bone);
  }
  group.updateMatrixWorld(true);
  return { group, bones, bind, skeleton: new THREE.Skeleton(list) };
}

export function addSkinned(rig: Rig, geo: THREE.BufferGeometry, mat: THREE.Material, shadows = true) {
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = shadows;
  mesh.receiveShadow = false;
  rig.group.add(mesh);
  mesh.bind(rig.skeleton, new THREE.Matrix4());
  // сфера с запасом на анимацию: невидимые модели не рисуются
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  mesh.boundingSphere = geo.boundingSphere!.clone();
  mesh.boundingSphere.radius = mesh.boundingSphere.radius * 1.6 + 0.3;
  mesh.frustumCulled = true;
  return mesh;
}

/** Шерсть-оболочки (fur shells) поверх скиннутой сетки */
export function addFur(rig: Rig, geo: THREE.BufferGeometry, layers: number, length: number) {
  for (let i = 1; i <= layers; i++) {
    const h = i / layers;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uShell = { value: h };
      sh.uniforms.uLen = { value: length };
      sh.vertexShader =
        "attribute float furLen; uniform float uShell; uniform float uLen; varying vec3 vRest; varying float vFur;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vRest = position; vFur = furLen;
          transformed += normalize(normal) * uLen * uShell * furLen;
          transformed.y -= uLen * 0.45 * uShell * uShell * furLen;
          transformed.z -= uLen * 0.55 * uShell * uShell * furLen;`
        );
      sh.fragmentShader =
        "uniform float uShell; varying vec3 vRest; varying float vFur;\n" +
        sh.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          vec3 cell = floor(vRest * 135.0);
          float hsh = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          if (vFur < 0.25 || hsh < uShell * 0.92) discard;
          diffuseColor.rgb *= 0.78 + 0.55 * uShell + (hsh - 0.5) * 0.22;`
        );
    };
    m.customProgramCacheKey = () => "fur-shell";
    const mesh = addSkinned(rig, geo, m, false);
    mesh.userData.noAO = true;
  }
}

export function furLayers(graphics: string, hero = false) {
  if (graphics === "ultra") return hero ? 22 : 12;
  if (graphics === "high") return hero ? 12 : 6;
  if (graphics === "medium") return hero ? 5 : 0;
  return 0;
}

/** Обычная меш-деталь, прикреплённая к кости (позиция задаётся в пространстве модели) */
export function attach(
  rig: Rig, bone: string, geo: THREE.BufferGeometry, mat: THREE.Material,
  pos: V3, scale: V3 = [1, 1, 1], rot: V3 = [0, 0, 0]
) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos).sub(rig.bind[bone]);
  m.scale.set(...scale);
  m.rotation.set(...rot);
  m.castShadow = true;
  rig.bones[bone].add(m);
  return m;
}

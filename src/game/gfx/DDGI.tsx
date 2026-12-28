// DDGI: динамическая диффузная глобальная иллюминация на решётке зондов.
// Сцена представляется воксельным объёмом (рельеф, стволы, камни, своды пещер, светящиеся грибы),
// каждый кадр часть зондов пускает лучи на GPU, результат копится в октаэдральных атласах
// освещённости и расстояний (тест видимости Чебышёва), отражённый свет переносится многократно.
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { ddgiUniforms, PROBE_GLSL, SAMPLE_GLSL, PROBES, SPACING, OFFSET, IRR_TILE, DIST_TILE, ATLAS_COLS, ATLAS_ROWS, MAX_PROBE_DIST } from "./ddgiShared";
import { env, SUN_DIR, SUN_COLOR, SUN_INTENSITY } from "./env";
import { day } from "../DaySky";
import { groundHeight, terrainSplat, TREES, ROCKS, LOGS, STUMP, UNDER_Y } from "../world";
import { cavePlan, caveFloor, caveField, CAVE_GLOWS, CAVE_LIGHTS } from "../cave";
import { refs } from "../store";

const VX = 96, VY = 32, VZ = 96, CELL = 0.5;
const RAYS = 128, ROWS = 512; // зондов за кадр

// ── Вокселизация (порциями по слоям, без фризов) ─────────────────────────
class Voxelizer {
  front = makeVolume();
  back = makeVolume();
  min = new THREE.Vector3();
  private nextMin = new THREE.Vector3();
  private z = -1;
  private under = false;
  ready = false;

  private desired(p: { x: number; y: number; z: number }, under: boolean) {
    const s = 2;
    return new THREE.Vector3(
      Math.round(p.x / s) * s - (VX * CELL) / 2,
      under ? UNDER_Y - 2 : Math.round((p.y - 4) / s) * s,
      Math.round(p.z / s) * s - (VZ * CELL) / 2
    );
  }

  step(p: { x: number; y: number; z: number }, under: boolean, slices: number): boolean {
    const want = this.desired(p, under);
    if (this.z < 0) {
      const drift = this.ready ? Math.max(Math.abs(want.x - this.min.x), Math.abs(want.z - this.min.z), Math.abs(want.y - this.min.y) * 0.7) : 99;
      if (drift < 3.5 && under === this.under) return false;
      this.nextMin.copy(want);
      this.under = under;
      this.z = 0;
      (this.back.image.data as Uint8Array).fill(0);
    }
    const end = Math.min(VZ, this.z + slices);
    for (; this.z < end; this.z++) this.slice(this.z);
    if (this.z >= VZ) {
      this.stamp();
      this.back.needsUpdate = true;
      [this.front, this.back] = [this.back, this.front];
      this.min.copy(this.nextMin);
      this.z = -1;
      this.ready = true;
      return true;
    }
    return false;
  }

  invalidate() {
    this.ready = false;
    this.z = -1;
  }

  private put(i: number, j: number, k: number, r: number, g: number, b: number, a = 255) {
    const d = this.back.image.data as Uint8Array;
    const o = (i + VX * (j + VY * k)) * 4;
    d[o] = Math.sqrt(r) * 255; d[o + 1] = Math.sqrt(g) * 255; d[o + 2] = Math.sqrt(b) * 255; d[o + 3] = a;
  }

  private slice(k: number) {
    const m = this.nextMin;
    const z = m.z + (k + 0.5) * CELL;
    for (let i = 0; i < VX; i++) {
      const x = m.x + (i + 0.5) * CELL;
      if (this.under) {
        const plan = cavePlan(x, z);
        const floor = caveFloor(x, z);
        for (let j = 0; j < VY; j++) {
          const y = m.y + (j + 0.5) * CELL;
          if (plan.d > 1.6 || caveField(x, y, z, plan.d, plan.h, floor) > 0) {
            if (y < floor + 0.3) this.put(i, j, k, 0.16, 0.1, 0.055);
            else if (y < floor + 3) this.put(i, j, k, 0.12, 0.075, 0.045);
            else this.put(i, j, k, 0.07, 0.048, 0.032);
          }
        }
      } else {
        const h = groundHeight(x, z);
        const top = Math.min(VY, Math.ceil((h - m.y) / CELL - 0.5));
        if (top <= 0) continue;
        const s = terrainSplat(x, z, h, 0);
        const r = 0.08 * s.grass + 0.16 * s.dirt + 0.22 * s.rock + 0.3 * s.sand + s.snow * 0.5;
        const g = 0.18 * s.grass + 0.11 * s.dirt + 0.22 * s.rock + 0.23 * s.sand + s.snow * 0.5;
        const b = 0.035 * s.grass + 0.06 * s.dirt + 0.23 * s.rock + 0.12 * s.sand + s.snow * 0.5;
        for (let j = 0; j < top; j++) this.put(i, j, k, Math.min(1, r), Math.min(1, g), Math.min(1, b));
      }
    }
  }

  /** объёмные примитивы поверх рельефа */
  private stamp() {
    const m = this.nextMin;
    const box = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, inside: (x: number, y: number, z: number) => boolean, col: [number, number, number], a = 255) => {
      const lo = (c: number, r: number, mn: number) => Math.max(0, Math.floor((c - r - mn) / CELL));
      const hi = (c: number, r: number, mn: number, n: number) => Math.min(n - 1, Math.ceil((c + r - mn) / CELL));
      for (let k = lo(cz, rz, m.z); k <= hi(cz, rz, m.z, VZ); k++)
        for (let j = lo(cy, ry, m.y); j <= hi(cy, ry, m.y, VY); j++)
          for (let i = lo(cx, rx, m.x); i <= hi(cx, rx, m.x, VX); i++)
            if (inside(m.x + (i + 0.5) * CELL, m.y + (j + 0.5) * CELL, m.z + (k + 0.5) * CELL))
              this.put(i, j, k, col[0], col[1], col[2], a);
    };
    if (this.under) {
      for (const g of CAVE_GLOWS) {
        const c = new THREE.Color(g.color);
        const y = caveFloor(g.x, g.z) + 0.3 + g.s * 0.35;
        const r = 0.3 + g.s * 0.22;
        box(g.x, y, g.z, r, r, r, (x, yy, z) => Math.hypot(x - g.x, yy - y, z - g.z) < r, [c.r, c.g, c.b], 128);
      }
      return;
    }
    for (const t of TREES) {
      if (Math.abs(t.x - m.x - 24) > 30 || Math.abs(t.z - m.z - 24) > 30) continue;
      const y = groundHeight(t.x, t.z);
      const r = 1.05 * t.s;
      const bark: [number, number, number] = t.kind === "birch" ? [0.55, 0.53, 0.45] : [0.13, 0.08, 0.045];
      box(t.x, y + 7 * t.s, t.z, r, 7 * t.s, r, (x, _y, z) => Math.hypot(x - t.x, z - t.z) < r, bark);
      // крона: дырявая, пропускает часть света
      const cy = y + 13.5 * t.s, cr = 4 * t.s;
      box(t.x, cy, t.z, cr, cr * 0.7, cr, (x, yy, z) => Math.hypot(x - t.x, (yy - cy) * 1.4, z - t.z) < cr && Math.sin(x * 7.1) * Math.sin(yy * 9.3) * Math.sin(z * 8.7) > -0.05, [0.06, 0.13, 0.03]);
    }
    for (const r of ROCKS) {
      const y = groundHeight(r.x, r.z) + 0.3 * r.s;
      box(r.x, y, r.z, r.s, r.s, r.s, (x, yy, z) => Math.hypot(x - r.x, yy - y, z - r.z) < r.s * 0.95, [0.22, 0.22, 0.23]);
    }
    for (const l of LOGS) {
      const ux = Math.sin(l.rot), uz = Math.cos(l.rot), y = groundHeight(l.x, l.z) + l.r * 0.75;
      box(l.x, y, l.z, l.len / 2 + l.r, l.r, l.len / 2 + l.r, (x, yy, z) => {
        const a = (x - l.x) * ux + (z - l.z) * uz;
        const q = Math.hypot((x - l.x) * uz - (z - l.z) * ux, yy - y);
        return Math.abs(a) < l.len / 2 && q < l.r && q > l.r * 0.6;
      }, [0.12, 0.075, 0.04]);
    }
    const sy = groundHeight(STUMP.x, STUMP.z);
    box(STUMP.x, sy + 2, STUMP.z, STUMP.r, 2.2, STUMP.r, (x, _y, z) => Math.hypot(x - STUMP.x, z - STUMP.z) < STUMP.r, [0.14, 0.09, 0.05]);
  }
}

function makeVolume() {
  const t = new THREE.Data3DTexture(new Uint8Array(VX * VY * VZ * 4), VX, VY, VZ);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

// ── Шейдеры ──────────────────────────────────────────────────────────────
const quadVert = `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler3D;
uniform vec3 uBase; uniform mat3 uRot; uniform float uStart;
uniform sampler2D uRayDir;
${PROBE_GLSL}
// 128 направлений поворачиваются один раз на CPU, а не заново в каждом текселе атласа.
// Это особенно важно в updateFrag: там rayDir вызывался миллионы раз за кадр.
vec3 rayDir(int i){ return texelFetch(uRayDir, ivec2(i, 0), 0).rgb; }
`;

const traceFrag = COMMON + SAMPLE_GLSL + /* glsl */ `
uniform sampler3D uVox; uniform vec3 uVoxMin;
uniform sampler2D uIrr, uDist, uSky;
uniform float uSkyK;
uniform vec3 uSunDir, uSunColor; uniform float uUnder;
uniform vec3 uLPos[8]; uniform vec4 uLCol[8];
out vec4 outColor;
const ivec3 VDIM = ivec3(${VX}, ${VY}, ${VZ});

/* DDA по вокселям */
bool trace(vec3 ro, vec3 rd, int steps, out float t, out vec4 vox, out vec3 n){
  vec3 p = (ro - uVoxMin) / ${CELL.toFixed(2)};
  vec3 ip = floor(p);
  vec3 st = sign(rd);
  vec3 td = 1.0 / max(abs(rd), vec3(1e-5));
  vec3 tm = (st * (ip - p) + st * 0.5 + 0.5) * td;
  t = 0.0; n = -rd;
  for (int i = 0; i < steps; i++) {
    ivec3 c = ivec3(ip);
    if (any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, VDIM))) return false;
    vox = texelFetch(uVox, c, 0);
    if (vox.a > 0.25) { t *= ${CELL.toFixed(2)}; return true; }
    vec3 m = vec3(lessThanEqual(tm.xyz, min(tm.yzx, tm.zxy)));
    t = min(tm.x, min(tm.y, tm.z));
    tm += m * td; ip += m * st; n = -m * st;
  }
  return false;
}

vec3 sky(vec3 d){
  vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  return min(textureLod(uSky, uv, 0.0).rgb, vec3(2.5)) * uSkyK;
}

void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  int p = (int(uStart) + px.y) % ${PROBES.count};
  vec3 tc = vec3(float(p % ${PROBES.x}), float((p / ${PROBES.x}) % ${PROBES.y}), float(p / ${PROBES.x * PROBES.y}));
  vec3 cell = uBase + mod(tc - mod(uBase, DG_N), DG_N);
  vec3 ro = cell * DG_S + DG_O;
  vec3 rd = rayDir(px.x);
  float t; vec4 vox; vec3 n;
  if (!trace(ro, rd, 80, t, vox, n)) {
    outColor = vec4(uUnder > 0.5 ? vec3(0.0) : sky(rd), 100.0);
    return;
  }
  if (t < 0.001) { outColor = vec4(0.0, 0.0, 0.0, -0.1); return; } // зонд внутри тела
  vec3 alb = vox.rgb * vox.rgb;
  if (vox.a < 0.75) { outColor = vec4(alb * 3.5, t); return; } // свечение
  vec3 hp = ro + rd * t + n * 0.02;
  vec3 E = vec3(0.0);
  float st; vec4 sv; vec3 sn;
  if (uUnder < 0.5) {
    float ndl = max(dot(n, uSunDir), 0.0);
    if (ndl > 0.0 && !trace(hp + n * 0.3, uSunDir, 56, st, sv, sn)) E += uSunColor * ndl;
  } else {
    for (int i = 0; i < 8; i++) {
      vec3 L = uLPos[i] - hp; float d = length(L); float range = uLCol[i].w;
      if (range <= 0.0 || d > range) continue;
      L /= d;
      float ndl = max(dot(n, L), 0.0);
      if (ndl <= 0.0) continue;
      if (trace(hp + n * 0.3, L, 32, st, sv, sn) && st < d - 0.8) continue;
      float q = d / range, q2 = q * q;
      float win = clamp(1.0 - q2 * q2, 0.0, 1.0);
      E += uLCol[i].rgb * ndl * win * win / max(d * d, 1.0);
    }
  }
  E += dgSample(uIrr, uDist, uBase, hp, n, -rd).rgb * 0.92; // следующий отскок
  outColor = vec4(min(alb * E * 0.3183, vec3(8.0)), t);
}
`;

const updateFrag = (dist: boolean) => COMMON + /* glsl */ `
uniform sampler2D uRays, uPrev; uniform vec3 uPrevBase;
out vec4 outColor;
void main(){
  const int SIZE = ${dist ? DIST_TILE : IRR_TILE};
  ivec2 px = ivec2(gl_FragCoord.xy);
  ivec2 tile = px / SIZE;
  ivec3 tc = ivec3(tile.x % ${PROBES.x}, tile.y % ${PROBES.y}, tile.x / ${PROBES.x} + 8 * (tile.y / ${PROBES.y}));
  int p = tc.x + ${PROBES.x} * (tc.y + ${PROBES.y} * tc.z);
  int slot = (p - int(uStart) + ${PROBES.count}) % ${PROBES.count};
  vec3 t = vec3(tc);
  vec3 cell = uBase + mod(t - mod(uBase, DG_N), DG_N);
  vec3 r = cell - uPrevBase;
  bool fresh = any(lessThan(r, vec3(-0.5))) || any(greaterThan(r, DG_N - 0.5));
  vec4 prev = texelFetch(uPrev, px, 0);
  if (slot >= ${ROWS}) { outColor = fresh ? vec4(0.0) : prev; return; }
  // рамка тайла зеркалит внутренние тексели — билинейная фильтрация без швов
  ivec2 l = px - tile * SIZE;
  const int E = SIZE - 1;
  bool bx = l.x == 0 || l.x == E, by = l.y == 0 || l.y == E;
  if (bx && by) l = ivec2(l.x == 0 ? E - 1 : 1, l.y == 0 ? E - 1 : 1);
  else if (bx) l = ivec2(l.x == 0 ? 1 : E - 1, E - l.y);
  else if (by) l = ivec2(E - l.x, l.y == 0 ? 1 : E - 1);
  vec3 dir = dgOctDecode((vec2(l) + 0.5 - 1.0) / float(SIZE - 2) * 2.0 - 1.0);
  vec3 sum = vec3(0.0); float wsum = 0.0; int back = 0;
  for (int i = 0; i < ${RAYS}; i++) {
    vec4 ray = texelFetch(uRays, ivec2(i, slot), 0);
    float w = max(0.0, dot(dir, rayDir(i)));
    if (ray.a < 0.0) back++;
    ${dist
      ? `float w2 = w * w, w4 = w2 * w2, w8 = w4 * w4;
         w = w8 * w8 * w8 * w8 * w8; // w^40 без exp2/log2 на каждый луч
         float d = min(abs(ray.a), ${MAX_PROBE_DIST.toFixed(2)}); sum += vec3(d, d * d, 0.0) * w; wsum += w;`
      : `if (ray.a >= 0.0) sum += ray.rgb * w; wsum += w;`}
  }
  vec3 v = sum / max(wsum, 1e-4);
  ${dist
    ? `if (!fresh && prev.b > 0.5) v.xy = mix(v.xy, prev.rg, 0.85); outColor = vec4(v.xy, 1.0, 1.0);`
    : `if (back > ${Math.floor(RAYS / 3)}) { outColor = vec4(0.0); return; }
       v *= 3.14159265;
       if (!fresh && prev.a > 0.5) v = mix(v, prev.rgb, 0.82);
       outColor = vec4(v, 1.0);`}
}
`;

function target(w: number, h: number, linear: boolean) {
  const f = linear ? THREE.LinearFilter : THREE.NearestFilter;
  return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: f, magFilter: f, depthBuffer: false });
}

export function DDGI() {
  const gl = useThree((s) => s.gl);
  const sys = useMemo(() => {
    const vox = new Voxelizer();
    const rays = target(RAYS, ROWS, false);
    const irr = [0, 1].map(() => target(ATLAS_COLS * IRR_TILE, ATLAS_ROWS * IRR_TILE, true));
    const dist = [0, 1].map(() => target(ATLAS_COLS * DIST_TILE, ATLAS_ROWS * DIST_TILE, true));
    const rayData = new Float32Array(RAYS * 4);
    const rayTex = new THREE.DataTexture(rayData, RAYS, 1, THREE.RGBAFormat, THREE.FloatType);
    rayTex.minFilter = rayTex.magFilter = THREE.NearestFilter;
    rayTex.generateMipmaps = false;
    const shared = {
      uBase: { value: new THREE.Vector3() }, uRot: { value: new THREE.Matrix3() }, uStart: { value: 0 },
      uRayDir: { value: rayTex },
    };
    const mk = (frag: string, u: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: frag, uniforms: { ...shared, ...u }, depthTest: false, depthWrite: false });
    const trace = mk(traceFrag, {
      uVox: { value: null }, uVoxMin: { value: new THREE.Vector3() }, uIrr: { value: null }, uDist: { value: null }, uSky: { value: null }, uSkyK: { value: 1 },
      uSunDir: { value: SUN_DIR }, uSunColor: { value: new THREE.Color(SUN_COLOR).multiplyScalar(SUN_INTENSITY) }, uUnder: { value: 0 },
      uLPos: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
      uLCol: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
    });
    const upIrr = mk(updateFrag(false), { uRays: { value: rays.texture }, uPrev: { value: null }, uPrevBase: { value: new THREE.Vector3() } });
    const upDist = mk(updateFrag(true), { uRays: { value: rays.texture }, uPrev: { value: null }, uPrevBase: { value: new THREE.Vector3() } });
    return {
      vox, rays, irr, dist, trace, upIrr, upDist, shared, quad: new FullScreenQuad(),
      rayData, rayTex, rayVec: new THREE.Vector3(),
      lightOrder: CAVE_LIGHTS.map((l) => ({ l, d: 0 })), lightColor: new THREE.Color(),
      prevBase: new THREE.Vector3(1e5, 1e5, 1e5), flip: 0, start: 0, under: false, warm: 0,
    };
  }, []);

  useEffect(() => () => {
    ddgiUniforms.uDdgiOn.value = 0;
    ddgiUniforms.uDdgiIrr.value = null;
    ddgiUniforms.uDdgiDist.value = null;
    [sys.rays, ...sys.irr, ...sys.dist].forEach((t) => t.dispose());
    sys.vox.front.dispose(); sys.vox.back.dispose();
    sys.trace.dispose(); sys.upIrr.dispose(); sys.upDist.dispose(); sys.quad.dispose(); sys.rayTex.dispose();
  }, [sys]);

  const q = useMemo(() => new THREE.Quaternion(), []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);

  useFrame((state) => {
    if (!env.sky) return;
    // центр объёма — герой, в меню — перед камерой
    const p = refs.player;
    const cam = state.camera;
    const under = cam.position.y < -4.5;
    const focus = under || Math.hypot(cam.position.x - p.x, cam.position.z - p.z) < 14 ? p : { x: cam.position.x, y: groundHeight(cam.position.x, cam.position.z), z: cam.position.z };
    if (under !== sys.under) {
      sys.under = under;
      sys.vox.invalidate();
      sys.prevBase.setScalar(1e5);
      ddgiUniforms.uDdgiOn.value = 0;
    }
    sys.vox.step(focus, under, sys.vox.ready ? 6 : VZ);
    if (!sys.vox.ready) return;

    const base = sys.shared.uBase.value.set(
      Math.round(focus.x / SPACING.x) - PROBES.x / 2,
      Math.floor((focus.y - OFFSET.y) / SPACING.y) - 2,
      Math.round(focus.z / SPACING.z) - PROBES.z / 2
    );
    q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    sys.shared.uRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
    // Та же сферическая последовательность Фибоначчи, что была в rayDir(), но без
    // миллионов sin/cos/normalize в двух полноатласных проходах ниже.
    for (let i = 0; i < RAYS; i++) {
      const phi = i * 2.39996323;
      const y = 1 - (2 * i + 1) / RAYS;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      sys.rayVec.set(Math.cos(phi) * r, y, Math.sin(phi) * r)
        .applyMatrix3(sys.shared.uRot.value).normalize().toArray(sys.rayData, i * 4);
    }
    sys.rayTex.needsUpdate = true;

    const u = sys.trace.uniforms;
    u.uVox.value = sys.vox.front;
    u.uVoxMin.value.copy(sys.vox.min);
    u.uSky.value = env.sky;
    u.uSkyK.value = 1 - day.night * 0.94;
    u.uSunColor.value.copy(day.color).multiplyScalar(SUN_INTENSITY * day.light);
    u.uUnder.value = under ? 1 : 0;
    if (under) {
      // 7 ближайших источников + фонарик героя; порядок по d² совпадает с порядком по d.
      for (const o of sys.lightOrder) {
        const dx = o.l.x - focus.x, dz = o.l.z - focus.z;
        o.d = dx * dx + dz * dz;
      }
      sys.lightOrder.sort((a, b) => a.d - b.d);
      const c = sys.lightColor;
      for (let i = 0; i < 7; i++) {
        const l = sys.lightOrder[i].l;
        u.uLPos.value[i].set(l.x, UNDER_Y + l.y, l.z);
        c.set(l.color).multiplyScalar(l.intensity);
        u.uLCol.value[i].set(c.r, c.g, c.b, l.dist);
      }
      u.uLPos.value[7].set(p.x + 0.8, p.y + 2.4, p.z + 0.6);
      u.uLCol.value[7].set(4, 3, 2, 10);
    }

    const prevTarget = gl.getRenderTarget();
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    const run = (mat: THREE.ShaderMaterial, rt: THREE.WebGLRenderTarget) => {
      sys.quad.material = mat;
      gl.setRenderTarget(rt);
      sys.quad.render(gl);
    };
    // после телепорта прогреваем все зонды сразу, дальше — четверть за кадр
    const passes = sys.prevBase.x > 9e4 ? 4 : 1;
    for (let i = 0; i < passes; i++) {
      const read = sys.flip, write = 1 - sys.flip;
      sys.shared.uStart.value = sys.start;
      u.uIrr.value = sys.irr[read].texture;
      u.uDist.value = sys.dist[read].texture;
      run(sys.trace, sys.rays);
      sys.upIrr.uniforms.uPrev.value = sys.irr[read].texture;
      sys.upIrr.uniforms.uPrevBase.value.copy(sys.prevBase);
      run(sys.upIrr, sys.irr[write]);
      sys.upDist.uniforms.uPrev.value = sys.dist[read].texture;
      sys.upDist.uniforms.uPrevBase.value.copy(sys.prevBase);
      run(sys.upDist, sys.dist[write]);
      sys.flip = write;
      sys.start = (sys.start + ROWS) % PROBES.count;
      sys.prevBase.copy(base);
    }
    gl.autoClear = autoClear;
    gl.setRenderTarget(prevTarget);

    ddgiUniforms.uDdgiIrr.value = sys.irr[sys.flip].texture;
    ddgiUniforms.uDdgiDist.value = sys.dist[sys.flip].texture;
    ddgiUniforms.uDdgiBase.value.copy(base);
    ddgiUniforms.uDdgiOn.value = 1;
  });

  return null;
}

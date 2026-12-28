// Parallax Occlusion Mapping с процедурными картами высот (без внешних текстур).
// Трипланарная проекция: не требует UV, работает на слитых, инстансных и деформированных сетках.
import * as THREE from "three";
import { injectDDGI } from "./ddgiShared";

export type PomKind = "rock" | "cobble" | "soil" | "wood" | "planks";

const fract = (v: number) => v - Math.floor(v);
const hash = (x: number, y: number) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const step3 = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** бесшовный value-шум с периодом px × py */
function value(u: number, v: number, px: number, py = px) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const g = (i: number, j: number) => hash(((i % px) + px) % px, ((j % py) + py) % py);
  return (g(xi, yi) * (1 - sx) + g(xi + 1, yi) * sx) * (1 - sy) + (g(xi, yi + 1) * (1 - sx) + g(xi + 1, yi + 1) * sx) * sy;
}

/** клетки Вороного: расстояние до границы и номер клетки */
function cells(u: number, v: number, p: number) {
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = (((xi + i) % p) + p) % p, cy = (((yi + j) % p) + p) % p;
      const d = Math.hypot(xi + i + 0.15 + 0.7 * hash(cx, cy) - x, yi + j + 0.15 + 0.7 * hash(cy + 7, cx + 3) - y);
      if (d < d1) { d2 = d1; d1 = d; id = hash(cx + 11, cy + 5); }
      else if (d < d2) d2 = d;
    }
  return { edge: d2 - d1, d: d1, id };
}

/** [высота 0..1, оттенок (1 = без изменения)] */
function sample(kind: PomKind, u: number, v: number): [number, number] {
  const fine = value(u, v, 64), mid = value(u, v, 16), warp = (value(u, v, 8) - 0.5) * 0.09;
  if (kind === "rock") {
    const c = cells(u + warp, v - warp, 5);
    const groove = step3(0.0, 0.22, c.edge);
    const h = clamp01(groove * (0.55 + c.id * 0.3) + mid * 0.22 + fine * 0.1 - 0.05);
    return [h, 0.72 + c.id * 0.34 + fine * 0.22 - (1 - groove) * 0.25];
  }
  if (kind === "cobble") {
    const c = cells(u + warp * 0.6, v + warp * 0.6, 7);
    const stone = step3(0.04, 0.3, c.edge);
    const h = clamp01(stone * (0.65 + 0.3 * (1 - c.d)) + fine * 0.12);
    return [h, stone > 0.3 ? 0.9 + c.id * 0.22 + fine * 0.12 : 0.8 + fine * 0.2];
  }
  if (kind === "soil") {
    const c = cells(u + warp, v + warp, 12);
    const clod = clamp01(1 - c.d * 1.35) * (c.id > 0.45 ? 1 : 0.35);
    const h = clamp01(value(u, v, 7) * 0.45 + clod * 0.45 + fine * 0.2);
    return [h, 0.74 + h * 0.4 + (fine - 0.5) * 0.3];
  }
  if (kind === "wood") {
    // кора: вытянутые по вертикали борозды
    const ridge = 1 - Math.abs(value(u + warp, v, 14, 3) * 2 - 1);
    const h = clamp01(1 - Math.pow(ridge, 3) * 0.85 + (value(u, v, 48, 12) - 0.5) * 0.3);
    return [h, 0.66 + h * 0.45 + (fine - 0.5) * 0.18];
  }
  // planks: доски со швами, гвоздями и волокном
  const row = Math.floor(v * 4), local = fract(v * 4);
  const seam = step3(0.0, 0.07, local) * step3(1.0, 0.93, local);
  const off = hash(row, 3);
  const end = fract(u + off);
  const joint = step3(0.0, 0.012, end) * step3(1.0, 0.988, end);
  const grain = value(u + warp * 0.4, v, 4, 64);
  const nail = Math.hypot((end - 0.04) * 4, local - 0.5) < 0.09 || Math.hypot((end - 0.96) * 4, local - 0.5) < 0.09;
  const h = clamp01(seam * joint * (0.72 + grain * 0.2) + (nail ? 0.2 : 0) + fine * 0.05);
  return [h, nail ? 0.45 : 0.76 + hash(row, 9) * 0.22 + (grain - 0.5) * 0.55 - (1 - seam * joint) * 0.3];
}

const textures = new Map<PomKind, THREE.DataTexture>();
/** R — оттенок (0.5 = 1.0), A — высота */
export function pomTexture(kind: PomKind) {
  let t = textures.get(kind);
  if (t) return t;
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const [h, tone] = sample(kind, x / S, y / S);
      const c = clamp01(tone / 2) * 255;
      data.set([c, c, c, h * 255], (y * S + x) * 4);
    }
  t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 16;
  t.needsUpdate = true;
  textures.set(kind, t);
  return t;
}

export interface PomOptions {
  /** повторов карты на метр */
  scale?: number;
  /** глубина рельефа, м */
  depth?: number;
  /** другая карта для горизонтальных граней (пол) */
  top?: PomKind;
  /** дальше этой дистанции параллакс не считается (цвет и нормали остаются) */
  far?: number;
}

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

/** вклеивает POM в уже составленный стандартный шейдер */
export function injectPOM(sh: Shader, kind: PomKind, { scale = 0.6, depth = 0.08, top, far = 24 }: PomOptions = {}) {
  Object.assign(sh.uniforms, {
    uPomSide: { value: pomTexture(kind) },
    uPomTop: { value: pomTexture(top ?? kind) },
    uPomScale: { value: scale },
    uPomDepth: { value: depth },
    uPomFar: { value: far },
  });
  sh.vertexShader =
    "varying vec3 vPomP, vPomN, vPomE; varying mat3 vPomM;\n" +
    sh.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      {
        mat4 pm = modelMatrix;
        #ifdef USE_INSTANCING
          pm = modelMatrix * instanceMatrix;
        #endif
        vec3 ps = max(vec3(length(pm[0].xyz), length(pm[1].xyz), length(pm[2].xyz)), vec3(1e-4));
        vPomP = position * ps;
        vPomN = normalize(normal / ps);
        vPomE = (inverse(pm) * vec4(cameraPosition, 1.0)).xyz * ps - vPomP;
        vPomM = mat3(viewMatrix) * mat3(pm[0].xyz / ps.x, pm[1].xyz / ps.y, pm[2].xyz / ps.z);
      }`
    );
  const PARS = /* glsl */ `
    uniform sampler2D uPomSide, uPomTop; uniform float uPomScale, uPomDepth, uPomFar;
    varying vec3 vPomP, vPomN, vPomE; varying mat3 vPomM;
    vec3 pomBend = vec3(0.0);
    // x — оттенок, y,z — наклон по осям проекции, w — высота
    vec4 pomPlane(sampler2D map, vec2 uv, vec2 gx, vec2 gy, vec2 vt, float vn, float k) {
      if (k > 0.01) {
        float steps = floor(mix(20.0, 8.0, clamp(vn, 0.0, 1.0)));
        vec2 delta = -vt / max(vn, 0.35) * uPomDepth * uPomScale * k / steps;
        float ray = 0.0, prevGap = 0.0;
        for (int i = 0; i < 20; i++) {
          float gap = (1.0 - textureGrad(map, uv, gx, gy).a) - ray;
          if (gap <= 0.0) {
            float w = gap / (gap - prevGap - 1e-5);
            uv -= delta * clamp(w, 0.0, 1.0);
            break;
          }
          prevGap = gap; ray += 1.0 / steps; uv += delta;
        }
      }
      const float e = 1.5 / 256.0;
      vec4 c = textureGrad(map, uv, gx, gy);
      float hu = textureGrad(map, uv + vec2(e, 0.0), gx, gy).a - textureGrad(map, uv - vec2(e, 0.0), gx, gy).a;
      float hv = textureGrad(map, uv + vec2(0.0, e), gx, gy).a - textureGrad(map, uv - vec2(0.0, e), gx, gy).a;
      return vec4(c.r * 2.0, vec2(hu, hv) / (2.0 * e) * uPomScale * uPomDepth, c.a);
    }
  `;
  sh.fragmentShader =
    PARS +
    sh.fragmentShader
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          vec3 n = normalize(vPomN), v = normalize(vPomE);
          vec3 w = pow(abs(n), vec3(6.0)); w /= dot(w, vec3(1.0));
          float dist = length(vViewPosition);
          float k = 1.0 - smoothstep(uPomFar * 0.6, uPomFar, dist);
          vec3 p = vPomP * uPomScale;
          vec3 dpx = dFdx(p), dpy = dFdy(p);
          float tone = 0.0, high = 0.0;
          if (w.x > 0.08) {
            vec4 s = pomPlane(uPomSide, p.zy, dpx.zy, dpy.zy, v.zy, abs(v.x), k);
            tone += s.x * w.x; high += s.w * w.x; pomBend -= vec3(0.0, s.z, s.y) * w.x;
          }
          if (w.y > 0.08) {
            vec4 s = pomPlane(uPomTop, p.xz, dpx.xz, dpy.xz, v.xz, abs(v.y), k);
            tone += s.x * w.y; high += s.w * w.y; pomBend -= vec3(s.y, 0.0, s.z) * w.y;
          }
          if (w.z > 0.08) {
            vec4 s = pomPlane(uPomSide, p.xy, dpx.xy, dpy.xy, v.xy, abs(v.z), k);
            tone += s.x * w.z; high += s.w * w.z; pomBend -= vec3(s.y, s.z, 0.0) * w.z;
          }
          float used = dot(step(vec3(0.08), w), w);
          tone /= used; high /= used;
          // углубления темнее — собственное затенение рельефа
          diffuseColor.rgb *= tone * mix(0.55, 1.08, smoothstep(0.0, 0.85, high));
        }`
      )
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(normal + vPomM * pomBend * (gl_FrontFacing ? 1.0 : -1.0));");
}

type PomProps = { userData: { pom: true }; onBeforeCompile: (sh: Shader) => void; customProgramCacheKey: () => string };
const props = new Map<string, PomProps>();

/**
 * Пропсы для <meshStandardMaterial {...pom("rock")} />.
 * DDGI подключается здесь же, а Enhance такие материалы пропускает (userData.pom).
 * Объект кешируется: повторный рендер React не должен затирать поздние патчи материала (растворение у камеры).
 */
export function pom(kind: PomKind, opts: PomOptions = {}): PomProps {
  const key = `rj-pom-${kind}-${opts.top ?? ""}-${opts.scale ?? ""}-${opts.depth ?? ""}-${opts.far ?? ""}`;
  let p = props.get(key);
  if (!p) {
    p = {
      userData: { pom: true },
      onBeforeCompile: (sh) => { injectPOM(sh, kind, opts); injectDDGI(sh); },
      customProgramCacheKey: () => key,
    };
    props.set(key, p);
  }
  return p;
}

// Общая часть DDGI: параметры объёма, GLSL-выборка зондов и подключение ко всем PBR-материалам.
import * as THREE from "three";

export const PROBES = { x: 16, y: 8, z: 16, count: 16 * 8 * 16 };
export const SPACING = new THREE.Vector3(2.5, 1.6, 2.5);
export const OFFSET = new THREE.Vector3(0.13, 0.55, 0.13);
export const IRR_TILE = 8;   // 6×6 + рамка
export const DIST_TILE = 16; // 14×14 + рамка
export const ATLAS_COLS = PROBES.x * 8, ATLAS_ROWS = PROBES.y * (PROBES.z / 8);
export const MAX_PROBE_DIST = 5.5;

/** общие uniform-объекты: одни и те же ссылки во всех материалах */
export const ddgiUniforms = {
  uDdgiOn: { value: 0 },
  uDdgiIrr: { value: null as THREE.Texture | null },
  uDdgiDist: { value: null as THREE.Texture | null },
  uDdgiBase: { value: new THREE.Vector3() }, // целочисленная ячейка угла объёма
};

const v3 = (v: { x: number; y: number; z: number }) => `vec3(${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)})`;

/** октаэдральная развёртка и адресация атласа */
export const PROBE_GLSL = /* glsl */ `
const vec3 DG_N = vec3(${PROBES.x}.0, ${PROBES.y}.0, ${PROBES.z}.0);
const vec3 DG_S = ${v3(SPACING)};
const vec3 DG_O = ${v3(OFFSET)};
const vec2 DG_ATLAS = vec2(${ATLAS_COLS}.0, ${ATLAS_ROWS}.0);
vec2 dgSignNZ(vec2 v){ return vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0); }
vec2 dgOctEncode(vec3 n){
  n /= abs(n.x) + abs(n.y) + abs(n.z);
  return n.y >= 0.0 ? n.xz : (1.0 - abs(n.zx)) * dgSignNZ(n.xz);
}
vec3 dgOctDecode(vec2 e){
  vec3 n = vec3(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
  if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * dgSignNZ(n.xz);
  return normalize(n);
}
/* тор-адресация: ячейка мира → клетка атласа */
vec2 dgTile(vec3 cell){
  vec3 t = mod(cell, DG_N);
  return vec2(t.x + ${PROBES.x}.0 * mod(t.z, 8.0), t.y + ${PROBES.y}.0 * floor(t.z / 8.0));
}
vec2 dgUV(vec3 cell, vec3 dir, float size){
  vec2 px = dgTile(cell) * size + 1.0 + (dgOctEncode(dir) * 0.5 + 0.5) * (size - 2.0);
  return px / (DG_ATLAS * size);
}
`;

export const SAMPLE_GLSL = /* glsl */ `
/* rgb — облучённость E, a — вес объёма (0 за пределами) */
vec4 dgSample(sampler2D irrTex, sampler2D distTex, vec3 base, vec3 P, vec3 N, vec3 V){
  vec3 rel = (P - DG_O) / DG_S - base;
  vec3 edge = min(rel, DG_N - 1.0 - rel);
  float fade = clamp(min(min(edge.x, edge.z) / 1.5, edge.y / 0.75), 0.0, 1.0);
  if (fade <= 0.0) return vec4(0.0);
  vec3 Pb = P + N * 0.3 + V * 0.25;
  vec3 gp = (Pb - DG_O) / DG_S;
  vec3 c0 = floor(gp), f = clamp(gp - c0, 0.0, 1.0);
  vec3 sum = vec3(0.0); float wsum = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 o = vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1));
    vec3 cell = c0 + o;
    vec3 r = cell - base;
    if (any(lessThan(r, vec3(-0.5))) || any(greaterThan(r, DG_N - 0.5))) continue;
    vec3 probe = cell * DG_S + DG_O;
    vec4 irr = textureLod(irrTex, dgUV(cell, N, ${IRR_TILE}.0), 0.0);
    if (irr.a < 0.5) continue;
    float wrap = (dot(normalize(probe - P), N) + 1.0) * 0.5;
    float w = wrap * wrap + 0.2;
    vec3 toP = Pb - probe; float dist = length(toP);
    vec2 m = textureLod(distTex, dgUV(cell, toP / max(dist, 1e-4), ${DIST_TILE}.0), 0.0).rg;
    if (dist > m.x) {
      float var = abs(m.x * m.x - m.y) + 0.02;
      float dd = dist - m.x;
      float ch = var / (var + dd * dd);
      w *= max(ch * ch * ch, 0.02);
    }
    if (w < 0.2) w *= w * w / 0.04;
    vec3 tri = mix(1.0 - f, f, o);
    w *= tri.x * tri.y * tri.z + 1e-4;
    sum += sqrt(max(irr.rgb, 0.0)) * w; wsum += w;
  }
  if (wsum < 1e-6) return vec4(0.0);
  vec3 e = sum / wsum;
  return vec4(e * e, fade);
}
`;

/** вклеивает выборку DDGI в стандартный шейдер three */
export function injectDDGI(sh: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }) {
  if (!sh.fragmentShader.includes("#include <lights_fragment_end>")) return;
  Object.assign(sh.uniforms, ddgiUniforms);
  sh.vertexShader =
    "varying vec3 vDgPos;\n" +
    sh.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      {
        vec4 dgP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          dgP = instanceMatrix * dgP;
        #endif
        vDgPos = (modelMatrix * dgP).xyz;
      }`
    );
  sh.fragmentShader =
    "uniform float uDdgiOn; uniform sampler2D uDdgiIrr, uDdgiDist; uniform vec3 uDdgiBase; varying vec3 vDgPos;\n" +
    PROBE_GLSL + SAMPLE_GLSL +
    sh.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#if defined( RE_IndirectDiffuse )
      if (uDdgiOn > 0.5) {
        vec3 dgN = inverseTransformDirection(normal, viewMatrix);
        vec4 dg = dgSample(uDdgiIrr, uDdgiDist, uDdgiBase, vDgPos, dgN, normalize(cameraPosition - vDgPos));
        // минимальный заполняющий свет, чтобы тени не проваливались в чёрное
        vec3 dgE = dg.rgb * 1.35 + vec3(0.14, 0.12, 0.105);
        // заменяет небесный/полусферный свет: видимость неба уже учтена зондами
        irradiance = mix(irradiance, dgE, dg.a);
      }
      #endif
      #include <lights_fragment_end>`
    );
}

// все MeshStandard/MeshPhysical материалы без собственного хука получают DDGI
THREE.MeshStandardMaterial.prototype.onBeforeCompile = function (sh) {
  injectDDGI(sh);
};

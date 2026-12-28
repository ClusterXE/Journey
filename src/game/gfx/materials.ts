import { ground } from "./ground";
// Материалы земли и пещер: смешение слоёв по высоте, трипланар, бамп из производных.
import * as THREE from "three";
import { injectDDGI } from "./ddgiShared";
import { injectPOM } from "./pom";
import { GROUND_PALETTE } from "./geometry";

/** бесшовный периодический шум */
function periodic(seed: number) {
  const h = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const value = (u: number, v: number, p: number) => {
    const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const g = (i: number, j: number) => h(((i % p) + p) % p, ((j % p) + p) % p);
    return (g(xi, yi) * (1 - sx) + g(xi + 1, yi) * sx) * (1 - sy) + (g(xi, yi + 1) * (1 - sx) + g(xi + 1, yi + 1) * sx) * sy;
  };
  const cells = (u: number, v: number, p: number) => {
    const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y);
    let d = 9;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = (((xi + i) % p) + p) % p, cy = (((yi + j) % p) + p) % p;
        d = Math.min(d, Math.hypot(xi + i + h(cx, cy) - x, yi + j + h(cy + 7, cx + 3) - y));
      }
    return Math.min(1, d);
  };
  return { value, cells };
}

let detail: THREE.DataTexture | null = null;
/** R — дёрн, G — комки и галька, B — каменные гребни, A — мелкое зерно */
export function detailTexture() {
  if (detail) return detail;
  const S = 512;
  const data = new Uint8Array(S * S * 4);
  const n = periodic(1), m = periodic(2);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const warp = (m.value(u, v, 8) - 0.5) * 0.04;
      const grass = n.value(u + warp, v, 48) * 0.45 + n.value(u, v + warp, 96) * 0.35 + m.value(u, v, 12) * 0.2;
      const pebbles = Math.pow(1 - n.cells(u + warp, v - warp, 24), 1.4) * 0.6 + n.value(u, v, 32) * 0.25 + m.value(u, v, 128) * 0.15;
      const ridge = 1 - Math.abs(m.value(u + warp * 2, v, 10) * 2 - 1);
      const rock = ridge * ridge * 0.55 + n.cells(u, v, 9) * 0.25 + n.value(u, v, 64) * 0.2;
      const grain = m.value(u, v, 160) * 0.5 + n.value(u, v, 256) * 0.5;
      data.set([grass * 255, pebbles * 255, rock * 255, grain * 255], (y * S + x) * 4);
    }
  detail = new THREE.DataTexture(data, S, S);
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.magFilter = THREE.LinearFilter;
  detail.minFilter = THREE.LinearMipmapLinearFilter;
  detail.generateMipmaps = true;
  detail.anisotropy = 16;
  detail.needsUpdate = true;
  return detail;
}

const BUMP = /* glsl */ `
vec3 rjBump(vec3 pos, vec3 n, float hgt){
  vec3 dpx = dFdx(pos), dpy = dFdy(pos);
  vec3 r1 = cross(dpy, n), r2 = cross(n, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
  return normalize(abs(det) * n - grad);
}
`;

const CELLS = `
// ближайшая точка в клетчатой сетке: x — расстояние, y — случайный номер клетки
vec2 rjCell(vec2 p){
  vec2 i = floor(p), f = fract(p), best = vec2(9.0, 0.0);
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
    vec2 g = vec2(float(a), float(b));
    vec2 r = fract(sin(vec2(dot(i + g, vec2(127.1, 311.7)), dot(i + g, vec2(269.5, 183.3)))) * 43758.5453);
    float d = length(g + r - f);
    if (d < best.x) best = vec2(d, r.x);
  }
  return best;
}
`;

/** фототекстуры лесной подстилки и грязи (подгружаются в Nature) */
export function terrainMaterial(bump: boolean) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ground);
    // нормали и шероховатость грунтов (посчитаны вместе с цветом)
    sh.fragmentShader = sh.fragmentShader.replace("#include <lights_physical_fragment>", `
      {
        vec2 n = (rjNR.xy * 2.0 - 1.0) * uPhOn * (1.0 - smoothstep(18.0, 40.0, length(vViewPosition)));
        normal = normalize(normal + (viewMatrix * vec4(n.x, 0.0, -n.y, 0.0)).xyz * 0.8);
        roughnessFactor = mix(roughnessFactor, roughnessFactor * (0.45 + rjNR.b * 0.75), uPhOn);
      }
      #include <lights_physical_fragment>`);
    sh.uniforms.uDetail = { value: detailTexture() };
    for (const [k, v] of Object.entries(GROUND_PALETTE)) sh.uniforms[`c_${k}`] = { value: v };
    sh.vertexShader =
      "attribute vec4 aSplat; attribute vec3 aExtra; varying vec4 vSplat; varying vec3 vExtra; varying vec2 vXZ;\n" +
      sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSplat = aSplat; vExtra = aExtra; vXZ = position.xz;");
    sh.fragmentShader =
      "uniform sampler2D uDetail; uniform vec3 c_grass, c_grass2, c_dirt, c_dirt2, c_rock, c_sand, c_snow;\n" +
      "varying vec4 vSplat; varying vec3 vExtra; varying vec2 vXZ; float rjH; float rjWet; vec3 rjNR = vec3(0.5, 0.5, 0.8); uniform mediump sampler2DArray uG, uGN; uniform float uPhOn;\n" + BUMP + CELLS +
      sh.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          {
            vec4 d1 = texture2D(uDetail, vXZ * 0.21);
            vec4 d2 = texture2D(uDetail, mat2(0.8, 0.6, -0.6, 0.8) * vXZ * 0.047);
            vec4 d3 = texture2D(uDetail, vXZ * 0.0085);
            vec4 h = d1 * 0.7 + d2 * 0.3;
            // смешение слоёв по высоте: камни выступают из земли, трава пробивается пятнами
            vec4 s = vSplat * 1.4 + h * 0.75 * smoothstep(0.0, 0.15, vSplat);
            float top = max(s.x, max(s.y, max(s.z, s.w))) - 0.2;
            vec4 b = max(s - top, 0.0);
            b /= dot(b, vec4(1.0)) + 1e-5;
            vec3 grass = mix(c_grass, c_grass2, smoothstep(0.3, 0.75, d2.r * 0.5 + d3.r * 0.5)) * (0.55 + 0.9 * d1.r);
            vec3 dirt = mix(c_dirt, c_dirt2, smoothstep(0.35, 0.8, d2.g)) * (0.6 + 0.8 * d1.g);
            vec3 rock = c_rock * (0.45 + 0.75 * d1.b + 0.35 * d2.b);
            vec3 sand = c_sand * (0.8 + 0.4 * d1.a);
            vec3 col = b.x * grass + b.y * dirt + b.z * rock + b.w * sand;
            // опад — тёплые пятна под деревьями
            col = mix(col, vec3(0.19, 0.09, 0.025) * (0.5 + d1.g), vExtra.z * smoothstep(0.45, 0.75, d1.b * 0.5 + d2.g * 0.5) * 0.8);
            float snow = smoothstep(0.35, 0.65, vExtra.x + (d1.b - 0.5) * 0.6);
            col = mix(col, c_snow * (0.9 + 0.2 * d1.a), snow);
            rjWet = clamp(vExtra.y + (d2.g - 0.5) * 0.4 * step(0.01, vExtra.y), 0.0, 1.0);
            col *= mix(1.0, 0.5, rjWet);
            col *= 0.86 + 0.28 * d3.g;
            diffuseColor.rgb = col;
            rjH = dot(b, vec4(h.r * 0.045, h.g * 0.09, h.b * 0.16, h.a * 0.025)) * (1.0 - snow * 0.6);
            // вблизи: камешки, комочки почвы, мох, трещины и травинки
            float near = 1.0 - smoothstep(14.0, 34.0, length(vViewPosition));
            vec2 peb = rjCell(vXZ * 4.0), crumb = rjCell(vXZ * 13.0);
            float stone = smoothstep(0.42, 0.2, peb.x) * step(0.62, peb.y) * (b.y + b.w + b.z * 0.5) * near;
            diffuseColor.rgb = mix(diffuseColor.rgb, c_rock * (0.6 + peb.y), stone);
            diffuseColor.rgb *= 1.0 + (crumb.y - 0.5) * 0.16 * near;
            float moss = smoothstep(0.5, 0.75, texture2D(uDetail, vXZ * 0.11).g) * (b.y * 0.6 + b.z);
            diffuseColor.rgb = mix(diffuseColor.rgb, c_grass * (0.7 + crumb.y * 0.6), moss * 0.7);
            float blades = texture2D(uDetail, vec2(vXZ.x * 2.6, vXZ.y * 0.7)).r;
            diffuseColor.rgb *= 1.0 + (blades - 0.5) * 0.6 * b.x * near;
            float crack = (1.0 - smoothstep(0.0, 0.08, abs(texture2D(uDetail, vXZ * 0.33).b - 0.5))) * b.y * near;
            diffuseColor.rgb *= 1.0 - crack * 0.25;
            // фотогрунты по зонам: крупные пятна выбирают вариант, чтобы не было повторов
            float va = smoothstep(0.42, 0.58, texture2D(uDetail, vXZ * 0.023).r);
            float vb = smoothstep(0.42, 0.58, texture2D(uDetail, vXZ * 0.031 + 0.4).g);
            vec2 uvg = vXZ * 0.23, uvr = mat2(0.8, 0.6, -0.6, 0.8) * vXZ * 0.17;
            float swamp = max(smoothstep(17.0, 9.0, length(vXZ - vec2(58.0, 68.0))), rjWet);
            float litter = clamp(vExtra.z * 1.3 + smoothstep(0.62, 0.75, texture2D(uDetail, vXZ * 0.057).b), 0.0, 1.0);
            float lGrass = va > 0.5 ? 4.0 : 5.0, lDirt = vb > 0.5 ? 0.0 : 3.0;
            vec3 ph = b.x * texture(uG, vec3(uvr, lGrass)).rgb + b.y * texture(uG, vec3(uvg, lDirt)).rgb
                    + b.z * texture(uG, vec3(uvr, 2.0)).rgb + b.w * texture(uG, vec3(uvg, 7.0)).rgb;
            rjNR = b.x * texture(uGN, vec3(uvr, lGrass)).rgb + b.y * texture(uGN, vec3(uvg, lDirt)).rgb
                 + b.z * texture(uGN, vec3(uvr, 2.0)).rgb + b.w * texture(uGN, vec3(uvg, 7.0)).rgb;
            float lk = litter * (1.0 - b.z) * 0.85;
            ph = mix(mix(ph, texture(uG, vec3(uvg, 6.0)).rgb, lk), texture(uG, vec3(uvg, 1.0)).rgb, swamp);
            rjNR = mix(mix(rjNR, texture(uGN, vec3(uvg, 6.0)).rgb, lk), texture(uGN, vec3(uvg, 1.0)).rgb, swamp);
            float phk = uPhOn * (1.0 - snow);
            // скан задаёт фактуру, а на травяных участках оставляем родную зелень
            float ql = dot(ph, vec3(0.299, 0.587, 0.114));
            ph = mix(ph, vec3(ql) * vec3(0.85, 1.12, 0.6), b.x * 0.55);
            diffuseColor.rgb = mix(diffuseColor.rgb, ph * 1.12, phk * (0.85 - b.x * 0.25));
            rjH += (dot(ph, vec3(0.333)) - 0.15) * 0.06 * phk * near;
            rjH += (stone * (0.45 - peb.x) * 0.22 + (0.6 - crumb.x) * 0.018 - crack * 0.02) * near;
          }`
        )
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, rjWet);")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${bump ? "normal = rjBump(-vViewPosition, normal, rjH);" : ""}`);
    injectDDGI(sh);
  };
  m.customProgramCacheKey = () => `rj-terrain3-${bump}`;
  return m;
}

export function caveMaterial(bump: boolean) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = { value: detailTexture() };
    sh.vertexShader =
      "varying vec3 vCp; varying vec3 vCn;\n" +
      sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvCp = position; vCn = normal;");
    sh.fragmentShader =
      "uniform sampler2D uDetail; varying vec3 vCp; varying vec3 vCn; float rjH; float rjFloor;\n" + BUMP +
      sh.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          {
            vec3 n = normalize(vCn);
            vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
            vec4 dx = texture2D(uDetail, vCp.zy * 0.27), dy = texture2D(uDetail, vCp.xz * 0.27), dz = texture2D(uDetail, vCp.xy * 0.27);
            vec4 d = dx * w.x + dy * w.y + dz * w.z;
            vec4 big = texture2D(uDetail, (vCp.xz + vCp.y * 0.7) * 0.07);
            rjFloor = smoothstep(0.55, 0.85, n.y);
            float soil = 0.45 + 0.75 * d.g + 0.3 * d.a;
            float stone = 0.4 + 0.85 * d.b + 0.3 * d.a;
            diffuseColor.rgb *= mix(stone, soil, rjFloor) * (0.75 + 0.5 * big.b);
            // слоистые прожилки на стенах
            float strata = sin(vCp.y * 5.5 + big.g * 6.0);
            diffuseColor.rgb *= 1.0 + strata * 0.13 * (1.0 - rjFloor);
            rjH = mix(d.b * 0.08, d.g * 0.04, rjFloor);
          }`
        )
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${bump ? "normal = rjBump(-vViewPosition, normal, rjH);" : ""}`);
    // скальная кладка на стенах, комковатая земля под лапами — с параллаксом
    if (bump) injectPOM(sh, "rock", { top: "soil", scale: 0.5, depth: 0.11, far: 22 });
    injectDDGI(sh);
  };
  m.customProgramCacheKey = () => `rj-cave-pom-${bump}`;
  return m;
}

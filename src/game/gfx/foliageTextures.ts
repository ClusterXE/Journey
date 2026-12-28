// Нарисованные на canvas веточки листьев и кора + материалы для них.
import * as THREE from "three";
import { rng } from "../noise";

export type LeafShape = "oak" | "maple" | "birch" | "willow" | "needle" | "broad";

/** ветер в листве: общий таймер, фаза зависит от положения дерева */
export const wind = { value: 0 };

const SIZE = 512;
const mix = (a: THREE.Color, b: THREE.Color, t: number) => `#${a.clone().lerp(b, t).getHexString()}`;

/** контур листа вдоль оси X: от черешка (0) до кончика (len) */
function leafPath(c: CanvasRenderingContext2D, shape: LeafShape, len: number) {
  const wide = shape === "willow" ? 0.11 : shape === "birch" ? 0.36 : shape === "maple" ? 0.46 : 0.3;
  const N = 28;
  const half = (u: number) => {
    let w = Math.sin(Math.PI * Math.pow(u, shape === "birch" ? 0.75 : 0.9)) * wide * len;
    if (shape === "oak") w *= 0.72 + 0.34 * Math.abs(Math.sin(u * Math.PI * 4));
    if (shape === "maple") w *= 0.35 + 0.75 * Math.pow(Math.abs(Math.sin(u * Math.PI * 2.5 + 0.55)), 0.6);
    if (shape === "birch") w *= 1 - 0.07 * (Math.floor(u * 18) % 2);
    return w;
  };
  c.beginPath();
  c.moveTo(0, 0);
  for (let i = 1; i <= N; i++) c.lineTo((i / N) * len, -half(i / N));
  for (let i = N - 1; i >= 1; i--) c.lineTo((i / N) * len, half(i / N));
  c.closePath();
}

const cache = new Map<string, THREE.CanvasTexture>();

/** веточка с листьями (или хвоей) на прозрачном фоне */
export function sprigTexture(shape: LeafShape, c0: string, c1: string) {
  const key = `${shape}${c0}${c1}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const cv = document.createElement("canvas");
  cv.width = cv.height = SIZE;
  const c = cv.getContext("2d")!;
  const r = rng(shape.length * 131 + parseInt(c0.slice(1, 4), 16));
  const dark = new THREE.Color(c0), light = new THREE.Color(c1);
  const mid = SIZE / 2;
  c.lineCap = "round";
  const branches = shape === "needle" ? 11 : 9;
  const twigs: { a: number; len: number }[] = [];
  for (let b = 0; b < branches; b++) twigs.push({ a: (b / branches) * Math.PI * 2 + r() * 0.5, len: SIZE * (0.3 + r() * 0.11) });
  // веточки
  c.strokeStyle = "#4a3520";
  for (const t of twigs) {
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(mid, mid);
    c.quadraticCurveTo(mid + Math.cos(t.a + 0.3) * t.len * 0.5, mid + Math.sin(t.a + 0.3) * t.len * 0.5, mid + Math.cos(t.a) * t.len, mid + Math.sin(t.a) * t.len);
    c.stroke();
  }
  const at = (t: { a: number; len: number }, u: number) => {
    const bend = 0.3 * 2 * (1 - u) * u;
    const a = t.a + bend / Math.max(0.3, u) * 0.5;
    return [mid + Math.cos(a) * t.len * u, mid + Math.sin(a) * t.len * u];
  };
  // три слоя: нижние темнее — объём внутри одной карточки
  for (let layer = 0; layer < 3; layer++) {
    const tone = layer / 2;
    for (const t of twigs) {
      if (shape === "needle") {
        for (let i = 0; i < 26; i++) {
          const u = 0.12 + r() * 0.92;
          const [x, y] = at(t, u);
          const a = t.a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7);
          const l = 30 + r() * 34;
          c.strokeStyle = mix(dark, light, Math.min(1, tone * 0.75 + r() * 0.3));
          c.lineWidth = 3.2 + r() * 2;
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
        }
        continue;
      }
      const count = shape === "maple" ? 3 : shape === "oak" ? 4 : shape === "willow" ? 7 : 5;
      for (let i = 0; i < count; i++) {
        const u = 0.22 + ((i + r()) / count) * 0.82;
        const [x, y] = at(t, u);
        const len = (shape === "maple" ? 80 : shape === "willow" ? 92 : shape === "birch" ? 52 : 70) * (0.75 + r() * 0.45);
        const a = t.a + (i % 2 ? 1 : -1) * (0.35 + r() * 0.9);
        c.save();
        c.translate(x, y);
        c.rotate(a);
        leafPath(c, shape, len);
        const base = Math.min(1, tone * 0.7 + r() * 0.35);
        const g = c.createLinearGradient(0, -len * 0.3, len, len * 0.3);
        g.addColorStop(0, mix(dark, light, base * 0.6));
        g.addColorStop(1, mix(dark, light, Math.min(1, base + 0.18)));
        c.fillStyle = g;
        c.fill();
        c.lineWidth = 1.5;
        c.strokeStyle = mix(dark, light, base * 0.3);
        c.stroke();
        // жилки
        c.strokeStyle = "rgba(235,245,170,0.45)";
        c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.86, 0);
        for (let v = 0.2; v < 0.7; v += 0.16) {
          c.moveTo(len * v, 0); c.lineTo(len * (v + 0.15), -len * 0.12);
          c.moveTo(len * v, 0); c.lineTo(len * (v + 0.15), len * 0.12);
        }
        c.stroke();
        c.restore();
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  cache.set(key, tex);
  return tex;
}

/** материал карточек листвы: вырез по альфе, ветер, мягкий свет «насквозь», сохраняет DDGI */
export function sprigMaterial(shape: LeafShape, c0: string, c1: string) {
  const m = new THREE.MeshStandardMaterial({
    map: sprigTexture(shape, c0, c1), vertexColors: true, roughness: 0.72, side: THREE.DoubleSide, alphaTest: 0.5,
  });
  m.onBeforeCompile = function (sh, renderer) {
    THREE.MeshStandardMaterial.prototype.onBeforeCompile.call(this, sh, renderer); // сохраняем DDGI
    sh.uniforms.uWind = wind;
    sh.vertexShader = "uniform float uWind;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 root = instanceMatrix[3].xyz;
      #else
        vec3 root = modelMatrix[3].xyz;
      #endif
      float ph = root.x * 0.17 + root.z * 0.23;
      float gust = 0.6 + 0.4 * sin(uWind * 0.45 + ph);
      float tip = distance(uv, vec2(0.5));
      transformed.x += (sin(uWind * 1.1 + ph + position.y * 0.3) * 0.12 + sin(uWind * 4.0 + position.x * 3.0 + position.z * 2.0) * 0.07 * tip) * gust;
      transformed.z += cos(uWind * 0.9 + ph + position.x * 0.3) * 0.09 * gust;
      transformed.y += sin(uWind * 3.2 + position.x * 2.5 + position.z * 3.1) * 0.07 * tip * gust;`);
    sh.fragmentShader = sh.fragmentShader
      // на мипах альфа «тает» — поддерживаем покрытие, чтобы дальние кроны не редели
      .replace("#include <map_fragment>", `#include <map_fragment>
        diffuseColor.a *= 1.0 + max(0.0, log2(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 512.0)) * 0.26;`)
      // нормали «от центра кроны» одинаковы с обеих сторон
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.07;");
  };
  m.customProgramCacheKey = () => "sprig-wind";
  return m;
}

let bark: THREE.CanvasTexture | null = null;
/** высоты коры: продольные борозды, трещины, лишайник */
function barkTexture() {
  if (bark) return bark;
  const cv = document.createElement("canvas");
  cv.width = cv.height = SIZE;
  const c = cv.getContext("2d")!;
  const r = rng(808);
  c.fillStyle = "#8a8a8a";
  c.fillRect(0, 0, SIZE, SIZE);
  const stroke = (color: string, width: number, len: number) => {
    const x = r() * SIZE, y = r() * SIZE, j = (r() - 0.5) * 26;
    c.strokeStyle = color;
    c.lineWidth = width;
    // рисуем со сдвигами, чтобы текстура повторялась без швов
    for (const ox of [-SIZE, 0, SIZE])
      for (const oy of [-SIZE, 0, SIZE]) {
        c.beginPath();
        c.moveTo(x + ox, y + oy);
        c.bezierCurveTo(x + ox + j, y + oy + len * 0.33, x + ox - j, y + oy + len * 0.66, x + ox + j * 0.4, y + oy + len);
        c.stroke();
      }
  };
  c.lineCap = "round";
  for (let i = 0; i < 170; i++) stroke(`rgba(215,215,215,${0.25 + r() * 0.4})`, 8 + r() * 16, 40 + r() * 140);
  for (let i = 0; i < 120; i++) stroke(`rgba(20,20,20,${0.4 + r() * 0.45})`, 2 + r() * 8, 50 + r() * 180);
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.22)";
    c.fillRect(r() * SIZE, r() * SIZE, 2 + r() * 5, 1 + r() * 3);
  }
  bark = new THREE.CanvasTexture(cv);
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
  bark.anisotropy = 16;
  return bark;
}

/** кора: триплanарная проекция (без швов и UV) + рельеф по производным высоты */
export function barkMaterial(side: THREE.Side = THREE.FrontSide) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side });
  m.onBeforeCompile = function (sh, renderer) {
    THREE.MeshStandardMaterial.prototype.onBeforeCompile.call(this, sh, renderer);
    sh.uniforms.uBark = { value: barkTexture() };
    sh.vertexShader = "varying vec3 vBarkPos; varying vec3 vBarkN;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vec4 bp = vec4(transformed, 1.0);
      vec3 bn = objectNormal;
      #ifdef USE_INSTANCING
        bp = instanceMatrix * bp;
        bn = mat3(instanceMatrix) * bn;
      #endif
      vBarkPos = (modelMatrix * bp).xyz;
      vBarkN = normalize(mat3(modelMatrix) * bn);`);
    sh.fragmentShader = "uniform sampler2D uBark; varying vec3 vBarkPos; varying vec3 vBarkN;\n" + sh.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 bw = pow(abs(normalize(vBarkN)), vec3(4.0));
        bw /= bw.x + bw.y + bw.z;
        float bh = texture2D(uBark, vBarkPos.zy * vec2(0.8, 0.3)).r * bw.x
          + texture2D(uBark, vBarkPos.xy * vec2(0.8, 0.3)).r * bw.z
          + texture2D(uBark, vBarkPos.xz * 0.55).r * bw.y;
        // светлая кора (берёза): гладкая, с поперечными тёмными чечевичками
        float pale = smoothstep(0.3, 0.45, vColor.g);
        float lent = texture2D(uBark, vec2(vBarkPos.y * 0.9, (vBarkPos.x + vBarkPos.z) * 0.22)).r;
        bh = mix(bh, 0.55 + (bh - 0.55) * 0.2, pale);
        diffuseColor.rgb *= mix(0.3 + bh * 1.35, 0.12 + 0.95 * smoothstep(0.14, 0.42, lent), pale);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
          float det = dot(dpx, r1);
          vec3 grad = sign(det) * (dFdx(bh) * r1 + dFdy(bh) * r2);
          normal = normalize(abs(det) * normal - 0.09 * grad);
        }`);
  };
  m.customProgramCacheKey = () => "bark-tri";
  return m;
}

/**
 * Пучок карточек листвы вокруг точки (0,0,0) в эллипсоиде радиуса 1.
 * Нормали смотрят от центра (+вверх), внутренние карточки затемнены — крона читается объёмной.
 */
export function sprigCluster(seed: number, cards: number, size: number, flat = 0.8) {
  const r = rng(seed * 13 + 5);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const centre = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3();
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < cards; i++) {
    // равномерно по сфере (золотой угол)
    const y = 1 - (2 * (i + 0.5)) / cards, a = i * 2.39996 + r(), ring = Math.sqrt(1 - y * y);
    const d = 0.45 + r() * 0.5;
    centre.set(Math.cos(a) * ring * d, y * d * flat, Math.sin(a) * ring * d);
    q.setFromEuler(e.set(-Math.PI / 2 + (r() - 0.5) * 1.6, r() * 6.28, (r() - 0.5) * 1.2, "YXZ"));
    u.set(1, 0, 0).applyQuaternion(q); v.set(0, 1, 0).applyQuaternion(q); w.set(0, 0, 1).applyQuaternion(q);
    const s = size * (0.8 + r() * 0.45);
    const shade = 0.55 + 0.45 * d + Math.max(0, centre.y) * 0.3 + (r() - 0.5) * 0.18;
    const start = pos.length / 3;
    for (let row = 0; row <= 2; row++)
      for (let c = 0; c <= 2; c++) {
        const cx = c / 2 - 0.5, cy = row / 2 - 0.5;
        const cup = (0.25 - (cx * cx + cy * cy) * 0.5) * 0.5; // лист-чаша
        p.copy(centre).addScaledVector(u, cx * s).addScaledVector(v, cy * s).addScaledVector(w, cup * s);
        pos.push(p.x, p.y, p.z);
        n.copy(p).multiplyScalar(0.85).add({ x: 0, y: 0.55, z: 0 } as THREE.Vector3).normalize();
        nor.push(n.x, n.y, n.z);
        uv.push(c / 2, row / 2);
        col.push(shade, shade, shade * 0.96);
        if (row < 2 && c < 2) {
          const k = start + row * 3 + c;
          idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3);
        }
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

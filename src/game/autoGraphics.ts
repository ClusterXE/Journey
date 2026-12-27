// Автоподбор качества графики. Запускается один раз под заставкой студии, до создания мира:
// смотрим на видеокарту, процессор, память и экран и прогоняем короткий тест скорости шейдеров.
import type { Graphics } from "./store";

const LEVELS: Graphics[] = ["low", "medium", "high", "ultra"];

/** уровень по названию видеокарты; null — браузер скрывает модель или она неизвестна */
function tierByName(name: string): number | null {
  const n = name.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(n)) return 0;
  if (/mali-(4|t)|mali-g[35]\d\b|adreno \(tm\) [3-5]\d\d|powervr|videocore/.test(n)) return 0;
  if (/mali|adreno|xclipse/.test(n)) return 1;
  if (/rtx\s*(30[789]0|40[6-9]0|50[6-9]0)|rx\s*(6[89]\d0|7[789]\d0|9\d{3})|apple m\d+ (max|ultra)/.test(n)) return 3;
  if (/rtx|gtx\s*(10[6-8]0|16[5-9]0|980)|rx\s*(5[67]\d0|6[5-7]\d0|7[6]\d0)|arc\b.*[ab][57]\d0|apple m\d+ pro|apple m[3-9]/.test(n)) return 2;
  if (/apple m\d|gtx|radeon rx|iris.*xe|radeon (6[6-9]0m|7[6-9]0m|8[6-9]0m)/.test(n)) return 1.5;
  if (/intel.*(hd|uhd) graphics [2-5]\d\d|gt\s*[67]\d0\b|radeon (r[2-5]|hd)/.test(n)) return 0;
  if (/intel|vega|radeon\(tm\) graphics|radeon graphics|geforce mx/.test(n)) return 1;
  return null;
}

/** миллиардов итераций фрагментного шейдера в секунду (грубая оценка), не дольше ~150 мс */
function benchmark(gl: WebGL2RenderingContext): number | null {
  const SIZE = 256, LOOP = 64;
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, `#version 300 es
    void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; uniform float uSeed; out vec4 color;
    void main(){ vec2 p = gl_FragCoord.xy * 0.013 + uSeed; float a = 0.0;
      for (int i = 0; i < ${LOOP}; i++) { p = vec2(sin(p.y * 1.7 + a), cos(p.x * 1.3 - a)) + p * 0.51; a += dot(p, p) * 0.01; }
      color = vec4(fract(a), p, 1.0); }`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.viewport(0, 0, SIZE, SIZE);
  const seed = gl.getUniformLocation(prog, "uSeed");
  const pixel = new Uint8Array(4);
  let n = 0;
  const draw = (count: number) => {
    for (let i = 0; i < count; i++) { gl.uniform1f(seed, n++ * 0.07); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // дожидаемся видеокарты
  };
  draw(1); // прогрев: компиляция не должна попасть в замер
  const t0 = performance.now();
  let done = 0, batch = 1, elapsed = 0;
  while (elapsed < 70 && done < 400) {
    draw(batch);
    done += batch;
    batch = Math.min(32, batch * 2);
    elapsed = performance.now() - t0;
  }
  return (done * SIZE * SIZE * LOOP) / (Math.max(1, elapsed) / 1000) / 1e9;
}

export function detectGraphics(): Graphics {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const gl = canvas.getContext("webgl2", { powerPreference: "high-performance", antialias: false });
    if (!gl) return "low";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    const byName = tierByName(name);
    const speed = byName === 0 ? null : benchmark(gl);
    gl.getExtension("WEBGL_lose_context")?.loseContext();

    const bySpeed = speed === null ? null : speed < 3 ? 0 : speed < 12 ? 1 : speed < 60 ? 2 : 3;
    let tier: number;
    if (byName === 0) tier = 0;
    else if (byName === null) tier = bySpeed ?? 1;
    // название надёжнее короткого замера: тест сдвигает оценку максимум на полступени
    else tier = byName + (bySpeed === null ? 0 : Math.max(-0.5, Math.min(0.5, bySpeed - byName)));

    const nav = navigator as Navigator & { deviceMemory?: number };
    const cores = nav.hardwareConcurrency || 4, memory = nav.deviceMemory ?? 8;
    const mobile = /android|iphone|ipad|ipod|mobile/i.test(nav.userAgent) || (nav.maxTouchPoints > 1 && /macintosh/i.test(nav.userAgent));
    if (mobile) tier = Math.min(tier, 1);
    if (cores <= 2 || memory <= 2) tier = 0;
    else if (cores <= 4 || memory <= 4) tier = Math.min(tier, 1);
    // 4K-экраны: пикселей много, «ультра» и «высокая» стоят заметно дороже
    const pixels = window.screen.width * window.screen.height * (window.devicePixelRatio || 1) ** 2;
    if (pixels > 7_000_000 && tier < 3) tier -= 0.5;

    const level = LEVELS[Math.max(0, Math.min(3, Math.floor(tier)))];
    console.info(`[графика] ${name || "видеокарта скрыта браузером"} · тест ${speed?.toFixed(1) ?? "—"} · уровень ${level}`);
    return level;
  } catch {
    return "medium";
  }
}

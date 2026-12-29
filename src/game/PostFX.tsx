// Постобработка: сцена + GTAO → объёмный свет и туман → bloom → ACES Filmic с цветокоррекцией.
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { VolumetricPass } from "./gfx/Volumetric";
import { TAAPass } from "./gfx/TAA";
import { ParticlePass } from "./gfx/particles";
import { SUN_DIR } from "./gfx/env";
import { day } from "./DaySky";

// Финальный проход: вся цветовая работа идёт в линейном HDR, затем ACES Filmic → sRGB → лёгкий грейд.
const fwd = new THREE.Vector3(), ndc = new THREE.Vector3();

const FilmicShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uExposure: { value: 1.05 }, uCave: { value: 0 }, uSharp: { value: 0.16 }, uSun: { value: new THREE.Vector3() } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uExposure, uCave, uSharp; uniform vec3 uSun; varying vec2 vUv;
    // RRT + ODT (аппроксимация Стивена Хилла) — те же матрицы, что в THREE.ACESFilmicToneMapping
    const mat3 ACES_IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 ACES_OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    vec3 aces(vec3 c){
      c = ACES_IN * (c / 0.6);
      c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
      return clamp(ACES_OUT * c, 0.0, 1.0);
    }
    void main(){
      vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0);
      // адаптивная резкость: усиливаем мелкие детали, не давая ореолов
      vec2 px = 1.0 / vec2(textureSize(tDiffuse, 0));
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb, s = texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb, w = texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb;
      vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
      c = clamp(c + (c * 4.0 - n - s - e - w) * uSharp, max(lo, 0.0), max(hi, 0.0));
      vec2 d = vUv - 0.5;
      // лучи сквозь кроны: радиальный сбор ярких участков в сторону солнца
      if (uSun.z > 0.001) {
        vec2 stp = (uSun.xy - vUv) / 32.0, p = vUv + stp * fract(sin(dot(vUv, vec2(41.3, 289.1))) * 43758.5);
        vec3 rays = vec3(0.0); float k = 1.0;
        for (int i = 0; i < 32; i++) {
          vec3 t = texture2D(tDiffuse, p).rgb;
          rays += t * smoothstep(0.7, 2.2, dot(t, vec3(0.3, 0.6, 0.1))) * k;
          p += stp; k *= 0.95;
        }
        c += min(rays / 16.0, vec3(1.5)) * vec3(1.0, 0.82, 0.55) * uSun.z;
      }
      // в HDR: экспозиция, виньетка объектива и мягкий контраст вокруг среднего серого
      c *= uExposure * (1.0 - dot(d, d) * 0.35);
      c = 0.18 * pow(c / 0.18, vec3(0.97));
      c = aces(c);
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.1 + 0.14 * (1.0 - smoothstep(0.0, 0.5, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))))); // блёклые цвета поднимаем сильнее                                    // насыщенность, которую «съедает» ACES
      c += vec3(0.022, 0.032, 0.042) * (1.0 - smoothstep(0.0, 0.45, l)); // подъём теней в воздушный сине-зелёный
      vec3 warm = mix(vec3(0.028, 0.012, -0.015), vec3(0.035, 0.01, -0.018), uCave);
      c += mix(vec3(-0.012, 0.0, 0.022), warm, smoothstep(0.1, 0.8, l)); // холодные тени, тёплый свет
      c += (fract(sin(dot(vUv * 913.0 + fract(uTime), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 190.0;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// ── Рендер сцены + GTAO (Ground Truth Ambient Occlusion, Jimenez et al. 2016) ──
const quadVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const VIEW = `
  uniform sampler2D tDepth; uniform mat4 uInvProj;
  vec3 viewPos(vec2 uv){
    float d = texture2D(tDepth, uv).x;
    vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }`;

/** r — видимость, g — линейная глубина */
const gtaoFrag = (slices: number, steps: number) => `
  ${VIEW}
  uniform mat4 uProj; uniform vec2 uTexel; uniform float uRadius, uFrame;
  uniform vec3 uSunView; uniform float uContact;
  varying vec2 vUv;
  #define HPI 1.5707963
  // контактные тени: короткий луч к солнцу по буферу глубины (травинки, камешки, лапы)
  float contact(vec3 P, vec3 N, float noise){
    if (uContact < 0.5 || -P.z > 30.0 || dot(N, uSunView) <= 0.02) return 1.0;
    vec3 start = P + N * (0.004 + 0.002 * -P.z);
    for (int i = 0; i < 24; i++) {
      float t = (float(i) + noise) / 24.0;
      vec3 Q = start + uSunView * t * t * 0.6;
      vec4 c = uProj * vec4(Q, 1.0);
      vec2 uv = c.xy / c.w * 0.5 + 0.5;
      if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) break;
      float diff = viewPos(uv).z - Q.z;
      if (diff > 0.006 && diff < 0.22) return smoothstep(0.55, 1.0, t);
    }
    return 1.0;
  }
  void main(){
    float depth = texture2D(tDepth, vUv).x;
    if (depth >= 0.99999) { gl_FragColor = vec4(1.0, 1e4, 1.0, 1.0); return; }
    vec3 P = viewPos(vUv);
    vec3 V = normalize(-P);
    // нормаль из соседних глубин (берём ближайшую сторону, без ореолов на краях)
    vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - P, l = P - viewPos(vUv - vec2(uTexel.x, 0.0));
    vec3 u = viewPos(vUv + vec2(0.0, uTexel.y)) - P, d = P - viewPos(vUv - vec2(0.0, uTexel.y));
    vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
    // радиус в пикселях
    float pxRad = min(uRadius * uProj[1][1] * 0.5 / -P.z / uTexel.y, 180.0);
    if (pxRad < 1.5) { gl_FragColor = vec4(1.0, -P.z, contact(P, N, fract(uFrame * 0.618034)), 1.0); return; }
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 5.588238, vec2(0.06711056, 0.00583715))));
    float noise2 = fract(noise * 7.531 + uFrame * 0.618034);
    float vis = 0.0;
    for (int s = 0; s < ${slices}; s++) {
      float phi = (float(s) + noise) * 3.14159265 / ${slices}.0;
      vec2 omega = vec2(cos(phi), sin(phi));
      vec3 dirV = vec3(omega, 0.0);
      vec3 orthoV = dirV - dot(dirV, V) * V;
      vec3 axis = normalize(cross(dirV, V));
      vec3 projN = N - axis * dot(N, axis);
      float projLen = length(projN);
      float cosN = clamp(dot(projN, V) / max(projLen, 1e-4), -1.0, 1.0);
      float n = sign(dot(orthoV, projN)) * acos(cosN);
      // нижние горизонты — касательная плоскость
      float low0 = cos(n + HPI), low1 = cos(n - HPI);
      float h0 = low0, h1 = low1;
      for (int j = 0; j < ${steps}; j++) {
        float t = (float(j) + noise2) / ${steps}.0;
        vec2 off = omega * max(t * t * pxRad, float(j) + 1.0) * uTexel;
        vec3 s0 = viewPos(vUv + off) - P, s1 = viewPos(vUv - off) - P;
        float d0 = length(s0), d1 = length(s1);
        // мягкое затухание к границе радиуса + эвристика толщины
        float w0 = clamp((uRadius - d0) / (uRadius * 0.45), 0.0, 1.0);
        float w1 = clamp((uRadius - d1) / (uRadius * 0.45), 0.0, 1.0);
        h0 = max(h0, mix(low0, dot(s0, V) / max(d0, 1e-4), w0));
        h1 = max(h1, mix(low1, dot(s1, V) / max(d1, 1e-4), w1));
      }
      float a0 = acos(clamp(h0, -1.0, 1.0)), a1 = -acos(clamp(h1, -1.0, 1.0));
      a0 = n + min(a0 - n, HPI);
      a1 = n + max(a1 - n, -HPI);
      float arc0 = (cosN + 2.0 * a0 * sin(n) - cos(2.0 * a0 - n)) * 0.25;
      float arc1 = (cosN + 2.0 * a1 * sin(n) - cos(2.0 * a1 - n)) * 0.25;
      vis += projLen * (arc0 + arc1);
    }
    vis = clamp(vis / ${slices}.0, 0.0, 1.0);
    vis = pow(vis, 1.35);
    gl_FragColor = vec4(mix(vis, 1.0, smoothstep(30.0, 70.0, -P.z)), -P.z, contact(P, N, noise2), 1.0);
  }`;

/** временное накопление с репроекцией */
const temporalFrag = `
  ${VIEW}
  uniform sampler2D tAO, tHistory; uniform mat4 uCamWorld, uPrevViewProj; uniform float uBlend;
  varying vec2 vUv;
  void main(){
    vec3 cur = texture2D(tAO, vUv).rgb;
    vec4 world = uCamWorld * vec4(viewPos(vUv), 1.0);
    vec4 clip = uPrevViewProj * world;
    vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
    float a = 1.0;
    float ao = cur.r, sh = cur.b;
    if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) {
      vec3 h = texture2D(tHistory, uv).rgb;
      if (abs(h.g - clip.w) < 0.04 * clip.w) { a = uBlend; ao = mix(h.r, cur.r, a); sh = mix(h.b, cur.b, a * 2.0); }
    }
    gl_FragColor = vec4(ao, cur.g, sh, 1.0);
  }`;

const compositeFrag = `
  uniform sampler2D tColor, tAO; uniform vec2 uTexel; uniform float uShadowK;
  varying vec2 vUv;
  void main(){
    float z = texture2D(tAO, vUv).g, sum = 0.0, shadow = 0.0, wsum = 0.0;
    for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
      vec3 s = texture2D(tAO, vUv + (vec2(float(x), float(y)) + 0.5) * uTexel).rgb;
      float w = exp(-abs(s.g - z) / (0.03 * z)) + 1e-4;
      sum += s.r * w; shadow += s.b * w; wsum += w;
    }
    vec4 c = texture2D(tColor, vUv);
    float v = sum / wsum;
    // multi-bounce: светлые поверхности затеняются меньше и теплее
    vec3 alb = clamp(c.rgb, 0.04, 0.65);
    vec3 A = 2.0404 * alb - 0.3324, B = -4.7951 * alb + 0.6417, C = 2.7552 * alb + 0.6903;
    vec3 ao = max(vec3(v), ((v * A + B) * v + C) * v);
    ao = mix(vec3(1.0), ao, 0.55); // на траве полный AO давал чёрные провалы
    // прямой яркий свет AO почти не гасит
    float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    ao = mix(ao, vec3(1.0), smoothstep(0.7, 2.2, lum) * 0.6);
    // контактная тень гасит только освещённое солнцем: в тени и так темно
    float sunlit = smoothstep(0.03, 0.35, lum);
    float cs = 1.0 - (1.0 - shadow / wsum) * uShadowK * sunlit;
    gl_FragColor = vec4(c.rgb * ao * cs, 1.0);
  }`;

class SceneAOPass extends Pass {
  readonly sceneRT: THREE.WebGLRenderTarget;
  private aoRT: THREE.WebGLRenderTarget;
  private hist: THREE.WebGLRenderTarget[];
  private ao: THREE.ShaderMaterial;
  private temporal: THREE.ShaderMaterial;
  private comp: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();
  private prevViewProj = new THREE.Matrix4();
  private frame = 0;

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, slices: number, steps: number, private scale: number, private useAO = true, private contact = false, samples = 4) {
    super();
    // Без AO следующий VolumetricPass читает sceneRT напрямую: копия кадра не нужна.
    this.needsSwap = useAO;
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.sceneRT.depthTexture = new THREE.DepthTexture(1, 1);
    const half = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.aoRT = half();
    this.hist = [half(), half()];
    const mk = (frag: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.ao = mk(gtaoFrag(slices, steps), {
      tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() },
      uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.9 }, uFrame: { value: 0 }, uSunView: { value: new THREE.Vector3() }, uContact: { value: contact ? 1 : 0 },
    });
    this.temporal = mk(temporalFrag, {
      tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, tAO: { value: null }, tHistory: { value: null },
      uCamWorld: { value: new THREE.Matrix4() }, uPrevViewProj: { value: new THREE.Matrix4() }, uBlend: { value: 0.12 },
    });
    this.comp = mk(compositeFrag, { tColor: { value: null }, tAO: { value: null }, uTexel: { value: new THREE.Vector2() }, uShadowK: { value: 0 } });
  }

  setSize(w: number, h: number) {
    this.sceneRT.setSize(w, h);
    const aw = Math.max(1, Math.floor(w * this.scale)), ah = Math.max(1, Math.floor(h * this.scale));
    this.aoRT.setSize(aw, ah);
    this.hist.forEach((t) => t.setSize(aw, ah));
    this.ao.uniforms.uTexel.value.set(1 / aw, 1 / ah);
    this.comp.uniforms.uTexel.value.set(1 / aw, 1 / ah);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget) {
    renderer.setRenderTarget(this.sceneRT);
    renderer.render(this.scene, this.camera);
    const draw = (mat: THREE.ShaderMaterial, rt: THREE.WebGLRenderTarget | null) => {
      this.quad.material = mat;
      renderer.setRenderTarget(rt);
      this.quad.render(renderer);
    };
    if (!this.useAO) return;
    this.frame = (this.frame + 1) % 64;

    const a = this.ao.uniforms;
    a.tDepth.value = this.sceneRT.depthTexture;
    a.uProj.value.copy(this.camera.projectionMatrix);
    a.uInvProj.value.copy(this.camera.projectionMatrixInverse);
    a.uFrame.value = this.frame;
    a.uSunView.value.copy(SUN_DIR).transformDirection(this.camera.matrixWorldInverse);
    // под землёй солнца нет
    const strength = this.contact && this.camera.position.y > -4.5 ? 0.3 * day.light * (1 - day.night * 0.6) : 0;
    draw(this.ao, this.aoRT);

    const [read, write] = this.frame % 2 ? [this.hist[0], this.hist[1]] : [this.hist[1], this.hist[0]];
    const t = this.temporal.uniforms;
    t.tDepth.value = this.sceneRT.depthTexture;
    t.uInvProj.value.copy(this.camera.projectionMatrixInverse);
    t.tAO.value = this.aoRT.texture;
    t.tHistory.value = read.texture;
    t.uCamWorld.value.copy(this.camera.matrixWorld);
    t.uPrevViewProj.value.copy(this.prevViewProj);
    draw(this.temporal, write);
    this.prevViewProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);

    const c = this.comp.uniforms;
    c.uShadowK.value = strength * 0.5;
    c.tColor.value = this.sceneRT.texture;
    c.tAO.value = write.texture;
    draw(this.comp, this.renderToScreen ? null : writeBuffer);
  }

  dispose() {
    this.sceneRT.depthTexture?.dispose();
    this.sceneRT.dispose(); this.aoRT.dispose(); this.hist.forEach((t) => t.dispose());
    this.ao.dispose(); this.temporal.dispose(); this.comp.dispose(); this.quad.dispose();
  }
}

export function PostFX({ graphics }: { graphics: string }) {
  if (graphics === "low") return null;
  return <Composer graphics={graphics} />;
}

function Composer({ graphics }: { graphics: string }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const fx = useMemo(() => {
    const heavy = graphics === "high" || graphics === "ultra";
    const ultra = graphics === "ultra";
    const cam = camera as THREE.PerspectiveCamera;
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const composer = new EffectComposer(gl, target);
    // ультра: AO 4×16 + контактные тени, MSAA 8x + TAA, частицы отдельным проходом
    // высокая: AO 2 × 6 в 0.6; средняя — без AO
    const samples = ultra ? Math.min(8, gl.capabilities.maxSamples) : 4;
    const main = new SceneAOPass(scene, cam, ultra ? 4 : 2, ultra ? 16 : 6, ultra ? 1 : heavy ? 0.6 : 0.25, heavy, ultra, samples);
    const depth = main.sceneRT.depthTexture!;
    composer.addPass(main);
    composer.addPass(new VolumetricPass(scene, cam, depth, ultra ? 96 : heavy ? 32 : 18, ultra ? 0.75 : heavy ? 0.5 : 0.35, ultra, heavy ? null : main.sceneRT.texture));
    const taa = ultra ? new TAAPass(cam, depth) : null;
    if (taa) {
      composer.addPass(taa);
      composer.addPass(new ParticlePass(scene, cam, depth));
    }
    // на ультра свечение шире и мягче: светлячки, блики на воде и солнце в листве
    if (heavy) composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), ultra ? 0.2 : 0.16, ultra ? 0.55 : 0.3, ultra ? 2.0 : 2.4));
    const grade = new ShaderPass(FilmicShader);
    if (ultra) grade.uniforms.uSharp.value = 0.24; // TAA чуть смягчает — возвращаем резкость
    composer.addPass(grade);
    return { composer, grade, taa };
  }, [gl, scene, camera, graphics]);

  useEffect(() => {
    fx.composer.setPixelRatio(dpr);
    fx.composer.setSize(size.width, size.height);
  }, [fx, size, dpr]);

  useEffect(() => () => {
    fx.composer.passes.forEach((p) => p.dispose());
    fx.composer.dispose();
  }, [fx]);

  // приоритет 1 — рендерим сами, после всех обновлений сцены
  useFrame((st) => {
    const u = fx.grade.uniforms as typeof FilmicShader.uniforms;
    const cave = st.camera.position.y < -4.5;
    u.uTime.value = st.clock.elapsedTime;
    // экспозицию задаёт Atmosphere; в гротах глаз «привыкает» чуть сильнее
    u.uExposure.value = st.gl.toneMappingExposure * (cave ? 1.12 : 1) * (fx.taa ? 1.1 : 1); // ультра с GI и AO чуть темнее — поднимаем
    u.uCave.value = cave ? 1 : 0;
    // положение солнца на экране; за спиной и под землёй лучей нет
    st.camera.getWorldDirection(fwd);
    const facing = fwd.dot(SUN_DIR);
    ndc.copy(st.camera.position).addScaledVector(SUN_DIR, 100).project(st.camera);
    u.uSun.value.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5,
      cave || graphics === "low" ? 0 : THREE.MathUtils.smoothstep(facing, 0.15, 0.75) * 0.3 * day.light);
    fx.taa?.jitter();
    fx.composer.render();
  }, 1);

  return null;
}

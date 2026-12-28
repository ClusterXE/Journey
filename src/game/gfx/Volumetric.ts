// Объёмный свет и туман: raymarching в половинном разрешении + апсемплинг с учётом глубины.
// Поверхность — высотная дымка и солнечные лучи по карте теней.
// Гроты — клубящийся туман, ореолы фонарей и световые шахты под выходами.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { CAVE_LIGHTS, caveFloor, cavePlan } from "../cave";
import { BURROW_PORTALS, UNDER_Y, groundHeight } from "../world";
import { day } from "../DaySky";
import { refs, useGame } from "../store";

const LIGHTS = 8;
const SHAFTS = BURROW_PORTALS.length;

const vert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** rgb — рассеянный свет, a — пропускание */
const marchFrag = (steps: number) => `
  uniform sampler2D tDepth;
  uniform highp sampler2DShadow uShadow;
  uniform mat4 uInvProj, uCamWorld, uShadowMat;
  uniform float uTime, uCave, uHasShadow, uGround, uDensity, uFrame;
  uniform vec3 uSunDir, uSunColor, uAmbient;
  uniform vec3 uLPos[${LIGHTS}], uLColor[${LIGHTS}];
  uniform float uLRange[${LIGHTS}];
  uniform vec4 uShaft[${SHAFTS}]; // xyz — основание, w — высота
  varying vec2 vUv;

  float hash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 p){
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float sunVisibility(vec3 p){
    if (uHasShadow < 0.5) return 1.0;
    vec4 c = uShadowMat * vec4(p, 1.0);
    c.xyz /= c.w;
    if (c.x <= 0.0 || c.x >= 1.0 || c.y <= 0.0 || c.y >= 1.0 || c.z >= 1.0) return 1.0;
    return texture(uShadow, vec3(c.xy, c.z - 0.0015));
  }

  void main(){
    float depth = texture2D(tDepth, vUv).x;
    vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec3 ro = uCamWorld[3].xyz;
    vec3 target = (uCamWorld * vec4(v.xyz / v.w, 1.0)).xyz;
    vec3 rd = normalize(target - ro);
    float len = min(length(target - ro), uCave > 0.5 ? 42.0 : 55.0);
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 5.588238, vec2(0.06711056, 0.00583715))));
    float T = 1.0, prev = 0.0;
    vec3 sum = vec3(0.0);
    // фаза Хеньи — Гринстейна: дымка вспыхивает, когда смотришь в сторону солнца
    const float G = 0.55;
    float phase = (1.0 - G * G) / pow(1.0 + G * G - 2.0 * G * dot(rd, uSunDir), 1.5);

    for (int i = 0; i < ${steps}; i++) {
      // шаги гуще у камеры
      float next = len * pow((float(i) + 1.0) / ${steps}.0, 1.6);
      float dt = next - prev;
      vec3 p = ro + rd * (prev + dt * jitter);
      prev = next;
      vec3 drift = vec3(uTime * 0.12, uTime * 0.04, uTime * 0.07);
      float n = noise(p * 0.45 + drift) * 0.65 + noise(p * 1.3 - drift * 2.0) * 0.35;
      vec3 light;
      float density;
      if (uCave > 0.5) {
        // туман стелется по полу и редеет к своду
        float h = p.y - (${UNDER_Y.toFixed(1)});
        density = uDensity * (0.25 + 1.5 * exp(-max(h, 0.0) * 0.55)) * (0.35 + 1.3 * n);
        vec3 glow = uAmbient;
        for (int k = 0; k < ${LIGHTS}; k++) {
          vec3 d = uLPos[k] - p;
          float d2 = dot(d, d), r = uLRange[k];
          float win = clamp(1.0 - d2 / (r * r), 0.0, 1.0);
          glow += uLColor[k] * win * win / (1.0 + d2 * 0.45);
        }
        light = glow * density;
        for (int k = 0; k < ${SHAFTS}; k++) {
          vec4 s = uShaft[k];
          float u = (p.y - s.y) / s.w;
          if (u < 0.0 || u > 1.0) continue;
          float radius = mix(1.45, 0.55, u);
          float fall = 1.0 - smoothstep(radius * 0.35, radius, length(p.xz - s.xz));
          if (fall <= 0.0) continue;
          float streak = 0.45 + 0.9 * noise(vec3(p.x * 3.2, p.y * 0.35 - uTime * 0.25, p.z * 3.2));
          light += vec3(1.0, 0.82, 0.5) * fall * streak * (0.04 + 0.1 * u);
        }
      } else {
        float h = max(p.y - uGround, 0.0);
        // у самой камеры чисто: дымка не должна «мылить» героя
        density = uDensity * (exp(-h * 0.32) * (0.3 + 1.4 * n) + 0.08) * smoothstep(1.5, 12.0, prev);
        light = (uSunColor * sunVisibility(p) * phase + uAmbient) * density;
      }
      sum += T * light * dt;
      T *= exp(-density * dt);
    }
    gl_FragColor = vec4(sum, T);
  }`;

const compositeFrag = `
  uniform sampler2D tColor, tFog, tDepth; uniform vec2 uTexel; uniform float uNear, uFar;
  varying vec2 vUv;
  float linear(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
  void main(){
    float z = linear(vUv);
    vec4 sum = vec4(0.0); float wsum = 0.0;
    for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
      vec2 uv = vUv + (vec2(float(x), float(y)) + 0.5) * uTexel;
      float w = exp(-abs(linear(uv) - z) / (0.06 * z + 0.05)) + 1e-4;
      sum += texture2D(tFog, uv) * w; wsum += w;
    }
    vec4 fog = sum / wsum;
    vec4 c = texture2D(tColor, vUv);
    gl_FragColor = vec4(c.rgb * fog.a + fog.rgb, 1.0);
  }`;

export class VolumetricPass extends Pass {
  private rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private march: THREE.ShaderMaterial;
  private comp: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();
  private sun: THREE.DirectionalLight | null = null;
  private order = CAVE_LIGHTS.map((l) => ({ l, d: 0 }));
  private ground = 0;

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private depth: THREE.DepthTexture, steps: number, private scale: number, private temporal = false, private input: THREE.Texture | null = null) {
    super();
    this.needsSwap = true;
    const shafts = BURROW_PORTALS.map((p) => {
      const { x, z } = p.bottom;
      return new THREE.Vector4(x, caveFloor(x, z), z, cavePlan(x, z).h + 0.4);
    });
    this.march = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: marchFrag(steps), depthTest: false, depthWrite: false,
      uniforms: {
        tDepth: { value: depth }, uShadow: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uShadowMat: { value: new THREE.Matrix4() }, uTime: { value: 0 }, uCave: { value: 0 }, uHasShadow: { value: 0 }, uGround: { value: 0 }, uDensity: { value: 0.01 }, uFrame: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uAmbient: { value: new THREE.Color() },
        uLPos: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector3()) },
        uLColor: { value: Array.from({ length: LIGHTS }, () => new THREE.Color()) },
        uLRange: { value: new Array(LIGHTS).fill(1) },
        uShaft: { value: shafts },
      },
    });
    this.comp = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: compositeFrag, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, tFog: { value: this.rt.texture }, tDepth: { value: depth }, uTexel: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 900 } },
    });
  }

  setSize(w: number, h: number) {
    const fw = Math.max(1, Math.floor(w * this.scale)), fh = Math.max(1, Math.floor(h * this.scale));
    this.rt.setSize(fw, fh);
    this.comp.uniforms.uTexel.value.set(1 / fw, 1 / fh);
  }

  private update() {
    const u = this.march.uniforms;
    const cam = this.camera;
    const cave = cam.position.y < -4.5;
    u.uInvProj.value.copy(cam.projectionMatrixInverse);
    u.uCamWorld.value.copy(cam.matrixWorld);
    u.uTime.value = performance.now() / 1000;
    u.uCave.value = cave ? 1 : 0;
    // с TAA шум лучей меняется каждый кадр и усредняется в гладкий туман
    if (this.temporal) u.uFrame.value = (u.uFrame.value + 1) % 16;
    this.comp.uniforms.uNear.value = cam.near;
    this.comp.uniforms.uFar.value = cam.far;

    if (cave) {
      u.uHasShadow.value = 0;
      u.uDensity.value = 0.017;
      u.uAmbient.value.setRGB(0.05, 0.045, 0.06);
      for (const o of this.order) o.d = Math.hypot(o.l.x - cam.position.x, o.l.z - cam.position.z) - o.l.dist * 0.5;
      this.order.sort((a, b) => a.d - b.d);
      const edge = this.order[LIGHTS]?.d ?? 1e9;
      for (let i = 0; i < LIGHTS; i++) {
        const { l, d } = this.order[i];
        u.uLPos.value[i].set(l.x, UNDER_Y + l.y, l.z);
        u.uLColor.value[i].set(l.color).multiplyScalar(l.intensity * 0.032 * THREE.MathUtils.clamp((edge - d) / 4, 0, 1));
        u.uLRange.value[i] = l.dist * 0.7;
      }
      return;
    }

    this.sun ??= this.scene.getObjectByName("sun") as THREE.DirectionalLight | null;
    // солнце пересоздаётся при смене качества
    if (this.sun && !this.sun.parent) this.sun = null;
    const sun = this.sun;
    const shadow = sun?.castShadow ? sun.shadow.map?.depthTexture ?? null : null;
    u.uShadow.value = shadow;
    u.uHasShadow.value = shadow ? 1 : 0;
    if (sun) {
      u.uShadowMat.value.copy(sun.shadow.matrix);
      u.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
    }
    const p = refs.player;
    const menu = useGame.getState().phase === "menu";
    const g = menu ? groundHeight(cam.position.x, cam.position.z) : groundHeight(p.x, p.z);
    this.ground += (g - this.ground) * 0.04;
    u.uGround.value = this.ground;
    // утром и вечером дымка гуще, в полдень почти прозрачна
    u.uDensity.value = 0.0032 * (1 + day.night * 0.9);
    u.uSunColor.value.copy(day.color).multiplyScalar(1.15 * day.light * (1 - day.night * 0.8));
    u.uAmbient.value.setRGB(0.14, 0.21, 0.28).multiplyScalar(1 - day.night * 0.85);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.update();
    this.quad.material = this.march;
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
    // На medium SceneAOPass не делает промежуточную copy: читаем его sceneRT напрямую.
    this.comp.uniforms.tColor.value = this.input ?? readBuffer.texture;
    this.quad.material = this.comp;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.rt.dispose(); this.march.dispose(); this.comp.dispose(); this.quad.dispose();
    void this.depth; // глубина принадлежит проходу сцены
  }
}

// GPU-частицы «ультра»: светлячки, листья, пыльца/пыль и капли.
// Рисуются отдельным проходом после TAA (слой FX_LAYER): не смазываются, мягко пересекаются
// с геометрией по глубине сцены и дают HDR-свечение в bloom. На остальных уровнях — прежние точки.
import { forwardRef, useEffect, useMemo, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { useGame, refs } from "../store";
import { day } from "../DaySky";
import { rng } from "../noise";

export const FX_LAYER = 1;
export type FxKind = "glow" | "leaf" | "mote" | "drop";

/** общие для всех частиц: заполняются проходом перед отрисовкой */
const shared = {
  uTime: { value: 0 }, uScale: { value: 500 }, uRes: { value: new THREE.Vector2(1, 1) },
  tDepth: { value: null as THREE.Texture | null }, uNear: { value: 0.1 }, uFar: { value: 900 },
  uSunLight: { value: new THREE.Color(1, 1, 1) }, uNight: { value: 0 },
};

const DEFINE: Record<FxKind, string> = { glow: "GLOW", leaf: "LEAF", mote: "MOTE", drop: "DROP" };

const vert = `
uniform float uTime, uScale, uSize, uNear;
uniform vec3 uCenter, uWrap;
varying float vSeed, vDepth, vFade;
varying vec3 vColor;
float h(float n){ return fract(sin(n * 91.3458 + 1.37) * 47453.5453); }
void main(){
  float id = float(gl_VertexID);
  vSeed = h(id);
  vec3 p = position;
#ifdef GLOW
  // у каждого светлячка своя петля
  float s = 0.35 + h(id + 7.0) * 0.6;
  p += vec3(sin(uTime * s + id), sin(uTime * s * 1.7 + id * 2.3) * 0.45, cos(uTime * s * 0.8 + id * 1.7)) * 0.65;
#endif
#ifdef MOTE
  p += vec3(sin(uTime * 0.31 + id), sin(uTime * 0.23 + id * 1.9), cos(uTime * 0.27 + id * 0.7)) * 0.3;
  // облако пылинок вокруг героя: частицы переносятся через край коробки
  if (uWrap.x > 0.0) p = uCenter + mod(p - uCenter + uWrap * 0.5, uWrap) - uWrap * 0.5;
#endif
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
  float size = uSize * (0.65 + 0.7 * h(id + 3.0));
#ifdef GLOW
  size *= 2.4; // место под ореол
#endif
  float px = size * uScale / max(vDepth, 0.1);
  // меньше 1.5 пикселя не рисуем — вместо этого гасим, чтобы не мерцало
  vFade = clamp(px / 1.5, 0.0, 1.0) * smoothstep(0.25, 1.4, vDepth);
  gl_PointSize = clamp(px, 1.5, 256.0);
#ifdef USE_COLOR
  vColor = color;
#else
  vColor = vec3(1.0);
#endif
}`;

const frag = `
uniform float uTime, uNear, uFar, uOpacity, uNight;
uniform vec3 uColor, uSunLight, fogColor;
uniform float fogNear, fogFar;
uniform sampler2D tDepth;
uniform vec2 uRes;
varying float vSeed, vDepth, vFade;
varying vec3 vColor;
void main(){
  float z = texture2D(tDepth, gl_FragCoord.xy / uRes).x * 2.0 - 1.0;
  float scene = 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
  float soft = clamp((scene - vDepth) / 0.12, 0.0, 1.0);
  if (soft <= 0.0) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  p.y = -p.y;
  float r = length(p);
  vec3 col = uColor * vColor;
  float a = 0.0;
#ifdef GLOW
  float pulse = pow(0.5 + 0.5 * sin(uTime * (1.1 + vSeed * 1.8) + vSeed * 40.0), 2.0);
  float core = exp(-r * r * 45.0), halo = exp(-r * r * 5.0) * 0.22 * smoothstep(1.0, 0.7, r);
  col = mix(col, vec3(1.0, 0.97, 0.85), core * 0.6) * (3.0 + 6.0 * core) * (0.45 + uNight);
  a = (core + halo) * (0.2 + 0.8 * pulse);
#endif
#ifdef LEAF
  float ang = vSeed * 6.283 + uTime * (vSeed - 0.5) * 3.0 + sin(uTime * 1.3 + vSeed * 20.0);
  vec2 q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p;
  float flip = cos(uTime * (1.2 + vSeed * 2.0) + vSeed * 9.0); // лист переворачивается в полёте
  q.x /= max(abs(flip), 0.22);
  float width = 0.46 * (1.0 - q.y * q.y) * (1.0 - 0.2 * q.y);
  float aa = fwidth(q.x) + 1e-3;
  a = smoothstep(-aa, aa, width - abs(q.x)) * step(abs(q.y), 0.96);
  float vein = 1.0 - smoothstep(0.0, 0.07, abs(q.x));
  float side = smoothstep(0.0, 0.5, abs(fract(q.y * 3.0 - abs(q.x) * 3.0) - 0.5));
  col *= (0.75 + 0.35 * vSeed) * (0.85 + 0.15 * side + vein * 0.35) * (flip > 0.0 ? 1.0 : 0.65);
  col *= uSunLight * (0.55 + 0.6 * abs(flip));
#endif
#ifdef MOTE
  float glint = 0.55 + 0.45 * sin(uTime * (0.8 + vSeed * 2.0) + vSeed * 50.0);
  a = exp(-r * r * 4.0) * smoothstep(1.0, 0.6, r) * glint;
  col *= uSunLight * 1.9;
#endif
#ifdef DROP
  float aa = fwidth(r) + 1e-3;
  a = 1.0 - smoothstep(0.75 - aa, 0.75 + aa, r);
  float spec = exp(-dot(p - vec2(-0.25, 0.3), p - vec2(-0.25, 0.3)) * 22.0);
  col = col * (0.6 + 0.5 * r) + vec3(3.0) * spec;
#endif
  a *= uOpacity * soft * vFade;
  float fog = smoothstep(fogNear, fogFar, vDepth);
#if defined(GLOW) || defined(MOTE)
  a *= 1.0 - fog;
#else
  col = mix(col, fogColor, fog);
#endif
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

interface FxProps {
  kind: FxKind;
  size: number;
  color?: string;
  opacity?: number;
  vertexColors?: boolean;
  /** коробка, в которой частицы следуют за героем (только пылинки) */
  wrap?: [number, number, number];
}

function makeMaterial({ kind, size, color = "#ffffff", opacity = 1, vertexColors = false, wrap }: FxProps) {
  const m = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, defines: { [DEFINE[kind]]: "" },
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uSize: { value: size }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity },
      uCenter: { value: new THREE.Vector3() }, uWrap: { value: new THREE.Vector3(...(wrap ?? [0, 0, 0])) },
    },
    fog: true, transparent: true, depthWrite: false, depthTest: false, vertexColors,
    blending: kind === "glow" || kind === "mote" ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  Object.assign(m.uniforms, shared);
  return m;
}

type PointsProps = FxProps & { children: ReactNode; fallback: ReactNode; frustumCulled?: boolean; userData?: Record<string, unknown> };

/** <points>, который на «ультра» рисуется шейдером выше, а иначе — переданным fallback-материалом */
export const FxPoints = forwardRef<THREE.Points, PointsProps>(function FxPoints(
  { kind, size, color, opacity, vertexColors, wrap, children, fallback, frustumCulled, userData }, ref,
) {
  const ultra = useGame((s) => s.graphics === "ultra");
  const material = useMemo(
    () => (ultra ? makeMaterial({ kind, size, color, opacity, vertexColors, wrap }) : null),
    [ultra, kind, size, color, opacity, vertexColors], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => () => material?.dispose(), [material]);
  return (
    <points ref={ref} layers={ultra ? FX_LAYER : 0} frustumCulled={frustumCulled ?? !ultra} userData={userData}>
      {children}
      {material ? <primitive object={material} attach="material" /> : fallback}
    </points>
  );
});

/** золотистые пылинки в солнечном воздухе вокруг героя — только «ультра», на поверхности */
export function SunMotes({ count = 1600 }: { count?: number }) {
  const ultra = useGame((s) => s.graphics === "ultra");
  const pos = useMemo(() => {
    const r = rng(314);
    return new Float32Array(Array.from({ length: count * 3 }, (_, i) => (i % 3 === 1 ? r() * 7 : r() * 26)));
  }, [count]);
  const material = useMemo(() => makeMaterial({ kind: "mote", size: 0.035, color: "#ffe9b0", opacity: 0.5, wrap: [26, 7, 26] }), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    const p = refs.player;
    material.uniforms.uCenter.value.set(p.x, p.y + 2.5, p.z);
  });
  if (!ultra) return null;
  return (
    <points layers={FX_LAYER} frustumCulled={false} material={material}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
    </points>
  );
}

/** проход композера: рисует слой частиц поверх уже сглаженного кадра */
export class ParticlePass extends Pass {
  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, depth: THREE.DepthTexture) {
    super();
    this.needsSwap = false;
    shared.tDepth.value = depth;
  }

  setSize(w: number, h: number) {
    shared.uRes.value.set(w, h);
    shared.uScale.value = h * 0.5;
  }

  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    shared.uTime.value = performance.now() / 1000;
    shared.uNear.value = this.camera.near;
    shared.uFar.value = this.camera.far;
    shared.uNight.value = day.night;
    const under = this.camera.position.y < -4.5;
    if (under) shared.uSunLight.value.setRGB(0.75, 0.62, 0.48);
    else shared.uSunLight.value.copy(day.color).multiplyScalar(0.25 + day.light * 0.95);

    const mask = this.camera.layers.mask, autoClear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
    this.camera.layers.set(FX_LAYER);
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.renderToScreen ? null : read);
    renderer.render(this.scene, this.camera);
    this.camera.layers.mask = mask;
    renderer.autoClear = autoClear;
    renderer.shadowMap.autoUpdate = shadows;
  }
}

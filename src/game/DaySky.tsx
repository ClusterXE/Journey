// Живое небо: смена дня и ночи, солнце, луна, звёзды и плывущие облака
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SUN_DIR, FOG_COLOR } from "./gfx/env";
import { CLOUD_GLSL, cloud as weather } from "./gfx/clouds";

export const DAY_LENGTH = 480; // секунд на сутки
export const day = { light: 1, night: 0, color: new THREE.Color("#ffe9c8") };
const u = {
  uCloud: { value: weather }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) },
  uTop: { value: new THREE.Color() }, uHor: { value: FOG_COLOR }, uNight: { value: 0 },
};
const C = (h: string) => new THREE.Color(h);
const P = { nightTop: C("#040919"), nightHor: C("#1b2842"), dayTop: C("#3f7fc8"), dayHor: C("#a9c3c9"), duskTop: C("#4a4a86"), duskHor: C("#e79a66"), sun: C("#ffe9c8") };
const sun = new THREE.Vector3();

/** 0 — полночь, 0.25 — рассвет, 0.5 — полдень; игра начинается утром */
export function updateDay(seconds: number) {
  const t = (0.34 + seconds / DAY_LENGTH) % 1;
  const a = (t - 0.25) * Math.PI * 2;
  sun.set(Math.cos(a) * 0.75, Math.sin(a), -0.35).normalize();
  const up = THREE.MathUtils.smoothstep(sun.y, -0.15, 0.3);
  const dusk = Math.max(0, 1 - Math.abs(sun.y) / 0.35);
  u.uTime.value = seconds;
  u.uSun.value.copy(sun);
  u.uNight.value = day.night = 1 - up;
  u.uTop.value.copy(P.nightTop).lerp(P.dayTop, up).lerp(P.duskTop, dusk * 0.6);
  FOG_COLOR.copy(P.nightHor).lerp(P.dayHor, up).lerp(P.duskHor, dusk * 0.8);
  // ночью светит луна
  SUN_DIR.copy(sun);
  if (sun.y < 0) SUN_DIR.negate();
  SUN_DIR.y = Math.max(SUN_DIR.y, 0.18);
  SUN_DIR.normalize();
  day.light = sun.y < 0 ? 0.22 * Math.min(1, -sun.y * 6) : Math.min(1, sun.y * 3);
  if (sun.y < 0) day.color.set("#9db8ff");
  else day.color.set("#ff9a55").lerp(P.sun, Math.min(1, sun.y * 2.5));
}

const vert = `varying vec3 vDir;
void main(){ vDir = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }`;
const frag = `${CLOUD_GLSL}
uniform float uTime, uNight; uniform vec3 uSun, uTop, uHor; varying vec3 vDir;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.0), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for(int i=0;i<5;i++){ s += a*n(p); p *= 2.03; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.0), s = max(dot(d, uSun), 0.0), m = max(dot(d, -uSun), 0.0);
  vec3 col = mix(uHor, uTop, pow(y, 0.55));
  col += vec3(1.0, 0.6, 0.3) * pow(s, 12.0) * 0.3 * (1.0 - uNight) + vec3(4.0, 3.2, 2.0) * smoothstep(0.9993, 0.9996, s);
  col += vec3(0.9, 0.95, 1.1) * smoothstep(0.99955, 0.9997, m) * uNight + vec3(0.15, 0.2, 0.35) * pow(m, 40.0) * uNight;
  vec3 cell = floor(d * 220.0);
  float star = step(0.9975, h(cell.xy + cell.z * 17.0));
  col += star * uNight * y * (0.6 + 0.4 * sin(uTime * 2.0 + cell.x));
  // луч из камеры до облачного слоя: те же облака, что отбрасывают тени
  vec2 q = cameraPosition.xz + d.xz / max(d.y, 0.04) * (120.0 - cameraPosition.y);
  float c = clDensity(q) * smoothstep(0.02, 0.2, d.y);
  // толща облака со стороны солнца темнее, тонкий край светится
  float thick = clDensity(q + uSun.xz * 9.0);
  vec3 lit = mix(uHor * 1.2 + vec3(0.35), uHor * 0.75, thick) + vec3(1.0, 0.75, 0.45) * pow(s, 8.0) * (1.0 - thick);
  vec3 cl = mix(lit, vec3(0.05, 0.07, 0.12) * (1.4 - thick), uNight);
  col = mix(col, cl, c * 0.92);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function DaySky() {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false }), []);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    ref.current.position.copy(camera.position);
    ref.current.visible = camera.position.y > -8;
  });
  return (
    <mesh ref={ref} material={mat} renderOrder={-10} frustumCulled={false} userData={{ noAO: true }}>
      <sphereGeometry args={[100, 32, 16]} />
    </mesh>
  );
}

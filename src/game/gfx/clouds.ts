// Динамические облака: одно поле плотности и для неба, и для теней на мире
import * as THREE from "three";

/** [время, облачность 0..1, смещение тени по x, по z]; общий массив для всех материалов */
export const cloud = new Float32Array(4);

export const CLOUD_GLSL = `
uniform vec4 uCloud;
float clHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float clNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(clHash(i), clHash(i+vec2(1,0)), f.x), mix(clHash(i+vec2(0,1)), clHash(i+1.0), f.x), f.y); }
float clFbm(vec2 p){ return 0.55*clNoise(p) + 0.28*clNoise(p*2.03) + 0.17*clNoise(p*4.11); }
/** плотность облака над точкой q на высоте облачного слоя */
float clDensity(vec2 q){
  vec2 p = q * 0.02 + uCloud.x * vec2(0.06, 0.022);
  float lo = 0.74 - uCloud.y * 0.5;
  return smoothstep(lo, lo + 0.22, clFbm(p + clFbm(p * 1.7 - uCloud.x * 0.01) * 0.8));
}
`;

// тень облаков добавляется во все освещаемые материалы: множитель к прямому солнцу
const C = THREE.ShaderChunk;
C.lights_pars_begin += CLOUD_GLSL + `
float clShade(){
  if (uCloud.y <= 0.0) return 1.0;
  vec3 w = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;
  return 1.0 - 0.72 * clDensity(w.xz + uCloud.zw * (120.0 - w.y));
}
`;
C.lights_fragment_begin = C.lights_fragment_begin.replace(
  "getDirectionalLightInfo( directionalLight, directLight );",
  "getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= clShade();",
);
for (const k of ["standard", "physical", "lambert", "phong"] as const) THREE.ShaderLib[k].uniforms.uCloud = { value: cloud };

/** обновить погоду; возвращает общую облачность (для приглушения рассеянного света) */
export function updateClouds(t: number, sun: THREE.Vector3, under: boolean) {
  const cover = 0.5 + 0.28 * Math.sin(t / 55) + 0.12 * Math.sin(t / 23 + 2);
  cloud[0] = t;
  cloud[1] = under ? 0 : cover;
  cloud[2] = sun.x / Math.max(sun.y, 0.25);
  cloud[3] = sun.z / Math.max(sun.y, 0.25);
  return under ? 0 : cover;
}

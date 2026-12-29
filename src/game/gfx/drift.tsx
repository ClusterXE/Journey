// Листопад и светлячки вокруг героя: вся анимация в вершинном шейдере
import * as THREE from "three";
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { refs } from "../store";
import { rng } from "../noise";

const vert = `
uniform float uTime, uScale, uGlow; uniform vec3 uCenter; varying float vSeed;
void main(){
  vSeed = fract(position.x * 7.31 + position.z * 3.17);
  float t = uTime * (0.6 + vSeed);
  vec3 box = vec3(30.0, mix(9.0, 3.0, uGlow), 30.0);
  vec3 p = position * box + vec3(sin(t * 0.9 + vSeed * 40.0) + t * 0.35, mix(-t * 0.55, sin(t) * 0.4, uGlow), cos(t * 0.7 + vSeed * 20.0));
  p = mod(p - uCenter + box * 0.5, box) - box * 0.5 + uCenter;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(mix(0.11, 0.09, uGlow) * uScale / -mv.z, 40.0);
}`;
const frag = `
uniform float uTime, uGlow; varying float vSeed;
void main(){
  vec2 q = gl_PointCoord - 0.5;
  if (uGlow > 0.5) {
    float a = smoothstep(0.5, 0.0, length(q)) * (0.5 + 0.5 * sin(uTime * 2.0 + vSeed * 60.0));
    gl_FragColor = vec4(vec3(2.4, 2.6, 0.9), a);
  } else {
    float an = uTime * (1.0 + vSeed * 2.0) + vSeed * 30.0;
    q = mat2(cos(an), -sin(an), sin(an), cos(an)) * q;
    q.y *= 2.2 + sin(an * 1.7);
    if (length(q) > 0.45) discard;
    gl_FragColor = vec4(mix(vec3(0.35, 0.09, 0.01), vec3(0.55, 0.36, 0.04), vSeed), 1.0);
  }
}`;

function Swarm({ count, glow }: { count: number; glow: boolean }) {
  const { pos, mat } = useMemo(() => {
    const r = rng(glow ? 91 : 57);
    return {
      pos: new Float32Array(Array.from({ length: count * 3 }, () => r())),
      mat: new THREE.ShaderMaterial({
        vertexShader: vert, fragmentShader: frag, transparent: glow, depthWrite: !glow,
        blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { uTime: { value: 0 }, uScale: { value: 500 }, uGlow: { value: glow ? 1 : 0 }, uCenter: { value: new THREE.Vector3() } },
      }),
    };
  }, [count, glow]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((st) => {
    const p = refs.player;
    mat.uniforms.uTime.value = st.clock.elapsedTime;
    mat.uniforms.uScale.value = st.gl.domElement.height * 0.5;
    mat.uniforms.uCenter.value.set(p.x, p.y + (glow ? 1.2 : 3.5), p.z);
  });
  return (
    <points key={count} frustumCulled={false} material={mat}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
    </points>
  );
}

export function Drift({ graphics }: { graphics: string }) {
  const n = graphics === "low" ? 80 : graphics === "medium" ? 180 : 360;
  return (<><Swarm count={n} glow={false} /><Swarm count={n >> 1} glow /></>);
}

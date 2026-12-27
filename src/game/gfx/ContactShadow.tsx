// Мягкая контактная тень под Пипом: «приземляет» его и помогает целиться в прыжке
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { refs } from "../store";
import { groundHeight } from "../world";

export function ContactShadow() {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    uniforms: { uA: { value: 0.5 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float uA; varying vec2 vUv; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, uA * smoothstep(0.5, 0.05, length(vUv - 0.5))); }",
  }), []);
  useFrame(() => {
    const m = ref.current, p = refs.player;
    if (!m) return;
    const g = groundHeight(p.x, p.z), h = p.y - g;
    m.visible = !p.underground && h > -0.3 && h < 4; // на полках и в норах работает обычная тень
    m.position.set(p.x, g + 0.04, p.z);
    mat.uniforms.uA.value = 0.55 * Math.max(0, 1 - h / 4);
  });
  return (
    <mesh ref={ref} material={mat} rotation={[-Math.PI / 2, 0, 0]} userData={{ noAO: true }}>
      <planeGeometry args={[1.5, 1.5]} />
    </mesh>
  );
}

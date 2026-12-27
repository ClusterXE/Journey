// Единое усиление материалов сцены (и леса, и грота): рельефные нормали и фактура,
// ветер во всех растениях и отклик на прикосновение героя
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { detailTexture } from "./materials";
import { refs } from "../store";

const shared = { uTime: { value: 0 }, uPip: { value: new THREE.Vector4() }, uNoise: { value: null as THREE.Texture | null } };
const seen = new WeakSet<THREE.Material>();

function enhance(m: THREE.MeshStandardMaterial, plant: boolean) {
  seen.add(m);
  const orig = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function (sh, r) {
    orig.call(this, sh, r);
    Object.assign(sh.uniforms, { uEnTime: shared.uTime, uPip: shared.uPip, uEnNoise: shared.uNoise });
    const world = `mat4 enM = modelMatrix;
      #ifdef USE_INSTANCING
        enM = modelMatrix * instanceMatrix;
      #endif`;
    const sway = plant ? `{
        vec3 w = (enM * vec4(transformed, 1.0)).xyz;
        float bend = clamp(transformed.y * 1.4, 0.0, 1.0);
        #ifdef USE_INSTANCING
          bend = max(bend, clamp((w.y - (enM * vec4(0.0, 0.0, 0.0, 1.0)).y) * 1.3, 0.0, 1.0));
        #endif
        float ph = w.x * 0.6 + w.z * 0.45;
        vec3 off = vec3(sin(uEnTime * 1.7 + ph) * 0.07 + sin(uEnTime * 4.3 + ph * 3.0) * 0.02, 0.0, cos(uEnTime * 1.3 + ph) * 0.05);
        vec2 away = w.xz - uPip.xz;
        float d = length(away);
        float push = smoothstep(1.3, 0.2, d) * smoothstep(1.6, 0.4, abs(w.y - uPip.y - 0.4));
        off.xz += away / max(d, 0.05) * push * (0.55 + 0.15 * sin(uEnTime * 18.0) * uPip.w);
        off.y -= push * 0.2;
        off *= bend;
        mat3 a = mat3(enM);
        transformed += vec3(dot(off, a[0]) / max(dot(a[0], a[0]), 1e-4), dot(off, a[1]) / max(dot(a[1], a[1]), 1e-4), dot(off, a[2]) / max(dot(a[2], a[2]), 1e-4));
      }` : "";
    sh.vertexShader = "uniform float uEnTime; uniform vec4 uPip; varying vec3 vEnW;\n" + sh.vertexShader.replace(
      "#include <project_vertex>", `{ ${world}\n ${sway}\n vEnW = (enM * vec4(transformed, 1.0)).xyz; }\n#include <project_vertex>`);
    // трипланарная фактура: прожилки у листьев, борозды и поры у коры и камня
    const f = plant ? "vec3(3.0, 1.2, 3.0)" : "vec3(2.2, 0.55, 2.2)";
    if (this instanceof THREE.MeshStandardMaterial && this.map) return; // у текстурированных листьев свой рисунок
    sh.fragmentShader = `uniform sampler2D uEnNoise; varying vec3 vEnW; float enH;
      float enTri(vec3 p){ return (texture2D(uEnNoise, p.xy).g + texture2D(uEnNoise, p.zy).b + texture2D(uEnNoise, p.xz).r) / 3.0; }\n` +
      sh.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>
          { vec3 q = vEnW * ${f};
            float a = enTri(q * 0.35), b = enTri(q * 1.7);
            float ridge = 1.0 - abs(a * 2.0 - 1.0);
            enH = ridge * ${plant ? "0.012" : "0.06"} + b * ${plant ? "0.008" : "0.022"};
            diffuseColor.rgb *= 0.68 + a * 0.4 + b * 0.3 - ${plant ? "0.04" : "0.12"} * ridge;
          }`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
            vec3 r1 = cross(py, normal), r2 = cross(normal, px);
            float det = dot(px, r1);
            normal = normalize(abs(det) * normal - sign(det) * (dFdx(enH) * r1 + dFdy(enH) * r2));
          }`);
  };
  m.customProgramCacheKey = () => `${key}-en${plant ? "p" : "s"}${m.map ? "m" : ""}`;
  m.needsUpdate = true;
}

export function Enhance({ graphics }: { graphics: string }) {
  const at = useRef(0);
  useFrame((st) => {
    const p = refs.player;
    shared.uTime.value = st.clock.elapsedTime;
    shared.uPip.value.set(p.x, p.y, p.z, Math.min(1, Math.hypot(p.vx, p.vz) / 3));
    if (graphics === "low" || st.clock.elapsedTime < at.current) return;
    at.current = st.clock.elapsedTime + 2;
    shared.uNoise.value ??= detailTexture();
    st.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
      for (let q = o.parent; q; q = q.parent) if ((q as THREE.Bone).isBone) return; // части персонажей не трогаем
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (!m.isMeshStandardMaterial || m.transparent || (seen.has(m) || m.userData.pom) || /rj-(terrain|cave)/.test(m.customProgramCacheKey())) return;
      enhance(m, m.userData.plant || (m.side === THREE.DoubleSide && m.vertexColors));
    });
  });
  return null;
}

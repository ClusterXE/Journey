// Растения из моделей: просвет против солнца и (для травы) освещение «сверху» с обеих сторон
import * as THREE from "three";
import { SUN_DIR } from "./env";

export const backLight = { uBackDir: { value: SUN_DIR }, uBackColor: { value: new THREE.Color() } };
const done = new WeakSet<THREE.Material>();

export function foliage(m: THREE.MeshStandardMaterial, upLit: boolean) {
  if (done.has(m)) return;
  done.add(m);
  if (m.name.includes("grass_medium_01")) m.color.setRGB(2.1, 2.5, 1.6); // исходный скан слишком тёмный
  m.onBeforeCompile = function (sh, renderer) {
    THREE.MeshStandardMaterial.prototype.onBeforeCompile.call(this, sh, renderer); // сохраняем DDGI
    Object.assign(sh.uniforms, backLight);
    if (upLit)
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(mix((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, normal * faceDirection, 0.25));");
    sh.fragmentShader = "uniform vec3 uBackDir, uBackColor;\n" + sh.fragmentShader.replace("#include <opaque_fragment>", `
      {
        float toSun = max(dot(normalize(-vViewPosition), normalize((viewMatrix * vec4(uBackDir, 0.0)).xyz)), 0.0);
        outgoingLight += diffuseColor.rgb * uBackColor * 0.16; // рассеянный свет внутри куста
        outgoingLight += diffuseColor.rgb * vec3(0.9, 1.15, 0.45) * uBackColor * (0.08 + 0.9 * pow(toSun, 4.0));
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `foliage-${upLit}`;
}

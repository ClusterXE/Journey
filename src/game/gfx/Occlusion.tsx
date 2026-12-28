// Обзор на героя, как в The Witcher 3: всё, что оказалось между камерой и Пипом (трава, кусты,
// кроны, стволы), растворяется дизерингом. Тени и коллизии при этом не меняются.
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { refs, useGame } from "../store";
import { stage } from "../cine";

const uniforms = {
  uOccOn: { value: 0 },
  uOccP: { value: new THREE.Vector3(0, 0, -5) }, // центр героя в пространстве камеры
  uOccFeet: { value: new THREE.Vector3() },
  uOccUp: { value: new THREE.Vector3(0, 1, 0) },
  uOccMargin: { value: 0.55 },
  uOccFrame: { value: 0 },
};

const FADE = `void main() {
  if (uOccOn > 0.5) {
    vec3 occP = -vViewPosition;
    float occDepth = vViewPosition.z;
    float occKeep = smoothstep(0.45, 1.7, occDepth); // прямо у объектива
    float occHero = -uOccP.z;
    // только то, что ближе героя и выше его лап (землю и опору под ним не трогаем)
    if (occDepth < occHero - uOccMargin && dot(occP - uOccFeet, uOccUp) > 0.12) {
      vec2 d = (occP.xy / occDepth - uOccP.xy / occHero) * occHero * vec2(1.1, 0.8);
      occKeep = min(occKeep, mix(0.08, 1.0, smoothstep(0.6, 1.35, length(d))));
    }
    if (occKeep < 0.999 && occKeep <= fract(52.9829189 * fract(dot(gl_FragCoord.xy + uOccFrame * 5.588238, vec2(0.06711056, 0.00583715))))) discard;
  }`;

const patched = new WeakSet<THREE.Material>();

function patch(m: THREE.Material) {
  patched.add(m);
  const orig = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function (sh, renderer) {
    orig.call(this, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = "uniform float uOccOn, uOccMargin, uOccFrame; uniform vec3 uOccP, uOccFeet, uOccUp;\n" + sh.fragmentShader.replace("void main() {", FADE);
  };
  m.customProgramCacheKey = () => `${key}-occ`;
  m.needsUpdate = true;
}

const hero = new THREE.Vector3();

export function Occlusion() {
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const next = useRef(0);

  // униформы считаются для той камеры, которой сейчас рисуют: отражения и зонды не затрагиваются
  useEffect(() => {
    const prev = scene.onBeforeRender;
    scene.onBeforeRender = (_r, _s, cam) => {
      const g = useGame.getState();
      const on = cam === camera && g.phase !== "menu" && !(refs.player.crawl && refs.player.actT <= 0 && refs.caveHidden); // в лазах растворять нечего: иначе видно сквозь стены
      uniforms.uOccOn.value = on ? 1 : 0;
      if (!on) return;
      // с TAA узор растворения меняется по кадрам и выглядит настоящей полупрозрачностью
      uniforms.uOccFrame.value = g.graphics === "ultra" ? (uniforms.uOccFrame.value + 1) % 16 : 0;
      const p = refs.player;
      // в разговоре открываем обзор на того, на кого смотрит камера
      if (g.dialogue && stage.key) hero.copy(stage.look);
      else hero.set(p.x, p.y + 0.65, p.z);
      const view = (cam as THREE.Camera).matrixWorldInverse;
      uniforms.uOccP.value.copy(hero).applyMatrix4(view);
      uniforms.uOccFeet.value.set(hero.x, hero.y - 0.65, hero.z).applyMatrix4(view);
      uniforms.uOccUp.value.set(0, 1, 0).transformDirection(view);
      uniforms.uOccMargin.value = p.climb ? 1.1 : 0.55; // на стене не растворяем сам валун
    };
    return () => { scene.onBeforeRender = prev; };
  }, [scene, camera]);

  useFrame(({ clock }) => {
    if (clock.elapsedTime < next.current) return;
    next.current = clock.elapsedTime + 0.5; // модели догружаются позже
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
      for (let q: THREE.Object3D | null = o; q; q = q.parent)
        if ((q as THREE.Bone).isBone || q.userData.noFade) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (!m.isMeshStandardMaterial || m.transparent || patched.has(m) || /rj-(terrain|cave)/.test(m.customProgramCacheKey())) return;
      patch(m);
    });
  });
  return null;
}

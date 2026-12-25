// HDRI-небо (Poly Haven, «Kloofendal 48d Partly Cloudy», CC0): фон, отражения, IBL и небо для DDGI.
import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import skyUrl from "../../assets/sky.hdr?url";

/** направление на солнце совпадает с солнцем на HDRI (карта заранее повёрнута) */
export const SUN_DIR = new THREE.Vector3(0.553, 0.743, -0.377).normalize();
export const SUN_COLOR = "#ffe9c8";
export const SUN_INTENSITY = 3.1;
export const FOG_COLOR = new THREE.Color("#8fa6ae");

export const env = { sky: null as THREE.Texture | null };

export function SkyEnvironment() {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    let alive = true;
    const apply = (tex: THREE.Texture) => {
      scene.environment = tex;
      scene.background = tex;
      invalidate();
    };
    if (env.sky) apply(env.sky);
    else
      new HDRLoader().load(skyUrl, (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        env.sky = tex;
        if (alive) apply(tex);
      });
    return () => {
      alive = false;
      scene.environment = null;
      scene.background = null;
    };
  }, [scene, invalidate]);

  return null;
}

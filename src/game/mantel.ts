// Растения из атласа манжетки: каждый куст собран из отдельных побегов
import * as THREE from "three";
import { foliage } from "./gfx/foliageLight";

export function mantelVariants(map: THREE.Texture) {
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8 });
  foliage(mat, true);
  mat.name = "mantel";
  mat.userData.plant = true;
  return [0, 1, 2, 3].map((v) => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i < 7; i++) {
      const g = new THREE.PlaneGeometry(0.5, 1).translate(0, 0.5, 0);
      const cell = (v * 2 + i) % 8, u = g.attributes.uv;
      // атлас 4×2, без переворота по вертикали (flipY включён у TextureLoader)
      for (let k = 0; k < u.count; k++) u.setXY(k, ((cell % 4) + 0.2 + u.getX(k) * 0.6) / 4, (cell < 4 ? 0.5 : 0) + u.getY(k) * 0.5);
      g.scale(1, 0.65 + ((i * 7 + v) % 5) * 0.09, 1).rotateX(0.2 + (i % 3) * 0.22).rotateY(i * 0.9 + v);
      const base = pos.length / 3;
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      uv.push(...u.array);
      idx.push(...Array.from(g.index!.array, (n) => n + base));
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeBoundingBox();
    return { parts: [{ geo, mat }], h: geo.boundingBox!.max.y, r: 0.5 };
  });
}

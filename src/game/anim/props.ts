// Предметы в лапах Пипа. Живут в пространстве модели и двигаются вместе с позой.
import * as THREE from "three";

const mat = (color: string, roughness = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0]) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...pos);
  o.rotation.set(...rot);
  o.castShadow = true;
  parent.add(o);
  return o;
}

export const ROD_LENGTH = 1.25;

export function createProps() {
  const root = new THREE.Group();
  const wood = mat("#8a6a3c"), dark = mat("#5a4028"), iron = mat("#8b8f96", 0.4, { metalness: 0.7 });
  const group = () => { const g = new THREE.Group(); g.visible = false; root.add(g); return g; };
  const cyl = (top: number, bottom: number, h: number) => new THREE.CylinderGeometry(top, bottom, h, 7);

  // рукоять у всех инструментов смотрит по +y из лапы
  const rod = group();
  mesh(rod, cyl(0.007, 0.018, ROD_LENGTH), wood, [0, ROD_LENGTH / 2 - 0.1, 0]);

  const pick = group();
  mesh(pick, cyl(0.018, 0.022, 0.46), wood, [0, 0.14, 0]);
  mesh(pick, new THREE.ConeGeometry(0.035, 0.2, 6), iron, [0, 0.36, 0.09], [Math.PI / 2, 0, 0]);
  mesh(pick, new THREE.ConeGeometry(0.035, 0.14, 6), iron, [0, 0.36, -0.07], [-Math.PI / 2, 0, 0]);

  const knife = group();
  mesh(knife, cyl(0.018, 0.018, 0.09), dark, [0, 0.01, 0]);
  mesh(knife, new THREE.ConeGeometry(0.028, 0.17, 4), iron, [0, 0.13, 0]);

  const net = group();
  mesh(net, cyl(0.014, 0.018, 0.5), wood, [0, 0.16, 0]);
  mesh(net, new THREE.TorusGeometry(0.13, 0.012, 6, 20), dark, [0, 0.52, 0]);
  mesh(net, new THREE.ConeGeometry(0.13, 0.24, 16, 1, true), new THREE.MeshBasicMaterial({ color: "#e8f6ff", wireframe: true, transparent: true, opacity: 0.45 }), [0, 0.52, -0.12], [-Math.PI / 2, 0, 0]);

  const berry = group();
  const skin = mat("#3d1f4a", 0.35);
  const ball = new THREE.SphereGeometry(0.032, 10, 8);
  for (let i = 0; i < 9; i++) mesh(berry, ball, skin, [Math.cos(i * 2.4) * 0.03, (i % 3) * 0.028 - 0.028, Math.sin(i * 2.4) * 0.03]);

  const match = group();
  mesh(match, cyl(0.008, 0.008, 0.2), mat("#c9a46a"), [0, 0.08, 0]);
  mesh(match, new THREE.SphereGeometry(0.02, 8, 6), mat("#b23a2c"), [0, 0.19, 0]);

  const crate = group();
  const planks = mat("#a27c4e"), edge = mat("#6f5133");
  mesh(crate, new THREE.BoxGeometry(0.4, 0.34, 0.3), planks);
  for (const y of [-0.13, 0.13]) mesh(crate, new THREE.BoxGeometry(0.43, 0.05, 0.33), edge, [0, y, 0]);
  mesh(crate, new THREE.BoxGeometry(0.045, 0.45, 0.02), edge, [0, 0, -0.16], [0, 0, 0.72]);
  /** лямки видны, только когда ящик уже за спиной */
  const straps = new THREE.Group();
  crate.add(straps);
  for (const x of [-0.11, 0.11]) mesh(straps, new THREE.TorusGeometry(0.2, 0.014, 6, 20, Math.PI), dark, [x, 0.01, 0.15], [0, -Math.PI / 2, -Math.PI / 2]);

  return {
    root, rod, pick, knife, net, berry, match, crate, straps,
    dispose: () => root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    }),
  };
}

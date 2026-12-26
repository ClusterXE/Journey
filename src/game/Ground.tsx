// Мелкий рельеф под лапами: камешки, опавшие листья, травинки и веточки вокруг героя
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { groundHeight, pathDistance, streamDistance } from "./world";
import { rng } from "./noise";
import { refs } from "./store";

const CELL = 4, R = 6;
interface Kind { geo: () => THREE.BufferGeometry; n: number; size: number; lift: number; colors: string[]; onPath: boolean; flat: boolean }
const KINDS: Kind[] = [
  { geo: () => new THREE.DodecahedronGeometry(1).scale(1, 0.55, 0.8), n: 14, size: 0.055, lift: 0.2, colors: ["#8a877c", "#6d665a", "#a59c88"], onPath: true, flat: false },
  { geo: () => new THREE.CircleGeometry(1, 7).scale(1, 0.55, 1).rotateX(-Math.PI / 2), n: 18, size: 0.13, lift: 0.12, colors: ["#8a5a24", "#b07a2c", "#6b4a22", "#7c7a2a"], onPath: true, flat: true },
  { geo: () => new THREE.ConeGeometry(0.12, 1, 3).translate(0, 0.5, 0), n: 60, size: 0.22, lift: 0, colors: ["#4f7a2a", "#6c9436", "#3d6324", "#8aa644"], onPath: false, flat: false },
  { geo: () => new THREE.CylinderGeometry(0.04, 0.07, 1.6, 5).rotateZ(Math.PI / 2), n: 3, size: 0.3, lift: 0.08, colors: ["#5a3f28", "#6f5238"], onPath: true, flat: true },
];

export function Ground({ graphics }: { graphics: string }) {
  const k = graphics === "low" ? 0.25 : graphics === "medium" ? 0.55 : 1;
  const cells = (2 * R + 1) ** 2;
  const meshes = useMemo(() => KINDS.map((t) => {
    const m = new THREE.InstancedMesh(t.geo(), new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), cells * Math.round(t.n * k));
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.userData.noAO = true;
    return m;
  }), [k, cells]);
  useEffect(() => () => meshes.forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }), [meshes]);
  const last = useRef("");
  useEffect(() => { last.current = ""; }, [meshes]);

  useFrame(() => {
    const px = Math.floor(refs.player.x / CELL), pz = Math.floor(refs.player.z / CELL);
    if (last.current === `${px},${pz}`) return;
    last.current = `${px},${pz}`;
    const o = new THREE.Object3D(), c = new THREE.Color();
    KINDS.forEach((t, ki) => {
      const m = meshes[ki], n = Math.round(t.n * k);
      let at = 0;
      for (let a = px - R; a <= px + R; a++)
        for (let b = pz - R; b <= pz + R; b++) {
          const rand = rng(Math.abs(a * 7349 + b * 9151 + ki * 331) + 1);
          for (let i = 0; i < n; i++) {
            const x = (a + rand()) * CELL, z = (b + rand()) * CELL;
            const hide = streamDistance(x, z) < 1.8 || (!t.onPath && pathDistance(x, z) < 1.1);
            const s = hide ? 0 : t.size * (0.5 + rand());
            o.position.set(x, groundHeight(x, z) + t.lift * s, z);
            o.rotation.set(t.flat ? (rand() - 0.5) * 0.3 : (rand() - 0.5) * 0.5, rand() * 6.28, (rand() - 0.5) * 0.3);
            o.scale.setScalar(s);
            o.updateMatrix();
            m.setMatrixAt(at, o.matrix);
            m.setColorAt(at++, c.set(t.colors[Math.floor(rand() * t.colors.length)]));
          }
        }
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  });
  return <group>{meshes.map((m) => <primitive key={m.uuid} object={m} />)}</group>;
}

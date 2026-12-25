// Рельеф: единая сетка без швов — плотная в игровой зоне и плавно разрежающаяся к горизонту.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { groundHeight, terrainSplat } from "./world";
import { terrainMaterial } from "./gfx/materials";

function axis(a: number, b: number, step: number, outer: number) {
  const inner: number[] = [];
  const n = Math.round((b - a) / step);
  for (let i = 0; i <= n; i++) inner.push(a + ((b - a) * i) / n);
  const grow = (from: number, dir: number) => {
    const out: number[] = [];
    let x = from, s = step;
    while (Math.abs(x - from) < outer) {
      s = Math.min(9, s * 1.13);
      x += dir * s;
      out.push(x);
    }
    return out;
  };
  return [...grow(a, -1).reverse(), ...inner, ...grow(b, 1)];
}

export function Terrain({ graphics }: { graphics: string }) {
  const step = graphics === "ultra" ? 0.55 : graphics === "high" ? 0.7 : graphics === "medium" ? 0.95 : 1.3;

  const geo = useMemo(() => {
    const xs = axis(-86, 86, step, 330);
    const zs = axis(-150, 98, step, 330);
    const nx = xs.length, nz = zs.length;
    const pos = new Float32Array(nx * nz * 3);
    const splat = new Float32Array(nx * nz * 4);
    const extra = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) pos.set([xs[i], groundHeight(xs[i], zs[j]), zs[j]], (j * nx + i) * 3);
    const index = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let k = 0;
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
        // диагональ вдоль меньшего перепада — ровные гребни без «пилы»
        if (Math.abs(pos[a * 3 + 1] - pos[d * 3 + 1]) < Math.abs(pos[b * 3 + 1] - pos[c * 3 + 1])) index.set([a, c, d, a, d, b], k);
        else index.set([a, c, b, b, c, d], k);
        k += 6;
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeVertexNormals();
    const nor = g.attributes.normal;
    for (let v = 0; v < nx * nz; v++) {
      const s = terrainSplat(pos[v * 3], pos[v * 3 + 2], pos[v * 3 + 1], 1 - nor.getY(v));
      splat.set([s.grass, s.dirt, s.rock, s.sand], v * 4);
      extra.set([s.snow, s.wet, s.litter], v * 3);
    }
    g.setAttribute("aSplat", new THREE.BufferAttribute(splat, 4));
    g.setAttribute("aExtra", new THREE.BufferAttribute(extra, 3));
    return g;
  }, [step]);

  const mat = useMemo(() => terrainMaterial(graphics !== "low"), [graphics]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);

  return <mesh geometry={geo} material={mat} receiveShadow />;
}

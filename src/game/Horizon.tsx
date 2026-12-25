// Бесконечный лес: тысячи деревьев низкой детализации за границей игровой зоны
// и кольца силуэтов до самого горизонта, растворяющиеся в дымке.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Scatter, type Place } from "./Flora";
import { part, mergeGeometries, rockGeometry } from "./gfx/geometry";
import { rng, fbm2, noise3 } from "./noise";
import { groundHeight, WORLD } from "./world";

function farPine() {
  const parts = [part(new THREE.CylinderGeometry(0.45, 0.8, 6, 7), "#3b2a1d", [0, 3, 0])];
  for (let i = 0; i < 4; i++) {
    const cone = new THREE.ConeGeometry(4.6 - i * 0.9, 6.2 - i * 0.6, 11, 3, true);
    cone.deleteAttribute("uv");
    const p = cone.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const k = 1 + (noise3(p.getX(v) * 1.7 + i, p.getY(v), p.getZ(v) * 1.7) - 0.5) * 0.55;
      p.setXYZ(v, p.getX(v) * k, p.getY(v), p.getZ(v) * k);
    }
    cone.computeVertexNormals();
    parts.push(part(cone, i % 2 ? "#1f3a20" : "#284726", [0, 7 + i * 2.9, 0]));
  }
  return mergeGeometries(parts);
}

function farOak() {
  const parts = [part(new THREE.CylinderGeometry(0.6, 1.05, 10, 7), "#46321f", [0, 5, 0])];
  const blob = rockGeometry(2, 2);
  const crowns: [number, number, number, number, string][] = [[0, 13, 0, 5, "#37561f"], [3, 11.5, 1, 3.4, "#2c4a1c"], [-3, 12, -1, 3.6, "#436524"], [0.5, 16, -0.5, 3.2, "#507429"]];
  for (const [x, y, z, r, c] of crowns) parts.push(part(blob, c, [x, y, z], [0, x, 0], [r, r * 1.05, r]));
  return mergeGeometries(parts);
}

/** силуэт леса на бесшовной полосе */
function treeline(seed: number, color: string) {
  const cv = document.createElement("canvas");
  cv.width = 2048; cv.height = 256;
  const c = cv.getContext("2d")!;
  const rand = rng(seed);
  c.fillStyle = color;
  c.fillRect(0, 190, 2048, 66);
  for (let i = 0; i < 520; i++) {
    const x = rand() * 2048, h = 45 + rand() * 120, w = 12 + rand() * 26, pine = rand() < 0.6;
    for (const ox of [-2048, 0, 2048]) {
      c.beginPath();
      if (pine) {
        for (let k = 0; k < 5; k++) {
          const top = 200 - h + (k * h) / 6, half = w * (0.25 + k * 0.2);
          c.moveTo(x + ox, top); c.lineTo(x + ox - half, top + h * 0.3); c.lineTo(x + ox + half, top + h * 0.3);
        }
      } else {
        for (let k = 0; k < 7; k++) {
          const px = x + ox + (rand() - 0.5) * w * 1.7, py = 200 - h * (0.3 + rand() * 0.55);
          c.moveTo(px + w * 0.8, py); c.arc(px, py, w * (0.45 + rand() * 0.4), 0, 7);
        }
        c.rect(x + ox - 3, 200 - h * 0.4, 6, h * 0.4);
      }
      c.fill();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** направление на город остаётся открытым */
const cityView = (x: number, z: number) => z < -78 && Math.abs(x) < 62 + Math.max(0, -112 - z) * 0.3;

export function Horizon({ graphics }: { graphics: string }) {
  const assets = useMemo(() => ({
    pine: farPine(),
    oak: farOak(),
    mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
  }), []);
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);

  const lists = useMemo(() => {
    const count = graphics === "low" ? 1400 : graphics === "medium" ? 2400 : graphics === "high" ? 3600 : 5200;
    const rand = rng(1999);
    const pine: Place[] = [], oak: Place[] = [];
    const b = WORLD.bounds;
    let n = 0, tries = 0;
    while (n < count && tries++ < count * 6) {
      // чаще у самой опушки — там важна плотность
      const d = 2 + Math.pow(rand(), 1.7) * 230;
      const per = rand() * 4;
      const side = Math.floor(per), u = per - side;
      const x0 = b.x0 - d, x1 = b.x1 + d, z0 = b.z0 - d, z1 = b.z1 + d;
      let x = side === 0 ? x0 : side === 1 ? x1 : x0 + (x1 - x0) * u;
      let z = side === 2 ? z0 : side === 3 ? z1 : z0 + (z1 - z0) * u;
      x += (rand() - 0.5) * 7; z += (rand() - 0.5) * 7;
      if (cityView(x, z)) continue;
      const h = groundHeight(x, z);
      if (h > 27) continue;
      const tint = rand() < 0.2 ? "#d8e6b0" : rand() < 0.5 ? "#c4d4c0" : "#ffffff";
      const p = { x, y: h - 0.5, z, ry: rand() * 6.28, s: 0.65 + rand() * 0.75 + fbm2(x * 0.05, z * 0.05) * 0.35, tint };
      (rand() < 0.55 || z < -40 ? pine : oak).push(p);
      n++;
    }
    return { pine, oak };
  }, [graphics]);

  const rings = useMemo(() => {
    return [
      { r: 300, h: 46, y: 2, tex: treeline(5, "#2b4426"), rep: 5 },
      { r: 370, h: 66, y: 4, tex: treeline(9, "#38503a"), rep: 6 },
    ].map((q) => {
      // разрыв на севере — вид на город
      const gap = 0.55;
      const g = new THREE.CylinderGeometry(q.r, q.r, q.h, 128, 1, true, Math.PI + gap / 2, Math.PI * 2 - gap);
      q.tex.repeat.set(q.rep, 1);
      const m = new THREE.MeshBasicMaterial({ map: q.tex, alphaTest: 0.5, side: THREE.BackSide, color: "#b9c6c4" });
      return { g, m, y: q.y + q.h / 2 - 8 };
    });
  }, []);

  return (
    <group>
      <Scatter geo={assets.pine} mat={assets.mat} list={lists.pine} maxDist={420} chunk={64} />
      <Scatter geo={assets.oak} mat={assets.mat} list={lists.oak} maxDist={420} chunk={64} />
      {rings.map((r, i) => <mesh key={i} geometry={r.g} material={r.m} position={[0, r.y, 0]} />)}
    </group>
  );
}

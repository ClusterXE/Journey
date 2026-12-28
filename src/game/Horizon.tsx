// Бесконечный лес: тысячи деревьев низкой детализации за границей игровой зоны
// и кольца силуэтов до самого горизонта, растворяющиеся в дымке.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Scatter, type Place } from "./Flora";
import { part, mergeGeometries } from "./gfx/geometry";
import { sprigCluster, sprigMaterial } from "./gfx/foliageTextures";
import { rng, fbm2 } from "./noise";
import { groundHeight, WORLD } from "./world";

function trunkOnly(r0: number, r1: number, h: number, color: string) {
  return part(new THREE.CylinderGeometry(r0, r1, h, 7), color, [0, h / 2, 0]);
}

/** крона из карточек: ярусы хвои */
function farPineCrown() {
  return mergeGeometries([0, 1, 2, 3, 4].map((i) => {
    const g = sprigCluster(200 + i, 12, 0.95, 0.55);
    const r = 4.4 - i * 0.72;
    g.scale(r, r * 0.95, r);
    g.translate(0, 6 + i * 2.7, 0);
    return g;
  }));
}

function farOakCrown() {
  const crowns: [number, number, number, number][] = [[0, 13, 0, 5], [3, 11.5, 1, 3.6], [-3, 12, -1, 3.8], [0.5, 16.5, -0.5, 3.4]];
  return mergeGeometries(crowns.map(([x, y, z, r], i) => {
    const g = sprigCluster(300 + i, 15, 0.82, 0.85);
    g.scale(r * 1.1, r * 1.1, r * 1.1);
    g.translate(x, y, z);
    return g;
  }));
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
  t.anisotropy = 16;
  return t;
}

/** направление на город остаётся открытым */
const cityView = (x: number, z: number) => z < -78 && Math.abs(x) < 62 + Math.max(0, -112 - z) * 0.3;

export function Horizon({ graphics }: { graphics: string }) {
  const assets = useMemo(() => ({
    pine: trunkOnly(0.3, 0.8, 16, "#3b2a1d"),
    oak: trunkOnly(0.6, 1.05, 12, "#46321f"),
    pineCrown: farPineCrown(),
    oakCrown: farOakCrown(),
    needles: sprigMaterial("needle", "#122a18", "#41684a"),
    leaves: sprigMaterial("oak", "#24401a", "#6c9230"),
    mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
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
      <Scatter geo={assets.pineCrown} mat={assets.needles} list={lists.pine} maxDist={420} chunk={64} noAO />
      <Scatter geo={assets.oakCrown} mat={assets.leaves} list={lists.oak} maxDist={420} chunk={64} noAO />
      {rings.map((r, i) => <mesh key={i} geometry={r.g} material={r.m} position={[0, r.y, 0]} />)}
    </group>
  );
}

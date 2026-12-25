// ── Система подземных гротов: единое описание для меша, физики, камеры и DDGI ──
import { fbm2, noise3 } from "./noise";
import { UNDER_Y } from "./world";

export interface Chamber { id: string; name: string; x: number; z: number; r: number; h: number }
export interface Tunnel { pts: [number, number][]; w: number; h: number }

export const CHAMBERS: Chamber[] = [
  { id: "home", name: "Домашняя зала", x: -2, z: 32, r: 8.2, h: 4.6 },
  { id: "mushroom", name: "Грибной грот", x: 11, z: 15, r: 7.8, h: 6 },
  { id: "forest", name: "Лесной отнорок", x: 16, z: 2.5, r: 4.4, h: 4 },
  { id: "lake", name: "Подземное озеро", x: -13, z: 8, r: 9.5, h: 6.4 },
  { id: "roots", name: "Корневой собор", x: 2, z: -15, r: 8, h: 7 },
  { id: "crystal", name: "Хрустальная пещера", x: 36, z: -4, r: 9, h: 6.6 },
  { id: "eastexit", name: "Каменный отнорок", x: 30, z: -30, r: 4.6, h: 4.2 },
  { id: "westexit", name: "Речной отнорок", x: -26, z: -12, r: 4.6, h: 4.2 },
  { id: "southexit", name: "Старый отнорок", x: -28, z: 47.5, r: 4.8, h: 4.2 },
];

export const TUNNELS: Tunnel[] = [
  // дом → грибной грот (здесь завал)
  { pts: [[0, 29], [3.5, 28], [6, 26], [8.5, 23], [10.5, 18]], w: 2.05, h: 3.4 },
  // грибной грот → лесной лаз
  { pts: [[12, 12], [15.5, 8], [16, 3]], w: 2.2, h: 3.2 },
  // грибной грот → озеро
  { pts: [[8, 14], [1, 17], [-5, 14], [-10, 10]], w: 2.1, h: 3.2 },
  // озеро → собор → лесной лаз
  { pts: [[-10, 4], [-7, -3], [-3, -10], [2, -14]], w: 2.3, h: 3.6 },
  { pts: [[4, -13], [10, -8], [14, -3], [16, 2]], w: 2.0, h: 3 },
  // озеро → речной выход
  { pts: [[-18, 5], [-23, 1], [-23, -6], [-26, -12]], w: 2.0, h: 3 },
  // озеро → старый отнорок
  { pts: [[-19, 12], [-24, 20], [-30, 30], [-31, 40], [-28, 47]], w: 2.2, h: 3.2 },
  // грибной грот → хрусталь
  { pts: [[15, 15], [22, 14], [27, 8], [33, -1]], w: 2.3, h: 3.6 },
  // хрусталь → каменный лаз
  { pts: [[37, -8], [39, -17], [35, -24], [30, -30]], w: 2.1, h: 3.2 },
];

export const CAVE_BOUNDS = { x0: -37, x1: 49, z0: -38, z1: 55, y0: UNDER_Y - 0.9, y1: UNDER_Y + 8.4 };

/** подземное озеро */
export const LAKE = { x: -15, z: 7, r: 4.6 };

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const ux = bx - ax, uz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * ux + (pz - az) * uz) / (ux * ux + uz * uz)));
  return Math.hypot(px - ax - ux * t, pz - az - uz * t);
}

const K = 1.3;
function smin(a: number, b: number) {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / K));
  return b + (a - b) * h - K * h * (1 - h);
}

/** 2D-план пещеры: расстояние до стены (<0 внутри) и высота свода */
export function cavePlan(x: number, z: number): { d: number; h: number } {
  let d = 1e9, hs = 0, ws = 0;
  const add = (dd: number, h: number) => {
    d = d > 1e8 ? dd : smin(d, dd);
    if (dd < 2.5) {
      const w = Math.pow(Math.min(1, (2.5 - dd) / 4.5), 2);
      hs += h * w; ws += w;
    }
  };
  for (const c of CHAMBERS) add(Math.hypot(x - c.x, z - c.z) - c.r, c.h);
  for (const t of TUNNELS)
    for (let i = 0; i < t.pts.length - 1; i++) {
      const sd = segDist(x, z, t.pts[i][0], t.pts[i][1], t.pts[i + 1][0], t.pts[i + 1][1]) - t.w;
      add(sd, t.h);
    }
  // неровные, «копаные» стены
  d += (fbm2(x * 0.42, z * 0.42) - 0.5) * 1.5;
  return { d, h: ws > 0 ? hs / ws : 3 };
}

export function caveFloor(x: number, z: number): number {
  let y = UNDER_Y + (fbm2(x * 0.3, z * 0.3) - 0.5) * 0.5;
  const ld = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (ld < LAKE.r + 1) {
    const t = Math.max(0, Math.min(1, (LAKE.r + 1 - ld) / (LAKE.r * 0.7)));
    y -= 0.55 * t * t * (3 - 2 * t);
  }
  return y;
}

/** 3D SDF пустоты: <0 — воздух */
export function caveField(x: number, y: number, z: number, d: number, h: number, floor: number): number {
  const hn = h * (0.9 + 0.22 * fbm2(x * 0.23 + 9, z * 0.23));
  const R = Math.min(hn * 0.48, 1.9);
  // нижняя кромка скругляется слабее верхней — пол остаётся плоским для лап
  const ym = floor + hn / 2;
  const Ry = y < ym ? Math.min(R, 0.9) : R;
  const qx = d + Ry, qy = Math.abs(y - ym) - hn / 2 + Ry;
  let f = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - Ry;
  const rough = Math.max(0, Math.min(1, (y - floor - 0.15) / 0.9));
  if (rough > 0 && f > -1.2) {
    f += ((noise3(x * 0.9, y * 1.3, z * 0.9) - 0.5) * 0.75 + (noise3(x * 2.6, y * 2.6, z * 2.6) - 0.5) * 0.22) * rough;
  }
  return f;
}

export function caveSdf(x: number, y: number, z: number): number {
  const p = cavePlan(x, z);
  return caveField(x, y, z, p.d, p.h, caveFloor(x, z));
}

/** можно ли лапами стоять в точке */
export function caveWalkable(x: number, z: number, pad = 0.55): boolean {
  return cavePlan(x, z).d < -pad;
}

export function chamberAt(x: number, z: number): Chamber | null {
  return CHAMBERS.find((c) => Math.hypot(x - c.x, z - c.z) < c.r) ?? null;
}

// ── Источники света и свечения (меш, материалы и DDGI берут отсюда) ──
export interface Glow { x: number; z: number; color: string; kind: "shroom" | "crystal"; s: number }

export const CAVE_GLOWS: Glow[] = (
  [
    // домашняя зала
    [-8, 30, "#7fd4ff", "shroom", 0.9], [1, 38.3, "#ffd27a", "shroom", 0.8],
    // грибной грот
    [6, 11, "#8affc1", "shroom", 2.2], [16.5, 17, "#7fd4ff", "shroom", 1.8], [10, 21, "#b48aff", "shroom", 1.2],
    [15, 10.5, "#8affc1", "shroom", 1.1], [5, 18, "#b48aff", "shroom", 0.9], [17, 13, "#7fd4ff", "shroom", 0.8],
    // озеро
    [-20.5, 10, "#7fd4ff", "shroom", 1.3], [-9, 2, "#7fd4ff", "crystal", 0.8], [-12, 16, "#8affc1", "shroom", 1],
    // корневой собор
    [-4, -17, "#ffd27a", "shroom", 1.4], [7.5, -18, "#8affc1", "shroom", 1.1],
    // хрустальная пещера
    [42, -6, "#9fd4ff", "crystal", 2.6], [36, 3.5, "#c79aff", "crystal", 2], [30, -8, "#8ae8ff", "crystal", 1.6],
    [39, -10.5, "#c79aff", "crystal", 1.3], [33, -11, "#9fd4ff", "crystal", 1],
    // тоннели
    [-30.4, 33, "#8affc1", "shroom", 0.8], [-23.5, -3, "#7fd4ff", "shroom", 0.7], [24, 12.3, "#c79aff", "crystal", 0.8],
    [38.5, -20, "#ffd27a", "shroom", 0.8], [12.6, -5.6, "#7fd4ff", "shroom", 0.6], [-28, 27, "#7fd4ff", "shroom", 0.6],
  ] as [number, number, string, "shroom" | "crystal", number][]
).map(([x, z, color, kind, s]) => ({ x, z, color, kind, s }));

/** точечные источники (реальные) */
export const CAVE_LIGHTS: { x: number; y: number; z: number; color: string; intensity: number; dist: number }[] = [
  { x: -2, y: 3.2, z: 31, color: "#ffdf9e", intensity: 22, dist: 16 },
  { x: 11, y: 3.4, z: 15, color: "#8ae8c8", intensity: 16, dist: 15 },
  { x: -15, y: 3.6, z: 8, color: "#6fb8ff", intensity: 18, dist: 17 },
  { x: 2, y: 4.5, z: -15, color: "#ffc07a", intensity: 18, dist: 16 },
  { x: 37, y: 3.4, z: -4, color: "#b49aff", intensity: 22, dist: 18 },
  { x: -28, y: 2.8, z: 46, color: "#ffdf9e", intensity: 9, dist: 11 },
  { x: -25, y: 2.8, z: -11, color: "#ffdf9e", intensity: 9, dist: 11 },
  { x: 30, y: 2.8, z: -29, color: "#ffdf9e", intensity: 9, dist: 11 },
  { x: 16, y: 2.8, z: 3, color: "#ffdf9e", intensity: 9, dist: 11 },
];

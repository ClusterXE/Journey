// ── Система подземных гротов: единое описание для меша, физики, камеры и DDGI ──
import { fbm2, noise3 } from "./noise";
import { UNDER_Y } from "./world";

export interface Chamber { id: string; name: string; x: number; z: number; r: number; h: number }
export interface Tunnel { pts: [number, number][]; w: number; h: number }

export const CHAMBERS: Chamber[] = [
  { id: "pools", name: "Тёплые купальни", x: 54, z: 52, r: 8.5, h: 6.6 },
  { id: "glow", name: "Светлячковый сад", x: 53, z: -24, r: 9.5, h: 8 },
  { id: "echo", name: "Зал эха", x: -20, z: -28, r: 8, h: 8.5 },
  { id: "ice", name: "Ледяная кладовая", x: -28, z: 59.5, r: 6, h: 5.6 },
  { id: "home", name: "Домашняя зала", x: -2, z: 32, r: 8.4, h: 6 },
  { id: "mushroom", name: "Грибной грот", x: 11, z: 15, r: 9, h: 8 },
  { id: "forest", name: "Лесной отнорок", x: 16, z: 2.5, r: 4.6, h: 4.4 },
  { id: "lake", name: "Подземное озеро", x: -13, z: 8, r: 12, h: 9 },
  { id: "roots", name: "Корневой собор", x: 2, z: -15, r: 10.5, h: 9.5 },
  { id: "crystal", name: "Хрустальная пещера", x: 36, z: -4, r: 11, h: 9 },
  { id: "market", name: "Подземный торг", x: 30, z: 34, r: 13.5, h: 9.2 },
  { id: "quarry", name: "Каменоломня", x: 52, z: 15, r: 11.5, h: 8.6 },
  { id: "tavern", name: "Тёплый очаг", x: 12, z: 55, r: 9, h: 6.8 },
  { id: "eastexit", name: "Каменный отнорок", x: 30, z: -30, r: 4.6, h: 4.2 },
  { id: "westexit", name: "Речной отнорок", x: -26, z: -12, r: 4.6, h: 4.2 },
  { id: "southexit", name: "Старый отнорок", x: -28, z: 47.5, r: 4.8, h: 4.2 },
];

export const TUNNELS: Tunnel[] = [
  // новые залы
  { pts: [[37, 41], [42, 49], [48, 52]], w: 2.3, h: 3.5 },
  { pts: [[41, -10], [46, -17], [50, -22]], w: 2.3, h: 3.5 },
  { pts: [[-4, -21], [-10, -27], [-15, -28]], w: 2.2, h: 3.4 },
  { pts: [[-29, 49], [-31, 54], [-29, 58]], w: 2.0, h: 3 },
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
  // новые залы: грибной грот → торг → каменоломня → хрусталь, торг → очаг
  // (с домашней залой не соединены намеренно — квестовый завал не обойти)
  { pts: [[14, 19], [18, 24], [22, 28]], w: 2.5, h: 3.8 },
  { pts: [[39, 32], [45, 27], [49, 21]], w: 2.5, h: 3.8 },
  { pts: [[47, 9], [43, 4], [39, 0]], w: 2.3, h: 3.6 },
  { pts: [[17, 53], [21, 47], [24, 41]], w: 2.3, h: 3.5 },
];

export const CAVE_BOUNDS = { x0: -37, x1: 67, z0: -38, z1: 67, y0: UNDER_Y - 0.9, y1: UNDER_Y + 11.6 };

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
      const [p0, p1] = [t.pts[i], t.pts[i + 1]], pad = t.w + 5;
      if (x < Math.min(p0[0], p1[0]) - pad || x > Math.max(p0[0], p1[0]) + pad || z < Math.min(p0[1], p1[1]) - pad || z > Math.max(p0[1], p1[1]) + pad) continue;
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

/** сквозные отверстия лазов в стенах (заполняет grotto/burrows) */
export const BORES: { x: number; z: number; dx: number; dz: number }[] = [];
export const BORE_Y = UNDER_Y + 2.1;
function bore(x: number, y: number, z: number) {
  let f = 1e9;
  for (const b of BORES) {
    const t = Math.max(-1, Math.min(3.4, (x - b.x) * b.dx + (z - b.z) * b.dz));
    f = Math.min(f, Math.hypot(x - b.x - b.dx * t, y - BORE_Y, z - b.z - b.dz * t) - 1);
  }
  return f;
}

/** 3D SDF пустоты: <0 — воздух */
export function caveField(x: number, y: number, z: number, d: number, h: number, floor: number): number {
  const hn = h * (0.9 + 0.22 * fbm2(x * 0.23 + 9, z * 0.23));
  const R = Math.min(hn * 0.48, Math.max(1.9, hn * 0.3)); // в высоких залах своды куполом
  // нижняя кромка скругляется слабее верхней — пол остаётся плоским для лап
  const ym = floor + hn / 2;
  const Ry = y < ym ? Math.min(R, 0.9) : R;
  const qx = d + Ry, qy = Math.abs(y - ym) - hn / 2 + Ry;
  let f = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - Ry;
  const rough = Math.max(0, Math.min(1, (y - floor - 0.15) / 0.9));
  if (rough > 0 && f > -1.2) {
    f += ((noise3(x * 0.9, y * 1.3, z * 0.9) - 0.5) * 0.75 + (noise3(x * 2.6, y * 2.6, z * 2.6) - 0.5) * 0.22) * rough;
  }
  return Math.min(f, bore(x, y, z));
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

/** прежние радиусы залов — чтобы кристаллы и грибы отъехали вслед за стенами */
const OLD_R: Record<string, number> = { home: 8.2, mushroom: 7.8, lake: 9.5, roots: 8, crystal: 9 };
function spread(x: number, z: number): [number, number] {
  const c = CHAMBERS.find((q) => OLD_R[q.id] && Math.hypot(x - q.x, z - q.z) < OLD_R[q.id] + 0.8);
  if (!c) return [x, z];
  const k = c.r / OLD_R[c.id];
  return [c.x + (x - c.x) * k, c.z + (z - c.z) * k];
}

export const CAVE_GLOWS: Glow[] = (
  [
    [58, 56, "#7fe8d8", "shroom", 1.4], [50, 47, "#ffd27a", "shroom", 0.9], [57, -28, "#b8ff7a", "shroom", 1.8], [49, -19, "#ff9ad5", "shroom", 1.1],
    [-24, -31, "#b48aff", "crystal", 1.5], [-16, -24, "#c79aff", "crystal", 1], [-31, 62, "#bfe6ff", "crystal", 1.4], [-25, 57, "#9fd4ff", "crystal", 1],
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
    [38.5, -20, "#ffd27a", "shroom", 0.8],
    // торг, каменоломня, очаг
    [19, 37, "#8affc1", "shroom", 1.6], [42, 36, "#b48aff", "shroom", 1.4], [33, 21.5, "#7fd4ff", "shroom", 1.2],
    [62, 19, "#9fd4ff", "crystal", 1.7], [55, 4.5, "#c79aff", "crystal", 1.2], [44, 17, "#ffd27a", "shroom", 0.9],
    [4, 52, "#ffd27a", "shroom", 1], [18, 61, "#8affc1", "shroom", 1.1], [12.6, -5.6, "#7fd4ff", "shroom", 0.6], [-28, 27, "#7fd4ff", "shroom", 0.6],
  ] as [number, number, string, "shroom" | "crystal", number][]
).map(([x, z, color, kind, s]) => {
  const [sx, sz] = spread(x, z);
  return { x: sx, z: sz, color, kind, s };
});

/** точечные источники (реальные) */
export const CAVE_LIGHTS: { x: number; y: number; z: number; color: string; intensity: number; dist: number }[] = [
  { x: 54, y: 3.6, z: 52, color: "#7fe8d8", intensity: 24, dist: 17 },
  { x: 53, y: 4.5, z: -24, color: "#c8ff8a", intensity: 20, dist: 17 },
  { x: -20, y: 4.5, z: -28, color: "#b49aff", intensity: 20, dist: 16 },
  { x: -28, y: 3, z: 59.5, color: "#a8dcff", intensity: 16, dist: 13 },
  { x: 30, y: 5.4, z: 34, color: "#ffc877", intensity: 34, dist: 22 },
  { x: 34, y: 3.2, z: 40, color: "#ffb35c", intensity: 16, dist: 12 },
  { x: 23, y: 3.4, z: 35, color: "#8ae8c8", intensity: 12, dist: 13 },
  { x: 52, y: 5, z: 15, color: "#ffb866", intensity: 30, dist: 20 },
  { x: 59, y: 2.6, z: 18, color: "#8fc4ff", intensity: 12, dist: 11 },
  { x: 12, y: 1.6, z: 56, color: "#ff8a3c", intensity: 24, dist: 17 },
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

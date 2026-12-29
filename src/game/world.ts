// ── Мир: рельеф, биомы, коллайдеры, точки интереса ───────────────────────
import { fbm2, rng } from "./noise";
import { landform, MESAS, COURSES } from "./landforms";

export const WORLD = {
  size: 240,
  peak: { x: 0, z: -150 },
  spawn: { x: 0, z: 34 },
  cityPos: { x: 0, z: -165 },
  /** игровая область поверхности */
  bounds: { x0: -78, x1: 78, z0: -140, z1: 90 },
};

/** прямоугольник топографической карты */
export const fieldBounds = { x0: -90, x1: 90, z0: -112, z1: 98 };

export function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}
export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
export function smoothstep(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** лужа, у которой начинается игра */
export const PUDDLE = { x: -6, z: 36, r: 1.7 };
/** тихий пруд на юге */
export const POND = { x: 16, z: 68, r: 10 };

export function streamCenter(x: number) {
  return -20 - Math.sin(x * 0.08) * 3;
}
export function streamDistance(x: number, z: number) {
  return Math.abs(z - streamCenter(x));
}

export const MESA_POINTS = MESAS;

/** точки, вокруг которых рельеф остаётся прежним (считается при первом обращении) */
let keepOut: [number, number, number][] | null = null;
function keepPoints() {
  const list: [number, number, number][] = [];
  const add = (x: number, z: number, r: number) => list.push([x, z, r]);
  Object.values(NPC_SPOTS).forEach((n) => add(n.x, n.z, 4.5));
  BURROW_PORTALS.forEach((p) => add(p.top.x, p.top.z, 4));
  GNAW_SPOTS.forEach((g) => !g.under && add(g.x, g.z, 3));
  ITEMS.forEach((i) => !i.under && add(i.x, i.z, 2));
  RACE_POINTS.forEach(([x, z]) => add(x, z, 2.5));
  LOGS.forEach((l) => add(l.x, l.z, l.len / 2 + 0.5));
  HERO_TREES.forEach(([x, z, sc]) => add(x, z, sc * 2));
  add(WORLD.spawn.x, WORLD.spawn.z, 7);
  add(PUDDLE.x, PUDDLE.z, 6);
  add(POND.x, POND.z, POND.r + 4);
  add(STUMP.x, STUMP.z, 5);
  add(-40, 60, 8); // пикник
  add(-30, 38, 8); // древо-прадед
  return list;
}

/** насколько здесь разрешён новый рельеф, 0..1 */
function freedom(x: number, z: number) {
  let k = smoothstep(2.4, 6, pathDistance(x, z)) * smoothstep(2.5, 6, streamDistance(x, z));
  if (k <= 0) return 0;
  keepOut ??= keepPoints();
  for (const [px, pz, r] of keepOut) {
    const dx = x - px, dz = z - pz, R = r + 3.5;
    if (dx * dx + dz * dz >= R * R) continue;
    k = Math.min(k, smoothstep(r, R, Math.hypot(dx, dz)));
  }
  return k;
}

/** добавка многоуровневого рельефа (террасы и низины) в точке */
export function terraceHeight(x: number, z: number) {
  const l = landform(x, z);
  return l === 0 ? 0 : l * freedom(x, z);
}

// Высота поверхности (без подземелья)
export function groundHeight(x: number, z: number): number {
  let h = rawHeight(x, z) + terraceHeight(x, z);
  // столбы маршрутов: высота отсчитывается от старта, поэтому шаг всегда ровный
  for (const c of COURSES)
    for (const p of c) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 2.3) h = lerp(h, rawHeight(c[0].x, c[0].z) + p.h, 1 - smoothstep(1.5, 2.3, d));
    }
  // смотровая площадка на вершине
  const pd = Math.hypot(x - WORLD.peak.x, z - WORLD.peak.z);
  if (pd < 7) return lerp(rawHeight(WORLD.peak.x, WORLD.peak.z), h, smoothstep(3.6, 7, pd));
  // чаша пруда
  const wd = Math.hypot(x - POND.x, z - POND.z);
  if (wd < POND.r + 6) {
    const base = rawHeight(POND.x, POND.z);
    const bowl = base - 1.15 * (1 - smoothstep(POND.r * 0.45, POND.r + 0.6, wd));
    return lerp(bowl, h, smoothstep(POND.r + 0.6, POND.r + 6, wd));
  }
  // ровная площадка под лужей из пролога
  const d = Math.hypot(x - PUDDLE.x, z - PUDDLE.z);
  if (d >= PUDDLE.r + 3.4) return h;
  return lerp(rawHeight(PUDDLE.x, PUDDLE.z), h, smoothstep(PUDDLE.r + 1.2, PUDDLE.r + 3.4, d));
}

export function pondLevel() {
  return rawHeight(POND.x, POND.z) - 0.38;
}

function rawHeight(x: number, z: number): number {
  // базовые холмы
  let h =
    Math.sin(x * 0.08) * Math.cos(z * 0.07) * 0.9 +
    Math.sin(x * 0.21 + z * 0.16) * 0.28 +
    Math.cos(z * 0.19 - x * 0.11) * 0.32 +
    (fbm2(x * 0.13, z * 0.13) - 0.5) * 0.55;

  // ручей — ложбина
  const streamD = streamDistance(x, z);
  h -= Math.exp(-(streamD * streamD) / 6) * 1.1;

  // разнообразие рельефа
  const hill = (cx: number, cz: number, r0: number, r1: number) => 1 - smoothstep(r0, r1, Math.hypot(x - cx, z - cz));
  h += (hill(-13, -38, 2, 10) + hill(13, -38, 2, 10)) * 3.2; // холмы-кулисы: кадр на пик
  h += hill(24, 46, 2, 9) * 2.2 + hill(-22, -4, 2, 10) * 2.5; // лесные пригорки
  // скальное плато с уступом
  h += hill(-60, -18, 12, 17) * 2 + hill(-62, -20, 5, 9) * 2.2;
  // цветущая гряда и топь
  h += hill(-58, 74, 3, 20) * 3.5;
  h -= hill(58, 68, 6, 16) * 1.6;
  // извилистый овраг на востоке
  const gd = z + 8 - Math.sin(x * 0.09) * 6;
  h -= Math.exp(-(gd * gd) / 9) * 2.4 * smoothstep(30, 42, x);
  // кочки в стороне от троп
  h += Math.max(0, fbm2(x * 0.3, z * 0.3) - 0.55) * 1.8 * smoothstep(2, 6, pathDistance(x, z));

  // гора на севере: растёт после z < -25, пик ~ +26
  const t = clamp((-z - 68) / 80, 0, 1); // горы — далёкий задник
  const mount = t * t * (3 - 2 * t) * 46;
  const radial = Math.exp(-(x * x) / 900) * 0.35 + 0.65;
  const side = 1 - 0.55 * smoothstep(60, 190, Math.abs(x));
  h += mount * (0.55 + 0.45 * radial) * side;

  // острый пик
  const dx = x - WORLD.peak.x;
  const dz = z - WORLD.peak.z;
  h += Math.exp(-(dx * dx + dz * dz) / 220) * 7;

  // холм нор у спавна
  const sx = x - WORLD.spawn.x;
  const sz = z - WORLD.spawn.z;
  h += Math.exp(-(sx * sx + sz * sz) / 60) * 1.2;

  // холмы за пределами игровой зоны — естественная «чаша» леса
  const out = Math.hypot(Math.max(Math.abs(x) - 82, 0), Math.max(z - 94, 0));
  if (out > 0) h += smoothstep(0, 70, out) * (fbm2(x * 0.022, z * 0.022) * 17 - 3);

  // ущелье за подножием: ровное дно, крутые стены, пропасть с водой
  const off = Math.abs(x - Math.sin((z + 64) * 0.07) * 5);
  const k = smoothstep(56, 66, -z) * (1 - smoothstep(18, 32, off));
  if (k > 0) {
    let t = 0.4 + Math.max(0, -64 - z) * 0.045 + smoothstep(5.5, 10, off) * 8;
    t -= 2.5 * smoothstep(77.4, 78, -z) * (1 - smoothstep(90, 90.6, -z)) * (1 - smoothstep(6, 7, off));
    h = lerp(h, t, k);
  }
  return h;
}

export const UNDER_Y = -16;

// ── Тропы ────────────────────────────────────────────────────────────────
export const PATHS: [number, number][][] = [
  [[0, 40], [0, 20], [0, 0], [0, -30], [0, -60], [0, -86]],
  [[0, 40], [5, 50], [6, 60], [8, 66]],
  [[0, 40], [-14, 48], [-28, 54], [-40, 58]],
  [[0, 12], [-16, 10], [-34, 6], [-52, 4]],
  [[0, 14], [18, 18], [34, 20], [50, 20]],
  [[0, -44], [20, -48], [36, -46], [50, -44]],
  [[0, -44], [-22, -42], [-46, -40]],
  [[5, 50], [22, 52], [40, 56]],
];

export function pathDistance(x: number, z: number): number {
  let best = 1e9;
  for (const path of PATHS) {
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1];
      const ux = bx - ax, uz = bz - az;
      const t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - ux * t, z - az - uz * t));
    }
  }
  return best;
}

// ── Норы: входы/выходы ───────────────────────────────────────────────────
const portal = (id: string, x: number, z: number, name: string) => ({ id, top: { x, z }, bottom: { x, z }, name });
export const BURROW_PORTALS = [
  portal("home", -2, 31, "Домашняя нора"),
  portal("forest", 16, 3, "Лесной лаз"),
  portal("west", -26, -12, "Лаз у ручья"),
  portal("east", 30, -30, "Каменный лаз"),
  portal("south", -28, 48, "Старый отнорок"),
];

// ── Названные места (для исследования) ──────────────────────────────────
export const PLACES = [
  { id: "home", name: "Домашняя нора", x: -2, z: 31, r: 9 },
  { id: "pond", name: "Тихий пруд", x: 16, z: 68, r: 15 },
  { id: "picnic", name: "Брошенный пикник", x: -40, z: 60, r: 11 },
  { id: "birch", name: "Берёзовая роща", x: -52, z: 4, r: 15 },
  { id: "bramble", name: "Ежевичная поляна", x: 50, z: 20, r: 12 },
  { id: "stump", name: "Пень-великан", x: 40, z: 56, r: 10 },
  { id: "stones", name: "Каменная гряда", x: 50, z: -44, r: 13 },
  { id: "webs", name: "Паучий овраг", x: -46, z: -40, r: 13 },
  { id: "stream", name: "Ручей", x: -13, z: -19, r: 8 },
  { id: "peak", name: "Пик горы", x: 0, z: -92, r: 8 },
];

// ── Деревья ──────────────────────────────────────────────────────────────
export type TreeKind = "oak" | "birch" | "pine" | "maple" | "willow" | "spruce" | "giant" | "sapling" | "snag";
export interface TreeDef { x: number; z: number; s: number; hollow: boolean; kind: TreeKind; hero?: boolean }

const HERO_TREES: [number, number, number, boolean][] = [
  [-10, 22, 1.3, true], [9, 18, 1.1, false], [-18, 4, 1.5, true], [4.4, 6, 1.2, false], [-6, -2, 1.6, true],
  [22, -6, 1.2, false], [-24, -4, 1.4, false], [8, -12, 1.35, true], [-14, -28, 1.5, false], [14, -30, 1.2, false],
  [-4.5, -38, 1.7, true], [20, -42, 1.3, false], [-22, -46, 1.4, false], [6, -52, 1.5, false], [-12, -58, 1.3, true],
  [12, -62, 1.2, false], [-5, -70, 1.4, false], [18, 12, 1.1, false], [-26, 18, 1.2, true], [26, 26, 1.3, false],
];

export const ROCKS: { x: number; z: number; s: number }[] = [
  { x: -4.2, z: -25.5, s: 1.6 }, { x: 4.6, z: -26, s: 1.4 },
  { x: 5, z: 26, s: 0.9 }, { x: -9.5, z: 7, s: 1.2 }, { x: 12, z: -16, s: 1.4 }, { x: -16, z: -23, s: 1.1 },
  { x: 5.8, z: -40.5, s: 1.0 }, { x: -9, z: -52, s: 1.5 }, { x: 7, z: -68, s: 1.6 }, { x: -7, z: -82, s: 2.0 },
  { x: -9.5, z: -88, s: 1.6 },
  // каменная гряда
  { x: 46, z: -40, s: 2.4 }, { x: 53, z: -42, s: 3.4 }, { x: 57, z: -49, s: 2.6 }, { x: 47, z: -51, s: 1.8 },
  { x: 62, z: -40, s: 2.0 }, { x: 43, z: -55, s: 1.3 }, { x: 58, z: -34, s: 1.5 },
  // прочие валуны
  { x: -62, z: 30, s: 2.1 }, { x: 64, z: 46, s: 2.3 }, { x: -58, z: -58, s: 2.6 }, { x: 34, z: -70, s: 2.0 },
  { x: -34, z: -66, s: 1.7 }, { x: 30, z: 74, s: 1.5 }, { x: -68, z: 72, s: 2.2 }, { x: 70, z: -8, s: 2.0 },
];

/** полые брёвна: сквозные тоннели */
export const LOGS = [
  // поваленные деревья: препятствия и обходы
  { x: 11, z: 6, rot: 0.6, len: 7, r: 0.9 }, { x: -20, z: -34, rot: 1.4, len: 8, r: 1 },
  { x: 30, z: 36, rot: -0.3, len: 6, r: 0.8 }, { x: -12, z: 66, rot: 1.1, len: 7, r: 0.9 },
  { x: -4.5, z: 13.5, rot: 0.25, len: 6.5, r: 1.15 },
  { x: 16, z: -5, rot: 1.35, len: 6, r: 1.1 },
  { x: -36, z: 22, rot: -0.7, len: 8, r: 1.3 },
  { x: 40, z: 6, rot: 0.9, len: 7, r: 1.2 },
  { x: 20, z: 44, rot: 1.9, len: 6, r: 1.1 },
  { x: -48, z: -30, rot: 0.1, len: 9, r: 1.45 },
];

/** лежачие предметы пикника: банка, бутылка, коробок */
export const PROPS = [
  { ax: -36.4, az: 58.3, bx: -38.6, bz: 59.7, r: 1.1 },
  { ax: -43, az: 61.5, bx: -38.5, bz: 61.5, r: 0.7 },
  { ax: -41.4, az: 57.5, bx: -39.8, bz: 56.9, r: 0.65 },
];

export const STUMP = { x: 40, z: 56, r: 3.2 };

// NPC
export const NPC_SPOTS = {
  elder: { x: 2.5, z: 28.5 },
  mila: { x: -9, z: 19 },
  beetle: { x: 4, z: 30, under: true },
  frog: { x: -13, z: -19 },
  sparrow: { x: 3, z: -48.5 },
  squirrel: { x: -47, z: 8 },
  hedgehog: { x: 45, z: 17 },
  snail: { x: 6, z: 59 },
};

// Грызаемое
export const GNAW_SPOTS = [
  { id: "blockage", x: 6, z: 26, under: true, label: "Завал из веток" },
  { id: "root", x: -5.5, z: -6.5, under: false, label: "Толстый корень" },
  { id: "cache", x: 7.5, z: -15, under: false, label: "Сухой сучок" },
  { id: "web1", x: -42, z: -36, under: false, label: "Паутина с бабочкой" },
  { id: "web2", x: -50, z: -42, under: false, label: "Паутина с бабочкой" },
  { id: "web3", x: -44, z: -47, under: false, label: "Паутина с бабочкой" },
  { id: "web4", x: -55, z: -35, under: false, label: "Паутина с бабочкой" },
];

// Семечки — главный предмет сбора. Не подсвечиваются: ищи внимательно.
const SEED_POINTS: [number, number, boolean?][] = [
  // первые пять — по сюжетному пути
  [-6, 28, true], [12, 10], [-13, -14], [8.5, -45], [-3, -66],
  // опушка и тропы
  [3.5, 38], [-9, 45], [7, 56], [-3.5, 2], [3, -10], [-6, -32], [5, -55],
  // запад
  [-22, 12], [-41, 2], [-33, -6], [-48, -18], [-22, -30], [-36, -45], [-56, 24], [-40, 46], [-20, 70],
  // восток
  [20, 24], [30, 14], [38, -16], [46, 4], [58.5, 47], [34, 66], [50, -30], [30, -50],
  // низины
  [-17, 27], [27, 9], [-45, -57], [68, 66],
  // вершины платформинг-маршрутов
  ...COURSES.map((c): [number, number] => [c[c.length - 1].x, c[c.length - 1].z]),
  // гроты
  [36, -10, true], [40, -2, true], [3, -18, true], [-15, 11, true], [13, 18, true],
];
export const SEEDS: { id: string; x: number; z: number; under: boolean }[] = [
  ...SEED_POINTS.map(([x, z, under], i) => ({ id: `s${i + 1}`, x, z, under: !!under })),
  // по семечку на вершине каждого террасного холма — награда за подъём
  ...MESAS.map((m, i) => ({ id: `top${i}`, x: m.x + 0.7, z: m.z - 0.5, under: false })),
];

// ── Предметы активностей ─────────────────────────────────────────────────
export type ItemKind = "acorn" | "crystal" | "trinket" | "berry";
export interface Item { id: string; kind: ItemKind; x: number; z: number; under: boolean; name?: string }

const items = (kind: ItemKind, under: boolean, pts: [number, number, string?][]): Item[] =>
  pts.map(([x, z, name], i) => ({ id: `${kind}${under ? "u" : ""}${i}`, kind, x, z, under, name }));

export const ITEMS: Item[] = [
  ...items("acorn", false, [[-52, 14], [-58, 2], [-44, -4], [-60, 12], [-50, -10], [-38, 14], [-66, -6], [-30, 8], [-55, 22], [-22, 2]]),
  ...items("crystal", true, [[36, -9], [41, -3], [32, 1], [2, -18], [-16, 11], [13, 19], [-22.4, 1.2]]),
  ...items("trinket", false, [[-43, 62, "Медная пуговица"], [-35, 55, "Стеклянный шарик"], [39, 49, "Ржавый ключик"], [55, -46, "Серебряное колечко"], [24, 76, "Рыболовный колокольчик"]]),
  ...items("berry", false, [[47, 17], [53, 23], [49, 26], [55, 15], [44, 24], [-24, 42], [28, -54], [-40, -16], [10, 78], [-64, 44]]),
];

/** кольца забега улитки */
export const RACE_POINTS: [number, number][] = [[12, 54], [28, 54], [34, 38], [22, 24], [2, 16], [-16, 30], [-14, 50], [4, 57]];
export const RACE_LIMIT = 55;

// Хищники
export const PREDATOR_HOME = {
  fox1: [{ x: -8, z: 2 }, { x: 6, z: -4 }, { x: 12, z: 6 }, { x: -2, z: 12 }],
  fox2: [{ x: -10, z: -40 }, { x: 8, z: -36 }, { x: 2, z: -56 }],
  fox3: [{ x: -44, z: 18 }, { x: -60, z: -8 }, { x: -40, z: -18 }, { x: -34, z: 6 }],
  fox4: [{ x: 58, z: 32 }, { x: 62, z: 4 }, { x: 40, z: -8 }, { x: 33, z: 31 }],
  owlCenter: { x: 0, z: -30 },
  snake: { x: -8, z: -23 },
  snake2: { x: 34, z: 72 },
};

export function isUnderground(y: number) {
  return y < -8;
}

// ── Генерация леса и травы ───────────────────────────────────────────────
function reserved(x: number, z: number, pad: number) {
  if (pathDistance(x, z) < 2.2 + pad) return true;
  if (streamDistance(x, z) < 3 + pad) return true;
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 2 + pad) return true;
  if (Math.hypot(x - PUDDLE.x, z - PUDDLE.z) < 7) return true;
  if (BURROW_PORTALS.some((p) => Math.hypot(x - p.top.x, z - p.top.z) < 4.5 + pad)) return true;
  if (Object.values(NPC_SPOTS).some((n) => Math.hypot(x - n.x, z - n.z) < 4.5 + pad)) return true;
  if (GNAW_SPOTS.some((g) => !g.under && Math.hypot(x - g.x, z - g.z) < 3 + pad)) return true;
  if (ITEMS.some((g) => !g.under && Math.hypot(x - g.x, z - g.z) < 1.2 + pad)) return true;
  if (SEEDS.some((g) => !g.under && Math.hypot(x - g.x, z - g.z) < 0.9 + pad)) return true;
  if (RACE_POINTS.some(([a, b]) => Math.hypot(x - a, z - b) < 2.5 + pad)) return true;
  if (ROCKS.some((r) => Math.hypot(x - r.x, z - r.z) < r.s + 1.5 + pad)) return true;
  if (LOGS.some((l) => Math.hypot(x - l.x, z - l.z) < l.len / 2 + 1 + pad)) return true;
  if (Math.hypot(x - STUMP.x, z - STUMP.z) < 6) return true;
  if (Math.hypot(x + 40, z - 60) < 8) return true; // пикник
  if (COURSES.some((c) => c.some((p) => Math.hypot(x - p.x, z - p.z) < 3.4 + pad))) return true;
  return false;
}

export const TREES: TreeDef[] = (() => {
  const list: TreeDef[] = HERO_TREES.map(([x, z, s, hollow]) => ({ x, z, s, hollow: false && hollow, kind: "oak", hero: true }));
  const rand = rng(2024);
  const b = WORLD.bounds;
  let tries = 0;
  // рощи и поляны: плотность задаёт шум, вид — место
  while (list.length < 720 && tries++ < 60000) {
    let x = lerp(b.x0 - 4, b.x1 + 4, rand()), z = lerp(-86, b.z1 + 4, rand());
    if (rand() < 0.35) {
      if (rand() < 0.65) x = (rand() < 0.5 ? -1 : 1) * lerp(68, 84, rand());
      else z = lerp(82, 96, rand());
    }
    // искривлённый шум: рваные чащи и неожиданные прогалины вместо ровных пятен
    const wx = x + (fbm2(x * 0.09, z * 0.09 + 31) - 0.5) * 26, wz = z + (fbm2(x * 0.09 + 17, z * 0.09) - 0.5) * 26;
    const grove = fbm2(wx * 0.07 + 7, wz * 0.07);
    if (grove < 0.3) continue; // поляна
    const core = Math.abs(x) < 30 && z < 44 && z > -80; // у троп только молодняк и тонкие стволы
    if (Math.abs(x) < 9 && z < -70) continue;
    if (reserved(x, z, 0.5)) continue;
    // дополнительная посадка не должна заслонять листки отца, ущелье и полки для лазанья
    if (list.length >= 340) {
      if ([[-21, 27], [-60, -16], [-55, 72]].some(([a, b]) => Math.hypot(x - a, z - b) < 3)) continue;
      if (z < -58 && Math.abs(x - Math.sin((z + 64) * 0.07) * 5) < 8) continue;
      if (Math.hypot(x + 30, z - 38) < 8) continue; // древо-прадед
      if (MESAS.some((m) => Math.hypot(x - m.x, z - m.z) < 2.5)) continue;
    }
    if (Math.abs(groundHeight(x + 1, z) - groundHeight(x - 1, z)) + Math.abs(groundHeight(x, z + 1) - groundHeight(x, z - 1)) > 1.3) continue; // не на обрыве
    const roll = rand();
    let kind: TreeKind = z < -34 ? (roll < 0.5 ? "spruce" : "pine") : roll < 0.3 ? "oak" : roll < 0.45 ? "maple" : roll < 0.6 ? "spruce" : roll < 0.7 ? "pine" : roll < 0.78 ? "snag" : "birch";
    if (Math.hypot(x + 52, z - 4) < 24) kind = "birch";
    if (streamDistance(x, z) < 10 || Math.hypot(x - POND.x, z - POND.z) < POND.r + 10) kind = "willow";
    if (roll > 0.9 && (Math.abs(x) > 40 || z > 55)) kind = "giant";
    if (core || rand() < 0.18) kind = roll < 0.75 ? "sapling" : "birch";
    const s = kind === "giant" ? 0.9 + rand() * 0.5 : 0.55 + rand() * rand() * 1.3;
    const gap = (core ? 2.2 : grove > 0.55 ? 1.25 : grove > 0.42 ? 2.1 : 3.2) * (kind === "giant" ? 1.6 : kind === "sapling" ? 0.7 : 1);
    if (list.some((t) => Math.hypot(t.x - x, t.z - z) < (t.s + s) * (t.hero ? 2 : gap))) continue;
    list.push({ x, z, s, hollow: false, kind });
    // семейство: у крупного дерева в чаще — подрост
    if (grove > 0.5 && s > 0.85 && rand() < 0.45) {
      const a = rand() * 6.28, d = 1.8 + rand() * 2, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
      if (!reserved(cx, cz, 0.5)) list.push({ x: cx, z: cz, s: 0.5 + rand() * 0.5, hollow: false, kind: "sapling" });
    }
  }
  return list.filter((t) => t.z > -60 || Math.abs(t.x - Math.sin((t.z + 64) * 0.07) * 5) > 13);
})();

// Густая трава для скрытности (круги)
export const GRASS_PATCHES: { x: number; z: number; r: number }[] = [
  { x: 0, z: 24, r: 9 }, { x: -12, z: 10, r: 8 }, { x: 10, z: 8, r: 7 }, { x: -4, z: -6, r: 9 },
  { x: 14, z: -18, r: 8 }, { x: -14, z: -34, r: 9 }, { x: 4, z: -46, r: 8 }, { x: -6, z: -60, r: 10 },
  { x: 2, z: -76, r: 8 },
  { x: -34, z: 14, r: 10 }, { x: -52, z: -10, r: 9 }, { x: -44, z: 28, r: 10 }, { x: -30, z: 40, r: 8 },
  { x: -24, z: 64, r: 11 }, { x: 4, z: 78, r: 9 }, { x: 30, z: 68, r: 9 }, { x: 54, z: 62, r: 10 },
  { x: 32, z: 40, r: 9 }, { x: 58, z: 26, r: 9 }, { x: 40, z: 2, r: 10 }, { x: 58, z: -18, r: 10 },
  { x: 34, z: -40, r: 9 }, { x: -34, z: -30, r: 10 }, { x: -60, z: -34, r: 9 }, { x: -30, z: -56, r: 10 },
  { x: -62, z: 56, r: 10 }, { x: 24, z: -62, r: 9 },
];

export function grassDensity(x: number, z: number): number {
  let d = 0;
  for (const p of GRASS_PATCHES) {
    const dx = x - p.x, dz = z - p.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < p.r) d = Math.max(d, 1 - dist / p.r);
  }
  // гора лысая
  if (z < -70) d *= clamp((-70 - z) / -20 + 1, 0, 1) * 0.5;
  // ручей без травы
  if (streamDistance(x, z) < 2.5) d *= 0.15;
  return d;
}

// ── Смешение материалов земли (общее для террейна и DDGI) ────────────────
export interface Splat { grass: number; dirt: number; rock: number; sand: number; snow: number; wet: number; litter: number }

export function terrainSplat(x: number, z: number, h: number, slope: number): Splat {
  const n = fbm2(x * 0.11, z * 0.11);
  const n2 = fbm2(x * 0.45 + 31, z * 0.45);
  let grass = 1, dirt = 0, rock = 0, sand = 0, wet = 0;
  // тропы с рваными краями
  const path = 1 - smoothstep(0.6, 2.8, pathDistance(x, z) + (n2 - 0.5) * 2.2);
  dirt = Math.max(dirt, path);
  dirt = Math.max(dirt, 1 - smoothstep(3, 7, Math.hypot(x - WORLD.spawn.x, z - WORLD.spawn.z) + (n2 - 0.5) * 3));
  dirt = Math.max(dirt, smoothstep(0.62, 0.8, n) * 0.75);
  for (const p of BURROW_PORTALS) dirt = Math.max(dirt, 1 - smoothstep(2, 4, Math.hypot(x - p.top.x, z - p.top.z)));
  // скалы: крутые склоны и высота
  // по бокам от пика склоны остаются зелёными
  const lift = 11 * smoothstep(14, 45, Math.abs(x));
  rock = Math.max(smoothstep(0.5, 0.85, slope + (n2 - 0.5) * 0.3), smoothstep(9 + lift, 19 + lift, h + (n - 0.5) * 12) * (z < -30 && Math.abs(x) < 130 ? 1 : 0.15));
  // новые уступы террас — каменистые обнажения с осыпью
  if (slope > 0.1 && terraceHeight(x, z) !== 0) {
    const cliff = smoothstep(0.14, 0.38, slope + (n2 - 0.5) * 0.12);
    rock = Math.max(rock, cliff);
    dirt = Math.max(dirt, smoothstep(0.08, 0.2, slope) * 0.8);
  }
  // берега
  const sd = streamDistance(x, z) + (n2 - 0.5) * 1.2;
  const pd = Math.hypot(x - POND.x, z - POND.z) + (n2 - 0.5) * 2;
  sand = Math.max(1 - smoothstep(1.7, 3.2, sd), 1 - smoothstep(POND.r, POND.r + 2.4, pd));
  wet = Math.max(1 - smoothstep(1.2, 3.4, sd), 1 - smoothstep(POND.r - 0.5, POND.r + 1.8, pd));
  const pud = 1 - smoothstep(PUDDLE.r, PUDDLE.r + 1.3, Math.hypot(x - PUDDLE.x, z - PUDDLE.z));
  wet = Math.max(wet, pud);
  dirt = Math.max(dirt, pud);
  const snow = smoothstep(23, 31, h + (n2 - 0.5) * 9);
  // опад под деревьями
  let litter = 0;
  for (const t of TREES) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.s * 5) litter = Math.max(litter, 1 - smoothstep(t.s * 1.2, t.s * 5, d + (n2 - 0.5) * 2));
  }
  dirt = Math.max(dirt, litter * 0.55);
  dirt *= 1 - sand;
  rock *= 1 - sand;
  grass = Math.max(0, 1 - Math.max(dirt, rock, sand));
  return { grass, dirt, rock, sand, snow, wet, litter };
}

/** свободно ли место для зарослей: не на дороге, не в воде и не у жителей и построек */
export const PATHS_CLEAR = (x: number, z: number) =>
  pathDistance(x, z) > 2.6 && streamDistance(x, z) > 2.8 && !reserved(x, z, 1.5);

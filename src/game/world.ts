// ── Мир: рельеф, коллайдеры, точки интереса ──────────────────────────────
export const WORLD = {
  size: 240,
  peak: { x: 0, z: -92 },
  spawn: { x: 0, z: 34 },
  cityPos: { x: 0, z: -165 },
};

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

// Высота поверхности (без подземелья)
export function groundHeight(x: number, z: number): number {
  const h = rawHeight(x, z);
  // смотровая площадка на вершине
  const pd = Math.hypot(x - WORLD.peak.x, z - WORLD.peak.z);
  if (pd < 7) return lerp(rawHeight(WORLD.peak.x, WORLD.peak.z), h, smoothstep(3.6, 7, pd));
  // ровная площадка под лужей из пролога
  const d = Math.hypot(x - PUDDLE.x, z - PUDDLE.z);
  if (d >= PUDDLE.r + 3.4) return h;
  return lerp(rawHeight(PUDDLE.x, PUDDLE.z), h, smoothstep(PUDDLE.r + 1.2, PUDDLE.r + 3.4, d));
}

/** лужа, у которой начинается игра */
export const PUDDLE = { x: -6, z: 36, r: 1.7 };

function rawHeight(x: number, z: number): number {
  // базовые холмы
  let h =
    Math.sin(x * 0.08) * Math.cos(z * 0.07) * 0.9 +
    Math.sin(x * 0.21 + z * 0.16) * 0.28 +
    Math.cos(z * 0.19 - x * 0.11) * 0.32;

  // ручей — ложбина вдоль z = -20
  const streamD = Math.abs(z + 20 + Math.sin(x * 0.08) * 3);
  h -= Math.exp(-(streamD * streamD) / 6) * 1.1;

  // гора на севере: растёт после z < -25, пик ~ +26
  const t = clamp((-z - 25) / 67, 0, 1);
  const mount = t * t * (3 - 2 * t) * 30;
  // сужение к пику, чтобы была тропа
  const radial = Math.exp(-(x * x) / 900) * 0.35 + 0.65;
  h += mount * (0.55 + 0.45 * radial);

  // острый пик
  const dx = x - WORLD.peak.x;
  const dz = z - WORLD.peak.z;
  const d2 = dx * dx + dz * dz;
  h += Math.exp(-d2 / 220) * 7;

  // холм нор у спавна
  const sx = x - WORLD.spawn.x;
  const sz = z - WORLD.spawn.z;
  h += Math.exp(-(sx * sx + sz * sz) / 60) * 1.2;

  // за городом — обрыв вниз (вид на город)
  if (z < -105) {
    h -= (-z - 105) * 0.35;
  }
  return h;
}

export const UNDER_Y = -6.2;

// Пол подземелья: плоский + лёгкий шум
export function burrowFloor(x: number, z: number): number {
  return UNDER_Y + Math.sin(x * 0.8) * 0.05 + Math.cos(z * 0.7) * 0.05;
}

// Проверка — внутри ли тоннелей (для потолка и логики)
export function isInBurrowArea(x: number, z: number): boolean {
  // главная нора: вытянутая зона вокруг спавна + коридор к выходу
  const inMain =
    x > -14 && x < 14 && z > 18 && z < 42;
  const inCorridor =
    x > -4 && x < 20 && z > 0 && z < 20;
  const inExitChamber =
    x > 10 && x < 24 && z > -4 && z < 10;
  return inMain || inCorridor || inExitChamber;
}

// Входы/выходы нор: верх <-> низ
export const BURROW_PORTALS = [
  {
    id: "home",
    top: { x: -2, z: 31 },
    bottom: { x: -2, z: 31 },
    name: "Домашняя нора",
  },
  {
    id: "forest",
    top: { x: 16, z: 3 },
    bottom: { x: 16, z: 3 },
    name: "Лесной лаз",
  },
];

// Деревья (позиции фиксированные для стабильности)
export const TREES: { x: number; z: number; s: number; hollow: boolean }[] = [
  { x: -10, z: 22, s: 1.3, hollow: true },
  { x: 9, z: 18, s: 1.1, hollow: false },
  { x: -18, z: 8, s: 1.5, hollow: true },
  { x: 4, z: 6, s: 1.2, hollow: false },
  { x: -6, z: -2, s: 1.6, hollow: true },
  { x: 22, z: -6, s: 1.2, hollow: false },
  { x: -24, z: -12, s: 1.4, hollow: false },
  { x: 8, z: -12, s: 1.35, hollow: true },
  { x: -14, z: -28, s: 1.5, hollow: false },
  { x: 14, z: -30, s: 1.2, hollow: false },
  { x: -2, z: -38, s: 1.7, hollow: true },
  { x: 20, z: -42, s: 1.3, hollow: false },
  { x: -22, z: -44, s: 1.4, hollow: false },
  { x: 6, z: -52, s: 1.5, hollow: false },
  { x: -12, z: -58, s: 1.3, hollow: true },
  { x: 12, z: -62, s: 1.2, hollow: false },
  { x: -4, z: -70, s: 1.4, hollow: false },
  { x: 18, z: 12, s: 1.1, hollow: false },
  { x: -26, z: 18, s: 1.2, hollow: true },
  { x: 26, z: 22, s: 1.3, hollow: false },
];

// Камни
export const ROCKS: { x: number; z: number; s: number }[] = [
  { x: 5, z: 26, s: 0.9 },
  { x: -8, z: 12, s: 1.2 },
  { x: 12, z: -16, s: 1.4 },
  { x: -16, z: -20, s: 1.1 },
  { x: 3, z: -44, s: 1.0 },
  { x: -9, z: -52, s: 1.5 },
  { x: 7, z: -68, s: 1.6 },
  { x: 0, z: -82, s: 2.2 },
  { x: -6, z: -88, s: 1.6 },
];

// Густая трава для скрытности (круги)
export const GRASS_PATCHES: { x: number; z: number; r: number }[] = [
  { x: 0, z: 24, r: 9 },
  { x: -12, z: 10, r: 8 },
  { x: 10, z: 8, r: 7 },
  { x: -4, z: -6, r: 9 },
  { x: 14, z: -18, r: 8 },
  { x: -14, z: -34, r: 9 },
  { x: 4, z: -46, r: 8 },
  { x: -6, z: -60, r: 10 },
  { x: 2, z: -76, r: 8 },
];

export function grassDensity(x: number, z: number): number {
  let d = 0;
  for (const p of GRASS_PATCHES) {
    const dx = x - p.x;
    const dz = z - p.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < p.r) d = Math.max(d, 1 - dist / p.r);
  }
  // гора лысая
  if (z < -70) d *= clamp((-70 - z) / -20 + 1, 0, 1) * 0.5;
  // ручей без травы
  const streamD = Math.abs(z + 20 + Math.sin(x * 0.08) * 3);
  if (streamD < 2.5) d *= 0.15;
  return d;
}

// NPC
export const NPC_SPOTS = {
  elder: { x: 2.5, z: 28.5 },
  mila: { x: -9, z: 19 },
  beetle: { x: 4, z: 30, under: true },
  frog: { x: -13, z: -19 },
  sparrow: { x: 3, z: -48.5 },
};

// Грызаемое / собираемое
export const GNAW_SPOTS = [
  { id: "blockage", x: 6, z: 26, under: true, label: "Завал из веток" },
  { id: "root", x: -5.5, z: -2.5, under: false, label: "Толстый корень" },
  { id: "cache", x: 7.5, z: -11, under: false, label: "Сухой сучок" },
];

export const SEEDS: { id: string; x: number; z: number; under: boolean }[] = [
  { id: "s1", x: -6, z: 26, under: true },
  { id: "s2", x: 12, z: 10, under: false },
  { id: "s3", x: -13, z: -15, under: false },
  { id: "s4", x: 8.5, z: -45, under: false },
  { id: "s5", x: -3, z: -66, under: false },
];

// Хищники
export const PREDATOR_HOME = {
  fox1: [
    { x: -8, z: 2 },
    { x: 6, z: -4 },
    { x: 12, z: 6 },
    { x: -2, z: 12 },
  ],
  fox2: [
    { x: -10, z: -40 },
    { x: 8, z: -36 },
    { x: 2, z: -56 },
  ],
  owlCenter: { x: 0, z: -30 },
  snake: { x: -8, z: -21 },
};

export function isUnderground(y: number) {
  return y < -2;
}

// Раскладка жизни в гротах: где стоят постройки, жители и рабочие точки.
// Отдельный файл без зависимостей — его читают и сетка пещер, и физика.

export interface Circle { x: number; z: number; r: number }

export const SHOP = { x: 34, z: 41.5 };
export const GAMBLER_TABLE = { x: 38, z: 30 };
export const MARKET_POST = { x: 30, z: 34 };
export const STALLS: [number, number, number, string][] = [
  // x, z, поворот, цвет навеса
  [39, 39, -2.3, "#3f7f6a"],
  [23.5, 39.5, 2.35, "#8a5aa0"],
];
export const CAMPFIRE = { x: 12, z: 56 };
export const TAVERN_COUNTER = { x: 6.5, z: 58.5 };
export const PIER = { x: -9.2, z: 7.6 }; // начало мостков на берегу
export const FISHING_SPOT = { x: -10.6, z: 7.4 };
export const CRATES = { x: 48.5, z: 19.5 };

export const VEINS: { x: number; z: number }[] = [
  { x: 61.6, z: 15.5 }, { x: 59.8, z: 21.2 }, { x: 59.4, z: 8.6 }, { x: 54, z: 5 }, { x: 57, z: 12.5 },
];

export const BEDS: { x: number; z: number }[] = [
  { x: 6, z: 11.5 }, { x: 7.6, z: 9.4 }, { x: 9.6, z: 8.2 }, { x: 6.4, z: 14.4 },
  { x: 8.2, z: 12.4 }, { x: 10.2, z: 11 }, { x: 12.2, z: 9.6 },
];

/** неподвижные жители: где стоят и куда смотрят */
export const SPOTS = {
  g_khrap: { x: 57.5, z: 49, yaw: -1.2 }, g_duna: { x: 52, z: 55.5, yaw: 2.4 }, g_bulk: { x: 56, z: 54.5, yaw: -2.2 },
  g_iskra: { x: 50, z: -27, yaw: 0.9 }, g_gul: { x: -22.5, z: -26, yaw: 1.3 }, g_zyab: { x: -30.5, z: 58, yaw: 1.0 },
  g_sosul: { x: -26, z: 62, yaw: -2.4 }, g_lapa: { x: 56.5, z: -20.5, yaw: -1.6 },
  g_frosya: { x: 31.6, z: 40.4, yaw: 2.6 },
  g_kuzma: { x: 49.4, z: 17.4, yaw: -1.9 },
  g_sonya: { x: 9.4, z: 14.2, yaw: 0.6 },
  g_nalim: { x: -9.4, z: 10, yaw: -2.1 },
  g_pelageya: { x: 7.8, z: 57.2, yaw: 2.0 },
  g_nil: { x: 14.6, z: 57, yaw: -2.0 },
  g_us: { x: 38.6, z: 28.8, yaw: -0.4 },
} as const;
export type GrottoNpcId = keyof typeof SPOTS;

/** сквозь что нельзя пройти */
export const CAVE_SOLIDS: Circle[] = [
  { x: SHOP.x - 0.8, z: SHOP.z, r: 0.75 },
  { x: SHOP.x + 0.6, z: SHOP.z, r: 0.75 },
  { ...GAMBLER_TABLE, r: 0.55 },
  { ...MARKET_POST, r: 0.5 },
  ...STALLS.map(([x, z]) => ({ x, z, r: 1.1 })),
  { ...CAMPFIRE, r: 0.8 },
  { ...TAVERN_COUNTER, r: 1 },
  { ...CRATES, r: 0.8 },
  ...VEINS.map((v) => ({ ...v, r: 0.6 })),
  ...Object.values(SPOTS).map((s) => ({ x: s.x, z: s.z, r: 0.35 })),
];

/** где не растут сталагмиты, камни и корни */
export const CAVE_CLEAR: Circle[] = [
  { ...SHOP, r: 4 },
  { ...GAMBLER_TABLE, r: 2.5 },
  { ...MARKET_POST, r: 3 },
  ...STALLS.map(([x, z]) => ({ x, z, r: 2.4 })),
  { ...CAMPFIRE, r: 4 },
  { ...TAVERN_COUNTER, r: 2.6 },
  { x: -10.5, z: 8, r: 3 },
  { ...CRATES, r: 2.5 },
  ...VEINS.map((v) => ({ ...v, r: 1.8 })),
  ...BEDS.map((v) => ({ ...v, r: 1.2 })),
  ...Object.values(SPOTS).map((s) => ({ x: s.x, z: s.z, r: 1.6 })),
];

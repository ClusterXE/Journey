// Тропы-метроидвания: умение с одной тропы открывает следующую
import { TREES, PROPS, PATHS_CLEAR } from "./world";
import { PLATFORMS } from "./blight";

type P = [number, number];
export const TRAILS: P[][] = [
  [[-7, -4], [-22, -10], [-34, -1], [-46, -10], [-46, -26]], // Совиная: лист-парашют
  [[8, -10], [22, -22], [36, -24], [50, -36]],               // Обрыв: нужен лист
  [[-9, 46], [-22, 58], [-34, 66], [-42, 80]],               // Отцовская: нужны резцы
];
export const distSeg = (x: number, z: number, [ax, az]: P, [bx, bz]: P) => {
  const ux = bx - ax, uz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)));
  return Math.hypot(x - ax - ux * t, z - az - uz * t);
};
export const trailDist = (x: number, z: number) => Math.min(...TRAILS.flatMap((t) => t.slice(1).map((b, i) => distSeg(x, z, t[i], b))));

// деревья не растут посреди троп
for (let i = TREES.length - 1; i >= 0; i--) if (!TREES[i].hero && trailDist(TREES[i].x, TREES[i].z) < 3.6) TREES.splice(i, 1);

/** стены троп: плотные заросли с коллизией (кроме мест, где проходит основная дорога) */
export const WALL: P[] = [];
for (const t of TRAILS)
  t.slice(1).forEach((b, i) => {
    const a = t[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    for (let d = 0; d < len; d += 1.6)
      for (const side of [-3.4, 3.4]) {
        const x = a[0] + ((b[0] - a[0]) * d) / len + nx * side, z = a[1] + ((b[1] - a[1]) * d) / len + nz * side;
        if (trailDist(x, z) > 3 && PATHS_CLEAR(x, z)) WALL.push([x, z]);
      }
  });
// роща вышки замкнута кольцом зарослей: вход только через корни
const C: P = [-39, 74], R = 9.5, G: P = [C[0] + 0.61 * R, C[1] - 0.79 * R];
for (let i = WALL.length - 1; i >= 0; i--) if (Math.hypot(WALL[i][0] - C[0], WALL[i][1] - C[1]) < R + 1) WALL.splice(i, 1);
for (let a = 0; a < Math.PI * 2; a += 1.4 / R) {
  const x = C[0] + Math.cos(a) * R, z = C[1] + Math.sin(a) * R;
  if (Math.hypot(x - G[0], z - G[1]) > 2.8) WALL.push([x, z]);
}
WALL.forEach(([x, z]) => PROPS.push({ ax: x, az: z, bx: x + 0.01, bz: z, r: 1.05 }));

/** многоуровневые подъёмы и наградные площадки */
const stair = (from: P, step: P, n: number, h0: number, dh: number) =>
  Array.from({ length: n }, (_, i) => ({ x: from[0] + step[0] * i, z: from[1] + step[1] * i, r: 1.2, h: h0 + dh * i }));
export const SHELVES = [
  ...stair([-46, -19], [0, -2.4], 4, 0.9, 0.85),
  ...stair([39, -26], [2.3, -1.9], 3, 1, 1),
  { x: 50.5, z: -36.5, r: 1.8, h: 3.2 }, // остров: долететь на листе
  ...stair([-36, 69], [-2, 2.6], 4, 0.9, 0.9),
];
PLATFORMS.push(...SHELVES);

export const REWARDS = [
  { id: "glide", on: SHELVES[3], toast: "Лист-парашют! Держи Пробел в прыжке, чтобы парить" },
  { id: "teeth", on: SHELVES[7], toast: "Закалённые резцы! Теперь старые корни тебе по зубам" },
  { id: "lookout", on: SHELVES[11], toast: "Отцовская вышка: отсюда он смотрел на горы" },
];
/** стена из старых корней на Отцовской тропе */
export const ROOT = { ax: G[0] - 0.79 * 3, az: G[1] - 0.61 * 3, bx: G[0] + 0.79 * 3, bz: G[1] + 0.61 * 3, r: 0.9 };
export const rootSolid = { ...ROOT };
PROPS.push(rootSolid);

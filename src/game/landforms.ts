// Многоуровневый ландшафт: террасные холмы, скальные гряды и низины поверх базового рельефа.
// keep(x, z) — маска 0..1 из world.ts: у троп, собеседников и предметов рельеф не меняется.
import { fbm2 } from "./noise";

export interface Mesa { x: number; z: number; r: number; h: number; steps: number }

/** террасные холмы: высота уступа ~1.1–1.4 м — берётся прыжком или двойным прыжком */
export const MESAS: Mesa[] = [
  { x: -63, z: 36, r: 15, h: 4.8, steps: 4 },
  { x: -46, z: 45, r: 10, h: 2.4, steps: 2 },
  { x: 65, z: 31, r: 15, h: 5.2, steps: 4 },
  { x: 58, z: -4, r: 13, h: 3.9, steps: 3 },
  { x: 25, z: -23, r: 10, h: 2.6, steps: 2 },
  { x: -27, z: -22, r: 9, h: 2.4, steps: 2 },
  { x: 23, z: 33, r: 8, h: 2.3, steps: 2 },
  { x: -19, z: 58, r: 10, h: 3.0, steps: 2 },
  { x: 45, z: 74, r: 14, h: 4.2, steps: 3 },
  { x: -52, z: 79, r: 13, h: 3.9, steps: 3 },
  { x: -66, z: -47, r: 15, h: 5.6, steps: 4 },
  { x: 20, z: -58, r: 11, h: 3.6, steps: 3 },
  { x: -25, z: -60, r: 11, h: 3.6, steps: 3 },
  { x: 68, z: -26, r: 11, h: 3.3, steps: 3 },
];

/** платформинг-маршруты: 5 ступеней вверх, шестая точка — смотровой пень за мостиком */
export const COURSES = ([
  [[-58,20],[-62,23],[-66,20],[-68,16],[-65,12],[-60,9]],
  [[36,66],[40,63],[44,61],[48,62],[51,59],[56,57]],
  [[38,-62],[42,-65],[46,-63],[50,-66],[52,-70],[57,-68]],
] as [number, number][][]).map((c) => c.map(([x, z], i) => ({ x, z, h: 0.9 + Math.min(i, 4) * 0.85 })));

/** низины и ложбины (глубина отрицательная) */
const HOLLOWS: [x: number, z: number, r: number, depth: number][] = [
  [-17, 27, 8, 1.3], [27, 9, 9, 1.8], [-45, -57, 11, 2.2], [68, 66, 11, 2.0], [-70, 9, 9, 1.6], [-8, 74, 8, 1.2],
];

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function landform(x: number, z: number): number {
  let h = 0;
  // искривление контура, чтобы уступы не были круглыми
  let wx = 0, wz = 0, warped = false;
  const warp = () => {
    if (warped) return;
    warped = true;
    wx = (fbm2(x * 0.14 + 11, z * 0.14) - 0.5) * 7;
    wz = (fbm2(x * 0.14, z * 0.14 + 23) - 0.5) * 7;
  };
  for (const m of MESAS) {
    if (Math.abs(x - m.x) > m.r + 5 || Math.abs(z - m.z) > m.r + 5) continue;
    warp();
    const d = Math.hypot(x + wx - m.x, z + wz - m.z);
    const k = (1 - smooth(m.r * 0.32, m.r, d)) * m.steps;
    const f = Math.floor(k);
    // пологая площадка + крутой подступенок
    const v = (m.h * (f + smooth(0.38, 0.62, k - f))) / m.steps;
    h = Math.max(h, Math.min(m.h, v));
  }
  for (const [cx, cz, r, depth] of HOLLOWS) {
    if (Math.abs(x - cx) > r + 5 || Math.abs(z - cz) > r + 5) continue;
    warp();
    h -= depth * (1 - smooth(r * 0.35, r, Math.hypot(x + wx - cx, z + wz - cz)));
  }
  return h;
}

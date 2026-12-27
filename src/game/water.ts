// Где вода и насколько там глубоко: пруд на поверхности и озеро в гротах.
import { LAKE, caveFloor } from "./cave";
import { PIER } from "./grotto/layout";
import { POND, UNDER_Y, groundHeight, pondLevel } from "./world";

export const waterLevel = (underground: boolean) => (underground ? UNDER_Y - 0.14 : pondLevel());

/** глубина под ногами, м; 0 — сухо */
export function waterDepth(x: number, z: number, underground: boolean) {
  const inside = underground ? Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 0.7 : Math.hypot(x - POND.x, z - POND.z) < POND.r + 1.6;
  if (!inside) return 0;
  return Math.max(0, waterLevel(underground) - (underground ? caveFloor(x, z) : groundHeight(x, z)));
}

/** край мостков, где сидит рыболов */
export const FISH_SEAT = { x: PIER.x - 3.9, z: PIER.z };
/** высота настила мостков; -Infinity — не над ними (совпадает с досками в grotto/Life) */
export function pierFloor(x: number, z: number) {
  const on = x < PIER.x + 0.15 && x > PIER.x - 3.95 && Math.abs(z - PIER.z) < 0.65;
  return on ? caveFloor(PIER.x, PIER.z) + 0.1 : -Infinity;
}

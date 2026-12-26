// Ущелье: направляемый маршрут к горам из пяти «тактов»
import { BLIGHTS, PLATFORMS, bites, addBlightWall } from "./blight";
import { refs, useGame } from "./store";
import { playSplash } from "./audio";

export const cx = (z: number) => Math.sin((z + 64) * 0.07) * 5;
export const HALF = 5.5;
export const baseY = (z: number) => 0.4 + Math.max(0, -64 - z) * 0.045;
export const CHASM = { from: -78, to: -90, depth: 2.5 };
export const GATE_Z = -104;
export const END_Z = -136;

/** камни через пропасть (верх вровень с берегом), боковой камень с пирамидкой */
export const STONES: [number, number][] = [[1.1, -79.8], [-1.1, -82.6], [1.1, -85.4], [-0.6, -88.2], [4.2, -83.8]].map(([dx, z]) => [cx(z) + dx, z]);
STONES.forEach(([x, z]) => PLATFORMS.push({ x, z, r: 1.15, h: CHASM.depth }));
/** гриб-батут и высокая полка с первой пирамидкой */
export const SHROOM: [number, number] = [cx(-95) - 3.5, -95];
export const LEDGE = { x: cx(-98.5) - 3.6, z: -98.5, r: 1.5, h: 2.7 };
PLATFORMS.push(LEDGE);
export const CAIRNS: [x: number, z: number, lift: number][] = [
  [LEDGE.x, LEDGE.z, LEDGE.h], [cx(-99) + 4.3, -99, 0], [STONES[4][0], STONES[4][1], CHASM.depth],
];
BLIGHTS.push([cx(-97) + 3.4, -97]);
bites.push(0);
addBlightWall(BLIGHTS.length - 1);
/** укрытия от ястреба */
export const LEAVES: [number, number][] = [[-3, -111], [3, -117], [-3, -123]].map(([dx, z]) => [cx(z) + dx, z]);
export const shadowAt = (t: number, i: number) => {
  const z = -114 - i * 6;
  return { x: cx(z) + Math.sin(t * 0.9 + i * 2.4) * 4.5, z };
};

export const gateOpen = () => [0, 1, 2].every((i) => useGame.getState().flags[`cairn${i}`]);

export function fail(toast: string) {
  const p = refs.player;
  const z = p.z < -106 ? -107 : -75;
  p.climb = null;
  p.x = cx(z); p.z = z; p.y = baseY(z) + 0.3; p.vx = p.vy = p.vz = 0; p.doubled = false;
  playSplash();
  useGame.getState().damage(1);
  useGame.getState().set({ toast });
}

/** стены маршрута и закрытые ворота */
export function rail(p: { x: number; z: number }, x: number, z: number) {
  if (z >= -63) return { x, z };
  if (p.z >= -63 && Math.abs(x - cx(z)) > HALF) return { x, z: -63 };
  if (!gateOpen() && p.z >= GATE_Z && z < GATE_Z) z = GATE_Z;
  return { x: Math.min(cx(z) + HALF - 0.4, Math.max(cx(z) - HALF + 0.4, x)), z };
}

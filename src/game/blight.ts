// Забытый уголок леса: древо-прадед, полки-ступени и заросли гнили
import { PROPS } from "./world";
import { useGame } from "./store";

export const TREE = { x: -30, z: 38 };
/** полки-ступени спиралью вокруг ствола: запрыгиваем двойным прыжком */
export const PLATFORMS = Array.from({ length: 11 }, (_, i) => {
  const a = i * 0.75;
  return { x: TREE.x + Math.sin(a) * 3.7, z: TREE.z + Math.cos(a) * 3.7, r: 1.15, h: 0.9 + i * 0.85 };
});
export const BLIGHTS: [number, number][] = [[-20, 33], [-8, -6], [12, -15], [-40, 30]];
/** ноги корневых арок над главной тропой */
export const ARCHES = [9, -13, -40];

const solid = (x: number, z: number, r: number) => ({ ax: x, az: z, bx: x + 0.01, bz: z, r });
PROPS.push(solid(TREE.x, TREE.z, 2.5));
ARCHES.forEach((z) => PROPS.push(solid(-4.2, z, 0.6), solid(4.2, z, 0.6)));
const walls: ReturnType<typeof solid>[] = [];
export function addBlightWall(i: number) {
  walls[i] = solid(BLIGHTS[i][0], BLIGHTS[i][1], 1.5);
  PROPS.push(walls[i]);
}
BLIGHTS.forEach((_, i) => addBlightWall(i));

export const bites: number[] = [0, 0, 0, 0];
export function biteBlight(i: number) {
  if (++bites[i] < 3) return useGame.getState().set({ toast: `Гниль трещит… ${bites[i]}/3` });
  useGame.getState().set({ flags: { ...useGame.getState().flags, [`blight${i}`]: true }, hearts: 12, toast: "Гниль отступила — лес задышал" });
}
// препятствие есть только пока гниль не прогрызена (в том числе после «Новой игры»)
useGame.subscribe((s) => walls.forEach((w, i) => {
  w.r = s.flags[`blight${i}`] ? 0 : 1.5;
  w.ax = w.bx = s.flags[`blight${i}`] ? 999 : BLIGHTS[i][0];
  if (!s.flags[`blight${i}`] && bites[i] >= 3) bites[i] = 0;
}));

// Лазы в стенах: сеть тесных ходов с нычками, куда помещается только Пип
import { CHAMBERS, cavePlan, BORES, BORE_Y } from "../cave";
import { refs, useGame } from "../store";
import { playJump } from "../audio";

export const CRAWL_Y = BORE_Y - 0.9; // пол лаза — на уровне отверстий в стенах
type P = [number, number];
export const NOOKS: { name: string; at: P }[] = [
  { name: "Мышиная библиотека", at: [-22, 40] }, { name: "Сонная ниша", at: [2, 45] },
  { name: "Тайник контрабандиста", at: [-6, 21] }, { name: "Корневая келья", at: [-9, -27] },
  { name: "Жучиный склад", at: [19, -24] }, { name: "Слюдяное окно", at: [22, 4] },
  { name: "Забытая кладовая", at: [43, 24] }, { name: "Капельный колодец", at: [36, 56] },
  { name: "Гнездо из перьев", at: [56, -8] },
];
const HOLE_IDS = ["home", "mushroom", "lake", "roots", "crystal", "market", "quarry", "tavern", "pools", "glow", "echo", "ice"];
// связи: имя зала — вход в стене, число — нычка
const LINKS: [string | number, string | number][] = [
  ["ice", 0], [0, "home"], [0, "lake"], ["home", 1], [1, "tavern"], ["home", 2], [2, "lake"], [2, "mushroom"],
  ["echo", 3], [3, "roots"], ["roots", 4], [4, "glow"], ["roots", 5], [5, "mushroom"], [5, "crystal"],
  ["crystal", 8], [8, "glow"], [8, "quarry"], ["quarry", 6], [6, "market"], ["market", 7], [7, "tavern"], [7, "pools"],
];

export interface Hole { id: string; x: number; z: number; dx: number; dz: number; name: string }
/** отверстие в стене зала, по возможности со стороны ближайших ходов */
export const HOLES: Hole[] = HOLE_IDS.map((id) => {
  const c = CHAMBERS.find((q) => q.id === id)!;
  const near = LINKS.filter((l) => l.includes(id)).map((l) => NOOKS[l.find((v) => v !== id) as number].at);
  const a0 = Math.atan2(near.reduce((s, p) => s + p[1] - c.z, 0), near.reduce((s, p) => s + p[0] - c.x, 0));
  for (let i = 0; i < 40; i++) {
    const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.16, dx = Math.cos(a), dz = Math.sin(a);
    for (let r = c.r - 2; r < c.r + 1.6; r += 0.1) {
      const x = c.x + dx * r, z = c.z + dz * r;
      if (cavePlan(x, z).d > -0.3) return { id, x, z, dx, dz, name: c.name };
    }
  }
  return { id, x: c.x + Math.cos(a0) * c.r, z: c.z + Math.sin(a0) * c.r, dx: Math.cos(a0), dz: Math.sin(a0), name: c.name };
});

BORES.push(...HOLES);

const node = (v: string | number): P => (typeof v === "number" ? NOOKS[v].at : [HOLES.find((h) => h.id === v)!.x, HOLES.find((h) => h.id === v)!.z]);
export const SEGMENTS = LINKS.map(([a, b]) => [node(a), node(b)] as const);

/** план лаза: <0 — внутри хода; h — высота свода */
export function crawlPlan(x: number, z: number) {
  let d = 9, h = 1.8;
  for (const [[ax, az], [bx, bz]] of SEGMENTS) {
    const ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)));
    d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t) - 0.85);
  }
  for (const n of NOOKS) {
    const q = Math.hypot(x - n.at[0], z - n.at[1]) - 2.4;
    if (q < 0.3) h = Math.max(h, 1.8 + Math.min(1.2, -q));
    d = Math.min(d, q);
  }
  for (const o of HOLES) d = Math.min(d, Math.hypot(x - o.x, z - o.z) - 1.1);
  return { d, h };
}

/** залезание: прыжок, захват края, подтягивание */
export const climbIn = { t: -1, hole: HOLES[0], out: false };
export const holeFloor = (h: Hole) => ({ x: h.x - h.dx * 1.1, z: h.z - h.dz * 1.1 });
export const hasMatches = () => !!useGame.getState().flags.g_matches;

export function useHole(id: string, out: boolean) {
  const hole = HOLES.find((h) => h.id === id)!;
  const st = useGame.getState();
  if (id === "home" && !refs.gnawed.has("blockage")) return st.set({ toast: "Лаз забит ветками. Сначала разгрызи завал у дома" });
  if (!out && !hasMatches()) return st.set({ toast: "Внутри кромешная тьма. Без спичек не полезу — их продаёт Фрося в лавке" });
  Object.assign(climbIn, { t: 0, hole, out });
  const p = refs.player;
  p.crawl = true; p.vx = p.vy = p.vz = 0; p.speed = 0;
  playJump();
}
export const inHoleY = () => CRAWL_Y;

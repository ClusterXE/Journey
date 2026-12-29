// Крупные объекты: склоны, уступы, валуны и пни. Расстановка не зависит от загрузки моделей,
// поэтому препятствия есть всегда; тропы, герои и находки остаются свободными.
import { PATHS_CLEAR, PROPS } from "./world";
import { trailDist, REWARDS } from "./trails";
import { LOOT } from "./extras";
import { COURSES } from "./landforms";
import { rng } from "./noise";

export type Solid = "bank_a" | "bank_b" | "bank_c" | "ledge_rock" | "ledge_root" | "rock_m" | "stump_us";
export const SOLIDS: { kind: Solid; x: number; z: number; ry: number; w: number }[] = [];
const r = rng(4242);
const free = (x: number, z: number) =>
  PATHS_CLEAR(x, z) && COURSES.every((c) => c.every((p) => Math.hypot(p.x - x, p.z - z) > 4)) && trailDist(x, z) > 4 && [...LOOT, ...REWARDS.map((q) => q.on)].every((q) => Math.hypot(q.x - x, q.z - z) > 3);

// [модель, штук, ширина, у края карты]
for (const [kind, n, width, edge] of [
  ["ledge_rock", 9, 9, true], ["ledge_root", 8, 10, true], ["bank_a", 6, 6, false], ["bank_b", 5, 8, false],
  ["bank_c", 6, 5.5, false], ["rock_m", 22, 2.4, false], ["stump_us", 16, 1.7, false],
] as [Solid, number, number, boolean][]) {
  for (let done = 0, tries = 0; done < n && tries < 500; tries++) {
    let x = r() * 136 - 68, z = r() * 140 - 56;
    if (edge) (r() < 0.6 ? (x = (r() < 0.5 ? -1 : 1) * (62 + r() * 10)) : (z = 82 + r() * 12));
    const ry = edge ? (Math.abs(x) > 60 ? Math.PI / 2 : 0) + (r() - 0.5) * 0.4 : r() * 6.28;
    const w = width * (0.75 + r() * 0.5), rad = w * (kind === "rock_m" || kind === "stump_us" ? 0.3 : 0.16);
    const half = Math.max(0.01, w / 2 - rad), dx = Math.cos(ry), dz = -Math.sin(ry);
    if (![-1, -0.5, 0, 0.5, 1].every((k) => free(x + dx * half * k, z + dz * half * k))) continue;
    if (SOLIDS.some((s) => Math.hypot(s.x - x, s.z - z) < (s.w + w) * 0.4)) continue;
    SOLIDS.push({ kind, x, z, ry, w });
    PROPS.push({ ax: x - dx * half, az: z - dz * half, bx: x + dx * half, bz: z + dz * half, r: rad });
    done++;
  }
}

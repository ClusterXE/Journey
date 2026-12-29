// Площадки маршрутов: пни, грибы и мостик-ветка. h — высота над землёй под площадкой
import { COURSES } from "./landforms";
import { groundHeight } from "./world";

export interface Pad { x: number; z: number; r: number; h: number; kind: "stump" | "shroom" | "bridge" }

let cache: Pad[] | null = null;
export function pads(): Pad[] {
  return (cache ??= COURSES.flatMap((c) => {
    const base = groundHeight(c[0].x, c[0].z);
    const pad = (x: number, z: number, r: number, step: number, kind: Pad["kind"]): Pad =>
      ({ x, z, r, kind, h: Math.max(0.5, base + step - groundHeight(x, z)) });
    const main = c.map((p, i) => pad(p.x, p.z, 1.45, p.h, i % 2 && i < 5 ? "shroom" : "stump"));
    const a = c[4], b = c[5];
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.4);
    const bridge = Array.from({ length: n - 1 }, (_, i) => {
      const t = (i + 1) / n;
      return pad(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.5, a.h, "bridge");
    });
    return [...main, ...bridge];
  }));
}

export const padLift = (x: number, z: number) => pads().find((p) => Math.hypot(p.x - x, p.z - z) < p.r)?.h ?? 0;

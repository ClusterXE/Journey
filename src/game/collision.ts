// Столкновения на поверхности и в гротах.
import { TREES, ROCKS, LOGS, STUMP, WORLD, groundHeight, clamp } from "./world";
import { caveWalkable } from "./cave";
import { ARCH_W } from "./Foliage";

interface Body { x: number; y: number; z: number }

export function collide(p: Body, nx: number, ny: number, nz: number) {
  let hidden = false;
  for (const t of TREES) {
    let dx = nx - t.x, dz = nz - t.z;
    const r = (t.kind === "oak" ? 1.0 : 0.75) * t.s + 0.35;
    const d = Math.hypot(dx, dz);
    if (t.hollow) {
      // сквозной лаз вдоль оси Z
      const w = ARCH_W * t.s - 0.28;
      if (Math.abs(p.x - t.x) <= w + 0.05 && Math.abs(p.z - t.z) < r + 0.4) {
        if (d < r + 0.1) { nx = t.x + clamp(dx, -w, w); hidden = d < r - 0.2; }
        continue;
      }
      if (Math.abs(dx) <= w && d < r + 0.4) continue;
    }
    if (d < r && d > 0.001) { nx = t.x + (dx / d) * r; nz = t.z + (dz / d) * r; }
  }
  for (const l of LOGS) {
    const ux = Math.sin(l.rot), uz = Math.cos(l.rot);
    const along = (nx - l.x) * ux + (nz - l.z) * uz;
    if (Math.abs(along) > l.len / 2) continue;
    const lat = (nx - l.x) * uz - (nz - l.z) * ux;
    if (ny > groundHeight(nx, nz) + l.r * 1.55) continue; // перепрыгнули
    const inner = l.r * 0.76 - 0.32, outer = l.r + 0.28;
    const was = (p.x - l.x) * uz - (p.z - l.z) * ux;
    let want = lat;
    if (Math.abs(was) <= inner + 0.12) {
      want = clamp(lat, -inner, inner);
      hidden = true;
    } else if (Math.abs(lat) < outer) want = outer * Math.sign(was || 1);
    if (want !== lat) { nx += (want - lat) * uz; nz -= (want - lat) * ux; }
  }
  for (const r of ROCKS) {
    const dx = nx - r.x, dz = nz - r.z;
    const d = Math.hypot(dx, dz);
    const rad = 0.93 * r.s + 0.25;
    if (d < rad && d > 0.001 && !(Math.abs(nx) < 3 && nz < -80)) { nx = r.x + (dx / d) * rad; nz = r.z + (dz / d) * rad; }
  }
  {
    const dx = nx - STUMP.x, dz = nz - STUMP.z, d = Math.hypot(dx, dz), rad = STUMP.r * 1.12;
    if (d < rad) { nx = STUMP.x + (dx / d) * rad; nz = STUMP.z + (dz / d) * rad; }
  }
  const b = WORLD.bounds;
  return { x: clamp(nx, b.x0, b.x1), z: clamp(nz, b.z0, b.z1), hidden };
}

export function collideCave(p: Body, nx: number, nz: number, blocked: boolean) {
  // скольжение вдоль неровной стены: пробуем повернуть шаг
  if (!caveWalkable(nx, nz, 0.45)) {
    const dx = nx - p.x, dz = nz - p.z;
    let found = false;
    for (const a of [0.5, -0.5, 1, -1, 1.45, -1.45]) {
      const c = Math.cos(a), s = Math.sin(a), k = Math.cos(a) * 0.9 + 0.1;
      const tx = p.x + (dx * c - dz * s) * k, tz = p.z + (dx * s + dz * c) * k;
      if (caveWalkable(tx, tz, 0.45)) { nx = tx; nz = tz; found = true; break; }
    }
    if (!found) { nx = p.x; nz = p.z; }
  }
  if (blocked) {
    const dx = nx - 6, dz = nz - 26, l = Math.hypot(dx, dz) || 1;
    if (l < 2.35) { nx = 6 + (dx / l) * 2.35; nz = 26 + (dz / l) * 2.35; }
  }
  return { x: nx, z: nz };
}

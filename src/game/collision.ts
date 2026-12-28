import "./solids";
import "./trails";
import { rail } from "./gorge";
// Столкновения на поверхности и в гротах.
import { TREES, ROCKS, LOGS, STUMP, PROPS, NPC_SPOTS, WORLD, groundHeight, clamp } from "./world";
import { caveWalkable } from "./cave";
import { CAVE_SOLIDS } from "./grotto/layout";
import { ARCH_W } from "./Foliage";
import { rockReady, rockTop } from "./climb";
import { WALL } from "./trails";
import { TREE as OLD_TREE } from "./blight";
import { cx as gorgeX, HALF, baseY } from "./gorge";

interface Body { x: number; y: number; z: number }

export function collide(p: Body, nx: number, ny: number, nz: number) {
  let hidden = false;
  for (const t of TREES) {
    let dx = nx - t.x, dz = nz - t.z;
    const r = trunkRadius(t) + 0.35;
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
  for (const q of PROPS) {
    const ux = q.bx - q.ax, uz = q.bz - q.az;
    const t = clamp(((nx - q.ax) * ux + (nz - q.az) * uz) / (ux * ux + uz * uz), 0, 1);
    const cx = q.ax + ux * t, cz = q.az + uz * t, d = Math.hypot(nx - cx, nz - cz), rad = q.r + 0.25;
    if (d < rad && d > 0.001) { nx = cx + ((nx - cx) / d) * rad; nz = cz + ((nz - cz) / d) * rad; }
  }
  for (let i = 0; i < ROCKS.length; i++) {
    // у загруженных валунов — настоящая форма (проверяется в Player), на них можно залезть
    if (rockReady(i)) continue;
    const r = ROCKS[i];
    const dx = nx - r.x, dz = nz - r.z;
    const d = Math.hypot(dx, dz);
    const rad = 0.93 * r.s + 0.25;
    if (d < rad && d > 0.001) { nx = r.x + (dx / d) * rad; nz = r.z + (dz / d) * rad; }
  }
  {
    const dx = nx - STUMP.x, dz = nz - STUMP.z, d = Math.hypot(dx, dz), rad = STUMP.r * 1.12;
    if (d < rad) { nx = STUMP.x + (dx / d) * rad; nz = STUMP.z + (dz / d) * rad; }
  }
  // собеседники — не призраки: сквозь них пройти нельзя
  for (const n of NPC_BODIES) {
    const dx = nx - n.x, dz = nz - n.z;
    const d = Math.hypot(dx, dz), rad = n.r + 0.3;
    if (d < rad) {
      if (d > 0.001) { nx = n.x + (dx / d) * rad; nz = n.z + (dz / d) * rad; }
      else nx = n.x + rad;
    }
  }
  const b = WORLD.bounds;
  const r = rail(p, clamp(nx, b.x0, b.x1), clamp(nz, b.z0, b.z1));
  return { ...r, hidden };
}

/** радиусы тел собеседников на поверхности (подземный жук — отдельно, он под землёй) */
const NPC_BODY_R: Record<string, number> = { elder: 0.55, mila: 0.4, frog: 0.5, sparrow: 0.3, squirrel: 0.5, hedgehog: 0.5, snail: 0.42 };
const NPC_BODIES = Object.entries(NPC_BODY_R).map(([id, r]) => ({ x: NPC_SPOTS[id as keyof typeof NPC_SPOTS].x, z: NPC_SPOTS[id as keyof typeof NPC_SPOTS].z, r }));

/** радиус ствола — общий для игрока, хищников и камеры */
export const trunkRadius = (t: { kind: string; s: number }) => ({ oak: 0.32, maple: 0.27, birch: 0.3, willow: 0.27, pine: 0.37, spruce: 0.32, giant: 0.57, sapling: 0.12, snag: 0.22 } as Record<string, number>)[t.kind] * t.s;

/**
 * Выталкивает крупное существо (лиса, змею) из деревьев, камней, брёвен и пня.
 * dirX/dirZ — желаемое направление шага: при упоре в препятствие существо огибает его, а не застревает.
 */
export function pushOutSolids(x: number, z: number, pad: number, dirX = 0, dirZ = 0, slide = 0.05) {
  const resolve = (cx: number, cz: number, rad: number) => {
    const dx = x - cx, dz = z - cz;
    const d = Math.hypot(dx, dz);
    if (d >= rad) return;
    const nxx = d > 0.001 ? dx / d : 1, nzz = d > 0.001 ? dz / d : 0;
    x = cx + nxx * rad; z = cz + nzz * rad;
    if (dirX || dirZ) {
      // касательная, согласованная с желаемым направлением
      let tx = -nzz, tz = nxx;
      if (tx * dirX + tz * dirZ < 0) { tx = -tx; tz = -tz; }
      x += tx * slide; z += tz * slide;
    }
  };
  for (const t of TREES) {
    if (Math.abs(x - t.x) > 4 * t.s + pad || Math.abs(z - t.z) > 4 * t.s + pad) continue;
    resolve(t.x, t.z, trunkRadius(t) + pad);
  }
  for (const r of ROCKS) resolve(r.x, r.z, 0.93 * r.s + pad);
  for (const q of PROPS) {
    const ux = q.bx - q.ax, uz = q.bz - q.az;
    const t = clamp(((x - q.ax) * ux + (z - q.az) * uz) / (ux * ux + uz * uz), 0, 1);
    resolve(q.ax + ux * t, q.az + uz * t, q.r + pad);
  }
  resolve(STUMP.x, STUMP.z, STUMP.r * 1.12 + pad);
  for (const l of LOGS) {
    const ux = Math.sin(l.rot), uz = Math.cos(l.rot);
    const along = clamp((x - l.x) * ux + (z - l.z) * uz, -l.len / 2, l.len / 2);
    resolve(l.x + ux * along, l.z + uz * along, l.r + pad);
  }
  const b = WORLD.bounds;
  return { x: clamp(x, b.x0, b.x1), z: clamp(z, b.z0, b.z1) };
}

/** твёрдое ли место для камеры (стволы, камни, пень), без полых арок */
function cameraSolid(x: number, y: number, z: number): boolean {
  for (const t of TREES) {
    if (Math.abs(x - t.x) > 3 * t.s || Math.abs(z - t.z) > 3 * t.s) continue;
    // тонкий молодняк камеру не толкает — он растворяется перед героем
    if (t.kind === "sapling" || t.kind === "snag") continue;
    const r = trunkRadius(t) + 0.15;
    const dx = x - t.x, dz = z - t.z;
    if (dx * dx + dz * dz >= r * r) continue;
    if (t.hollow && Math.abs(dx) <= ARCH_W * t.s + 0.1 && y < groundHeight(t.x, t.z) + 1.7 * t.s) continue;
    if (y < groundHeight(t.x, t.z) + 12 * t.s) return true;
  }
  if (y < rockTop(x, z) + 0.15) return true;
  for (let i = 0; i < ROCKS.length; i++) {
    if (rockReady(i)) continue;
    const r = ROCKS[i];
    const dx = x - r.x, dz = z - r.z, rad = 0.85 * r.s + 0.15;
    if (dx * dx + dz * dz < rad * rad && y < groundHeight(r.x, r.z) + 1.0 * r.s + 0.1) return true;
  }
  const dx = x - STUMP.x, dz = z - STUMP.z;
  return dx * dx + dz * dz < STUMP.r * STUMP.r && y < groundHeight(STUMP.x, STUMP.z) + 3.6;
}

/** точка, где камере кат-сцены не место: рельеф, стволы, камни, стены ущелья */
export function cameraBlocked(x: number, y: number, z: number): boolean {
  const g = groundHeight(x, z);
  if (y < g + 0.3 || cameraSolid(x, y, z)) return true;
  if (z < -63 && Math.abs(x - gorgeX(z)) > HALF - 0.6) return true;
  // входная арка ущелья
  if (Math.abs(z + 66) < 1.5) {
    const d = Math.hypot(x, y - baseY(-66));
    if (d > 4.8 && d < 8) return true;
  }
  if (Math.hypot(x - OLD_TREE.x, z - OLD_TREE.z) < 2.8) return true;
  return y < g + 1.9 && WALL.some(([a, b]) => Math.abs(x - a) < 1.3 && Math.abs(z - b) < 1.3);
}

/** доля пути от цели к камере (0..1), до которой камера свободна от стволов и камней */
export function cameraFreeFraction(tx: number, ty: number, tz: number, cx: number, cy: number, cz: number): number {
  let ok = 1;
  for (let i = 1; i <= 14; i++) {
    const u = i / 14;
    if (cameraSolid(tx + (cx - tx) * u, ty + (cy - ty) * u, tz + (cz - tz) * u)) { ok = (i - 1) / 14; break; }
  }
  return Math.max(0.22, ok);
}

export function collideCave(p: Body, nx: number, nz: number, blocked: boolean) {
  // постройки и жители гротов
  for (const c of CAVE_SOLIDS) {
    const dx = nx - c.x, dz = nz - c.z, d = Math.hypot(dx, dz), min = c.r + 0.28;
    if (d < min && d > 1e-4) { nx = c.x + (dx / d) * min; nz = c.z + (dz / d) * min; }
  }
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

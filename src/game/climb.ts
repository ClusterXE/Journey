// Карабканье: поверхности, по которым можно лазить (валуны, уступы террас, полки), и сама механика.
import * as THREE from "three";
import { ROCKS, groundHeight, terraceHeight } from "./world";
import { PLATFORMS } from "./blight";
import { collide } from "./collision";
import { refs } from "./store";

// ── Карта высот валунов, снятая с настоящей геометрии модели ──
const CELL = 0.1;
interface Field { x0: number; z0: number; nx: number; nz: number; h: Float32Array }
const rocks: (Field | undefined)[] = [];

export const rockReady = (i: number) => !!rocks[i];

/** растеризует треугольники модели сверху: в каждой клетке — самая высокая точка */
export function registerRock(index: number, geos: THREE.BufferGeometry[], matrix: THREE.Matrix4) {
  const tris: THREE.Vector3[] = [];
  const box = new THREE.Box3();
  for (const geo of geos) {
    const pos = geo.attributes.position, idx = geo.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(matrix);
      box.expandByPoint(v);
      tris.push(v);
    }
  }
  const nx = Math.ceil((box.max.x - box.min.x) / CELL) + 1, nz = Math.ceil((box.max.z - box.min.z) / CELL) + 1;
  const f: Field = { x0: box.min.x, z0: box.min.z, nx, nz, h: new Float32Array(nx * nz).fill(-Infinity) };
  for (let t = 0; t + 2 < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(det) < 1e-9) continue;
    const i0 = Math.ceil((Math.min(a.x, b.x, c.x) - f.x0) / CELL), i1 = Math.floor((Math.max(a.x, b.x, c.x) - f.x0) / CELL);
    const j0 = Math.ceil((Math.min(a.z, b.z, c.z) - f.z0) / CELL), j1 = Math.floor((Math.max(a.z, b.z, c.z) - f.z0) / CELL);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const x = f.x0 + i * CELL, z = f.z0 + j * CELL;
        const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det;
        const v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det;
        if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
        const y = u * a.y + v * b.y + (1 - u - v) * c.y;
        if (y > f.h[j * nx + i]) f.h[j * nx + i] = y;
      }
  }
  rocks[index] = f;
}

/** высота верха валуна в точке (−∞, если валуна нет) */
export function rockTop(x: number, z: number) {
  let top = -Infinity;
  for (let k = 0; k < ROCKS.length; k++) {
    const f = rocks[k];
    if (!f) continue;
    const i = Math.round((x - f.x0) / CELL), j = Math.round((z - f.z0) / CELL);
    if (i < 0 || j < 0 || i >= f.nx || j >= f.nz) continue;
    const h = f.h[j * f.nx + i];
    if (h > top) top = h;
  }
  return top;
}

/** поверхность, за которую можно зацепиться: валун или крутой уступ террасы (refT — терраса под героем) */
function solid(x: number, z: number, refT: number) {
  const r = rockTop(x, z);
  const terr = Math.abs(terraceHeight(x, z)) > 0.02 || Math.abs(refT) > 0.02;
  return terr ? Math.max(r, groundHeight(x, z)) : r;
}

// ── Механика ──
export interface Climb {
  mode: "wall" | "mantle";
  dx: number; dz: number; // направление «в стену»
  t: number; dur: number;
  from: THREE.Vector3; to: THREE.Vector3;
}

const HUG = 0.26; // расстояние от центра крысёнка до поверхности

/** расстояние вдоль направления до места, где поверхность выше y */
function contact(x: number, z: number, y: number, dx: number, dz: number, refT: number) {
  for (let s = -0.5; s <= 1.001; s += 0.05)
    if (solid(x + dx * s, z + dz * s, refT) > y + 0.15) return s;
  return null;
}

function startMantle(dx: number, dz: number, ex: number, ey: number, ez: number) {
  const p = refs.player;
  const rise = Math.max(0, ey - p.y);
  p.climb = {
    mode: "mantle", dx, dz, t: 0, dur: 0.28 + Math.min(0.25, rise * 0.2),
    from: new THREE.Vector3(p.x, p.y, p.z), to: new THREE.Vector3(ex, ey, ez),
  };
  p.vx = p.vy = p.vz = 0;
}

let pushT = 0;

/** пробует зацепиться: (wx, wz) — куда игрок хочет идти */
export function tryGrab(wx: number, wz: number, dt: number): boolean {
  const p = refs.player;
  const len = Math.hypot(wx, wz);
  if (len < 0.1 || p.climbCd > 0) { pushT = 0; return false; }
  const dx = wx / len, dz = wz / len;
  const refT = terraceHeight(p.x, p.z);

  // в прыжке — хватаемся за край полки
  if (!p.grounded && p.vy < 3) {
    for (const f of PLATFORMS) {
      if (Math.hypot(p.x + dx * 0.45 - f.x, p.z + dz * 0.45 - f.z) > f.r) continue;
      const d = Math.hypot(p.x - f.x, p.z - f.z), top = groundHeight(f.x, f.z) + f.h;
      if (d < f.r - 0.3 || top - p.y < 0.2 || top - p.y > 1.25) continue;
      const k = Math.max(0, f.r - 0.45) / d;
      startMantle(dx, dz, f.x + (p.x - f.x) * k, top, f.z + (p.z - f.z) * k);
      return true;
    }
  }

  const ahead = solid(p.x + dx * 0.5, p.z + dz * 0.5, refT);
  const rise = ahead - p.y;
  const isRock = rockTop(p.x + dx * 0.5, p.z + dz * 0.5) >= ahead;
  // пологий склон террасы — не стена
  if (!isRock && Math.abs(terraceHeight(p.x + dx * 0.5, p.z + dz * 0.5) - refT) < 0.2) { pushT = 0; return false; }

  if (!p.grounded) {
    if (p.vy >= 3 || rise < 0.1) return false;
    if (rise <= 1.1) {
      const ex = p.x + dx * 0.6, ez = p.z + dz * 0.6, ey = solid(ex, ez, refT);
      if (ey - p.y > 1.25 || ey === -Infinity) return false;
      startMantle(dx, dz, ex, Math.max(ey, groundHeight(ex, ez)), ez);
      return true;
    }
  } else {
    if (rise < 0.4) { pushT = 0; return false; }
    pushT += dt;
    if (pushT < 0.12) return false;
  }
  pushT = 0;
  if (contact(p.x, p.z, p.y + 0.15, dx, dz, refT) === null) return false;
  p.climb = { mode: "wall", dx, dz, t: 0, dur: 0, from: new THREE.Vector3(), to: new THREE.Vector3() };
  if (p.grounded) p.y += 0.12;
  p.vx = p.vy = p.vz = 0;
  return true;
}

export function dropClimb(cooldown = 0.45) {
  const p = refs.player;
  if (!p.climb) return;
  p.climb = null;
  p.climbCd = cooldown;
  p.takeoffY = p.y;
  p.doubled = false;
  p.jumped = false;
}

/** шаг карабканья; возвращает расход сил в секунду */
export function updateClimb(fwd: number, side: number, stamina: number, dt: number): number {
  const p = refs.player, c = p.climb!;
  p.vx = p.vy = p.vz = 0;
  p.speed = 0;
  p.grounded = false;

  if (c.mode === "mantle") {
    c.t = Math.min(1, c.t + dt / c.dur);
    const up = 1 - (1 - c.t) * (1 - c.t), over = c.t * c.t;
    p.x = THREE.MathUtils.lerp(c.from.x, c.to.x, over);
    p.z = THREE.MathUtils.lerp(c.from.z, c.to.z, over);
    p.y = THREE.MathUtils.lerp(c.from.y, c.to.y, up);
    p.climbPhase += dt * 2.5;
    if (c.t >= 1) {
      dropClimb(0.2);
      p.grounded = true;
      p.vx = c.dx * 1.2; p.vz = c.dz * 1.2;
    }
    return 3;
  }

  // спрыгнуть: оттолкнуться от стены
  if (p.climbJump) {
    p.climbJump = false;
    dropClimb(0.55);
    p.vy = 5.5; p.vx = -c.dx * 3.8; p.vz = -c.dz * 3.8;
    return 0;
  }
  if (stamina <= 0) {
    dropClimb(0.8);
    p.winded = true;
    return 0;
  }

  const refT = terraceHeight(p.x, p.z);
  // подстраиваемся под изгиб поверхности
  const yaw0 = Math.atan2(c.dx, c.dz);
  const probe = (a: number) => contact(p.x, p.z, p.y, Math.sin(yaw0 + a), Math.cos(yaw0 + a), refT) ?? 2;
  const left = probe(0.4), right = probe(-0.4);
  if (Math.abs(left - right) > 0.04) {
    const yaw = yaw0 + THREE.MathUtils.clamp((right - left) * 3, -1, 1) * 1.6 * dt;
    c.dx = Math.sin(yaw); c.dz = Math.cos(yaw);
  }

  let y = p.y + fwd * 1.7 * dt;
  let x = p.x - c.dz * side * 1.25 * dt, z = p.z + c.dx * side * 1.25 * dt;
  if (contact(x, z, y, c.dx, c.dz, refT) === null) { x = p.x; z = p.z; }
  const s = contact(x, z, y, c.dx, c.dz, refT);
  if (s !== null) {
    const k = (s - HUG) * Math.min(1, dt * 14);
    x += c.dx * k; z += c.dz * k;
  }
  const pushed = collide(p, x, y, z);
  p.x = pushed.x; p.z = pushed.z;

  const ground = groundHeight(p.x, p.z);
  const onTerrain = Math.abs(terraceHeight(p.x, p.z)) < 0.02 ? ground : -Infinity;
  p.y = y;
  p.climbPhase += (Math.abs(fwd) + Math.abs(side)) * dt * 1.9;

  // спустились до земли
  if (fwd < 0 && (y <= onTerrain + 0.02 || y <= ground + 0.02)) {
    p.y = ground;
    dropClimb();
    p.grounded = true;
    return 0;
  }
  // верх близко — подтягиваемся
  const ex = p.x + c.dx * (HUG + 0.38), ez = p.z + c.dz * (HUG + 0.38);
  const top = Math.max(solid(ex, ez, refT), groundHeight(ex, ez));
  if ((fwd > 0 && top - p.y <= 0.55) || s === null) {
    if (top >= p.y - 0.3) startMantle(c.dx, c.dz, ex, top, ez);
    else dropClimb();
  }
  return fwd || side ? 9 : 3;
}

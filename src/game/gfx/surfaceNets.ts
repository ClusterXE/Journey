// Surface nets: ровная квад-топология по объёмному полю, нормали из градиента.
// Соглашение: поле < 0 — внутри тела, нормали смотрят наружу (в воздух).

export interface NetResult { positions: Float32Array; normals: Float32Array; indices: number[] }

export function surfaceNets(
  min: [number, number, number],
  dims: [number, number, number],
  voxel: number,
  grid: Float32Array,
  gradient: (x: number, y: number, z: number) => [number, number, number]
): NetResult {
  const [nx, ny, nz] = dims;
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [];
  const corner = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          corner[c] = grid[id(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))];
          if (corner[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (let c = 0; c < 8; c++)
          for (let bit = 1; bit <= 4; bit <<= 1) {
            if (c & bit) continue;
            const v1 = corner[c], v2 = corner[c | bit];
            if (v1 < 0 === v2 < 0) continue;
            const t = v1 / (v1 - v2);
            sx += (c & 1) + (bit === 1 ? t : 0);
            sy += ((c >> 1) & 1) + (bit === 2 ? t : 0);
            sz += ((c >> 2) & 1) + (bit === 4 ? t : 0);
            n++;
          }
        cellVert[id(i, j, k)] = pos.length / 3;
        pos.push(min[0] + (i + sx / n) * voxel, min[1] + (j + sy / n) * voxel, min[2] + (k + sz / n) * voxel);
      }

  const count = pos.length / 3;
  const normals = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) {
    const g = gradient(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    normals[v * 3] = g[0] / l; normals[v * 3 + 1] = g[1] / l; normals[v * 3 + 2] = g[2] / l;
  }

  const indices: number[] = [];
  const tri = (a: number, b: number, c: number) => {
    const ax = pos[b * 3] - pos[a * 3], ay = pos[b * 3 + 1] - pos[a * 3 + 1], az = pos[b * 3 + 2] - pos[a * 3 + 2];
    const bx = pos[c * 3] - pos[a * 3], by = pos[c * 3 + 1] - pos[a * 3 + 1], bz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx;
    const d = fx * (normals[a * 3] + normals[b * 3] + normals[c * 3]) + fy * (normals[a * 3 + 1] + normals[b * 3 + 1] + normals[c * 3 + 1]) + fz * (normals[a * 3 + 2] + normals[b * 3 + 2] + normals[c * 3 + 2]);
    if (d >= 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  };
  const dist2 = (a: number, b: number) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
  const p = [0, 0, 0];
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v0 = grid[id(i, j, k)] < 0;
        for (let axis = 0; axis < 3; axis++) {
          const q = grid[id(i + (axis === 0 ? 1 : 0), j + (axis === 1 ? 1 : 0), k + (axis === 2 ? 1 : 0))] < 0;
          if (v0 === q) continue;
          const u = (axis + 1) % 3, w = (axis + 2) % 3;
          const cell = (du: number, dw: number) => {
            p[0] = i; p[1] = j; p[2] = k; p[u] -= du; p[w] -= dw;
            return cellVert[id(p[0], p[1], p[2])];
          };
          const a = cell(0, 0), b = cell(1, 0), c = cell(1, 1), d = cell(0, 1);
          if (a < 0 || b < 0 || c < 0 || d < 0) continue;
          // квад режется по короткой диагонали — равномерные треугольники
          if (dist2(a, c) <= dist2(b, d)) { tri(a, b, c); tri(a, c, d); }
          else { tri(a, b, d); tri(b, c, d); }
        }
      }
  return { positions: new Float32Array(pos), normals, indices };
}

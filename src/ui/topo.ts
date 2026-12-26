// Топографическая карта по настоящему рельефу игры: гипсометрия, отмывка, горизонтали, обрывы, вода, лес.
import { groundHeight, PATHS, POND, ROCKS, TREES, LOGS, streamCenter, fieldBounds } from "../game/world";
import { rng } from "../game/noise";

export const MAP = fieldBounds; // x0, z0, x1, z1 — север (-z) сверху
export const MAP_W = MAP.x1 - MAP.x0, MAP_H = MAP.z1 - MAP.z0;
const PX = 6; // пикселей на метр
const STEP = 0.75; // шаг сетки высот, м

let url: string | null = null;

/** уровни горизонталей: внизу каждый метр, на горе — реже */
const LEVELS = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 16, 19, 22, 25, 30, 35, 40, 45, 50];
const INDEX = new Set([0, 5, 10, 25, 40]);
const TINT: [number, string][] = [[-3, "#a99c77"], [-0.6, "#c3b58c"], [0.6, "#d7c99d"], [2, "#e2d3a6"], [3.5, "#e0c995"], [6, "#d3b47f"], [10, "#bd9b6b"], [20, "#a5845c"], [34, "#c9bca4"], [50, "#efe8d8"]];

const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
function tint(h: number) {
  let i = 1;
  while (i < TINT.length - 1 && h > TINT[i][0]) i++;
  const [a, ca] = TINT[i - 1], [b, cb] = TINT[i];
  const t = Math.max(0, Math.min(1, (h - a) / (b - a)));
  const x = hex(ca), y = hex(cb);
  return x.map((v, k) => v + (y[k] - v) * t);
}

export function topoUrl(): string {
  if (url) return url;
  const nx = Math.ceil(MAP_W / STEP) + 1, nz = Math.ceil(MAP_H / STEP) + 1;
  const h = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = groundHeight(MAP.x0 + i * STEP, MAP.z0 + j * STEP);
  const at = (i: number, j: number) => h[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];

  const cv = document.createElement("canvas");
  cv.width = MAP_W * PX; cv.height = MAP_H * PX;
  const c = cv.getContext("2d")!;

  // гипсометрическая окраска + отмывка (свет с северо-запада)
  const base = document.createElement("canvas");
  base.width = nx; base.height = nz;
  const bc = base.getContext("2d")!;
  const img = bc.createImageData(nx, nz);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * STEP), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * STEP);
      const len = Math.hypot(gx, 1, gz);
      const light = (gx * 0.55 + 0.62 + gz * 0.55) / len; // нормаль (-gx,1,-gz) · свет
      const shade = Math.max(0.55, Math.min(1.22, 0.45 + light * 0.9));
      const col = tint(h[j * nx + i]);
      img.data.set([col[0] * shade, col[1] * shade, col[2] * shade, 255], (j * nx + i) * 4);
    }
  bc.putImageData(img, 0, 0);
  c.imageSmoothingQuality = "high";
  const k = STEP * PX;
  c.drawImage(base, -k / 2, -k / 2, nx * k, nz * k);

  const X = (x: number) => (x - MAP.x0) * PX, Z = (z: number) => (z - MAP.z0) * PX;
  const r = rng(12);
  // зерно бумаги и пятна
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = r() < 0.5 ? "rgba(90,66,34,0.10)" : "rgba(255,248,220,0.14)";
    c.fillRect(r() * cv.width, r() * cv.height, 1 + r() * 2.5, 1 + r() * 2.5);
  }

  // лес: кружки крон
  c.lineWidth = 1;
  for (const t of TREES) {
    const rad = (0.5 + t.s * 0.9) * PX;
    c.fillStyle = "rgba(92,104,58,0.26)";
    c.strokeStyle = "rgba(62,70,36,0.5)";
    c.beginPath(); c.arc(X(t.x), Z(t.z), rad, 0, 6.29); c.fill(); c.stroke();
    c.fillStyle = "rgba(62,48,26,0.75)";
    c.fillRect(X(t.x) - 1, Z(t.z) - 1, 2, 2);
  }

  // горизонтали (marching squares)
  const labels: [number, number, number][] = [];
  for (const level of LEVELS) {
    const main = INDEX.has(level);
    c.strokeStyle = main ? "rgba(92,55,22,0.85)" : "rgba(112,74,36,0.45)";
    c.lineWidth = main ? 2 : 1;
    c.beginPath();
    let n = 0;
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = h[j * nx + i], b = h[j * nx + i + 1], d = h[(j + 1) * nx + i], e = h[(j + 1) * nx + i + 1];
        const lv = level + 0.03; // не попадать ровно в плоские участки
        const pts: [number, number][] = [];
        const edge = (p: number, q: number, x0: number, z0: number, x1: number, z1: number) => {
          if (p < lv === q < lv) return;
          const t = (lv - p) / (q - p);
          pts.push([X(MAP.x0 + (x0 + (x1 - x0) * t) * STEP), Z(MAP.z0 + (z0 + (z1 - z0) * t) * STEP)]);
        };
        edge(a, b, i, j, i + 1, j);
        edge(b, e, i + 1, j, i + 1, j + 1);
        edge(d, e, i, j + 1, i + 1, j + 1);
        edge(a, d, i, j, i, j + 1);
        for (let s = 0; s + 1 < pts.length; s += 2) {
          c.moveTo(...pts[s]); c.lineTo(...pts[s + 1]);
          if (main && level > 0 && ++n % 260 === 90) labels.push([pts[s][0], pts[s][1], level]);
        }
      }
    c.stroke();
  }

  // штриховка обрывов: короткие штрихи вниз по склону
  c.strokeStyle = "rgba(70,40,16,0.75)";
  c.lineWidth = 1.4;
  for (let j = 1; j < nz - 1; j += 2)
    for (let i = 1; i < nx - 1; i += 2) {
      const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * STEP), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * STEP);
      const s = Math.hypot(gx, gz);
      if (s < 0.95) continue;
      const x = X(MAP.x0 + i * STEP), z = Z(MAP.z0 + j * STEP), l = Math.min(9, s * 4.5);
      c.beginPath(); c.moveTo(x, z); c.lineTo(x - (gx / s) * l, z - (gz / s) * l); c.stroke();
    }

  // вода
  const water = (draw: () => void, width: number) => {
    c.lineCap = "round";
    c.strokeStyle = "#4c6a72"; c.lineWidth = width + 3; draw(); c.stroke();
    c.strokeStyle = "#8ba9a8"; c.lineWidth = width; draw(); c.stroke();
  };
  water(() => {
    c.beginPath();
    for (let x = MAP.x0; x <= MAP.x1; x += 2) c.lineTo(X(x), Z(streamCenter(x)));
  }, 3 * PX);
  c.fillStyle = "#8ba9a8"; c.strokeStyle = "#4c6a72"; c.lineWidth = 2;
  for (const [rr, fill] of [[POND.r, true], [POND.r * 0.72, false], [POND.r * 0.42, false]] as const) {
    c.beginPath(); c.arc(X(POND.x), Z(POND.z), rr * PX, 0, 6.29);
    if (fill) c.fill();
    c.stroke();
  }

  // тропы
  c.setLineDash([9, 6]);
  c.lineJoin = "round";
  for (const p of PATHS) {
    c.beginPath();
    p.forEach(([x, z]) => c.lineTo(X(x), Z(z)));
    c.strokeStyle = "rgba(250,240,205,0.9)"; c.lineWidth = 6; c.stroke();
    c.strokeStyle = "#6b3f1c"; c.lineWidth = 2; c.stroke();
  }
  c.setLineDash([]);

  // валуны и брёвна
  c.fillStyle = "#8f887a"; c.strokeStyle = "#453c2c"; c.lineWidth = 1.5;
  for (const o of ROCKS) {
    c.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283, rr = o.s * PX * (0.75 + r() * 0.4);
      c.lineTo(X(o.x) + Math.cos(a) * rr, Z(o.z) + Math.sin(a) * rr);
    }
    c.closePath(); c.fill(); c.stroke();
  }
  c.strokeStyle = "#5c3d1f"; c.lineCap = "round";
  for (const l of LOGS) {
    const dx = (Math.sin(l.rot) * l.len) / 2, dz = (Math.cos(l.rot) * l.len) / 2;
    c.lineWidth = l.r * PX;
    c.beginPath(); c.moveTo(X(l.x - dx), Z(l.z - dz)); c.lineTo(X(l.x + dx), Z(l.z + dz)); c.stroke();
  }

  // подписи горизонталей
  c.font = "italic 13px Philosopher, Georgia, serif";
  c.textAlign = "center"; c.textBaseline = "middle";
  for (const [x, z, level] of labels) {
    c.lineWidth = 4; c.strokeStyle = "rgba(226,212,170,0.95)"; c.strokeText(`${level}`, x, z);
    c.fillStyle = "#5c3716"; c.fillText(`${level}`, x, z);
  }

  // координатная сетка
  c.strokeStyle = "rgba(80,58,30,0.16)"; c.lineWidth = 1;
  for (let x = Math.ceil(MAP.x0 / 20) * 20; x <= MAP.x1; x += 20) { c.beginPath(); c.moveTo(X(x), 0); c.lineTo(X(x), cv.height); c.stroke(); }
  for (let z = Math.ceil(MAP.z0 / 20) * 20; z <= MAP.z1; z += 20) { c.beginPath(); c.moveTo(0, Z(z)); c.lineTo(cv.width, Z(z)); c.stroke(); }

  // края пергамента выцветают в «неизведанное»
  const edge = 16 * PX;
  const sides: [number, number, number, number, number, number, number, number][] = [
    [0, 0, edge, 0, 0, 0, edge, cv.height], [cv.width, 0, cv.width - edge, 0, cv.width - edge, 0, edge, cv.height],
    [0, 0, 0, edge, 0, 0, cv.width, edge], [0, cv.height, 0, cv.height - edge, 0, cv.height - edge, cv.width, edge],
  ];
  for (const [ax, ay, bx, by, rx, ry, w, hh] of sides) {
    const g = c.createLinearGradient(ax, ay, bx, by);
    g.addColorStop(0, "rgba(232,218,180,1)");
    g.addColorStop(1, "rgba(232,218,180,0)");
    c.fillStyle = g;
    c.fillRect(rx, ry, w, hh);
  }
  return (url = cv.toDataURL("image/jpeg", 0.9));
}

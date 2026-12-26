// Напочвенные растения: клевер, широколистник, колосья и мшистые валуны уступов.
import * as THREE from "three";
import { blade, part, paint, rockGeometry, mergeGeometries } from "./geometry";
import { rng, noise3 } from "../noise";

type V = [number, number, number];

/** куртина клевера: тройчатые сердцевидные листья на стебельках */
export function cloverGeometry() {
  const r = rng(52);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.03, 0.04, 0.085, 0.07, 0.065, 0.115);
  shape.bezierCurveTo(0.05, 0.145, 0.012, 0.135, 0, 0.11);
  shape.bezierCurveTo(-0.012, 0.135, -0.05, 0.145, -0.065, 0.115);
  shape.bezierCurveTo(-0.085, 0.07, -0.03, 0.04, 0, 0);
  const leaflet = new THREE.ShapeGeometry(shape, 6);
  leaflet.rotateX(Math.PI / 2);
  paint(leaflet, (x, _y, z, _n, c) => {
    const d = Math.hypot(x, z);
    c.set("#2f6a24").lerp(new THREE.Color("#69a83c"), d * 6);
    if (Math.abs(d - 0.065) < 0.016 || Math.abs(x) < 0.005) c.lerp(new THREE.Color("#b4d484"), 0.55);
  });
  leaflet.deleteAttribute("uv");
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 18; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.55, h = 0.1 + r() * 0.2;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, turn = r() * 6.28, s = 0.8 + r() * 0.6;
    parts.push(part(new THREE.CylinderGeometry(0.006, 0.008, h, 4), "#4f7a2a", [x, h / 2, z]));
    for (let k = 0; k < 3; k++) {
      const g = leaflet.clone();
      g.rotateX(-0.18);
      g.scale(s, s, s);
      g.rotateY(turn + (k * Math.PI * 2) / 3);
      g.translate(x, h, z);
      parts.push(g);
    }
  }
  return mergeGeometries(parts);
}

/** розетка широких листьев с жилками (подорожник, молодой лопух) */
export function broadleafGeometry() {
  const r = rng(64);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + r() * 0.6, L = 0.5 + r() * 0.55, H = 0.22 + r() * 0.4;
    const at = (u: number): V => [Math.cos(a) * L * u, H * Math.sin(u * 2.1), Math.sin(a) * L * u];
    parts.push(blade([at(0), at(0.3), at(0.65), at(1)], 0.13 + r() * 0.08, "#2e5a1e", "#6c9c34", 14, 0.07));
    parts.push(blade([at(0).map((v, k) => v + (k === 1 ? 0.01 : 0)) as V, [at(0.5)[0], at(0.5)[1] + 0.015, at(0.5)[2]], [at(0.92)[0], at(0.92)[1] + 0.012, at(0.92)[2]]], 0.012, "#9fc060", "#b8d478", 8));
  }
  return mergeGeometries(parts);
}

/** высокие колосья над травой */
export function grassHeadGeometry() {
  const r = rng(73);
  const parts: THREE.BufferGeometry[] = [];
  const grain = new THREE.SphereGeometry(1, 6, 4);
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.28, h = 0.8 + r() * 0.7, lean = 0.1 + r() * 0.3;
    const at = (u: number): V => [Math.cos(a) * lean * u * u, h * u, Math.sin(a) * lean * u * u];
    parts.push(blade([at(0), at(0.4), at(0.75), at(1)], 0.012, "#4f6e28", "#a8a455", 8));
    for (let k = 0; k < 10; k++) {
      const p = at(1 + k * 0.016);
      const side = k % 2 ? 1 : -1;
      parts.push(part(grain, k % 3 ? "#c9b065" : "#b0964e", [p[0] + Math.cos(a + 1.57) * side * 0.022, p[1] - 0.04, p[2] + Math.sin(a + 1.57) * side * 0.022], [0.2 * side, a, 0.35 * side], [0.016, 0.042, 0.016]));
    }
  }
  return mergeGeometries(parts);
}

/** валун уступа с моховой шапкой и свисающими плетями плюща */
export function ivyRockGeometry() {
  const rock = rockGeometry(4, 3);
  paint(rock, (x, y, z, ny, c) => {
    c.set("#55564f").lerp(new THREE.Color("#8a877a"), noise3(x * 2, y * 5, z * 2));
    if (ny + (noise3(x * 4, y * 4, z * 4) - 0.5) * 0.9 > 0.5) c.set("#4a6a26").lerp(new THREE.Color("#789a3a"), noise3(x * 8, y * 8, z * 8));
  });
  rock.scale(1.25, 0.95, 0.9);
  const parts: THREE.BufferGeometry[] = [rock];
  const r = rng(91);
  for (let i = 0; i < 9; i++) {
    const x = (r() - 0.5) * 1.8, l = 0.5 + r() * 0.9, z = -0.7 - r() * 0.2;
    parts.push(blade([[x, 0.6, z * 0.7], [x + (r() - 0.5) * 0.2, 0.6 - l * 0.5, z - 0.12], [x + (r() - 0.5) * 0.4, 0.6 - l, z - 0.08]], 0.07, "#4f7a2a", "#2f541c", 10, 0.6));
  }
  return mergeGeometries(parts);
}

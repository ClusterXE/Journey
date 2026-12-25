// Детерминированный value-noise (2D/3D) и генератор случайных чисел.
export function rng(seed: number) {
  seed = Math.max(1, Math.floor(seed) % 2147483647);
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function h3(x: number, y: number, z: number) {
  let n = (x | 0) * 374761393 + (y | 0) * 668265263 + (z | 0) * 1274126177;
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

const fade = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0..1 */
export function noise2(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = fade(x - xi), v = fade(y - yi);
  return mix(mix(h3(xi, yi, 0), h3(xi + 1, yi, 0), u), mix(h3(xi, yi + 1, 0), h3(xi + 1, yi + 1, 0), u), v);
}

/** 0..1 */
export function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
  return mix(
    mix(mix(h3(xi, yi, zi), h3(xi + 1, yi, zi), u), mix(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u), v),
    mix(mix(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u), mix(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u), v),
    w
  );
}

export function fbm2(x: number, y: number, octaves = 3) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < octaves; i++) {
    s += noise2(x, y) * a;
    n += a;
    a *= 0.5;
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.3;
  }
  return s / n;
}

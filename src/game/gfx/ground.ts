// Восемь грунтов в двух массивах текстур: всего два сэмплера на всю землю
import * as THREE from "three";

export const ground = { uG: { value: null as THREE.DataArrayTexture | null }, uGN: { value: null as THREE.DataArrayTexture | null }, uPhOn: { value: 0 } };
const SIZE = 1024;
// 0 лесная земля, 1 мшистое болото, 2 каменистая, 3 грязь с сорняками, 4 дикая трава, 5 травянистая, 6 листва, 7 грязь
const FILES = [["q/g0", "q/g0n"], ["q/g1", "q/g1n"], ["q/g2", "q/g2n"], ["q/g3", "q/g3n"], ["q/g4", "q/g4n"], ["q/g5", "q/g5n"], ["leaves", "leaves_nr"], ["mud", "mud_nr"]];

async function pack(column: 0 | 1) {
  const data = new Uint8Array(SIZE * SIZE * 4 * FILES.length);
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  await Promise.all(FILES.map(async (f, i) => {
    const img = await createImageBitmap(await (await fetch(`./assets/${f[column]}.webp`)).blob(), { resizeWidth: SIZE, resizeHeight: SIZE });
    ctx.drawImage(img, 0, 0);
    data.set(ctx.getImageData(0, 0, SIZE, SIZE).data, i * SIZE * SIZE * 4);
  }));
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, FILES.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (column === 0) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

let started = false;
export function loadGround() {
  if (started) return;
  started = true;
  Promise.all([pack(0), pack(1)]).then(([a, n]) => { ground.uG.value = a; ground.uGN.value = n; ground.uPhOn.value = 1; })
    .catch((e) => console.error("Грунты не загрузились", e));
}

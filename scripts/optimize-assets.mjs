import { NodeIO } from "@gltf-transform/core"; import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { weld, simplifyPrimitive, prune } from "@gltf-transform/functions"; import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp"; import fs from "node:fs";
await MeshoptSimplifier.ready;
// Пересборка public/assets из исходников Poly Haven. Положите модели в assets_src/models, текстуры в assets_src/textures.
// npm i -D @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer sharp
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), R = "./assets_src/", O = "./public/assets/";
fs.mkdirSync(O, { recursive: true });
const tris = (p) => p.getIndices().getCount() / 3;
/** прореживание кроны: оставляем каждый k-й листок (связный кусок) и увеличиваем его */
function thin(doc, p, target) {
  const k = tris(p) / target; if (k <= 1) return;
  const idx = p.getIndices().getArray(), pos = p.getAttribute("POSITION"), n = pos.getCount();
  const up = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < idx.length; i += 3) { up[find(idx[i + 1])] = find(idx[i]); up[find(idx[i + 2])] = find(idx[i]); }
  const isl = new Map(); for (let i = 0; i < idx.length; i += 3) { const r = find(idx[i]); if (!isl.has(r)) isl.set(r, []); isl.get(r).push(i); }
  const roots = [...isl.keys()]; let seed = 1; const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const keep = new Set(roots.filter(() => rand() < 1 / k)), grow = Math.min(3.2, Math.sqrt(k) * 0.85);
  const c = new Map(), v = [0, 0, 0];
  for (let i = 0; i < n; i++) { const r = find(i); if (!keep.has(r)) continue; pos.getElement(i, v); const a = c.get(r) ?? [0, 0, 0, 0]; a[0] += v[0]; a[1] += v[1]; a[2] += v[2]; a[3]++; c.set(r, a); }
  const out = [], map = new Map(), order = [];
  for (const r of keep) for (const i of isl.get(r)) for (let j = 0; j < 3; j++) { const q = idx[i + j]; if (!map.has(q)) { map.set(q, order.length); order.push(q); } out.push(map.get(q)); }
  for (const s of p.listSemantics()) {
    const a = p.getAttribute(s), size = a.getElementSize(), data = new Float32Array(order.length * size), e = [];
    order.forEach((q, i) => { a.getElement(q, e); if (s === "POSITION") { const m = c.get(find(q)); for (let d = 0; d < 3; d++) e[d] = m[d] / m[3] + (e[d] - m[d] / m[3]) * grow; } data.set(e.slice(0, size), i * size); });
    p.setAttribute(s, doc.createAccessor().setType(a.getType()).setArray(data));
  }
  p.setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(out)));
}
async function build(name, out, budget, tex = 512) {
  const d = await io.read(`${R}models/${name}/${name}_1k.gltf`);
  await d.transform(weld());
  const prims = d.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
  const total = prims.reduce((s, p) => s + tris(p), 0);
  for (const p of prims) {
    const mat = p.getMaterial(), cut = mat.getAlphaMode() !== "OPAQUE";
    const target = Math.max(100, (budget * tris(p)) / total);
    if (cut) thin(d, p, target);
    else if (tris(p) > target) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: target / tris(p), error: 1 });
  }
  for (const mat of d.getRoot().listMaterials()) {
    const cut = mat.getAlphaMode() !== "OPAQUE", base = mat.getBaseColorTexture(), nor = mat.getNormalTexture();
    mat.setMetallicRoughnessTexture(null).setOcclusionTexture(null).setRoughnessFactor(0.85).setMetallicFactor(0);
    if (base) {
      const img = sharp(Buffer.from(base.getImage())).resize(tex, tex);
      if (cut) {
        const { data } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const rgba = Buffer.alloc(tex * tex * 4);
        for (let i = 0; i < tex * tex; i++) { const [r, g, b] = data.subarray(i * 3, i * 3 + 3); rgba.set([r, g, b, Math.max(r, g, b) > 24 ? 255 : 0], i * 4); }
        base.setImage(await sharp(rgba, { raw: { width: tex, height: tex, channels: 4 } }).webp({ quality: 85 }).toBuffer());
        mat.setAlphaMode("MASK").setAlphaCutoff(0.5).setDoubleSided(true);
      } else base.setImage(await img.webp({ quality: 80 }).toBuffer());
      base.setMimeType("image/webp");
    }
    if (nor) nor.setImage(await sharp(Buffer.from(nor.getImage())).resize(tex / 2, tex / 2).webp({ quality: 85 }).toBuffer()).setMimeType("image/webp");
  }
  d.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === "EXT_texture_webp")).setRequired(true);
  await d.transform(prune());
  d.getRoot().listBuffers().slice(1).forEach((b) => b.dispose());
  await io.write(`${O}${out}.glb`, d);
  console.log(out, Math.round(total), "->", Math.round(prims.reduce((s, p) => s + tris(p), 0)), (fs.statSync(`${O}${out}.glb`).size / 1e6).toFixed(1) + "MB");
}
await build("tree_small_02", "tree", 36000);
await build("tree_small_02", "tree_far", 6000, 256);
await build("searsia_lucida", "bush", 9000);
await build("rock_moss_set_01", "rocks_a", 9000);
await build("rock_moss_set_02", "rocks_b", 7000);
await build("tree_stump_01", "stump", 4000);
await build("bark_debris_01", "debris", 3200);
await build("flower_heliophila", "flower", 4500);
await build("celandine_01", "celandine", 4000);
await build("grass_medium_01", "grass_a", 9000);
await build("grass_medium_02", "grass_b", 3500);
await build("grass_bermuda_01", "grass_c", 941, 256);
await build("moss_01", "moss", 204);
const T = R + "textures/";
for (const [f, out] of [["brown_mud_leaves/brown_mud_leaves_01_diff_1k", "mud"], ["forest_leaves_02/forest_leaves_02_diffuse_1k", "leaves"]])
  await sharp(`${T}${f}.jpg`).webp({ quality: 82 }).toFile(`${O}${out}.webp`);

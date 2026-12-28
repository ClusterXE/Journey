import { NodeIO } from "@gltf-transform/core"; import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { weld, prune } from "@gltf-transform/functions"; import sharp from "sharp"; import fs from "node:fs";
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), P = "./assets_src/", O = "./public/assets/q/";
// исходники лежат в assets_src; нужны: npm i -D @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions sharp
fs.mkdirSync(O, { recursive: true });
const tris = (n) => n.getMesh().listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
async function model(src, out, color = 512) {
  let dir = `${P}models/${src}/`, f = fs.readdirSync(dir).find((x) => x.endsWith(".gltf"));
  if (fs.existsSync(dir + "standard")) { dir += "standard/"; f = fs.readdirSync(dir)[0]; }
  const d = await io.read(dir + f);
  let nodes = d.getRoot().listNodes().filter((n) => n.getMesh());
  if (nodes.some((n) => /_LOD1$/.test(n.getName()))) {
    const base = nodes.filter((n) => !/_LOD\d$/.test(n.getName()) && !/billboard/i.test(n.getName()));
    const keep = base.slice(0, 6).map((b) => (tris(b) <= 2000 ? b : nodes.find((n) => n.getName() === b.getName() + "_LOD1") ?? b));
    nodes.filter((n) => !keep.includes(n)).forEach((n) => n.dispose());
  }
  await d.transform(weld(), prune());
  for (const p of d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()))
    for (const s of p.listSemantics()) if (!["POSITION", "NORMAL", "TEXCOORD_0"].includes(s)) p.setAttribute(s, null);
  for (const m of d.getRoot().listMaterials()) {
    const cut = m.getAlphaMode() !== "OPAQUE", base = m.getBaseColorTexture(), nor = m.getNormalTexture();
    m.setMetallicRoughnessTexture(null).setOcclusionTexture(null).setRoughnessFactor(0.85).setMetallicFactor(0);
    for (const e of m.listExtensions()) e.dispose();
    if (base) base.setImage(await sharp(Buffer.from(base.getImage())).resize(color, color).webp({ quality: 82 }).toBuffer()).setMimeType("image/webp").setURI("");
    if (nor) nor.setImage(await sharp(Buffer.from(nor.getImage())).resize(color / 2, color / 2).removeAlpha().webp({ quality: 85 }).toBuffer()).setMimeType("image/webp").setURI("");
    if (cut) m.setAlphaMode("MASK").setAlphaCutoff(0.4).setDoubleSided(true);
  }
  d.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === "EXT_texture_webp")).setRequired(true);
  await d.transform(prune());
  d.getRoot().listBuffers().slice(1).forEach((b) => b.dispose());
  await io.write(`${O}${out}.glb`, d);
  console.log(out, (fs.statSync(`${O}${out}.glb`).size / 1e6).toFixed(2));
}
for (const [s, o, c] of [
  ["apples_pack_tl2kealva_gltf_mid", "apples"], ["bitten_apple_tgyociqpa_gltf_low", "apple_bitten", 256],
  ["bolete_mushrooms_pdvcb_gltf_low", "bolete"], ["forest_american_wild_mushroom_set_04_zk5lajg_gltf_low", "wildshroom"],
  ["scatter_mushroom_set_rlms3_gltf_low", "scattershroom"], ["spotted_red_mushrooms_rdlvw_gltf_low", "redshroom"],
  ["bush_europeanspindle_set_01_wk1ncbxja_ue_low", "spindle", 1024], ["dead_shrubs_vdknafgha_ue_low", "deadshrub"],
  ["field_poppy_vmcobd0ja_ue_low", "poppy"], ["periwinkle_tfclbger_ue_low", "periwinkle"], ["white_everlasting_ucvobbbia_ue_low", "everlasting"], ["xeric_grass_xjfgdhaqx_ue_low", "xeric"],
  ["forest_american_tree_stump_wood_medium_01_wgvebi1s_gltf_low", "stump_us"],
  ["forest_european_broadleaf_ground_rock_m_03_xlnmdass_gltf_low", "rock_m"], ["forest_european_broadleaf_ground_rock_s_01_xlpgfgm_gltf_low", "rock_s1"], ["forest_european_broadleaf_ground_rock_s_02_xlokcfv_gltf_low", "rock_s2"],
  ["forest_european_broadleaf_ground_root_m_whgjef2s_gltf_low", "root_m"], ["forest_european_broadleaf_ground_root_s_xlridbe_gltf_low", "root_s"],
  ["mossy_embankment_thxwahida_gltf_low", "bank_a", 1024], ["mossy_embankment_tjulaamfa_gltf_low", "bank_b", 1024], ["mossy_embankment_tkvsei1fa_gltf_low", "bank_c", 1024],
  ["nordic_forest_ledge_moss_small_02_tlnvecpfa_gltf_low", "ledge_moss"], ["nordic_forest_ledge_rock_large_xfpkee1_gltf_mid", "ledge_rock", 1024], ["nordic_forest_ledge_root_large_xj1odjt_ue_mid", "ledge_root", 1024],
]) await model(s, o, c);
const T = P + "textures/";
const sets = ["forest_european_broadleaf_ground_dirt_fine_01_xlpnffacc_2k_ue_mid", "mossy_swamp_ground_umphfdgdy_2k_ue_mid", "stony_soil_sbhjy2p0_2k_ue_mid", "weedy_cracked_mud_vgxlafi_2k_ue_mid", "wild_grass_rm5kpip0_2k_ue_mid", "grassy_soil_rmciopp0_1k_ue_low"];
for (let i = 0; i < sets.length; i++) {
  const dir = `${T}${sets[i]}/Textures/`, f = (k) => dir + fs.readdirSync(dir).find((x) => new RegExp(`_${k}\\.`).test(x));
  await sharp(f("B")).resize(1024, 1024).removeAlpha().webp({ quality: 80 }).toFile(`${O}g${i}.webp`);
  const n = await sharp(f("N")).resize(1024, 1024).removeAlpha().raw().toBuffer(), orm = await sharp(f("ORM")).resize(1024, 1024).removeAlpha().raw().toBuffer();
  for (let q = 0; q < 1024 * 1024; q++) n[q * 3 + 2] = orm[q * 3 + 1];
  await sharp(n, { raw: { width: 1024, height: 1024, channels: 3 } }).webp({ quality: 85 }).toFile(`${O}g${i}n.webp`);
}
// public/assets/q/mantel.webp собран из BaseColor + Opacity набора Alpine Lady's Mantle

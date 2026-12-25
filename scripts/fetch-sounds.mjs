// Скачивает самые популярные CC0-звуки с freesound.org в public/sounds
// Запуск: node scripts/fetch-sounds.mjs
import { mkdir, writeFile } from "node:fs/promises";

const WANT = {
  step: "footstep grass single", gnaw: "wood crunch bite", jump: "jump whoosh", hurt: "small animal squeak",
  pickup: "item pickup", quest: "success chime", growl: "animal growl", splash: "water splash small", forest: "forest birds ambience loop",
};
const credits = [];
await mkdir("public/sounds", { recursive: true });
for (const [name, q] of Object.entries(WANT)) {
  const url = "https://freesound.org/search/?" + new URLSearchParams({ q, f: 'license:"Creative Commons 0"', s: "Downloads (most first)", g: "1" });
  const html = await (await fetch(url)).text();
  const mp3 = html.match(/data-mp3="([^"]+)"/)?.[1]?.replace("-lq.", "-hq.");
  if (!mp3) { console.log(name, "— не найдено, останется синтезированный звук"); continue; }
  const res = await fetch(mp3);
  if (!res.ok) { console.log(name, "— ошибка", res.status); continue; }
  await writeFile(`public/sounds/${name}.mp3`, Buffer.from(await res.arrayBuffer()));
  credits.push(`${name}: ${mp3} (поиск: ${url})`);
  console.log(name, "✓");
}
await writeFile("public/sounds/CREDITS.txt", "freesound.org, CC0\n" + credits.join("\n") + "\n");

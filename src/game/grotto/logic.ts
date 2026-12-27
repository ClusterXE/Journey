import { HOLES, holeFloor, useHole } from "./burrows";
import { hunt, fishing } from "./hunt";
import { CHAMBERS } from "../cave";
// Жизнь в гротах: разговоры, лавка, подработки и азартные игры.
import { NPC_SPOTS } from "../world";
import { refs, useGame, STAMINA_MAX, type DialogueLine, type DialogueState } from "../store";
import { playGnaw, playPickup, playQuest } from "../audio";
import { animLocked, burst, playAnim } from "../anim/state";
import { caveFloor } from "../cave";
import { BEDS, CAMPFIRE, CRATES, FISHING_SPOT, SHOP, SPOTS, VEINS, type GrottoNpcId } from "./layout";

export const ORE_HITS = 4;
const ORE_REGROW = 40, BED_REGROW = 35, REST_COOLDOWN = 60;

/** состояние рабочих точек (читается 3D-сценой каждый кадр) */
export const grotto = {
  veins: VEINS.map(() => ({ hits: 0, readyAt: 0, shake: 0 })),
  beds: BEDS.map(() => 0), // refs.time, когда гриб снова вырастет
  restAt: 0,
};

export function resetGrotto() {
  grotto.veins.forEach((v) => { v.hits = 0; v.readyAt = 0; v.shake = 0; });
  grotto.beds.fill(0);
  grotto.restAt = 0;
}

// ── Лавка ──────────────────────────────────────────────────────────────
export interface ShopItem { id: string; name: string; desc: string; price: number; once?: boolean }

export const SHOP_ITEMS: ShopItem[] = [
  { id: "g_matches", name: "Коробок спичек", desc: "Без огня в лазы не сунешься", price: 6, once: true },
  { id: "g_rod", name: "Простенькая удочка", desc: "Ивовый прут и паутинка: весь улов — твой", price: 10, once: true },
  { id: "brew", name: "Ягодный взвар", desc: "Восстанавливает три сердца", price: 8 },
  { id: "bar", name: "Ореховая плитка", desc: "Полностью возвращает силы", price: 4 },
  { id: "g_boots", name: "Мшистые обмотки", desc: "Шаг тише: хищники замечают на треть медленнее", price: 35, once: true },
  { id: "g_stone", name: "Точильный камешек", desc: "Зубы острее: грызть на 40% быстрее", price: 25, once: true },
  { id: "g_lamp", name: "Светлячковый фонарик", desc: "Яркий свет в норах и ночью", price: 20, once: true },
  { id: "g_flask", name: "Берестяная фляга", desc: "Силы восстанавливаются на треть быстрее", price: 30, once: true },
];

export function buy(item: ShopItem): string {
  const st = useGame.getState();
  if (item.once && st.flags[item.id]) return "Это у тебя уже есть.";
  if (st.coins < item.price) return "Не хватает медяков. Загляни к Кузьме — работа всегда найдётся.";
  if (item.id === "brew") {
    if (st.hearts >= 12) return "Ты и так здоров. Прибереги медяки.";
    st.heal(6);
  }
  if (item.id === "bar") {
    if (st.stamina >= STAMINA_MAX) return "Сил у тебя через край.";
    st.set({ stamina: STAMINA_MAX, });
  }
  if (item.once) st.addFlag(item.id);
  st.set({ coins: st.coins - item.price });
  playPickup();
  return `Куплено: ${item.name}.`;
}

export function earn(n: number, why: string) {
  const st = useGame.getState();
  st.set({ coins: st.coins + n, toast: `${why}: +${n} мед.` });
  playPickup();
}

// ── Разговоры ──────────────────────────────────────────────────────────
const npc = (text: string, emote?: DialogueLine["emote"]): DialogueLine => ({ speaker: "npc", text, emote });
const hero = (text: string, emote?: DialogueLine["emote"]): DialogueLine => ({ speaker: "hero", text, emote });

interface Talker { name: string; color: string; label: string; first: DialogueLine[]; again: DialogueLine[][]; then?: string }

export const TALKERS: Record<GrottoNpcId, Talker> = {
  g_khrap: { name: "Храп", color: "#a8d8c8", label: "Поговорить: Храп", first: [npc("Ммм… ещё пять минуточек… до весны.")], again: [[npc("Хр-р… репейник… не трогай репейник…")]] },
  g_duna: { name: "Дуня", color: "#a8d8c8", label: "Поговорить: Дуня", first: [npc("Залезай в воду! Горы никуда не денутся.")], again: [[npc("Вода сегодня как суп. Только без лука.")]] },
  g_bulk: { name: "Булька", color: "#a8d8c8", label: "Поговорить: Булька", first: [npc("Я тут с осени. Кажется, уже сварился.")], again: [[npc("Пузыри считаешь? Я сбился на тысяче.")]] },
  g_iskra: { name: "Искра", color: "#a8d8c8", label: "Поговорить: Искра", first: [npc("Поймай всех десять светлячков, пока я досчитаю!")], again: [[npc("Они любят, когда за ними бегают.")]] },
  g_gul: { name: "Гул", color: "#a8d8c8", label: "Поговорить: Гул", first: [npc("Крикни — и пещера ответит. Повтори за ней!")], again: [[npc("Эхо сегодня в настроении.")]] },
  g_zyab: { name: "Зяблик", color: "#a8d8c8", label: "Поговорить: Зяблик", first: [npc("Х-холодно… разбуди, когда оттает.")], again: [[npc("З-з-з…")]] },
  g_sosul: { name: "Сосулька", color: "#a8d8c8", label: "Поговорить: Сосулька", first: [npc("Тут всё хранится вечно. Даже мои обиды.")], again: [[npc("По стенам есть лазы. Жми E у отверстия.")]] },
  g_lapa: { name: "Лапка", color: "#a8d8c8", label: "Поговорить: Лапка", first: [npc("Мне снится, что я летаю на листе…")], again: [[npc("…ещё кружочек…")]] },
  g_frosya: {
    name: "Лавочница Фрося", color: "#f0b86a", label: "Поговорить с Фросей", then: "g_openShop",
    first: [
      npc("Ой, живой покупатель! Да ещё с поверхности — вон репейник в ушах.", "excited"),
      hero("Я иду в город. За гору."),
      npc("В город… Все туда идут. А медяки у тебя есть? Город городом, а взвар сам себя не купит."),
      npc("Заработать можно: руда у Кузьмы, грибы у Сони, рыба у деда Налима. Ну, гляди товар.", "explain"),
    ],
    again: [[npc("Свежий взвар, сухие обмотки! Выбирай.")], [npc("Вернулся! Значит, товар хороший. Или идти дальше страшно?")]],
  },
  g_kuzma: {
    name: "Прораб Кузьма", color: "#d9c27a", label: "Поговорить с Кузьмой", then: "g_job",
    first: [
      npc("Стой, где каска? А, ты не мой. Жаль — руки нужны."),
      npc("Жилы светятся вдоль стен. Бей, пока не расколется, — плачу сразу.", "explain"),
      npc("А хочешь больше — снеси ящик лавочнице Фросе. Десять медяков."),
      hero("Беру ящик."),
    ],
    again: [[npc("Ящик у меня всегда найдётся. Держи, да не тряси.")], [npc("Фрося опять просит руду. Понесёшь?")]],
  },
  g_sonya: {
    name: "Грибница Соня", color: "#8fe0b0", label: "Поговорить с Соней",
    first: [
      npc("Тише… Они растут. Слышишь?", "think"),
      hero("Грибы?"),
      npc("Они самые. Собирай только те, что светятся в полный рост. За каждый — медяк."),
      npc("Торопить их бесполезно. Меня вот тоже никто не торопил — и ничего, выросла.", "nod"),
    ],
    again: [[npc("Срезал? Подожди — нарастут снова. Всё нарастает, если дать время.")]],
  },
  g_nalim: {
    name: "Дед Налим", color: "#8cc6ee", label: "Поговорить с дедом Налимом",
    first: [
      npc("Садись на мостки. Рыба любит терпеливых."),
      npc("Как увидишь, что поплавок в светлой воде, — подсекай. Раньше или позже — уйдёт.", "explain"),
      hero("А если не клюёт?"),
      npc("Тогда просто сидишь у воды. Тоже, знаешь, неплохое занятие."),
    ],
    again: [[npc("Тихая вода сегодня. Забрасывай.")]],
  },
  g_pelageya: {
    name: "Хозяйка Пелагея", color: "#ff9f6b", label: "Поговорить с Пелагеей",
    first: [
      npc("Проходи к огню, малыш. Тут не спрашивают, куда идёшь и зачем.", "explain"),
      npc("Посиди у костра — отпустит. Здоровье и силы вернутся."),
    ],
    again: [[npc("Похлёбка на огне. Грейся.")], [npc("Ты бледный под шерстью. Садись к костру.")]],
  },
  g_nil: {
    name: "Молчун Нил", color: "#c5b0f0", label: "Поговорить с Нилом",
    first: [
      npc("Тоже идёшь в Тёплый Город? Я дошёл до полпути и сел здесь.", "think"),
      hero("Почему?"),
      npc("Вдруг понял, что не знаю, зачем мне туда. Нора пустая, город чужой, а я — посередине."),
      hero("И что теперь?"),
      npc("Ничего. Чиню фонари. Оказалось, когда кому-то светло, вопрос «зачем» шумит тише.", "nod"),
      npc("Ответ не обязан найтись до того, как ты пойдёшь дальше. Иногда он догоняет в дороге."),
    ],
    again: [
      [npc("Сегодня починил два фонаря. Хороший день.", "nod")],
      [npc("Если тяжело — не решай всё сразу. Дойди до следующего огонька.")],
      [npc("Фрося вчера спросила, как я. Давно не спрашивали. Оказалось, отвечать — приятно.")],
    ],
  },
  g_us: {
    name: "Ус Напёрсточник", color: "#e88aa0", label: "Поговорить с Усом", then: "g_openShells",
    first: [
      npc("Три жёлудевые шляпки, одно зёрнышко. Ставка — три медяка, выигрыш — вдвое!", "excited"),
      npc("Никакого обмана. Почти. Следи за шляпками."),
    ],
    again: [[npc("Сыграем? Зёрнышко скучает.")]],
  },
};

const talkCount: Record<string, number> = {};

function talk(id: GrottoNpcId) {
  const st = useGame.getState();
  const t = TALKERS[id];
  const met = st.flags[`g_seen_${id}`];
  const n = (talkCount[id] = (talkCount[id] ?? 0) + 1);
  const lines = met ? t.again[n % t.again.length] : t.first;
  if (!met) st.addFlag(`g_seen_${id}`);
  // камера диалога берёт позицию собеседника из NPC_SPOTS
  Object.assign(NPC_SPOTS, { [id]: { x: SPOTS[id].x, z: SPOTS[id].z } });
  const d: DialogueState = { npcId: id, npcName: t.name, npcColor: t.color, lines, index: 0, onDone: t.then };
  st.startDialogue(d);
}

// ── Точки взаимодействия ───────────────────────────────────────────────
export interface GrottoSpot { id: string; x: number; z: number; r: number; label: string }

export function grottoSpots(): GrottoSpot[] {
  const st = useGame.getState();
  const out: GrottoSpot[] = Object.entries(SPOTS).map(([id, s]) => ({ id, x: s.x, z: s.z, r: 2.4, label: TALKERS[id as GrottoNpcId].label }));
  out.push({ id: "shop", x: SHOP.x, z: SHOP.z - 1.1, r: 2.2, label: st.carry ? "Отдать ящик Фросе" : "Открыть лавку" });
  out.push({ id: "fish", ...FISHING_SPOT, r: 2.2, label: "Порыбачить" });
  out.push({ id: "rest", ...CAMPFIRE, r: 3, label: "Отдохнуть у костра" });
  if (!st.carry) out.push({ id: "crate", ...CRATES, r: 2.2, label: "Взять ящик (доставка Фросе)" });
  VEINS.forEach((v, i) => {
    const s = grotto.veins[i];
    if (s.readyAt <= refs.time) out.push({ id: `vein${i}`, ...v, r: 2, label: `Бить по жиле (${s.hits}/${ORE_HITS})` });
  });
  BEDS.forEach((b, i) => {
    if (grotto.beds[i] <= refs.time) out.push({ id: `bed${i}`, ...b, r: 1.5, label: "Срезать гриб" });
  });
  for (const h of HOLES) out.push({ id: `hole_${h.id}`, ...holeFloor(h), r: 2.3, label: st.flags.g_matches ? "Залезть в лаз" : "Тьма внутри: нужны спички" });
  const hall = (id: string) => CHAMBERS.find((c) => c.id === id)!;
  out.push({ id: "bath", x: hall("pools").x, z: hall("pools").z, r: 2.4, label: "Искупаться" });
  out.push({ id: "hunt", x: hall("glow").x, z: hall("glow").z, r: 2.4, label: "Ловить светлячков" });
  out.push({ id: "echo", x: hall("echo").x, z: hall("echo").z, r: 2.4, label: "Сыграть с эхом" });
  return out;
}

/** середина первой тёплой купальни (совпадает с around("pools") в DepthsScene) */
function bathSpot() {
  const c = CHAMBERS.find((q) => q.id === "pools")!;
  const r = c.r * 0.45 * 0.5;
  return { x: c.x + r, z: c.z };
}

export function grottoInteract(id: string) {
  const st = useGame.getState();
  if (animLocked() || refs.player.actT > 0) return;
  if (id.startsWith("hole_")) return useHole(id.slice(5), false);
  if (id === "bath") { const b = bathSpot(); Object.assign(refs.player, { x: b.x, z: b.z, y: caveFloor(b.x, b.z), vx: 0, vz: 0, speed: 0, act: "bathe", actT: 8 }); st.set({ hearts: 12, stamina: STAMINA_MAX, toast: "Тёплая вода смыла усталость" }); playQuest(); return; }
  if (id === "hunt") { hunt.left = 45; hunt.got = 0; st.set({ toast: "45 секунд! Лови светлячков" }); return; }
  if (id === "echo") { st.set({ flags: { ...st.flags, g_echo: true }, mini: true }); return; }
  if (id === "shop") {
    if (st.carry) {
      st.set({ carry: false });
      earn(10, "Ящик доставлен");
      playQuest();
    } else openPanel("shop");
  } else if (id === "fish") {
    fishing.borrowed = false;
    if (st.flags.g_rod) return openPanel("fishing");
    Object.assign(NPC_SPOTS, { g_nalim: { x: SPOTS.g_nalim.x, z: SPOTS.g_nalim.z } });
    st.startDialogue({ npcId: "g_nalim", npcName: TALKERS.g_nalim.name, npcColor: TALKERS.g_nalim.color, index: 0, lines: [
      npc("Рыбачить без удочки? Лапой, что ли? Могу одолжить свою. Только улов — мой. Весь."),
      { speaker: "hero", text: "…", emote: "think", choices: [
        ["Давай. Рыба твоя, а я хоть научусь.", "Вот это разговор. Подсекай, когда поплавок в зелёном.", "g_borrow"],
        ["Нет уж, куплю свою.", "Хозяйское дело. У Фроси есть простенькие."],
      ] },
    ] });
  }
  else if (id === "crate") {
    st.set({ carry: true, toast: "Ящик на спине. Неси к лавке на Подземном торге" });
    playPickup();
  } else if (id === "rest") {
    if (refs.time < grotto.restAt) st.set({ toast: "Ты уже отдохнул. Дай огню разгореться" });
    else {
      grotto.restAt = refs.time + REST_COOLDOWN;
      const p = refs.player;
      const d = Math.hypot(p.x - CAMPFIRE.x, p.z - CAMPFIRE.z) || 1;
      p.x = CAMPFIRE.x + ((p.x - CAMPFIRE.x) / d) * 1.35;
      p.z = CAMPFIRE.z + ((p.z - CAMPFIRE.z) / d) * 1.35;
      p.yaw = Math.atan2(CAMPFIRE.x - p.x, CAMPFIRE.z - p.z);
      p.vx = p.vz = p.speed = 0;
      p.act = "rest"; p.actT = 5;
      st.set({ hearts: 12, stamina: STAMINA_MAX, toast: "Тепло, треск веток… Здоровье и силы восстановлены" });
      playQuest();
    }
  } else if (id.startsWith("vein")) {
    const i = Number(id.slice(4)), v = grotto.veins[i], at = VEINS[i];
    // удар засчитывается в тот момент, когда кирка касается камня
    playAnim("mine", 0.7, { face: at, at: 0.4, hit: () => {
      v.hits++; v.shake = 1;
      playGnaw();
      refs.cam.shake = Math.min(0.5, refs.cam.shake + 0.2);
      burst(at.x, caveFloor(at.x, at.z) + 0.55, at.z, "#c9d8ff", 14, 1.8);
      if (v.hits >= ORE_HITS) {
        v.hits = 0; v.readyAt = refs.time + ORE_REGROW;
        earn(3, "Жила расколота");
      }
    } });
  } else if (id.startsWith("bed")) {
    const i = Number(id.slice(3)), at = BEDS[i];
    playAnim("cut", 1, { face: at, at: 0.7, hit: () => {
      grotto.beds[i] = refs.time + BED_REGROW;
      burst(at.x, caveFloor(at.x, at.z) + 0.2, at.z, "#8fe8c0", 10, 1.1);
      earn(1, "Гриб срезан");
    } });
  } else if (id in SPOTS) talk(id as GrottoNpcId);
}

export type Panel = "shop" | "fishing" | "shells";

export function openPanel(panel: Panel) {
  document.exitPointerLock?.();
  for (const k of Object.keys(refs.keys)) refs.keys[k] = false;
  useGame.getState().set({ panel, prompt: null });
}

// согласился одолжить удочку — после разговора сразу к воде
useGame.subscribe((s, prev) => {
  if (prev.dialogue?.onDone !== "g_borrow" || s.dialogue) return;
  fishing.borrowed = true;
  queueMicrotask(() => openPanel("fishing"));
});

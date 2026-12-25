// Побочные диалоги, выбор реплик, тайники
import { DIALOGUES } from "./dialogues";
import { NPC_SPOTS } from "./world";
import type { DialogueLine, DialogueState } from "./store";

type D = Omit<DialogueState, "index">;
const npc = (text: string): DialogueLine => ({ speaker: "npc", text, emote: "explain" });
const hero = (text: string): DialogueLine => ({ speaker: "hero", text, emote: "nod" });
const ask = (...choices: [string, string][]): DialogueLine => ({ speaker: "hero", text: "…", emote: "think", choices });

const CHOICES: Record<string, [string, string][]> = {
  elder: [["Расскажи про отца.", "Упрямый был. Прятал записи по всему лесу: три листка. Найдёшь — поймёшь его."], ["Я справлюсь.", "Отец говорил так же. Ты всё-таки оглядывайся."]],
  mila: [["Пойдёшь со мной?", "Пока нет. Кому-то надо кормить малышей. Но ты расскажешь мне всё."], ["Я не боюсь!", "Боишься. И хорошо: смелые без страха долго не живут."]],
  beetle: [["Как твои дела?", "Кора нынче сочная, скррр. Жить можно."], ["Что ты знаешь о горах?", "Там камень. Камень не грызётся. Неинтересно."]],
  frog: [["Ты видел моих родителей?", "Видел. Они переходили ручей и смеялись. Отец твой всё смотрел на горы."], ["Покажи брод.", "Ква. По кувшинкам, не торопись."]],
  sparrow: [["Что за перевалом?", "Ветер, камни и чужие запахи. Без припасов туда не ходят."], ["Научи летать!", "Чик! Сначала отрасти перья."]],
};
const AGAIN: Record<string, string[]> = {
  elder: ["Опять ты. Хорошо. Старикам тишина надоедает.", "Листки отца ищи там, где он любил сидеть: у бревна, на скалах и у норы на холме."],
  mila: ["Вернулся! Я уж начала считать семечки за тебя.", "Если увидишь соседей — поздоровайся. У многих есть к тебе дело."],
  beetle: ["Скррр. Коллега! Зубы не затупились?"],
  frog: ["Ква. Ручей сегодня тише. Но кувшинки всё такие же скользкие."],
  sparrow: ["Чик! Горы никуда не убежали. А ты всё ещё собираешься."],
};

/** сюжетный диалог: при повторе — другой, при первом — с выбором ответа */
export function storyDialogue(key: string, id: string, flags: Record<string, boolean>): D | undefined {
  const d: D | undefined = DIALOGUES[key];
  if (!d) return;
  if (AGAIN[id] && d.onDone && flags[d.onDone]) return { ...d, onDone: undefined, lines: AGAIN[id].map(npc) };
  const c = CHOICES[key];
  return c ? { ...d, lines: [...d.lines.slice(0, -1), ask(...c), d.lines[d.lines.length - 1]] } : d;
}

interface Folk { intro: string; small: string[]; want?: string; thanks?: string }
export const FOLK: Record<string, Folk> = {
  Гнеда: { intro: "Зима близко, а мой мешочек зерна остался на скатерти людей. Принесёшь?", small: ["Спина болит, а семена сами не ходят.", "Видел, как кроты роют? Вот у кого запасы!"], want: "grain", thanks: "Моё зерно! Держи, подкрепись." },
  Тук: { intro: "Мне нужна медная пуговица на засов. Люди обронили такую у коробка.", small: ["Хорошая дверь — это тихая дверь.", "Отец твой помогал мне строить этот вход."], want: "button", thanks: "Теперь ни один уж не пролезет!" },
  Ула: { intro: "Волной унесло мою ракушку-ковшик. Поищи у пруда.", small: ["Вода всё помнит, только не рассказывает.", "Улитка опять тренируется. Уже неделю на одном круге."], want: "shell", thanks: "Мой ковшик! Выпей из него, станет легче." },
  Пим: { intro: "Сыграем? Я покажу, куда бежать, а ты повторишь!", small: ["Ещё разок?", "Ты водишь!"] },
  Бурый: { intro: "Я дозорный. Увидишь меня бегущим — беги тоже.", small: ["Сова нынче голодная.", "Тихо… нет, это шишка упала."] },
  Лада: { intro: "Я хожу за ягодами по всему лесу. Тропы знаю лучше всех.", small: ["За ручьём ежевика слаще.", "Под корнями можно переждать беду."] },
  Крот: { intro: "Мои ученики балуются под землёй. Поймай троих, когда высунутся!", small: ["Я вижу носом.", "Холмик шевельнулся? Не зевай."] },
};

const turn: Record<string, number> = {};
export function villagerDialogue(name: string, x: number, z: number, flags: Record<string, boolean>): D {
  Object.assign(NPC_SPOTS, { villager: { x, z } });
  const f = FOLK[name];
  let lines: DialogueLine[], onDone: string | undefined;
  if (!flags[`met_${name}`]) {
    lines = [npc(f.intro), ask(["Помогу!", "Вот это по-соседски."], ["Как-нибудь потом.", "Ну, я никуда не денусь. Почти."])];
    onDone = `met_${name}`;
  } else if (f.want && flags[f.want] && !flags[`done_${name}`]) {
    lines = [hero("Смотри, что я нашёл."), npc(f.thanks!)];
    onDone = `done_${name}`;
  } else {
    turn[name] = (turn[name] ?? -1) + 1;
    lines = [npc(f.small[turn[name] % f.small.length]), ask(["Береги себя.", "И ты, Шустрик."], ["Что нового?", "Говорят, кто-то оставил в лесу исписанные листки."])];
  }
  if (name === "Пим" && flags["met_Пим"]) onDone = "playPim";
  return { npcId: "villager", npcName: name, npcColor: "#c9d98a", lines, onDone };
}

export const LOOT = [
  { id: "page1", x: -21, z: 27, name: "листок отца у бревна", color: "#f3e3b0" },
  { id: "page2", x: -60, z: -16, name: "листок отца на скалах", color: "#f3e3b0" },
  { id: "page3", x: -55, z: 72, name: "листок отца на холме", color: "#f3e3b0" },
  { id: "grain", x: -37, z: 63, name: "мешочек зерна", color: "#d9a441" },
  { id: "button", x: -42, z: 54, name: "медную пуговицу", color: "#b8743a" },
  { id: "shell", x: 12, z: 66, name: "ракушку", color: "#e8c8d0" },
];
/** живые позиции жителей и кротов для взаимодействия */
export const live = { folk: {} as Record<string, { x: number; z: number }>, moles: [] as { x: number; z: number; up: boolean }[] };

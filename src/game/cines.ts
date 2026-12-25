// Кат-сцены на движке: рассказчик и Пип
import { useGame, type DialogueLine } from "./store";

const n = (text: string): DialogueLine => ({ speaker: "npc", text });
const h = (text: string, emote: DialogueLine["emote"] = "think"): DialogueLine => ({ speaker: "hero", text, emote });

const CINES: Record<string, DialogueLine[]> = {
  pages: [n("Три листка сложились в один. Почерк Орешка дрожал только в конце."), h("«Я не дошёл. Может, дойдёшь ты. Но не ходи один»."), n("На обороте была тропа через перевал."), h("Я не один, пап. Уже нет.", "determined")],
  moles: [n("Три кротёнка, три чихающих носа — и все дома."), h("Они роют быстрее, чем я бегаю!", "laugh"), n("Крот запомнил это. Под землёй долги помнят долго.")],
  seeds: [n("Сума Милы впервые стала тяжёлой."), h("С этим можно пережить даже перевал.", "excited")],
  acorns: [n("Восемь желудей. Белка не поверит своим ушам."), h("И своим тайникам тоже.", "laugh")],
  crystals: [n("Кристаллы светились в суме, будто в ней ночевала луна."), h("Ёж Фрол будет спать при свете.", "nod")],
  errands: [n("Зерно, пуговица, ракушка. Мелочи — пока они не твои."), h("Теперь здесь все меня знают.", "wave"), n("А значит, будет кому ждать его назад.")],
  awake: [n("Последний ком гнили рассыпался, и старая роща вздохнула."), h("Она что… просыпается?", "lookFar"), n("Древо-прадед помнило всех, кто под ним прятался. Орешка тоже.")],
  heart: [n("На самой высокой полке лежал тёплый зелёный камешек — сердце леса."), h("Отсюда видно всё. Даже горы.", "lookFar"), n("Лес отдаёт такое только тому, кто не боится лезть вверх.")],
  gorge: [n("За подножием начиналось ущелье. Здесь тропа только одна."), h("Значит, назад не свернуть. То есть свернуть можно… но я не стану.", "determined"), n("Три каменные пирамидки держат корни. Зажги их. И смотри на тени.")],
  ending: [n("Тропа кончилась. Дальше начинался камень."), h("Они огромные…", "lookFar"), n("Пип мог бы шагнуть дальше. Но впервые знал, что сначала надо вернуться."), h("Соберу припасы, позову друзей — и вернусь.", "determined"), n("Конец первой главы.")],
};

export function startCine(key: string) {
  useGame.getState().startDialogue({ npcId: "cine", npcName: "Рассказчик", npcColor: "#d9c58a", lines: CINES[key], index: 0, onDone: `cine_${key}` });
}

// кат-сцена за каждую полностью собранную коллекцию
useGame.subscribe((s) => {
  if (s.phase !== "playing" || s.dialogue) return;
  const f = s.flags;
  const full: Record<string, boolean> = {
    pages: !!(f.page1 && f.page2 && f.page3),
    moles: !!(f.mole0 && f.mole1 && f.mole2),
    seeds: s.seedsTotal > 0 && s.seeds >= s.seedsTotal,
    acorns: s.acorns >= 8,
    crystals: s.crystals >= 5,
    errands: !!(f["done_Гнеда"] && f["done_Тук"] && f["done_Ула"]),
    ending: !!f.sawCity,
    gorge: !!f.inGorge,
    awake: !!(f.blight0 && f.blight1 && f.blight2 && f.blight3),
    heart: !!f.heart,
  };
  const key = Object.keys(full).find((k) => full[k] && !f[`cine_${k}`]);
  if (key) queueMicrotask(() => !useGame.getState().dialogue && startCine(key));
});

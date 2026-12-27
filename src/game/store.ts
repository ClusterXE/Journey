import { create } from "zustand";
import type { Emote } from "./models/ratRig";
import { SEEDS } from "./world";
import type { Climb } from "./climb";

/** запас выносливости */
export const STAMINA_MAX = 135;

export type Phase = "menu" | "intro" | "playing" | "dead" | "victory";
export type Graphics = "low" | "medium" | "high" | "ultra";

export interface DialogueLine {
  speaker: "hero" | "npc";
  text: string;
  emote?: Emote; // жест говорящего
  choices?: [say: string, reply: string, then?: string][];
  react?: Emote; // реакция слушающего крысёнка
}

export interface DialogueState {
  npcId: string;
  npcName: string;
  npcColor: string;
  lines: DialogueLine[];
  index: number;
  onDone?: string; // quest flag to set
}

interface GameState {
  phase: Phase;
  graphics: Graphics;
  autoGraphics: Graphics; // что подобрано под эту систему
  hearts: number; // halves 0..12
  stamina: number;
  detection: number;
  chased: boolean;
  sneaking: boolean;
  sprinting: boolean;
  winded: boolean; // силы на нуле: бежит в стойке, но шагом
  grounded: boolean;
  gnawing: boolean;
  gnawProgress: number;
  gnawTarget: string | null;
  dialogue: DialogueState | null;
  prompt: string | null;
  promptKey: string | null;
  compassYaw: number;
  playerX: number;
  playerZ: number;
  playerY: number;
  threatDir: number | null; // angle relative
  quest: number;
  seeds: number;
  seedsTotal: number;
  acorns: number;
  crystals: number;
  trinkets: number;
  webs: number;
  places: string[];
  raceOn: boolean;
  raceIdx: number;
  raceTime: number;
  raceBest: number | null;
  flags: Record<string, boolean>;
  toast: string | null;
  deaths: number;
  timePlayed: number;
  muted: boolean;
  showHelp: boolean;
  sens: number;
  invertY: boolean;
  mapNorth: boolean;
  hudMin: boolean;
  miniMap: boolean;
  compass: boolean;
  hints: boolean; // карточки обучения
  difficulty: number; // 0 сказка, 1 проводник, 2 опытный, 3 мастер
  won: boolean;
  tutorial: number | null; // страница обучения
  card: { title: string; icon: string } | null; // карточка находки
  menu: number | null; // вкладка меню паузы
  cinBar: boolean; // cinematic bars
  tale: boolean; // рисованный пролог
  introLine: number;

  set: (p: Partial<GameState>) => void;
  damage: (halves: number) => void;
  heal: (halves: number) => void;
  startDialogue: (d: DialogueState) => void;
  advanceDialogue: () => void;
  chooseLine: (i: number) => void;
  mini: boolean;
  coins: number; // медяки гротов
  carry: boolean; // ящик доставки на спине
  panel: "shop" | "fishing" | "shells" | null;
  /** переход между поверхностью и гротами (экран загрузки) */
  travel: { dir: "down" | "up"; id: string } | null;
  setQuest: (q: number) => void;
  addFlag: (f: string) => void;
  addSeed: () => void;
}

export const useGame = create<GameState>((set, get) => ({
  phase: "menu",
  graphics: "high",
  autoGraphics: "high",
  hearts: 12,
  stamina: STAMINA_MAX,
  detection: 0,
  chased: false,
  sneaking: false,
  sprinting: false,
  winded: false,
  grounded: true,
  gnawing: false,
  gnawProgress: 0,
  gnawTarget: null,
  dialogue: null,
  prompt: null,
  promptKey: null,
  compassYaw: 0,
  playerX: 0,
  playerZ: 34,
  playerY: 0,
  threatDir: null,
  quest: 0,
  seeds: 0,
  seedsTotal: SEEDS.length,
  acorns: 0,
  crystals: 0,
  trinkets: 0,
  webs: 0,
  places: [],
  raceOn: false,
  raceIdx: 0,
  raceTime: 0,
  raceBest: null,
  flags: {},
  toast: null,
  deaths: 0,
  timePlayed: 0,
  muted: false,
  showHelp: true,
  menu: null,
  sens: 1,
  invertY: false,
  mapNorth: true,
  hudMin: false,
  miniMap: true,
  compass: true,
  hints: true,
  difficulty: 1,
  won: false,
  tutorial: null,
  card: null,
  cinBar: false,
  tale: false,
  introLine: 0,

  set: (p) => set(p),
  damage: (halves) => {
    const { hearts, phase, difficulty } = get();
    if (phase !== "playing" || get().travel) return;
    const dmg = difficulty === 0 ? Math.ceil(halves / 2) : halves + (difficulty >= 2 ? difficulty - 1 : 0);
    const nh = Math.max(0, hearts - dmg);
    set({ hearts: nh });
    if (nh <= 0) {
      set({ panel: null, phase: "dead", deaths: get().deaths + 1, chased: false, detection: 0 });
    }
  },
  heal: (halves) => set({ hearts: Math.min(12, get().hearts + halves) }),
  startDialogue: (d) => set({ dialogue: { ...d, index: 0 }, cinBar: true, prompt: null }),
  mini: false,
  coins: 0,
  carry: false,
  panel: null,
  travel: null,
  chooseLine: (i) => {
    const d = get().dialogue;
    const c = d?.lines[d.index].choices?.[i];
    if (!d || !c) return;
    const lines = [...d.lines];
    lines.splice(d.index, 1, { speaker: "hero", text: c[0], emote: "nod" }, { speaker: "npc", text: c[1], emote: "explain" });
    set({ dialogue: { ...d, lines, onDone: c[2] ?? d.onDone } });
  },
  advanceDialogue: () => {
    const d = get().dialogue;
    if (!d) return;
    if (d.index < d.lines.length - 1) {
      set({ dialogue: { ...d, index: d.index + 1 } });
    } else {
      // done
      const flags = { ...get().flags };
      if (d.onDone) flags[d.onDone] = true;
      // улитка: после разговора стартует забег
      if (d.onDone === "raceStart") {
        set({ raceOn: true, raceIdx: 0, raceTime: 0, toast: "Забег начался! Беги через светящиеся кольца" });
        delete flags.raceStart;
      }
      // quest progression mapping
      let quest = get().quest;
      if (d.onDone === "metElder" && quest === 0) quest = 1;
      if (d.onDone === "metMila" && quest === 2) quest = 3;
      if (quest === 3 && get().seeds >= 3) quest = 4; // семечки уже набраны заранее
      if (d.onDone === "metFrog") quest = Math.max(quest, 4);
      if (d.onDone === "metSparrow" && quest < 5) quest = 5;
      if (d.onDone === "playPim") set({ mini: true });
      // гроты: после разговора открываем лавку / игру, Кузьма вручает ящик
      if (d.onDone === "g_openShop" || d.onDone === "g_openShells") {
        delete flags[d.onDone];
        document.exitPointerLock?.();
        set({ panel: d.onDone === "g_openShop" ? "shop" : "shells" });
      }
      if (d.onDone === "g_job") {
        delete flags.g_job;
        if (!get().carry) set({ carry: true, toast: "Кузьма взвалил тебе ящик — отнеси его к лавке Фроси" });
      }
      if (d.onDone?.startsWith("done_")) set({ hearts: 12, stamina: STAMINA_MAX, toast: "Задание выполнено: здоровье восстановлено" });
      if (d.onDone && /^met[A-Z]/.test(d.onDone) && !get().flags[d.onDone]) set({ card: { title: d.npcName, icon: d.npcId } });
      set({ dialogue: null, cinBar: false, flags, quest });
      refs.talking = null;
    }
  },
  setQuest: (q) => set({ quest: q }),
  addFlag: (f) => set({ flags: { ...get().flags, [f]: true } }),
  addSeed: () => {
    const seeds = get().seeds + 1;
    set({ seeds });
    if (seeds >= 3 && get().quest === 3) set({ quest: 4 });
  },
}));

// ── Mutable refs для per-frame данных (без ре-рендеров) ──
export const refs = {
  caveHidden: false,
  player: {
    x: 0, y: 0, z: 34,
    vx: 0, vy: 0, vz: 0,
    yaw: Math.PI,
    pitch: -0.32,
    crawl: false,
    act: "" as string, // купание, питьё и другие действия
    actT: 0,
    tilt: 0,
    sink: 0,
    swim: false,
    doubled: false,
    jumped: false,
    takeoffY: 0,
    flipT: 0, // 0..1 — переворот при двойном прыжке
    rollT: 0, // секунды переката после приземления
    speed: 0,
    grounded: true,
    underground: false,
    inGrass: 0,
    sneaking: false,
    sneakQueued: false, // стойку сменили в прыжке — применится при приземлении
    airSprint: false, // бежал ли в момент отрыва от земли
    climb: null as Climb | null,
    climbPhase: 0, // цикл лап при карабканье
    climbCd: 0, // пауза перед повторным зацепом
    climbJump: false,
    sprinting: false,
    runPose: false, // беговая стойка (на четырёх лапах), даже если сил уже нет
    winded: false, // выдохся: идёт шагом, пока силы не восстановятся
    gnawing: false,
    iframes: 0,
    stepT: 0,
    biteT: 0, // таймер анимации укуса
    biteCd: 0, // кулдаун укуса
    biteQueued: false, // нажатие F/ЛКМ по фронту
  },
  cam: { yaw: Math.PI, pitch: -0.32, dist: 5, shake: 0 },
  keys: {} as Record<string, boolean>,
  predators: [] as { id: string; x: number; z: number; y: number; alert: number; chasing: boolean }[],
  interact: null as null | { kind: string; id: string; x: number; y: number; z: number; label: string },
  gnaw: { active: false, id: null as string | null, progress: 0, shake: 0 },
  scare: { x: 0, z: 0, t: -99 }, // укус отпугивает хищников
  predReset: 0, // счётчик сброса хищников (смерть/рестарт)
  collectedSeeds: new Set<string>(),
  gnawed: new Set<string>(),
  dialogueCam: 0, // 0 hero, 1 npc
  camSnap: false, // камера переставляется без сглаживания
  threatClosest: null as null | { angle: number; dist: number },
  objective: { x: 0, z: -92 },
  time: 0,
  /** кто сейчас произносит реплику (пока печатается текст) */
  talking: null as null | "hero" | "npc",
  /** состояние катсцены-пролога */
  intro: { emote: "idle" as Emote, crouch: 0, index: 0, t: 0, next: false, skip: false },
  /** время (refs.time), когда ягода снова созреет */
  berryReady: {} as Record<string, number>,
};

export const QUESTS = [
  { title: "Поговори со Старейшиной", desc: "Старый Мых ждёт у домашней норы. Нажми E рядом с ним." },
  { title: "Прогрызи завал", desc: "В норе завал из веток. Подойди и держи F, чтобы грызть." },
  { title: "Найди Милу", desc: "Полевая мышь Мила прячется у полого ствола в лесу." },
  { title: "Собери 3 семечка", desc: "Семечки прячутся в траве и под корнями — присматривайся. E — подобрать. Осторожно: лисы!" },
  { title: "Перейди ручей", desc: "У ручья живёт лягушка Ква. Поговори с ней — подскажет брод." },
  { title: "Дойди до подножия", desc: "Воробей у тропы укажет путь. Горы ждут на севере." },
  { title: "Порог гор", desc: "Осмотрись у конца тропы. Дальше — вторая глава." },
];

export function objectiveFor(quest: number): { x: number; z: number; label: string } {
  switch (quest) {
    case 0: return { x: 2.5, z: 28.5, label: "Старейшина" };
    case 1: return { x: 6, z: 26, label: "Завал" };
    case 2: return { x: -9, z: 19, label: "Мила" };
    case 3: return { x: 12, z: 10, label: "Семечки" };
    case 4: return { x: -13, z: -19, label: "Лягушка Ква" };
    case 5: return { x: 3, z: -48.5, label: "Воробей" };
    default: return { x: 0, z: -136, label: "Пик горы" };
  }
}

/** смена стойки: в прыжке и на стене только запоминается */
export function toggleSneak() {
  const p = refs.player;
  if (p.grounded && !p.climb) p.sneaking = !p.sneaking;
  else p.sneakQueued = !p.sneakQueued;
}

/** имя нарисованной иконки (см. src/ui/icons.tsx) */
export type SideIcon = "acorn" | "crystal" | "butterfly" | "key" | "compass" | "flag";

/** побочные занятия для HUD, карты и компаса */
export function sideTasks(s: { flags: Record<string, boolean>; acorns: number; crystals: number; trinkets: number; webs: number; places: string[]; raceBest: number | null }) {
  const list: { id: string; icon: SideIcon; title: string; value: number; total: number; started: boolean; done: boolean; reward: string }[] = [
    { id: "acorns", icon: "acorn", title: "Запасы Рыжки", value: s.acorns, total: 8, started: !!s.flags.metSquirrel, done: !!s.flags.squirrelDone, reward: "Крепкие лапы: бег тратит вдвое меньше сил" },
    { id: "crystals", icon: "crystal", title: "Свет гротов для Фрола", value: s.crystals, total: 5, started: !!s.flags.metHedgehog, done: !!s.flags.hedgehogDone, reward: "Острые зубы: грызёшь вдвое быстрее" },
    { id: "webs", icon: "butterfly", title: "Бабочки из паутины", value: s.webs, total: 4, started: s.webs > 0, done: s.webs >= 4, reward: "Крылатые друзья кружат рядом" },
    { id: "trinkets", icon: "key", title: "Людские диковинки", value: s.trinkets, total: 5, started: s.trinkets > 0, done: s.trinkets >= 5, reward: "Коллекция собрана" },
    { id: "places", icon: "compass", title: "Открытые места", value: s.places.length, total: 10, started: true, done: s.places.length >= 10, reward: "Ты знаешь весь лес" },
    { id: "race", icon: "flag", title: s.raceBest ? `Забег: рекорд ${s.raceBest.toFixed(1)} с` : "Забег улитки Тиши", value: s.raceBest ? 1 : 0, total: 1, started: !!s.flags.metSnail, done: !!s.raceBest, reward: "Рекорд леса" },
  ];
  return list;
}

// Главное меню, выбор сложности, загрузочный экран, поражение и победа — по образцу Kena.
import { useEffect, useState } from "react";
import { OptionsScreen } from "./Options";
import { Fog, Ink, Divider, KeyHints, useMenuKeys } from "./kena";
import { useGame, refs, STAMINA_MAX } from "../game/store";
import { WORLD, groundHeight } from "../game/world";
import { playQuest } from "../game/audio";
import { stage } from "../game/cine";
import { resetGrotto } from "../game/grotto/logic";
// логотип из src/logo.svg; пока файла нет, остаётся текстовое название
const logo = Object.values(import.meta.glob("../logo.svg", { eager: true, query: "?url", import: "default" }))[0] as string | undefined;

export function resetRun(full: boolean) {
  const st = useGame.getState();
  if (full) {
    refs.collectedSeeds.clear();
    refs.gnawed.clear();
    refs.gnaw.progress = 0;
    st.set({ quest: 0, seeds: 0, flags: {}, deaths: 0, timePlayed: 0, acorns: 0, crystals: 0, trinkets: 0, webs: 0, places: [], raceOn: false, raceIdx: 0, raceTime: 0, raceBest: null, toast: null });
    refs.berryReady = {};
    resetGrotto();
    st.set({ coins: 0, carry: false });
  }
  refs.player.x = WORLD.spawn.x;
  refs.player.z = WORLD.spawn.z;
  refs.player.y = groundHeight(WORLD.spawn.x, WORLD.spawn.z) + 0.5;
  refs.player.vx = 0; refs.player.vy = 0; refs.player.vz = 0;
  refs.player.underground = false;
  refs.player.sneaking = false;
  refs.player.sneakQueued = false; refs.player.airSprint = false;
  refs.player.climb = null; refs.player.climbCd = 0; refs.player.climbJump = false;
  refs.player.speed = 0; refs.player.sprinting = false; refs.player.runPose = false; refs.player.winded = false; refs.player.grounded = true;
  refs.player.doubled = false; refs.player.jumped = false; refs.player.flipT = 0; refs.player.rollT = 0; refs.player.takeoffY = refs.player.y;
  refs.talking = null;
  stage.key = null;
  refs.player.biteT = 0; refs.player.biteCd = 0; refs.player.biteQueued = false;
  refs.player.gnawing = false;
  refs.player.iframes = 2.5;
  refs.cam.yaw = Math.PI;
  refs.cam.pitch = -0.32;
  refs.cam.shake = 0;
  refs.predReset += 1;
  refs.predators.forEach((p) => { p.alert = 0; p.chasing = false; });
  st.set({
    hearts: 12, stamina: STAMINA_MAX, detection: 0, chased: false,
    panel: null, travel: null, dialogue: null, cinBar: false, prompt: null, card: null, tutorial: null, menu: null,
    gnawProgress: 0, gnawing: false, gnawTarget: null,
  });
}

const DIFFICULTY = [
  { name: "Сказка", desc: "Хищники ранят вдвое слабее.\nМожно спокойно гулять по лесу." },
  { name: "Проводник", desc: "Как задумано: несколько укусов — и конец.\nПрячься в траве и дуплах." },
  { name: "Опытный проводник", desc: "Каждый удар отнимает на полсердца больше." },
  { name: "Мастер проводник", desc: "Почти любой удар смертелен.\nОткроется после покорения пика." },
];

function DifficultyBox({ started, onPick, onBack }: { started: boolean; onPick: (d: number) => void; onBack: () => void }) {
  const won = useGame((s) => s.won);
  const [cur, setCur] = useState(useGame.getState().difficulty);
  const max = won ? 4 : 3;
  useMenuKeys((code) => {
    if (code === "Escape") onBack();
    if (code === "ArrowDown" || code === "KeyS") setCur((cur + 1) % max);
    if (code === "ArrowUp" || code === "KeyW") setCur((cur + max - 1) % max);
    if (code === "Enter" || code === "Space") onPick(cur);
  });
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/55">
      <Ink className="w-[min(24rem,94vw)]" seed={31} bottom={1} side={0.8}>
        <h2 className="kn-title pt-4 text-center text-2xl">Выбери сложность</h2>
        <Divider className="mx-auto mt-1 !w-[90%]" />
        <div className="mt-3 flex flex-col items-center gap-0.5">
          {DIFFICULTY.map((d, i) => (
            <button key={d.name} disabled={i >= max} onMouseEnter={() => i < max && setCur(i)} onClick={() => onPick(i)} className={`kn-item text-[22px] disabled:opacity-25 ${i === cur ? "kn-on" : ""}`}>{d.name}</button>
          ))}
        </div>
        <Divider className="mx-auto mt-2 !w-[90%]" />
        <p className="min-h-24 px-5 py-2 text-center text-sm whitespace-pre-line">
          {DIFFICULTY[cur].desc}
          {started && <span className="mt-2 block text-[#e98a7c]">Текущий прогресс будет потерян.</span>}
        </p>
        <KeyHints className="justify-end px-4 pb-4" items={[{ k: "␣", label: "Далее", on: () => onPick(cur) }, { k: "Esc", label: "Назад", on: onBack }]} />
      </Ink>
    </div>
  );
}

const LORE = [
  "Старики рассказывают: за острым пиком горит Тёплый Город. Там пахнет хлебом, и ни одна сова не летает над крышами.",
  "Крысы не видят далеко, зато помнят всё. Каждое семечко, припрятанное в лесу, — это шаг, который кто-то уже прошёл.",
];

function Loading({ onDone }: { onDone: () => void }) {
  const [text] = useState(() => LORE[Math.floor(Math.random() * LORE.length)]);
  useEffect(() => {
    const id = window.setTimeout(onDone, 4200);
    return () => clearTimeout(id);
  }, []);
  useMenuKeys((code) => { if (code === "Space" || code === "Enter") onDone(); });
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black" onClick={onDone}>
      <div className="kn-bokeh pointer-events-none absolute inset-x-0 top-[14%] bottom-[14%]" />
      <p className="kn-title relative -mt-[8vh] max-w-3xl px-8 text-center text-2xl leading-relaxed text-[#eceae4] md:text-[28px]">{text}</p>
      <span className="kn-crescent absolute right-[5%] bottom-[11%]" />
    </div>
  );
}

export function MainMenu() {
  const set = useGame((s) => s.set);
  const started = useGame((s) => s.quest > 0 || s.seeds > 0 || !!s.flags.metElder);
  const [view, setView] = useState<"main" | "difficulty" | "options" | "loading" | "quit">("main");
  const [cur, setCur] = useState(started ? 1 : 0);
  const entries = [
    { label: "Новая игра", run: () => setView("difficulty") },
    { label: "Продолжить", off: !started, run: () => set({ phase: "playing" }) },
    { label: "Настройки", run: () => setView("options") },
    { label: "Выход", run: () => { window.close(); setView("quit"); } },
  ];
  const step = (d: number) => {
    let i = cur;
    do i = (i + d + entries.length) % entries.length; while (entries[i].off);
    setCur(i);
  };
  useMenuKeys((code) => {
    if (code === "ArrowDown" || code === "KeyS") step(1);
    if (code === "ArrowUp" || code === "KeyW") step(-1);
    if (code === "Enter" || code === "Space") entries[cur].run();
  }, view === "main");
  useMenuKeys(() => setView("main"), view === "quit");
  const start = () => { resetRun(true); set({ phase: "intro", tale: true }); playQuest(); };

  return (
    <div className="absolute inset-0 z-20 overflow-hidden text-[#f4f2ec]">
      <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(4,8,6,0.55), rgba(4,8,6,0.1) 55%), radial-gradient(ellipse at 55% 45%, transparent 35%, rgba(0,0,0,0.6) 100%)" }} />
      <header className="absolute top-[15%] left-[10%] text-center drop-shadow-[0_3px_14px_rgba(0,0,0,0.9)] select-none">
        {logo ? <img src={logo} alt="Pip Journey" className="w-[min(34vw,460px)]" /> : <><h1 className="kn-title text-[clamp(4rem,11vw,8.5rem)] leading-[0.82] font-bold tracking-[0.06em]">Pip</h1>
        <div className="kn-title text-[clamp(1.4rem,3.4vw,2.6rem)] tracking-[0.3em]">Journey</div></>}
      </header>
      <nav className="absolute bottom-[17%] left-[13%] flex flex-col items-start">
        {entries.map((e, i) => (
          <button key={e.label} disabled={e.off} onMouseEnter={() => !e.off && setCur(i)} onClick={e.run} className={`kn-item text-[clamp(1.4rem,2.6vw,2rem)] leading-snug disabled:opacity-30 ${i === cur && !e.off ? "kn-on" : ""}`}>{e.label}</button>
        ))}
      </nav>
      <div className="absolute right-[10%] bottom-[9%] text-xs text-white/60">Версия 1.1</div>
      {view === "difficulty" && <DifficultyBox started={started} onBack={() => setView("main")} onPick={(d) => { set({ difficulty: d }); setView("loading"); }} />}
      {view === "options" && <OptionsScreen onBack={() => setView("main")} />}
      {view === "loading" && <Loading onDone={start} />}
      {view === "quit" && (
        <button onClick={() => setView("main")} className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black">
          <span className="kn-title text-3xl">Пип будет ждать тебя в норе</span>
          <span className="mt-3 text-sm text-white/50">Вкладку можно закрыть · любая клавиша — назад в меню</span>
        </button>
      )}
    </div>
  );
}

function EndScreen({ title, text, items }: { title: string; text: string; items: { label: string; run: () => void }[] }) {
  const [cur, setCur] = useState(0);
  useMenuKeys((code) => {
    if (code === "ArrowDown" || code === "KeyS") setCur((cur + 1) % items.length);
    if (code === "ArrowUp" || code === "KeyW") setCur((cur + items.length - 1) % items.length);
    if (code === "Enter") items[cur].run();
  });
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center text-[#f1efe8]">
      <Fog soft />
      <Ink className="w-[min(30rem,94vw)]" seed={41} bottom={6} side={1}>
        <h2 className="kn-title pt-8 text-center text-4xl">{title}</h2>
        <Divider className="mx-auto mt-2 !w-4/5" />
        <p className="px-8 py-5 text-center text-[15px] leading-relaxed whitespace-pre-line">{text}</p>
        <div className="flex flex-col items-center pb-12">
          {items.map((x, i) => <button key={x.label} onMouseEnter={() => setCur(i)} onClick={x.run} className={`kn-item text-2xl ${i === cur ? "kn-on" : ""}`}>{x.label}</button>)}
        </div>
      </Ink>
    </div>
  );
}

export function DeathScreen() {
  const deaths = useGame((s) => s.deaths);
  const set = useGame((s) => s.set);
  return (
    <EndScreen
      title="Тебя поймали"
      text={`Хищник оказался быстрее. Но крысы не сдаются — дедушка Мых верит в тебя.\nТы очнёшься у домашней норы, прогресс сохранён.\n\nПоймали: ${deaths}`}
      items={[{ label: "Продолжить путь", run: () => { resetRun(false); set({ phase: "playing" }); } }, { label: "Главное меню", run: () => set({ phase: "menu" }) }]}
    />
  );
}

export function VictoryScreen() {
  const deaths = useGame((s) => s.deaths);
  const seeds = useGame((s) => s.seeds);
  const total = useGame((s) => s.seedsTotal);
  const set = useGame((s) => s.set);
  useEffect(() => { set({ won: true }); }, []);
  return (
    <EndScreen
      title="Пик покорён"
      text={`Ветер пахнет хлебом и дымом. Внизу — тысяча тёплых огней, о которых рассказывал дедушка Мых.\n\nСемечки: ${seeds} из ${total} · поймали: ${deaths}`}
      items={[{ label: "Вернуться в лес", run: () => { resetRun(false); set({ phase: "playing" }); } }, { label: "Главное меню", run: () => set({ phase: "menu" }) }]}
    />
  );
}

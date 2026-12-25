import { useState, useEffect } from "react";
import { Options } from "./Options";
import { Icon, type IconName } from "./icons";
import { useGame, refs, objectiveFor, type Graphics } from "../game/store";
import { WORLD, groundHeight } from "../game/world";
import { playQuest } from "../game/audio";
import { stage } from "../game/cine";

export function resetRun(full: boolean) {
  const st = useGame.getState();
  if (full) {
    refs.collectedSeeds.clear();
    refs.gnawed.clear();
    refs.gnaw.progress = 0;
    st.set({ quest: 0, seeds: 0, flags: {}, deaths: 0, timePlayed: 0, acorns: 0, crystals: 0, trinkets: 0, webs: 0, places: [], raceOn: false, raceIdx: 0, raceTime: 0, raceBest: null });
    refs.berryReady = {};
  }
  refs.player.x = WORLD.spawn.x;
  refs.player.z = WORLD.spawn.z;
  refs.player.y = groundHeight(WORLD.spawn.x, WORLD.spawn.z) + 0.5;
  refs.player.vx = 0; refs.player.vy = 0; refs.player.vz = 0;
  refs.player.underground = false;
  refs.player.sneaking = false;
  refs.player.speed = 0; refs.player.sprinting = false; refs.player.runPose = false; refs.player.winded = false; refs.player.grounded = true;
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
    hearts: 12, stamina: 100, detection: 0, chased: false,
    dialogue: null, cinBar: false, prompt: null,
    gnawProgress: 0, gnawing: false, gnawTarget: null,
  });
}

type View = "main" | "options" | "help" | "about" | "confirm";

const GFX: [Graphics, string][] = [["low", "Быстрая"], ["medium", "Средняя"], ["high", "Высокая"], ["ultra", "Ультра"]];

const KEYS: { keys: string[]; icon: IconName; text: string }[] = [
  { keys: ["W", "A", "S", "D"], icon: "paw", text: "Движение" },
  { keys: ["Shift"], icon: "sprint", text: "Бег на четырёх лапах" },
  { keys: ["C", "Ctrl"], icon: "sneak", text: "Красться — ты почти невидим в траве" },
  { keys: ["Пробел"], icon: "jump", text: "Прыжок" },
  { keys: ["F", "ЛКМ"], icon: "tooth", text: "Грызть завалы, корни и паутину" },
  { keys: ["E"], icon: "speech", text: "Говорить, брать, спускаться в нору" },
  { keys: ["Tab", "I"], icon: "backpack", text: "Припасы, умения и задания" },
  { keys: ["M"], icon: "map", text: "Карта" },
];

function Keycaps({ keys }: { keys: string[] }) {
  return <span className="flex shrink-0 flex-wrap justify-end gap-1">{keys.map((k) => <kbd key={k} className="rj-key">{k}</kbd>)}</span>;
}

function Panel({ title, icon, children }: { title: string; icon: IconName; children: React.ReactNode }) {
  return (
    <section className="rj flex h-full flex-col rounded-2xl border border-[#f3ead2]/20 bg-[#120e09]/80 p-6 shadow-2xl backdrop-blur-md">
      <header className="mb-4 flex items-center gap-3 border-b border-[#ffc247]/40 pb-3">
        <Icon name={icon} className="h-8 w-8" />
        <h2 className="text-2xl italic">{title}</h2>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">{children}</div>
    </section>
  );
}

function ChapterPanel({ started }: { started: boolean }) {
  const quest = useGame((s) => s.quest);
  const seeds = useGame((s) => s.seeds);
  const seedsTotal = useGame((s) => s.seedsTotal);
  const hearts = useGame((s) => s.hearts);
  const deaths = useGame((s) => s.deaths);
  const places = useGame((s) => s.places.length);
  const graphics = useGame((s) => s.graphics);
  const set = useGame((s) => s.set);
  const stat = (icon: IconName, label: string, value: string) => (
    <div className="flex items-center gap-3 rounded-lg bg-black/35 px-3 py-2">
      <Icon name={icon} className="h-6 w-6" />
      <span className="flex-1 text-sm opacity-80">{label}</span>
      <span className="text-lg">{value}</span>
    </div>
  );
  return (
    <Panel title="Глава 1 — Лес" icon="mountain">
      <p className="mb-4 text-[15px] leading-relaxed opacity-90">
        Шустрик — крысёнок из домашней норы. Дедушка Мых рассказывал о Тёплом Городе за горой. Проберись через траву, подземные
        норы и дупла к пику, где виден город, — и не попадайся хищникам.
      </p>
      {started ? (
        <div className="flex flex-col gap-2">
          <div className="mb-1 text-xs tracking-widest text-[#ffc247] uppercase">Твой путь</div>
          {stat("target", "Цель", objectiveFor(quest).label)}
          {stat("seed", "Семечки", `${seeds}/${seedsTotal}`)}
          {stat("heart", "Здоровье", `${hearts / 2}/6`)}
          {stat("compass", "Открытые места", `${places}/10`)}
          {stat("warning", "Поймали", `${deaths}`)}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="mb-1 text-xs tracking-widest text-[#ffc247] uppercase">Что тебя ждёт</div>
          {stat("sneak", "Скрытность", "прячься в траве")}
          {stat("tooth", "Резцы", "грызи завалы")}
          {stat("speech", "Друзья", "говори со зверями")}
          {stat("mountain", "Цель", "пик горы")}
        </div>
      )}
      <div className="mt-5 mb-1 text-xs tracking-widest text-[#ffc247] uppercase">Качество графики</div>
      <div className="grid grid-cols-4 gap-1 rounded-lg bg-black/40 p-1 text-sm">
        {GFX.map(([g, n]) => (
          <button key={g} onClick={() => set({ graphics: g })} className={`rounded-md py-1.5 transition-colors ${graphics === g ? "bg-[#ffc247] text-[#1b1409]" : "hover:bg-white/10"}`}>{n}</button>
        ))}
      </div>
    </Panel>
  );
}

function HelpPanel() {
  return (
    <Panel title="Управление" icon="keyboard">
      <ul className="flex flex-col gap-2">
        {KEYS.map((k) => (
          <li key={k.text} className="flex items-center gap-3 rounded-lg bg-black/35 px-3 py-2">
            <Icon name={k.icon} className="h-6 w-6" />
            <span className="flex-1 text-sm">{k.text}</span>
            <Keycaps keys={k.keys} />
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs italic opacity-70">Если силы на нуле, Шустрик остаётся в беговой стойке, но идёт шагом, пока дыхание не восстановится.</p>
    </Panel>
  );
}

function AboutPanel() {
  const rows: [IconName, string, string][] = [
    ["rat", "Хищники", "Лисы, сова и змеи ранят почти смертельно. Скрытность — твоё оружие."],
    ["speech", "Диалоги", "Со всеми мирными зверями можно поговорить — подойди и нажми E."],
    ["gear", "Графика", "Четыре уровня; на «Ультра» — шерсть, расширенные материалы, DDGI и GTAO."],
  ];
  return (
    <Panel title="Об игре" icon="book">
      <div className="flex flex-col gap-3">
        {rows.map(([i, t, d]) => (
          <div key={t} className="flex gap-3 rounded-lg bg-black/35 p-3">
            <Icon name={i} className="mt-0.5 h-7 w-7" />
            <div><div className="text-lg italic">{t}</div><p className="text-sm leading-snug opacity-80">{d}</p></div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function MainMenu() {
  const set = useGame((s) => s.set);
  const started = useGame((s) => s.quest > 0 || s.seeds > 0 || !!s.flags.metElder);
  const [view, setView] = useState<View>("main");
  const [cur, setCur] = useState(0);
  const newGame = () => { resetRun(true); set({ phase: "intro", tale: true }); playQuest(); };
  const entries: { id: string; label: string; hint: string; icon: IconName; run: () => void }[] = [
    ...(started ? [{ id: "continue", label: "Продолжить", hint: "вернуться в лес", icon: "play" as IconName, run: () => set({ phase: "playing" }) }] : []),
    { id: "new", label: "Новая игра", hint: "Глава 1: Лес", icon: "sprout", run: () => (started ? setView("confirm") : newGame()) },
    { id: "options", label: "Настройки", hint: "графика, звук, камера", icon: "gear", run: () => setView("options") },
    { id: "help", label: "Управление", hint: "клавиши и приёмы", icon: "keyboard", run: () => setView("help") },
    { id: "about", label: "Об игре", hint: "сюжет и хищники", icon: "book", run: () => setView("about") },
  ];
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const n = entries.length;
      if (e.code === "Escape") { setView("main"); return; }
      if (view === "confirm") return;
      if (e.code === "ArrowDown" || e.code === "KeyS") setCur((cur + 1) % n);
      if (e.code === "ArrowUp" || e.code === "KeyW") setCur((cur + n - 1) % n);
      if (e.code === "Enter") { e.preventDefault(); entries[cur]?.run(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });
  const small = view === "main" ? "hidden lg:block" : "max-lg:absolute max-lg:inset-x-4 max-lg:top-4 max-lg:bottom-4 max-lg:z-10";
  return (
    <div className="rj absolute inset-0 z-20 overflow-hidden text-[#f3ead2]">
      {/* статичное оформление: затемнение слева, виньетка, киноплашки */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0e0a06]/95 via-[#1a130a]/60 to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_50%,transparent_40%,rgba(0,0,0,0.55)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[5vh] bg-black" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[5vh] bg-black" />

      <div className="relative flex h-full items-stretch gap-8 px-[4vw] py-[8vh]">
        <div className="flex w-[22rem] shrink-0 flex-col justify-between">
          <header>
            <div className="mb-3 flex items-center gap-3">
              <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#ffc247] bg-black/55 shadow-[0_0_24px_rgba(255,194,71,0.35)]"><Icon name="rat" className="h-10 w-10" /></span>
              <span className="text-xs tracking-[0.35em] text-[#ffc247] uppercase">3D adventure</span>
            </div>
            <h1 className="leading-none drop-shadow-[0_4px_18px_rgba(0,0,0,0.8)]">
              <span className="block text-7xl tracking-[0.2em]">RAT</span>
              <span className="mt-1 block border-t-2 border-[#ffc247] pt-2 text-4xl tracking-[0.12em]">JOURNEY</span>
            </h1>
            <p className="mt-3 flex items-center gap-2 text-sm italic opacity-80"><Icon name="leaf" className="h-4 w-4" /> Маленький путь к большой горе</p>
          </header>

          <nav className="flex flex-col gap-1.5">
            {entries.map((e, i) => (
              <button
                key={e.id}
                onMouseEnter={() => setCur(i)}
                onClick={e.run}
                className={`group flex items-center gap-4 rounded-xl border-l-4 py-2.5 pr-4 pl-3 text-left transition-colors ${i === cur ? "border-[#ffc247] bg-gradient-to-r from-[#ffc247]/25 to-transparent" : "border-transparent hover:bg-white/5"}`}
              >
                <Icon name={e.icon} className={`h-9 w-9 ${i === cur ? "" : "opacity-70"}`} />
                <span className="flex flex-col">
                  <span className={`text-2xl italic ${i === cur ? "text-white" : "opacity-70"}`}>{e.label}</span>
                  <span className="text-xs opacity-60">{e.hint}</span>
                </span>
              </button>
            ))}
          </nav>

          <footer className="flex flex-col gap-1 text-xs opacity-70">
            <span className="flex items-center gap-1.5"><Icon name="up" className="h-3 w-3" /><Icon name="down" className="h-3 w-3" /> выбор · <kbd className="rj-key">Enter</kbd> принять · <kbd className="rj-key">Esc</kbd> назад</span>
            <span>Rat Journey · Глава 1</span>
          </footer>
        </div>

        <div className={`h-full max-h-[36rem] min-h-0 w-[28rem] shrink-0 self-center ${small}`}>
          {view === "main" && <ChapterPanel started={started} />}
          {view === "options" && (
            <Panel title="Настройки" icon="gear">
              <Options />
            </Panel>
          )}
          {view === "help" && <HelpPanel />}
          {view === "about" && <AboutPanel />}
          {view === "confirm" && (
            <Panel title="Начать заново?" icon="warning">
              <p className="mb-5 leading-relaxed opacity-90">Текущий прогресс — семечки, задания и найденные места — будет потерян. Шустрик снова проснётся в домашней норе.</p>
              <div className="flex gap-3">
                <button onClick={newGame} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 py-3 font-bold text-black hover:brightness-110"><Icon name="sprout" className="h-5 w-5" /> Начать</button>
                <button onClick={() => setView("main")} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/20 py-3 hover:bg-white/10"><Icon name="close" className="h-4 w-4" /> Отмена</button>
              </div>
            </Panel>
          )}
          {view !== "main" && view !== "confirm" && (
            <button onClick={() => setView("main")} className="mt-3 flex items-center gap-2 text-sm opacity-80 hover:opacity-100 lg:hidden"><kbd className="rj-key">Esc</kbd> Назад</button>
          )}
        </div>
      </div>
    </div>
  );
}

export function DeathScreen() {
  const deaths = useGame((s) => s.deaths);
  const set = useGame((s) => s.set);
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-red-950/70 p-4 backdrop-blur-sm">
      <div className="max-w-md rounded-3xl border border-red-400/30 bg-[#160b0b]/95 p-8 text-center shadow-2xl">
        <Icon name="heart" className="mx-auto h-14 w-14" />
        <h2 className="mt-3 text-3xl font-black text-white">Тебя поймали…</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/70">
          Хищник оказался быстрее. Но крысы не сдаются — дедушка Мых верит в тебя.
          Ты очнёшься у домашней норы. Прогресс заданий сохранён.
        </p>
        <div className="mt-2 text-xs text-white/40">Погиб: {deaths} раз</div>
        <button
          onClick={() => { resetRun(false); set({ phase: "playing" }); }}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-6 py-3 font-black text-black hover:brightness-110"
        >
          <Icon name="restart" className="h-5 w-5" /> Продолжить путь
        </button>
        <button onClick={() => set({ phase: "menu" })} className="mt-2 w-full rounded-xl border border-white/15 px-6 py-2.5 text-sm font-bold text-white/70 hover:bg-white/10">
          В главное меню
        </button>
      </div>
    </div>
  );
}

export function VictoryScreen() {
  const deaths = useGame((s) => s.deaths);
  const seeds = useGame((s) => s.seeds);
  const set = useGame((s) => s.set);
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-gradient-to-b from-[#0c1626]/90 via-[#2a1f3a]/90 to-[#f59e0b]/30 p-4 backdrop-blur-sm">
      <div className="max-w-lg rounded-3xl border border-amber-200/40 bg-[#14100c]/95 p-8 text-center shadow-2xl">
        <Icon name="mountain" className="mx-auto h-14 w-14" />
        <h2 className="mt-3 text-4xl font-black text-white">ПИК ПОКОРЁН!</h2>
        <p className="mt-1 text-xs font-bold tracking-widest text-amber-300 uppercase">Ты видишь Тёплый Город</p>
        <p className="mt-4 text-sm leading-relaxed text-amber-50/90">
          Ветер пахнет хлебом и дымом. Внизу — тысяча тёплых огней, о которых рассказывал дедушка Мых.
          Ты проделал путь от маленькой норы через лес, ручей и кручи — и доказал: даже самая маленькая мышь
          может дойти до самой большой мечты.
        </p>
        <div className="mt-4 flex justify-center gap-3 text-xs font-bold text-white/70">
          <span className="rounded-full bg-white/10 px-3 py-1">Семечек: {seeds}</span>
          <span className="rounded-full bg-white/10 px-3 py-1">Погиб: {deaths}</span>
          <span className="rounded-full bg-white/10 px-3 py-1">Глава 1 пройдена</span>
        </div>
        <p className="mt-3 text-xs text-white/50 italic">Глава 2 «Тёплый Город» — скоро… Спускайся и расскажи всем!</p>
        <button
          onClick={() => { resetRun(true); set({ phase: "intro" }); }}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-6 py-3 font-black text-black hover:brightness-110"
        >
          <Icon name="restart" className="h-5 w-5" /> Пройти ещё раз
        </button>
        <button onClick={() => set({ phase: "menu" })} className="mt-2 w-full rounded-xl border border-white/15 px-6 py-2.5 text-sm font-bold text-white/70 hover:bg-white/10">
          В главное меню
        </button>
      </div>
    </div>
  );
}

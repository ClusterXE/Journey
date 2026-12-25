import { useState, useEffect } from "react";
import { Options } from "./Options";
import { RotateCcw, Mountain, Heart } from "lucide-react";
import { useGame, refs } from "../game/store";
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
  refs.player.speed = 0; refs.player.sprinting = false; refs.player.grounded = true;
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

export function MainMenu() {
  const set = useGame((s) => s.set);
  const started = useGame((s) => s.quest > 0 || s.seeds > 0 || !!s.flags.metElder);
  const [view, setView] = useState<"main" | "options" | "help">("main");
  const [cur, setCur] = useState(0);
  const entries: [string, () => void][] = [
    ...(started ? [["Продолжить", () => set({ phase: "playing" })] as [string, () => void]] : []),
    ["Новая игра", () => { resetRun(true); set({ phase: "intro" }); playQuest(); }],
    ["Настройки", () => setView("options")],
    ["Управление", () => setView("help")],
  ];
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const n = entries.length;
      if (e.code === "Escape") setView("main");
      if (view !== "main") return;
      if (e.code === "ArrowDown" || e.code === "KeyS") setCur((cur + 1) % n);
      if (e.code === "ArrowUp" || e.code === "KeyW") setCur((cur + n - 1) % n);
      if (e.code === "Enter") { e.preventDefault(); entries[cur][1](); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });
  return (
    <div className="rj absolute inset-0 z-20 overflow-y-auto text-[#f3ead2]">
      {view === "main" ? (
        <div className="flex min-h-full flex-col items-end justify-between bg-gradient-to-l from-[#17120c]/95 via-[#3a2d16]/50 to-transparent p-10">
          <h1 className="text-right leading-none drop-shadow-xl">
            <span className="block text-6xl tracking-widest md:text-8xl">RAT</span>
            <span className="block border-t-2 border-[#ffc247] pt-2 text-4xl md:text-6xl">JOURNEY</span>
          </h1>
          <nav className="flex flex-col items-end gap-3 text-2xl italic">
            {entries.map(([n, f], i) => <button key={n} onMouseEnter={() => setCur(i)} onClick={f} className={i === cur ? "text-white" : "opacity-55"}>{i === cur && "🐾 "}{n}</button>)}
          </nav>
          <small className="opacity-60">Глава 1: Лес</small>
        </div>
      ) : (
        <div className="flex min-h-full flex-col justify-center gap-6 bg-black/80 p-6 backdrop-blur-md">
          <h2 className="text-center text-3xl italic">{view === "options" ? "Настройки" : "Управление"}</h2>
          {view === "options" ? <Options /> : (
            <p className="mx-auto whitespace-pre-line text-center text-lg leading-loose">{"WASD — движение\nShift — бег, C — крадучка, Пробел — прыжок\nF — грызть, E — говорить и брать\nTab / I — припасы, M — карта"}</p>
          )}
          <button onClick={() => setView("main")} className="self-end"><kbd className="rj-key">Esc</kbd> Назад</button>
        </div>
      )}
    </div>
  );
}

export function DeathScreen() {
  const deaths = useGame((s) => s.deaths);
  const set = useGame((s) => s.set);
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-red-950/70 p-4 backdrop-blur-sm">
      <div className="max-w-md rounded-3xl border border-red-400/30 bg-[#160b0b]/95 p-8 text-center shadow-2xl">
        <Heart className="mx-auto h-12 w-12 text-red-500" fill="#ef2b3a" />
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
          <RotateCcw className="h-5 w-5" /> Продолжить путь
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
        <Mountain className="mx-auto h-12 w-12 text-amber-300" />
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
          <RotateCcw className="h-5 w-5" /> Пройти ещё раз
        </button>
        <button onClick={() => set({ phase: "menu" })} className="mt-2 w-full rounded-xl border border-white/15 px-6 py-2.5 text-sm font-bold text-white/70 hover:bg-white/10">
          В главное меню
        </button>
      </div>
    </div>
  );
}

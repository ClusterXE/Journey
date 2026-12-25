import { Play, RotateCcw, Mountain, Heart, Sparkles, Cpu, Leaf, Wind } from "lucide-react";
import { useGame, refs, type Graphics } from "../game/store";
import { WORLD, groundHeight } from "../game/world";
import { playQuest } from "../game/audio";
import { stage } from "../game/cine";

export function resetRun(full: boolean) {
  const st = useGame.getState();
  if (full) {
    refs.collectedSeeds.clear();
    refs.gnawed.clear();
    refs.gnaw.progress = 0;
    st.set({ quest: 0, seeds: 0, flags: {}, deaths: 0, timePlayed: 0 });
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

const GFX: { id: Graphics; name: string; desc: string; icon: React.ReactNode }[] = [
  { id: "low", name: "Быстрый", desc: "лёгкая трава • тени выкл • без шерсти", icon: <Wind className="h-4 w-4" /> },
  { id: "medium", name: "Сбалансированный", desc: "сглаживание • тени 1024 • базовая шерсть", icon: <Leaf className="h-4 w-4" /> },
  { id: "high", name: "Красивый", desc: "GTAO + bloom • тени 2048 • шерсть", icon: <Sparkles className="h-4 w-4" /> },
  { id: "ultra", name: "Ультра", desc: "плотная трава и шерсть • тени 4096 • GTAO • детальные модели", icon: <Cpu className="h-4 w-4" /> },
];

export function MainMenu() {
  const graphics = useGame((s) => s.graphics);
  const set = useGame((s) => s.set);
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-gradient-to-b from-[#0c1626]/95 via-[#14231a]/95 to-[#0c100c]/98 backdrop-blur-sm">
      <div className="mx-auto flex min-h-full max-w-4xl flex-col items-center justify-center px-4 py-10 text-center">
        <div className="mb-2 flex items-center gap-2 rounded-full border border-amber-200/30 bg-amber-300/10 px-4 py-1 text-xs font-bold tracking-widest text-amber-200 uppercase">
          <Mountain className="h-3.5 w-3.5" /> 3D adventure • симулятор мыши • Глава 1: Лес
        </div>
        <h1 className="text-6xl font-black tracking-tight text-white drop-shadow-2xl md:text-8xl">
          RAT <span className="bg-gradient-to-r from-amber-200 via-orange-300 to-amber-400 bg-clip-text text-transparent">JOURNEY</span>
        </h1>
        <p className="mt-2 text-sm font-semibold tracking-[0.3em] text-white/50 uppercase">Крысиная одиссея к Тёплому Городу</p>

        <div className="mt-6 max-w-2xl rounded-2xl border border-white/10 bg-white/5 p-5 text-left backdrop-blur">
          <p className="text-sm leading-relaxed text-amber-50/90">
            Ты — <b className="text-amber-200">Шустрик</b>, молодой крысёнок. Каждую ночь тебе снится пик горы и тысяча тёплых огней за ним —
            легендарный <b className="text-amber-200">Тёплый Город</b>, где зерно падает с неба, а хищников нет.
            Лес кишит лисами, совами и змеями: один удар почти смертелен. Крадись по густой траве, грызи преграды,
            говори с мирной живностью — и дойди до пика, чтобы увидеть город своими глазами.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-white/70 md:grid-cols-4">
            <div className="rounded-lg bg-black/40 p-2"><b className="text-white">WASD / стрелки</b><br />движение (без инверсии: D — вправо)</div>
            <div className="rounded-lg bg-black/40 p-2"><b className="text-white">Shift / C</b><br />бег / крадучка (Ctrl тоже)</div>
            <div className="rounded-lg bg-black/40 p-2"><b className="text-white">Space / F</b><br />прыжок / грызть (держать)</div>
            <div className="rounded-lg bg-black/40 p-2"><b className="text-white">E / ЛКМ</b><br />говорить / брать</div>
          </div>
          <p className="mt-2 text-[11px] text-white/50">Управление без инверсии, работает на русской и английской раскладке. Мышь вверх — взгляд вверх.</p>
        </div>

        <div className="mt-5 w-full max-w-2xl">
          <div className="mb-2 text-xs font-black tracking-widest text-white/60 uppercase">Уровень графики</div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {GFX.map((g) => (
              <button
                key={g.id}
                onClick={() => set({ graphics: g.id })}
                className={`rounded-xl border p-3 text-left transition-all ${graphics === g.id ? "border-amber-300 bg-amber-300/15 shadow-[0_0_20px_rgba(252,211,77,0.3)]" : "border-white/10 bg-white/5 hover:bg-white/10"}`}
              >
                <div className="flex items-center gap-1.5 text-sm font-bold text-white">{g.icon}{g.name}</div>
                <div className="mt-1 text-[11px] leading-snug text-white/60">{g.desc}</div>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-white/40">Ультра: сглаженные модели со скелетом, многослойная шерсть, PBR-материалы, GTAO и мягкий отражённый свет от окружения (упрощённая замена DDGI).</p>
        </div>

        <button
          onClick={() => { resetRun(true); set({ phase: "intro" }); playQuest(); }}
          className="group mt-7 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-400 px-10 py-4 text-xl font-black text-black shadow-[0_10px_40px_rgba(251,146,60,0.5)] transition-transform hover:scale-105"
        >
          <Play className="h-6 w-6 fill-black" /> Начать путь
        </button>
        <div className="mt-3 text-xs text-white/40">Клик по игре захватывает мышь • Esc — освободить • Масштаб мира: ты размером с жёлудь</div>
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

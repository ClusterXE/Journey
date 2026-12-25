import { useEffect, useRef, useState } from "react";
import { Heart, Zap, Footprints, EyeOff, ArrowBigUp, Cookie, Eye, TriangleAlert, Navigation, Volume2, VolumeX, CircleHelp } from "lucide-react";
import { useGame, QUESTS, refs, objectiveFor } from "../game/store";
import { voiceBlip } from "../game/audio";
import { INTRO } from "../game/cine";

function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ── Сердечки 6 шт, по 0.5 за удар ──
function Hearts() {
  const hearts = useGame((s) => s.hearts);
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: 6 }).map((_, i) => {
        const v = hearts - i * 2; // 2..1..0
        return (
          <div key={i} className="relative h-8 w-8 drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)]">
            <Heart className="absolute inset-0 h-8 w-8 text-black/60" fill="rgba(20,10,10,0.85)" strokeWidth={1.5} />
            {(v >= 2) && <Heart className="absolute inset-0 h-8 w-8 text-red-500" fill="#ef2b3a" strokeWidth={1.5} />}
            {(v === 1) && (
              <>
                <div className="absolute inset-0 overflow-hidden" style={{ width: "50%" }}>
                  <Heart className="h-8 w-8 text-red-500" fill="#ef2b3a" strokeWidth={1.5} />
                </div>
                <Heart className="absolute inset-0 h-8 w-8 text-red-500/40" fill="transparent" strokeWidth={1.5} />
              </>
            )}
            {v <= 0 && <Heart className="absolute inset-0 h-8 w-8 text-white/25" fill="rgba(255,255,255,0.08)" strokeWidth={1.5} />}
          </div>
        );
      })}
    </div>
  );
}

function Compass() {
  const yaw = useGame((s) => s.compassYaw);
  const px = useGame((s) => s.playerX);
  const pz = useGame((s) => s.playerZ);
  const quest = useGame((s) => s.quest);
  const threat = useGame((s) => s.threatDir);
  const [, force] = useState(0);
  // обновляем дистанцию плавно
  useEffect(() => {
    const id = setInterval(() => force((v) => v + 1), 500);
    return () => clearInterval(id);
  }, []);
  const W = 420;
  const FOV = (140 * Math.PI) / 180;
  const pxPerRad = W / FOV;
  const cards = [
    { label: "С", yaw: Math.PI, color: "#ff8080" },
    { label: "В", yaw: Math.PI / 2, color: "#e8e8e8" },
    { label: "Ю", yaw: 0, color: "#e8e8e8" },
    { label: "З", yaw: -Math.PI / 2, color: "#e8e8e8" },
  ];
  const obj = objectiveFor(quest);
  const angObj = Math.atan2(obj.x - px, obj.z - pz);
  const dObj = wrap(angObj - yaw);
  const distObj = Math.hypot(obj.x - px, obj.z - pz);
  return (
    <div className="pointer-events-none relative mx-auto" style={{ width: W, maxWidth: "92vw" }}>
      <div className="relative h-11 overflow-hidden rounded-full border border-white/20 bg-black/55 shadow-lg backdrop-blur-md">
        {/* риски */}
        <div className="absolute inset-0 opacity-30"
          style={{ backgroundImage: "repeating-linear-gradient(90deg, rgba(255,255,255,0.5) 0 1px, transparent 1px 12px)" }} />
        {/* кардиналы */}
        {cards.map((c) => {
          const d = wrap(c.yaw - yaw);
          if (Math.abs(d) > FOV / 2) return null;
          const x = W / 2 + d * pxPerRad;
          return (
            <div key={c.label} className="absolute top-0 flex h-full w-8 -translate-x-1/2 flex-col items-center justify-center" style={{ left: x }}>
              <span className="text-sm font-black" style={{ color: c.color }}>{c.label}</span>
              <span className="h-1.5 w-0.5 bg-white/60" />
            </div>
          );
        })}
        {/* цель */}
        {Math.abs(dObj) < FOV / 2 ? (
          <div className="absolute top-0 flex h-full -translate-x-1/2 flex-col items-center justify-center" style={{ left: W / 2 + dObj * pxPerRad }}>
            <Navigation className="h-4 w-4 fill-amber-300 text-amber-300 drop-shadow" />
            <span className="text-[10px] font-bold text-amber-200">{Math.round(distObj)}м</span>
          </div>
        ) : (
          <div className={`absolute top-1/2 -translate-y-1/2 ${dObj > 0 ? "right-2" : "left-2"} flex items-center gap-1`}>
            <Navigation className={`h-4 w-4 fill-amber-300 text-amber-300 ${dObj > 0 ? "rotate-90" : "-rotate-90"}`} />
            <span className="text-[10px] font-bold text-amber-200">{Math.round(distObj)}м</span>
          </div>
        )}
        {/* угроза */}
        {threat !== null && (() => {
          const dd = wrap(threat);
          if (Math.abs(dd) > FOV / 2) return (
            <div className={`absolute top-1/2 -translate-y-1/2 ${dd > 0 ? "right-10" : "left-10"}`}>
              <TriangleAlert className="h-4 w-4 animate-pulse text-red-500" />
            </div>
          );
          return (
            <div className="absolute top-0 flex h-full -translate-x-1/2 flex-col items-center justify-center" style={{ left: W / 2 + dd * pxPerRad }}>
              <TriangleAlert className="h-4 w-4 animate-pulse text-red-500" />
            </div>
          );
        })()}
        {/* центр */}
        <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-amber-300/90" />
      </div>
      <div className="mt-1 text-center text-[11px] font-semibold tracking-widest text-amber-100/90 uppercase">
        {obj.label} • {Math.round(distObj)} м {dObj > 0.2 ? "→" : dObj < -0.2 ? "←" : "↑"}
      </div>
    </div>
  );
}

// печатает текст; пока печатает — персонаж «говорит»
function useTypewriter(text: string, who: "hero" | "npc", voice: string, key: string) {
  const [state, setState] = useState({ key: "", n: 0 });
  const n = state.key === key ? state.n : 0;
  useEffect(() => {
    if (!text) return;
    voiceBlip(voice, key.length + text.length, text.length);
    refs.talking = who;
    setState({ key, n: 0 });
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setState((s) => ({ key, n: Math.max(s.key === key ? s.n : 0, i) }));
      if (i >= text.length) { clearInterval(id); refs.talking = null; }
    }, 34);
    return () => { clearInterval(id); refs.talking = null; };
  }, [key]);
  const done = n >= text.length;
  useEffect(() => { if (done) refs.talking = null; }, [done, key]);
  return { shown: text.slice(0, n), done, finish: () => setState({ key, n: text.length }) };
}

// ── Пролог: субтитры и киноплашки ──
function IntroOverlay() {
  const index = useGame((s) => s.introLine);
  const text = INTRO[index]?.text ?? "";
  const { shown, done, finish } = useTypewriter(text, "hero", "hero", `intro-${index}`);
  const next = () => {
    if (!done) finish();
    else refs.intro.next = true;
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "Escape" || e.code === "KeyQ") refs.intro.skip = true;
      else if (e.code === "KeyE" || e.code === "Space" || e.code === "Enter") { e.preventDefault(); next(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });
  return (
    <div className="absolute inset-0 z-30" onClick={next}>
      <div className="intro-fade pointer-events-none absolute inset-0 bg-black" />
      <div className="absolute top-0 right-0 left-0 h-[11vh] bg-black" />
      <div className="absolute right-0 bottom-0 left-0 h-[11vh] bg-black" />
      {index < 2 && (
        <div className="intro-title absolute top-[18vh] right-0 left-0 text-center text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
          <div className="text-xs font-bold tracking-[0.5em] text-amber-200 uppercase">Глава 1</div>
          <div className="text-4xl font-black tracking-wide md:text-5xl">Отражение</div>
        </div>
      )}
      {text && (
        <div className="absolute right-0 bottom-[12vh] left-0 px-6 text-center">
          <div className="mb-1 text-xs font-black tracking-widest text-amber-300 uppercase">Шустрик</div>
          <p className="mx-auto max-w-2xl text-sm leading-snug font-semibold text-white italic drop-shadow-[0_2px_6px_rgba(0,0,0,1)] md:text-xl">{shown}</p>
        </div>
      )}
      <button
        onClick={(e) => { e.stopPropagation(); refs.intro.skip = true; }}
        className="absolute right-4 bottom-[3vh] rounded-full border border-white/25 px-4 py-1.5 text-xs font-bold text-white/70 hover:bg-white/10"
      >
        Пропустить [Q]
      </button>
      <div className="absolute bottom-[4vh] left-4 text-xs text-white/40">E / Пробел / клик — дальше</div>
    </div>
  );
}

export function Intro() {
  return <IntroOverlay />;
}

function DialogueBox() {
  const dlg = useGame((s) => s.dialogue);
  const advance = useGame((s) => s.advanceDialogue);
  const line = dlg?.lines[dlg.index];
  const { shown, done, finish } = useTypewriter(
    line?.text ?? "",
    line?.speaker ?? "npc",
    !dlg ? "hero" : line?.speaker === "hero" ? "hero" : dlg.npcId,
    dlg ? `${dlg.npcId}-${dlg.index}` : "none"
  );
  useEffect(() => {
    if (!dlg) return;
    const h = (e: KeyboardEvent) => {
      const k = (e.key || "").toLowerCase();
      const code = (e.code || "").toLowerCase();
      if (code === "keye" || k === "e" || k === "у" || k === " " || k === "enter" || code === "space" || code === "enter") {
        e.preventDefault();
        if (e.repeat) return;
        if (!done) finish();
        else advance();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [dlg, done, finish, advance]);
  if (!dlg || !line) return null;
  const isHero = line.speaker === "hero";
  return (
    <div className="pointer-events-auto absolute right-0 bottom-0 left-0 z-30 px-4 pb-[2vh]">
      <div className="mx-auto max-w-3xl">
        <div className="mb-2 flex items-center justify-between text-xs text-white/60">
          <span>{dlg.index + 1} / {dlg.lines.length}</span>
          <span className="italic">E / Пробел — дальше</span>
        </div>
        <button
          onClick={() => {
            if (!done) finish();
            else advance();
          }}
          className="w-full rounded-2xl border border-white/15 bg-[#14100c]/90 p-4 text-left shadow-2xl backdrop-blur-md transition hover:bg-[#1d1610]/95"
        >
          <div className="mb-1 flex items-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs font-black tracking-wide uppercase"
              style={{ background: isHero ? "#6e5c50" : dlg.npcColor, color: "#14100c" }}
            >
              {isHero ? "Шустрик" : dlg.npcName}
            </span>
            {!done && <Volume2 className="h-3.5 w-3.5 animate-pulse text-white/50" />}
          </div>
          <p className="min-h-[3rem] text-[15px] leading-relaxed text-amber-50 md:text-base">{shown}<span className="animate-pulse">▍</span></p>
        </button>
      </div>
    </div>
  );
}

function TouchControls() {
  const press = (key: string, v: boolean) => {
    refs.keys[key] = v;
    if (key === "w") { refs.keys["keyw"] = v; }
    if (key === "a") { refs.keys["keya"] = v; }
    if (key === "s") { refs.keys["keys"] = v; }
    if (key === "d") { refs.keys["keyd"] = v; }
    if (key === "f") { refs.keys["keyf"] = v; }
    if (key === "shift") { refs.keys["shiftleft"] = v; refs.keys["shiftright"] = v; }
    if (key === " ") { refs.keys["space"] = v; }
  };
  const pressE = () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "e", code: "KeyE" }));
  };
  const btn = "flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/45 text-white/90 backdrop-blur active:bg-amber-400/60 font-black";
  return (
    <div className="pointer-events-auto absolute right-3 bottom-28 z-20 flex flex-col gap-2 md:hidden">
      <div className="flex gap-2">
        <button className={btn} onTouchStart={() => press(" ", true)} onTouchEnd={() => press(" ", false)}>⤒</button>
        <button className={btn} onTouchStart={() => { refs.player.sneaking = !refs.player.sneaking; }}>🥷</button>
      </div>
      <div className="flex gap-2">
        <button className={btn} onTouchStart={() => press("shift", true)} onTouchEnd={() => press("shift", false)}>≫</button>
        <button className={btn} onTouchStart={pressE}>E</button>
        <button className={btn} onTouchStart={() => press("f", true)} onTouchEnd={() => press("f", false)}>F</button>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1">
        {[["w", "▲"], ["a", "◀"], ["s", "▼"], ["d", "▶"]].map(([k, l]) => (
          <button key={k} className={btn} onTouchStart={() => press(k, true)} onTouchEnd={() => press(k, false)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

export function HUD() {
  const stamina = useGame((s) => s.stamina);
  const sneaking = useGame((s) => s.sneaking);
  const sprinting = useGame((s) => s.sprinting);
  const detection = useGame((s) => s.detection);
  const chased = useGame((s) => s.chased);
  const quest = useGame((s) => s.quest);
  const seeds = useGame((s) => s.seeds);
  const seedsTotal = useGame((s) => s.seedsTotal);
  const prompt = useGame((s) => s.prompt);
  const promptKey = useGame((s) => s.promptKey);
  const gnawing = useGame((s) => s.gnawing);
  const gnawProgress = useGame((s) => s.gnawProgress);
  const toast = useGame((s) => s.toast);
  const muted = useGame((s) => s.muted);
  const set = useGame((s) => s.set);
  const showHelp = useGame((s) => s.showHelp);
  const hearts = useGame((s) => s.hearts);
  const cinBar = useGame((s) => s.cinBar);
  const dialogue = useGame((s) => s.dialogue);
  const toastT = useRef<number>(0);
  const [toastVisible, setToastVisible] = useState(false);
  useEffect(() => {
    if (toast) {
      setToastVisible(true);
      toastT.current = window.setTimeout(() => setToastVisible(false), 3400);
      return () => clearTimeout(toastT.current);
    }
  }, [toast]);

  const q = QUESTS[Math.min(quest, QUESTS.length - 1)];

  const inDlg = !!dialogue;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col">
      {/* кинополосы — широкие */}
      <div className={`absolute top-0 right-0 left-0 bg-black transition-all duration-700 ${cinBar ? "h-[13vh]" : "h-0"}`} />
      <div className={`absolute right-0 bottom-0 left-0 bg-black transition-all duration-700 ${cinBar ? "h-[13vh]" : "h-0"}`} />

      {/* верх: HUD — в диалоге только сердечки */}
      <div className={`flex items-start justify-between gap-3 p-3 md:p-4 ${inDlg ? "pt-[14vh]" : ""}`}>
        <div className="flex flex-col gap-2">
          <Hearts />
          {!inDlg && (
            <>
              {/* стамина + способности */}
              <div className="w-52 rounded-xl border border-white/15 bg-black/55 p-2 backdrop-blur-md">
                <div className="mb-1.5 flex items-center gap-1.5">
                  <Zap className={`h-3.5 w-3.5 ${stamina < 25 ? "animate-pulse text-red-400" : "text-amber-300"}`} />
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full rounded-full transition-all ${stamina < 25 ? "bg-red-500" : sprinting ? "bg-amber-300" : "bg-emerald-400"}`}
                      style={{ width: `${stamina}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-white/70">{Math.round(stamina)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Ability icon={<Footprints className="h-3.5 w-3.5" />} active={sprinting} label="Shift-бег" />
                  <Ability icon={<EyeOff className="h-3.5 w-3.5" />} active={sneaking} label="C-крад." />
                  <Ability icon={<ArrowBigUp className="h-3.5 w-3.5" />} active={false} label="Space" />
                  <Ability icon={<Cookie className="h-3.5 w-3.5" />} active={gnawing} label="F-грызть" />
                  <div className="ml-auto flex items-center gap-1 text-[10px] font-bold text-amber-200">
                    <Cookie className="h-3 w-3" /> {seeds}/{seedsTotal}
                  </div>
                </div>
              </div>
              {/* квест */}
              <div className="w-64 max-w-[60vw] rounded-xl border border-amber-200/20 bg-black/55 p-2.5 backdrop-blur-md">
                <div className="text-[10px] font-black tracking-widest text-amber-300/90 uppercase">Глава 1 • Задание {Math.min(quest + 1, 7)}/7</div>
                <div className="text-sm font-bold text-white">{q.title}</div>
                <div className="text-xs leading-snug text-white/70">{q.desc}</div>
              </div>
            </>
          )}
        </div>

        {!inDlg && <Compass />}

        {!inDlg && (
          <div className="flex w-40 flex-col items-end gap-2">
            <div className="pointer-events-auto flex gap-1.5">
              <button onClick={() => set({ muted: !muted })} className="rounded-full border border-white/20 bg-black/55 p-2 text-white/80 backdrop-blur hover:bg-black/80">
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button onClick={() => set({ showHelp: !showHelp })} className="rounded-full border border-white/20 bg-black/55 p-2 text-white/80 backdrop-blur hover:bg-black/80">
                <CircleHelp className="h-4 w-4" />
              </button>
            </div>
            {/* детект */}
            <div className={`flex items-center gap-2 rounded-full border px-3 py-1.5 backdrop-blur transition-all ${chased ? "animate-pulse border-red-500 bg-red-950/80" : detection > 5 ? "border-amber-300/50 bg-black/60" : "border-white/10 bg-black/40 opacity-60"}`}>
              <Eye className={`h-4 w-4 ${chased ? "text-red-400" : "text-amber-200"}`} />
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/15">
                <div className={`h-full ${chased ? "bg-red-500" : "bg-amber-300"}`} style={{ width: `${Math.min(100, detection)}%` }} />
              </div>
            </div>
            {chased && <div className="animate-pulse rounded-lg bg-red-600 px-3 py-1 text-xs font-black tracking-widest text-white uppercase">Заметили! Беги!</div>}
            {sneaking && !chased && <div className="rounded-lg border border-emerald-300/30 bg-emerald-950/70 px-3 py-1 text-[11px] font-bold text-emerald-200">Скрытность • тебя почти не видно</div>}
            {showHelp && (
              <div className="rounded-xl border border-white/15 bg-black/70 p-2.5 text-[11px] leading-relaxed text-white/80 backdrop-blur">
                <b className="text-amber-200">WASD / стрелки</b> — движение<br />
                <b className="text-amber-200">Мышь</b> — камера (без инверсии)<br />
                <b className="text-amber-200">Space</b> — прыжок<br />
                <b className="text-amber-200">Shift</b> — бег на четырёх лапах<br />
                <b className="text-amber-200">C / Ctrl</b> — украдка<br />
                <b className="text-amber-200">E / Enter / ЛКМ</b> — говорить/брать<br />
                <b className="text-amber-200">F / G / ЛКМ (держать)</b> — грызть<br />
                <span className="text-white/50">Работает на RU и EN раскладке</span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex-1" />

      {/* тост — не в диалоге */}
      {!inDlg && toast && toastVisible && (
        <div className="mx-auto mb-3 max-w-md rounded-full border border-amber-200/30 bg-black/70 px-5 py-2 text-center text-sm font-semibold text-amber-100 shadow-xl backdrop-blur">
          {toast}
        </div>
      )}

      {/* промпт взаимодействия — кликабельный */}
      {prompt && !dialogue && (
        <button
          onClick={() => {
            if (promptKey === "F") {
              refs.keys["keyf"] = true;
              setTimeout(() => (refs.keys["keyf"] = false), 400);
            } else {
              window.dispatchEvent(new KeyboardEvent("keydown", { key: "e", code: "KeyE" }));
            }
          }}
          className="pointer-events-auto mx-auto mb-4 flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/20 bg-black/65 px-5 py-2.5 shadow-2xl backdrop-blur-md transition hover:bg-black/85"
        >
          {promptKey && <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-300 text-lg font-black text-black shadow">{promptKey}</span>}
          <span className="text-sm font-semibold text-white">{prompt}</span>
        </button>
      )}

      {/* прогресс грызения — не в диалоге */}
      {!inDlg && gnawing && (
        <div className="mx-auto mb-4 w-72">
          <div className="mb-1 text-center text-xs font-black tracking-widest text-amber-200 uppercase">Грызём…</div>
          <div className="h-3 overflow-hidden rounded-full border border-amber-200/40 bg-black/70">
            <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all" style={{ width: `${gnawProgress * 100}%` }} />
          </div>
        </div>
      )}

      {/* виньетка урона — не в диалоге */}
      {!inDlg && hearts <= 4 && (
        <div className="pointer-events-none absolute inset-0 animate-pulse" style={{ boxShadow: "inset 0 0 120px 40px rgba(220,20,30,0.55)" }} />
      )}
      {!inDlg && chased && (
        <div className="pointer-events-none absolute inset-0" style={{ boxShadow: "inset 0 0 100px 20px rgba(220,20,30,0.35)" }} />
      )}

      <DialogueBox />
      {!inDlg && <TouchControls />}
    </div>
  );
}

function Ability({ icon, active, label }: { icon: React.ReactNode; active: boolean; label: string }) {
  return (
    <div title={label} className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-all ${active ? "border-amber-300 bg-amber-300 text-black shadow-[0_0_10px_rgba(252,211,77,0.7)]" : "border-white/15 bg-white/5 text-white/60"}`}>
      {icon}
    </div>
  );
}

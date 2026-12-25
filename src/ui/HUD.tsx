import { useEffect, useRef, useState } from "react";
import { Icon, HeartIcon, type IconName } from "./icons";
import { useGame, QUESTS, refs, objectiveFor } from "../game/store";
import { Tale } from "./Tale";
import { MapView } from "./MiniMap";
import { SideTasks, RaceTimer } from "./SidePanel";
import { ITEMS, NPC_SPOTS } from "../game/world";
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
        return <HeartIcon key={i} value={v >= 2 ? 2 : v === 1 ? 1 : 0} className="h-8 w-8 drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]" />;
      })}
    </div>
  );
}

const ICONS: Record<string, IconName> = { acorn: "acorn", crystal: "crystal", trinket: "key" };
/** до четырёх ближайших находок и собеседников в радиусе 30 м */
function nearby(px: number, pz: number) {
  const g = useGame.getState();
  const under = g.playerY < -8;
  const list = ITEMS.filter((i) => i.kind !== "berry" && i.under === under && !refs.collectedSeeds.has(i.id)).map((i) => ({ id: i.id, x: i.x, z: i.z, icon: ICONS[i.kind] as IconName }));
  if (!under)
    for (const [id, flag] of [["squirrel", "squirrelDone"], ["hedgehog", "hedgehogDone"], ["snail", "metSnail"]] as const)
      if (!g.flags[flag]) list.push({ id, x: NPC_SPOTS[id].x, z: NPC_SPOTS[id].z, icon: "exclaim" as IconName });
  return list
    .map((m) => ({ ...m, d: Math.hypot(m.x - px, m.z - pz) }))
    .filter((m) => m.d < 30)
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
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
      <div className="relative h-11 overflow-hidden rounded-full bg-gradient-to-r from-transparent via-black/50 to-transparent">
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
            <Icon name="navigation" className="h-4 w-4 drop-shadow" />
            <span className="text-[10px] font-bold text-amber-200">{Math.round(distObj)}м</span>
          </div>
        ) : (
          <div className={`absolute top-1/2 -translate-y-1/2 ${dObj > 0 ? "right-2" : "left-2"} flex items-center gap-1`}>
            <Icon name="navigation" className={`h-4 w-4 ${dObj > 0 ? "rotate-90" : "-rotate-90"}`} />
            <span className="text-[10px] font-bold text-amber-200">{Math.round(distObj)}м</span>
          </div>
        )}
        {/* угроза */}
        {threat !== null && (() => {
          const dd = wrap(threat);
          if (Math.abs(dd) > FOV / 2) return (
            <div className={`absolute top-1/2 -translate-y-1/2 ${dd > 0 ? "right-10" : "left-10"}`}>
              <Icon name="warning" className="h-4 w-4 animate-pulse" />
            </div>
          );
          return (
            <div className="absolute top-0 flex h-full -translate-x-1/2 flex-col items-center justify-center" style={{ left: W / 2 + dd * pxPerRad }}>
              <Icon name="warning" className="h-4 w-4 animate-pulse" />
            </div>
          );
        })()}
        {/* занятия поблизости */}
        {nearby(px, pz).map((m) => {
          const d = wrap(Math.atan2(m.x - px, m.z - pz) - yaw);
          if (Math.abs(d) > FOV / 2) return null;
          return <Icon key={m.id} name={m.icon} className="absolute bottom-0.5 h-3.5 w-3.5 -translate-x-1/2" style={{ left: W / 2 + d * pxPerRad }} />;
        })}
        {/* центр */}
        <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-amber-300/90" />
      </div>
      <div className="mt-1 text-center text-[11px] font-semibold tracking-widest text-amber-100/90 uppercase">
        {obj.label} • {Math.round(distObj)} м <Icon name={dObj > 0.2 ? "right" : dObj < -0.2 ? "left" : "up"} className="-mt-0.5 h-3 w-3" />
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
  const who = INTRO[index]?.who ?? "Шустрик";
  const narr = who === "Рассказчик";
  const text = INTRO[index]?.text ?? "";
  const { shown, done, finish } = useTypewriter(text, narr ? "npc" : "hero", narr ? "npc" : "hero", `intro-${index}`);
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
          <div className="mb-1 text-xs font-black tracking-widest text-amber-300 uppercase">{who}</div>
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

export function IntroScene() {
  return <IntroOverlay />;
}

function DialogueBox() {
  const dlg = useGame((s) => s.dialogue);
  const advance = useGame((s) => s.advanceDialogue);
  const choose = useGame((s) => s.chooseLine);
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
      const opts = dlg.lines[dlg.index]?.choices;
      if (opts) { const i = ["Digit1", "Digit2", "Digit3"].indexOf(e.code); if (i >= 0) choose(i); return; }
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
  }, [dlg, done, finish, advance, choose]);
  if (!dlg || !line) return null;
  const isHero = line.speaker === "hero";
  return (
    <div className="pointer-events-auto absolute right-0 bottom-0 left-0 z-30 px-4 pb-[2vh]">
      <div className="mx-auto max-w-3xl">
        <div className="mb-2 flex items-center justify-between text-xs text-white/60">
          <span>{dlg.index + 1} / {dlg.lines.length}</span>
          <span className="italic">E / Пробел — дальше</span>
        </div>
        {line.choices && (
          <div className="rj mb-2 flex flex-col items-end gap-2">
            {line.choices.map(([say], i) => <button key={say} onClick={() => choose(i)} className="rj-slot px-5 py-2 text-[#f3ead2] hover:bg-white/20"><kbd className="rj-key">{i + 1}</kbd> {say}</button>)}
          </div>
        )}
        <button
          onClick={() => {
            if (!done) finish();
            else if (!line.choices) advance();
          }}
          className="w-full rj rounded-[2rem] border border-[#f3ead2]/25 bg-black/65 px-8 py-4 text-center"
        >
          <div className="mb-1 flex items-center justify-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs font-black tracking-wide uppercase"
              style={{ background: isHero ? "#6e5c50" : dlg.npcColor, color: "#14100c" }}
            >
              {isHero ? "Шустрик" : dlg.npcName}
            </span>
            {!done && <Icon name="volume" className="h-4 w-4 animate-pulse text-white/60" />}
          </div>
          <p className="min-h-[3rem] text-[15px] leading-relaxed text-amber-50 md:text-base">{shown}{done && <Icon name="triDown" className="mx-auto mt-1 block h-4 w-4 animate-bounce" />}</p>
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
        <button className={btn} onTouchStart={() => press(" ", true)} onTouchEnd={() => press(" ", false)}><Icon name="jump" className="h-6 w-6" /></button>
        <button className={btn} onTouchStart={() => { refs.player.sneaking = !refs.player.sneaking; }}><Icon name="sneak" className="h-6 w-6" /></button>
      </div>
      <div className="flex gap-2">
        <button className={btn} onTouchStart={() => press("shift", true)} onTouchEnd={() => press("shift", false)}><Icon name="sprint" className="h-6 w-6" /></button>
        <button className={btn} onTouchStart={pressE}>E</button>
        <button className={btn} onTouchStart={() => press("f", true)} onTouchEnd={() => press("f", false)}><Icon name="tooth" className="h-6 w-6" /></button>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1">
        {([["w", "up"], ["a", "left"], ["s", "down"], ["d", "right"]] as [string, IconName][]).map(([k, l]) => (
          <button key={k} className={btn} onTouchStart={() => press(k, true)} onTouchEnd={() => press(k, false)}><Icon name={l} className="h-5 w-5" /></button>
        ))}
      </div>
    </div>
  );
}

export function HUD() {
  const stamina = useGame((s) => s.stamina);
  const sneaking = useGame((s) => s.sneaking);
  const sprinting = useGame((s) => s.sprinting);
  const winded = useGame((s) => s.winded);
  const grounded = useGame((s) => s.grounded);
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
  const set = useGame((s) => s.set);
  const hearts = useGame((s) => s.hearts);
  const cinBar = useGame((s) => s.cinBar);
  const dialogue = useGame((s) => s.dialogue);
  const hudMin = useGame((s) => s.hudMin);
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

      <div className={`flex items-start justify-between gap-3 p-4 ${inDlg ? "pt-[14vh]" : ""}`}>
        <div className="flex w-52 flex-col gap-2">
          <Hearts />
          {!inDlg && !hudMin && (
            <>
              <div className="flex gap-1.5">
                <Ability icon="sprint" active={sprinting} label="Shift — бег" />
                <Ability icon="sneak" active={sneaking} label="C — крадучка" />
                <Ability icon="jump" active={!grounded} label="Пробел — прыжок" />
                <Ability icon="tooth" active={gnawing} label="F — грызть" />
              </div>
              <div className="flex items-center gap-1.5">
                <Icon name="bolt" className={`h-4 w-4 ${winded ? "animate-pulse" : ""}`} />
                <div className={`h-1.5 w-36 overflow-hidden rounded-full bg-black/55 ring-1 ring-black/40 transition-opacity duration-700 ${stamina >= 99 ? "opacity-30" : ""}`}>
                  <div className={`h-full ${winded ? "animate-pulse bg-amber-500" : stamina < 25 ? "animate-pulse bg-red-500" : "bg-lime-300"}`} style={{ width: `${stamina}%` }} />
                </div>
              </div>
              {!inDlg && <SideTasks />}
            </>
          )}
        </div>
        {!inDlg && !hudMin && <Compass />}
        {!inDlg && !hudMin && (
          <div className="rj flex w-52 justify-end gap-2 text-white">
            <div className="rj-slot flex h-12 items-center gap-1.5 px-3 text-lg"><Icon name="seed" className="h-6 w-6" /> {seeds}/{seedsTotal}</div>
            <button onClick={() => set({ menu: 0 })} className="rj-slot pointer-events-auto flex h-12 items-center gap-2 px-3"><Icon name="menu" className="h-4 w-4" /> Tab</button>
          </div>
        )}
      </div>
      {!inDlg && <QuestBanner key={quest} title={q.title} />}
      {!inDlg && <RaceTimer />}
      {!inDlg && !hudMin && (
        <div className="rj absolute right-4 bottom-4 hidden flex-col items-center gap-2 text-white md:flex">
          <div className={`flex items-center gap-2 ${chased ? "animate-pulse text-red-400" : detection > 5 ? "text-amber-200" : "opacity-60"}`}>
            <Icon name="eye" className="h-5 w-5" />
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-black/60">
              <div className="h-full bg-current" style={{ width: `${Math.min(100, detection)}%` }} />
            </div>
          </div>
          <div className="rj-slot flex items-center gap-2 rounded-full px-3 py-1 text-xs"><Icon name="sun" className="h-4 w-4" /> День <Icon name="bolt" className="h-4 w-4" /> {Math.round(stamina)}</div>
          <div className={`h-40 w-40 overflow-hidden rounded-full border-2 shadow-xl ${chased ? "border-red-500" : "border-[#f3ead2]/70"}`}><MapView /></div>
          <div className="text-xs"><kbd className="rj-key">M</kbd> карта</div>
        </div>
      )}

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
          className="rj pointer-events-auto absolute top-[62%] left-[56%] flex cursor-pointer items-center gap-3 bg-gradient-to-r from-black/80 to-transparent py-2 pr-12 pl-2"
        >
          {promptKey && <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f3ead2] text-lg font-black text-black shadow">{promptKey}</span>}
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

function QuestBanner({ title }: { title: string }) {
  return (
    <div className="rj rj-banner mx-auto mt-3 border-y border-[#ffc247]/60 bg-gradient-to-r from-transparent via-black/60 to-transparent px-16 py-2 text-2xl text-[#f3ead2]">{title}</div>
  );
}

function Ability({ icon, active, label }: { icon: IconName; active: boolean; label: string }) {
  return (
    <div title={label} className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-all ${active ? "border-amber-300 bg-amber-200/25 shadow-[0_0_12px_rgba(252,211,77,0.75)]" : "border-white/20 bg-black/50 opacity-75"}`}>
      <Icon name={icon} className="h-5 w-5" />
    </div>
  );
}

export function Intro() {
  return useGame((s) => s.tale) ? <Tale /> : <IntroScene />;
}

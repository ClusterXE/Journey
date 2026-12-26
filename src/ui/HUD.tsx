import { useEffect, useRef, useState } from "react";
import { Icon, HeartIcon, animalIcon, type IconName } from "./icons";
import { useGame, QUESTS, refs, objectiveFor } from "../game/store";
import { Tale } from "./Tale";
import { MapView } from "./MiniMap";
import { RaceTimer } from "./SidePanel";
import { Ink, KeyHints, Cap, useMenuKeys } from "./kena";
import { ITEMS, NPC_SPOTS } from "../game/world";
import { voiceBlip } from "../game/audio";
import { INTRO_VOICE, playVoice, stopVoice } from "../game/voiceover";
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
    <div className="pointer-events-none relative mx-auto" style={{ width: W, maxWidth: "46vw" }}>
      <div className="relative h-11 overflow-hidden" style={{ maskImage: "linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent)" }}>
        <div className="absolute inset-x-0 top-1/2 h-px bg-white/40" />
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
function useTypewriter(text: string, who: "hero" | "npc", voice: string, key: string, voiceSrc?: string) {
  const [state, setState] = useState({ key: "", n: 0 });
  const n = state.key === key ? state.n : 0;
  useEffect(() => {
    if (!text) return;
    if (voiceSrc) playVoice(voiceSrc);
    else voiceBlip(voice, key.length + text.length, text.length);
    refs.talking = who;
    setState({ key, n: 0 });
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setState((s) => ({ key, n: Math.max(s.key === key ? s.n : 0, i) }));
      if (i >= text.length) { clearInterval(id); refs.talking = null; }
    }, 34);
    return () => { clearInterval(id); refs.talking = null; if (voiceSrc) stopVoice(); };
  }, [key]);
  const done = n >= text.length;
  useEffect(() => { if (done) refs.talking = null; }, [done, key]);
  return { shown: text.slice(0, n), done, finish: () => setState({ key, n: text.length }) };
}

// ── Пролог: субтитры и киноплашки ──
function IntroOverlay() {
  const index = useGame((s) => s.introLine);
  const who = INTRO[index]?.who ?? "Пип";
  const narr = who === "Рассказчик";
  const text = INTRO[index]?.text ?? "";
  const voiceSrc = narr ? INTRO_VOICE[index] : undefined;
  const { shown, done, finish } = useTypewriter(text, narr ? "npc" : "hero", narr ? "npc" : "hero", `intro-${index}`, voiceSrc);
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
      <div className="absolute top-0 right-0 left-0 h-[14vh] bg-black" />
      <div className="absolute right-0 bottom-0 left-0 h-[17vh] bg-black" />
      {index < 2 && (
        <div className="intro-title kn-title absolute top-[20vh] right-0 left-0 text-center text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
          <div className="text-lg tracking-[0.4em]">Глава 1</div>
          <div className="text-5xl tracking-wide md:text-6xl">Отражение</div>
        </div>
      )}
      {text && (
        <div className="absolute right-0 bottom-0 left-0 flex h-[17vh] flex-col items-center px-28 pt-2 text-center">
          <div className="kn-title text-sm text-[#9fd8ee]">{who}</div>
          <p className={`max-w-3xl text-[15px] leading-snug text-white md:text-lg ${narr ? "italic" : ""}`}>{shown}</p>
        </div>
      )}
      <KeyHints className="absolute right-[3%] bottom-[3vh] !gap-3 text-white/70" items={[{ k: "Q", label: "Пропустить", on: () => (refs.intro.skip = true) }]} />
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
  const next = () => {
    if (!done) finish();
    else if (!line.choices) advance();
  };
  return (
    <div className="pointer-events-auto absolute inset-0 z-30" onClick={next}>
      {line.choices && (
        <Ink className="!absolute bottom-[18vh] left-1/2 w-[min(32rem,92vw)] -translate-x-1/2 text-[#f1efe8]" seed={61} bottom={3}>
          <div className="flex flex-col items-center py-3">
            {line.choices.map(([say], i) => (
              <button key={say} onClick={(e) => { e.stopPropagation(); choose(i); }} className="kn-item px-6 py-1 text-xl"><Cap>{i + 1}</Cap> {say}</button>
            ))}
          </div>
        </Ink>
      )}
      <div className="absolute right-0 bottom-0 left-0 flex h-[15vh] min-h-24 flex-col items-center px-4 pt-2 text-center sm:px-32">
        <div className="kn-title text-sm" style={{ color: isHero ? "#d9b9a4" : dlg.npcColor }}>{isHero ? "Пип" : dlg.npcName}</div>
        <p className="max-w-3xl text-[15px] leading-snug text-white md:text-lg">{shown}</p>
      </div>
      {!line.choices && <KeyHints className="absolute right-[3%] bottom-[3vh] text-white/70" items={[{ k: "␣", label: done ? "Дальше" : "Пропустить", on: next }]} />}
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
    <div className="pointer-events-auto absolute right-3 bottom-28 z-20 flex flex-col gap-2 md:hidden [@media(pointer:fine)]:hidden">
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

/** уведомление как в Kena: крупный заголовок, подпись и тонкая черта со значком */
function Notice({ title, sub, icon }: { title: string; sub?: string; icon: IconName }) {
  return (
    <div className="kn-notice absolute top-[24%] left-0 w-[min(22rem,60vw)] bg-gradient-to-r from-black/70 to-transparent py-2 text-white">
      <div className="relative border-b border-white/45 pr-16 pb-1 pl-5">
        <div className="text-xl leading-tight">{title}</div>
        <span className="absolute right-6 -bottom-5 flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-black/85"><Icon name={icon} className="h-6 w-6" /></span>
      </div>
      {sub && <div className="pt-1 pr-20 pl-5 text-xs text-white/80">{sub}</div>}
    </div>
  );
}

/** карточка находки: чёрный свиток с белым кистевым кругом */
function ItemCard() {
  const card = useGame((s) => s.card);
  const set = useGame((s) => s.set);
  useEffect(() => {
    if (!card) return;
    const id = window.setTimeout(() => set({ card: null }), 3200);
    return () => clearTimeout(id);
  }, [card]);
  if (!card) return null;
  return (
    <div className="kn-card absolute inset-0 flex items-center justify-center">
      <Ink className="h-72 w-52" seed={71} bottom={9} side={1.5}>
        <div className="kn-title pt-3 text-center text-xl text-[#a9dcf2]">{card.title}</div>
        <div className="relative mx-auto mt-5 flex h-36 w-36 items-center justify-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0"><path d="M62 9C85 16 97 40 89 64C80 89 50 98 28 86C8 74 3 47 14 29C24 13 42 5 57 9" fill="none" stroke="#e9e7e0" strokeWidth="6" strokeLinecap="round" /></svg>
          <Icon name={card.icon === "seed" ? "seed" : animalIcon(card.icon)} className="h-20 w-20" />
        </div>
      </Ink>
    </div>
  );
}

const PAGES: { title: string; icon: IconName; text: string[] }[] = [
  { title: "Семечки", icon: "seed", text: ["В лесу спрятаны семечки — главное, что Пип может взять с собой в дорогу.", "Они не светятся. Присматривайся к земле у тропы, в низинах и на вершинах террас, затем нажми E.", "Каждое четвёртое семечко восстанавливает сердце."] },
  { title: "Уступы и прыжки", icon: "jump", text: ["Лес стал многоярусным: на уступы пешком не взобраться.", "Пробел — прыжок, ещё раз в воздухе — переворот и добавочная высота.", "Если прыгнул с возвышенности двойным прыжком, Пип приземлится перекатом."] },
  { title: "Тише воды", icon: "sneak", text: ["Лисы, сова и змеи ранят почти насмерть.", "C — красться. Трава, дупла и полые брёвна прячут тебя.", "M — топографическая карта: по горизонталям видно, где склон, а где обрыв."] },
];

function Tutorial() {
  const page = useGame((s) => s.tutorial);
  const set = useGame((s) => s.set);
  const next = () => set({ tutorial: page !== null && page < PAGES.length - 1 ? page + 1 : null });
  useMenuKeys((code) => {
    if (code === "Space" || code === "Enter") next();
    if (code === "Escape") set({ tutorial: null });
  }, page !== null);
  if (page === null) return null;
  const p = PAGES[page];
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 backdrop-blur-sm">
      <div className="absolute top-[6%] right-[4%] bottom-[6%] flex w-[min(21rem,90vw)] flex-col bg-black/95 p-5 text-[#f1efe8]">
        <div className="pb-2 text-sm">{p.title}</div>
        <div className="flex h-36 shrink-0 items-center justify-center border-y-2 border-white/70 bg-gradient-to-br from-[#2d4a3a] via-[#1a2c22] to-[#0d1512]">
          <Icon name={p.icon} className="h-20 w-20" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pt-3 text-[13px] leading-relaxed">{p.text.map((t) => <p key={t} className="mb-3">{t}</p>)}</div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-white/40">{page + 1}/{PAGES.length}</span>
          <KeyHints items={[{ k: "␣", label: "Далее", on: next }]} />
        </div>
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
  const miniMap = useGame((s) => s.miniMap);
  const compass = useGame((s) => s.compass);
  const phase = useGame((s) => s.phase);
  const hints = useGame((s) => s.hints);
  const seen = useGame((s) => !!s.flags.tutorialSeen);
  const addFlag = useGame((s) => s.addFlag);
  const [note, setNote] = useState<{ title: string; sub?: string; icon: IconName } | null>(null);
  const lastQuest = useRef(-1);

  useEffect(() => {
    if (phase === "playing" && hints && !seen) { addFlag("tutorialSeen"); set({ tutorial: 0 }); document.exitPointerLock?.(); }
  }, [phase, hints, seen]);
  useEffect(() => {
    if (lastQuest.current === quest) return;
    lastQuest.current = quest;
    const q = QUESTS[Math.min(quest, QUESTS.length - 1)];
    setNote({ title: q.title, sub: q.desc, icon: "exclaim" });
  }, [quest]);
  useEffect(() => { if (toast) setNote({ title: toast, icon: toast.startsWith("Семечко") ? "seed" : "leaf" }); }, [toast]);
  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), note.sub ? 5500 : 3400);
    return () => clearTimeout(id);
  }, [note]);

  const inDlg = !!dialogue;
  const full = !inDlg && !hudMin;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      {/* кинополосы */}
      <div className={`absolute top-0 right-0 left-0 bg-black transition-all duration-700 ${cinBar ? "h-[15vh]" : "h-0"}`} />
      <div className={`absolute right-0 bottom-0 left-0 bg-black transition-all duration-700 ${cinBar ? "h-[15vh] min-h-24" : "h-0"}`} />

      {!inDlg && (
        <div className="absolute top-4 left-5 flex flex-col gap-2">
          <Hearts />
          {full && (
            <div className="flex gap-2 pl-0.5">
              <Ability icon="sprint" active={sprinting} label="Shift — бег" />
              <Ability icon="sneak" active={sneaking} label="C — крадучка" />
              <Ability icon="jump" active={!grounded} label="Пробел — прыжок" />
              <Ability icon="tooth" active={gnawing} label="F — грызть" />
            </div>
          )}
        </div>
      )}
      {full && compass && <div className="absolute top-3 left-1/2 -translate-x-1/2"><Compass /></div>}
      {full && (
        <div className="absolute top-4 right-5 flex flex-col items-end gap-1 text-white drop-shadow-[0_2px_5px_rgba(0,0,0,0.9)]">
          <div key={seeds} className="kn-pop flex items-center gap-2 text-2xl"><Icon name="seed" className="h-7 w-7" />{seeds}<span className="text-sm text-white/60">/{seedsTotal}</span></div>
          <button onClick={() => set({ menu: 0 })} className="pointer-events-auto flex items-center gap-2 text-xs text-white/70"><Cap>Tab</Cap> Меню</button>
        </div>
      )}
      {!inDlg && <div className="absolute top-20 right-0 left-0 flex justify-center"><RaceTimer /></div>}
      {!inDlg && note && <Notice key={note.title} {...note} />}

      {/* силы и заметность */}
      {!inDlg && (
        <div className="absolute bottom-7 left-7 w-40">
          <div className={`h-[5px] bg-black/55 ring-1 ring-black/50 transition-opacity duration-700 ${stamina >= 99 ? "opacity-45" : ""}`}>
            <div className={`h-full ${winded || stamina < 25 ? "animate-pulse bg-[#f08a4b]" : "bg-gradient-to-r from-[#1a6fd0] to-[#5fd0ff]"}`} style={{ width: `${stamina}%` }} />
          </div>
          <div className={`mt-2 flex items-center gap-2 transition-opacity ${chased ? "animate-pulse text-red-400 opacity-100" : detection > 5 ? "text-amber-200 opacity-100" : "opacity-0"}`}>
            <Icon name="eye" className="h-4 w-4" />
            <div className="h-1 flex-1 bg-black/60"><div className="h-full bg-current" style={{ width: `${Math.min(100, detection)}%` }} /></div>
          </div>
        </div>
      )}

      {full && miniMap && (
        <div className="absolute right-5 bottom-5 hidden flex-col items-center gap-1.5 text-white md:flex">
          <div className={`h-36 w-36 overflow-hidden rounded-full border-[3px] shadow-[0_0_0_2px_rgba(0,0,0,0.7),0_6px_18px_rgba(0,0,0,0.6)] ${chased ? "border-red-500" : "border-[#d9c9a0]"}`}><MapView /></div>
          <div className="flex items-center gap-2 text-xs text-white/80"><Cap>M</Cap> Карта</div>
        </div>
      )}

      {/* подсказка действия: «Название [E]» */}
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
          className="pointer-events-auto absolute top-[64%] left-[57%] flex cursor-pointer items-center gap-3 text-[15px] text-white drop-shadow-[0_2px_4px_rgba(0,0,0,1)]"
        >
          {prompt.replace(/^.*?— /, "")}
          {promptKey && <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-sm font-bold text-[#1d1d1d]">{promptKey}</span>}
        </button>
      )}

      {!inDlg && gnawing && (
        <div className="absolute bottom-[16%] left-1/2 w-64 -translate-x-1/2">
          <div className="h-1.5 bg-black/70"><div className="h-full bg-[#f3ead2] transition-all" style={{ width: `${gnawProgress * 100}%` }} /></div>
        </div>
      )}

      {!inDlg && hearts <= 4 && <div className="absolute inset-0 animate-pulse" style={{ boxShadow: "inset 0 0 120px 40px rgba(220,20,30,0.55)" }} />}
      {!inDlg && chased && <div className="absolute inset-0" style={{ boxShadow: "inset 0 0 100px 20px rgba(220,20,30,0.35)" }} />}

      {!inDlg && <ItemCard />}
      <DialogueBox />
      <Tutorial />
      {!inDlg && <TouchControls />}
    </div>
  );
}

function Ability({ icon, active, label }: { icon: IconName; active: boolean; label: string }) {
  return (
    <div title={label} className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all ${active ? "border-white bg-[#1a6fd0]/60 shadow-[0_0_10px_rgba(95,208,255,0.8)]" : "border-white/35 bg-black/45 opacity-70"}`}>
      <Icon name={icon} className="h-4 w-4" />
    </div>
  );
}

export function Intro() {
  return useGame((s) => s.tale) ? <Tale /> : <IntroScene />;
}

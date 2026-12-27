// Меню в игре: вкладки «Карта · Умения · Друзья» и пауза — по образцу Kena.
import { useEffect, useState } from "react";
import { useGame, QUESTS, sideTasks } from "../game/store";
import { PLACES } from "../game/world";
import { OptionsScreen } from "./Options";
import { RatPreview } from "./RatPreview";
import { MapView } from "./MiniMap";
import { Icon, animalIcon, type IconName } from "./icons";
import { Ink, Divider, Fog, KeyHints, Cap, useMenuKeys } from "./kena";

const TABS = ["Карта", "Умения", "Друзья"];
const PAUSE = 3;

interface Skill { id: string; name: string; icon: IconName; desc: string; locked?: string }

function useSkills(): Skill[][] {
  const flags = useGame((s) => s.flags);
  return [
    [
      { id: "bite", name: "Резцы", icon: "tooth", desc: "Держи F или ЛКМ, чтобы прогрызать завалы, корни и паутину." },
      { id: "bite2", name: "Острые зубы", icon: "tooth", desc: "Грызёшь вдвое быстрее.", locked: flags.hedgehogDone ? undefined : "Принеси Фролу 5 кристаллов" },
    ],
    [
      { id: "run", name: "Быстрые лапы", icon: "sprint", desc: "Shift — бег на четырёх лапах." },
      { id: "run2", name: "Крепкие лапы", icon: "bolt", desc: "Бег тратит вдвое меньше сил.", locked: flags.squirrelDone ? undefined : "Принеси Рыжке 8 желудей" },
    ],
    [
      { id: "jump", name: "Прыжок", icon: "jump", desc: "Пробел. Низкий уступ террасы можно взять с разбега." },
      { id: "jump2", name: "Двойной прыжок", icon: "jump", desc: "Пробел ещё раз в воздухе: переворот и высокие уступы." },
      { id: "roll", name: "Перекат", icon: "restart", desc: "Если прыгнул с возвышенности двойным прыжком, приземление гасится перекатом." },
    ],
    [
      { id: "sneak", name: "Крадучка", icon: "sneak", desc: "C или Ctrl. Хищникам труднее тебя заметить." },
      { id: "hide", name: "Укрытие", icon: "leaf", desc: "Густая трава, дупла и полые брёвна прячут Пипа." },
    ],
  ];
}

function Skills() {
  const rows = useSkills();
  const all = rows.flat();
  const [sel, setSel] = useState(0);
  const s = all[sel];
  const places = useGame((st) => st.places.length);
  useMenuKeys((code) => {
    if (code === "ArrowRight" || code === "ArrowDown") setSel((sel + 1) % all.length);
    else if (code === "ArrowLeft" || code === "ArrowUp") setSel((sel + all.length - 1) % all.length);
    else window.dispatchEvent(new CustomEvent("kn-menu", { detail: code }));
  });
  return (
    <div className="flex h-full min-h-0 gap-6 px-[3%] py-3">
      <section className="flex min-w-0 flex-1 flex-col items-center">
        <h2 className="kn-title text-4xl">Пип</h2>
        <div className="mt-4 flex w-full max-w-xl flex-col gap-5">
          {rows.map((row) => (
            <div key={row[0].id} className="flex items-center">
              <span className="kn-diamond mr-8"><Icon name={row[0].icon} className="h-7 w-7 -rotate-45" /></span>
              {row.map((sk, i) => (
                <span key={sk.id} className="flex items-center">
                  {i > 0 && <span className="kn-link" />}
                  <button onMouseEnter={() => setSel(all.indexOf(sk))} onClick={() => setSel(all.indexOf(sk))} className={`kn-node ${sk.locked ? "opacity-45" : ""} ${s.id === sk.id ? "kn-node-on" : ""}`} aria-label={sk.name}>
                    <Icon name={sk.locked ? "close" : sk.icon} className={sk.locked ? "h-4 w-4 opacity-70" : "h-7 w-7"} />
                  </button>
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>
      <aside className="hidden w-[36%] min-w-0 flex-col gap-4 md:flex">
        <div className="flex min-h-0 flex-1 flex-col bg-black/70 p-2">
          <h3 className="kn-title text-center text-2xl">{s.name}</h3>
          <div className="min-h-0 flex-1 bg-gradient-to-b from-[#24394a] to-[#1b2a17]"><RatPreview /></div>
          {s.locked && <div className="pt-2 text-sm text-[#e98a7c]">{s.locked}</div>}
          <p className="pt-2 text-sm text-white/70">{s.desc}</p>
        </div>
        <div className="bg-black/70 px-4 py-3">
          <div className="kn-title text-center text-xl">Знание леса</div>
          <div className="mt-2 h-1.5 bg-white/15"><div className="h-full bg-[#27b7f5]" style={{ width: `${(places / PLACES.length) * 100}%` }} /></div>
          <div className="text-right text-xs">{places}/{PLACES.length}</div>
        </div>
      </aside>
    </div>
  );
}

const FRIENDS: { flag: string; id: string; name: string; about: string; memories: string[] }[] = [
  { flag: "metElder", id: "elder", name: "Старый Мых", about: "Старейшина домашней норы.", memories: ["metElder", "metMila", "metSparrow"] },
  { flag: "metMila", id: "mila", name: "Мила", about: "Полевая мышь у полого ствола.", memories: ["metMila", "metFrog"] },
  { flag: "metFrog", id: "frog", name: "Ква", about: "Лягушка у ручья. Знает брод.", memories: ["metFrog"] },
  { flag: "metSparrow", id: "sparrow", name: "Чик", about: "Воробей у тропы к пику.", memories: ["metSparrow"] },
  { flag: "metSquirrel", id: "squirrel", name: "Рыжка", about: "Белка из Берёзовой рощи.", memories: ["metSquirrel", "squirrelDone"] },
  { flag: "metHedgehog", id: "hedgehog", name: "Фрол", about: "Старый ёж с Ежевичной поляны.", memories: ["metHedgehog", "hedgehogDone"] },
  { flag: "metSnail", id: "snail", name: "Тиша", about: "Чемпион пруда по скорости.", memories: ["metSnail"] },
];

function Friends() {
  const flags = useGame((s) => s.flags);
  const [i, setI] = useState(0);
  const f = FRIENDS[i];
  const met = !!flags[f.flag];
  const move = (d: number) => setI((i + d + FRIENDS.length) % FRIENDS.length);
  useMenuKeys((code) => {
    if (code === "ArrowLeft" || code === "KeyA") move(-1);
    else if (code === "ArrowRight" || code === "KeyD") move(1);
    else window.dispatchEvent(new CustomEvent("kn-menu", { detail: code }));
  });
  return (
    <div className="relative flex h-full flex-col items-center justify-center">
      <button onClick={() => move(-1)} className="kn-arrow kn-arrow-l absolute left-[14%] scale-[2]" aria-label="Предыдущий" />
      <button onClick={() => move(1)} className="kn-arrow absolute right-[14%] scale-[2]" aria-label="Следующий" />
      <div className="relative flex h-64 w-80 items-center justify-center">
        <span className="kn-orb absolute top-0 left-1/2 -translate-x-1/2" />
        <span className="kn-orb absolute top-[38%] left-2" />
        <span className="kn-orb absolute top-[38%] right-2" />
        <Icon name={animalIcon(f.id)} className={`h-40 w-40 drop-shadow-[0_12px_24px_rgba(0,0,0,0.8)] ${met ? "" : "opacity-40 brightness-0"}`} />
      </div>
      <h2 className="kn-title mt-4 text-5xl">{met ? f.name : "???"}</h2>
      <p className="mt-1 text-sm text-white/60">{met ? f.about : "Вы ещё не встречались."}</p>
      <div className="kn-title absolute right-[8%] bottom-6 text-2xl">Воспоминания {f.memories.filter((m) => flags[m]).length}/{f.memories.length}</div>
    </div>
  );
}

function MapTab() {
  const st = useGame();
  const log = QUESTS.slice(0, st.quest + 1).map((q, i) => ({ ...q, done: i < st.quest })).reverse();
  const tasks = sideTasks(st);
  const checklist: [string, number, number][] = [
    ["Семечки", st.seeds, st.seedsTotal],
    ...tasks.filter((t) => t.id !== "race").map((t) => [({ acorns: "Жёлуди", crystals: "Кристаллы", webs: "Бабочки", trinkets: "Диковинки", places: "Места" } as Record<string, string>)[t.id], Math.min(t.value, t.total), t.total] as [string, number, number]),
    ["Забег улитки", st.raceBest ? 1 : 0, 1],
  ];
  return (
    <div className="relative h-full w-full bg-[#e8dab4]">
      <MapView full />
      <Ink className="!absolute top-4 left-4 w-60 max-md:hidden" seed={51} color="rgba(20,15,9,0.86)" bottom={14} side={2.4} top={1.5}>
        <div className="max-h-[50vh] overflow-y-auto px-4 pt-3 pb-12 text-xs">
          {log.slice(0, 4).map((q) => (
            <div key={q.title} className={`mb-2 ${q.done ? "opacity-45 line-through" : ""}`}>
              <div className="flex items-center gap-2"><span className="h-2 w-2 shrink-0 rotate-45 bg-[#ffc83c]" />{q.title}</div>
              {!q.done && <p className="mt-1 pl-4 opacity-70">{q.desc}</p>}
            </div>
          ))}
        </div>
      </Ink>
      <Ink className="!absolute top-4 right-4 w-52 max-md:hidden" seed={57} color="rgba(20,15,9,0.86)" bottom={8} side={2} top={1.5}>
        <h3 className="kn-title pt-2 text-center text-xl">Лес</h3>
        <Divider className="mx-auto !w-3/4" />
        <ul className="px-4 pt-2 pb-8 text-[13px]">
          {checklist.map(([n, v, t]) => (
            <li key={n} className="flex items-center gap-2 py-0.5">
              <span className="flex h-3 w-3 items-center justify-center border border-white/50">{v >= t && <Icon name="check" className="h-3 w-3" />}</span>
              <span className="flex-1">{n}</span>
              <span>{v}/{t}</span>
            </li>
          ))}
        </ul>
      </Ink>
    </div>
  );
}

function Pause({ onOptions }: { onOptions: () => void }) {
  const set = useGame((s) => s.set);
  const items = [
    { label: "Продолжить", run: () => set({ menu: null }) },
    { label: "Карта", run: () => set({ menu: 0 }) },
    { label: "Настройки", run: onOptions },
    { label: "Главное меню", run: () => set({ menu: null, phase: "menu" }) },
  ];
  const [cur, setCur] = useState(0);
  useMenuKeys((code) => {
    if (code === "Escape" || code === "KeyP") set({ menu: null });
    if (code === "ArrowDown" || code === "KeyS") setCur((cur + 1) % items.length);
    if (code === "ArrowUp" || code === "KeyW") setCur((cur + items.length - 1) % items.length);
    if (code === "Enter" || code === "Space") items[cur].run();
  });
  return (
    <div className="absolute inset-0 z-40 text-[#f1efe8]">
      <Fog soft />
      <Ink className="kn-drop mx-auto h-[66%] w-[min(19rem,92vw)]" seed={13} bottom={16} side={1.2}>
        <h2 className="kn-title pt-9 text-center text-3xl">Пауза</h2>
        <Divider className="mx-auto mt-2 !w-4/5" />
        <nav className="mt-5 flex flex-col items-center gap-1">
          {items.map((x, i) => <button key={x.label} onMouseEnter={() => setCur(i)} onClick={x.run} className={`kn-item text-2xl ${i === cur ? "kn-on" : ""}`}>{x.label}</button>)}
        </nav>
      </Ink>
      <KeyHints className="absolute right-[5%] bottom-[5%]" items={[{ k: "Esc", label: "Закрыть", on: () => set({ menu: null }) }]} />
    </div>
  );
}

export function GameMenu() {
  const tab = useGame((s) => s.menu);
  const set = useGame((s) => s.set);
  const [options, setOptions] = useState(false);
  const seeds = useGame((s) => s.seeds), acorns = useGame((s) => s.acorns), crystals = useGame((s) => s.crystals);
  const friends = useGame((s) => FRIENDS.some((f) => s.flags[f.flag]));

  // открытие и переключение вкладок
  useGameKeys(tab, options);

  if (tab === null) return null;
  if (options) return <OptionsScreen onBack={() => setOptions(false)} />;
  if (tab === PAUSE) return <Pause onOptions={() => setOptions(true)} />;

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-black text-[#f1efe8]">
      <header className="flex items-center justify-between px-[7%] pt-[4vh] pb-1">
        <nav className="flex border-l border-[#8a7a60]/60">
          {TABS.map((t, i) => (
            <button key={t} onClick={() => set({ menu: i })} className={`kn-title kn-tab ${i === tab ? "kn-tab-on" : ""} ${i === 2 && !friends ? "opacity-45" : ""}`}>{t}</button>
          ))}
          <span className="hidden items-center gap-1 pl-4 text-xs text-white/50 sm:flex"><Cap>Q</Cap><Cap>E</Cap></span>
        </nav>
        <div className="flex gap-6 text-lg">
          {([["seed", seeds], ["acorn", acorns], ["crystal", crystals]] as const).map(([i, v]) => <span key={i} className="flex items-center gap-1.5"><Icon name={i} className="h-6 w-6" />{v}</span>)}
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-hidden" style={{ background: tab === 0 ? undefined : "radial-gradient(ellipse at 50% 45%, #333848, #12141b 70%, #08090c)" }}>
        {tab === 0 && <MapTab />}
        {tab === 1 && <Skills />}
        {tab === 2 && <Friends />}
      </main>
      <KeyHints className="justify-end px-[5%] py-[2.5vh]" items={[{ k: "Esc", label: "Закрыть", on: () => set({ menu: null }) }]} />
    </div>
  );
}

/** клавиши меню; на вкладках со своим управлением они приходят событием kn-menu */
function useGameKeys(tab: number | null, options: boolean) {
  const set = useGame((s) => s.set);
  useEffect(() => {
    const act = (c: string) => {
      const { menu: t, dialogue, tutorial, panel, travel } = useGame.getState();
      if (panel || travel) return false;
      const open = (n: number | null) => { set({ menu: n }); if (n !== null) document.exitPointerLock?.(); };
      if (t === null) {
        if (dialogue || tutorial !== null) return false;
        if (c === "Tab" || c === "KeyM") open(0);
        else if (c === "KeyI") open(1);
        else if (c === "KeyP" || c === "Escape") open(PAUSE);
        else return false;
        return true;
      }
      if (t === PAUSE) return false;
      if (c === "Escape" || c === "Tab" || c === "KeyM" || c === "KeyI") open(null);
      if (c === "KeyQ") open((t + 2) % 3);
      if (c === "KeyE" || c === "KeyR") open((t + 1) % 3);
      return true;
    };
    // пока открыто меню (или пауза/настройки со своими клавишами), игра не получает ввод
    const onKey = (e: KeyboardEvent) => {
      // берём вкладку из замыкания: иначе одно нажатие сработало бы дважды
      if (options || tab === PAUSE || tab === 1 || tab === 2 || useGame.getState().mini) return;
      if (act(e.code)) { e.preventDefault(); e.stopPropagation(); }
    };
    const onForward = (e: Event) => act((e as CustomEvent<string>).detail);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("kn-menu", onForward);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("kn-menu", onForward);
    };
  }, [tab, options, set]);
}

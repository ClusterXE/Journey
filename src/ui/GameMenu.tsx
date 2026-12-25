import { useEffect, useState } from "react";
import { useGame, QUESTS, objectiveFor, sideTasks } from "../game/store";
import { Options, Hints } from "./Options";
import { RatPreview } from "./RatPreview";
import { MapView } from "./MiniMap";
import { Icon, type IconName } from "./icons";

const TABS = ["Припасы", "Задания", "Карта", "Настройки"];

export function GameMenu() {
  const tab = useGame((s) => s.menu);
  const { set, seeds, seedsTotal, quest, hearts, stamina, flags, dialogue } = useGame();
  const { acorns, crystals, trinkets, webs, places, raceBest } = useGame();
  const [cat, setCat] = useState(0);
  const [sel, setSel] = useState(0);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = useGame.getState().menu;
      const open = (n: number | null) => { setSel(0); set({ menu: n }); if (n !== null) document.exitPointerLock?.(); };
      const c = e.code;
      if (t === null) {
        if (!dialogue && (c === "Tab" || c === "KeyI" || c === "KeyM")) { e.preventDefault(); open(c === "KeyM" ? 2 : 0); }
        return;
      }
      e.preventDefault();
      e.stopPropagation(); // игра не получает ввод, пока открыто меню
      if (c === "Escape" || c === "Tab" || c === "KeyI" || c === "KeyM") open(null);
      if (c === "KeyQ") open((t + 3) % 4);
      if (c === "KeyR" || c === "KeyE") open((t + 1) % 4);
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, [dialogue, set]);
  if (tab === null) return null;

  type Item = { i: IconName; n: string; d: string; c?: number };
  const CATS: { icon: IconName; name: string; items: Item[] }[] = [
    { icon: "backpack", name: "Припасы", items: [{ i: "seed", n: "Семечки", c: seeds, d: "Золотистые семечки лесных трав. Старики говорят, в Тёплом Городе они лежат горами." },
      { i: "acorn", n: "Жёлуди", c: acorns, d: "Заначки Рыжки из Берёзовой рощи." },
      { i: "crystal", n: "Кристаллы", c: crystals, d: "Светящиеся осколки из гротов. Ёж Фрол мечтает о них." },
      { i: "key", n: "Диковинки", c: trinkets, d: "Вещи людей: пуговицы, ключики, колечки." },
    ] },
    { icon: "paw", name: "Умения", items: [
      { i: "tooth", n: "Резцы", d: "Держи F, чтобы прогрызать завалы и ветки." },
      { i: "sprint", n: "Быстрые лапы", d: "Shift — бег на четырёх лапах. Когда силы кончаются, Шустрик не сбивается с шага: остаётся в беговой стойке, но идёт шагом и переводит дух." },
      { i: "sneak", n: "Крадучка", d: "C или Ctrl. Хищникам труднее тебя заметить." },
      { i: "jump", n: "Прыжок", d: "Пробел. Высокий прыжок — чтобы перемахнуть ямку, уйти от погони или вскочить на пригорок." },
    ] },
    { icon: "speech", name: "Знакомые", items: [
      flags.metElder && { i: "rat", n: "Старый Мых", d: "Старейшина домашней норы." },
      flags.metMila && { i: "mouse", n: "Мила", d: "Полевая мышь у полого ствола." },
      flags.metFrog && { i: "frog", n: "Ква", d: "Лягушка у ручья. Знает брод." },
      flags.metSparrow && { i: "bird", n: "Воробей", d: "Показывает тропу к пику." },
      flags.metSquirrel && { i: "squirrel", n: "Рыжка", d: "Белка из Берёзовой рощи." },
      flags.metHedgehog && { i: "hedgehog", n: "Фрол", d: "Старый ёж с Ежевичной поляны." },
      flags.metSnail && { i: "snail", n: "Тиша", d: "Чемпион пруда по скорости." },
    ].filter(Boolean) as Item[] },
  ];
  const items: Item[] = CATS[cat].items;
  const item = items[sel];
  const log = QUESTS.slice(0, quest + 1);
  const q = log[Math.min(sel, log.length - 1)];
  const go = (i: number) => { setSel(0); set({ menu: (i + 4) % 4 }); };
  const step = (d: number) => { setSel(0); setCat((cat + d + 3) % 3); };

  return (
    <div className="rj absolute inset-0 z-40 flex flex-col bg-[#0b120d]/90 px-6 py-3 text-[#f3ead2] backdrop-blur-md">
      <header className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-white/15 pb-3">
        <span className="flex gap-1">{Array.from({ length: Math.ceil(hearts / 2) }, (_, i) => <Icon key={i} name="heart" className="h-5 w-5" />)}</span>
        <nav className="flex items-center gap-10">
          <button onClick={() => go(tab - 1)} className="opacity-60"><kbd className="rj-key">Q</kbd><br />{TABS[(tab + 3) % 4]}</button>
          <h1 className="text-3xl italic">{TABS[tab]}<div className="mt-1 flex justify-center gap-1.5">{TABS.map((_, i) => <span key={i} className={`h-1.5 rounded-full ${i === tab ? "w-5 bg-[#ffc247]" : "w-1.5 bg-white/30"}`} />)}</div></h1>
          <button onClick={() => go(tab + 1)} className="opacity-60"><kbd className="rj-key">R</kbd><br />{TABS[(tab + 1) % 4]}</button>
        </nav>
        <span className="flex items-center gap-2 justify-self-end text-xl"><Icon name="seed" className="h-6 w-6" /> {seeds}/{seedsTotal}</span>
      </header>
      <main className="flex min-h-0 flex-1 gap-6 py-4">
        {tab === 0 && (
          <>
            <section className="flex flex-1 flex-col items-center gap-3 overflow-y-auto">
              <div>{CATS[cat].name}</div>
              <div className="flex gap-6 border-b border-white/25 text-2xl">
                {CATS.map((c, i) => <button key={c.name} onClick={() => { setCat(i); setSel(0); }} className={`pb-1 ${i === cat ? "border-b-4 border-white" : "opacity-35 grayscale"}`}><Icon name={c.icon} className="h-8 w-8" /></button>)}
              </div>
              <div className="flex w-full max-w-lg items-center gap-2">
                <button onClick={() => step(-1)} className="px-1 opacity-80 hover:opacity-100"><Icon name="left" className="h-8 w-8" /></button>
                <div className="grid flex-1 grid-cols-5 gap-2">
                  {Array.from({ length: 20 }, (_, i) => (
                    <button key={i} onClick={() => setSel(i)} onMouseEnter={() => items[i] && setSel(i)} className={`rj-slot relative flex aspect-square items-center justify-center ${sel === i ? "rj-pick" : ""}`}>
                      {items[i] && <Icon name={items[i].i} className="h-3/5 w-3/5" />}
                      {items[i]?.c !== undefined && <span className="absolute right-0 bottom-0 bg-black px-2 text-sm">{items[i].c}</span>}
                    </button>
                  ))}
                </div>
                <button onClick={() => step(1)} className="px-1 opacity-80 hover:opacity-100"><Icon name="right" className="h-8 w-8" /></button>
              </div>
            </section>
            <aside className="relative hidden w-[38%] flex-col md:flex">
              <div className="min-h-0 flex-1"><RatPreview /></div>
              <div className="rj-slot min-h-36 p-4">
                <h2 className="text-2xl italic">{item?.n ?? "Пусто"}</h2>
                <div className="my-1 flex items-center gap-2 text-sm text-lime-300"><Icon name="heart" className="h-4 w-4" /> {hearts / 2}/6 <Icon name="bolt" className="ml-2 h-4 w-4" /> {Math.round(stamina)}</div>
                <p className="italic">{item?.d ?? "Здесь пока ничего нет."}</p>
              </div>
            </aside>
          </>
        )}
        {tab === 1 && (
          <>
            <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-1">
              {log.map((x, i) => <button key={x.title} onClick={() => setSel(i)} className={`rj-slot shrink-0 px-4 py-3 text-left italic ${sel === i ? "rj-pick" : ""}`}><span className="flex items-center gap-3">{i < quest ? <Icon name="check" className="h-4 w-4" /> : <Icon name="diamond" className="h-4 w-4" />}{x.title}</span></button>)}
              <div className="mt-3 border-t border-white/20 pt-2 text-lg">Побочные занятия</div>
              {sideTasks({ flags, acorns, crystals, trinkets, webs, places, raceBest }).map((t) => (
                <div key={t.id} className={`rj-slot shrink-0 px-4 py-2 italic ${t.started ? "" : "opacity-45"}`}>
                  <div className="flex items-center gap-3"><Icon name={t.done ? "check" : t.icon} className="h-5 w-5" />{t.title}{t.total > 1 ? ` — ${Math.min(t.value, t.total)}/${t.total}` : ""}</div>
                  <div className="text-xs opacity-70">{t.reward}</div>
                </div>
              ))}
            </div>
            <aside className="rj-slot flex-1 p-6"><h2 className="mb-3 border-b border-white/20 text-2xl">{q.title}</h2><p>{q.desc}</p></aside>
          </>
        )}
        {tab === 2 && (
          <div className="flex min-h-0 flex-1 flex-col items-center">
            <div className="rj-slot min-h-0 w-full flex-1"><MapView full /></div>
            <div className="flex items-center gap-2 pt-2"><Icon name="target" className="h-5 w-5" /> {objectiveFor(quest).label}</div>
          </div>
        )}
        {tab === 3 && (
          <div className="flex-1 overflow-y-auto">
            <Options />
            <button onClick={() => set({ menu: null, phase: "menu" })} className="rj-slot mx-auto mt-3 block px-6 py-2">Выйти в главное меню</button>
          </div>
        )}
      </main>
      <button onClick={() => set({ menu: null })} className="text-left"><Hints items={[["Q R", "Вкладки"], ["Tab", "Назад"]]} /></button>
    </div>
  );
}

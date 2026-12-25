import { useEffect, useState } from "react";
import { useGame, QUESTS, objectiveFor, type Graphics } from "../game/store";
import { MapView } from "./MiniMap";

const TABS = ["Припасы", "Задания", "Карта", "Настройки"];

export function GameMenu() {
  const tab = useGame((s) => s.menu);
  const { set, seeds, quest, graphics, muted, dialogue } = useGame();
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

  const items = [
    { i: "🌰", n: "Семечки", c: seeds, d: "Золотистые семечки лесных трав. Старики говорят, в Тёплом Городе они лежат горами." },
    { i: "🦷", n: "Резцы", d: "Держи F, чтобы прогрызать завалы и ветки." },
    { i: "🐾", n: "Быстрые лапы", d: "Shift — бег на четырёх лапах. Тратит силы." },
    { i: "🌿", n: "Крадучка", d: "C или Ctrl. Хищникам труднее тебя заметить." },
  ];
  const list = tab === 0 ? items.map((x) => [x.n, x.d]) : QUESTS.slice(0, quest + 1).map((q) => [q.title, q.desc]);
  const cur = list[Math.min(sel, list.length - 1)];

  return (
    <div className="rj absolute inset-0 z-40 flex flex-col items-center bg-[#0b120d]/85 px-4 py-6 text-[#f3ead2] backdrop-blur-md">
      <nav className="flex flex-wrap items-center justify-center gap-2 md:gap-8">
        <kbd className="rj-key">Q</kbd>
        {TABS.map((n, i) => (
          <button key={n} onClick={() => { setSel(0); set({ menu: i }); }} className={`border-b-2 pb-1 text-xl ${i === tab ? "border-[#ffc247] text-white" : "border-transparent opacity-50"}`}>{n}</button>
        ))}
        <kbd className="rj-key">R</kbd>
      </nav>
      <main className="my-5 flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-5 md:flex-row">
        {tab < 2 && (
          <>
            <div className={`flex-1 overflow-y-auto p-1 ${tab === 0 ? "grid grid-cols-4 content-start gap-2" : "flex flex-col gap-2"}`}>
              {tab === 0
                ? Array.from({ length: 16 }, (_, i) => (
                    <button key={i} disabled={!items[i]} onClick={() => setSel(i)} onMouseEnter={() => items[i] && setSel(i)} className={`rj-slot relative aspect-square text-3xl ${sel === i ? "rj-on" : ""}`}>
                      {items[i]?.i}
                      {items[i]?.c !== undefined && <span className="absolute right-1 bottom-0 text-sm">×{items[i].c}</span>}
                    </button>
                  ))
                : list.map(([n], i) => (
                    <button key={n} onClick={() => setSel(i)} className={`rj-slot shrink-0 px-4 py-2 text-left ${sel === i ? "rj-on" : ""}`}>
                      {i < quest ? "✓ " : "◆ "}{n}
                    </button>
                  ))}
            </div>
            <aside className="rj-slot p-5 md:w-80">
              <h2 className="mb-3 border-b border-white/20 pb-2 text-2xl">{cur[0]}</h2>
              <p className="leading-relaxed opacity-80">{cur[1]}</p>
            </aside>
          </>
        )}
        {tab === 2 && (
          <div className="rj-slot flex min-h-0 flex-1 flex-col items-center p-3">
            <div className="min-h-0 w-full flex-1"><MapView full /></div>
            <div>Цель: {objectiveFor(quest).label}</div>
          </div>
        )}
        {tab === 3 && (
          <div className="mx-auto flex w-full max-w-md flex-col gap-2">
            {(["low", "medium", "high", "ultra"] as Graphics[]).map((g, i) => (
              <button key={g} onClick={() => set({ graphics: g })} className={`rj-slot py-2 ${graphics === g ? "rj-on" : ""}`}>Графика: {["быстрая", "средняя", "высокая", "ультра"][i]}</button>
            ))}
            <button onClick={() => set({ muted: !muted })} className="rj-slot py-2">Звук: {muted ? "выкл" : "вкл"}</button>
            <button onClick={() => set({ menu: null, phase: "menu" })} className="rj-slot py-2">Выйти в главное меню</button>
          </div>
        )}
      </main>
      <button onClick={() => set({ menu: null })} className="text-sm opacity-70"><kbd className="rj-key">Tab</kbd> Вернуться в игру</button>
    </div>
  );
}

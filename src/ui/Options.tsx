// Настройки: чернильный свиток с разделами и строками «◄ значение ►», как в Kena.
import { useState } from "react";
import { useGame, type Graphics } from "../game/store";
import { Fog, Ink, Divider, KeyHints, useMenuKeys } from "./kena";

const G: Graphics[] = ["low", "medium", "high", "ultra"];
const G_NAMES = ["Низкая", "Средняя", "Высокая", "Ультра"];
const SECTIONS = [
  { id: "game", name: "Игра" },
  { id: "controls", name: "Управление" },
  { id: "graphics", name: "Графика" },
  { id: "audio", name: "Звук" },
  { id: "credits", name: "Об игре" },
] as const;
type Section = (typeof SECTIONS)[number]["id"];

interface Row { label: string; desc: string; value?: string; prev?: () => void; next?: () => void; slider?: boolean }

const KEYS: [string, string][] = [
  ["W A S D", "Движение"], ["Shift", "Бег на четырёх лапах"], ["C / Ctrl", "Красться"], ["Пробел ×2", "Прыжок и двойной прыжок с переворотом"], ["W у стены", "Карабкаться (A/D — вбок, S — вниз, Пробел — спрыгнуть)"],
  ["F / ЛКМ", "Грызть"], ["E", "Говорить, брать, спускаться в нору"], ["Tab / M", "Карта и меню"], ["P", "Пауза"],
];

export function OptionsScreen({ onBack }: { onBack: () => void }) {
  const s = useGame();
  const [section, setSection] = useState<Section | null>(null);
  const [cur, setCur] = useState(0);

  const toggle = (label: string, desc: string, v: boolean, f: (v: boolean) => void): Row => ({ label, desc, value: v ? "Вкл." : "Выкл.", prev: () => f(!v), next: () => f(!v) });
  const gi = G.indexOf(s.graphics);
  const rows: Row[] =
    section === "game" ? [
      toggle("Мини-карта", "Круглая карта в правом нижнем углу.", s.miniMap, (v) => s.set({ miniMap: v })),
      toggle("Компас", "Полоса навигации вверху: стороны света, цель и угрозы.", s.compass, (v) => s.set({ compass: v })),
      toggle("Карточки обучения", "Подсказки в начале пути.", s.hints, (v) => s.set({ hints: v })),
      toggle("Минимальный HUD", "Только сердечки, субтитры и подсказки действий.", s.hudMin, (v) => s.set({ hudMin: v })),
      toggle("Север всегда сверху", "Иначе мини-карта поворачивается вслед за крысёнком.", s.mapNorth, (v) => s.set({ mapNorth: v })),
    ] : section === "controls" ? [
      { label: "Чувствительность камеры", desc: "Скорость поворота камеры мышью.", slider: true, value: s.sens.toFixed(1), prev: () => s.set({ sens: Math.max(0.2, +(s.sens - 0.1).toFixed(1)) }), next: () => s.set({ sens: Math.min(2, +(s.sens + 0.1).toFixed(1)) }) },
      toggle("Инверсия по вертикали", "Мышь вверх — взгляд вниз.", s.invertY, (v) => s.set({ invertY: v })),
    ] : section === "graphics" ? [
      { label: "Качество графики", desc: "Листва, тени, трава, шерсть и эффекты. «Ультра» — DDGI и GTAO.", value: G_NAMES[gi], prev: () => s.set({ graphics: G[Math.max(0, gi - 1)] }), next: () => s.set({ graphics: G[Math.min(3, gi + 1)] }) },
    ] : section === "audio" ? [
      toggle("Звук", "Голоса зверей и звуки леса.", !s.muted, (v) => s.set({ muted: !v })),
    ] : [];

  const count = section ? rows.length : SECTIONS.length;
  const back = () => { if (section) { setCur(SECTIONS.findIndex((x) => x.id === section)); setSection(null); } else onBack(); };
  const open = (i: number) => { setSection(SECTIONS[i].id); setCur(0); };
  const restore = () => s.set({ graphics: s.autoGraphics, muted: false, invertY: false, sens: 1, mapNorth: true, hudMin: false, miniMap: true, compass: true, hints: true });

  useMenuKeys((code) => {
    if (code === "Escape" || code === "Backspace") back();
    if (!count) return;
    if (code === "ArrowDown" || code === "KeyS") setCur((cur + 1) % count);
    if (code === "ArrowUp" || code === "KeyW") setCur((cur + count - 1) % count);
    if (!section) { if (code === "Enter" || code === "Space") open(cur); return; }
    if (code === "ArrowLeft" || code === "KeyA") rows[cur]?.prev?.();
    if (code === "ArrowRight" || code === "KeyD") rows[cur]?.next?.();
    if (code === "KeyR") restore();
  });

  const title = section ? SECTIONS.find((x) => x.id === section)!.name : "Настройки";
  return (
    <div className="absolute inset-0 z-[60] text-[#f1efe8]">
      <Fog soft />
      {!section ? (
        <Ink className="kn-drop mx-auto h-[68%] w-[min(19rem,92vw)]" seed={11} bottom={16} side={1.2}>
          <h2 className="kn-title pt-9 text-center text-3xl">Настройки</h2>
          <Divider className="mx-auto mt-2 !w-4/5" />
          <nav className="mt-5 flex flex-col items-center gap-1">
            {SECTIONS.map((x, i) => (
              <button key={x.id} onMouseEnter={() => setCur(i)} onClick={() => open(i)} className={`kn-item text-2xl ${i === cur ? "kn-on" : ""}`}>{x.name}</button>
            ))}
          </nav>
        </Ink>
      ) : (
        <Ink className="mx-auto h-[88%] w-[min(42rem,96vw)]" seed={23} bottom={2} side={0.9}>
          <h2 className="kn-title pt-7 text-center text-3xl">{title}</h2>
          <Divider className="mx-auto mt-2 !w-2/5" />
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto px-4">
            {rows.map((r, i) => (
              <div key={r.label} onMouseEnter={() => setCur(i)} className={`grid grid-cols-[1fr_1.4fr] items-center px-2 py-1.5 text-[15px] ${i === cur ? "bg-white/20" : ""}`}>
                <span>{r.label}</span>
                {r.slider ? (
                  <span className="flex items-center gap-4">
                    <input type="range" min={0.2} max={2} step={0.1} value={s.sens} onChange={(e) => s.set({ sens: +e.target.value })} className="kn-range flex-1" />
                    <span className="w-8 text-right font-bold">{r.value}</span>
                  </span>
                ) : (
                  <span className="flex items-center justify-between">
                    <button aria-label="Меньше" onClick={r.prev} className="kn-arrow kn-arrow-l" />
                    {r.value}
                    <button aria-label="Больше" onClick={r.next} className="kn-arrow" />
                  </span>
                )}
              </div>
            ))}
            {section === "controls" && (
              <div className="mt-4 border-t border-white/15 pt-3">
                {KEYS.map(([k, t]) => <div key={k} className="flex justify-between px-2 py-1 text-sm"><span className="opacity-80">{t}</span><kbd className="kn-cap">{k}</kbd></div>)}
              </div>
            )}
            {section === "credits" && (
              <div className="mx-auto max-w-md space-y-3 pt-2 text-center text-[15px] leading-relaxed opacity-90">
                <p>Pip Journey — 3D adventure о крысёнке, идущем через лес и подземные норы к пику горы, за которым виден Тёплый Город.</p>
                <p>Лисы, сова и змеи ранят почти смертельно: прячься в траве, дуплах и норах. С мирными зверями можно поговорить.</p>
                <p>Семечки — главное, что стоит собирать. Они не светятся: смотри под лапы.</p>
                <p className="opacity-60">Глава 1 — Лес</p>
              </div>
            )}
          </div>
          <p className="px-4 pt-2 pb-6 text-center text-[15px] opacity-90">{rows[cur]?.desc ?? ""}</p>
        </Ink>
      )}
      <KeyHints className="absolute right-[5%] bottom-[5%]" items={[...(section && section !== "credits" ? [{ k: "R", label: "По умолчанию", on: restore }] : []), { k: "Esc", label: "Назад", on: back }]} />
    </div>
  );
}

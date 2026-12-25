import { useState, type ReactNode } from "react";
import { useGame, type Graphics } from "../game/store";
import { Icon } from "./icons";

const G: Graphics[] = ["low", "medium", "high", "ultra"];
export const Hints = ({ items }: { items: [string, string][] }) => (
  <footer className="flex w-full justify-end gap-6 border-t border-white/15 pt-3 text-sm">
    {items.map(([k, t]) => <span key={t}>{t} <kbd className="rj-key">{k}</kbd></span>)}
  </footer>
);

export function Options() {
  const s = useGame();
  const [tip, setTip] = useState("Наведи на строку, чтобы узнать подробнее.");
  const onOff = (v: boolean, f: (v: boolean) => void) => (
    <div className="grid grid-cols-2 text-center">
      {[true, false].map((x) => <button key={String(x)} onClick={() => f(x)} className={x === v ? "bg-white/25" : "opacity-30"}>{x ? "ВКЛ" : "ВЫКЛ"}</button>)}
    </div>
  );
  const pick = (label: string, i: number, n: number, f: (i: number) => void) => (
    <div className="flex justify-between">
      <button disabled={i <= 0} onClick={() => f(i - 1)} className="px-3 disabled:opacity-20"><Icon name="left" className="h-4 w-4" /></button>
      {label}
      <button disabled={i >= n - 1} onClick={() => f(i + 1)} className="px-3 disabled:opacity-20"><Icon name="right" className="h-4 w-4" /></button>
    </div>
  );
  const SENS = [0.5, 1, 1.6];
  const si = SENS.indexOf(s.sens);
  const gi = G.indexOf(s.graphics);
  const rows: [string, ReactNode, string][] = [
    ["Графика", pick(["Быстрая", "Средняя", "Высокая", "Ультра"][gi], gi, 4, (i) => s.set({ graphics: G[i] })), "Качество теней, травы, шерсти и эффектов."],
    ["Звук", onOff(!s.muted, (v) => s.set({ muted: !v })), "Голоса зверей и звуки леса."],
    ["Инверсия камеры по вертикали", onOff(s.invertY, (v) => s.set({ invertY: v })), "Мышь вверх — взгляд вниз."],
    ["Чувствительность камеры", pick(["Низкая", "Обычная", "Высокая"][si], si, 3, (i) => s.set({ sens: SENS[i] })), "Скорость поворота камеры мышью."],
    ["Север всегда сверху", onOff(s.mapNorth, (v) => s.set({ mapNorth: v })), "Иначе миникарта поворачивается вслед за крысёнком."],
    ["Режим HUD", pick(s.hudMin ? "Минимум" : "Обычный", s.hudMin ? 1 : 0, 2, (i) => s.set({ hudMin: i === 1 })), "Минимум оставляет только сердечки и подсказки."],
  ];
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-2">
      {rows.map(([n, c, d]) => (
        <div key={n} onMouseEnter={() => setTip(d)} className="grid grid-cols-2 items-center gap-1 rounded bg-black/50 p-1 hover:bg-white/15">
          <span className="pl-2 italic">{n}</span>
          <div className="border border-white/15 bg-black/60 p-1">{c}</div>
        </div>
      ))}
      <p className="text-center italic opacity-80">{tip}</p>
      <button className="self-end text-sm underline" onClick={() => s.set({ graphics: "high", muted: false, invertY: false, sens: 1, mapNorth: true, hudMin: false })}>Вернуть настройки по умолчанию</button>
    </div>
  );
}

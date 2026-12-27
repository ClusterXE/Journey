// Мини-игра «Догонялки Пима»: запомни и повтори путь
import { useEffect, useState } from "react";
import { useGame } from "../game/store";
import { Fog, Ink, Divider, KeyHints } from "./kena";

const DIRS = ["←", "↑", "→", "↓"];
const KEYS: Record<string, number> = { ArrowLeft: 0, KeyA: 0, ArrowUp: 1, KeyW: 1, ArrowRight: 2, KeyD: 2, ArrowDown: 3, KeyS: 3 };
const make = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 4));

export function PimGame() {
  const set = useGame((s) => s.set);
  const [seq, setSeq] = useState(() => make(3));
  const [show, setShow] = useState(0);
  const [at, setAt] = useState(0);
  const [msg, setMsg] = useState("Запоминай!");
  const watching = show <= seq.length;
  useEffect(() => {
    if (!watching) return;
    const t = setTimeout(() => setShow(show + 1), 700);
    return () => clearTimeout(t);
  }, [show, watching]);
  const round = (len: number, text: string) => { setSeq(make(len)); setShow(0); setAt(0); setMsg(text); };
  const press = (d: number) => {
    if (watching) return;
    if (d !== seq[at]) return round(3, "Пим тебя перехитрил! Ещё раз.");
    if (at + 1 < seq.length) return setAt(at + 1);
    if (seq.length < 5) return round(seq.length + 1, "Верно! Дальше длиннее.");
    const s = useGame.getState();
    if (s.flags.g_echo) set({ mini: false, coins: s.coins + 6, flags: { ...s.flags, g_echo: false }, toast: "Эхо повторено: +6 мед." });
    else set({ mini: false, hearts: 12, toast: "Ты обогнал Пима! Здоровье восстановлено" });
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      e.stopPropagation(); e.preventDefault();
      if (e.code === "Escape") set({ mini: false, flags: { ...useGame.getState().flags, g_echo: false } });
      else if (e.code in KEYS && !e.repeat) press(KEYS[e.code]);
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  });
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center text-[#f1efe8]">
      <Fog soft />
      <Ink className="w-[min(30rem,94vw)]" seed={81} bottom={7}>
        <h2 className="kn-title pt-6 text-center text-3xl">Догонялки Пима</h2>
        <Divider className="mx-auto mt-2 !w-4/5" />
        <p className="py-4 text-center">{watching ? msg : `Повтори: ${at}/${seq.length}`}</p>
        <div className="flex justify-center gap-3">
          {DIRS.map((d, i) => <button key={d} onClick={() => press(i)} className={`kn-node !h-16 !w-16 text-3xl ${watching && seq[show - 1] === i ? "kn-node-on" : ""}`}>{d}</button>)}
        </div>
        <KeyHints className="justify-center pt-6 pb-14" items={[{ k: "Esc", label: "Хватит", on: () => set({ mini: false }) }]} />
      </Ink>
    </div>
  );
}

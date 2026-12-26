// Общие элементы интерфейса в духе Kena: Bridge of Spirits — чернильные панели, клавиши, туман.
import { useEffect, useMemo, type ReactNode } from "react";
import { rng } from "../game/noise";

/** контур «мазка туши»: ровный верх, неровные бока и рваный низ */
export function raggedClip(seed: number, side = 0.7, bottom = 2, top = 0.4) {
  const r = rng(seed);
  const pts: string[] = [];
  const add = (x: number, y: number) => pts.push(`${x.toFixed(2)}% ${y.toFixed(2)}%`);
  const N = 72;
  for (let i = 0; i <= N; i++) add((i / N) * 100, r() * top);
  for (let i = 1; i < N; i++) add(100 - r() * side, (i / N) * (100 - bottom));
  for (let i = N; i >= 0; i--) add((i / N) * 100, 100 - r() * r() * bottom);
  for (let i = N - 1; i >= 1; i--) add(r() * side, (i / N) * (100 - bottom));
  return `polygon(${pts.join(",")})`;
}

export function Ink({ children, className = "", seed = 3, side, bottom, top, color = "#050506" }: {
  children?: ReactNode; className?: string; seed?: number; side?: number; bottom?: number; top?: number; color?: string;
}) {
  const clip = useMemo(() => raggedClip(seed, side, bottom, top), [seed, side, bottom, top]);
  const smoke = useMemo(() => ((bottom ?? 2) > 6 ? raggedClip(seed + 1, 2.5, (bottom ?? 2) * 1.4, 0) : null), [seed, bottom]);
  return (
    <div className={`relative ${className}`}>
      {/* дымный подтёк под нижним краем */}
      {smoke && <div className="pointer-events-none absolute inset-x-0 top-1/2 -bottom-[7%] opacity-55 blur-[5px]"><div className="h-full w-full" style={{ background: color, clipPath: smoke }} /></div>}
      <div className="absolute inset-0" style={{ background: color, clipPath: clip }} />
      <div className="relative flex h-full min-h-0 flex-col">{children}</div>
    </div>
  );
}

export const Divider = ({ className = "" }: { className?: string }) => (
  <div className={`h-px w-full bg-gradient-to-r from-transparent via-white/60 to-transparent ${className}`} />
);

export const Cap = ({ children }: { children: ReactNode }) => <kbd className="kn-cap">{children}</kbd>;

/** «[ESC] Назад» в правом нижнем углу */
export function KeyHints({ items, className = "" }: { items: { k: string; label: string; on?: () => void }[]; className?: string }) {
  return (
    <div className={`flex items-center gap-6 text-[#f1efe8] ${className}`}>
      {items.map((i) => (
        <button key={i.label} onClick={(e) => { e.stopPropagation(); i.on?.(); }} className="pointer-events-auto flex items-center gap-2 text-[15px] hover:text-white">
          <Cap>{i.k}</Cap> {i.label}
        </button>
      ))}
    </div>
  );
}

/** сине-серый клубящийся туман за экранами настроек */
export function Fog({ soft }: { soft?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: soft ? "rgba(14,16,24,0.82)" : "#0f1118", backdropFilter: "blur(10px)" }}>
      <div className="kn-fog absolute -inset-1/4" />
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 30%, rgba(0,0,0,0.75) 100%)" }} />
    </div>
  );
}

/** клавиатура меню: перехватывает клавиши раньше игры */
export function useMenuKeys(handler: (code: string, e: KeyboardEvent) => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const h = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (["Tab", "Space", "ArrowUp", "ArrowDown", "Enter", "Escape"].includes(e.code)) e.preventDefault();
      handler(e.code, e);
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  });
}

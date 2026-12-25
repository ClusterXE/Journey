import { useGame, sideTasks } from "../game/store";
import { Icon } from "./icons";
import { RACE_LIMIT, RACE_POINTS } from "../game/world";

/** побочные дела и таймер забега */
export function SideTasks() {
  const flags = useGame((s) => s.flags);
  const acorns = useGame((s) => s.acorns), crystals = useGame((s) => s.crystals), trinkets = useGame((s) => s.trinkets);
  const webs = useGame((s) => s.webs), places = useGame((s) => s.places), raceBest = useGame((s) => s.raceBest);
  const list = sideTasks({ flags, acorns, crystals, trinkets, webs, places, raceBest }).filter((t) => t.started && !t.done && t.id !== "race").slice(0, 4);
  return (
    <div className="mt-1 flex flex-col gap-0.5 text-xs font-semibold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
      {list.map((t) => (
        <div key={t.id} className="flex items-center gap-1.5">
          <Icon name={t.icon} className="h-4 w-4" />
          <span className="opacity-85">{t.title}</span>
          <span className="text-amber-200">{Math.min(t.value, t.total)}/{t.total}</span>
        </div>
      ))}
    </div>
  );
}

export function RaceTimer() {
  const on = useGame((s) => s.raceOn);
  const time = useGame((s) => Math.floor(s.raceTime * 10) / 10);
  const idx = useGame((s) => s.raceIdx);
  if (!on) return null;
  const left = Math.max(0, RACE_LIMIT - time);
  return (
    <div className={`rj mx-auto mt-2 w-fit rounded-full bg-black/65 px-5 py-1 text-lg ${left < 10 ? "animate-pulse text-red-400" : "text-amber-200"}`}>
      <Icon name="flag" className="mr-2 -mt-1 h-5 w-5" />{left.toFixed(1)} с · кольцо {idx + 1}/{RACE_POINTS.length}
    </div>
  );
}

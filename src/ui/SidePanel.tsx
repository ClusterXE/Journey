import { useGame } from "../game/store";
import { Icon } from "./icons";
import { RACE_LIMIT, RACE_POINTS } from "../game/world";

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

import { useGame, objectiveFor } from "../game/store";
import { PATHS, PLACES, NPC_SPOTS, BURROW_PORTALS, POND, ROCKS, streamCenter } from "../game/world";
import { CHAMBERS, TUNNELS } from "../game/cave";

const stream = "M" + Array.from({ length: 41 }, (_, i) => -100 + i * 5).map((x) => `${x} ${streamCenter(x).toFixed(1)}`).join(" L");

// север (-z) сверху; под землёй показывается план гротов
export function MapView({ full }: { full?: boolean }) {
  const x = useGame((s) => s.playerX), z = useGame((s) => s.playerZ);
  const under = useGame((s) => s.playerY < -8);
  const yaw = useGame((s) => s.compassYaw);
  const places = useGame((s) => s.places);
  const o = objectiveFor(useGame((s) => s.quest));
  const north = useGame((s) => s.mapNorth);
  const deg = (yaw * 180) / Math.PI;
  const turn = full || north ? undefined : `rotate(${deg - 180} ${x} ${z})`;
  const k = full ? 2.4 : 1;
  const view = full ? (under ? "-42 -42 96 102" : "-90 -112 180 210") : `${x - 24} ${z - 24} 48 48`;
  return (
    <svg viewBox={view} className="h-full w-full">
      <g transform={turn}>
        <rect x="-300" y="-300" width="600" height="600" fill={under ? "#1b120c" : "#26391f"} />
        {under ? (
          <g>
            {TUNNELS.map((t, i) => <polyline key={i} points={t.pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#7a5b3d" strokeWidth={t.w * 2} strokeLinecap="round" strokeLinejoin="round" />)}
            {CHAMBERS.map((c) => <circle key={c.id} cx={c.x} cy={c.z} r={c.r} fill="#8a6946" />)}
            {BURROW_PORTALS.map((p) => <circle key={p.id} cx={p.top.x} cy={p.top.z} r={1.3 * k * 0.8} fill="#ffe39a" />)}
            {full && CHAMBERS.filter((c) => c.r > 6).map((c) => <text key={c.id} x={c.x} y={c.z + c.r * 0.55} fontSize="3" textAnchor="middle" fill="#fff6dc">{c.name}</text>)}
          </g>
        ) : (
          <g>
            <circle cx={POND.x} cy={POND.z} r={POND.r} fill="#4d8894" />
            <path d={stream} fill="none" stroke="#4d8894" strokeWidth="4" />
            {PATHS.map((p, i) => <polyline key={i} points={p.map((q) => q.join(",")).join(" ")} fill="none" stroke="#c9a96a" strokeWidth="1.1" strokeDasharray="3 2" />)}
            {ROCKS.map((r, i) => <circle key={i} cx={r.x} cy={r.z} r={r.s} fill="#7d7f78" />)}
            <path d="M-18 -82 L0 -104 L18 -82Z" fill="#8a7f6c" />
            {BURROW_PORTALS.map((p) => <circle key={p.id} cx={p.top.x} cy={p.top.z} r={0.8 * k} fill="#1a100a" stroke="#c9a96a" strokeWidth="0.4" />)}
            {Object.entries(NPC_SPOTS).filter(([id]) => id !== "beetle").map(([id, n]) => <circle key={id} cx={n.x} cy={n.z} r={0.9 * k} fill="#9fe0ff" />)}
            {full && PLACES.map((p) => <text key={p.id} x={p.x} y={p.z - 3} fontSize="4.2" textAnchor="middle" fill={places.includes(p.id) ? "#fff6dc" : "#ffffff55"}>{places.includes(p.id) ? p.name : "?"}</text>)}
          </g>
        )}
        {!under && <circle cx={o.x} cy={o.z} r={2 * k * 0.8} fill="#ffc247" stroke="#3a2705" strokeWidth={0.6} />}
        <path d="M0 -3 L2.2 2.5 L0 1.2 L-2.2 2.5Z" fill="#fff6dc" stroke="#000" strokeWidth="0.2" transform={`translate(${x} ${z}) rotate(${180 - deg}) scale(${k})`} />
      </g>
    </svg>
  );
}

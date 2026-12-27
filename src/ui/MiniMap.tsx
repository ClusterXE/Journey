import { useRef, useState } from "react";
import { useGame, objectiveFor } from "../game/store";
import { PLACES, NPC_SPOTS, BURROW_PORTALS, groundHeight } from "../game/world";
import { CHAMBERS, TUNNELS } from "../game/cave";
import { MESAS } from "../game/landforms";
import { topoUrl, MAP, MAP_W, MAP_H } from "./topo";

let spots: { x: number; z: number; h: number }[] | null = null;
/** отметки высот на вершинах террас и на горе */
const spotHeights = () =>
  (spots ??= [...MESAS.map((m) => ({ x: m.x, z: m.z })), { x: 16, z: -104 }]
    .map((p) => ({ ...p, h: groundHeight(p.x, p.z) }))
    .filter((p) => p.h > 1.5));

// север (-z) сверху; на поверхности — топографическая карта, под землёй — план гротов
export function MapView({ full }: { full?: boolean }) {
  const x = useGame((s) => s.playerX), z = useGame((s) => s.playerZ);
  const under = useGame((s) => s.playerY < -8);
  const height = useGame((s) => s.playerY);
  const yaw = useGame((s) => s.compassYaw);
  const places = useGame((s) => s.places);
  const o = objectiveFor(useGame((s) => s.quest));
  const north = useGame((s) => s.mapNorth);
  const deg = (yaw * 180) / Math.PI;
  const turn = full || north ? undefined : `rotate(${deg - 180} ${x} ${z})`;

  // масштаб и сдвиг раскрытой карты
  const [zoom, setZoom] = useState(1.05);
  const [pan, setPan] = useState(() => ({ x, z }));
  const drag = useRef<{ x: number; y: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const k = full ? 0.9 / Math.sqrt(zoom) : 1;
  const vw = full ? (under ? 116 : MAP_W / zoom) : 48;
  const vh = full ? (under ? 112 : (MAP_W * 0.66) / zoom) : 48;
  const cx = full ? (under ? 15 : Math.max(MAP.x0 + vw / 2, Math.min(MAP.x1 - vw / 2, pan.x))) : x;
  const cz = full ? (under ? 15 : Math.max(MAP.z0 + vh / 2, Math.min(MAP.z1 - vh / 2, pan.z))) : z;

  const arrow = <path d="M0 -3.6 L2.6 3 L0 1.4 L-2.6 3Z" fill="#f4762a" stroke="#fff3d6" strokeWidth="0.45" transform={`translate(${x} ${z}) rotate(${180 - deg}) scale(${k})`} />;

  const map = (
    <svg
      ref={svg}
      viewBox={`${cx - vw / 2} ${cz - vh / 2} ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid slice"
      className={`h-full w-full ${full ? "cursor-grab active:cursor-grabbing" : ""}`}
      onWheel={full ? (e) => setZoom((v) => Math.max(1, Math.min(4, v * (e.deltaY < 0 ? 1.18 : 0.85)))) : undefined}
      onPointerDown={full ? (e) => { drag.current = { x: e.clientX, y: e.clientY }; setPan({ x: cx, z: cz }); e.currentTarget.setPointerCapture(e.pointerId); } : undefined}
      onPointerUp={() => (drag.current = null)}
      onPointerMove={full ? (e) => {
        if (!drag.current || !svg.current) return;
        const box = svg.current.getBoundingClientRect();
        const m = Math.min(vw / box.width, vh / box.height);
        const dx = (e.clientX - drag.current.x) * m, dz = (e.clientY - drag.current.y) * m;
        drag.current = { x: e.clientX, y: e.clientY };
        setPan((p) => ({ x: p.x - dx, z: p.z - dz }));
      } : undefined}
    >
      <g transform={turn}>
        <rect x="-300" y="-300" width="600" height="600" fill={under ? "#2a1f14" : "#e8dab4"} />
        {under ? (
          <g>
            {TUNNELS.map((t, i) => <polyline key={i} points={t.pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#8d7048" strokeWidth={t.w * 2} strokeLinecap="round" strokeLinejoin="round" />)}
            {CHAMBERS.map((c) => <circle key={c.id} cx={c.x} cy={c.z} r={c.r} fill="#c2a675" stroke="#5a4226" strokeWidth="0.5" />)}
            {BURROW_PORTALS.map((p) => <circle key={p.id} cx={p.top.x} cy={p.top.z} r={1.3} fill="#fff0c0" stroke="#5a4226" strokeWidth="0.4" />)}
            {full && CHAMBERS.filter((c) => c.r > 6).map((c) => <text key={c.id} x={c.x} y={c.z + c.r * 0.55} fontSize="3" textAnchor="middle" fill="#2a1a0c" className="rj">{c.name}</text>)}
          </g>
        ) : (
          <g>
            <image href={topoUrl()} x={MAP.x0} y={MAP.z0} width={MAP_W} height={MAP_H} preserveAspectRatio="none" />
            {BURROW_PORTALS.map((p) => (
              <g key={p.id} transform={`translate(${p.top.x} ${p.top.z}) scale(${k})`}>
                <path d="M-1.4 0.8 A1.4 1.6 0 0 1 1.4 0.8Z" fill="#24150a" stroke="#fff0c8" strokeWidth="0.3" />
              </g>
            ))}
            {Object.entries(NPC_SPOTS).filter(([id]) => id !== "beetle").map(([id, n]) => <circle key={id} cx={n.x} cy={n.z} r={0.8 * k} fill="#2f6f8f" stroke="#fff3d6" strokeWidth="0.3" />)}
            {full && spotHeights().map((s) => (
              <g key={`${s.x},${s.z}`} transform={`translate(${s.x} ${s.z}) scale(${k})`} className="rj">
                <path d="M0 -1.3 L1.1 0.7 L-1.1 0.7Z" fill="#4a2c10" />
                <text y="3.2" fontSize="2.4" textAnchor="middle" fill="#3a220c" stroke="#efe2bd" strokeWidth="0.6" paintOrder="stroke">{s.h.toFixed(1)}</text>
              </g>
            ))}
            {full && PLACES.map((p) => (
              <text key={p.id} x={p.x} y={p.z - 4} fontSize={4 * k} textAnchor="middle" className="rj" style={{ fontVariant: "small-caps" }} fill={places.includes(p.id) ? "#2b1808" : "#2b180880"} stroke="#f1e5c2" strokeWidth={0.9 * k} paintOrder="stroke">
                {places.includes(p.id) ? p.name : "?"}
              </text>
            ))}
          </g>
        )}
        {!under && (
          <g transform={`translate(${o.x} ${o.z}) scale(${k})`}>
            <circle r="2" fill="#ffc83c" stroke="#3a2705" strokeWidth="0.5" />
            <circle r="0.6" fill="#3a2705" />
          </g>
        )}
        {arrow}
      </g>
    </svg>
  );
  if (!full) return map;

  return (
    <div className="relative h-full w-full overflow-hidden">
      {map}
      {!under && (
        <div className="rj pointer-events-none absolute bottom-3 left-4 flex items-end gap-5 text-[#2b1808]">
          <svg viewBox="-20 -20 40 40" className="h-16 w-16">
            <circle r="13" fill="#efe2bdcc" stroke="#4a2c10" />
            <path d="M0 -17 L3.5 0 L-3.5 0Z" fill="#8c2f18" />
            <path d="M0 17 L3.5 0 L-3.5 0Z" fill="#4a2c10" />
            <text y="-4" fontSize="9" textAnchor="middle" fill="#fff6dc">С</text>
          </svg>
          <div className="rounded bg-[#efe2bd]/85 px-2 py-1 text-xs">
            <div>горизонтали через 1 м · выше 10 м — через 3–5 м</div>
            <div>высота Пипа: {height.toFixed(1)} м · колесо — масштаб, перетаскивание — сдвиг</div>
          </div>
        </div>
      )}
    </div>
  );
}

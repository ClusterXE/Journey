import { useGame, objectiveFor } from "../game/store";

// север (-z) сверху
export function MapView({ full }: { full?: boolean }) {
  const x = useGame((s) => s.playerX), z = useGame((s) => s.playerZ);
  const yaw = useGame((s) => s.compassYaw);
  const o = objectiveFor(useGame((s) => s.quest));
  const north = useGame((s) => s.mapNorth);
  const deg = (yaw * 180) / Math.PI;
  const turn = full || north ? undefined : `rotate(${deg - 180} ${x} ${z})`;
  const k = full ? 1.8 : 1;
  return (
    <svg viewBox={full ? "-60 -105 120 155" : `${x - 22} ${z - 22} 44 44`} className="h-full w-full">
      <g transform={turn}>
      <rect x="-200" y="-250" width="400" height="450" fill="#26391f" />
      {[[-30, 20, 18], [25, 5, 22], [-22, -45, 20], [28, -55, 17]].map(([cx, cy, r]) => <circle key={cx + "," + cy} cx={cx} cy={cy} r={r} fill="#1c2c18" />)}
      <path d="M-80 -24 Q-30 -12 0 -26 T80 -22" fill="none" stroke="#4d8894" strokeWidth="5" />
      <path d="M0 34 Q12 12 -6 -8 T3 -48 L0 -92" fill="none" stroke="#c9a96a" strokeWidth="1.2" strokeDasharray="3 2" />
      <path d="M-18 -82 L0 -104 L18 -82Z" fill="#8a7f6c" />
      <circle cx={o.x} cy={o.z} r={2 * k} fill="#ffc247" stroke="#3a2705" strokeWidth={0.6} />
      <path d="M0 -3 L2.2 2.5 L0 1.2 L-2.2 2.5Z" fill="#fff6dc" transform={`translate(${x} ${z}) rotate(${180 - deg}) scale(${k})`} />
      </g>
    </svg>
  );
}

// Нарисованные иконки Pip Journey: векторные, с градиентами и контуром (вместо эмодзи и значков из набора).
// Все иконки рисуются в сетке 32×32. Градиенты лежат в <IconDefs/> — компонент рендерится один раз в App.
import type { ReactNode, SVGProps } from "react";

export type IconName =
  | "heart" | "acorn" | "seed" | "crystal" | "key" | "butterfly" | "compass" | "flag"
  | "rat" | "mouse" | "frog" | "bird" | "squirrel" | "hedgehog" | "snail" | "beetle"
  | "tooth" | "paw" | "leaf" | "jump" | "sprint" | "sneak" | "speech" | "bolt" | "sun" | "moon"
  | "left" | "right" | "up" | "down" | "triDown" | "exclaim" | "check" | "diamond" | "target"
  | "menu" | "eye" | "warning" | "navigation" | "volume" | "mountain" | "restart" | "close"
  | "play" | "gear" | "keyboard" | "book" | "map" | "backpack" | "sprout" | "home";

const OUT = "#2a1a10";
const g = (n: string) => `url(#rj-g-${n})`;

/** общие градиенты: подключаются через url(#rj-g-…) */
export function IconDefs() {
  const grad = (id: string, a: string, b: string) => (
    <linearGradient key={id} id={`rj-g-${id}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={a} />
      <stop offset="1" stopColor={b} />
    </linearGradient>
  );
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
      <defs>
        {grad("gold", "#ffe9a0", "#e09a2c")}
        {grad("red", "#ff7a7a", "#bf1a2e")}
        {grad("brown", "#c79368", "#6a4226")}
        {grad("green", "#b4e86c", "#3b8a2a")}
        {grad("blue", "#b4ecff", "#3a78d0")}
        {grad("purple", "#e1c4ff", "#7444c4")}
        {grad("grey", "#f0f0ee", "#868b94")}
        {grad("cream", "#fff8e2", "#dcc59a")}
        {grad("orange", "#ffbe6a", "#e0661e")}
        {grad("pink", "#ffd0d6", "#e88a9c")}
        {grad("dark", "#5a4a40", "#1e1612")}
        {grad("fur", "#a98a76", "#6a4f40")}
        <clipPath id="rj-half-clip"><rect x="0" y="0" width="16" height="32" /></clipPath>
      </defs>
    </svg>
  );
}

const S = { stroke: OUT, strokeWidth: 1.3, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, extra: object = {}) => <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} {...S} {...extra} />;
const dot = (cx: number, cy: number, r: number, fill = OUT) => <circle cx={cx} cy={cy} r={r} fill={fill} />;

const HEART = "M16 28.5C6.5 21 2.6 14.8 2.6 9.8C2.6 5.8 5.6 3 9.4 3C12.4 3 14.8 4.6 16 7.2C17.2 4.6 19.6 3 22.6 3C26.4 3 29.4 5.8 29.4 9.8C29.4 14.8 25.5 21 16 28.5Z";

/** сердечко для HUD: 2 — целое, 1 — половинка, 0 — пустое */
export function HeartIcon({ value, className }: { value: 0 | 1 | 2; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d={HEART} fill="#1d0f12" fillOpacity={0.8} stroke="#f3ead2" strokeOpacity={0.35} strokeWidth={1.4} strokeLinejoin="round" />
      {value > 0 && (
        <g clipPath={value === 1 ? "url(#rj-half-clip)" : undefined}>
          <path d={HEART} fill={g("red")} stroke={OUT} strokeWidth={1.5} strokeLinejoin="round" />
          <path d="M7 8.5C7.4 6.6 9 5.6 10.8 5.8" fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={1.8} strokeLinecap="round" />
        </g>
      )}
      {value === 1 && <path d="M16 7.2V28" stroke={OUT} strokeOpacity={0.55} strokeWidth={1} strokeDasharray="1.5 1.5" />}
    </svg>
  );
}

function gearPath(cx: number, cy: number, ro: number, ri: number, teeth: number) {
  const pts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const w = (Math.PI * 2) / teeth;
    const at = (k: number, r: number) => `${(cx + Math.cos(a + w * k) * r).toFixed(2)} ${(cy + Math.sin(a + w * k) * r).toFixed(2)}`;
    pts.push(`${at(0.05, ri)}L${at(0.2, ro)}L${at(0.45, ro)}L${at(0.6, ri)}`);
  }
  return `M${pts.join("L")}Z`;
}
const GEAR = gearPath(16, 16, 13, 9.6, 8);

const faceEyes = (y = 15, dx = 4.4, r = 1.7) => (
  <>
    {dot(16 - dx, y, r)}{dot(16 + dx, y, r)}
    <circle cx={16 - dx + 0.5} cy={y - 0.6} r={0.55} fill="#fff" /><circle cx={16 + dx + 0.5} cy={y - 0.6} r={0.55} fill="#fff" />
  </>
);
const whiskers = (y: number, spread = 11) => (
  <g stroke={OUT} strokeWidth={0.9} strokeLinecap="round" opacity={0.8}>
    <path d={`M${16 - 3} ${y}L${16 - spread} ${y - 1.6}M${16 - 3} ${y + 1}L${16 - spread} ${y + 2}`} />
    <path d={`M${16 + 3} ${y}L${16 + spread} ${y - 1.6}M${16 + 3} ${y + 1}L${16 + spread} ${y + 2}`} />
  </g>
);

const ART: Record<Exclude<IconName, "heart">, () => ReactNode> = {
  acorn: () => (
    <>
      <path d="M8 14C8 21 12 27 16 29.5C20 27 24 21 24 14Z" fill={g("gold")} {...S} />
      <path d="M11 17C11.4 20.4 13 23.2 15 25" fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={1.6} strokeLinecap="round" />
      <path d="M5.6 14.5C5.2 8.6 9.6 5.4 16 5.4C22.4 5.4 26.8 8.6 26.4 14.5Z" fill={g("brown")} {...S} />
      <path d="M9 12L11 8.6M13 13L14 7M17.5 13L18.6 6.6M21.5 12.5L22.6 8.8" stroke={OUT} strokeOpacity={0.45} strokeWidth={0.9} strokeLinecap="round" />
      <path d="M16 5.4V2.4C16 1.6 17.4 1.4 18.4 2" fill="none" {...S} strokeWidth={1.8} />
    </>
  ),
  seed: () => (
    <>
      <path d="M16 2.6C24 8 25 21 16 29.4C7 21 8 8 16 2.6Z" fill={g("cream")} {...S} />
      <path d="M16 4.6V28M12.6 8.6C11.6 14 12.4 20 15 26M19.4 8.6C20.4 14 19.6 20 17 26" fill="none" stroke="#6a4a2a" strokeOpacity={0.6} strokeWidth={1.1} strokeLinecap="round" />
      <path d="M14.2 6.2C11 10 11 16 12 20" fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={1.2} strokeLinecap="round" />
    </>
  ),
  crystal: () => (
    <>
      <path d="M5 28L3.6 17L8.4 11L11.6 17L10.6 28Z" fill={g("purple")} {...S} />
      <path d="M21.4 28L20.6 17L24 12L28.6 17L27 28Z" fill={g("blue")} {...S} />
      <path d="M16 1.8L22.6 10L20.2 29L11.8 29L9.4 10Z" fill={g("blue")} {...S} />
      <path d="M16 1.8L16 29M9.4 10L16 14L22.6 10" fill="none" stroke="#fff" strokeOpacity={0.65} strokeWidth={1} strokeLinejoin="round" />
      <path d="M16 1.8L22.6 10L16 14Z" fill="#fff" fillOpacity={0.35} />
    </>
  ),
  key: () => (
    <>
      <path d="M13.4 14.6L27.6 28.8" stroke={OUT} strokeWidth={5.4} strokeLinecap="round" />
      <path d="M13.4 14.6L27.6 28.8" stroke={g("gold")} strokeWidth={3.4} strokeLinecap="round" />
      <path d="M21 22.4L24.4 19M25 26.4L28.4 23" stroke={OUT} strokeWidth={4.2} strokeLinecap="round" />
      <path d="M21 22.4L24.4 19M25 26.4L28.4 23" stroke={g("gold")} strokeWidth={2.2} strokeLinecap="round" />
      <circle cx={10} cy={10} r={7} fill={g("gold")} {...S} />
      <circle cx={10} cy={10} r={2.8} fill="#2a1a10" fillOpacity={0.85} />
      <path d="M5.6 7.4C6.6 5.4 8.4 4.4 10.4 4.4" fill="none" stroke="#fff" strokeOpacity={0.8} strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  butterfly: () => (
    <>
      {[1, -1].map((m) => (
        <g key={m} transform={m === 1 ? undefined : "translate(32 0) scale(-1 1)"}>
          <path d="M17 15C14 4 5 2.6 3.4 8.4C2.4 13.4 9 17.4 17 16Z" fill={g("orange")} {...S} />
          <path d="M17 17.4C12 16.6 6.6 20.6 8.6 25.6C10.8 30 16 26 17 18.6Z" fill={g("blue")} {...S} />
          <circle cx={9} cy={9.4} r={2.4} fill="#fff6dc" stroke={OUT} strokeWidth={0.9} />
          <circle cx={11.6} cy={23.2} r={1.7} fill="#fff6dc" stroke={OUT} strokeWidth={0.9} />
        </g>
      ))}
      <rect x={14.9} y={9.6} width={2.2} height={16} rx={1.1} fill={OUT} />
      <path d="M15.4 9.8C14.6 6.6 13 5.2 11.4 4.6M16.6 9.8C17.4 6.6 19 5.2 20.6 4.6" fill="none" stroke={OUT} strokeWidth={1} strokeLinecap="round" />
    </>
  ),
  compass: () => (
    <>
      <circle cx={16} cy={16} r={13.4} fill={g("gold")} {...S} />
      <circle cx={16} cy={16} r={10.2} fill="#2c2a28" stroke={OUT} strokeWidth={1} />
      <path d="M16 6.4V9M16 23V25.6M6.4 16H9M23 16H25.6" stroke="#f3ead2" strokeWidth={1.2} strokeLinecap="round" />
      <path d="M16 7.6L19 16L16 24.4L13 16Z" fill="#f3ead2" transform="rotate(40 16 16)" />
      <path d="M16 7.6L19 16H13Z" fill="#e0382e" transform="rotate(40 16 16)" />
      <circle cx={16} cy={16} r={1.6} fill={g("gold")} stroke={OUT} strokeWidth={0.8} />
    </>
  ),
  flag: () => (
    <>
      <path d="M6 29V3.4" stroke={OUT} strokeWidth={3.2} strokeLinecap="round" />
      <path d="M6 29V3.4" stroke={g("grey")} strokeWidth={1.4} strokeLinecap="round" />
      <path d="M7.2 5C12 2.6 16 7.4 21 5C23 4.2 25 4.2 27 5V17C25 16 23 16 21 17C16 19.4 12 14.6 7.2 17Z" fill="#fff" {...S} />
      <g fill={OUT}>
        <path d="M7.2 5.2L12 4.6V10.2L7.2 10.8Z" />
        <path d="M12 10.2L16.4 11V16.6L12 15.8Z" />
        <path d="M16.4 6.4L21 5.4V11L16.4 11.6Z" />
        <path d="M21 11L27 11V17L21 17Z" />
      </g>
    </>
  ),
  rat: () => (
    <>
      <circle cx={6.8} cy={8.4} r={5.2} fill={g("fur")} {...S} /><circle cx={6.8} cy={8.4} r={3} fill={g("pink")} />
      <circle cx={25.2} cy={8.4} r={5.2} fill={g("fur")} {...S} /><circle cx={25.2} cy={8.4} r={3} fill={g("pink")} />
      <path d="M16 6C23.4 6 26 12 25 18.6C24.4 23 20.6 27.4 16 27.4C11.4 27.4 7.6 23 7 18.6C6 12 8.6 6 16 6Z" fill={g("fur")} {...S} />
      <path d="M16 18C19.6 18 22 21 21 24C20 26.6 18 27.4 16 27.4C14 27.4 12 26.6 11 24C10 21 12.4 18 16 18Z" fill={g("cream")} />
      {faceEyes(14.4)}
      <path d="M14.4 21.4L16 23L17.6 21.4Z" fill="#e98a96" {...S} strokeWidth={0.9} />
      <path d="M16 23V25M13.6 25.4C14.6 26 15.4 25.8 16 25M18.4 25.4C17.4 26 16.6 25.8 16 25" fill="none" stroke={OUT} strokeWidth={0.9} strokeLinecap="round" />
      {whiskers(22, 12.5)}
    </>
  ),
  mouse: () => (
    <>
      <circle cx={6.4} cy={9.6} r={6} fill={g("cream")} {...S} /><circle cx={6.4} cy={9.6} r={3.8} fill={g("pink")} />
      <circle cx={25.6} cy={9.6} r={6} fill={g("cream")} {...S} /><circle cx={25.6} cy={9.6} r={3.8} fill={g("pink")} />
      <path d="M16 8C22.6 8 25.4 13 24.4 18.6C23.8 23.4 20.2 27 16 27C11.8 27 8.2 23.4 7.6 18.6C6.6 13 9.4 8 16 8Z" fill={g("orange")} {...S} />
      <path d="M16 18.6C19 18.6 21 21 20.2 23.6C19.4 25.8 17.8 27 16 27C14.2 27 12.6 25.8 11.8 23.6C11 21 13 18.6 16 18.6Z" fill={g("cream")} />
      {faceEyes(15.4, 4.2, 1.8)}
      <circle cx={16} cy={21.2} r={1.3} fill="#e98a96" {...S} strokeWidth={0.8} />
      {whiskers(22.2, 11)}
    </>
  ),
  frog: () => (
    <>
      <circle cx={8.6} cy={9.6} r={5.6} fill={g("green")} {...S} /><circle cx={23.4} cy={9.6} r={5.6} fill={g("green")} {...S} />
      <path d="M2.6 20C2.6 12.6 8.6 11 16 11C23.4 11 29.4 12.6 29.4 20C29.4 25.6 23.4 28.4 16 28.4C8.6 28.4 2.6 25.6 2.6 20Z" fill={g("green")} {...S} />
      <circle cx={8.6} cy={9.4} r={3.6} fill="#fff" stroke={OUT} strokeWidth={1} /><circle cx={23.4} cy={9.4} r={3.6} fill="#fff" stroke={OUT} strokeWidth={1} />
      {dot(9, 9.8, 1.9)}{dot(23, 9.8, 1.9)}
      <path d="M6.6 21C9 25 13 25.6 16 25.6C19 25.6 23 25 25.4 21" fill="none" stroke={OUT} strokeWidth={1.4} strokeLinecap="round" />
      {dot(13.4, 17.6, 0.9)}{dot(18.6, 17.6, 0.9)}
      <circle cx={6} cy={20.4} r={1.8} fill="#ff9aa6" fillOpacity={0.55} /><circle cx={26} cy={20.4} r={1.8} fill="#ff9aa6" fillOpacity={0.55} />
    </>
  ),
  bird: () => (
    <>
      <path d="M26.6 22C30 20.4 31 24.6 28.6 26.6L24 25Z" fill={g("brown")} {...S} />
      <path d="M5 16C5 9.6 10 6 15.4 6C21 6 25 10 25 15.6C25 22.6 20 27 14.4 27C8.8 27 5 22.6 5 16Z" fill={g("brown")} {...S} />
      <path d="M8.6 19C9.6 24.2 13 26.2 15 26.2C19 26.2 22.4 23.6 23.6 19.6C19 22 12.6 22.6 8.6 19Z" fill={g("cream")} />
      <path d="M7 14.2L1.8 15.4L7 18.2Z" fill={g("gold")} {...S} />
      <circle cx={11.6} cy={12.6} r={1.9} fill="#2a1a10" /><circle cx={12.2} cy={12} r={0.6} fill="#fff" />
      <path d="M14.6 14.4C19.8 12.8 24.8 16.4 25 21C20.6 22.6 15.4 20.6 14.6 14.4Z" fill="#8a5a3a" {...S} />
      <path d="M17 17C19.4 16.6 21.4 17.8 22.6 19.6" fill="none" stroke={OUT} strokeOpacity={0.5} strokeWidth={0.9} strokeLinecap="round" />
      <path d="M13 27V30M17 27V30" stroke={OUT} strokeWidth={1.3} strokeLinecap="round" />
    </>
  ),
  squirrel: () => (
    <>
      <path d="M21 28C30 28 31 18 27 11C25 7 28 4 24.4 3.4C20 5 22.4 10 21.4 14C20 19 17 20.6 15 22Z" fill={g("orange")} {...S} />
      <path d="M24.6 6C27 10 27.4 16 25.4 22" fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={1.2} strokeLinecap="round" />
      <path d="M6 18C6 11.6 9.4 9 13 9C17 9 20.6 12.4 20.6 18.6C20.6 24.4 17.6 28.6 13.2 28.6C9 28.6 6 24.4 6 18Z" fill={g("orange")} {...S} />
      <path d="M8.6 20.8C9.4 25 11.4 27.2 13.2 27.2C15.2 27.2 17 25.4 17.8 22.6C14.4 24.4 11 23.8 8.6 20.8Z" fill={g("cream")} />
      <path d="M8.4 10.6L7.6 4.8L12 8.6Z" fill={g("orange")} {...S} /><path d="M15 8.8L17.6 4L18.6 10Z" fill={g("orange")} {...S} />
      {dot(9.4, 15, 1.5)}<circle cx={9.9} cy={14.5} r={0.5} fill="#fff" />
      {dot(6.2, 17.6, 1.1, "#4a2a20")}
      <path d="M9.4 28.4V30.4M14.4 28.6V30.4" stroke={OUT} strokeWidth={1.3} strokeLinecap="round" />
    </>
  ),
  hedgehog: () => (
    <>
      <path d="M3.6 24C2 14 8 5.6 17 5.6C25 5.6 30 12 29 22C28.6 25 27 26.8 24 26.8L8 26.8C5.4 26.8 4 26 3.6 24Z" fill={g("dark")} {...S} />
      <g stroke="#9a7a60" strokeWidth={1.2} strokeLinecap="round" fill="none">
        <path d="M6 16L4 13M8 11L7 7.6M12 8L12 4.4M17 6.4L18 3M22 8L24.4 5.2M26 12.4L29.4 11M28 18L31 18.4" />
      </g>
      <path d="M2.4 24.2C2 20.6 4.6 17.6 9 18C13 18.4 15.6 21 15.4 24.4C15 27 12.6 27.6 9 27.6C5 27.6 2.8 26.6 2.4 24.2Z" fill={g("cream")} {...S} />
      {dot(8.6, 21.6, 1.4)}<circle cx={9.1} cy={21.1} r={0.45} fill="#fff" />
      {dot(2.9, 24, 1.5)}
      <path d="M8 26L7.4 29M20 26.8L20.4 29.6" stroke={OUT} strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  snail: () => (
    <>
      <path d="M2.6 27.4C2.6 24.4 4.4 23.4 6 23.4L22 23.4C27 23.4 29.6 25.6 29.4 27.4C29 29 27 29 25 29L6 29C4 29 2.6 28.6 2.6 27.4Z" fill={g("cream")} {...S} />
      <path d="M6 23.6C5 18 5.6 12.4 6.6 9.6M7.6 22.6C8 18 9 13.4 11.4 10.6" fill="none" stroke={OUT} strokeWidth={1.2} strokeLinecap="round" />
      {dot(6.4, 9.4, 1.7)}{dot(11.6, 10.4, 1.7)}
      <circle cx={19} cy={15.4} r={9.4} fill={g("orange")} {...S} />
      <path d="M19 20.4C15.4 20.4 13 17.6 13.4 14.6C13.8 11.4 17 9.8 19.8 10.8C22.4 11.8 23.4 14.8 22 17C21 18.6 18.4 19 17.4 17.4C16.6 16 17.8 14.4 19.2 14.8" fill="none" stroke="#7a3a14" strokeWidth={1.3} strokeLinecap="round" />
      <path d="M13.6 9.4C16 6.8 20 6.4 22.6 8" fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  beetle: () => (
    <>
      <path d="M12 7L9.4 3M20 7L22.6 3" stroke={OUT} strokeWidth={1.3} strokeLinecap="round" />
      <path d="M3.6 10L8.6 14M3 18L8.2 18.6M4.4 26L9.4 22.6M28.4 10L23.4 14M29 18L23.8 18.6M27.6 26L22.6 22.6" stroke={OUT} strokeWidth={1.4} strokeLinecap="round" />
      <ellipse cx={16} cy={18} rx={9} ry={11.4} fill={g("blue")} {...S} />
      <path d="M16 8V29.4" stroke={OUT} strokeWidth={1.2} />
      <ellipse cx={16} cy={7.2} rx={5} ry={4} fill={g("dark")} {...S} />
      <path d="M10.6 14C11.8 11.6 14 10.6 15.4 10.8" fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  tooth: () => (
    <>
      <path d="M10.6 3.6H21.4L22.6 19.6C22.8 25.6 19.6 29 16 29C12.4 29 9.2 25.6 9.4 19.6Z" fill={g("orange")} {...S} />
      <path d="M12.4 6C12.8 12 12.6 18 13 24" fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={1.6} strokeLinecap="round" />
      <path d="M10.2 3.6H21.8" stroke={OUT} strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
  paw: () => (
    <>
      <path d="M16 15.4C21 15.4 25.6 20 25 24.2C24.6 27 22 27.6 19.6 26.6C18 25.9 17 25.6 16 25.6C15 25.6 14 25.9 12.4 26.6C10 27.6 7.4 27 7 24.2C6.4 20 11 15.4 16 15.4Z" fill={g("fur")} {...S} />
      {ellipse(6.4, 14, 2.9, 3.8, g("fur"), { transform: "rotate(-22 6.4 14)" })}
      {ellipse(12.2, 7.8, 2.9, 4, g("fur"), { transform: "rotate(-6 12.2 7.8)" })}
      {ellipse(19.8, 7.8, 2.9, 4, g("fur"), { transform: "rotate(6 19.8 7.8)" })}
      {ellipse(25.6, 14, 2.9, 3.8, g("fur"), { transform: "rotate(22 25.6 14)" })}
      <path d="M16 18.6C18.6 18.6 21 21 20.6 23.2C20.4 24.2 19 24.2 18 23.8C17 23.4 15 23.4 14 23.8C13 24.2 11.6 24.2 11.4 23.2C11 21 13.4 18.6 16 18.6Z" fill="#e8a5a5" />
    </>
  ),
  leaf: () => (
    <>
      <path d="M4 28C2.6 13 12.6 3.6 28.4 3.4C29 19 20.6 29 4 28Z" fill={g("green")} {...S} />
      <path d="M4 28C10 21 16 14.6 23 8.4" fill="none" stroke="#1f5a22" strokeWidth={1.3} strokeLinecap="round" />
      <path d="M10 22.4L10.6 15.6M14 18.4L16.6 12.4M13.4 19L19.6 19.6M17.4 14.8L24 14.4" fill="none" stroke="#1f5a22" strokeOpacity={0.6} strokeWidth={0.9} strokeLinecap="round" />
    </>
  ),
  sprout: () => (
    <>
      <path d="M16 29V15" stroke={OUT} strokeWidth={3.4} strokeLinecap="round" /><path d="M16 29V15" stroke="#4ea03a" strokeWidth={1.8} strokeLinecap="round" />
      <path d="M16 17C16 9 10 5 3.6 5.6C3.4 12.6 8.6 17.4 16 17Z" fill={g("green")} {...S} />
      <path d="M16 14.6C16 8 21 3.8 28.6 4.2C28.8 11.4 23.6 15.4 16 14.6Z" fill={g("green")} {...S} />
      <path d="M9 29H23" stroke={OUT} strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
  jump: () => (
    <>
      <path d="M16 3L6.4 14.4H12.6V21.6H19.4V14.4H25.6Z" fill={g("gold")} {...S} />
      <path d="M12.8 14.6L16 10.4" stroke="#fff" strokeOpacity={0.7} strokeWidth={1.5} strokeLinecap="round" />
      <path d="M7 27C10 24.8 13 25.8 16 28C19 25.8 22 24.8 25 27" fill="none" stroke={OUT} strokeWidth={1.7} strokeLinecap="round" />
    </>
  ),
  sprint: () => (
    <>
      <path d="M3 8H9M1.6 16H8M3 24H9" stroke="#f3ead2" strokeOpacity={0.8} strokeWidth={1.8} strokeLinecap="round" />
      <path d="M10 5L20 16L10 27L14.4 27L24.4 16L14.4 5Z" fill={g("gold")} {...S} />
      <path d="M19 5L29 16L19 27L23.4 27L31 16L23.4 5Z" fill={g("orange")} {...S} />
    </>
  ),
  sneak: () => (
    <>
      <path d="M2.4 16C6 9.6 11 7 16 7C21 7 26 9.6 29.6 16C26 22.4 21 25 16 25C11 25 6 22.4 2.4 16Z" fill={g("cream")} {...S} />
      <circle cx={16} cy={16} r={5.4} fill={g("green")} {...S} /><circle cx={16} cy={16} r={2.4} fill={OUT} />
      <circle cx={17.2} cy={14.8} r={0.9} fill="#fff" />
      <path d="M5 28L27 4" stroke={OUT} strokeWidth={4.6} strokeLinecap="round" /><path d="M5 28L27 4" stroke="#f3ead2" strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  eye: () => (
    <>
      <path d="M2.4 16C6 9.6 11 7 16 7C21 7 26 9.6 29.6 16C26 22.4 21 25 16 25C11 25 6 22.4 2.4 16Z" fill={g("cream")} {...S} />
      <circle cx={16} cy={16} r={5.6} fill={g("gold")} {...S} /><circle cx={16} cy={16} r={2.6} fill={OUT} />
      <circle cx={17.4} cy={14.6} r={1} fill="#fff" />
    </>
  ),
  speech: () => (
    <>
      <path d="M5 5H27C28.6 5 29.6 6 29.6 7.6V19.4C29.6 21 28.6 22 27 22H15L8.6 28V22H5C3.4 22 2.4 21 2.4 19.4V7.6C2.4 6 3.4 5 5 5Z" fill={g("cream")} {...S} />
      {dot(9.6, 13.6, 1.7)}{dot(16, 13.6, 1.7)}{dot(22.4, 13.6, 1.7)}
    </>
  ),
  bolt: () => <path d="M19 1.8L5.6 18H14L11.4 30.2L26.4 12.6H17.6Z" fill={g("gold")} {...S} />,
  sun: () => (
    <>
      <g stroke={OUT} strokeWidth={3.6} strokeLinecap="round"><path d="M16 2.6V5.6M16 26.4V29.4M2.6 16H5.6M26.4 16H29.4M6.5 6.5L8.6 8.6M23.4 23.4L25.5 25.5M25.5 6.5L23.4 8.6M8.6 23.4L6.5 25.5" /></g>
      <g stroke="#ffd25a" strokeWidth={1.8} strokeLinecap="round"><path d="M16 2.6V5.6M16 26.4V29.4M2.6 16H5.6M26.4 16H29.4M6.5 6.5L8.6 8.6M23.4 23.4L25.5 25.5M25.5 6.5L23.4 8.6M8.6 23.4L6.5 25.5" /></g>
      <circle cx={16} cy={16} r={7.6} fill={g("gold")} {...S} />
    </>
  ),
  moon: () => <path d="M22 3C13 4 7.4 12 10 20.6C12.6 28.4 21.4 31 28 26.6C20.6 27.2 15 21.4 15.8 14C16.2 9.6 18.6 5.6 22 3Z" fill={g("cream")} {...S} />,
  left: () => <path d="M21 4.6L9.4 16L21 27.4" fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />,
  right: () => <path d="M11 4.6L22.6 16L11 27.4" fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />,
  up: () => <path d="M4.6 21L16 9.4L27.4 21" fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />,
  down: () => <path d="M4.6 11L16 22.6L27.4 11" fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />,
  triDown: () => <path d="M5 9H27L16 25Z" fill={g("gold")} {...S} strokeWidth={1.6} />,
  exclaim: () => (
    <>
      <circle cx={16} cy={16} r={13} fill={g("gold")} {...S} strokeWidth={1.6} />
      <path d="M16 7.6V18" stroke={OUT} strokeWidth={3.6} strokeLinecap="round" />
      {dot(16, 23, 2.2)}
    </>
  ),
  check: () => <path d="M5 17L13 25L27.6 7.6" fill="none" stroke="#9be86c" strokeWidth={5.4} strokeLinecap="round" strokeLinejoin="round" />,
  diamond: () => (
    <>
      <path d="M16 2.6L29 16L16 29.4L3 16Z" fill={g("gold")} {...S} />
      <path d="M16 2.6L29 16H3Z" fill="#fff" fillOpacity={0.35} />
    </>
  ),
  target: () => (
    <>
      <circle cx={16} cy={16} r={13} fill={g("cream")} {...S} /><circle cx={16} cy={16} r={8.6} fill={g("red")} {...S} />
      <circle cx={16} cy={16} r={4.4} fill={g("cream")} {...S} /><circle cx={16} cy={16} r={1.6} fill={OUT} />
    </>
  ),
  menu: () => <path d="M4 8H28M4 16H28M4 24H28" stroke="currentColor" strokeWidth={4.6} strokeLinecap="round" />,
  warning: () => (
    <>
      <path d="M16 3L30 28H2Z" fill={g("red")} {...S} strokeWidth={1.8} />
      <path d="M16 11.4V19.4" stroke="#fff" strokeWidth={3.2} strokeLinecap="round" />
      <circle cx={16} cy={24} r={1.9} fill="#fff" />
    </>
  ),
  navigation: () => (
    <>
      <path d="M16 2.4L28 29L16 23L4 29Z" fill={g("gold")} {...S} strokeWidth={1.6} />
      <path d="M16 2.4L28 29L16 23Z" fill="#000" fillOpacity={0.18} />
    </>
  ),
  volume: () => (
    <>
      <path d="M3 12H9L16 5.6V26.4L9 20H3Z" fill={g("grey")} {...S} />
      <path d="M20.6 11C23 13.4 23 18.6 20.6 21M24.4 7.4C29 11.8 29 20.2 24.4 24.6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />
    </>
  ),
  mountain: () => (
    <>
      <path d="M1.6 28L11.4 9.6L17.4 20L21 14.4L30.4 28Z" fill={g("grey")} {...S} />
      <path d="M11.4 9.6L15.4 17L13 15.6L11.4 18L9.4 15.4L7.6 17Z" fill="#fff" {...S} strokeWidth={0.9} />
      <path d="M21 14.4L24 19.4L21.6 18.4L20 20L18.6 18L17.4 20Z" fill="#fff" {...S} strokeWidth={0.9} />
      <path d="M1.6 28H30.4" stroke={OUT} strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
  restart: () => (
    <>
      <path d="M26 16A10 10 0 1 1 22.4 8.2" fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" />
      <path d="M21 2.4L27.4 9.6L18 11.4Z" fill="currentColor" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round" />
    </>
  ),
  close: () => <path d="M6 6L26 26M26 6L6 26" stroke="currentColor" strokeWidth={4.6} strokeLinecap="round" />,
  play: () => <path d="M8 3.6L27 16L8 28.4Z" fill={g("gold")} {...S} strokeWidth={1.7} />,
  gear: () => (
    <>
      <path d={GEAR} fill={g("grey")} {...S} />
      <circle cx={16} cy={16} r={4.6} fill="#2a2a2e" stroke={OUT} strokeWidth={1.2} />
      <path d="M9 10.4C10.4 8.6 12.2 7.6 14 7.2" fill="none" stroke="#fff" strokeOpacity={0.8} strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  keyboard: () => (
    <>
      <rect x={1.8} y={7} width={28.4} height={18} rx={3.4} fill={g("grey")} {...S} />
      <g fill={g("cream")} stroke={OUT} strokeWidth={0.9}>
        {[0, 1, 2, 3, 4].map((i) => <rect key={`a${i}`} x={4.6 + i * 4.8} y={10} width={3.6} height={3.6} rx={0.8} />)}
        {[0, 1, 2, 3].map((i) => <rect key={`b${i}`} x={6.8 + i * 4.8} y={14.6} width={3.6} height={3.6} rx={0.8} />)}
        <rect x={9} y={19.2} width={14} height={3.4} rx={0.8} />
      </g>
    </>
  ),
  book: () => (
    <>
      <path d="M16 7C12.6 4.6 7.4 4.2 2.6 5.6V25C7.4 23.6 12.6 24 16 26.4C19.4 24 24.6 23.6 29.4 25V5.6C24.6 4.2 19.4 4.6 16 7Z" fill={g("cream")} {...S} />
      <path d="M16 7V26.4" stroke={OUT} strokeWidth={1.3} />
      <path d="M5.6 10C8.6 9.4 11.6 9.8 13.4 10.8M5.6 14C8.6 13.4 11.6 13.8 13.4 14.8M5.6 18C8.6 17.4 11.6 17.8 13.4 18.8M18.6 10.8C20.4 9.8 23.4 9.4 26.4 10M18.6 14.8C20.4 13.8 23.4 13.4 26.4 14" fill="none" stroke={OUT} strokeOpacity={0.5} strokeWidth={0.9} strokeLinecap="round" />
    </>
  ),
  map: () => (
    <>
      <path d="M2.4 7L11 4L21 7.6L29.6 4.6V25L21 28L11 24.4L2.4 27.4Z" fill={g("cream")} {...S} />
      <path d="M11 4V24.4M21 7.6V28" stroke={OUT} strokeOpacity={0.6} strokeWidth={1} />
      <path d="M13.6 17C16 13.4 18 16.6 19.4 12.6" fill="none" stroke="#c0392b" strokeWidth={1.4} strokeDasharray="2 2" strokeLinecap="round" />
      <path d="M22.6 16.4L25.4 19.2M25.4 16.4L22.6 19.2" stroke="#c0392b" strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
  backpack: () => (
    <>
      <path d="M11 6.4C11 3.6 13 2.4 16 2.4C19 2.4 21 3.6 21 6.4" fill="none" stroke={OUT} strokeWidth={2.4} />
      <path d="M6 14C6 9 10 6.6 16 6.6C22 6.6 26 9 26 14V26.2C26 28 25 29 23.2 29H8.8C7 29 6 28 6 26.2Z" fill={g("brown")} {...S} />
      <path d="M9.6 19H22.4V25.6H9.6Z" fill={g("fur")} {...S} />
      <path d="M13 19V16.4M19 19V16.4" stroke={OUT} strokeWidth={1.2} />
      <circle cx={16} cy={22.4} r={1.4} fill={g("gold")} stroke={OUT} strokeWidth={0.8} />
    </>
  ),
  home: () => (
    <>
      <path d="M3 16L16 4.4L29 16" fill="none" stroke={OUT} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 15V27H25V15L16 7Z" fill={g("cream")} {...S} />
      <path d="M13 27V19H19V27" fill={g("brown")} {...S} />
    </>
  ),
};

type Props = Omit<SVGProps<SVGSVGElement>, "name"> & { name: IconName; value?: 0 | 1 | 2 };

/** <Icon name="acorn" className="h-5 w-5" /> — иконки-стрелки/галочки наследуют цвет текста (currentColor) */
export function Icon({ name, value = 2, ...rest }: Props) {
  if (name === "heart") return <HeartIcon value={value} className={rest.className} />;
  return (
    <svg viewBox="0 0 32 32" aria-hidden focusable="false" {...rest} className={`inline-block shrink-0 ${rest.className ?? ""}`}>
      {ART[name]()}
    </svg>
  );
}

/** иконка собеседника по его id */
export function animalIcon(id: string): IconName {
  return ({ elder: "rat", mila: "mouse", frog: "frog", sparrow: "bird", squirrel: "squirrel", hedgehog: "hedgehog", snail: "snail", beetle: "beetle" } as Record<string, IconName>)[id] ?? "rat";
}

// Рисованный пролог: история родителей Шустрика
import { useEffect, useState } from "react";
import { useGame } from "../game/store";

const DAD = "#8a6a4a", MOM = "#c9a27a", KID = "#a98a68", OLD = "#b8b3a8";
type A = [x: number, y: number, scale: number, color: string, dir?: number];
interface Page { title: string; text: string; sky: string; actors: A[]; prop?: "seeds" | "herbs" | "heart" | "home" | "owl" | "moon" }

const PAGES: Page[] = [
  { title: "Орешек", text: "Отец твой, Орешек, вырос под корнями старого дуба. Он знал каждый лаз и мечтал увидеть, что лежит за горой.", sky: "#e9c983", actors: [[300, 300, 1.3, DAD]] },
  { title: "Росинка", text: "Мать, Росинка, жила у пруда. Она различала травы по запаху и лечила всякого, кто приходил, — даже ворчливых жуков.", sky: "#b9d9cf", actors: [[470, 300, 1.2, MOM, -1]], prop: "herbs" },
  { title: "Встреча", text: "Однажды в ливень Орешек сорвался в пруд. Росинка протянула ему хвост. Он благодарил её до самого вечера. И весь следующий день.", sky: "#8fa9c4", actors: [[280, 305, 1.1, DAD], [520, 305, 1.05, MOM, -1]], prop: "heart" },
  { title: "Свой дом", text: "Они вырыли нору: он носил веточки, она стелила мох. Получилось тесно, криво и очень тепло.", sky: "#d9b06c", actors: [[220, 320, 1, DAD], [580, 320, 0.95, MOM, -1]], prop: "home" },
  { title: "Будни", text: "Утром он уходил за семенами, она сушила травы. Вечерами он рассказывал про город за горой, а она делала вид, что не слышала это сто раз.", sky: "#e2a46f", actors: [[250, 310, 1.1, DAD], [540, 310, 1, MOM, -1]], prop: "seeds" },
  { title: "Шустрик", text: "Весной появился ты. Крошечный, розовый, и уже куда-то полз.", sky: "#f1d6a8", actors: [[250, 310, 1.1, DAD], [550, 310, 1, MOM, -1], [400, 340, 0.5, KID]], prop: "heart" },
  { title: "Ночь совы", text: "Осенней ночью над поляной легла тень. Родители увели сову прочь от норы. Они не вернулись.", sky: "#232a45", actors: [[540, 340, 0.8, DAD], [650, 345, 0.75, MOM]], prop: "owl" },
  { title: "Дед Мых", text: "Тебя забрал дед Мых. Он учил тебя слушать траву, прятаться и ждать. Ждать у тебя получалось хуже всего.", sky: "#6f6a8c", actors: [[320, 310, 1.25, OLD], [500, 335, 0.65, KID, -1]], prop: "moon" },
];

function Mouse({ a: [x, y, s, c, dir = 1], i }: { a: A; i: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s * dir} ${s})`}>
      <g className="tale-bob" style={{ animationDelay: `${-i * 0.7}s` }}>
        <path className="tale-tail" d="M-45 20 C-110 40 -100 -30 -135 -5" fill="none" stroke="#c98a7a" strokeWidth="7" />
        <ellipse rx="55" ry="40" fill={c} />
        <circle cx="48" cy="-25" r="30" fill={c} />
        <path d="M65 -40 L108 -15 L68 -5Z" fill={c} />
        <circle cx="35" cy="-58" r="19" fill={c} /><circle cx="35" cy="-58" r="10" fill="#e3a99a" />
        <circle cx="62" cy="-32" r="5" /><circle cx="107" cy="-15" r="6" fill="#d97b76" />
        <path d="M-25 35 v12 M30 35 v12" stroke="#3b2a1c" strokeWidth="9" />
      </g>
    </g>
  );
}

function Prop({ kind }: { kind: Page["prop"] }) {
  if (kind === "heart") return <path className="tale-bob" d="M400 190 C340 150 370 100 400 135 C430 100 460 150 400 190Z" fill="#c4544a" />;
  if (kind === "home") return <><path d="M270 365 Q400 130 530 365Z" fill="#6b4a2c" /><path d="M350 365 Q400 250 450 365Z" fill="#2a1a0e" /></>;
  if (kind === "moon") return <circle cx="640" cy="90" r="42" fill="#f6edc4" />;
  if (kind === "owl") return (
    <g className="tale-owl" fill="#0b0d18">
      <path d="M0 100 Q90 20 170 100 Q190 60 210 100 Q290 20 380 100 Q280 90 220 160 L160 160 Q100 90 0 100Z" />
      <circle cx="175" cy="110" r="8" fill="#ffc247" /><circle cx="205" cy="110" r="8" fill="#ffc247" />
    </g>
  );
  if (!kind) return null;
  return <>{[0, 1, 2, 3, 4, 5].map((n) => kind === "seeds"
    ? <ellipse key={n} cx={355 + n * 18} cy={355 - (n % 2) * 12} rx="11" ry="16" fill="#d99c33" />
    : <path key={n} d={`M${230 + n * 22} 370 q-18 -40 6 -75 q20 35 -6 75`} fill="#4f7a32" />)}</>;
}

const SCENES: Record<string, Page[]> = {
  stash: [
    { title: "Почерк отца", text: "«Если читаешь это — значит, ты нашёл все три. Я не дошёл до гор. Может, дойдёшь ты».", sky: "#d9b06c", actors: [[330, 320, 1, KID]], prop: "seeds" },
    { title: "Карта", text: "На обороте — тропа через перевал и пометка: «Не ходи один».", sky: "#8fa9c4", actors: [[300, 320, 1, KID], [520, 320, 1.1, OLD, -1]], prop: "heart" },
  ],
  ending: [
    { title: "У подножия", text: "Горы стояли так близко, что закрывали полнеба.", sky: "#b9d9cf", actors: [[380, 330, 0.8, KID]] },
    { title: "Конец первой главы", text: "Домой Шустрик шёл уже не тем, кто смотрел в лужу. Впереди сборы, друзья и перевал.", sky: "#6f6a8c", actors: [[240, 325, 1, OLD], [400, 340, 0.7, KID], [560, 325, 0.9, MOM, -1]], prop: "moon" },
  ],
};

export function Tale({ scene }: { scene?: string }) {
  const set = useGame((s) => s.set);
  const pages = scene ? SCENES[scene] : PAGES;
  const end = () => set(scene ? { scene: null } : { tale: false });
  const [n, setN] = useState(0);
  const page = pages[n];
  const next = () => (n < pages.length - 1 ? setN(n + 1) : end());
  useEffect(() => {
    const t = setTimeout(next, 9000);
    const h = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.repeat) return;
      if (e.code === "Escape" || e.code === "KeyQ") end();
      else if (["Space", "Enter", "KeyE"].includes(e.code)) { e.preventDefault(); next(); }
    };
    window.addEventListener("keydown", h, true);
    return () => { clearTimeout(t); window.removeEventListener("keydown", h, true); };
  });
  return (
    <div className="rj absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-[#1a140d] p-4 text-[#f3ead2]" onClick={next}>
      <svg key={n} viewBox="0 0 800 450" className="tale-page max-h-[70vh] w-full max-w-4xl rounded-md">
        <filter id="ink"><feTurbulence baseFrequency="0.035" numOctaves="2" /><feDisplacementMap in="SourceGraphic" scale="7" /></filter>
        <g filter="url(#ink)" stroke="#2a1a0e" strokeWidth="2.5">
          <rect width="800" height="450" fill={page.sky} />
          <path d="M0 330 Q200 250 420 330 T800 300 V450 H0Z" fill="#7c9050" />
          <path d="M0 375 Q300 340 800 385 V450 H0Z" fill="#5c6e38" />
          <Prop kind={page.prop} />
          {page.actors.map((a, i) => <Mouse key={i} a={a} i={i} />)}
        </g>
      </svg>
      <h2 className="text-2xl text-[#ffc247]">{page.title}</h2>
      <p className="max-w-2xl text-center text-lg italic">{page.text}</p>
      <small className="opacity-60">Пробел — дальше · Esc — пропустить историю</small>
    </div>
  );
}

// Экран загрузки между поверхностью и гротами: пока темно, переносим героя и компилируем шейдеры.
import { useEffect, useState } from "react";
import { useGame } from "../game/store";
import { performTravel } from "../game/travel";
import { BURROW_PORTALS } from "../game/world";

const TIPS = {
  down: [
    "На Подземном торге можно потратить медяки. Заработать — у прораба Кузьмы.",
    "Возле Тёплого очага силы возвращаются быстрее, чем где-либо в лесу.",
    "Дед Налим говорит: подсекай, когда поплавок в светлой воде.",
    "Грибы на грядках Сони вырастают снова. Всё нарастает, если дать время.",
  ],
  up: [
    "Наверху тебя могут заметить. Высокая трава — твой друг.",
    "Горы никуда не денутся. Можно идти по одному огоньку.",
    "Пригнись (C), если слышишь шорох в кустах.",
  ],
};

const FADE = 450, HOLD = 2100;

export function TravelScreen() {
  const travel = useGame((s) => s.travel);
  if (!travel) return null;
  return <Screen key={`${travel.dir}-${travel.id}`} dir={travel.dir} id={travel.id} />;
}

function Screen({ dir, id }: { dir: "down" | "up"; id: string }) {
  const [leaving, setLeaving] = useState(false);
  const [moving, setMoving] = useState(false);
  const [tip] = useState(() => TIPS[dir][Math.floor(Math.random() * TIPS[dir].length)]);
  const portal = BURROW_PORTALS.find((p) => p.id === id);

  useEffect(() => {
    let raf = 0;
    const timers: number[] = [];
    const t0 = performance.now();
    let moved = 0, frames = 0;
    // всё привязано к реально отрисованным кадрам: на слабой машине перенос не случится раньше, чем экран почернеет
    const tick = () => {
      const now = performance.now();
      frames++;
      if (!moved && frames > 2 && now - t0 > FADE + 80) {
        performTravel();
        setMoving(true);
        moved = now;
        frames = 0;
      } else if (moved && frames > 4 && now - moved > HOLD) {
        setLeaving(true);
        timers.push(window.setTimeout(() => useGame.getState().set({ travel: null }), FADE));
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); timers.forEach(clearTimeout); };
  }, []);

  return (
    <div
      className="travel-screen absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#07060a] text-[#eceae4] transition-opacity"
      style={{ opacity: leaving ? 0 : 1, transitionDuration: `${FADE}ms`, animationDuration: `${FADE}ms` }}
      role="status"
    >
      <div className="travel-rings" data-dir={dir}><span /><span /><span /></div>
      <h2 className="kn-title mt-10 text-center text-4xl">{dir === "down" ? "Спуск в гроты" : "Подъём на поверхность"}</h2>
      <div className="mt-1 text-sm text-white/50">{portal?.name}</div>
      <div className="mt-6 h-[3px] w-64 overflow-hidden rounded bg-white/10">
        <div className="h-full bg-[#ffc977]" style={{ width: moving ? "100%" : "18%", transition: `width ${moving ? HOLD : FADE}ms ease-out` }} />
      </div>
      <p className="kn-title mt-8 max-w-xl px-8 text-center text-lg leading-relaxed text-white/75">{tip}</p>
    </div>
  );
}

// Экран перехода между поверхностью и гротами: тот же вид, что и перед прологом.
// Пока темно, переносим героя и подгружаем локацию (геометрия, шейдеры, текстуры).
import { useEffect, useState } from "react";
import { useGame } from "../game/store";
import { performTravel, travelLoad } from "../game/travel";
import { LoadingScreen } from "./LoadingScreen";

const TEXTS = {
  down: [
    "Под корнями тихо. Здесь живут те, кто когда-то тоже шёл к Тёплому Городу и решил немного передохнуть.",
    "Возле Тёплого очага силы возвращаются быстрее, чем где-либо в лесу. Иногда остановиться — тоже часть пути.",
    "Дед Налим говорит: подсекай, когда поплавок в светлой воде. А если не клюёт — просто посиди у воды.",
  ],
  up: [
    "Наверху тебя могут заметить. Высокая трава — твой друг.",
    "Горы никуда не денутся. Можно идти по одному огоньку.",
    "Лес не спрашивает, зачем тебе в город. Он только просит смотреть под лапы и слушать, что шуршит в кустах.",
  ],
};

const FADE = 450;
/** не мелькать: минимум столько экран держится после переноса; максимум — страховка на слабой машине */
const MIN_HOLD = 2200, MAX_HOLD = 12000;

export function TravelScreen() {
  const travel = useGame((s) => s.travel);
  if (!travel) return null;
  return <Screen key={`${travel.dir}-${travel.id}`} dir={travel.dir} />;
}

function Screen({ dir }: { dir: "down" | "up" }) {
  const [leaving, setLeaving] = useState(false);
  const [text] = useState(() => TEXTS[dir][Math.floor(Math.random() * TEXTS[dir].length)]);

  useEffect(() => {
    travelLoad.moved = false;
    travelLoad.done = false;
    let raf = 0;
    const timers: number[] = [];
    const t0 = performance.now();
    let movedAt = 0, frames = 0;
    // всё привязано к реально отрисованным кадрам: на слабой машине перенос не случится раньше, чем экран почернеет
    const tick = () => {
      const now = performance.now();
      frames++;
      if (!movedAt && frames > 2 && now - t0 > FADE + 80) {
        performTravel();
        travelLoad.moved = true;
        movedAt = now;
      } else if (movedAt && ((travelLoad.done && now - movedAt > MIN_HOLD) || now - movedAt > MAX_HOLD)) {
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
    <LoadingScreen
      text={text}
      className="travel-screen transition-opacity"
      style={{ opacity: leaving ? 0 : 1, transitionDuration: `${FADE}ms`, animationDuration: `${FADE}ms` }}
    />
  );
}

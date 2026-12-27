// Интро студии Sphere Studio. Пока логотип на экране, под ним загружается игровой мир.
import { useEffect, useRef, useState } from "react";
import "@fontsource-variable/manrope";

/** onBoot — пора монтировать сцену (анимация появления уже отыграла); onDone — интро закончено */
export function Splash({ onBoot, onDone }: { onBoot: () => void; onDone: () => void }) {
  const [out, setOut] = useState(false);
  const skipped = useRef(false);
  const boot = useRef(onBoot), done = useRef(onDone);
  boot.current = onBoot;
  done.current = onDone;

  useEffect(() => {
    const timers: number[] = [];
    let closing = false;
    const close = () => {
      if (closing) return;
      closing = true;
      setOut(true);
      timers.push(window.setTimeout(() => done.current(), 700));
    };
    // тяжёлая генерация мира блокирует поток — запускаем её, когда логотип уже неподвижен;
    // таймер закрытия заводим после неё, чтобы интро не «проглотилось» загрузкой
    timers.push(window.setTimeout(() => {
      boot.current();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        timers.push(window.setTimeout(close, skipped.current ? 0 : 1600));
      }));
    }, 1500));
    const skip = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      skipped.current = true;
    };
    window.addEventListener("keydown", skip, true);
    window.addEventListener("pointerdown", skip, true);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener("pointerdown", skip, true);
    };
  }, []);

  return (
    <div className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#05060a] transition-opacity duration-700 ${out ? "opacity-0" : "opacity-100"}`}>
      <div className="studio-logo" aria-label="sphere studio">
        <span className="studio-dot" />
        <span className="studio-name">sphere studio</span>
      </div>
    </div>
  );
}

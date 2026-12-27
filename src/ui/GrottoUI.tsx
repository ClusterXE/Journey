import { fishing } from "../game/grotto/hunt";
// Интерфейс гротов: кошелёк, лавка, рыбалка и напёрстки.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useGame } from "../game/store";
import { SHOP_ITEMS, buy, earn } from "../game/grotto/logic";
import { playGnaw, playPickup } from "../game/audio";
import { setFishPhase } from "../game/anim/state";

const Coin = () => <span className="inline-block h-4 w-4 rounded-full border-2 border-[#8a5a1c] bg-[#e7a94a] align-[-2px]" />;

/** клавиши панели перехватываются до игры и меню */
function usePanelKeys(handler: (code: string) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (!e.repeat) ref.current(e.code);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
}

const close = () => useGame.getState().set({ panel: null });

function Frame({ title, children, hint }: { title: string; children: ReactNode; hint: string }) {
  const coins = useGame((s) => s.coins);
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-3 text-[#f1efe8]">
      <div className="flex max-h-full w-[min(34rem,100%)] flex-col rounded-2xl border border-[#c99a55]/40 bg-[#17120d]/95 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <h2 className="kn-title text-2xl">{title}</h2>
          <div className="flex items-center gap-2 text-lg"><Coin />{coins}</div>
        </div>
        <div className="min-h-0 overflow-y-auto px-5 py-3">{children}</div>
        <div className="flex items-center justify-between border-t border-white/10 px-5 py-2 text-xs text-white/50">
          <span>{hint}</span>
          <button onClick={close} className="kn-item text-lg">Закрыть · Esc</button>
        </div>
      </div>
    </div>
  );
}

function Shop() {
  const flags = useGame((s) => s.flags);
  const coins = useGame((s) => s.coins);
  const [cur, setCur] = useState(0);
  const [msg, setMsg] = useState("«Выбирай, не стесняйся»");
  const purchase = (i: number) => setMsg(buy(SHOP_ITEMS[i]));
  usePanelKeys((code) => {
    const n = SHOP_ITEMS.length;
    if (code === "Escape" || code === "KeyQ") close();
    if (code === "ArrowDown" || code === "KeyS") setCur((cur + 1) % n);
    if (code === "ArrowUp" || code === "KeyW") setCur((cur + n - 1) % n);
    if (code === "Enter" || code === "Space" || code === "KeyE") purchase(cur);
  });
  return (
    <Frame title="Лавка Фроси" hint="↑↓ — выбрать · E — купить">
      {SHOP_ITEMS.map((item, i) => {
        const owned = item.once && flags[item.id];
        return (
          <button
            key={item.id}
            onMouseEnter={() => setCur(i)}
            onClick={() => purchase(i)}
            className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left ${i === cur ? "bg-white/10" : ""} ${owned ? "opacity-40" : ""}`}
          >
            <span>
              <span className="block text-[15px] font-semibold">{item.name}</span>
              <span className="block text-xs text-white/60">{item.desc}</span>
            </span>
            <span className={`flex shrink-0 items-center gap-1 ${!owned && coins < item.price ? "text-[#e98a7c]" : ""}`}>
              {owned ? "есть" : <>{item.price} <Coin /></>}
            </span>
          </button>
        );
      })}
      <p className="pt-3 pb-1 text-center text-sm text-[#f0b86a]" aria-live="polite">{msg}</p>
    </Frame>
  );
}

function Fishing() {
  const [state, setState] = useState<"idle" | "wait" | "bite">("idle");
  const [msg, setMsg] = useState("Удочка из камышинки. Дед Налим дал червяка.");
  const [zone, setZone] = useState(0.5);
  const marker = useRef<HTMLDivElement>(null);
  const pos = useRef(0);
  const WIDTH = 0.18;

  useEffect(() => {
    setFishPhase("idle");
    return () => setFishPhase("idle");
  }, []);

  useEffect(() => {
    if (state === "wait") {
      const id = window.setTimeout(() => { setState("bite"); setFishPhase("bite"); setMsg("Клюёт! Подсекай в светлой воде"); playGnaw(); }, 900 + Math.random() * 2200);
      return () => clearTimeout(id);
    }
    if (state === "bite") {
      let raf = 0;
      const t0 = performance.now();
      const tick = (t: number) => {
        const s = (t - t0) / 1000;
        pos.current = 0.5 - 0.5 * Math.cos(s * 3.4);
        if (marker.current) marker.current.style.left = `${pos.current * 100}%`;
        if (s > 6) { setState("idle"); setFishPhase("fail"); setMsg("Сорвалась… Попробуй ещё."); return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }
  }, [state]);

  const act = () => {
    if (state === "idle") {
      setZone(0.2 + Math.random() * 0.6);
      setState("wait");
      setFishPhase("cast");
      setMsg("Поплавок качается. Ждём…");
    } else if (state === "wait") {
      setState("idle");
      setFishPhase("fail");
      setMsg("Рано дёрнул — спугнул.");
    } else {
      const off = Math.abs(pos.current - zone);
      setState("idle");
      if (off <= WIDTH / 2) {
        setFishPhase("pull", "win");
        const big = off < WIDTH / 6;
        if (fishing.borrowed) { useGame.getState().set({ toast: "Налим забрал улов себе" }); setMsg("Есть! Налим уже тянет лапу за рыбой."); }
        else {
        earn(big ? 6 : 4, big ? "Крупный пещерный пескарь" : "Пескарик");
        setMsg(big ? "Вот это рыбина! Фрося даст за неё 6 медяков." : "Есть! 4 медяка.");
        }
      } else { setFishPhase("pull", "fail"); setMsg("Мимо. Рыба ушла."); }
    }
  };
  usePanelKeys((code) => {
    if (code === "Escape" || code === "KeyQ") close();
    if (code === "Space" || code === "KeyE" || code === "Enter") act();
  });

  // компактная полоса внизу: сама рыбалка видна в сцене
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-40 flex justify-center p-3 text-[#f1efe8]">
      <div className="pointer-events-auto w-[min(26rem,100%)] rounded-2xl border border-[#c99a55]/40 bg-[#17120d]/90 px-4 py-2 shadow-2xl">
        <p className="min-h-5 text-center text-sm" aria-live="polite">{msg}</p>
        <div className="relative my-2 h-5 overflow-hidden rounded-full bg-[#163443]">
          {state !== "idle" && <div className="absolute inset-y-0 bg-[#7fd4ff]/45" style={{ left: `${(zone - WIDTH / 2) * 100}%`, width: `${WIDTH * 100}%` }} />}
          <div ref={marker} className={`absolute inset-y-0.5 w-2 -translate-x-1/2 rounded bg-[#ff6a4a] ${state === "bite" ? "" : "opacity-40"}`} style={{ left: "0%" }} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-white/50">E / пробел</span>
          <button onClick={act} className="kn-item text-xl">{state === "idle" ? "Забросить" : "Подсечь"}</button>
          <button onClick={close} className="kn-item text-base">Esc</button>
        </div>
      </div>
    </div>
  );
}

const BET = 3;

function Shells() {
  const [order, setOrder] = useState([0, 1, 2]); // order[шляпка] = место
  const [seed, setSeed] = useState(1);
  const [state, setState] = useState<"idle" | "show" | "mix" | "pick">("idle");
  const [msg, setMsg] = useState(`Ставка ${BET} медяка. Угадаешь — получишь ${BET * 2}.`);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const start = () => {
    if (state !== "idle") return;
    const st = useGame.getState();
    if (st.coins < BET) { setMsg("«Без медяков и зёрнышко не покажу».") ; return; }
    st.set({ coins: st.coins - BET });
    setSeed(Math.floor(Math.random() * 3));
    setState("show");
    setMsg("Запоминай, где зёрнышко…");
    const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));
    later(900, () => { setState("mix"); setMsg("Крутим-вертим…"); });
    for (let i = 0; i < 7; i++)
      later(1300 + i * 330, () => setOrder((o) => {
        const a = Math.floor(Math.random() * 3), b = (a + 1 + Math.floor(Math.random() * 2)) % 3;
        const next = [...o];
        [next[a], next[b]] = [next[b], next[a]];
        playPickup();
        return next;
      }));
    later(1300 + 7 * 330 + 200, () => { setState("pick"); setMsg("Где зёрнышко? 1 · 2 · 3"); });
  };

  const pick = (place: number) => {
    if (state !== "pick") return;
    setState("idle");
    if (order[seed] === place) {
      earn(BET * 2, "Зёрнышко найдено");
      setMsg("«Глазастый! Забирай».");
    } else setMsg("«Пусто! Зёрнышко любит другую шляпку».");
  };

  usePanelKeys((code) => {
    if (code === "Escape" || code === "KeyQ") {
      // пока крутим, ставка уже сделана — уйти нельзя
      if (state === "idle") close();
      return;
    }
    const i = ["Digit1", "Digit2", "Digit3"].indexOf(code);
    if (i >= 0) pick(i);
    if (code === "Space" || code === "KeyE" || code === "Enter") start();
  });

  return (
    <Frame title="Жёлудёвые шляпки" hint="E — ставка · 1–3 — выбор">
      <p className="text-center text-sm" aria-live="polite">{msg}</p>
      <div className="relative mx-auto my-4 h-28 w-72">
        {order.map((place, cup) => {
          const lifted = cup === seed && (state === "show" || state === "idle");
          return (
            <button key={cup} onClick={() => pick(place)} aria-label={`Шляпка ${place + 1}`} className="absolute top-0 h-28 w-20 transition-all duration-300" style={{ left: place * 104 }}>
              {cup === seed && lifted && <span className="absolute bottom-3 left-1/2 h-4 w-3 -translate-x-1/2 rounded-full bg-[#f2d27a]" />}
              <span className="absolute left-0 h-14 w-20 rounded-t-full border-b-8 border-[#5a3818] bg-[#9a6a34] transition-all duration-300" style={{ bottom: lifted ? 36 : 8 }} />
            </button>
          );
        })}
      </div>
      <button onClick={start} disabled={state !== "idle"} className="kn-item mx-auto mb-2 block text-2xl disabled:opacity-30">Сыграть</button>
    </Frame>
  );
}

export function GrottoUI() {
  const panel = useGame((s) => s.panel);
  const coins = useGame((s) => s.coins);
  const carry = useGame((s) => s.carry);
  const under = useGame((s) => s.playerY < -4.5);
  const hidden = useGame((s) => !!s.dialogue || s.hudMin || !!s.travel || s.menu !== null);
  return (
    <>
      {!hidden && !panel && (under || carry) && (
        <div className="pointer-events-none absolute top-[5.8rem] right-5 z-10 flex flex-col items-end gap-1 text-white drop-shadow-[0_2px_5px_rgba(0,0,0,0.9)]">
          <div className="flex items-center gap-2 text-xl"><Coin />{coins}<span className="text-xs text-white/60">мед.</span></div>
          {carry && <div className="text-xs text-[#ffd27a]">Ящик → лавка на Торге</div>}
        </div>
      )}
      {panel === "shop" && <Shop />}
      {panel === "fishing" && <Fishing />}
      {panel === "shells" && <Shells />}
    </>
  );
}

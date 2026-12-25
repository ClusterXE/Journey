// Процедурный звук: речь-зверёк, шаги, грызение — без внешних файлов
import { useGame } from "./store";

let ctx: AudioContext | null = null;
let ctxFailed = false;
function ac(): AudioContext | null {
  if (typeof window === "undefined" || ctxFailed) return null;
  if (!ctx) {
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) { ctxFailed = true; return null; }
      ctx = new AC();
    } catch { ctxFailed = true; return null; }
  }
  try {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  } catch { /* ignore */ }
  return ctx;
}

const samples: Record<string, HTMLAudioElement> = {};
for (const n of ["step", "gnaw", "jump", "hurt", "pickup", "quest", "growl", "splash", "forest"]) {
  if (typeof Audio === "undefined") break;
  const a = new Audio(`./sounds/${n}.mp3`);
  a.addEventListener("canplaythrough", () => { samples[n] = a; }, { once: true });
}
function sample(name: string, volume: number, seconds: number) {
  const base = samples[name];
  if (!base) return false;
  const a = base.cloneNode() as HTMLAudioElement;
  a.volume = volume;
  a.play().catch(() => {});
  setTimeout(() => a.pause(), seconds * 1000);
  return true;
}
let forest: HTMLAudioElement | null = null;
if (typeof window !== "undefined") setInterval(() => {
  if (!forest && samples.forest) { forest = samples.forest; forest.loop = true; forest.volume = 0.25; }
  if (!forest) return;
  if (muted() || useGame.getState().phase === "menu") forest.pause();
  else if (forest.paused) forest.play().catch(() => {});
}, 1000);

function muted() {
  try { return useGame.getState().muted; } catch { return false; }
}

export function voiceBlip(who: string, lineIndex: number, length = 0) {
  if (muted()) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime;
  // голос per персонаж
  const base =
    who === "elder" ? 140 :
    who === "mila" ? 520 :
    who === "frog" ? 110 :
    who === "beetle" ? 300 :
    who === "squirrel" ? 620 :
    who === "hedgehog" ? 190 :
    who === "snail" ? 230 :
    who === "sparrow" ? 700 :
    who === "hero" ? 420 : 400;
  const n = Math.max(3 + ((lineIndex * 7 + base) % 4), Math.min(24, Math.round(length / 5)));
  for (let i = 0; i < n; i++) {
    const o = c.createOscillator();
    const g = c.createGain();
    const t = t0 + i * 0.09 + Math.random() * 0.02;
    const f = base * (0.85 + Math.random() * 0.5) + (i % 2) * 40;
    o.type = who === "frog" || who === "hedgehog" ? "sawtooth" : who === "sparrow" || who === "snail" ? "sine" : "square";
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f * (0.7 + Math.random() * 0.6)), t + 0.08);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.type === "square" ? 0.055 : 0.1, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + 0.1);
  }
}

export function playStep(sneak: boolean, under: boolean) {
  if (muted()) return;
  if (muted() || sample("step", 0.25, 0.35)) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(under ? 180 + Math.random() * 40 : 260 + Math.random() * 80, t);
  const v = sneak ? 0.03 : 0.06;
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + 0.08);
}

export function playGnaw() {
  if (muted()) return;
  if (muted() || sample("gnaw", 0.5, 0.5)) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  for (let i = 0; i < 2; i++) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sawtooth";
    const tt = t + i * 0.07;
    o.frequency.setValueAtTime(900 + Math.random() * 600, tt);
    o.frequency.exponentialRampToValueAtTime(200, tt + 0.06);
    g.gain.setValueAtTime(0.08, tt);
    g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.07);
    o.connect(g).connect(c.destination);
    o.start(tt); o.stop(tt + 0.08);
  }
}

export function playJump() {
  if (muted()) return;
  if (muted() || sample("jump", 0.4, 0.8)) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(300, t);
  o.frequency.exponentialRampToValueAtTime(620, t + 0.12);
  g.gain.setValueAtTime(0.1, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + 0.15);
}

export function playHurt() {
  if (muted()) return;
  if (muted() || sample("hurt", 0.6, 1.2)) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(420, t);
  o.frequency.exponentialRampToValueAtTime(90, t + 0.3);
  g.gain.setValueAtTime(0.22, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + 0.35);
}

export function playPickup() {
  if (muted()) return;
  if (muted() || sample("pickup", 0.5, 1.5)) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  [660, 880, 1320].forEach((f, i) => {
    const o = c!.createOscillator(); const g = c!.createGain();
    o.type = "sine"; const tt = t + i * 0.07;
    o.frequency.setValueAtTime(f, tt);
    g.gain.setValueAtTime(0.12, tt);
    g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.12);
    o.connect(g).connect(c!.destination);
    o.start(tt); o.stop(tt + 0.13);
  });
}

export function playQuest() {
  if (muted()) return;
  if (muted() || sample("quest", 0.5, 3)) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  [392, 523, 659, 784].forEach((f, i) => {
    const o = c!.createOscillator(); const g = c!.createGain();
    o.type = "triangle"; const tt = t + i * 0.1;
    o.frequency.setValueAtTime(f, tt);
    g.gain.setValueAtTime(0.12, tt);
    g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.2);
    o.connect(g).connect(c!.destination);
    o.start(tt); o.stop(tt + 0.22);
  });
}

export function playGrowl() {
  if (muted()) return;
  if (muted() || sample("growl", 0.6, 2)) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(95, t);
  o.frequency.linearRampToValueAtTime(70, t + 0.4);
  g.gain.setValueAtTime(0.18, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + 0.5);
}

export function playSplash() {
  if (muted()) return;
  if (muted() || sample("splash", 0.4, 1.2)) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const len = Math.floor(c.sampleRate * 0.45);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 0.9;
  f.frequency.setValueAtTime(1900, t);
  f.frequency.exponentialRampToValueAtTime(550, t + 0.4);
  const g = c.createGain(); g.gain.value = 0.14;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
}

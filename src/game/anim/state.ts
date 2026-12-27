// Состояние действий Пипа: разовые анимации, фазы рыбалки, брызги и искры.
import * as THREE from "three";
import { refs } from "../store";

export type ActKind =
  | "swim" | "bathe" | "rest" | "drink" | "eat" | "strike"
  | "pick" | "mine" | "cut" | "lift" | "putdown" | "carry" | "reach" | "cheer" | "net" | "swipe"
  | "fishIdle" | "fishCast" | "fishWait" | "fishBite" | "fishPull" | "fishWin" | "fishFail";

/** разовая анимация; lock — на это время крысёнок не ходит */
export const anim = { kind: null as ActKind | null, t: 0, dur: 0, lock: false, hit: null as null | { at: number; run: () => void } };

export function playAnim(kind: ActKind, dur: number, o: { face?: { x: number; z: number }; lock?: boolean; at?: number; hit?: () => void } = {}) {
  const p = refs.player;
  anim.kind = kind; anim.t = 0; anim.dur = dur; anim.lock = o.lock ?? true;
  anim.hit = o.hit ? { at: o.at ?? dur / 2, run: o.hit } : null;
  if (o.face) p.yaw = Math.atan2(o.face.x - p.x, o.face.z - p.z);
  if (anim.lock) p.vx = p.vz = p.speed = 0;
}

export const animLocked = () => anim.kind !== null && anim.lock;

export function tickAnim(dt: number) {
  if (!anim.kind) return;
  anim.t += dt;
  if (anim.hit && anim.t >= anim.hit.at) { const { run } = anim.hit; anim.hit = null; run(); }
  if (anim.t >= anim.dur) anim.kind = null;
}

export function resetAnim() { anim.kind = null; anim.hit = null; fishing.phase = "idle"; }

export type FishPhase = "idle" | "cast" | "wait" | "bite" | "pull" | "win" | "fail";
export const fishing = { phase: "idle" as FishPhase, t: 0, then: "idle" as FishPhase };
const FISH_DUR: Partial<Record<FishPhase, [number, FishPhase]>> = { cast: [0.8, "wait"], pull: [0.6, "idle"], win: [1.8, "idle"], fail: [1.3, "idle"] };

export function setFishPhase(phase: FishPhase, then?: FishPhase) {
  fishing.phase = phase;
  fishing.t = 0;
  fishing.then = then ?? FISH_DUR[phase]?.[1] ?? "idle";
}

export function tickFishing(dt: number) {
  fishing.t += dt;
  const d = FISH_DUR[fishing.phase];
  if (d && fishing.t >= d[0]) setFishPhase(fishing.then);
}

/** кончик удочки в мире — отсюда тянется леска */
export const rodTip = new THREE.Vector3();

// ── брызги, крошки камня, искорки ──
export interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; g: number; color: string }
export const sparks: Spark[] = [];

export function burst(x: number, y: number, z: number, color: string, count = 10, speed = 1.6, g = 7) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.283, v = speed * (0.3 + Math.random() * 0.7);
    sparks.push({ x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: speed * (0.4 + Math.random()), life: 0.5 + Math.random() * 0.4, g, color });
  }
  if (sparks.length > 160) sparks.splice(0, sparks.length - 160);
}

// Реальные записи голоса рассказчика (AAC): рисованный пролог и катсцена у лужи.
import { useGame } from "./store";
import dictorOne from "../voiceover/intro/dictorone.AAC?url";
import dictorTwo from "../voiceover/intro/dictortwo.AAC?url";
import dictorThree from "../voiceover/intro/dictorthree.AAC?url";
import dictorFour from "../voiceover/intro/dictorfour.AAC?url";
import dictorFive from "../voiceover/intro/dictorfive.AAC?url";
import slideOne from "../voiceover/prologue/slideone.AAC?url";
import slideTwo from "../voiceover/prologue/slidetwo.AAC?url";
import slideThree from "../voiceover/prologue/slidethree.AAC?url";
import slideFour from "../voiceover/prologue/slidefour.AAC?url";

/** Реплики рассказчика в INTRO (cine.ts) по порядку — индексы 0, 1, 4, 6, 8 */
export const INTRO_VOICE: Record<number, string> = {
  0: dictorOne,
  1: dictorTwo,
  4: dictorThree,
  6: dictorFour,
  8: dictorFive,
};

/** Нарисованные слайды пролога (Tale.tsx): записи есть для первых четырёх */
export const PROLOGUE_VOICE: (string | undefined)[] = [slideOne, slideTwo, slideThree, slideFour];

const cache: Record<string, HTMLAudioElement> = {};
let current: HTMLAudioElement | null = null;
let playSeq = 0;

function muted() {
  try { return useGame.getState().muted; } catch { return false; }
}

export function stopVoice() {
  playSeq++;
  if (!current) return;
  try { current.pause(); current.currentTime = 0; } catch { /* ignore */ }
  current = null;
}

export function playVoice(src: string) {
  stopVoice();
  if (typeof Audio === "undefined" || muted()) return;
  let a = cache[src];
  if (!a) a = cache[src] = new Audio(src);
  try { a.currentTime = 0; } catch { /* ignore */ }
  current = a;
  const seq = ++playSeq;
  a.play().catch(() => { if (seq === playSeq && current === a) current = null; });
}

export function voicePlaying() {
  return !!current && !current.paused && !current.ended;
}

// Позы действий. Координаты — в пространстве модели: y вверх, z вперёд, +x — левая сторона крысёнка.
// Руки задаются относительно груди, ступни — относительно пола под крысёнком.
import type { ActKind } from "./state";

export interface Pose {
  // веса: корпус, левая и правая передние лапы, задние лапы (0 — идёт обычная анимация)
  body: number; lw: number; rw: number; legs: number;
  lean: number; // добавочный наклон спины поверх ходьбы
  hipY: number; hipZ: number; hips: number; spine: number; chest: number; twist: number;
  head: number; headYaw: number; jaw: number; eyes: number;
  lx: number; ly: number; lz: number; rx: number; ry: number; rz: number;
  flx: number; fly: number; flz: number; frx: number; fry: number; frz: number;
  tool: number; // наклон предмета в правой лапе: 0 — вверх, π/2 — вперёд
}

export const WEIGHTS = ["body", "lw", "rw", "legs", "lean"] as const;

export const neutralPose = (): Pose => ({
  body: 0, lw: 0, rw: 0, legs: 0, lean: 0,
  hipY: 0.41, hipZ: -0.04, hips: 0.05, spine: 0.03, chest: 0.02, twist: 0,
  head: 0, headYaw: 0, jaw: 0, eyes: 1,
  lx: 0.12, ly: -0.22, lz: 0.19, rx: -0.12, ry: -0.22, rz: 0.19,
  flx: 0.17, fly: 0.085, flz: -0.07, frx: -0.17, fry: 0.085, frz: -0.07,
  tool: 0,
});

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ss = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

function hands(p: Pose, l: [number, number, number], r: [number, number, number]) {
  [p.lx, p.ly, p.lz] = l; [p.rx, p.ry, p.rz] = r;
  p.lw = p.rw = 1;
}
/** сидит на краю мостков, задние лапы свесил над водой и болтает ими */
function dangle(p: Pose, t: number, swing = 1) {
  sit(p);
  p.hipY = 0.22;
  p.fly = -0.13 + Math.sin(t * 2.1) * 0.035 * swing; p.fry = -0.13 - Math.sin(t * 2.1) * 0.035 * swing;
  p.flz = 0.31 + Math.sin(t * 2.1) * 0.05 * swing; p.frz = 0.31 - Math.sin(t * 2.1) * 0.05 * swing;
}
/** сидит на полу, лапы вытянуты вперёд */
function sit(p: Pose) {
  p.body = p.legs = 1;
  p.hipY = 0.19; p.hipZ = -0.08; p.hips = -0.12; p.spine = 0.1; p.chest = 0.1;
  p.flx = 0.21; p.fly = p.fry = 0.06; p.flz = p.frz = 0.3; p.frx = -0.21;
}
function squat(p: Pose, depth: number, lean: number) {
  p.body = p.legs = 1;
  p.hipY = 0.41 - 0.19 * depth; p.hipZ = -0.05 - 0.07 * depth;
  p.hips = 0.05 + lean * 0.55 * depth; p.spine = 0.03 + lean * 0.3 * depth; p.chest = 0.02 + lean * 0.15 * depth;
  p.flx = 0.18; p.frx = -0.18; p.flz = p.frz = 0.02; p.fly = p.fry = 0.085;
}

/** где находится ящик во время подъёма: 0 — на полу, 1 — за спиной */
export const liftPhase = (k: number) => ({ grab: ss(k, 0, 0.3), up: ss(k, 0.35, 0.62), back: ss(k, 0.62, 0.9) });

export function actionPose(kind: ActKind, t: number, k: number, speed: number, tilt: number): Pose {
  const p = neutralPose();
  switch (kind) {
    case "swim": {
      // корпус наклоняет группа модели (tilt), здесь — гребки, толчки задними и поднятая голова
      const go = clamp(speed / 2);
      const u = t * mix(3, 8, go);
      const stroke = (ph: number, m: number): [number, number, number] => [
        m * mix(0.27 + Math.sin(u + ph) * 0.07, 0.17 + Math.max(0, -Math.sin(u + ph)) * 0.12, go),
        mix(-0.06 + Math.cos(u + ph) * 0.05, 0.09 + Math.cos(u + ph) * 0.22, go),
        mix(0.22 + Math.cos(u + ph) * 0.07, 0.19 + Math.sin(u + ph) * 0.14, go),
      ];
      hands(p, stroke(0, 1), stroke(Math.PI, -1));
      p.body = p.legs = 1;
      p.hips = 0.02; p.spine = -0.06; p.chest = -0.08;
      p.twist = Math.sin(u) * 0.14 * go;
      const kick = Math.sin(u * 1.3) * mix(0.08, 0.17, go);
      p.flx = 0.2; p.frx = -0.2; p.fly = 0.04 + Math.max(0, kick) * 0.4; p.fry = 0.04 + Math.max(0, -kick) * 0.4;
      p.flz = -0.1 + kick; p.frz = -0.1 - kick;
      p.head = -tilt * 0.82;
      break;
    }
    case "bathe": {
      const c = t % 4.4;
      sit(p);
      const splash = ss(c, 2.1, 2.4) * (1 - ss(c, 3.2, 3.4)), shake = ss(c, 3.4, 3.5) * (1 - ss(c, 4.0, 4.2));
      const w = Math.sin(t * 9);
      hands(p,
        [mix(0.36, 0.07, splash), mix(-0.14, 0.14 + Math.max(0, w) * 0.1, splash), mix(0.04, 0.27, splash)],
        [mix(-0.36, -0.07, splash), mix(-0.14, 0.14 + Math.max(0, -w) * 0.1, splash), mix(0.04, 0.27, splash)]);
      p.hips = -0.28; p.spine = 0.02 + splash * 0.2; p.chest = splash * 0.15;
      p.head = mix(-0.38 + Math.sin(t * 1.3) * 0.05, 0.25, splash);
      p.headYaw = shake * Math.sin(t * 28) * 0.55; p.twist = shake * Math.sin(t * 24) * 0.22;
      p.eyes = c < 2.1 ? 0.12 : 0.25;
      p.jaw = c < 1 ? 0.06 : 0;
      break;
    }
    case "rest": {
      sit(p);
      const rub = Math.sin(t * 10) * 0.028 * ss(t % 3, 0.2, 0.5) * (1 - ss(t % 3, 1.8, 2.1));
      hands(p, [0.075 + rub, rub, 0.36], [-0.075 - rub, -rub, 0.36]);
      p.spine = 0.16 + Math.sin(t * 1.5) * 0.025; p.chest = 0.14;
      p.head = 0.1 + Math.sin(t * 0.8) * 0.06; p.headYaw = Math.sin(t * 0.45) * 0.2;
      p.eyes = t % 3.4 > 2.4 ? 0.15 : 0.55;
      break;
    }
    case "drink": {
      squat(p, 1, 1.15);
      const c = (t % 0.95) / 0.95, up = ss(c, 0.2, 0.5) * (1 - ss(c, 0.75, 0.98));
      const y = mix(-0.29, -0.03, up), z = mix(0.3, 0.3, up);
      hands(p, [mix(0.07, 0.035, up), y, z], [mix(-0.07, -0.035, up), y, z]);
      p.head = mix(0.55, 0.2, up);
      p.jaw = up > 0.8 ? 0.1 + Math.abs(Math.sin(t * 20)) * 0.2 : 0;
      p.eyes = up > 0.8 ? 0.2 : 1;
      break;
    }
    case "eat": {
      sit(p);
      p.hips = 0; p.spine = 0.12;
      const nib = Math.sin(t * 17);
      hands(p, [0.045, 0.14 + nib * 0.012, 0.29], [-0.045, 0.14 + nib * 0.012, 0.29]);
      p.head = 0.18 + nib * 0.05; p.jaw = 0.08 + Math.abs(nib) * 0.25; p.eyes = 0.35;
      break;
    }
    case "strike": {
      const s = Math.sin(t * 16);
      hands(p, [0.05, 0, 0.3], [-0.05 - s * 0.05, -0.02 + s * 0.04, 0.3]);
      p.head = 0.25;
      break;
    }
    case "pick": {
      const bend = Math.sin(Math.PI * clamp(k));
      squat(p, bend, 1.3);
      hands(p, [0.19, -0.2, 0.16], [mix(-0.1, -0.05, bend), mix(k > 0.5 ? 0.04 : -0.2, -0.3, bend), mix(0.24, 0.31, bend)]);
      p.head = bend * 0.45;
      break;
    }
    case "mine": {
      const raise = ss(k, 0, 0.42) * (1 - ss(k, 0.45, 0.6)), hit = ss(k, 0.45, 0.6) * (1 - ss(k, 0.75, 1));
      squat(p, 0.25 + hit * 0.45, 0.9);
      p.spine += -raise * 0.3; p.chest += -raise * 0.2;
      p.flz = 0.1; p.frz = -0.16;
      const y = mix(mix(-0.04, 0.3, raise), -0.13, hit), z = mix(mix(0.3, 0.02, raise), 0.34, hit);
      hands(p, [0.05, y - 0.04, z], [-0.05, y, z]);
      p.tool = mix(mix(0.8, -0.9, raise), 2.15, hit);
      p.head = hit * 0.35 - raise * 0.15; p.jaw = hit * 0.2; p.eyes = hit > 0.7 ? 0.3 : 1;
      break;
    }
    case "cut": {
      const down = ss(k, 0, 0.25) * (1 - ss(k, 0.8, 1)), saw = Math.sin(t * 24) * 0.055;
      squat(p, down, 1.1);
      hands(p, [0.1, -0.25, 0.27], [-0.04 + saw, -0.27, 0.27 + saw * 0.5]);
      p.tool = 2.4 + saw * 2;
      p.head = 0.45 * down;
      break;
    }
    case "lift":
    case "putdown": {
      const q = kind === "lift" ? k : 1 - k;
      const { grab, up, back } = liftPhase(q);
      squat(p, grab * (1 - up), 1.25);
      p.spine += back * 0.2; p.lean = 0;
      const y = mix(mix(-0.24, 0.3, up), -0.02, back), z = mix(mix(0.33, 0.1, up), 0.17, back), x = mix(mix(0.2, 0.22, up), 0.11, back);
      hands(p, [x, y, z], [-x, y, z]);
      p.head = mix(0.4, -0.1, up);
      p.jaw = up * (1 - back) * 0.25; p.eyes = up > 0.2 && back < 0.5 ? 0.35 : 1;
      break;
    }
    case "carry": {
      // лапы держат лямки, спина согнута под грузом; задние лапы шагают как обычно
      hands(p, [0.11, -0.01, 0.17], [-0.11, -0.01, 0.17]);
      p.lean = 0.3 + (speed > 0.2 ? Math.sin(t * 9) * 0.04 : Math.sin(t * 2.2) * 0.015);
      break;
    }
    case "reach": {
      const u = Math.sin(Math.PI * clamp(k));
      p.lw = 0; p.rw = 1;
      p.rx = -0.1; p.ry = mix(-0.22, 0.26, u); p.rz = mix(0.19, 0.26, u);
      p.lean = 0.08 * u; p.head = -0.35 * u;
      break;
    }
    case "cheer": {
      const hop = Math.abs(Math.sin(t * 9));
      hands(p, [0.27, 0.27 + hop * 0.04, 0.05], [-0.27, 0.27 + hop * 0.04, 0.05]);
      p.body = 1; p.hipY = 0.41 + hop * 0.07; p.spine = -0.08; p.chest = -0.12;
      p.head = -0.25; p.jaw = 0.3; p.eyes = 0.3;
      break;
    }
    case "net": {
      p.rw = 1; p.rx = -0.23; p.ry = -0.06; p.rz = 0.22;
      p.tool = 0.45 + Math.sin(t * 3) * 0.06;
      break;
    }
    case "swipe": {
      const back = ss(k, 0, 0.3) * (1 - ss(k, 0.3, 0.55)), swing = ss(k, 0.3, 0.55) * (1 - ss(k, 0.8, 1));
      p.lw = 1; p.rw = 1; p.body = 0.8;
      p.lx = 0.26; p.ly = 0.02; p.lz = 0.14;
      p.rx = mix(mix(-0.23, -0.24, back), 0.02, swing); p.ry = mix(mix(-0.06, 0.27, back), -0.02, swing); p.rz = mix(mix(0.22, -0.04, back), 0.36, swing);
      p.tool = mix(mix(0.45, -1.0, back), 2.1, swing);
      p.twist = back * -0.5 + swing * 0.45;
      p.hipY = 0.41 + Math.sin(Math.PI * clamp(k)) * 0.1; p.spine = swing * 0.3; p.head = -back * 0.3;
      p.jaw = swing * 0.3;
      break;
    }
    case "fishIdle":
    case "fishCast":
    case "fishWait":
    case "fishBite":
    case "fishPull": {
      let x = 0.05, y = -0.1, z = 0.27, tool = 0.9;
      if (kind === "fishCast") {
        const back = ss(t, 0, 0.3) * (1 - ss(t, 0.35, 0.55)), fwd = ss(t, 0.35, 0.55);
        y = mix(mix(-0.1, 0.2, back), -0.06, fwd); z = mix(mix(0.27, 0.06, back), 0.34, fwd);
        tool = mix(mix(0.9, -0.85, back), 1.25, fwd);
        p.body = p.legs = 0; p.twist = back * -0.35; p.head = -back * 0.2;
      } else if (kind === "fishWait") {
        dangle(p, t);
        y += Math.sin(t * 1.8) * 0.012;
        p.headYaw = Math.sin(t * 0.6) * 0.15; p.head = 0.12; p.eyes = t % 5 > 4.2 ? 0.15 : 1;
      } else if (kind === "fishBite") {
        dangle(p, t, 0);
        const j = Math.sin(t * 22);
        y += j * 0.025; tool = 1.3 + j * 0.14;
        p.spine = 0.28; p.head = 0.2; p.eyes = 1.3; p.jaw = 0.18;
      } else if (kind === "fishPull") {
        const u = ss(t, 0, 0.25);
        y = mix(-0.1, 0.06, u); z = mix(0.27, 0.18, u); tool = mix(1.2, -0.25, u);
        squat(p, 0.3, -0.7);
        p.flz = 0.14; p.frz = -0.14; p.jaw = 0.25; p.eyes = 0.35;
      } else {
        p.head = 0.1;
      }
      hands(p, [x, y - 0.07, z - 0.03], [-x, y, z]);
      p.tool = tool;
      break;
    }
    case "fishWin": {
      const hop = Math.abs(Math.sin(t * 8)), u = ss(t, 0, 0.3);
      hands(p, [0.14, mix(-0.1, 0.3, u), 0.16], [-0.22, -0.08, 0.22]);
      p.body = 1; p.hipY = 0.41 + hop * 0.06; p.chest = -0.14; p.spine = -0.06;
      p.tool = 0.15; p.head = -0.3; p.jaw = 0.3; p.eyes = 0.3;
      break;
    }
    case "fishFail": {
      const u = ss(t, 0, 0.4);
      hands(p, [0.17, -0.25, 0.14], [-0.17, -0.24, 0.18]);
      p.body = 1; p.hipY = 0.38; p.hips = 0.2; p.spine = 0.22 * u; p.chest = 0.16 * u;
      p.head = 0.55 * u; p.headYaw = Math.sin(t * 7) * 0.2; p.eyes = 0.5;
      p.tool = 2.0;
      break;
    }
  }
  return p;
}

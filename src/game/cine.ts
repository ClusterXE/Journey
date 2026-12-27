// Режиссура: расстановка собеседников, камера диалога, сценарий пролога.
import * as THREE from "three";
import { refs, type DialogueState } from "./store";
import { groundHeight, NPC_SPOTS, PUDDLE, ROCKS, TREES, LOGS, STUMP } from "./world";
import { caveFloor as burrowFloor, caveWalkable, caveSdf } from "./cave";
import { cameraBlocked } from "./collision";
import type { Emote } from "./models/ratRig";

/** dist — расстояние между собеседниками, head — высота морды собеседника */
const ACTORS: Record<string, { dist: number; head: number }> = {
  villager: { dist: 1.9, head: 0.8 },
  elder: { dist: 2.2, head: 1.02 },
  mila: { dist: 2.0, head: 0.85 },
  frog: { dist: 2.3, head: 0.65 },
  sparrow: { dist: 2.2, head: 1.43 },
  beetle: { dist: 1.8, head: 0.38 },
  squirrel: { dist: 2.3, head: 0.98 },
  hedgehog: { dist: 2.2, head: 0.55 },
  snail: { dist: 2.0, head: 0.85 },
};

export const stage = {
  key: null as string | null,
  hx: 0, hz: 0, nx: 0, nz: 0,
  side: 1,
  lineKey: -1,
  lineT: 0,
  look: new THREE.Vector3(),
};

function blocked(x: number, z: number, under: boolean, pad: number) {
  if (under) return !caveWalkable(x, z, 0.3);
  return (
    TREES.some((t) => Math.hypot(x - t.x, z - t.z) < 1.1 * t.s + pad) ||
    ROCKS.some((r) => Math.hypot(x - r.x, z - r.z) < 0.9 * r.s + pad) ||
    LOGS.some((l) => Math.hypot(x - l.x, z - l.z) < l.len / 2) ||
    Math.hypot(x - STUMP.x, z - STUMP.z) < STUMP.r + pad
  );
}

/** Выбирает место для крысёнка напротив собеседника и свободную сторону для камеры */
export function beginStage(npcId: string) {
  const p = refs.player;
  stage.key = npcId;
  stage.lineKey = -1;
  if (npcId === "cine") {
    // у кат-сцены нет собеседника: Пип остаётся там, где стоит, «смотрит» перед собой
    stage.hx = p.x; stage.hz = p.z;
    stage.nx = p.x + Math.sin(p.yaw) * 3; stage.nz = p.z + Math.cos(p.yaw) * 3;
    p.vx = p.vz = p.speed = 0;
    return;
  }
  if (npcId === "peak") {
    stage.hx = p.x; stage.hz = p.z; stage.nx = p.x; stage.nz = p.z - 3;
    return;
  }
  const n = NPC_SPOTS[npcId as keyof typeof NPC_SPOTS];
  const { dist } = ACTORS[npcId] ?? ACTORS.villager;
  const base = Math.atan2(p.x - n.x, p.z - n.z);
  stage.nx = n.x; stage.nz = n.z;
  let best = { score: -1e9, hx: p.x, hz: p.z, side: 1 };
  for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, Math.PI]) {
    const a = base + off;
    const hx = n.x + Math.sin(a) * dist, hz = n.z + Math.cos(a) * dist;
    if (blocked(hx, hz, p.underground, 0.45)) continue;
    const ux = -Math.sin(a), uz = -Math.cos(a);
    for (const side of [1, -1]) {
      const wx = -uz * side, wz = ux * side;
      const mx = (hx + n.x) / 2, mz = (hz + n.z) / 2;
      const cams = [
        [mx + wx * 3.3, mz + wz * 3.3],
        [hx - ux * 1.1 + wx * 1.1, hz - uz * 1.1 + wz * 1.1],
        [n.x + ux * 1.1 + wx * 1.1, n.z + uz * 1.1 + wz * 1.1],
        [mx + wx * 1.7, mz + wz * 1.7],
      ];
      const bad = cams.filter(([x, z]) => blocked(x, z, p.underground, 0.3)).length;
      const score = -bad * 10 - Math.abs(off) + (side === 1 ? 0.01 : 0);
      if (score > best.score) best = { score, hx, hz, side };
    }
  }
  stage.hx = best.hx; stage.hz = best.hz; stage.side = best.side;
}

const camPos = new THREE.Vector3();
const look = new THREE.Vector3();

/** доля луча «Пип → камера», свободная от стен, камней, стволов и рельефа */
function clearFraction(from: THREE.Vector3, to: THREE.Vector3, under: boolean) {
  const N = 24;
  for (let i = 2; i <= N; i++) {
    const u = i / N;
    const x = from.x + (to.x - from.x) * u, y = from.y + (to.y - from.y) * u, z = from.z + (to.z - from.z) * u;
    if (under ? caveSdf(x, y, z) > -0.3 : cameraBlocked(x, y, z)) return (i - 1) / N;
  }
  return 1;
}

/** планы кат-сцены: угол от взгляда Пипа, дистанция, высота */
const CINE_SHOTS = [[2.4, 5.5, 2.6], [0.5, 2.2, 1.1], [-1.5, 3.4, 1.6], [3.1, 5.5, 3.2]];
let cineAngle = 0;

function cineShot(index: number, angle: number, sway: number, out: THREE.Vector3) {
  const p = refs.player;
  const [, dist, up] = CINE_SHOTS[index % 4];
  return out.set(p.x + Math.sin(angle + sway) * dist, p.y + up, p.z + Math.cos(angle + sway) * dist);
}

export function dialogueCamera(camera: THREE.PerspectiveCamera, dlg: DialogueState, dt: number) {
  const p = refs.player;
  const first = stage.lineKey === -1;
  const newLine = stage.lineKey !== dlg.index;
  if (stage.lineKey !== dlg.index) { stage.lineKey = dlg.index; stage.lineT = 0; }
  stage.lineT += dt;
  const speakingHero = dlg.lines[dlg.index]?.speaker === "hero";
  const heroY = p.y + (dlg.npcId === "beetle" ? 0.82 : 1.02);
  const push = Math.min(1, stage.lineT / 6) * 0.09; // медленный наезд

  if (dlg.npcId === "cine") {
    // свой план на каждую реплику; камера лишь покачивается — сколько бы ни ждали, в стену не уедет
    look.set(p.x, p.y + 0.6, p.z);
    if (newLine) {
      // ищем ракурс, с которого Пипа ничего не заслоняет
      const base = p.yaw + CINE_SHOTS[dlg.index % 4][0];
      let best = -1e9;
      for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
        let open = 1;
        for (const sway of [-0.2, 0, 0.2]) open = Math.min(open, clearFraction(look, cineShot(dlg.index, base + off, sway, camPos), p.underground));
        const score = open * 10 - Math.abs(off) * 0.4;
        if (score > best) { best = score; cineAngle = base + off; }
      }
    }
    cineShot(dlg.index, cineAngle, Math.sin(stage.lineT * 0.22) * 0.18, camPos);
    const open = clearFraction(look, camPos, p.underground);
    if (open < 1) {
      // тесно: подъезжаем ближе и чуть приподнимаемся
      camPos.lerpVectors(look, camPos, Math.max(0.2, open));
      const lifted = camPos.y + (1 - open) * 0.7;
      if (!(p.underground ? caveSdf(camPos.x, lifted, camPos.z) > -0.3 : cameraBlocked(camPos.x, lifted, camPos.z))) camPos.y = lifted;
    }
    if (p.z < -55 && dlg.index % 4 === 3) look.set(0, 25, -230);
  } else if (dlg.npcId === "peak") {
    if (speakingHero) {
      camPos.set(p.x + 1.3, p.y + 1.25, p.z - 2.2);
      look.set(p.x, p.y + 0.55, p.z);
    } else {
      camPos.set(p.x + 1.1, p.y + 2.3, p.z + 3.2);
      look.set(0, p.y - 9, -165);
    }
  } else {
    const info = (ACTORS[dlg.npcId] ?? ACTORS.villager);
    const ny = (p.underground ? burrowFloor(stage.nx, stage.nz) : groundHeight(stage.nx, stage.nz)) + info.head;
    let ux = stage.nx - stage.hx, uz = stage.nz - stage.hz;
    const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
    const wx = -uz * stage.side, wz = ux * stage.side;
    const mx = (stage.hx + stage.nx) / 2, mz = (stage.hz + stage.nz) / 2;
    const midY = (heroY + ny) / 2;
    if (dlg.index === 0 || dlg.index % 4 === 3) {
      // общий план в профиль
      const far = 3.3 + Math.abs(ny - heroY) * 1.2; // на склоне отходим дальше
      camPos.set(mx + wx * far, midY + 0.55, mz + wz * far);
      look.set(mx, midY - 0.55, mz);
    } else {
      // «восьмёрка»: через плечо слушателя на говорящего
      const lx = speakingHero ? stage.nx + ux * 1.05 : stage.hx - ux * 1.05;
      const lz = speakingHero ? stage.nz + uz * 1.05 : stage.hz - uz * 1.05;
      camPos.set(lx + wx * 1.05, Math.max(heroY, ny) + 0.35, lz + wz * 1.05);
      const sx = speakingHero ? stage.hx : stage.nx;
      const sz = speakingHero ? stage.hz : stage.nz;
      const back = speakingHero ? 1 : -1;
      look.set(sx + ux * 0.3 * back, (speakingHero ? heroY : ny) - 0.36, sz + uz * 0.3 * back);
    }
    camPos.lerp(look, push);
  }

  const floor = (p.underground ? burrowFloor(camPos.x, camPos.z) : groundHeight(camPos.x, camPos.z)) + 0.35;
  camPos.y = Math.max(camPos.y, floor);
  if (p.underground) {
    // камеру не выносим за стены грота
    for (let i = 0; i < 10 && caveSdf(camPos.x, camPos.y, camPos.z) > -0.25; i++) {
      camPos.x += (look.x - camPos.x) * 0.15;
      camPos.z += (look.z - camPos.z) * 0.15;
      camPos.y += (floor + 0.9 - camPos.y) * 0.15;
    }
  }

  if (first) { camera.getWorldDirection(stage.look).multiplyScalar(4).add(camera.position); }
  // в кат-сцене — монтажная склейка: плавный перелёт прошивал бы скалы насквозь
  const cut = dlg.npcId === "cine" && newLine;
  if (cut) stage.look.copy(look);
  const k = cut ? 1 : 1 - Math.exp(-4.2 * dt);
  camera.position.lerp(camPos, k);
  stage.look.lerp(look, 1 - Math.exp(-5.5 * dt));
  camera.lookAt(stage.look);
  setFov(camera, 46, dt);
}

export function setFov(camera: THREE.PerspectiveCamera, fov: number, dt: number) {
  if (Math.abs(camera.fov - fov) < 0.05) return;
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-4 * dt));
  camera.updateProjectionMatrix();
}

// ── Пролог: «Отражение» ──
export interface Shot {
  dur: number;
  text?: string;
  who?: string;
  emote: Emote;
  crouch: number;
  /** смещения камеры и точки взгляда относительно центра лужи: от → до */
  cam: [number[], number[]];
  look: [number[], number[]];
  ripple: number;
}

/** где крысёнок стоит во время умывания (смещение от центра лужи по +z) */
/** лужа пролога — в Грибном гроте */
export const GROTTO = { x: 11, z: 15 };
export const WASH_Z = PUDDLE.r + 0.02;

export const INTRO: Shot[] = [
  { dur: 5.5, text: "В то утро внук старого Мыха проснулся раньше грибов. Ему опять снилась гора.", who: "Рассказчик", emote: "idle", crouch: 0, ripple: 0.25, cam: [[6, 4.6, 7.5], [3.4, 2.1, 4]], look: [[0, 0.4, 1], [0, 0.6, 1.6]] },
  { dur: 6.2, text: "Он пошёл к луже в гроте — умыться и сделать вид, что ничего не снилось.", who: "Рассказчик", emote: "wash", crouch: 1, ripple: 1, cam: [[2.7, 0.95, 1.1], [2.1, 0.85, 0.7]], look: [[0, 0.5, 1.45], [0, 0.55, 1.4]] },
  { dur: 6, text: "Умылся. Вода ледяная. Значит, я не сплю… наверное.", emote: "wash", crouch: 1, ripple: 0.8, cam: [[-1.5, 0.95, 0.2], [-1.25, 0.95, 0.5]], look: [[0, 0.6, 1.5], [0, 0.65, 1.5]] },
  { dur: 7, text: "Кто это там, в луже? Уши мои. Усы мои. А взгляд… какой-то чужой.", emote: "reflect", crouch: 0.8, ripple: 0.06, cam: [[0.6, 1.75, -2.9], [0.35, 1.5, -2.45]], look: [[0, 0.12, 0.7], [0, 0.12, 0.75]] },
  { dur: 7.2, text: "Эй, Пип. Отец твой тоже подолгу смотрел в эту лужу.", who: "Рассказчик", emote: "shrug", crouch: 0.25, ripple: 0.05, cam: [[-2.6, 1.3, 2.6], [-2.2, 1.2, 1.2]], look: [[0, 0.3, 1.35], [0, 0.35, 1.4]] },
  { dur: 7.5, text: "Ты кто? …Ладно. И что он там высмотрел?", emote: "sad", crouch: 0.55, ripple: 0.05, cam: [[0.95, 2.3, 2.9], [0.6, 1.9, 2.55]], look: [[0, 0, 0.6], [0, 0, 0.75]] },
  { dur: 7.2, text: "То же, что и ты: вопрос. Ответа лужи не дают.", who: "Рассказчик", emote: "think", crouch: 0.3, ripple: 0.08, cam: [[1.1, 1.05, 0], [0.7, 1.05, 0.25]], look: [[0, 0.58, 1.6], [0, 0.62, 1.6]] },
  { dur: 7.5, text: "Дед говорит: мышиное дело — прятаться. Но всю жизнь… ради чего?", emote: "explain", crouch: 0.1, ripple: 0.12, cam: [[2.6, 0.55, -0.4], [2.2, 0.6, 0.6]], look: [[0, 0.42, 1.55], [0, 0.48, 1.55]] },
  { dur: 9, text: "Тогда скажи вслух, что тебе снится.", who: "Рассказчик", emote: "lookFar", crouch: 0, ripple: 0.1, cam: [[1.2, 1.4, 4.5], [2.5, 3, 3]], look: [[0, 1, 1], [0, 2.5, -3]] },
  { dur: 5.8, text: "Гора, а за ней — тысяча тёплых огней. Решено, иду к деду!", emote: "determined", crouch: 0, ripple: 0.1, cam: [[0.9, 0.7, -0.5], [0.7, 0.75, -0.1]], look: [[0, 0.6, 1.7], [0, 0.65, 1.7]] },
];

// Крысиный/мышиный риг: скелет, скиннинг, IK лап, процедурные анимации, физика хвоста.
import * as THREE from "three";
import { addFur, addSkinned, attach, buildSkeleton, buildSkinGeometry, furLayers, type BoneDef, type Paint, type Prim, type Rig, type V3 } from "./sdf";
import { actionPose, neutralPose, WEIGHTS, type Pose } from "../anim/poses";
import type { ActKind } from "../anim/state";

export type Emote =
  | "idle" | "explain" | "wave" | "point" | "excited" | "think" | "fear" | "sad"
  | "shrug" | "determined" | "nod" | "laugh" | "wash" | "reflect" | "lookFar";

export interface RatPalette {
  fur: string; dark: string; belly: string; skin: string; inner: string;
}

export const PALETTES: Record<"hero" | "elder" | "mila", RatPalette> = {
  hero: { fur: "#7d6151", dark: "#59443a", belly: "#e3cdb4", skin: "#dd9a94", inner: "#e8a5a5" },
  elder: { fur: "#8d8c93", dark: "#6c6b74", belly: "#d9d5cc", skin: "#c99a98", inner: "#d2a0a2" },
  mila: { fur: "#c0915f", dark: "#9a6f47", belly: "#f4e4cc", skin: "#eda9a6", inner: "#f3b4b8" },
};

export interface RatInput {
  speed: number;
  sprint: boolean;
  sneak: boolean;
  grounded: boolean;
  vy: number;
  gnaw: boolean;
  bite: number; // 0..1
  scared: boolean;
  emote: Emote;
  talking: boolean;
  lookYaw: number;
  crouch: number; // 0..1 присесть (катсцена, разговор с жуком)
  old: number; // 0..1 сутулость
  floorY: number; // мировая высота пола — для хвоста
  tuck?: number; // 0..1 группировка в сальто и перекате
  climb?: number; // 1 — висит на стене
  climbPhase?: number; // цикл перехватов лапами
  act?: ActKind | null; // действие: плавание, рыбалка, добыча…
  actT?: number; // секунды с начала действия
  actK?: number; // 0..1 прогресс разового действия
  tilt?: number; // наклон всей модели (нужен, чтобы держать голову над водой)
}

export const defaultInput = (): RatInput => ({
  speed: 0, sprint: false, sneak: false, grounded: true, vy: 0, gnaw: false, bite: 0,
  scared: false, emote: "idle", talking: false, lookYaw: 0, crouch: 0, old: 0, floorY: 0,
});

const TAIL_N = 14;
const TAIL_SEG = 0.095;
const TAIL_BASE: V3 = [0, 0.37, -0.19];

const sides = [["L", 1], ["R", -1]] as const;

function boneDefs(): BoneDef[] {
  const b: BoneDef[] = [
    { name: "hips", pos: [0, 0.42, -0.04] },
    { name: "spine", parent: "hips", pos: [0, 0.57, -0.02] },
    { name: "chest", parent: "spine", pos: [0, 0.73, 0.0] },
    { name: "neck", parent: "chest", pos: [0, 0.87, 0.03] },
    { name: "head", parent: "neck", pos: [0, 0.97, 0.06] },
    { name: "jaw", parent: "head", pos: [0, 0.945, 0.15] },
  ];
  for (const [s, m] of sides) {
    b.push(
      { name: "ear" + s, parent: "head", pos: [m * 0.12, 1.11, 0.02] },
      { name: "thigh" + s, parent: "hips", pos: [m * 0.14, 0.4, -0.04] },
      { name: "shin" + s, parent: "thigh" + s, pos: [m * 0.19, 0.26, 0.13] },
      { name: "foot" + s, parent: "shin" + s, pos: [m * 0.17, 0.085, -0.07] },
      { name: "arm" + s, parent: "chest", pos: [m * 0.15, 0.77, 0.03] },
      { name: "fore" + s, parent: "arm" + s, pos: [m * 0.31, 0.65, -0.01] },
      { name: "hand" + s, parent: "fore" + s, pos: [m * 0.33, 0.5, 0.14] },
    );
  }
  return b;
}

function prims(p: RatPalette, b: Record<string, V3>): Prim[] {
  const out: Prim[] = [
    { bone: "hips", a: [0, 0.43, -0.05], r: 0.2, r3: [0.2, 0.19, 0.2], color: p.fur },
    { bone: "spine", a: [0, 0.56, -0.01], r: 0.17, r3: [0.175, 0.17, 0.165], color: p.fur },
    { bone: "chest", a: [0, 0.71, 0.01], r: 0.16, r3: [0.165, 0.16, 0.14], color: p.fur },
    { bone: "neck", a: [0, 0.8, 0.02], b: [0, 0.96, 0.07], r: 0.115, r2: 0.12, color: p.fur },
    { bone: "head", a: [0, 1.02, 0.07], r: 0.17, r3: [0.17, 0.155, 0.165], color: p.fur },
    { bone: "head", a: [0, 1.0, 0.15], b: [0, 0.985, 0.33], r: 0.11, r2: 0.043, color: p.fur, fur: 0.55 },
    { bone: "head", a: [0.075, 0.965, 0.14], r: 0.085, color: p.fur },
    { bone: "head", a: [-0.075, 0.965, 0.14], r: 0.085, color: p.fur },
  ];
  for (const [s, m] of sides) {
    out.push(
      { bone: "thigh" + s, a: b["thigh" + s], b: b["shin" + s], r: 0.11, r2: 0.058, color: p.fur },
      { bone: "shin" + s, a: b["shin" + s], b: b["foot" + s], r: 0.056, r2: 0.033, color: p.dark, fur: 0.5 },
      { bone: "foot" + s, a: b["foot" + s], b: [m * 0.175, 0.035, 0.11], r: 0.034, r2: 0.03, color: p.skin, fur: 0 },
      { bone: "arm" + s, a: b["arm" + s], b: b["fore" + s], r: 0.064, r2: 0.043, color: p.fur },
      { bone: "fore" + s, a: b["fore" + s], b: b["hand" + s], r: 0.043, r2: 0.028, color: p.dark, fur: 0.4 },
      { bone: "hand" + s, a: b["hand" + s], r: 0.038, r3: [0.036, 0.028, 0.044], color: p.skin, fur: 0 },
    );
  }
  return out;
}

const paints = (p: RatPalette): Paint[] => [
  { c: [0, 0.62, 0.15], r: [0.13, 0.27, 0.11], color: p.belly, soft: 0.45 },
  { c: [0, 0.93, 0.22], r: [0.11, 0.065, 0.15], color: p.belly, soft: 0.5 },
  { c: [0, 0.98, -0.2], r: [0.2, 0.3, 0.14], color: p.dark, soft: 0.6 },
  { c: [0, 1.17, 0.07], r: [0.08, 0.06, 0.2], color: p.dark, soft: 0.6 },
];

function solid(color: string, roughness = 0.6, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export interface RatRig {
  rig: Rig;
  update: (dt: number, t: number, input: RatInput) => void;
  dispose: () => void;
  handR: THREE.Bone;
  headBone: THREE.Bone;
  /** положение кости в пространстве модели — для предметов в лапах */
  anchor: (bone: string, pos: THREE.Vector3, quat: THREE.Quaternion) => void;
  pose: Pose;
}

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const E = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0);

function damp(a: number, b: number, rate: number, dt: number) {
  return a + (b - a) * (1 - Math.exp(-rate * dt));
}

export function createRatRig(graphics: string, palette: RatPalette, key: string, isHero = false): RatRig {
  const defs = boneDefs();
  const rig = buildSkeleton(defs);
  const bindArr = Object.fromEntries(defs.map((d) => [d.name, d.pos])) as Record<string, V3>;
  const voxel = graphics === "ultra" ? 0.0145 : graphics === "high" ? 0.018 : 0.024;
  const geo = buildSkinGeometry(`rat-${key}-${voxel}`, {
    bones: defs, prims: prims(palette, bindArr), paints: paints(palette), voxel, blend: 0.055,
  });
  const skinMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.82, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color("#c9a98f"),
  });
  addSkinned(rig, geo, skinMat);
  const layers = furLayers(graphics, isHero);
  if (layers) addFur(rig, geo, layers, 0.034);

  // ── детали ──
  const sph = new THREE.SphereGeometry(1, 24, 18);
  const fur = solid(palette.fur, 0.9);
  const inner = solid(palette.inner, 0.65);
  const skin = solid(palette.skin, 0.55);
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: "#0d0807", roughness: 0.05, clearcoat: 1 });
  const glint = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const white = solid("#fff4dc", 0.3);
  const whisk = new THREE.MeshBasicMaterial({ color: "#f3e9de", transparent: true, opacity: 0.7 });

  const eyes: THREE.Object3D[] = [];
  const lids: THREE.Object3D[] = [];
  for (const [s, m] of sides) {
    const ear = "ear" + s;
    const earRot: V3 = [-0.15, m * 0.35, -m * 0.35];
    attach(rig, ear, sph, fur, [m * 0.155, 1.18, 0.005], [0.105, 0.115, 0.028], earRot);
    attach(rig, ear, sph, inner, [m * 0.151, 1.178, 0.022], [0.078, 0.088, 0.019], earRot);

    const eye = new THREE.Group();
    eye.position.set(m * 0.092, 1.055, 0.203).sub(rig.bind.head);
    rig.bones.head.add(eye);
    const ball = new THREE.Mesh(sph, eyeMat);
    ball.scale.setScalar(0.037);
    eye.add(ball);
    const g1 = new THREE.Mesh(sph, glint);
    g1.scale.setScalar(0.0085); g1.position.set(m * 0.012, 0.015, 0.033);
    eye.add(g1);
    const g2 = new THREE.Mesh(sph, glint);
    g2.scale.setScalar(0.004); g2.position.set(-m * 0.006, -0.01, 0.036);
    eye.add(g2);
    eyes.push(eye);
    const lid = attach(rig, "head", new THREE.TorusGeometry(0.04, 0.009, 6, 16, Math.PI), solid(palette.dark, 0.9),
      [m * 0.093, 1.06, 0.215], [1, 1, 1], [-0.3, m * 0.45, 0]);
    lids.push(lid);

    // усы
    for (let i = 0; i < 4; i++) {
      const len = 0.2 - i * 0.012;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(m * len * 0.6, 0.02 - i * 0.012, 0.01),
        new THREE.Vector3(m * len, 0.02 - i * 0.034, -0.05)
      );
      const w = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.0018, 4), whisk);
      w.position.set(m * 0.045, 0.995 - i * 0.008, 0.28 - i * 0.012).sub(rig.bind.head);
      rig.bones.head.add(w);
    }
    // пальцы
    for (let i = -1; i <= 1; i++) {
      attach(rig, "hand" + s, new THREE.CapsuleGeometry(0.0095, 0.038, 3, 8), skin,
        [m * 0.33 + i * 0.022, 0.48, 0.177], [1, 1, 1], [1.95, 0, -i * 0.2]);
      attach(rig, "foot" + s, new THREE.CapsuleGeometry(0.012, 0.05, 3, 8), skin,
        [m * 0.175 + i * 0.027, 0.022, 0.145], [1, 1, 1], [Math.PI / 2, 0, -i * 0.22]);
    }
  }
  attach(rig, "head", sph, skin, [0, 0.993, 0.375], [0.031, 0.027, 0.026]);
  // резцы
  for (const m of [-1, 1]) attach(rig, "head", new THREE.BoxGeometry(0.02, 0.034, 0.01), white, [m * 0.012, 0.933, 0.31]);
  // нижняя челюсть и рот
  attach(rig, "jaw", sph, solid(palette.belly, 0.85), [0, 0.928, 0.22], [0.052, 0.026, 0.09]);
  attach(rig, "jaw", sph, solid("#7a3438", 0.5), [0, 0.942, 0.225], [0.036, 0.01, 0.065]);

  // ── хвост: скиннутая трубка ──
  const tail = buildTail(palette);
  rig.group.add(tail.mesh);

  // ── состояние анимации ──
  const st = {
    phase: 0, quad: 0, sneak: 0, move: 0, air: 0, crouch: 0, gnaw: 0, talk: 0, emoteW: 0,
    emote: "idle" as Emote, emoteT: 0, climb: 0, blink: 2, ear: 3, earT: 0, look: 0, pitch: 0, land: 0, wasAir: false,
  };

  const tmpA = V(), tmpB = V(), tmpC = V(), tmpD = V(), tmpE = V();
  const pose = neutralPose();

  /** плавно ведём позу к цели, чтобы действия не «щёлкали» при смене */
  function blendPose(dt: number, inp: RatInput) {
    if (!inp.act) {
      const k = 1 - Math.exp(-10 * dt);
      for (const w of WEIGHTS) pose[w] -= pose[w] * k;
      pose.jaw -= pose.jaw * k; pose.eyes += (1 - pose.eyes) * k;
      pose.head -= pose.head * k; pose.headYaw -= pose.headYaw * k; pose.twist -= pose.twist * k;
      return;
    }
    const target = actionPose(inp.act, inp.actT ?? 0, inp.actK ?? 0, inp.speed, inp.tilt ?? 0);
    const idle = pose.body + pose.lw + pose.rw + pose.legs + pose.lean < 0.02;
    const k = 1 - Math.exp(-(inp.act === "mine" || inp.act === "swipe" || inp.act === "cut" ? 26 : 13) * dt);
    for (const key of Object.keys(pose) as (keyof Pose)[]) {
      // из покоя начинаем сразу с нужной геометрии и набираем только вес
      if (idle && !(WEIGHTS as readonly string[]).includes(key)) pose[key] = target[key];
      else pose[key] += (target[key] - pose[key]) * k;
    }
  }
  const qa = Q(), qb = Q(), qc = Q();
  const mA = new THREE.Matrix4(), mB = new THREE.Matrix4();

  /** позиция и поворот кости в пространстве модели */
  function modelTransform(bone: THREE.Object3D, pos: THREE.Vector3, quat: THREE.Quaternion) {
    pos.set(0, 0, 0); quat.identity();
    let o: THREE.Object3D | null = bone;
    while (o && o !== rig.group) {
      pos.applyQuaternion(o.quaternion).add(o.position);
      quat.premultiply(o.quaternion);
      o = o.parent;
    }
  }

  function basis(dir: THREE.Vector3, pole: THREE.Vector3, out: THREE.Matrix4) {
    const x = V().copy(dir).normalize();
    const y = V().copy(pole).addScaledVector(x, -pole.dot(x)).normalize();
    return out.makeBasis(x, y, V().crossVectors(x, y));
  }

  /** аналитическая двухкостная IK */
  function ik(upper: string, lower: string, end: string, target: THREE.Vector3, pole: THREE.Vector3, bindPole: THREE.Vector3) {
    const u = rig.bones[upper], l = rig.bones[lower];
    const rootPos = V(), pq = Q();
    modelTransform(u.parent!, rootPos, pq);
    rootPos.add(tmpA.copy(u.position).applyQuaternion(pq));
    const L1 = l.position.length(), L2 = rig.bones[end].position.length();
    const to = V().copy(target).sub(rootPos);
    const d = THREE.MathUtils.clamp(to.length(), Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.004);
    to.normalize();
    const cosA = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const perp = V().copy(pole).addScaledVector(to, -pole.dot(to)).normalize();
    const joint = V().copy(to).multiplyScalar(cosA * L1).addScaledVector(perp, Math.sqrt(1 - cosA * cosA) * L1);
    const endRel = V().copy(to).multiplyScalar(d).sub(joint);

    basis(l.position, bindPole, mA).invert();
    basis(joint, perp, mB).multiply(mA);
    const upperQ = Q().setFromRotationMatrix(mB);
    u.quaternion.copy(pq).invert().multiply(upperQ);

    basis(rig.bones[end].position, bindPole, mA).invert();
    basis(endRel, perp, mB).multiply(mA);
    const lowerQ = Q().setFromRotationMatrix(mB);
    l.quaternion.copy(upperQ).invert().multiply(lowerQ);
    return lowerQ;
  }

  const legPole = V(), armPole = V(), footT = V(), handT = V(), handQ = V();
  const bindLegPole = new THREE.Vector3(0, 0, 1);
  const bindArmPole = new THREE.Vector3(0, -0.2, -1);

  function emoteHand(emote: Emote, m: number, t: number, out: THREE.Vector3) {
    // координаты относительно груди; m = +1 левая, -1 правая
    const right = m < 0;
    switch (emote) {
      case "explain": return out.set(m * (0.22 + Math.sin(t * 2.1 + m) * 0.04), -0.1 + Math.sin(t * 3.4 + m * 1.7) * 0.09, 0.25 + Math.sin(t * 2.7 + m) * 0.05);
      case "wave": return right ? out.set(-0.34 + Math.sin(t * 9) * 0.09, 0.24, 0.12) : out.set(0.14, -0.22, 0.17);
      case "point": return right ? out.set(-0.12, 0.08, 0.43) : out.set(0.17, -0.22, 0.12);
      case "excited": return out.set(m * (0.27 + Math.sin(t * 13) * 0.03), 0.16 + Math.abs(Math.sin(t * 8 + m)) * 0.09, 0.14);
      case "think": return right ? out.set(-0.035, 0.12 + Math.sin(t * 5) * 0.008, 0.27) : out.set(-0.06, -0.12, 0.19);
      case "fear": return out.set(m * 0.08 + Math.sin(t * 31) * 0.008, 0.06, 0.27);
      case "sad": return out.set(m * 0.13, -0.33, 0.08);
      case "shrug": return out.set(m * 0.36, -0.04 + Math.sin(t * 2) * 0.02, 0.14);
      case "determined": return right ? out.set(-0.07, 0.04 + Math.sin(t * 6) * 0.015, 0.23) : out.set(0.2, -0.26, 0.06);
      case "laugh": return out.set(m * 0.09, -0.16 + Math.abs(Math.sin(t * 12)) * 0.03, 0.2);
      case "wash": {
        // зачерпнуть воду → тереть мордочку
        const c = (t % 2.6) / 2.6;
        const up = THREE.MathUtils.smoothstep(c, 0.18, 0.4) * (1 - THREE.MathUtils.smoothstep(c, 0.86, 1));
        const rub = Math.sin(t * 13 + (right ? 0 : 0.8));
        tmpD.set(m * 0.055, -0.2, 0.36);
        tmpE.set(m * 0.055 + rub * 0.022, 0.24 + rub * 0.055, 0.31);
        return out.copy(tmpD).lerp(tmpE, up);
      }
      default: return out.set(m * 0.12, -0.22 + Math.sin(t * 1.9 + m) * 0.008, 0.19);
    }
  }

  function update(dt: number, t: number, inp: RatInput) {
    const B = rig.bones;
    const moving = inp.speed > 0.15;
    st.move = damp(st.move, moving ? Math.min(1, inp.speed / 3) : 0, 10, dt);
    // в воздухе стойка не меняется; после приземления — плавный переход
    if (inp.grounded) {
      st.quad = damp(st.quad, inp.sprint && moving ? 1 : 0, 6, dt);
      st.sneak = damp(st.sneak, inp.sneak ? 1 : 0, 6, dt);
    }
    st.climb = damp(st.climb, inp.climb ?? 0, 12, dt);
    st.air = damp(st.air, inp.grounded ? 0 : 1, 14, dt);
    st.crouch = damp(st.crouch, inp.crouch, 5, dt);
    st.gnaw = damp(st.gnaw, inp.gnaw || inp.bite > 0 ? 1 : 0, 16, dt);
    st.talk = damp(st.talk, inp.talking ? 1 : 0, 10, dt);
    if (st.wasAir && inp.grounded) st.land = 1;
    st.wasAir = !inp.grounded;
    st.land = Math.max(0, st.land - dt * 4);
    if (inp.emote !== st.emote) {
      st.emoteW = damp(st.emoteW, 0, 14, dt);
      if (st.emoteW < 0.25) { st.emote = inp.emote; st.emoteT = 0; }
    } else st.emoteW = damp(st.emoteW, 1, 6, dt);
    st.emoteT += dt;
    blendPose(dt, inp);

    const stride = THREE.MathUtils.lerp(1.15, 2.3, st.quad) * (1 - st.sneak * 0.3);
    st.phase = (st.phase + (inp.speed / stride) * dt) % 1;
    const ph = st.phase * Math.PI * 2;
    const q = st.quad, sn = st.sneak * (1 - q), mv = st.move, ew = st.emoteW, em = st.emote;

    const breathe = Math.sin(t * 2.6);
    const bobBi = Math.abs(Math.sin(ph)) * 0.045 * mv;
    const bobQ = Math.sin(ph + 0.6) * 0.07 * mv;
    const washing = em === "wash" ? ew : 0;
    const crouch = Math.max(st.crouch, washing);

    B.hips.position.set(
      Math.sin(ph) * 0.018 * mv * (1 - q),
      THREE.MathUtils.lerp(0.41 + bobBi - sn * 0.1 - crouch * 0.13, 0.36 + bobQ, q) - st.land * 0.08 + breathe * 0.004,
      THREE.MathUtils.lerp(-0.04 - crouch * 0.05, -0.2, q)
    );
    const lean = 0.08 + mv * 0.16 + sn * 0.55 + inp.old * 0.22 + crouch * 0.5 + st.gnaw * 0.4;
    const flex = Math.sin(ph) * 0.3 * mv;
    E.set(
      THREE.MathUtils.lerp(lean * 0.55, 1.12 - flex * 0.4 - st.air * THREE.MathUtils.clamp(inp.vy * 0.05, -0.3, 0.3), q),
      Math.sin(ph) * 0.14 * mv * (1 - q),
      Math.sin(ph) * 0.05 * mv * (1 - q)
    );
    B.hips.quaternion.setFromEuler(E);
    E.set(THREE.MathUtils.lerp(lean * 0.3 + breathe * 0.012, 0.1 + flex * 0.45, q), -Math.sin(ph) * 0.1 * mv * (1 - q), 0);
    B.spine.quaternion.setFromEuler(E);
    let chestX = THREE.MathUtils.lerp(lean * 0.15 + breathe * 0.02, 0.08 + flex * 0.45, q);
    let chestY = -Math.sin(ph) * 0.12 * mv * (1 - q);
    if (em === "excited") chestX -= 0.12 * ew;
    if (em === "laugh") chestX += Math.sin(t * 12) * 0.05 * ew;
    if (em === "shrug") chestX -= 0.06 * ew;
    E.set(chestX, chestY, 0);
    B.chest.quaternion.setFromEuler(E);

    const tuck = inp.tuck ?? 0;
    if (tuck > 0) {
      B.hips.position.y -= tuck * 0.05;
      B.hips.quaternion.slerp(qa.setFromAxisAngle(X, 0.75), tuck);
      B.spine.quaternion.slerp(qa.setFromAxisAngle(X, 0.65), tuck);
      B.chest.quaternion.slerp(qa.setFromAxisAngle(X, 0.5), tuck);
    }

    if (pose.lean > 0.001) B.spine.quaternion.multiply(qa.setFromAxisAngle(X, pose.lean));
    if (pose.body > 0.001) {
      const w = pose.body;
      B.hips.position.y = THREE.MathUtils.lerp(B.hips.position.y, pose.hipY, w);
      B.hips.position.z = THREE.MathUtils.lerp(B.hips.position.z, pose.hipZ, w);
      B.hips.quaternion.slerp(qa.setFromAxisAngle(X, pose.hips), w);
      B.spine.quaternion.slerp(qa.setFromAxisAngle(X, pose.spine), w);
      E.set(pose.chest, pose.twist, 0);
      B.chest.quaternion.slerp(qa.setFromEuler(E), w);
    }

    // ── голова: стабилизируем взгляд ──
    modelTransform(B.chest, tmpB, qa);
    let hx = 0, hy = inp.lookYaw, hz = 0;
    if (em === "sad") hx += 0.45 * ew;
    if (em === "think") { hx -= 0.12 * ew; hz += 0.18 * ew; }
    if (em === "fear") { hx += 0.2 * ew; hy += Math.sin(t * 7) * 0.25 * ew; }
    if (em === "shrug") hz += Math.sin(t * 1.4) * 0.2 * ew;
    if (em === "nod") hx += Math.max(0, Math.sin(t * 5)) * 0.22 * ew;
    if (em === "laugh") hx -= 0.25 * ew;
    if (em === "excited") hx -= 0.12 * ew;
    if (em === "determined") hx -= 0.15 * ew;
    if (em === "lookFar") { hx -= 0.3 * ew; }
    if (em === "reflect") { hx += (0.5 + Math.sin(t * 0.7) * 0.06) * ew; hz += Math.sin(t * 0.55) * 0.24 * ew; hy += Math.sin(t * 0.33) * 0.12 * ew; }
    if (em === "wash") hx += (0.3 + Math.sin(t * 13) * 0.04) * ew;
    hx += st.talk * (Math.sin(t * 6.3) * 0.05 + Math.sin(t * 2.3) * 0.05);
    hy += st.talk * Math.sin(t * 1.7) * 0.1;
    if (!moving && em === "idle") { hy += Math.sin(t * 0.55) * 0.3; hx += Math.sin(t * 0.9) * 0.05; }
    hx += st.gnaw * (0.3 + Math.sin(t * 26) * 0.1) - inp.bite * 0.3;
    hx -= st.climb * 0.45; // смотрит вверх, куда лезет
    const posed = Math.max(pose.body, pose.rw);
    hx = THREE.MathUtils.lerp(hx, pose.head, posed);
    hy = THREE.MathUtils.lerp(hy, pose.headYaw, posed);
    st.look = damp(st.look, hy, posed > 0.5 ? 18 : 7, dt);
    st.pitch = damp(st.pitch, hx, 10, dt);
    E.set(st.pitch + q * -0.05 + sn * 0.15, st.look, hz, "YXZ");
    qb.setFromEuler(E);
    E.order = "XYZ";
    // neck и head делят между собой компенсацию наклона корпуса
    qc.copy(qa).invert().multiply(qb);
    B.neck.quaternion.identity().slerp(qc, 0.45);
    B.head.quaternion.copy(B.neck.quaternion).invert().multiply(qc);
    if (tuck > 0) { // подбородок к груди
      B.neck.quaternion.slerp(qb.setFromAxisAngle(X, 0.5), tuck);
      B.head.quaternion.slerp(qb.setFromAxisAngle(X, 0.55), tuck);
    }

    // ── пасть, уши, глаза ──
    let jaw = 0;
    if (inp.talking) jaw = 0.08 + Math.abs(Math.sin(t * 11) * Math.sin(t * 7.3)) * 0.42;
    if (em === "laugh") jaw = Math.max(jaw, 0.3 * ew);
    if (st.gnaw > 0.1) jaw = 0.12 + Math.abs(Math.sin(t * 24)) * 0.4 * st.gnaw + inp.bite * 0.3;
    B.jaw.quaternion.setFromAxisAngle(X, Math.max(jaw, pose.jaw));

    st.ear -= dt;
    if (st.ear <= 0) { st.ear = 1.5 + Math.random() * 4; st.earT = 0.3; }
    st.earT = Math.max(0, st.earT - dt);
    const droop = (inp.scared ? 0.7 : 0) + (em === "sad" || em === "fear" ? 0.65 * ew : 0) + q * 0.5 + sn * 0.3;
    for (const [s, m] of sides) {
      E.set(-droop, 0, -m * droop * 0.4 + (st.earT > 0 ? Math.sin(st.earT * 45) * 0.22 * (m > 0 ? 1 : 0.3) : 0));
      B["ear" + s].quaternion.setFromEuler(E);
    }
    st.blink -= dt;
    if (st.blink < -0.13) st.blink = 1.5 + Math.random() * 3.5;
    let open = st.blink < 0 ? 0.12 : 1;
    if (em === "wash" && (st.emoteT % 2.6) / 2.6 > 0.3) open = Math.min(open, 1 - 0.9 * ew);
    if (em === "laugh") open = 0.2;
    if (em === "sad" || em === "think") open = Math.min(open, 0.7);
    if (em === "fear" || em === "excited") open = Math.max(open, 1) * 1.15;
    open = THREE.MathUtils.lerp(open, st.blink < 0 ? Math.min(0.12, pose.eyes) : pose.eyes, posed);
    eyes.forEach((e) => e.scale.set(1, open, 1));
    lids.forEach((l) => { l.visible = true; l.position.y = 1.06 - rig.bind.head.y - (1 - Math.min(1, open)) * 0.035; });

    // ── задние лапы ──
    for (const [s, m] of sides) {
      // бипед: ноги в противофазе; галоп: пара почти синхронно
      const p = (st.phase + (m > 0 ? 0 : THREE.MathUtils.lerp(0.5, 0.12, q))) % 1;
      const stance = 0.55;
      let z: number, lift = 0, roll = 0;
      if (p < stance) z = 0.5 - p / stance;
      else {
        const u = (p - stance) / (1 - stance);
        z = -0.5 + u * u * (3 - 2 * u);
        lift = Math.sin(Math.PI * u);
        roll = Math.sin(Math.PI * u) * 0.7;
      }
      const reach = THREE.MathUtils.lerp(0.36, 0.48, q) * (1 - st.sneak * 0.35);
      footT.set(
        m * (0.17 + q * 0.03),
        0.085 + lift * THREE.MathUtils.lerp(0.12, 0.17, q) * mv,
        -0.07 + z * reach * mv + THREE.MathUtils.lerp(0, -0.17, q)
      );
      if (st.air > 0.01) {
        tmpC.set(m * 0.17, B.hips.position.y - 0.24, q > 0.5 ? -0.42 : -0.02 - THREE.MathUtils.clamp(inp.vy * 0.02, -0.1, 0.1));
        footT.lerp(tmpC, st.air);
      }
      if (tuck > 0) footT.lerp(tmpC.set(m * 0.16, B.hips.position.y - 0.08, 0.17), tuck);
      if (st.climb > 0.01) {
        const c = Math.sin((inp.climbPhase ?? 0) * Math.PI * 2 + (m > 0 ? Math.PI : 0));
        footT.lerp(tmpC.set(m * 0.23, 0.17 + c * 0.11, 0.15), st.climb);
      }
      if (pose.legs > 0.001)
        footT.lerp(m > 0 ? tmpC.set(pose.flx, pose.fly, pose.flz) : tmpC.set(pose.frx, pose.fry, pose.frz), pose.legs);
      legPole.set(m * 0.25, 0, 1);
      const shinQ = ik("thigh" + s, "shin" + s, "foot" + s, footT, legPole, bindLegPole);
      qc.setFromAxisAngle(X, roll * mv + st.air * 0.5);
      B["foot" + s].quaternion.copy(shinQ).invert().multiply(qc);
    }

    // ── передние лапы ──
    modelTransform(B.chest, tmpB, qa);
    for (const [s, m] of sides) {
      emoteHand(em, m, t, handQ);
      handT.set(m * 0.12, -0.22, 0.19).lerp(handQ, ew);
      // взмах руками при ходьбе на задних лапах
      handT.z += Math.sin(ph + (m > 0 ? Math.PI : 0)) * 0.15 * mv * (1 - q);
      handT.x += m * mv * 0.05;
      if (st.talk > 0.01 && em === "idle") { emoteHand("explain", m, t, tmpC); handT.lerp(tmpC, st.talk * 0.7); }
      if (st.gnaw > 0.01) handT.lerp(tmpC.set(m * 0.07, -0.08, 0.36 + Math.sin(t * 24) * 0.02), st.gnaw);
      if (st.air > 0.01) handT.lerp(tmpC.set(m * 0.27, 0.0, 0.2), st.air * (1 - q));
      if (st.climb > 0.01) {
        // перехват: лапы по очереди тянутся вверх (диагонально с задними)
        const c = Math.sin((inp.climbPhase ?? 0) * Math.PI * 2 + (m > 0 ? 0 : Math.PI));
        handT.lerp(tmpC.set(m * 0.22, 0.22 + c * 0.15, 0.23), st.climb);
      }
      handT.applyQuaternion(qa).add(tmpB);
      if (tuck > 0) handT.lerp(tmpC.set(m * 0.13, B.hips.position.y + 0.06, 0.3), tuck);

      // галоп: передние лапы в противофазе задним
      const p = (st.phase + 0.5 + (m > 0 ? 0 : 0.12)) % 1;
      const stance = 0.5;
      let z: number, lift = 0;
      if (p < stance) z = 0.5 - p / stance;
      else { const u = (p - stance) / (1 - stance); z = -0.5 + u * u * (3 - 2 * u); lift = Math.sin(Math.PI * u); }
      tmpC.set(m * 0.17, 0.05 + lift * 0.18 * mv, 0.26 + z * 0.5 * mv);
      if (st.air > 0.01) tmpC.lerp(tmpD.set(m * 0.17, 0.22, 0.55), st.air);
      handT.lerp(tmpC, q);

      const aw = m > 0 ? pose.lw : pose.rw;
      if (aw > 0.001) {
        if (m > 0) tmpC.set(pose.lx, pose.ly, pose.lz); else tmpC.set(pose.rx, pose.ry, pose.rz);
        handT.lerp(tmpC.add(tmpB), aw);
      }

      armPole.set(m * 0.9, -0.2, -0.8).lerp(tmpD.set(m * 0.35, 0, -1), q);
      const foreQ = ik("arm" + s, "fore" + s, "hand" + s, handT, armPole, bindArmPole);
      // на земле ладонь плоская
      qc.setFromAxisAngle(X, 0.15);
      B["hand" + s].quaternion.identity().slerp(Q().copy(foreQ).invert().multiply(qc), q);
    }

    rig.group.updateWorldMatrix(true, false);
    rig.bones.hips.updateWorldMatrix(false, true);
    tail.update(dt, t, inp, rig, st.quad, st.air, em === "excited" || em === "fear");
  }

  return {
    rig,
    update,
    handR: rig.bones.handR,
    headBone: rig.bones.head,
    anchor: (bone: string, pos: THREE.Vector3, quat: THREE.Quaternion) => modelTransform(rig.bones[bone], pos, quat),
    pose,
    dispose: () => rig.skeleton.dispose(),
  };
}

// ── Хвост: верле-цепочка в мировых координатах → трубка ──
function buildTail(palette: RatPalette) {
  const RAD = 10, RINGS = TAIL_N * 4;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((RINGS + 1) * (RAD + 1) * 3);
  const nor = new Float32Array(pos.length);
  const col = new Float32Array(pos.length);
  const idx: number[] = [];
  const skin = new THREE.Color(palette.skin), base = new THREE.Color(palette.dark), c = new THREE.Color();
  for (let i = 0; i <= RINGS; i++) {
    for (let j = 0; j <= RAD; j++) {
      c.copy(base).lerp(skin, THREE.MathUtils.smoothstep(i / RINGS, 0.0, 0.2));
      c.multiplyScalar(i % 2 ? 0.88 : 1.04); // кольца чешуек
      c.toArray(col, (i * (RAD + 1) + j) * 3);
      if (i < RINGS && j < RAD) {
        const a = i * (RAD + 1) + j, b = a + RAD + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  mesh.frustumCulled = false;
  mesh.castShadow = true;

  const pts = Array.from({ length: TAIL_N }, V);
  const prev = Array.from({ length: TAIL_N }, V);
  const local = Array.from({ length: TAIL_N }, V);
  const curve = new THREE.CatmullRomCurve3(local, false, "centripetal");
  let ready = false;
  const basePos = V(), rest = V(), tmp = V(), back = V(), side = V(), q = Q(), inv = new THREE.Matrix4();
  const P = V(), T = V(), N = V(), Bn = V(), UP = new THREE.Vector3(0, 1, 0);

  function update(dt: number, t: number, inp: RatInput, rig: Rig, quad: number, air: number, agitated: boolean) {
    const hips = rig.bones.hips;
    basePos.set(...TAIL_BASE).sub(rig.bind.hips).applyMatrix4(hips.matrixWorld);
    rig.group.getWorldQuaternion(q);
    back.set(0, 0, -1).applyQuaternion(q);
    side.set(1, 0, 0).applyQuaternion(q);
    const scale = rig.group.getWorldScale(tmp).x;
    const seg = TAIL_SEG * scale;
    if (!ready || pts[0].distanceTo(basePos) > 2) {
      for (let i = 0; i < TAIL_N; i++) {
        pts[i].copy(basePos).addScaledVector(back, i * seg);
        pts[i].y = Math.max(inp.floorY + 0.04, basePos.y - i * 0.05);
        prev[i].copy(pts[i]);
      }
      ready = true;
    }
    pts[0].copy(basePos);
    const h = Math.min(dt, 1 / 30);
    const wagSpeed = agitated ? 9 : inp.speed > 0.3 ? 6 : 1.7;
    for (let i = 1; i < TAIL_N; i++) {
      const u = i / (TAIL_N - 1);
      tmp.copy(pts[i]).sub(prev[i]).multiplyScalar(0.86);
      prev[i].copy(pts[i]);
      pts[i].add(tmp);
      // желаемая форма: опускается к земле и изгибается; при беге — вытянут и поднят
      const lift = THREE.MathUtils.lerp(u < 0.65 ? -0.55 + u * 0.2 : 0.2 + (u - 0.65) * 1.6, 0.28 - u * 0.2, quad) + air * 0.4;
      const wag = Math.sin(t * wagSpeed - u * 4.2) * (0.3 + u * 0.55) * (agitated ? 1.2 : 0.75) + Math.sin(u * 3.4) * 0.35 * (1 - quad);
      rest.copy(back).addScaledVector(side, wag).addScaledVector(UP, lift).normalize();
      rest.multiplyScalar(seg).add(pts[i - 1]);
      pts[i].lerp(rest, 1 - Math.exp(-h * THREE.MathUtils.lerp(20, 7, u)));
    }
    for (let it = 0; it < 3; it++) {
      for (let i = 1; i < TAIL_N; i++) {
        tmp.copy(pts[i]).sub(pts[i - 1]).setLength(seg);
        pts[i].copy(pts[i - 1]).add(tmp);
        const floor = inp.floorY + 0.03;
        if (pts[i].y < floor) pts[i].y = floor;
      }
    }
    inv.copy(rig.group.matrixWorld).invert();
    for (let i = 0; i < TAIL_N; i++) local[i].copy(pts[i]).applyMatrix4(inv);
    curve.updateArcLengths();
    for (let i = 0; i <= RINGS; i++) {
      const u = i / RINGS;
      curve.getPoint(u, P);
      curve.getTangent(u, T);
      N.crossVectors(T, UP);
      if (N.lengthSq() < 1e-4) N.set(1, 0, 0);
      N.normalize();
      Bn.crossVectors(N, T).normalize();
      const r = THREE.MathUtils.lerp(0.058, 0.007, Math.pow(u, 0.7));
      for (let j = 0; j <= RAD; j++) {
        const a = (j / RAD) * Math.PI * 2;
        const o = (i * (RAD + 1) + j) * 3;
        tmp.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(Bn, Math.sin(a));
        nor[o] = tmp.x; nor[o + 1] = tmp.y; nor[o + 2] = tmp.z;
        pos[o] = P.x + tmp.x * r; pos[o + 1] = P.y + tmp.y * r; pos[o + 2] = P.z + tmp.z * r;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
  }
  return { mesh, update };
}

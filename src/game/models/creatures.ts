// Модели животных на SDF-скиннинге: лягушка, воробей, жук, лис, сова.
import * as THREE from "three";
import type { Emote } from "./ratRig";
import { addFur, addSkinned, attach, buildSkeleton, buildSkinGeometry, furLayers, type BoneDef, type Prim, type V3 } from "./sdf";

export interface Creature {
  group: THREE.Group;
  update: (dt: number, t: number, emote: Emote, talking: boolean) => void;
}

const std = (color: string, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const sphere = new THREE.SphereGeometry(1, 24, 18);
const eyeMat = () => new THREE.MeshPhysicalMaterial({ color: "#0b0706", roughness: 0.05, clearcoat: 1 });
const glintMat = new THREE.MeshBasicMaterial({ color: "#fff" });
const res = (graphics: string, base: number) => (graphics === "low" ? base * 1.35 : graphics === "medium" ? base * 1.15 : base);
const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));

// ── Лягушка ──
export function createFrog(graphics: string): Creature {
  const bones: BoneDef[] = [
    { name: "body", pos: [0, 0.28, -0.05] },
    { name: "head", parent: "body", pos: [0, 0.48, 0.08] },
    { name: "throat", parent: "head", pos: [0, 0.4, 0.22] },
  ];
  const green = "#4f9e4a", dark = "#3b7d39", pale = "#d8e8a0";
  const prims: Prim[] = [
    { bone: "body", a: [0, 0.32, -0.08], r: 0.3, r3: [0.34, 0.27, 0.36], color: green },
    { bone: "head", a: [0, 0.53, 0.15], r: 0.25, r3: [0.31, 0.17, 0.26], color: green },
    { bone: "throat", a: [0, 0.4, 0.22], r: 0.15, color: pale },
  ];
  for (const m of [-1, 1]) {
    const s = m > 0 ? "L" : "R";
    bones.push(
      { name: "arm" + s, parent: "body", pos: [m * 0.26, 0.34, 0.14] },
      { name: "fore" + s, parent: "arm" + s, pos: [m * 0.38, 0.19, 0.2] },
    );
    prims.push(
      { bone: "head", a: [m * 0.17, 0.68, 0.18], r: 0.115, color: green },
      { bone: "arm" + s, a: [m * 0.26, 0.34, 0.14], b: [m * 0.38, 0.19, 0.2], r: 0.085, r2: 0.055, color: dark },
      { bone: "fore" + s, a: [m * 0.38, 0.19, 0.2], b: [m * 0.29, 0.05, 0.36], r: 0.055, r2: 0.035, color: green },
      { bone: "body", a: [m * 0.27, 0.22, -0.2], b: [m * 0.47, 0.27, 0.08], r: 0.15, r2: 0.09, color: dark },
      { bone: "body", a: [m * 0.47, 0.25, 0.08], b: [m * 0.4, 0.06, -0.2], r: 0.075, r2: 0.05, color: green },
      { bone: "body", a: [m * 0.4, 0.055, -0.2], b: [m * 0.5, 0.035, 0.16], r: 0.045, r2: 0.035, color: dark },
    );
  }
  const rig = buildSkeleton(bones);
  const voxel = res(graphics, 0.022);
  const geo = buildSkinGeometry(`frog-${voxel}`, {
    bones, prims, voxel, blend: 0.05,
    paints: [
      { c: [0, 0.3, 0.2], r: [0.24, 0.2, 0.2], color: pale, soft: 0.35 },
      ...[[0.16, 0.55, -0.2], [-0.2, 0.52, -0.1], [0.05, 0.62, -0.28], [-0.45, 0.3, 0], [0.42, 0.3, -0.05]].map((c) => ({ c: c as V3, r: [0.09, 0.09, 0.09] as V3, color: "#2c5e28", soft: 0.25 })),
    ],
  });
  addSkinned(rig, geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.3 }));
  const eyes: THREE.Object3D[] = [];
  for (const m of [-1, 1]) {
    attach(rig, "head", sphere, std("#d9b83c", 0.2), [m * 0.175, 0.705, 0.245], [0.07, 0.07, 0.055]);
    eyes.push(attach(rig, "head", sphere, eyeMat(), [m * 0.176, 0.707, 0.29], [0.05, 0.026, 0.018]));
    attach(rig, "head", sphere, glintMat, [m * 0.19, 0.722, 0.31], [0.009, 0.009, 0.005]);
    // пальцы
    for (let i = -1; i <= 1; i++)
      attach(rig, m > 0 ? "foreL" : "foreR", sphere, std("#8cc66a", 0.4), [m * 0.29 + i * 0.05, 0.035, 0.41 - Math.abs(i) * 0.02], [0.028, 0.022, 0.028]);
  }
  const mouth = new THREE.TorusGeometry(0.24, 0.008, 6, 32, Math.PI * 0.8);
  attach(rig, "head", mouth, std("#24451f"), [0, 0.52, 0.17], [1, 1, 1], [Math.PI / 2, 0, Math.PI * 0.1]);

  let throat = 1, g = 0;
  return {
    group: rig.group,
    update(dt, t, emote, talking) {
      const B = rig.bones;
      const puff = talking ? 1 + Math.abs(Math.sin(t * 9)) * 0.55 : 1 + Math.max(0, Math.sin(t * 1.4)) * 0.22;
      throat = damp(throat, puff, 14, dt);
      B.throat.scale.setScalar(throat);
      g = damp(g, emote === "idle" || emote === "nod" ? 0 : 1, 5, dt);
      B.body.scale.set(1, 1 + Math.sin(t * 2) * 0.015, 1);
      B.body.position.y = 0.28 + (talking ? Math.abs(Math.sin(t * 5)) * 0.02 : 0) + (emote === "excited" ? Math.abs(Math.sin(t * 8)) * 0.1 * g : 0);
      B.head.rotation.set(
        (emote === "nod" ? Math.max(0, Math.sin(t * 5)) * 0.2 : 0) + (emote === "sad" ? 0.25 * g : 0) - (talking ? Math.abs(Math.sin(t * 4.3)) * 0.12 : 0),
        emote === "fear" ? Math.sin(t * 8) * 0.25 * g : Math.sin(t * 0.6) * 0.08,
        emote === "think" ? 0.2 * g : 0
      );
      const raiseR = emote === "point" || emote === "wave" || emote === "think" ? g : emote === "explain" ? g * 0.5 : 0;
      B.armR.rotation.set(-raiseR * 1.4, emote === "wave" ? Math.sin(t * 8) * 0.45 * g : 0, -raiseR * 0.4);
      B.armL.rotation.set(emote === "excited" || emote === "fear" ? -g * 1.2 : 0, 0, 0);
      const open = t % 3.7 < 0.13 ? 0.15 : 1;
      eyes.forEach((e) => (e.scale.y = 0.026 * open));
    },
  };
}

function wingGeometry(len: number, width: number) {
  const s = new THREE.Shape();
  s.moveTo(0, width * 0.5);
  s.quadraticCurveTo(len * 0.6, width * 0.6, len, 0);
  for (let i = 4; i >= 1; i--) s.quadraticCurveTo((len * (i - 0.3)) / 5, -width * 0.75, (len * (i - 1)) / 5, -width * 0.42);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 });
}

// ── Воробей ──
export function createSparrow(graphics: string): Creature {
  const bones: BoneDef[] = [
    { name: "body", pos: [0, 0.24, 0] },
    { name: "head", parent: "body", pos: [0, 0.43, 0.09] },
    { name: "wingL", parent: "body", pos: [0.19, 0.34, 0.05] },
    { name: "wingR", parent: "body", pos: [-0.19, 0.34, 0.05] },
    { name: "tail", parent: "body", pos: [0, 0.22, -0.2] },
    { name: "beak", parent: "head", pos: [0, 0.48, 0.24] },
  ];
  const brown = "#8c6a48";
  const prims: Prim[] = [
    { bone: "body", a: [0, 0.26, 0], r: 0.22, r3: [0.21, 0.21, 0.25], color: brown },
    { bone: "head", a: [0, 0.51, 0.12], r: 0.155, color: brown },
    { bone: "tail", a: [0, 0.23, -0.19], b: [0, 0.3, -0.44], r: 0.075, r2: 0.025, color: "#5a4230" },
  ];
  const rig = buildSkeleton(bones);
  const voxel = res(graphics, 0.018);
  const geo = buildSkinGeometry(`sparrow-${voxel}`, {
    bones, prims, voxel, blend: 0.08,
    paints: [
      { c: [0, 0.23, 0.18], r: [0.17, 0.19, 0.14], color: "#e6d6bc" },
      { c: [0, 0.65, 0.09], r: [0.13, 0.07, 0.15], color: "#7a3f24" },
      { c: [0.13, 0.49, 0.18], r: [0.075, 0.075, 0.08], color: "#efe6d2" },
      { c: [-0.13, 0.49, 0.18], r: [0.075, 0.075, 0.08], color: "#efe6d2" },
      { c: [0, 0.41, 0.25], r: [0.06, 0.07, 0.07], color: "#2e211a" },
    ],
  });
  addSkinned(rig, geo, std("#ffffff", 0.9)).material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const layers = Math.ceil(furLayers(graphics) / 2);
  if (layers) addFur(rig, geo, layers, 0.02);
  const eyes: THREE.Object3D[] = [];
  const beakMat = std("#d9922f", 0.4);
  for (const m of [-1, 1]) {
    eyes.push(attach(rig, "head", sphere, eyeMat(), [m * 0.092, 0.54, 0.234], [0.03, 0.03, 0.025]));
    attach(rig, "head", sphere, glintMat, [m * 0.1, 0.553, 0.258], [0.007, 0.007, 0.005]);
    const side = m > 0 ? "wingL" : "wingR";
    attach(rig, side, wingGeometry(0.36, 0.17), std("#6e5036", 0.9), [m * 0.21, 0.32, 0.08], [1, 1, 1], [0, Math.PI / 2, -0.12]);
    attach(rig, side, wingGeometry(0.2, 0.06), std("#d9c6a6", 0.9), [m * 0.23, 0.335, 0.04], [1, 1, 1], [0, Math.PI / 2, -0.1]);
    attach(rig, "body", new THREE.CylinderGeometry(0.014, 0.014, 0.12, 6), beakMat, [m * 0.08, 0.04, 0.02]);
    for (let i = -1; i <= 1; i++)
      attach(rig, "body", new THREE.CapsuleGeometry(0.01, 0.06, 3, 6), beakMat, [m * 0.08 + i * 0.026, -0.008, 0.06], [1, 1, 1], [Math.PI / 2, 0, -i * 0.35]);
  }
  attach(rig, "head", new THREE.ConeGeometry(0.05, 0.12, 10), beakMat, [0, 0.508, 0.305], [1, 1, 0.7], [Math.PI / 2, 0, 0]);
  attach(rig, "beak", new THREE.ConeGeometry(0.038, 0.09, 10), std("#b87524", 0.4), [0, 0.472, 0.285], [1, 1, 0.5], [Math.PI / 2, 0, 0]);

  let g = 0;
  return {
    group: rig.group,
    update(dt, t, emote, talking) {
      const B = rig.bones;
      g = damp(g, emote === "idle" || emote === "nod" ? 0 : 1, 6, dt);
      const hop = emote === "excited" ? Math.abs(Math.sin(t * 9)) * 0.1 * g : Math.abs(Math.sin(t * 2.3)) ** 8 * 0.05;
      B.body.position.y = 0.24 + hop;
      B.body.rotation.x = emote === "fear" ? 0.25 * g : Math.sin(t * 2) * 0.03;
      // птичьи рывки головой
      const snap = Math.floor(t * 1.6);
      const look = Math.sin(snap * 12.9898) * (talking ? 0.15 : 0.45);
      B.head.rotation.y = damp(B.head.rotation.y, look, 18, dt);
      B.head.rotation.x = (emote === "lookFar" ? -0.4 * g : 0) + (talking ? Math.sin(t * 8) * 0.12 : 0) + (emote === "nod" ? Math.max(0, Math.sin(t * 6)) * 0.3 : 0);
      B.beak.rotation.x = talking ? Math.abs(Math.sin(t * 17)) * 0.55 : 0;
      const flap = emote === "excited" ? Math.abs(Math.sin(t * 16)) * 1.3 : emote === "explain" || emote === "point" ? 0.35 + Math.sin(t * 5) * 0.25 : emote === "fear" ? 0.2 + Math.sin(t * 30) * 0.12 : 0;
      B.wingL.rotation.z = flap * g;
      B.wingR.rotation.z = -flap * g * (emote === "point" ? 2.2 : 1);
      B.tail.rotation.x = Math.sin(t * 3.1) * 0.12;
      eyes.forEach((e) => (e.scale.y = t % 2.9 < 0.1 ? 0.004 : 0.03));
    },
  };
}

// ── Жук-древоточец ──
export function createBeetle(graphics: string): Creature {
  const group = new THREE.Group();
  const seg = graphics === "low" ? 16 : 40;
  const shell = new THREE.MeshPhysicalMaterial({ color: "#1f3563", roughness: 0.22, metalness: 0.65, clearcoat: 1, iridescence: 0.8 });
  const dark = std("#121a30", 0.35, 0.4);
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, p: V3, s: V3 = [1, 1, 1], r: V3 = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p); m.scale.set(...s); m.rotation.set(...r); m.castShadow = true;
    parent.add(m);
    return m;
  };
  const body = new THREE.Group(); group.add(body);
  add(body, new THREE.SphereGeometry(1, seg, seg), dark, [0, 0.27, -0.08], [0.27, 0.15, 0.4]);
  const elytra: THREE.Object3D[] = [];
  for (const m of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(0, 0.36, 0.14); body.add(e);
    add(e, new THREE.SphereGeometry(1, seg, seg, m > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI, 0, Math.PI / 2), shell, [m * 0.008, -0.06, -0.26], [0.29, 0.23, 0.4]);
    elytra.push(e);
  }
  add(body, new THREE.SphereGeometry(1, seg, seg), shell, [0, 0.33, 0.24], [0.2, 0.13, 0.13]);
  const head = new THREE.Group(); head.position.set(0, 0.31, 0.36); body.add(head);
  add(head, new THREE.SphereGeometry(1, seg, seg), dark, [0, 0, 0.04], [0.13, 0.11, 0.11]);
  const jaws: THREE.Object3D[] = [], ants: THREE.Object3D[] = [];
  for (const m of [-1, 1]) {
    add(head, sphere, new THREE.MeshPhysicalMaterial({ color: "#e8d48a", roughness: 0.1, clearcoat: 1 }), [m * 0.085, 0.05, 0.11], [0.04, 0.045, 0.035]);
    add(head, sphere, eyeMat(), [m * 0.09, 0.052, 0.14], [0.022, 0.026, 0.012]);
    const j = new THREE.Group(); j.position.set(m * 0.045, -0.05, 0.11); head.add(j);
    add(j, new THREE.TorusGeometry(0.055, 0.014, 6, 16, Math.PI * 0.7), std("#6b4a2a", 0.4), [-m * 0.01, 0, 0.03], [1, 1, 1], [Math.PI / 2, 0, m > 0 ? -0.6 : 1.55]);
    jaws.push(j);
    const a = new THREE.Group(); a.position.set(m * 0.06, 0.08, 0.07); head.add(a);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(m * 0.08, 0.17, 0.08), new THREE.Vector3(m * 0.2, 0.2, 0.2)]);
    add(a, new THREE.TubeGeometry(curve, 16, 0.01, 6), dark, [0, 0, 0]);
    add(a, sphere, dark, [m * 0.2, 0.2, 0.2], [0.028, 0.028, 0.028]);
    ants.push(a);
  }
  const legs: THREE.Group[] = [];
  for (const m of [-1, 1])
    [0.17, -0.04, -0.27].forEach((z, i) => {
      const l = new THREE.Group(); l.position.set(m * 0.18, 0.24, z); body.add(l);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(m * 0.2, 0.05, (1 - i) * 0.05), new THREE.Vector3(m * 0.3, -0.22, (1 - i) * 0.12)], false, "catmullrom", 0.1);
      add(l, new THREE.TubeGeometry(curve, 16, 0.022, 7), dark, [0, 0, 0]);
      legs.push(l);
    });
  let g = 0;
  return {
    group,
    update(dt, t, emote, talking) {
      g = damp(g, emote === "idle" || emote === "nod" ? 0 : 1, 5, dt);
      const up = emote === "wave" || emote === "explain" || emote === "think" ? g : 0;
      body.rotation.x = -0.28 * up + (emote === "nod" ? Math.max(0, Math.sin(t * 5)) * 0.12 : 0);
      body.position.y = up * 0.05 + (emote === "laugh" ? Math.abs(Math.sin(t * 13)) * 0.05 * g : Math.sin(t * 2) * 0.008);
      head.rotation.set(talking ? Math.sin(t * 9) * 0.12 : 0, Math.sin(t * 0.8) * 0.15, emote === "think" ? 0.25 * g : 0);
      jaws.forEach((j, i) => (j.rotation.y = (i ? 1 : -1) * (talking ? Math.abs(Math.sin(t * 14)) * 0.45 : 0.05)));
      ants.forEach((a, i) => a.rotation.set(Math.sin(t * (talking ? 9 : 3) + i * 2) * 0.22, 0, Math.sin(t * 2.3 + i) * 0.12));
      legs[0].rotation.z = -up * (0.7 + Math.sin(t * 7) * 0.3);
      legs[0].rotation.y = -up * 0.6;
      const flare = emote === "shrug" || emote === "laugh" ? g * 0.3 : 0;
      elytra.forEach((e, i) => e.rotation.set(flare, 0, (i ? -1 : 1) * flare));
    },
  };
}

// ── Лис ──
export interface FoxModel {
  group: THREE.Group;
  update: (dt: number, t: number, speed: number, alert: number, chase: boolean, lunge: number) => void;
}

export function createFox(graphics: string, color: string): FoxModel {
  const dark = "#3a2015", white = "#f4e8d8";
  const bones: BoneDef[] = [
    { name: "body", pos: [0, 0.82, 0] },
    { name: "neck", parent: "body", pos: [0, 0.98, 0.5] },
    { name: "head", parent: "neck", pos: [0, 1.25, 0.72] },
    { name: "tail1", parent: "body", pos: [0, 0.9, -0.6] },
    { name: "tail2", parent: "tail1", pos: [0, 0.82, -1.0] },
    { name: "tail3", parent: "tail2", pos: [0, 0.78, -1.38] },
  ];
  const prims: Prim[] = [
    { bone: "body", a: [0, 0.85, 0.3], r: 0.3, r3: [0.27, 0.33, 0.36], color },
    { bone: "body", a: [0, 0.85, 0.28], b: [0, 0.85, -0.38], r: 0.25, r2: 0.24, color },
    { bone: "neck", a: [0, 0.96, 0.46], b: [0, 1.22, 0.7], r: 0.21, r2: 0.16, color },
    { bone: "head", a: [0, 1.3, 0.76], r: 0.2, r3: [0.23, 0.18, 0.2], color },
    { bone: "head", a: [0, 1.25, 0.84], b: [0, 1.2, 1.17], r: 0.115, r2: 0.04, color, fur: 0.5 },
    { bone: "tail1", a: [0, 0.9, -0.55], b: [0, 0.82, -1.0], r: 0.1, r2: 0.22, color },
    { bone: "tail2", a: [0, 0.82, -1.0], b: [0, 0.78, -1.38], r: 0.22, r2: 0.18, color },
    { bone: "tail3", a: [0, 0.78, -1.38], b: [0, 0.82, -1.72], r: 0.18, r2: 0.03, color: white },
  ];
  const legs: { u: string; l: string; front: boolean; m: number }[] = [];
  for (const front of [true, false])
    for (const m of [-1, 1]) {
      const id = (front ? "f" : "b") + (m > 0 ? "L" : "R");
      const hip: V3 = [m * 0.17, 0.74, front ? 0.34 : -0.38];
      const knee: V3 = [m * 0.19, 0.4, front ? 0.36 : -0.3];
      const paw: V3 = [m * 0.19, 0.07, front ? 0.42 : -0.4];
      bones.push({ name: id + "u", parent: "body", pos: hip }, { name: id + "l", parent: id + "u", pos: knee });
      prims.push(
        { bone: id + "u", a: hip, b: knee, r: front ? 0.12 : 0.17, r2: 0.07, color },
        { bone: id + "l", a: knee, b: paw, r: 0.065, r2: 0.048, color: dark, fur: 0.3 },
        { bone: id + "l", a: [paw[0], 0.055, paw[2] + 0.04], r: 0.06, r3: [0.07, 0.055, 0.1], color: dark, fur: 0.3 },
      );
      legs.push({ u: id + "u", l: id + "l", front, m });
    }
  const rig = buildSkeleton(bones);
  const voxel = res(graphics, 0.036);
  const geo = buildSkinGeometry(`fox-${color}-${voxel}`, {
    bones, prims, voxel, blend: 0.09,
    paints: [
      { c: [0, 0.77, 0.6], r: [0.2, 0.32, 0.22], color: white, soft: 0.35 },
      { c: [0, 1.14, 0.98], r: [0.15, 0.09, 0.24], color: white, soft: 0.25 },
      { c: [0, 0.6, -0.05], r: [0.2, 0.1, 0.45], color: white, soft: 0.45 },
      { c: [0, 1.12, -0.05], r: [0.2, 0.12, 0.65], color: "#8a3f18", soft: 0.6 },
    ],
  });
  addSkinned(rig, geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  const layers = Math.ceil(furLayers(graphics) * 0.8);
  if (layers) addFur(rig, geo, layers, 0.075);
  const fur = std(color, 0.9);
  for (const m of [-1, 1]) {
    const cone = new THREE.ConeGeometry(0.1, 0.27, 16);
    attach(rig, "head", cone, fur, [m * 0.14, 1.53, 0.71], [1, 1, 0.5], [0, 0, -m * 0.25]);
    attach(rig, "head", cone, std(dark), [m * 0.14, 1.52, 0.735], [0.6, 0.75, 0.25], [0, 0, -m * 0.25]);
    attach(rig, "head", sphere, new THREE.MeshStandardMaterial({ color: "#e8a012", emissive: "#a05a00", roughness: 0.15 }), [m * 0.115, 1.34, 0.935], [0.042, 0.026, 0.022], [0, m * 0.35, m * 0.25]);
    attach(rig, "head", sphere, eyeMat(), [m * 0.118, 1.34, 0.956], [0.008, 0.024, 0.008]);
    attach(rig, "head", new THREE.ConeGeometry(0.012, 0.055, 6), std("#fff6e8", 0.3), [m * 0.038, 1.14, 1.09], [1, 1, 1], [Math.PI, 0, 0]);
  }
  attach(rig, "head", sphere, std("#14100e", 0.25), [0, 1.212, 1.2], [0.05, 0.042, 0.042]);

  let phase = 0, run = 0;
  return {
    group: rig.group,
    update(dt, t, speed, alert, chase, lunge) {
      const B = rig.bones;
      run = damp(run, chase || speed > 5 ? 1 : 0, 6, dt);
      const mv = speed > 0 ? 1 : 0;
      phase = (phase + (speed / THREE.MathUtils.lerp(1.6, 3, run)) * dt) % 1;
      for (const l of legs) {
        // рысь по диагонали → галоп парами
        const trot = (l.front ? 0 : 0.5) + (l.m > 0 ? 0 : 0.5);
        const gallop = (l.front ? 0 : 0.5) + (l.m > 0 ? 0 : 0.1);
        const a = (phase + (run > 0.5 ? gallop : trot)) * Math.PI * 2;
        const swing = Math.sin(a) * (0.45 + run * 0.35) * mv;
        const bend = Math.max(0, Math.cos(a)) * (0.7 + run * 0.6) * mv;
        B[l.u].rotation.x = -swing;
        B[l.l].rotation.x = l.front ? bend : -bend * 0.7;
      }
      const stalk = alert > 30 && !chase ? 1 : 0;
      const gallopA = phase * Math.PI * 2;
      B.body.position.y = 0.82 + Math.abs(Math.sin(gallopA)) * 0.09 * run * mv - stalk * 0.12 + Math.sin(t * 2) * 0.008;
      B.body.rotation.x = Math.sin(gallopA) * 0.09 * run * mv - (lunge > 0 ? 0.3 : 0);
      B.neck.rotation.x = run * 0.35 + stalk * 0.45 + (mv ? 0 : Math.sin(t * 0.5) * 0.12);
      B.head.rotation.set(-run * 0.3 - stalk * 0.45 + (lunge > 0 ? 0.45 : 0), chase ? 0 : Math.sin(t * 0.8) * 0.4, 0);
      for (let i = 1; i <= 3; i++) {
        const b = B["tail" + i];
        b.rotation.y = Math.sin(t * (chase ? 7 : 2.2) - i * 0.9) * 0.18;
        b.rotation.x = Math.sin(t * 1.7 - i) * 0.05 + run * 0.08;
      }
    },
  };
}

// ── Сова ──
export function createOwl(graphics: string) {
  const bones: BoneDef[] = [
    { name: "body", pos: [0, 0, 0] },
    { name: "head", parent: "body", pos: [0, 0.3, 0.3] },
    { name: "wingL", parent: "body", pos: [0.35, 0.12, 0] },
    { name: "wingR", parent: "body", pos: [-0.35, 0.12, 0] },
  ];
  const brown = "#6d563f";
  const prims: Prim[] = [
    { bone: "body", a: [0, 0, -0.05], r: 0.4, r3: [0.42, 0.4, 0.56], color: brown },
    { bone: "head", a: [0, 0.35, 0.35], r: 0.33, color: brown },
    { bone: "body", a: [0, -0.02, -0.5], b: [0, 0, -0.95], r: 0.18, r2: 0.05, color: "#4c3a2a" },
  ];
  const rig = buildSkeleton(bones);
  const voxel = res(graphics, 0.038);
  const geo = buildSkinGeometry(`owl-${voxel}`, {
    bones, prims, voxel, blend: 0.1,
    paints: [
      { c: [0.13, 0.37, 0.64], r: [0.17, 0.19, 0.14], color: "#e9dcc0" },
      { c: [-0.13, 0.37, 0.64], r: [0.17, 0.19, 0.14], color: "#e9dcc0" },
      { c: [0, -0.15, 0.4], r: [0.3, 0.3, 0.25], color: "#cdb995", soft: 0.4 },
    ],
  });
  addSkinned(rig, geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  for (const m of [-1, 1]) {
    attach(rig, "head", sphere, new THREE.MeshStandardMaterial({ color: "#ffb31a", emissive: "#b86a00" }), [m * 0.13, 0.39, 0.65], [0.085, 0.085, 0.04]);
    attach(rig, "head", sphere, eyeMat(), [m * 0.13, 0.39, 0.685], [0.042, 0.042, 0.02]);
    attach(rig, "head", new THREE.ConeGeometry(0.08, 0.26, 8), std(brown, 0.9), [m * 0.22, 0.67, 0.34], [1, 1, 0.5], [0, 0, -m * 0.5]);
    const side = m > 0 ? "wingL" : "wingR";
    const s = new THREE.Vector3(m, 1, 1);
    attach(rig, side, wingGeometry(1.55, 0.66), new THREE.MeshStandardMaterial({ color: "#54402e", roughness: 0.95, side: THREE.DoubleSide }), [m * 0.3, 0.12, 0.05], [s.x, 1, 1], [-Math.PI / 2, 0, 0]);
  }
  attach(rig, "head", new THREE.ConeGeometry(0.06, 0.16, 8), std("#d9922f", 0.4), [0, 0.3, 0.68], [1, 1, 1], [Math.PI - 0.5, 0, 0]);
  return {
    group: rig.group,
    flap(t: number, speed: number) {
      const a = Math.sin(t * speed) * 0.6 + 0.1;
      rig.bones.wingL.rotation.z = a;
      rig.bones.wingR.rotation.z = -a;
    },
  };
}

// Жители леса: у каждого свой распорядок. Замечают крысёнка и прячутся от хищников.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { refs, useGame } from "./store";
import { live } from "./extras";
import { groundHeight } from "./world";
import { createRatRig, defaultInput, PALETTES, type Emote } from "./models/ratRig";

interface Step { at: [number, number]; dur: number; doing: string; emote?: Emote; gnaw?: boolean; carry?: boolean }
interface Def { name: string; look: "elder" | "mila"; scale: number; speed: number; home: [number, number]; steps: Step[] }

const roam = (name: string, look: "elder" | "mila", home: [number, number], pts: [number, number][], doing: string): Def =>
  ({ name, look, scale: 0.75, speed: 1.8, home, steps: pts.map((at, i) => ({ at, dur: 4, doing, emote: i % 2 ? "think" : "lookFar", gnaw: i % 3 === 2 })) });

const VILLAGERS: Def[] = [
  roam("Бурый", "elder", [0, 20], [[2, 10], [1, -10], [-3, 4], [2, 24]], "несёт дозор"),
  roam("Лада", "mila", [-14, 46], [[-28, 52], [-30, 20], [-10, 12], [6, 44]], "ищет ягоды"),
  roam("Крот", "elder", [16, 38], [[20, 36], [14, 44]], "зовёт учеников"),
  { name: "Гнеда", look: "mila", scale: 0.8, speed: 1.5, home: [1, 33], steps: [
    { at: [12, 27], dur: 6, doing: "собирает семена", gnaw: true },
    { at: [1, 33], dur: 3, doing: "несёт запасы в нору", carry: true },
  ] },
  { name: "Тук", look: "elder", scale: 0.9, speed: 1.2, home: [-2, 33], steps: [
    { at: [-12, 30], dur: 7, doing: "перегрызает ветки", gnaw: true },
    { at: [-4, 29], dur: 5, doing: "чинит вход в нору", carry: true, gnaw: true },
    { at: [3, 30], dur: 4, doing: "отдыхает и болтает", emote: "explain" },
  ] },
  { name: "Пим", look: "mila", scale: 0.55, speed: 2.8, home: [-2, 32], steps: [
    { at: [-3, 40], dur: 1, doing: "играет в догонялки", emote: "excited" },
    { at: [5, 38], dur: 1, doing: "играет в догонялки", emote: "excited" },
    { at: [2, 25], dur: 2, doing: "высматривает жуков", emote: "lookFar" },
  ] },
  { name: "Ула", look: "elder", scale: 0.85, speed: 1.3, home: [8, 55], steps: [
    { at: [10, 60], dur: 9, doing: "ловит у пруда водяные семена", emote: "think" },
    { at: [8, 55], dur: 5, doing: "сушит улов", gnaw: true, carry: true },
  ] },
];

function Villager({ d }: { d: Def }) {
  const graphics = useGame((s) => s.graphics);
  const rat = useMemo(() => {
    const r = createRatRig(graphics === "ultra" ? "medium" : graphics, PALETTES[d.look], d.look);
    r.rig.group.scale.setScalar(d.scale);
    return r;
  }, [graphics, d]);
  useEffect(() => () => rat.dispose(), [rat]);
  const g = useRef<THREE.Group>(null);
  const load = useRef<THREE.Mesh>(null);
  const input = useRef(defaultInput());
  const st = useRef({ x: d.home[0], z: d.home[1], i: 0, wait: 0 });

  useFrame((state, raw) => {
    const o = g.current;
    if (!o) return;
    const s = st.current, p = refs.player, dt = Math.min(raw, 0.05);
    const step = d.steps[s.i];
    const danger = refs.predators.some((e) => Math.hypot(e.x - s.x, e.z - s.z) < 9);
    const near = !danger && Math.hypot(p.x - s.x, p.z - s.z) < 2.2;
    live.folk[d.name] = { x: s.x, z: s.z };
    const [tx, tz] = danger ? d.home : step.at;
    const dist = Math.hypot(tx - s.x, tz - s.z);
    let speed = 0;
    let face: number | null = null;
    if (near) face = Math.atan2(p.x - s.x, p.z - s.z);
    else if (dist > 0.3) {
      speed = d.speed * (danger ? 2.2 : 1);
      const m = Math.min(dist, speed * dt);
      s.x += ((tx - s.x) / dist) * m;
      s.z += ((tz - s.z) / dist) * m;
      face = Math.atan2(tx - s.x, tz - s.z);
    } else if (!danger && (s.wait += dt) > step.dur) {
      s.wait = 0;
      s.i = (s.i + 1) % d.steps.length;
    }
    if (face !== null) o.rotation.y += Math.atan2(Math.sin(face - o.rotation.y), Math.cos(face - o.rotation.y)) * Math.min(1, dt * 8);
    const y = groundHeight(s.x, s.z);
    o.position.set(s.x, y, s.z);
    o.visible = !(danger && dist <= 0.3); // спрятался в норе
    if (load.current) load.current.visible = !!step.carry;
    if (o.position.distanceToSquared(state.camera.position) > 2500) return;
    const inp = input.current;
    const busy = !speed && !near;
    inp.speed = speed;
    inp.sprint = danger;
    inp.floorY = y;
    inp.gnaw = busy && !!step.gnaw;
    inp.emote = near ? "wave" : danger ? "fear" : busy ? step.emote ?? "idle" : "idle";
    rat.update(dt, state.clock.elapsedTime + d.scale * 20, inp);
  });

  return (
    <group ref={g}>
      <primitive object={rat.rig.group} />
      <mesh ref={load} position={[0, 0.55 * d.scale, 0.38 * d.scale]} castShadow>
        <dodecahedronGeometry args={[0.11 * d.scale]} />
        <meshStandardMaterial color="#c99a45" roughness={0.8} />
      </mesh>
    </group>
  );
}

export const Villagers = () => <>{VILLAGERS.map((d) => <Villager key={d.name} d={d} />)}</>;

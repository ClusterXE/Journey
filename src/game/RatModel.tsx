import * as THREE from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { refs, useGame } from "./store";
import { createRatRig, defaultInput, PALETTES } from "./models/ratRig";
import { ROLL_TIME } from "./Player";
import { groundHeight } from "./world";

// Пип: скелет + скиннинг, ходьба на задних лапах, галоп на четырёх при ускорении
export function RatModel({ furLevel }: { furLevel: string }) {
  const rat = useMemo(() => createRatRig(furLevel, PALETTES.hero, "hero", true), [furLevel]);
  const input = useRef(defaultInput());
  const roll = useRef<THREE.Group>(null);
  useEffect(() => () => rat.dispose(), [rat]);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const p = refs.player;
    const g = useGame.getState();
    const inp = input.current;
    const staged = !!g.dialogue || g.phase === "intro";

    const climbing = !!p.climb && !staged;
    inp.climb = climbing ? 1 : 0;
    inp.climbPhase = p.climbPhase;
    inp.speed = climbing ? 0 : p.speed;
    inp.sprint = p.runPose && !staged;
    inp.sneak = p.sneaking && !staged;
    inp.grounded = p.grounded || climbing;
    inp.vy = p.vy;
    inp.gnaw = p.gnawing && !staged;
    inp.bite = p.biteT > 0 && !staged ? p.biteT / 0.38 : 0;
    inp.scared = g.chased;
    inp.floorY = climbing ? groundHeight(p.x, p.z) : p.y; // на стене хвост свисает вниз
    inp.crouch = 0;
    inp.lookYaw = 0;
    inp.talking = false;
    inp.emote = "idle";

    if (g.phase === "intro") {
      inp.emote = refs.intro.emote;
      inp.crouch = refs.intro.crouch;
      inp.talking = refs.talking === "hero";
    } else if (g.dialogue) {
      const line = g.dialogue.lines[g.dialogue.index];
      const mine = line?.speaker === "hero";
      inp.talking = refs.talking === "hero";
      inp.emote = mine ? line.emote ?? "explain" : line.react ?? (g.dialogue.index % 3 === 1 ? "nod" : "idle");
      inp.crouch = g.dialogue.npcId === "beetle" ? 0.65 : 0;
    }
    if (!staged && p.actT > 0) inp.emote = p.act === "drink" ? "reflect" : p.act === "rest" ? "think" : "wash";
    const rolling = !staged && p.rollT > 0 ? 1 - p.rollT / ROLL_TIME : 0;
    const flipping = !staged && p.flipT > 0 && p.flipT < 1 ? p.flipT : 0;
    const u = flipping || rolling;
    // группировка: поджать лапы и свернуться
    inp.tuck = u ? Math.min(1, Math.sin(Math.PI * u) * 1.8) : 0;
    rat.update(dt, state.clock.elapsedTime, inp);
    // сальто вперёд вокруг центра тела; перекат — вокруг низкой оси, спиной по земле
    const e = u * u * (3 - 2 * u);
    const a = e * Math.PI * 2;
    const pivot = rolling ? 0.34 : 0.55;
    const dip = rolling ? Math.sin(Math.PI * u) * 0.08 : 0;
    const lean = a + p.tilt;
    roll.current?.rotation.set(lean, 0, 0);
    roll.current?.position.set(0, pivot * (1 - Math.cos(lean)) - dip - p.sink, -pivot * Math.sin(lean));
  });

  return <group ref={roll}><primitive object={rat.rig.group} /></group>;
}

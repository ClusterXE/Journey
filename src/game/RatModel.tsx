import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { refs, useGame } from "./store";
import { createRatRig, defaultInput, PALETTES } from "./models/ratRig";

// Шустрик: скелет + скиннинг, ходьба на задних лапах, галоп на четырёх при ускорении
export function RatModel({ furLevel }: { furLevel: string }) {
  const rat = useMemo(() => createRatRig(furLevel, PALETTES.hero, "hero", true), [furLevel]);
  const input = useRef(defaultInput());
  useEffect(() => () => rat.dispose(), [rat]);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const p = refs.player;
    const g = useGame.getState();
    const inp = input.current;
    const staged = !!g.dialogue || g.phase === "intro";

    inp.speed = p.speed;
    inp.sprint = p.sprinting && !staged;
    inp.sneak = p.sneaking && !staged;
    inp.grounded = p.grounded;
    inp.vy = p.vy;
    inp.gnaw = p.gnawing && !staged;
    inp.bite = p.biteT > 0 && !staged ? p.biteT / 0.38 : 0;
    inp.scared = g.chased;
    inp.floorY = p.y;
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
    rat.update(dt, state.clock.elapsedTime, inp);
  });

  return <primitive object={rat.rig.group} />;
}

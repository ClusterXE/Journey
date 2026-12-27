import * as THREE from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { refs, useGame } from "./store";
import { createRatRig, defaultInput, PALETTES } from "./models/ratRig";
import { ROLL_TIME } from "./Player";
import { groundHeight } from "./world";
import { anim, fishing, playAnim, rodTip, type ActKind } from "./anim/state";
import { createProps, ROD_LENGTH } from "./anim/props";
import { liftPhase } from "./anim/poses";
import { hunt } from "./grotto/hunt";
import { waterLevel } from "./water";

const FISH_KIND = { idle: "fishIdle", cast: "fishCast", wait: "fishWait", bite: "fishBite", pull: "fishPull", win: "fishWin", fail: "fishFail" } as const;

const posA = new THREE.Vector3(), posB = new THREE.Vector3(), posC = new THREE.Vector3(), quat = new THREE.Quaternion();

/** какое действие сейчас показывает крысёнок */
function currentAct(): ActKind | null {
  const p = refs.player, g = useGame.getState();
  if (g.phase !== "playing" || g.dialogue || p.climb || p.rollT > 0 || (p.flipT > 0 && p.flipT < 1)) return null;
  if (p.actT > 0 && (p.act === "bathe" || p.act === "rest" || p.act === "drink" || p.act === "eat" || p.act === "strike")) return p.act;
  if (p.crawl) return null;
  if (anim.kind) return anim.kind;
  if (g.panel === "fishing") return FISH_KIND[fishing.phase];
  if (p.swim) return "swim";
  if (hunt.left > 0 && p.underground) return "net";
  if (g.carry && p.grounded) return "carry";
  return null;
}

// Пип: скелет + скиннинг, ходьба на задних лапах, галоп на четырёх при ускорении
export function RatModel({ furLevel }: { furLevel: string }) {
  const rat = useMemo(() => createRatRig(furLevel, PALETTES.hero, "hero", true), [furLevel]);
  const props = useMemo(() => createProps(), []);
  const input = useRef(defaultInput());
  const roll = useRef<THREE.Group>(null);
  const act = useRef({ kind: null as ActKind | null, t: 0, carried: useGame.getState().carry });
  useEffect(() => () => rat.dispose(), [rat]);
  useEffect(() => {
    rat.rig.group.add(props.root);
    return () => { rat.rig.group.remove(props.root); };
  }, [rat, props]);
  useEffect(() => () => props.dispose(), [props]);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const p = refs.player;
    const g = useGame.getState();
    const inp = input.current;
    const staged = !!g.dialogue || g.phase === "intro";

    // взял или отдал ящик (в том числе из разговора) — анимация подъёма или выгрузки
    const a = act.current;
    if (g.carry !== a.carried && !g.dialogue) {
      a.carried = g.carry;
      if (g.phase === "playing") playAnim(g.carry ? "lift" : "putdown", 1.15);
    }

    const climbing = !!p.climb && !staged;
    inp.climb = climbing ? 1 : 0;
    inp.climbPhase = p.climbPhase;
    inp.speed = climbing ? 0 : p.speed;
    inp.sprint = p.runPose && !staged && !p.swim && !g.carry;
    inp.sneak = p.sneaking && !staged && !p.swim;
    inp.grounded = p.grounded || climbing;
    inp.vy = p.vy;
    inp.gnaw = p.gnawing && !staged;
    inp.bite = p.biteT > 0 && !staged ? p.biteT / 0.38 : 0;
    inp.scared = g.chased;
    // на стене хвост свисает вниз, в воде — держится у поверхности
    inp.floorY = climbing ? groundHeight(p.x, p.z) : p.swim ? Math.max(p.y, waterLevel(p.underground) - 0.1) : p.y;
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

    const kind = currentAct();
    if (kind !== a.kind) { a.kind = kind; a.t = 0; } else a.t += dt;
    inp.act = kind;
    inp.actT = kind?.startsWith("fish") ? fishing.t : a.t;
    inp.actK = anim.kind && kind === anim.kind ? anim.t / anim.dur : 0;
    inp.tilt = p.tilt;

    const rolling = !staged && p.rollT > 0 ? 1 - p.rollT / ROLL_TIME : 0;
    const flipping = !staged && p.flipT > 0 && p.flipT < 1 ? p.flipT : 0;
    const u = flipping || rolling;
    // группировка: поджать лапы и свернуться
    inp.tuck = u ? Math.min(1, Math.sin(Math.PI * u) * 1.8) : 0;
    rat.update(dt, state.clock.elapsedTime, inp);
    // сальто вперёд вокруг центра тела; перекат — вокруг низкой оси, спиной по земле
    const e = u * u * (3 - 2 * u);
    const ang = e * Math.PI * 2;
    const pivot = rolling ? 0.34 : 0.55;
    const dip = rolling ? Math.sin(Math.PI * u) * 0.08 : 0;
    const lean = ang + p.tilt;
    roll.current?.rotation.set(lean, 0, 0);
    roll.current?.position.set(0, pivot * (1 - Math.cos(lean)) - dip - p.sink, -pivot * Math.sin(lean));

    // ── предметы ──
    const fishingNow = !!kind?.startsWith("fish");
    props.rod.visible = fishingNow;
    props.pick.visible = kind === "mine";
    props.knife.visible = kind === "cut";
    props.net.visible = kind === "net" || kind === "swipe";
    props.berry.visible = kind === "eat";
    props.match.visible = kind === "strike";
    const handy = [props.rod, props.pick, props.knife, props.net, props.match].find((o) => o.visible);
    if (handy) {
      rat.anchor("handR", posA, quat);
      handy.position.copy(posA);
      handy.rotation.set(rat.pose.tool, 0, 0);
    }
    if (props.berry.visible) {
      rat.anchor("handR", posA, quat);
      rat.anchor("handL", posB, quat);
      props.berry.position.copy(posA).add(posB).multiplyScalar(0.5);
      props.berry.position.y += 0.035;
    }
    if (fishingNow) {
      props.rod.updateWorldMatrix(true, false);
      rodTip.set(0, ROD_LENGTH - 0.1, 0).applyMatrix4(props.rod.matrixWorld);
    }

    const moving = kind === "lift" || kind === "putdown";
    props.crate.visible = g.phase !== "menu" && !p.crawl && (g.carry || moving);
    if (props.crate.visible) {
      rat.anchor("chest", posA, quat);
      posB.set(0, -0.02, -0.3).applyQuaternion(quat).add(posA); // место за спиной
      let back = 1;
      if (moving) {
        const k = inp.actK ?? 0;
        const ph = liftPhase(kind === "lift" ? k : 1 - k);
        back = ph.back;
        // пол → над головой → за спину
        posC.set(0, 0.17, 0.52).lerp(posA.set(0, 1.42, 0.12), ph.up).lerp(posB, ph.back);
        props.crate.position.copy(posC);
      } else props.crate.position.copy(posB);
      props.crate.quaternion.identity().slerp(quat, back);
      props.straps.visible = back > 0.9;
    }
  });

  return <group ref={roll}><primitive object={rat.rig.group} /></group>;
}

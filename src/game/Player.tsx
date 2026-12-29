import { pads, padLift } from "./pads";
import { cx, END_Z, CAIRNS } from "./gorge";
import { PLATFORMS, BLIGHTS, biteBlight } from "./blight";
import "./cines";
import { storyDialogue, villagerDialogue, live, LOOT } from "./extras";
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { refs, useGame, objectiveFor, toggleSneak, STAMINA_MAX } from "./store";
import { grottoSpots, grottoInteract } from "./grotto/logic";
import { tryGrab, updateClimb, dropClimb, rockTop } from "./climb";
import { groundHeight, terraceHeight, BURROW_PORTALS, GNAW_SPOTS, SEEDS, ITEMS, NPC_SPOTS, PLACES, RACE_POINTS, RACE_LIMIT, POND, grassDensity, streamDistance } from "./world";
import { caveFloor as burrowFloor, caveSdf, LAKE } from "./cave";
import { collide, collideCave, cameraFreeFraction } from "./collision";
import { playStep, playJump, playGnaw, playPickup, playQuest, playHurt } from "./audio";
import { RatModel } from "./RatModel";
import { pierFloor } from "./water";
import { animLocked, burst, playAnim, resetAnim, tickAnim } from "./anim/state";
import { beginStage, dialogueCamera, setFov, stage } from "./cine";

const WIND_RECOVER = 30; // порог сил, после которого снова можно разгоняться (Shift отпущен)
const WIND_RECOVER_HELD = 50; // если Shift всё ещё зажат — ждём дольше, чтобы не «качало» между шагом и бегом
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
const FLIP_TIME = 0.55;
export const ROLL_TIME = 0.6;
/** минимальный перепад высоты «откуда прыгнул → куда приземлился» для переката, м */
const ROLL_DROP = 0.8;
const PICKUP: Record<string, string> = { acorn: "Жёлудь", crystal: "Кристалл грота", trinket: "Диковинка" };

interface Interact { kind: string; id: string; x: number; y: number; z: number; label: string }

export function Player({ furLevel }: { furLevel: string }) {
  const group = useRef<THREE.Group>(null);
  const { gl, camera } = useThree();
  const syncT = useRef(0);
  const stepT = useRef(0);
  const gnawSndT = useRef(0);
  const gnawHudT = useRef(0);
  const lastHudProg = useRef(-1);
  const lastDrink = useRef(-100);
  const regenT = useRef(0);
  const ePressed = useRef(false);
  const camSnap = useRef(false);
  const camHeight = useRef(1.3);
  const camNear = useRef(0.92);

  useEffect(() => {
    const mark = (e: KeyboardEvent, v: boolean) => {
      const k = (e.key || "").toLowerCase();
      const code = (e.code || "").toLowerCase();
      if (k) refs.keys[k] = v;
      if (code) refs.keys[code] = v;
      // дубли для русской раскладки по физическому коду
      if (code === "keyw") { refs.keys["w"] = v; refs.keys["ц"] = v; }
      if (code === "keys") { refs.keys["s"] = v; refs.keys["ы"] = v; }
      if (code === "keya") { refs.keys["a"] = v; refs.keys["ф"] = v; }
      if (code === "keyd") { refs.keys["d"] = v; refs.keys["в"] = v; }
      if (code === "keye") { refs.keys["e"] = v; refs.keys["у"] = v; }
      if (code === "keyf" || code === "keyg") { refs.keys["f"] = v; refs.keys["а"] = v; refs.keys["keyf"] = v; }
      if (code === "keyg") { refs.keys["g"] = v; refs.keys["п"] = v; }
      if (code === "keyc") { refs.keys["c"] = v; refs.keys["с"] = v; }
      if (code.startsWith("shift")) refs.keys["shift"] = v;
      if (code === "space") refs.keys[" "] = v;
    };
    const down = (e: KeyboardEvent) => {
      mark(e, true);
      const code = (e.code || "").toLowerCase();
      const k = (e.key || "").toLowerCase();
      const isE = code === "keye" || k === "e" || k === "у" || k === "enter";
      const isC = code === "keyc" || k === "c" || k === "с" || code.startsWith("control");
      const isSpace = code === "space" || k === " ";
      const isBite = code === "keyf" || code === "keyg" || k === "f" || k === "а" || k === "g" || k === "п";
      if (isBite && !(e as any).repeat && useGame.getState().phase === "playing") refs.player.biteQueued = true;
      // в диалоге E обрабатывает плашка реплик — иначе разговор тут же начинался заново
      if (isE && !(e as any).repeat && !useGame.getState().dialogue && useGame.getState().phase === "playing") ePressed.current = true;
      if (isC && !(e as any).repeat && useGame.getState().phase === "playing") toggleSneak();
      if (isSpace) {
        const p = refs.player;
        if (p.climb) {
          if (!e.repeat) p.climbJump = true;
        } else if (animLocked()) {
          // руки заняты — не прыгаем
        } else if (p.grounded && useGame.getState().phase === "playing" && !useGame.getState().dialogue && !useGame.getState().travel) {
          p.vy = p.sneaking ? 5 : 6.8;
          p.grounded = false;
          p.takeoffY = p.y;
          p.jumped = true;
          playJump();
        } else if (!e.repeat && !p.doubled && useGame.getState().phase === "playing" && !useGame.getState().dialogue) {
          p.vy = 7.5; p.doubled = true; p.flipT = 0.001; playJump();
        }
        e.preventDefault();
      }
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", "space"].includes(code)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => { mark(e, false); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    const canvas = gl.domElement;
    let dragging = false; let lx = 0, ly = 0;
    const onClick = () => {
      if (useGame.getState().phase === "playing" && !useGame.getState().dialogue) {
        try { (canvas as any).requestPointerLock?.(); } catch {}
      }
    };
    const onMove = (e: MouseEvent) => {
      const locked = (document as any).pointerLockElement === canvas;
      if (locked) {
        refs.cam.yaw -= e.movementX * 0.0026 * useGame.getState().sens;
        refs.cam.pitch = THREE.MathUtils.clamp(refs.cam.pitch - e.movementY * 0.0022 * useGame.getState().sens * (useGame.getState().invertY ? -1 : 1), -1.1, 0.5);
      } else if (dragging) {
        refs.cam.yaw -= (e.clientX - lx) * 0.005;
        refs.cam.pitch = THREE.MathUtils.clamp(refs.cam.pitch - (e.clientY - ly) * 0.004 * (useGame.getState().invertY ? -1 : 1), -1.1, 0.5);
        lx = e.clientX; ly = e.clientY;
      }
    };
    const dDown = (e: MouseEvent) => {
      dragging = true; lx = e.clientX; ly = e.clientY;
      // ЛКМ как запасной вариант действий (если клавиатура неудобна)
      if (e.button === 0) {
        const locked = (document as any).pointerLockElement === canvas;
        const cur: any = refs.interact;
        if (useGame.getState().phase === "playing" && !useGame.getState().dialogue && cur) {
          if (cur.kind === "gnaw") refs.keys["mousegnaw"] = true;
          else if (locked) ePressed.current = true;
        }
      }
    };
    const dUp = (e?: MouseEvent) => { dragging = false; refs.keys["mousegnaw"] = false; void e; };
    const wheel = (e: WheelEvent) => { refs.cam.dist = THREE.MathUtils.clamp(refs.cam.dist + e.deltaY * 0.005, 2.5, 9); };
    let tx = 0, ty = 0;
    const tStart = (e: TouchEvent) => { const t = e.touches[0]; tx = t.clientX; ty = t.clientY; };
    const tMove = (e: TouchEvent) => {
      const t = e.touches[0];
      refs.cam.yaw -= (t.clientX - tx) * 0.006;
      refs.cam.pitch = THREE.MathUtils.clamp(refs.cam.pitch - (t.clientY - ty) * 0.005, -1.1, 0.5);
      tx = t.clientX; ty = t.clientY;
    };
    // залипшие клавиши (выход из fullscreen / сворачивание / Esc) — сбрасываем всё
    const clearKeys = () => {
      for (const key of Object.keys(refs.keys)) refs.keys[key] = false;
      ePressed.current = false;
      refs.player.biteQueued = false;
    };
    const onBlur = () => clearKeys();
    const onVis = () => { if (document.hidden) clearKeys(); };
    const onFull = () => clearKeys();
    const onLock = () => {
      if ((document as any).pointerLockElement !== canvas) clearKeys();
      else clearKeys();
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("fullscreenchange", onFull);
    document.addEventListener("pointerlockchange", onLock);
    canvas.addEventListener("click", onClick);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mousedown", dDown);
    window.addEventListener("mouseup", dUp);
    canvas.addEventListener("wheel", wheel as any, { passive: true });
    canvas.addEventListener("touchstart", tStart, { passive: true });
    canvas.addEventListener("touchmove", tMove, { passive: true });
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("fullscreenchange", onFull);
      document.removeEventListener("pointerlockchange", onLock);
      canvas.removeEventListener("click", onClick);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mousedown", dDown);
      window.removeEventListener("mouseup", dUp);
      canvas.removeEventListener("wheel", wheel as any);
      canvas.removeEventListener("touchstart", tStart);
      canvas.removeEventListener("touchmove", tMove);
    };
  }, [gl]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const st = useGame.getState();
    const p = refs.player;
    refs.time += dt;
    tickAnim(dt);
    if (st.phase !== "playing") {
      if (st.phase !== "intro") resetAnim();
      // в прологе позицию задаёт режиссёр
      if (group.current) {
        group.current.position.set(p.x, p.y, p.z);
        group.current.rotation.set(0, p.yaw, 0);
      }
      ePressed.current = false;
      return;
    }
    if (st.dialogue) {
      if (stage.key !== st.dialogue.npcId) beginStage(st.dialogue.npcId);
    } else if (stage.key) {
      // после разговора камера остаётся за спиной, лицом к собеседнику (после кат-сцены — как была)
      if (stage.key !== "cine") refs.cam.yaw = Math.atan2(stage.nx - stage.hx, stage.nz - stage.hz);
      stage.key = null;
    }
    if (p.crawl) { // ползёт в лазу: движением и камерой управляет grotto/DepthsScene
      group.current?.position.set(p.x, p.y, p.z);
      group.current?.rotation.set(0, p.yaw, 0);
      group.current?.scale.setScalar(0.68); // в тесном ходу крысёнок прижимается
      ePressed.current = false; p.biteQueued = false;
      return;
    }
    group.current?.scale.setScalar(1);
    const inDialogue = !!st.dialogue;
    if (st.travel || p.actT > 0) { // идёт переход: управление отключено
      for (const key of Object.keys(refs.keys)) refs.keys[key] = false;
      ePressed.current = false; p.biteQueued = false; p.vx = p.vz = 0; p.iframes = Math.max(p.iframes, 3);
    }
    if (inDialogue) { dropClimb(); p.climbJump = false; }
    if (p.climbCd > 0) p.climbCd -= dt;
    // стойка, выбранная в прыжке, применяется только на земле
    if (p.sneakQueued && p.grounded && !p.climb) { p.sneaking = !p.sneaking; p.sneakQueued = false; }

    const k = refs.keys;
    const fwdIn = (k["keyw"] || k["w"] || k["ц"] || k["arrowup"] ? 1 : 0) - (k["keys"] || k["s"] || k["ы"] || k["arrowdown"] ? 1 : 0);
    const sideIn = (k["keyd"] || k["d"] || k["в"] || k["arrowright"] ? 1 : 0) - (k["keya"] || k["a"] || k["ф"] || k["arrowleft"] ? 1 : 0);
    const sprintHeld = !!(k["shift"] || k["shiftleft"] || k["shiftright"]);
    const sprintIntent = sprintHeld && fwdIn > 0 && !p.sneaking && !inDialogue;
    const stamina = st.stamina;
    // Усталость с гистерезисом: силы на нуле → крысёнок остаётся в беговой стойке, но идёт шагом,
    // пока силы не вернутся до порога. Без гистерезиса скорость и стойка дёргались на границе.
    if (p.winded && stamina >= (sprintHeld ? WIND_RECOVER_HELD : WIND_RECOVER)) p.winded = false;
    // в воздухе бег не включить и не выключить: действует то, что было при отрыве
    const canSprint = (p.grounded ? sprintIntent : p.airSprint) && !p.winded && stamina > 0 && !st.carry && !p.swim;
    if (p.grounded) p.airSprint = canSprint;

    let targetSpeed = 0;
    if (!inDialogue && !animLocked() && (fwdIn !== 0 || sideIn !== 0)) {
      targetSpeed = p.sneaking ? 2.2 : canSprint ? 7.4 : 4.6;
      if (!p.underground && streamDistance(p.x, p.z) < 2.5) targetSpeed *= 0.7;
      if (!p.underground && Math.hypot(p.x - POND.x, p.z - POND.z) < POND.r) targetSpeed *= 0.6;
      if (p.underground && Math.hypot(p.x - LAKE.x, p.z - LAKE.z) < LAKE.r) targetSpeed *= 0.7;
      if (p.z < -55 && !p.underground) targetSpeed *= 0.85;
      if (st.carry) targetSpeed *= 0.82; // с ящиком за спиной
    }
    const accel = p.grounded ? 14 : 5;
    const moveYaw = refs.cam.yaw;
    let wishX = 0, wishZ = 0;
    if (targetSpeed > 0) {
      const len = Math.hypot(fwdIn, sideIn) || 1;
      // правый вектор = yaw - 90° (без инверсии: D — вправо)
      const fx = Math.sin(moveYaw) * (fwdIn / len) + Math.sin(moveYaw - Math.PI / 2) * (sideIn / len);
      const fz = Math.cos(moveYaw) * (fwdIn / len) + Math.cos(moveYaw - Math.PI / 2) * (sideIn / len);
      // крутой подъём замедляет, склон вниз — нет
      if (!p.underground && p.grounded) {
        const rise = (groundHeight(p.x + fx * 0.6, p.z + fz * 0.6) - groundHeight(p.x, p.z)) / 0.6;
        if (rise > 0.5) targetSpeed *= 1 - Math.min(1, (rise - 0.5) / 1.1) * 0.42;
      }
      wishX = fx * targetSpeed;
      wishZ = fz * targetSpeed;
    }
    p.vx = THREE.MathUtils.lerp(p.vx, wishX, Math.min(1, accel * dt * 0.35));
    p.vz = THREE.MathUtils.lerp(p.vz, wishZ, Math.min(1, accel * dt * 0.35));
    if (inDialogue) {
      // подходим на своё место напротив собеседника
      const dx = stage.hx - p.x, dz = stage.hz - p.z;
      const d = Math.hypot(dx, dz);
      // в кат-сцене собеседника нет — никуда не идём
      const v = d > 0.04 && st.dialogue?.npcId !== "cine" ? Math.min(3, d * 4) : 0;
      p.vx = d > 0.001 ? (dx / d) * v : 0;
      p.vz = d > 0.001 ? (dz / d) * v : 0;
    }
    p.speed = Math.hypot(p.vx, p.vz);
    // p.sprinting — реальный быстрый бег (шум, поле зрения); p.runPose — беговая стойка на четырёх лапах
    p.sprinting = canSprint && p.speed > 4.5;
    if (p.grounded) p.runPose = sprintIntent && p.speed > (p.runPose ? 0.5 : 2.5);

    let newStam = stamina;
    if (canSprint && p.speed > 1) {
      newStam = Math.max(0, stamina - dt * (st.flags.squirrelDone ? 8 : 16));
      if (newStam <= 0) p.winded = true;
    } else {
      // на бегу «через усталость» силы возвращаются медленнее, чем в покое
      newStam = Math.min(STAMINA_MAX, stamina + dt * (st.flags.g_flask ? 1.35 : 1) * (p.climb ? 0 : p.sneaking ? 15 : p.winded && p.runPose ? 7 : 12));
    }
    let hidden = false;
    const wasGrounded = p.grounded;
    // зацепиться за уступ или валун, если игрок идёт прямо на него
    if (!p.climb && !p.underground && !inDialogue && !st.carry && !animLocked() && fwdIn > 0 && stamina > 8 && tryGrab(wishX, wishZ, dt)) {
      p.runPose = false; p.airSprint = false; p.flipT = 0; p.rollT = 0;
    }
    if (p.climb) {
      const drain = updateClimb(fwdIn, sideIn, newStam, dt);
      newStam = Math.max(0, newStam - drain * (st.flags.squirrelDone ? 0.5 : 1) * dt);
    } else {
      p.climbJump = false;
      p.vy -= 22 * dt;
      if (p.vy < -18) p.vy = -18;

      let nx = p.x + p.vx * dt;
      let nz = p.z + p.vz * dt;
      let ny = p.y + p.vy * dt;

      if (!p.underground && !inDialogue) {
        const c = collide(p, nx, ny, nz);
        nx = c.x; nz = c.z; hidden = c.hidden;
      } else if (p.underground && !inDialogue) {
        const c = collideCave(p, nx, nz, !refs.gnawed.has("blockage"));
        if (c.x !== nx || c.z !== nz) { p.vx *= 0.6; p.vz *= 0.6; }
        nx = c.x; nz = c.z;
      }

      // уступы террас непроходимы пешком: их нужно перепрыгнуть
      if (!p.underground && !inDialogue) {
        const wall = (tx: number, tz: number) => {
          // валуны: щупаем чуть впереди — это толщина тела
          const mx = tx - p.x, mz = tz - p.z, ml = Math.hypot(mx, mz) || 1;
          const ahead = rockTop(tx + (mx / ml) * 0.22, tz + (mz / ml) * 0.22);
          if (pads().some((f) => f.kind !== "bridge" && Math.hypot(tx - f.x, tz - f.z) < f.r && Math.hypot(p.x - f.x, p.z - f.z) >= f.r && p.y < groundHeight(f.x, f.z) + f.h - 0.3)) return true;
          if (ahead - p.y > (p.grounded ? (ml + 0.22) * 1.25 : 0.12 + Math.max(0, p.vy) * dt)
            && ahead > rockTop(p.x + (mx / ml) * 0.22, p.z + (mz / ml) * 0.22) + 0.004) return true;
          const rise = groundHeight(tx, tz) - p.y;
          const run = Math.hypot(tx - p.x, tz - p.z);
          if (rise <= (p.grounded ? Math.max(0.04, run * 1.35) : 0.2 + Math.max(0, p.vy) * dt)) return false;
          return Math.abs(terraceHeight(tx, tz) - terraceHeight(p.x, p.z)) > 0.02;
        };
        if (wall(nx, nz)) {
          if (!wall(nx, p.z)) { nz = p.z; p.vz = 0; }
          else if (!wall(p.x, nz)) { nx = p.x; p.vx = 0; }
          else { nx = p.x; nz = p.z; p.vx = p.vz = 0; }
        }
      }

      let floorY = p.underground ? burrowFloor(nx, nz) : groundHeight(nx, nz);
      // мостки на озере: по настилу можно ходить
      if (p.underground && p.y >= pierFloor(nx, nz) - 0.3) floorY = Math.max(floorY, pierFloor(nx, nz));
      if (!p.underground) {
        const rock = rockTop(nx, nz);
        if (rock > floorY && p.y >= rock - 0.45) floorY = rock;
      }
      if (!p.underground)
        for (const f of [...PLATFORMS, ...pads()]) {
          const top = groundHeight(f.x, f.z) + f.h;
          if (top > floorY && p.y >= top - 0.3 && Math.hypot(nx - f.x, nz - f.z) < f.r) floorY = top;
        }
      if (ny <= floorY) { ny = floorY; p.vy = 0; p.grounded = true; }
      // на спуске по склону лапы «прилипают» к земле — иначе крысёнок парит и дёргает анимацию полёта
      else if (wasGrounded && p.vy <= 0 && ny - floorY < 0.1 + Math.hypot(nx - p.x, nz - p.z) * 1.5) { ny = floorY; p.vy = 0; p.grounded = true; }
      else p.grounded = ny - floorY < 0.05;

      p.x = nx; p.z = nz; p.y = ny;
    }
    if (newStam !== stamina) st.set({ stamina: newStam });

    // переворот в воздухе и перекат: перекат — только если прыгали с возвышенности
    if (p.flipT > 0) p.flipT = p.grounded ? 0 : Math.min(1, p.flipT + dt / FLIP_TIME);
    if (p.grounded) {
      if (!wasGrounded) {
        if (p.doubled && p.jumped && p.takeoffY - p.y >= ROLL_DROP) {
          p.rollT = ROLL_TIME;
          playStep(false, p.underground);
        }
        p.doubled = false;
        p.jumped = false;
      }
      p.takeoffY = p.y;
    }
    if (p.rollT > 0) {
      p.rollT = Math.max(0, p.rollT - dt);
      // инерция переката несёт вперёд
      const push = 5 * (p.rollT / ROLL_TIME);
      if (p.speed < push) { p.vx = Math.sin(p.yaw) * push; p.vz = Math.cos(p.yaw) * push; }
    }
    // в дупле и бревне крысёнка не видно — как в густой траве
    p.inGrass = !p.underground && !p.climb ? (hidden ? 1 : grassDensity(p.x, p.z)) : 0;

    if (p.grounded && p.speed > 1 && !inDialogue) {
      stepT.current -= dt * (p.sprinting ? 1.8 : 1);
      if (stepT.current <= 0) { stepT.current = p.sneaking ? 0.55 : 0.34; playStep(p.sneaking, p.underground); }
    }

    // взаимодействия через holder (чтобы TS не схлопывал в never)
    const holder: { best: Interact | null; bestD: number } = { best: null, bestD: 4.5 };
    const consider = (kind: string, id: string, x: number, y: number, z: number, label: string, r: number) => {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < r && d < holder.bestD) { holder.bestD = d; holder.best = { kind, id, x, y, z, label }; }
    };
    if (!p.underground) {
      consider("npc", "elder", NPC_SPOTS.elder.x, 0, NPC_SPOTS.elder.z, "Поговорить со Старейшиной", 5.5);
      consider("npc", "mila", NPC_SPOTS.mila.x, 0, NPC_SPOTS.mila.z, "Поговорить с Милой", 5.5);
      consider("npc", "frog", NPC_SPOTS.frog.x, 0, NPC_SPOTS.frog.z, "Поговорить с Ква", 5.8);
      consider("npc", "sparrow", NPC_SPOTS.sparrow.x, 0, NPC_SPOTS.sparrow.z, "Поговорить с Чиком", 5.8);
      consider("npc", "squirrel", NPC_SPOTS.squirrel.x, 0, NPC_SPOTS.squirrel.z, "Поговорить с Рыжкой", 5);
      consider("npc", "hedgehog", NPC_SPOTS.hedgehog.x, 0, NPC_SPOTS.hedgehog.z, "Поговорить с Фролом", 5);
      if (!st.raceOn) consider("npc", "snail", NPC_SPOTS.snail.x, 0, NPC_SPOTS.snail.z, "Поговорить с Тишей", 5);
      for (const b of ITEMS) {
        if (b.kind === "berry" && (refs.berryReady[b.id] ?? 0) <= refs.time) consider("berry", b.id, b.x, 0, b.z, "Съесть ежевику", 2.2);
      }
    } else {
      consider("npc", "beetle", NPC_SPOTS.beetle.x, 0, NPC_SPOTS.beetle.z, "Поговорить с Жуком", 5.5);
    }
    for (const g of GNAW_SPOTS) {
      if (refs.gnawed.has(g.id)) continue;
      if (p.underground !== g.under) continue;
      const gy = g.under ? burrowFloor(g.x, g.z) : groundHeight(g.x, g.z);
      consider("gnaw", g.id, g.x, gy, g.z, g.label, 4.2);
    }
    for (const s of SEEDS) {
      if (refs.collectedSeeds.has(s.id)) continue;
      if (p.underground !== s.under) continue;
      const sy = s.under ? burrowFloor(s.x, s.z) : groundHeight(s.x, s.z) + padLift(s.x, s.z);
      consider("seed", s.id, s.x, sy, s.z, "Взять семечко", 2.8);
    }
    for (const portal of BURROW_PORTALS) {
      if (!p.underground) consider("portalDown", portal.id, portal.top.x, 0, portal.top.z, `Спуститься: ${portal.name}`, 3.0);
      else consider("portalUp", portal.id, portal.bottom.x, 0, portal.bottom.z, `Выбраться: ${portal.name}`, 3.4);
    }
    // лужица в гроте — попить воды (стамина + капля здоровья)
    if (p.underground) consider("drink", "puddle", LAKE.x, 0, LAKE.z, "Попить из подземного озера", LAKE.r + 1);
    if (p.underground) for (const g of grottoSpots()) consider("grotto", g.id, g.x, 0, g.z, g.label, g.r);
    const peakD = Math.hypot(p.x - cx(END_Z), p.z - END_Z);
    CAIRNS.forEach(([x, z, lift], i) => !st.flags[`cairn${i}`] && !p.underground && Math.abs(p.y - groundHeight(x, z) - lift) < 1.5 && consider("cairn", String(i), x, p.y, z, "Зажечь пирамидку", 1.8));
    if (!p.underground) {
      for (const [n, f] of Object.entries(live.folk)) consider("folk", n, f.x, groundHeight(f.x, f.z), f.z, `Поговорить: ${n}`, 2.2);
      for (const l of LOOT) if (!st.flags[l.id]) consider("loot", l.id, l.x, groundHeight(l.x, l.z), l.z, `Взять ${l.name}`, 2.2);
      BLIGHTS.forEach(([x, z], i) => !st.flags[`blight${i}`] && consider("blight", String(i), x, groundHeight(x, z), z, "Прогрызть гниль", 2.8));
      const top = PLATFORMS[PLATFORMS.length - 1], ty = groundHeight(top.x, top.z) + top.h;
      if (!st.flags.heart && Math.abs(p.y - ty) < 1) consider("heart", "heart", top.x, ty, top.z, "Взять сердце леса", 1.8);
      live.moles.forEach((m, i) => m.up && consider("mole", String(i), m.x, groundHeight(m.x, m.z), m.z, "Поймать крота", 2));
    }
    if (!p.underground && peakD < 6 && st.quest >= 5) consider("peak", "peak", cx(END_Z), groundHeight(cx(END_Z), END_Z), END_Z, "Осмотреться", 5);
    const cur: Interact | null = holder.best;
    refs.interact = cur as any;

    if (ePressed.current) {
      ePressed.current = false;
      if (!inDialogue && cur && !animLocked() && !st.travel) {
        if (cur.kind === "grotto") {
          grottoInteract(cur.id);
        } else if (cur.kind === "npc") {
          let key = cur.id;
          if (key === "squirrel") key = st.flags.squirrelDone ? "squirrelAfter" : st.flags.metSquirrel && st.acorns >= 8 ? "squirrelReward" : "squirrel";
          if (key === "hedgehog") key = st.flags.hedgehogDone ? "hedgehogAfter" : st.flags.metHedgehog && st.crystals >= 5 ? "hedgehogReward" : "hedgehog";
          if (key === "snail") st.addFlag("metSnail");
          const dlg = storyDialogue(key, cur.id, st.flags);
          if (dlg) {
            if (cur.id === "mila" && st.quest < 2) st.set({ toast: "Сначала прогрызи завал в норе — иначе Мила не поверит" });
            else st.startDialogue({ ...dlg, index: 0 });
          }
        } else if (cur.kind === "folk") {
          const f = live.folk[cur.id];
          st.startDialogue({ ...villagerDialogue(cur.id, f.x, f.z, st.flags), index: 0 });
        } else if (cur.kind === "loot") {
          const flags = { ...st.flags, [cur.id]: true };
          playPickup();
          playAnim("pick", 0.75, { face: cur });
          st.set({ flags, toast: "Находка спрятана в суму" });
        } else if (cur.kind === "blight") {
          p.yaw = Math.atan2(cur.x - p.x, cur.z - p.z);
          p.biteT = 0.38;
          playGnaw(); biteBlight(Number(cur.id));
          burst(cur.x, cur.y + 0.4, cur.z, "#7a5a8a", 12, 1.5);
        } else if (cur.kind === "heart") {
          playPickup();
          playAnim("cheer", 1.6);
          st.set({ flags: { ...st.flags, heart: true } });
        } else if (cur.kind === "cairn") {
          const flags = { ...st.flags, [`cairn${cur.id}`]: true };
          const n = [0, 1, 2].filter((i) => flags[`cairn${i}`]).length;
          playPickup();
          playAnim("reach", 0.9, { face: cur });
          burst(cur.x, cur.y + 0.9, cur.z, "#ffd27a", 16, 1, 1);
          st.set({ flags, toast: n < 3 ? `Пирамидка горит: ${n}/3` : "Корни расступаются!" });
        } else if (cur.kind === "mole") {
          const flags = { ...st.flags, [`mole${cur.id}`]: true };
          const n = [0, 1, 2].filter((i) => flags[`mole${i}`]).length;
          playPickup();
          playAnim("pick", 0.65, { face: cur });
          burst(cur.x, cur.y + 0.1, cur.z, "#7a5a3a", 10, 1.2);
          st.set({ flags, toast: `Кротёнок пойман: ${n}/3` });
          if (n === 3) st.set({ hearts: 12, toast: "Все кротята дома! Здоровье восстановлено" });
        } else if (cur.kind === "seed") {
          refs.collectedSeeds.add(cur.id);
          st.addSeed(); playPickup();
          playAnim("pick", 0.7, { face: cur });
          const n = st.seeds + 1;
          if (n % 4 === 0) st.heal(2);
          if (n === 1) st.set({ card: { title: "Первое семечко", icon: "seed" } });
          st.set({ toast: n % 4 === 0 ? `Семечко ${n}/${st.seedsTotal} — здоровье +1 сердце` : `Семечко ${n}/${st.seedsTotal}` });
          if (n >= 3 && st.quest === 3) { playQuest(); st.set({ toast: "Мила будет довольна! Иди к ручью, к лягушке Ква" }); }
        } else if (cur.kind === "portalDown" || cur.kind === "portalUp") {
          // сам перенос выполняет экран загрузки (game/travel.ts)
          dropClimb(); p.vx = p.vz = p.speed = 0;
          st.set({ travel: { dir: cur.kind === "portalDown" ? "down" : "up", id: cur.id }, prompt: null });
        } else if (cur.kind === "peak") {
          const dlg = storyDialogue("peak", "peak", st.flags)!;
          st.startDialogue({ ...dlg, index: 0 });
        } else if (cur.kind === "berry") {
          refs.berryReady[cur.id] = refs.time + 45;
          p.act = "eat"; p.actT = 2.2; p.vx = p.vz = 0;
          playPickup();
          st.set({ hearts: Math.min(12, st.hearts + 1), stamina: Math.min(STAMINA_MAX, st.stamina + 35), toast: "Сочная ежевика! +здоровье и силы" });
        } else if (cur.kind === "drink") {
          const since = refs.time - lastDrink.current;
          if (since < 20) {
            st.set({ toast: "Ты уже пил — дай лужице наполниться" });
          } else {
            lastDrink.current = refs.time;
            p.act = "drink"; p.actT = 2.8; p.vx = p.vz = 0;
            p.yaw = Math.atan2(LAKE.x - p.x, LAKE.z - p.z);
            // пьёт с берега, а не стоя по грудь в воде
            p.x = LAKE.x - Math.sin(p.yaw) * (LAKE.r - 0.25);
            p.z = LAKE.z - Math.cos(p.yaw) * (LAKE.r - 0.25);
            p.y = burrowFloor(p.x, p.z);
            playPickup();
            st.set({
              stamina: STAMINA_MAX,
              hearts: Math.min(12, st.hearts + 1),
              toast: "Холодная вкусная вода! Стамина полна, +здоровье",
            });
          }
        }
      }
    }

    // ── УКУС / ГРЫЗЕНИЕ: работает всегда (анимация+звук), по цели — урон ──
    // завершение — одним батчем, чтобы не дёргать подписчиков по 4 раза
    const completeGnaw = (id: string) => {
      refs.gnawed.add(id);
      refs.gnaw.progress = 0; refs.gnaw.active = false; refs.gnaw.id = null;
      p.gnawing = false; p.biteT = 0;
      playQuest();
      if (id.startsWith("web")) {
        const webs = useGame.getState().webs + 1;
        st.set({
          webs, hearts: Math.min(12, st.hearts + 1), gnawProgress: 0, gnawTarget: null, gnawing: false,
          toast: webs >= 4 ? "Все бабочки свободны! Они запомнят тебя" : `Бабочка свободна! ${webs}/4`,
        });
      } else if (id === "blockage") {
        st.set({
          flags: { ...st.flags, blockageDone: true },
          quest: 2,
          hearts: Math.min(12, st.hearts + 2),
          toast: "Завал прогрызен! Путь к Миле открыт",
          gnawProgress: 0, gnawTarget: null, gnawing: false,
        });
      } else {
        st.set({
          hearts: Math.min(12, st.hearts + 1),
          toast: "Перегрызено! +здоровье",
          gnawProgress: 0, gnawTarget: null, gnawing: false,
        });
      }
      lastHudProg.current = -1;
    };
    // HUD прогресса — не чаще 10 Гц
    const pushGnawHud = (id: string | null, force = false) => {
      gnawHudT.current -= dt;
      if (force || gnawHudT.current <= 0 || Math.abs(refs.gnaw.progress - lastHudProg.current) > 0.06) {
        gnawHudT.current = 0.1;
        lastHudProg.current = refs.gnaw.progress;
        st.set({ gnawProgress: refs.gnaw.progress, gnawTarget: id, gnawing: true });
      }
    };
    if (p.biteCd > 0) p.biteCd -= dt;
    if (p.biteT > 0) p.biteT -= dt;
    const wantGnawHeld = !!(k["keyf"] || k["keyg"] || k["f"] || k["а"] || k["g"] || k["п"] || (k as any)["mousegnaw"]) && !inDialogue;
    const gnawSpot: Interact | null = cur && cur.kind === "gnaw" ? cur : null;
    // одиночный укус по нажатию — виден всегда
    if (p.biteQueued && !inDialogue) {
      p.biteQueued = false;
      if (p.biteCd <= 0) {
        p.biteCd = 0.45; p.biteT = 0.38;
        playGnaw();
        refs.cam.shake = Math.min(0.5, refs.cam.shake + 0.3);
        refs.scare = { x: p.x + Math.sin(p.yaw) * 1.5, z: p.z + Math.cos(p.yaw) * 1.5, t: refs.time };
        // выпад вперёд
        p.vx += Math.sin(p.yaw) * 1.6; p.vz += Math.cos(p.yaw) * 1.6;
        // урон по грызаемому рядом (до 4.5 м — щедро, чтобы точно работало)
        let near: Interact | null = gnawSpot;
        if (!near) {
          let bd = 4.5;
          for (const g of GNAW_SPOTS) {
            if (refs.gnawed.has(g.id)) continue;
            if (p.underground !== g.under) continue;
            const d = Math.hypot(p.x - g.x, p.z - g.z);
            if (d < bd) {
              const gy = g.under ? burrowFloor(g.x, g.z) : groundHeight(g.x, g.z);
              near = { kind: "gnaw", id: g.id, x: g.x, y: gy, z: g.z, label: g.label };
              bd = d;
            }
          }
        }
        if (near) {
          refs.gnaw.active = true; refs.gnaw.id = near.id;
          refs.gnaw.progress += (st.flags.hedgehogDone ? 0.45 : 0.24) * (st.flags.g_stone ? 1.4 : 1);
          refs.gnaw.shake = 1;
          p.gnawing = true;
          if (refs.gnaw.progress >= 1) completeGnaw(near.id);
          else pushGnawHud(near.id, true);
        }
      }
    }
    // удержание F — непрерывное грызение у цели
    if (wantGnawHeld && gnawSpot) {
      p.gnawing = true;
      p.biteT = Math.max(p.biteT, 0.18);
      refs.gnaw.active = true; refs.gnaw.id = gnawSpot.id;
      refs.gnaw.progress += (dt * (st.flags.g_stone ? 1.4 : 1)) / (st.flags.hedgehogDone ? 1.3 : 2.6);
      refs.gnaw.shake = Math.max(refs.gnaw.shake, 0.4);
      gnawSndT.current -= dt;
      if (gnawSndT.current <= 0) { gnawSndT.current = 0.26; playGnaw(); refs.scare = { x: p.x, z: p.z, t: refs.time }; }
      if (refs.gnaw.progress >= 1) completeGnaw(gnawSpot.id);
      else pushGnawHud(gnawSpot.id);
    } else if (!p.biteQueued) {
      if (p.gnawing && !wantGnawHeld && p.biteT <= 0) { p.gnawing = false; refs.gnaw.active = false; refs.gnaw.progress = Math.max(0, refs.gnaw.progress - dt * 0.15); }
      if (st.gnawing && !wantGnawHeld) st.set({ gnawing: false, gnawProgress: refs.gnaw.progress, gnawTarget: gnawSpot ? gnawSpot.id : null });
    }
    if (refs.gnaw.shake > 0) refs.gnaw.shake = Math.max(0, refs.gnaw.shake - dt * 3);

    // находки подбираются на бегу
    for (const it of ITEMS) {
      if (it.kind === "berry" || it.under !== p.underground || refs.collectedSeeds.has(it.id) || inDialogue) continue;
      if (Math.hypot(p.x - it.x, p.z - it.z) > 1.1 || p.y - (it.under ? burrowFloor(it.x, it.z) : groundHeight(it.x, it.z)) > 1.6) continue;
      refs.collectedSeeds.add(it.id);
      playPickup();
      const g = useGame.getState();
      const n = (it.kind === "acorn" ? g.acorns : it.kind === "crystal" ? g.crystals : g.trinkets) + 1;
      const total = it.kind === "acorn" ? 8 : 5;
      st.set({
        [it.kind === "acorn" ? "acorns" : it.kind === "crystal" ? "crystals" : "trinkets"]: n,
        toast: `${it.name ?? PICKUP[it.kind]} — ${Math.min(n, total)}/${total}`,
      });
    }
    // забег по кольцам
    if (st.raceOn && !inDialogue) {
      const g = useGame.getState();
      const t = g.raceTime + dt;
      const [rx, rz] = RACE_POINTS[g.raceIdx];
      if (!p.underground && Math.hypot(p.x - rx, p.z - rz) < 1.7) {
        playPickup();
        if (g.raceIdx === RACE_POINTS.length - 1) {
          playQuest();
          const best = g.raceBest === null ? t : Math.min(g.raceBest, t);
          st.set({ raceOn: false, raceBest: best, raceTime: t, toast: `Финиш за ${t.toFixed(1)} с! Рекорд: ${best.toFixed(1)} с` });
        } else st.set({ raceIdx: g.raceIdx + 1, raceTime: t });
      } else if (t > RACE_LIMIT) st.set({ raceOn: false, toast: "Время вышло! Вернись к Тише и попробуй снова" });
      else st.set({ raceTime: t });
    }

    if (p.iframes > 0) p.iframes -= dt;
    for (const pr of refs.predators) {
      const d = Math.hypot(p.x - pr.x, p.z - pr.z);
      const yOk = Math.abs(p.y - pr.y) < 3;
      // в кат-сцене урона нет — хищники бездействуют
      if (d < 1.35 && yOk && p.iframes <= 0 && !p.underground && !inDialogue) {
        const halves = pr.id.startsWith("owl") ? 6 : pr.id.startsWith("snake") ? 4 : 5;
        p.iframes = 1.6;
        dropClimb();
        const dx = p.x - pr.x, dz = p.z - pr.z;
        const l = Math.hypot(dx, dz) || 1;
        p.vx = (dx / l) * 9; p.vz = (dz / l) * 9; p.vy = 5; p.grounded = false;
        playHurt(); st.damage(halves);
        st.set({ toast: pr.id.startsWith("fox") ? "Лис цапнул! Беги в траву!" : pr.id.startsWith("owl") ? "Сова ударила с неба!" : "Змея ужалила!" });
        break;
      }
    }

    

    if (group.current) {
      group.current.position.set(p.x, p.y, p.z);
      let targetYaw: number | null = null;
      if (p.climb) targetYaw = Math.atan2(p.climb.dx, p.climb.dz);
      else if (p.speed > 0.4) targetYaw = Math.atan2(p.vx, p.vz);
      else if (inDialogue) targetYaw = Math.atan2(stage.nx - p.x, stage.nz - p.z);
      if (targetYaw !== null) {
        const dy = Math.atan2(Math.sin(targetYaw - p.yaw), Math.cos(targetYaw - p.yaw));
        p.yaw += dy * Math.min(1, dt * 10);
      }
      group.current.rotation.y = p.yaw;
      // наклон в повороте — только на четырёх лапах
      const tilt = p.runPose ? THREE.MathUtils.clamp(-(p.vx * Math.cos(p.yaw) - p.vz * Math.sin(p.yaw)) * 0.04, -0.2, 0.2) : 0;
      group.current.rotation.z = THREE.MathUtils.lerp(group.current.rotation.z, tilt, 0.1);
    }

    const cam = camera as THREE.PerspectiveCamera;
    if (inDialogue && st.dialogue) {
      dialogueCamera(cam, st.dialogue, dt);
    } else {
      setFov(cam, p.sprinting ? 66 : 58, dt);
      const yaw = refs.cam.yaw;
      const pitch = refs.cam.pitch;
      // смена стойки не дёргает камеру
      camNear.current = THREE.MathUtils.damp(camNear.current, p.sneaking ? 0.82 : 0.92, 5, dt);
      camHeight.current = THREE.MathUtils.damp(camHeight.current, p.sneaking ? 0.95 : p.runPose ? 1.05 : 1.3, 5, dt);
      let dist = refs.cam.dist * camNear.current;
      if (p.underground) dist = Math.min(dist, 4.4);
      if (hidden) dist = Math.min(dist, 2.6);
      const cy = p.y + camHeight.current;
      camTarget.set(p.x, cy, p.z);
      let cx = p.x - Math.sin(yaw) * Math.cos(pitch) * dist;
      let cz = p.z - Math.cos(yaw) * Math.cos(pitch) * dist;
      let cyy = cy - Math.sin(pitch) * dist;
      if (st.panel === "fishing") {
        // сбоку и чуть сзади: видно удочку, леску и поплавок
        const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
        cx = p.x - fz * 3.1 - fx * 0.9; cz = p.z + fx * 3.1 - fz * 0.9; cyy = p.y + 1.8;
        camTarget.set(p.x + fx * 1.0, p.y - 0.15, p.z + fz * 1.0); // герой выше окна рыбалки
      }
      const camGround = p.underground ? burrowFloor(cx, cz) + 0.4 : groundHeight(cx, cz) + 0.4;
      cyy = Math.max(cyy, camGround);
      camPos.set(cx, cyy, cz);
      if (!p.underground) {
        // камера не проваливается в стволы и валуны: подъезжает к крысёнку
        const f = cameraFreeFraction(p.x, cy, p.z, cx, cyy, cz);
        if (f < 1) {
          const fx = p.x + (cx - p.x) * f, fz = p.z + (cz - p.z) * f;
          camPos.set(fx, Math.max(cy + (cyy - cy) * f, groundHeight(fx, fz) + 0.4), fz);
        }
      }
      if (p.underground) {
        // камера не проходит сквозь своды: идём от героя, пока вокруг воздух
        let ok = 0.15;
        for (let i = 2; i <= 16; i++) {
          const u = i / 16;
          if (caveSdf(p.x + (cx - p.x) * u, cy + (cyy - cy) * u, p.z + (cz - p.z) * u) > -0.22) break;
          ok = u;
        }
        camPos.set(p.x + (cx - p.x) * ok, cy + (cyy - cy) * ok, p.z + (cz - p.z) * ok);
      }
      if (camSnap.current || refs.camSnap) { camera.position.copy(camPos); camSnap.current = false; refs.camSnap = false; }
      else camera.position.lerp(camPos, 1 - Math.exp(-13 * dt));
      // тряска от укуса
      if (refs.cam.shake > 0.01) {
        refs.cam.shake = Math.max(0, refs.cam.shake - dt * 2.2);
        camera.position.x += (Math.random() - 0.5) * refs.cam.shake * 0.2;
        camera.position.y += (Math.random() - 0.5) * refs.cam.shake * 0.18;
      }
      camera.lookAt(camTarget);
    }

    syncT.current -= dt;
    if (syncT.current <= 0) {
      syncT.current = 0.12;
      // дома стены лечат: в домашней норе здоровье потихоньку растёт
      if (p.underground && st.hearts > 0 && st.hearts < 12) {
        const hd = Math.hypot(p.x + 2, p.z - 32);
        if (hd < 6) {
          regenT.current += 0.12;
          if (regenT.current > 6) {
            regenT.current = 0;
            st.set({ hearts: Math.min(12, st.hearts + 1) });
          }
        } else regenT.current = 0;
      } else regenT.current = 0;
      for (const pl of PLACES) {
        const g = useGame.getState();
        if (g.places.includes(pl.id) || Math.hypot(p.x - pl.x, p.z - pl.z) > pl.r) continue;
        if (p.underground !== false && pl.id !== "home") continue;
        st.set({ places: [...g.places, pl.id], toast: `Открыто место: ${pl.name} (${g.places.length + 1}/${PLACES.length})` });
      }
      const obj = objectiveFor(st.quest);
      refs.objective = obj;
      let closest: { angle: number; dist: number } | null = null;
      for (const pr of refs.predators) {
        if (!pr.chasing && pr.alert < 30) continue;
        const d = Math.hypot(p.x - pr.x, p.z - pr.z);
        if (d > 28) continue;
        const a = Math.atan2(pr.x - p.x, pr.z - p.z) - refs.cam.yaw;
        if (!closest || d < closest.dist) closest = { angle: a, dist: d };
      }
      refs.threatClosest = closest;
      let maxAlert = 0; let anyChase = false;
      for (const pr of refs.predators) { maxAlert = Math.max(maxAlert, pr.alert); if (pr.chasing) anyChase = true; }
      const busy = inDialogue || !!st.panel || animLocked() || p.actT > 0;
      const prm: string | null = !busy && cur
        ? cur.kind === "gnaw" ? `Жми [F] / клик — укус: ${cur.label} (можно держать)`
        : cur.kind === "seed" ? `Нажми [E] — ${cur.label}`
        : `Нажми [E] — ${cur.label}` : null;
      const prmKey: string | null = !busy && cur ? (cur.kind === "gnaw" ? "F" : "E") : null;
      st.set({
        compassYaw: refs.cam.yaw,
        playerX: p.x, playerZ: p.z, playerY: p.y,
        sneaking: p.sneaking, sprinting: p.runPose, winded: p.winded, grounded: p.grounded,
        detection: maxAlert, chased: anyChase,
        prompt: prm, promptKey: prmKey,
        threatDir: closest ? closest.angle : null,
      });
    }
  });

  return (
    <group ref={group}>
      <RatModel furLevel={furLevel} />
      {furLevel === "low" && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.4, 20]} />
          <meshBasicMaterial color="black" transparent opacity={0.25} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

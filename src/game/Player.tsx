import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { refs, useGame, objectiveFor } from "./store";
import { groundHeight, burrowFloor, isInBurrowArea, BURROW_PORTALS, TREES, ROCKS, GNAW_SPOTS, SEEDS, NPC_SPOTS, grassDensity } from "./world";
import { DIALOGUES } from "./dialogues";
import { playStep, playJump, playGnaw, playPickup, playQuest, playHurt } from "./audio";
import { RatModel } from "./RatModel";

const tmpV = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();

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
      if (isBite && !(e as any).repeat) refs.player.biteQueued = true;
      if (isE) ePressed.current = true;
      if (isC && !(e as any).repeat) refs.player.sneaking = !refs.player.sneaking;
      if (isSpace) {
        const p = refs.player;
        if (p.grounded && useGame.getState().phase === "playing" && !useGame.getState().dialogue) {
          p.vy = p.sneaking ? 5 : 6.8;
          p.grounded = false;
          playJump();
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
        refs.cam.yaw -= e.movementX * 0.0026;
        refs.cam.pitch = THREE.MathUtils.clamp(refs.cam.pitch - e.movementY * 0.0022, -1.1, 0.5);
      } else if (dragging) {
        refs.cam.yaw -= (e.clientX - lx) * 0.005;
        refs.cam.pitch = THREE.MathUtils.clamp(refs.cam.pitch - (e.clientY - ly) * 0.004, -1.1, 0.5);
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
    if (st.phase !== "playing") return;
    const inDialogue = !!st.dialogue;

    const k = refs.keys;
    const fwdIn = (k["keyw"] || k["w"] || k["ц"] || k["arrowup"] ? 1 : 0) - (k["keys"] || k["s"] || k["ы"] || k["arrowdown"] ? 1 : 0);
    const sideIn = (k["keyd"] || k["d"] || k["в"] || k["arrowright"] ? 1 : 0) - (k["keya"] || k["a"] || k["ф"] || k["arrowleft"] ? 1 : 0);
    const sprintHeld = !!(k["shift"] || k["shiftleft"] || k["shiftright"]);
    const wantSprint = sprintHeld && fwdIn > 0 && !p.sneaking;
    const stamina = st.stamina;

    let targetSpeed = 0;
    if (!inDialogue && (fwdIn !== 0 || sideIn !== 0)) {
      targetSpeed = p.sneaking ? 2.2 : wantSprint && stamina > 1 ? 7.4 : 4.6;
      const streamD = Math.abs(p.z + 20 + Math.sin(p.x * 0.08) * 3);
      if (streamD < 2.5 && !p.underground) targetSpeed *= 0.7;
      if (p.z < -55 && !p.underground) targetSpeed *= 0.85;
    }
    const accel = p.grounded ? 14 : 5;
    const moveYaw = refs.cam.yaw;
    let wishX = 0, wishZ = 0;
    if (targetSpeed > 0) {
      const len = Math.hypot(fwdIn, sideIn) || 1;
      // правый вектор = yaw - 90° (без инверсии: D — вправо)
      const fx = Math.sin(moveYaw) * (fwdIn / len) + Math.sin(moveYaw - Math.PI / 2) * (sideIn / len);
      const fz = Math.cos(moveYaw) * (fwdIn / len) + Math.cos(moveYaw - Math.PI / 2) * (sideIn / len);
      wishX = fx * targetSpeed;
      wishZ = fz * targetSpeed;
    }
    p.vx = THREE.MathUtils.lerp(p.vx, wishX, Math.min(1, accel * dt * 0.35));
    p.vz = THREE.MathUtils.lerp(p.vz, wishZ, Math.min(1, accel * dt * 0.35));
    p.speed = Math.hypot(p.vx, p.vz);
    p.sprinting = wantSprint && p.speed > 4.5 && stamina > 0;

    let newStam = stamina;
    if (p.sprinting && p.speed > 1) newStam = Math.max(0, stamina - dt * 16);
    else newStam = Math.min(100, stamina + dt * (p.sneaking ? 14 : 10));
    if (newStam !== stamina) st.set({ stamina: newStam });

    p.vy -= 22 * dt;
    if (p.vy < -18) p.vy = -18;

    let nx = p.x + p.vx * dt;
    let nz = p.z + p.vz * dt;
    let ny = p.y + p.vy * dt;

    if (!p.underground) {
      for (const t of TREES) {
        const dx = nx - t.x, dz = nz - t.z;
        const d = Math.hypot(dx, dz);
        const r = 1.0 * t.s + 0.35;
        if (d < r && d > 0.001) { nx = t.x + (dx / d) * r; nz = t.z + (dz / d) * r; }
      }
      for (const r of ROCKS) {
        const dx = nx - r.x, dz = nz - r.z;
        const d = Math.hypot(dx, dz);
        const rad = 0.9 * r.s + 0.3;
        if (d < rad && d > 0.001 && !(Math.abs(nx) < 3 && nz < -80)) {
          nx = r.x + (dx / d) * rad; nz = r.z + (dz / d) * rad;
        }
      }
      nx = THREE.MathUtils.clamp(nx, -110, 110);
      nz = THREE.MathUtils.clamp(nz, -108, 60);
    } else {
      if (!isInBurrowArea(nx, nz)) {
        if (isInBurrowArea(nx, p.z)) nz = p.z;
        else if (isInBurrowArea(p.x, nz)) nx = p.x;
        else { nx = p.x; nz = p.z; }
        p.vx *= 0.2; p.vz *= 0.2;
      }
      // земляная перемычка с завалом: пока не прогрызено — не пройти (щель у x 4.5..7.5)
      if (!refs.gnawed.has("blockage")) {
        const crossed = (p.z - 26) * (nz - 26) < 0;
        const inGap = nx > 0.5 && nx < 11.5;
        if (crossed && inGap) {
          nz = p.z; p.vz *= 0.1;
        }
        // сама пробка как круглый коллайдер
        const bdx = nx - 6, bdz = nz - 26;
        if (Math.hypot(bdx, bdz) < 1.7) {
          const l = Math.hypot(bdx, bdz) || 1;
          nx = 6 + (bdx / l) * 1.7; nz = 26 + (bdz / l) * 1.7;
        }
      }
      nx = THREE.MathUtils.clamp(nx, -14, 24);
      nz = THREE.MathUtils.clamp(nz, -4, 42);
    }

    const floorY = p.underground ? burrowFloor(nx, nz) : groundHeight(nx, nz);
    if (ny <= floorY) { ny = floorY; p.vy = 0; p.grounded = true; }
    else p.grounded = ny - floorY < 0.05;

    p.x = nx; p.z = nz; p.y = ny;
    p.inGrass = !p.underground ? grassDensity(p.x, p.z) : 0;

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
      const sy = s.under ? burrowFloor(s.x, s.z) : groundHeight(s.x, s.z);
      consider("seed", s.id, s.x, sy, s.z, "Взять семечко", 2.8);
    }
    for (const portal of BURROW_PORTALS) {
      if (!p.underground) consider("portalDown", portal.id, portal.top.x, 0, portal.top.z, `Спуститься: ${portal.name}`, 3.0);
      else consider("portalUp", portal.id, portal.bottom.x, 0, portal.bottom.z, `Выбраться: ${portal.name}`, 3.4);
    }
    // лужица в гроте — попить воды (стамина + капля здоровья)
    if (p.underground) consider("drink", "puddle", -3, 0, 18, "Попить воды из лужицы", 3.0);
    const peakD = Math.hypot(p.x - 0, p.z + 92);
    if (!p.underground && peakD < 6 && st.quest >= 5) consider("peak", "peak", 0, 0, -92, "Осмотреться", 5);
    const cur: Interact | null = holder.best;
    refs.interact = cur as any;

    if (ePressed.current) {
      ePressed.current = false;
      if (!inDialogue && cur) {
        if (cur.kind === "npc") {
          const dlg = (DIALOGUES as any)[cur.id];
          if (dlg) {
            if (cur.id === "mila" && st.quest < 2) st.set({ toast: "Сначала прогрызи завал в норе — иначе Мила не поверит" });
            else st.startDialogue({ ...dlg, index: 0 });
          }
        } else if (cur.kind === "seed") {
          refs.collectedSeeds.add(cur.id);
          st.addSeed(); playPickup(); st.heal(2);
          st.set({ toast: `Семечко ${st.seeds + 1}/${st.seedsTotal} — здоровье +♥` });
          if (st.seeds + 1 >= 3 && st.quest === 3) { playQuest(); st.set({ toast: "Мила будет довольна! Иди к ручью, к лягушке Ква" }); }
        } else if (cur.kind === "portalDown") {
          const portal = BURROW_PORTALS.find((q) => q.id === cur.id)!;
          p.underground = true; p.x = portal.bottom.x; p.z = portal.bottom.z;
          p.y = burrowFloor(p.x, p.z) + 0.5; p.vy = 0;
          st.set({ toast: "Ты спустился в нору — пахнет корнями и грибами" });
        } else if (cur.kind === "portalUp") {
          const portal = BURROW_PORTALS.find((q) => q.id === cur.id)!;
          p.underground = false; p.x = portal.top.x + 1.5; p.z = portal.top.z + 1.5;
          p.y = groundHeight(p.x, p.z) + 0.5; p.vy = 0;
          st.set({ toast: "Ты выбрался на поверхность. Пригнись — лес следит!" });
        } else if (cur.kind === "peak") {
          const dlg = (DIALOGUES as any)["peak"];
          st.startDialogue({ ...dlg, index: 0 });
        } else if (cur.kind === "drink") {
          const since = refs.time - lastDrink.current;
          if (since < 20) {
            st.set({ toast: "Ты уже пил — дай лужице наполниться" });
          } else {
            lastDrink.current = refs.time;
            playPickup();
            st.set({
              stamina: 100,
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
      if (id === "blockage") {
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
          refs.gnaw.progress += 0.24;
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
      refs.gnaw.progress += dt / 2.6;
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

    if (p.iframes > 0) p.iframes -= dt;
    for (const pr of refs.predators) {
      const d = Math.hypot(p.x - pr.x, p.z - pr.z);
      const yOk = Math.abs(p.y - pr.y) < 3;
      // в кат-сцене урона нет — хищники бездействуют
      if (d < 1.35 && yOk && p.iframes <= 0 && !p.underground && !inDialogue) {
        const halves = pr.id.startsWith("owl") ? 6 : pr.id.startsWith("snake") ? 4 : 5;
        p.iframes = 1.6;
        const dx = p.x - pr.x, dz = p.z - pr.z;
        const l = Math.hypot(dx, dz) || 1;
        p.vx = (dx / l) * 9; p.vz = (dz / l) * 9; p.vy = 5; p.grounded = false;
        playHurt(); st.damage(halves);
        st.set({ toast: pr.id.startsWith("fox") ? "Лис цапнул! Беги в траву!" : pr.id.startsWith("owl") ? "Сова ударила с неба!" : "Змея ужалила!" });
        break;
      }
    }

    if (st.flags["sawCity"] && st.phase === "playing") st.set({ phase: "victory" });

    if (group.current) {
      group.current.position.set(p.x, p.y, p.z);
      if (p.speed > 0.5 && !inDialogue) {
        const targetYaw = Math.atan2(p.vx, p.vz);
        let dy = targetYaw - p.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        p.yaw += dy * Math.min(1, dt * 10);
      } else if (inDialogue && st.dialogue) {
        const npcPos = npcWorldPos(st.dialogue.npcId);
        if (npcPos) {
          const targetYaw = Math.atan2(npcPos.x - p.x, npcPos.z - p.z);
          let dy = targetYaw - p.yaw;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          p.yaw += dy * Math.min(1, dt * 7);
        }
      }
      group.current.rotation.y = p.yaw;
      group.current.rotation.z = THREE.MathUtils.lerp(group.current.rotation.z, THREE.MathUtils.clamp(-(p.vx * Math.cos(p.yaw) - p.vz * Math.sin(p.yaw)) * 0.04, -0.25, 0.25), 0.1);
    }

    if (inDialogue && st.dialogue) {
      // через плечо: говорящий ВСЕГДА в кадре крупно, слушатель — спиной сбоку
      const npcPos = npcWorldPos(st.dialogue.npcId) ?? { x: p.x + 2, y: p.y, z: p.z + 2 };
      const speakingHero = st.dialogue.lines[st.dialogue.index]?.speaker === "hero";
      const heroHead = { x: p.x, y: p.y + 1.0, z: p.z };
      const npcHead = { x: npcPos.x, y: npcPos.y + 1.0, z: npcPos.z };
      const speaker = speakingHero ? heroHead : npcHead;
      const listener = speakingHero ? npcHead : heroHead;
      // направление от слушателя к говорящему
      let dx = speaker.x - listener.x, dz = speaker.z - listener.z;
      const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      // боковой вектор
      const sx = -dz, sz = dx;
      const cDist = 2.6;
      // камера у плеча слушателя, близко к лицу говорящего
      camPos.set(
        listener.x - dx * 0.35 + sx * 0.95,
        Math.max(listener.y + 1.35, speaker.y + 0.75),
        listener.z - dz * 0.35 + sz * 0.95
      );
      // не даём камере уйти под землю/потолок норы
      {
        const gg = p.underground ? burrowFloor(camPos.x, camPos.z) + 0.5 : groundHeight(camPos.x, camPos.z) + 0.5;
        if (camPos.y < gg) camPos.y = gg;
        if (p.underground && camPos.y > -2.1) camPos.y = -2.1;
      }
      camTarget.set(speaker.x, speaker.y, speaker.z);
      camera.position.lerp(camPos, Math.min(1, dt * 3.2));
      camera.lookAt(camTarget);
      void tmpV;
      void cDist;
    } else {
      const yaw = refs.cam.yaw;
      const pitch = refs.cam.pitch;
      const dist = p.sneaking ? refs.cam.dist * 0.85 : refs.cam.dist;
      const cy = p.y + (p.sneaking ? 1.1 : 1.5);
      camTarget.set(p.x, cy, p.z);
      const cx = p.x - Math.sin(yaw) * Math.cos(pitch) * dist;
      const cz = p.z - Math.cos(yaw) * Math.cos(pitch) * dist;
      let cyy = cy - Math.sin(pitch) * dist;
      const camGround = p.underground ? burrowFloor(cx, cz) + 0.4 : groundHeight(cx, cz) + 0.4;
      let ceil = 100;
      if (p.underground) ceil = -2.25;
      cyy = Math.max(cyy, camGround);
      cyy = Math.min(cyy, ceil);
      camPos.set(cx, cyy, cz);
      camera.position.lerp(camPos, Math.min(1, dt * 12));
      // тряска от укуса
      if (refs.cam.shake > 0.01) {
        refs.cam.shake = Math.max(0, refs.cam.shake - dt * 2.2);
        camera.position.x += (Math.random() - 0.5) * refs.cam.shake * 0.35;
        camera.position.y += (Math.random() - 0.5) * refs.cam.shake * 0.3;
      }
      camera.lookAt(camTarget);
    }

    syncT.current -= dt;
    if (syncT.current <= 0) {
      syncT.current = 0.12;
      // дома стены лечат: в домашней норе здоровье потихоньку растёт
      if (p.underground && st.hearts > 0 && st.hearts < 12) {
        const hd = Math.hypot(p.x + 2, p.z - 31);
        if (hd < 6) {
          regenT.current += 0.12;
          if (regenT.current > 6) {
            regenT.current = 0;
            st.set({ hearts: Math.min(12, st.hearts + 1) });
          }
        } else regenT.current = 0;
      } else regenT.current = 0;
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
      const prm: string | null = !inDialogue && cur
        ? cur.kind === "gnaw" ? `Жми [F] / клик — укус: ${cur.label} (можно держать)`
        : cur.kind === "seed" ? `Нажми [E] — ${cur.label}`
        : `Нажми [E] — ${cur.label}` : null;
      const prmKey: string | null = !inDialogue && cur ? (cur.kind === "gnaw" ? "F" : "E") : null;
      st.set({
        compassYaw: refs.cam.yaw,
        playerX: p.x, playerZ: p.z, playerY: p.y,
        sneaking: p.sneaking, sprinting: p.sprinting, grounded: p.grounded,
        detection: maxAlert, chased: anyChase,
        prompt: prm, promptKey: prmKey,
        threatDir: closest ? closest.angle : null,
      });
    }
  });

  return (
    <group ref={group}>
      <RatModel furLevel={furLevel} />
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.55, 20]} />
        <meshBasicMaterial color="black" transparent opacity={0.25} depthWrite={false} />
      </mesh>
    </group>
  );
}

export function npcWorldPos(npcId: string): { x: number; y: number; z: number } | null {
  switch (npcId) {
    case "elder": return { x: NPC_SPOTS.elder.x, y: groundHeight(NPC_SPOTS.elder.x, NPC_SPOTS.elder.z), z: NPC_SPOTS.elder.z };
    case "mila": return { x: NPC_SPOTS.mila.x, y: groundHeight(NPC_SPOTS.mila.x, NPC_SPOTS.mila.z), z: NPC_SPOTS.mila.z };
    case "frog": return { x: NPC_SPOTS.frog.x, y: groundHeight(NPC_SPOTS.frog.x, NPC_SPOTS.frog.z), z: NPC_SPOTS.frog.z };
    case "sparrow": return { x: NPC_SPOTS.sparrow.x, y: groundHeight(NPC_SPOTS.sparrow.x, NPC_SPOTS.sparrow.z), z: NPC_SPOTS.sparrow.z };
    case "beetle": return { x: NPC_SPOTS.beetle.x, y: burrowFloor(NPC_SPOTS.beetle.x, NPC_SPOTS.beetle.z), z: NPC_SPOTS.beetle.z };
    case "peak": return { x: 0, y: groundHeight(0, -92) + 1, z: -92 };
    default: return null;
  }
}

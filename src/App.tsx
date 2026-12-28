import { PimGame } from "./ui/PimGame";
import { Suspense, useState } from "react";
import { Splash } from "./ui/Splash";
import { TravelScreen } from "./ui/TravelScreen";
import { GrottoUI } from "./ui/GrottoUI";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGame, refs } from "./game/store";
import { World } from "./game/WorldScene";
import { Player } from "./game/Player";
import { Predators } from "./game/Predators";
import { NPCs } from "./game/NPCs";
import { HUD, Intro } from "./ui/HUD";
import { IntroDirector } from "./game/Cutscene";
import { GameMenu } from "./ui/GameMenu";
import { PostFX } from "./game/PostFX";
import { MainMenu, DeathScreen, VictoryScreen } from "./ui/Menus";
import { groundHeight, WORLD } from "./game/world";
import { SkyEnvironment } from "./game/gfx/env";
import { DDGI } from "./game/gfx/DDGI";
import { IconDefs } from "./ui/icons";
import { Occlusion } from "./game/gfx/Occlusion";
import { detectGraphics } from "./game/autoGraphics";
import { TravelLoader } from "./game/TravelLoader";
import { FoliageAA, ultraDpr } from "./game/gfx/ultra";

/**
 * Главное меню — неподвижный кадр: камера стоит сзади-слева от Пипа и смотрит на пик горы,
 * крысёнок справа в кадре (слева — меню). Никаких облётов: поза выставляется каждый кадр одинаково.
 */
function MenuShot() {
  const phase = useGame((s) => s.phase);
  useFrame((st) => {
    if (phase !== "menu") {
      const c = st.camera as THREE.PerspectiveCamera;
      if (c.fov === 50) { c.fov = 58; c.updateProjectionMatrix(); } // вернуть игровое поле зрения
      return;
    }
    const p = refs.player;
    // под землёй крысёнка не видно — показываем опушку у входа в норы
    const ax = p.underground ? WORLD.spawn.x : p.x;
    const az = p.underground ? WORLD.spawn.z : p.z;
    const yaw = p.underground ? Math.PI : p.yaw;
    const gy = groundHeight(ax, az);
    if (!p.underground) {
      // Пип стоит на земле и не двигается
      p.y = gy; p.vx = p.vy = p.vz = 0; p.speed = 0;
      p.sprinting = false; p.runPose = false; p.grounded = true; p.climb = null;
    }
    const cam = st.camera as THREE.PerspectiveCamera;
    if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); }
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw); // вправо от крысёнка
    const dist = 3.4;
    const tanH = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect;
    const lateral = window.innerWidth >= 1024 ? dist * tanH * 0.44 : 0;
    const cx = ax - fx * dist - rx * lateral, cz = az - fz * dist - rz * lateral;
    const cy = Math.max(gy, groundHeight(cx, cz)) + 0.85;
    cam.position.set(cx, cy, cz);
    cam.lookAt(cx + fx * 14, cy + 1.7, cz + fz * 14);
  });
  return null;
}

function Scene() {
  const graphics = useGame((s) => s.graphics);
  return (
    <>
      <SkyEnvironment />
      <World graphics={graphics} />
      {graphics === "ultra" && <DDGI />}
      <group userData={{ noFade: true }}>
        <Player furLevel={graphics} />
        <Predators />
        <NPCs />
      </group>
      <Occlusion />
      <FoliageAA graphics={graphics} />
      <MenuShot />
      <IntroDirector />
      <PostFX graphics={graphics} />
      <TravelLoader />
    </>
  );
}

function Overlays() {
  const mini = useGame((s) => s.mini);
  return mini ? <PimGame /> : null;
}

export default function App() {
  const phase = useGame((s) => s.phase);
  const graphics = useGame((s) => s.graphics);
  const paused = useGame((s) => s.menu !== null || s.mini || s.tutorial !== null || (s.panel !== null && s.panel !== "fishing"));
  const max = graphics === "low" ? 0.75 : graphics === "medium" ? 1 : 1.35;
  // интро студии: сцена монтируется под ним, меню появляется после
  const [boot, setBoot] = useState(false);
  const [intro, setIntro] = useState(true);
  const dpr = graphics === "ultra" ? ultraDpr() : Math.min(max, window.devicePixelRatio || 1);
  // качество подбирается под заставкой и сразу идёт в сборку мира
  const start = () => {
    const level = detectGraphics();
    useGame.getState().set({ graphics: level, autoGraphics: level });
    setBoot(true);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c1626] font-sans select-none">
      {boot && <Canvas
        frameloop={paused ? "demand" : "always"}
        shadows
        dpr={dpr}
        gl={{ antialias: graphics === "medium", powerPreference: "high-performance" }}
        camera={{ fov: 58, near: 0.1, far: 900, position: [0, 4, 40] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          gl.shadowMap.type = THREE.PCFShadowMap;
        }}
      >
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>}

      <IconDefs />
      {phase === "intro" && <Intro />}
      {(phase === "playing" || phase === "dead" || phase === "victory") && <HUD />}
      {phase === "menu" && !intro && <MainMenu />}
      {phase === "dead" && <DeathScreen />}
      {phase === "victory" && <VictoryScreen />}

      {phase === "playing" && <GameMenu />}
      {phase === "playing" && <Overlays />}
      {phase === "playing" && <GrottoUI />}
      <TravelScreen />
      {intro && <Splash onBoot={start} onDone={() => setIntro(false)} />}
    </div>
  );
}

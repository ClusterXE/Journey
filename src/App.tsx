import { Suspense } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGame } from "./game/store";
import { World } from "./game/World";
import { Player } from "./game/Player";
import { Predators } from "./game/Predators";
import { NPCs } from "./game/NPCs";
import { HUD, Intro } from "./ui/HUD";
import { IntroDirector } from "./game/Cutscene";
import { PostFX } from "./game/PostFX";
import { MainMenu, DeathScreen, VictoryScreen } from "./ui/Menus";
import { groundHeight } from "./game/world";

function MenuOrbit() {
  const phase = useGame((s) => s.phase);
  useFrame((st) => {
    if (phase !== "menu") return;
    const t = st.clock.elapsedTime * 0.08;
    const cx = Math.sin(t) * 26;
    const cz = 10 + Math.cos(t) * 26;
    const cy = groundHeight(cx, cz) + 7;
    st.camera.position.lerp(new THREE.Vector3(cx, cy, cz), 0.03);
    st.camera.lookAt(0, groundHeight(0, 10) + 2, -20);
  });
  return null;
}

function Scene() {
  const graphics = useGame((s) => s.graphics);
  return (
    <>
      <World graphics={graphics} />
      <Player furLevel={graphics} />
      <Predators />
      <NPCs />
      <MenuOrbit />
      <IntroDirector />
      <PostFX graphics={graphics} />
    </>
  );
}

export default function App() {
  const phase = useGame((s) => s.phase);
  const graphics = useGame((s) => s.graphics);
  const max = graphics === "low" ? 0.75 : graphics === "medium" ? 1 : graphics === "high" ? 1.35 : 2;
  const dpr = Math.min(max, window.devicePixelRatio || 1);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c1626] font-sans select-none">
      <Canvas
        shadows
        dpr={dpr}
        gl={{ antialias: graphics === "medium", powerPreference: "high-performance" }}
        camera={{ fov: 58, near: 0.1, far: 600, position: [0, 4, 40] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          gl.shadowMap.type = THREE.PCFShadowMap;
        }}
      >
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>

      {phase === "intro" && <Intro />}
      {(phase === "playing" || phase === "dead" || phase === "victory") && <HUD />}
      {phase === "menu" && <MainMenu />}
      {phase === "dead" && <DeathScreen />}
      {phase === "victory" && <VictoryScreen />}

      {phase === "playing" && (
        <div className="pointer-events-none absolute bottom-2 left-3 z-10 text-[10px] font-semibold tracking-widest text-white/35 uppercase">
          Rat Journey • Глава 1 • {graphics.toUpperCase()}
        </div>
      )}
    </div>
  );
}

// Подгрузка локации под чёрным экраном перехода: строим отложенную геометрию,
// компилируем шейдеры, заливаем текстуры в видеопамять и ждём, пока кадры станут ровными.
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGame } from "./store";
import { travelLoad } from "./travel";
import { prepareBurrows } from "./grotto/DepthsScene";

type Stage = "idle" | "settle" | "compile" | "compiling" | "textures" | "warm";

export function TravelLoader() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const st = useRef({ stage: "idle" as Stage, frames: 0, smooth: 0, textures: [] as THREE.Texture[], run: 0 });
  const target = useRef<THREE.WebGLRenderTarget | null>(null);
  useEffect(() => () => { st.current.run++; target.current?.dispose(); }, []);

  useFrame((_, dt) => {
    const s = st.current;
    const travel = useGame.getState().travel;
    if (!travel || !travelLoad.moved) { s.stage = "idle"; return; }
    if (travelLoad.done) return;
    if (s.stage === "idle") { s.stage = "settle"; s.frames = 0; s.run++; return; }
    if (s.stage === "settle") {
      // пара кадров, чтобы камера переехала и включилась нужная половина мира
      if (++s.frames < 3) return;
      if (travel.dir === "down") prepareBurrows();
      s.stage = "compile";
    } else if (s.stage === "compile") {
      s.stage = "compiling";
      const run = s.run;
      // шейдеры собираются под тот же HDR-буфер, в который рисует постобработка
      const prev = gl.getRenderTarget();
      if (useGame.getState().graphics !== "low") {
        target.current ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
        gl.setRenderTarget(target.current);
      }
      const compiled = gl.compileAsync(scene, camera);
      gl.setRenderTarget(prev);
      const next = () => {
        if (st.current.run !== run) return;
        const found = new Set<THREE.Texture>();
        scene.traverseVisible((o) => {
          const m = (o as THREE.Mesh).material;
          if (!m) return;
          for (const mat of Array.isArray(m) ? m : [m])
            for (const v of Object.values(mat)) if (v instanceof THREE.Texture && v.image && !(v as { isRenderTargetTexture?: boolean }).isRenderTargetTexture) found.add(v);
        });
        s.textures = [...found];
        s.stage = "textures";
      };
      compiled.then(next, next);
    } else if (s.stage === "textures") {
      for (const t of s.textures.splice(0, 4)) gl.initTexture(t);
      if (!s.textures.length) { s.stage = "warm"; s.frames = 0; s.smooth = 0; }
    } else if (s.stage === "warm") {
      s.frames++;
      s.smooth = dt < 0.07 ? s.smooth + 1 : 0;
      if (s.smooth >= 12 || s.frames > 90) travelLoad.done = true;
    }
  });
  return null;
}

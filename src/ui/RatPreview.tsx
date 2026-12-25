import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { createRatRig, defaultInput, PALETTES } from "../game/models/ratRig";

function Model() {
  const rat = useMemo(() => createRatRig("medium", PALETTES.hero, "hero", true), []);
  const input = useRef(defaultInput());
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const box = new THREE.Box3().setFromObject(rat.rig.group);
    const c = box.getCenter(new THREE.Vector3());
    const r = box.getSize(new THREE.Vector3()).length();
    camera.position.set(c.x, c.y + r * 0.15, c.z + r * 1.15);
    camera.lookAt(c);
    return () => rat.dispose();
  }, [rat, camera]);
  useFrame((st, dt) => {
    rat.update(Math.min(dt, 0.05), st.clock.elapsedTime, input.current);
    rat.rig.group.rotation.y = Math.sin(st.clock.elapsedTime * 0.4) * 0.8;
  });
  return <primitive object={rat.rig.group} />;
}

export const RatPreview = () => (
  <Canvas camera={{ fov: 40 }}>
    <hemisphereLight args={["#fff3d6", "#2a3a20", 2]} />
    <directionalLight position={[3, 4, 5]} intensity={2} />
    <Model />
  </Canvas>
);

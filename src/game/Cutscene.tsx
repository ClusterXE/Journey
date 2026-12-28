// Лужа с настоящим отражением и проигрыватель пролога.
import { FxPoints } from "./gfx/particles";
import { pom } from "./gfx/pom";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { refs, useGame } from "./store";
import { INTRO, setFov, WASH_Z, GROTTO } from "./cine";
import { groundHeight, PUDDLE } from "./world";
import { caveFloor, caveSdf } from "./cave";
import { playSplash } from "./audio";
import { voicePlaying } from "./voiceover";
import { dotTexture } from "./Foliage";

const water = { time: { value: 0 }, ripple: { value: 0.1 } };

const waterShader = {
  name: "PuddleShader",
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 }, uRipple: { value: 0.1 } },
  vertexShader: `
    uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vP;
    void main(){
      vP = position.xy;
      vUv = textureMatrix * vec4(position,1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec3 color; uniform float uTime, uRipple;
    varying vec4 vUv; varying vec2 vP;
    void main(){
      vec2 p = vP - vec2(0.0, -1.0);
      float d = length(p);
      float ring = sin(d*17.0 - uTime*6.0) * exp(-d*1.1);
      vec2 n = normalize(p + 1e-4) * ring * 0.05 * uRipple;
      n += vec2(sin(vP.y*5.0 + uTime*1.1), cos(vP.x*6.0 - uTime*0.9)) * 0.0022;
      vec4 uv = vUv; uv.xy += n * uv.w;
      vec3 refl = texture2DProj(tDiffuse, uv).rgb;
      float edge = smoothstep(${(PUDDLE.r * 0.6).toFixed(2)}, ${(PUDDLE.r * 1.03).toFixed(2)}, length(vP));
      vec3 c = mix(refl * vec3(0.82,0.92,0.95) + color * 0.06, color * 0.35, edge);
      c += max(ring,0.0) * uRipple * 0.12;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export function Puddle({ graphics }: { graphics: string }) {
  const y = caveFloor(GROTTO.x, GROTTO.z);
  const { mirror, flat, geo } = useMemo(() => {
    const geo = new THREE.CircleGeometry(PUDDLE.r, 64);
    const pos = geo.attributes.position;
    for (let i = 1; i < pos.count; i++) {
      const x = pos.getX(i), yy = pos.getY(i), a = Math.atan2(yy, x);
      const k = 1 + Math.sin(a * 3 + 1) * 0.07 + Math.sin(a * 7) * 0.03;
      pos.setXY(i, x * k, yy * k);
    }
    const size = graphics === "ultra" ? 1024 : graphics === "low" ? 256 : 512;
    const mirror = new Reflector(geo, { textureWidth: size, textureHeight: size, color: 0x3d5560, clipBias: 0.003, shader: waterShader });
    mirror.rotation.x = -Math.PI / 2;
    mirror.userData.noAO = true;
    const flat = new THREE.MeshStandardMaterial({ color: "#3f6170", roughness: 0.05, metalness: 0.7 });
    return { mirror, flat, geo };
  }, [graphics]);
  useEffect(() => () => { mirror.dispose(); flat.dispose(); geo.dispose(); }, [mirror, flat, geo]);
  const far = useRef<THREE.Mesh>(null);

  useFrame((st, dt) => {
    water.time.value += dt;
    const u = (mirror.material as THREE.ShaderMaterial).uniforms;
    u.uTime.value = water.time.value;
    u.uRipple.value = water.ripple.value;
    if (useGame.getState().phase !== "intro") water.ripple.value = 0.12;
    // отражение считаем только вблизи — экономим кадры
    const near = st.camera.position.distanceTo(mirror.position) < 16;
    mirror.visible = near;
    if (far.current) far.current.visible = !near;
  });

  return (
    <group>
      <primitive object={mirror} position={[GROTTO.x, y + 0.015, GROTTO.z]} />
      <mesh ref={far} geometry={geo} material={flat} position={[GROTTO.x, y + 0.015, GROTTO.z]} rotation={[-Math.PI / 2, 0, 0]} />
      {Array.from({ length: 26 }).map((_, i) => {
        const a = (i / 26) * Math.PI * 2 + Math.sin(i * 7) * 0.1;
        if (Math.cos(a - Math.PI / 2) > 0.85) return null; // свободный берег для крысёнка
        const r = PUDDLE.r * 1.08 + Math.sin(i * 13) * 0.12;
        const s = 0.08 + Math.abs(Math.sin(i * 3.7)) * 0.13;
        return (
          <mesh key={i} position={[GROTTO.x + Math.cos(a) * r, y + s * 0.2, GROTTO.z + Math.sin(a) * r]} rotation={[i, i * 2, 0]} scale={[s, s * 0.6, s]} castShadow receiveShadow>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial {...pom("rock", { scale: 0.7, depth: 0.12 })} color={i % 3 ? "#7d7a70" : "#635c50"} roughness={0.85} flatShading />
          </mesh>
        );
      })}
    </group>
  );
}

const DROPS = 90;

export function IntroDirector() {
  const phase = useGame((s) => s.phase);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const pts = useRef<THREE.Points>(null);
  const drops = useMemo(() => ({
    pos: new Float32Array(DROPS * 3).fill(-100),
    vel: new Float32Array(DROPS * 3),
    next: 0, acc: 0, splash: 0,
  }), []);
  const tmp = useMemo(() => ({ cam: new THREE.Vector3(), look: new THREE.Vector3(), b: new THREE.Vector3() }), []);

  useEffect(() => {
    if (phase !== "intro") return;
    const I = refs.intro;
    I.index = 0; I.t = 0; I.next = false; I.skip = false;
    drops.pos.fill(-100);
    useGame.getState().set({ introLine: 0 });
  }, [phase, drops]);

  useFrame((_, dtRaw) => {
    const st = useGame.getState();
    const dt = Math.min(dtRaw, 0.05);
    const gy = caveFloor(GROTTO.x, GROTTO.z);
    const p = refs.player;
    const I = refs.intro;

    // капли
    const washing = st.phase === "intro" && INTRO[I.index]?.emote === "wash" && I.t > 0.8;
    if (washing) {
      drops.acc += dt * 40;
      drops.splash -= dt;
      if (drops.splash <= 0) { drops.splash = 1.3; playSplash(); }
      while (drops.acc > 1) {
        drops.acc -= 1;
        const i = drops.next++ % DROPS;
        drops.pos.set([p.x + (Math.random() - 0.5) * 0.22, p.y + 0.62 + Math.random() * 0.16, p.z - 0.55 + Math.random() * 0.1], i * 3);
        drops.vel.set([(Math.random() - 0.5) * 0.9, Math.random() * 0.9, -Math.random() * 0.6], i * 3);
      }
    }
    for (let i = 0; i < DROPS; i++) {
      if (drops.pos[i * 3 + 1] < -50) continue;
      drops.vel[i * 3 + 1] -= 6 * dt;
      for (let a = 0; a < 3; a++) drops.pos[i * 3 + a] += drops.vel[i * 3 + a] * dt;
      if (drops.pos[i * 3 + 1] < gy) drops.pos[i * 3 + 1] = -100;
    }
    if (pts.current) pts.current.geometry.attributes.position.needsUpdate = true;

    if (st.phase !== "intro" || st.tale) return;

    I.t += dt;
    if (I.next || (I.t > INTRO[I.index].dur && !voicePlaying())) {
      I.next = false;
      I.t = 0;
      I.index++;
      if (I.index >= INTRO.length) I.skip = true;
      else st.set({ introLine: I.index });
    }
    if (I.skip) {
      I.skip = false;
      refs.talking = null;
      p.x = PUDDLE.x; p.z = PUDDLE.z + WASH_Z + 0.3; p.y = groundHeight(p.x, p.z); p.underground = false;
      p.vx = p.vz = p.vy = p.speed = 0;
      // камера смотрит на Старейшину
      refs.cam.yaw = Math.atan2(2.5 - p.x, 28.5 - p.z);
      refs.cam.pitch = -0.32;
      p.yaw = refs.cam.yaw;
      st.set({ phase: "playing", toast: "Дедушка Мых ждёт у норы — следуй за золотым кристаллом" });
      return;
    }

    const shot = INTRO[I.index];
    I.emote = shot.emote;
    I.crouch = shot.crouch;
    water.ripple.value = THREE.MathUtils.lerp(water.ripple.value, shot.ripple, 1 - Math.exp(-2 * dt));

    // первый план: крысёнок подходит к воде
    const walk = I.index === 0 ? THREE.MathUtils.smoothstep(I.t, 0.3, 4.4) : 1;
    const z = GROTTO.z + WASH_Z + (1 - walk) * 3.2;
    p.speed = I.index === 0 && walk < 0.995 ? Math.min(1.5, Math.abs(z - p.z) / Math.max(dt, 0.001)) : 0;
    p.x = GROTTO.x; p.z = z; p.y = gy; p.yaw = Math.PI;
    p.grounded = true; p.vy = 0; p.underground = true;
    if (I.emote === "wash" && I.index === 1 && I.t < 0.5) I.emote = "idle";

    const u = THREE.MathUtils.smoothstep(I.t / shot.dur, 0, 1);
    tmp.cam.fromArray(shot.cam[0]).lerp(tmp.b.fromArray(shot.cam[1]), u);
    tmp.look.fromArray(shot.look[0]).lerp(tmp.b.fromArray(shot.look[1]), u);
    camera.position.set(GROTTO.x + tmp.cam.x, gy + tmp.cam.y, GROTTO.z + tmp.cam.z);
    for (let i = 0; i < 12 && caveSdf(camera.position.x, camera.position.y, camera.position.z) > -0.25; i++)
      camera.position.lerp(tmp.b.set(GROTTO.x, gy + 1.6, GROTTO.z + WASH_Z), 0.15);
    camera.lookAt(GROTTO.x + tmp.look.x, gy + tmp.look.y, GROTTO.z + tmp.look.z);
    setFov(camera, 46, 1);
  });

  return (
    <FxPoints ref={pts} kind="drop" size={0.03} color="#d8f2ff" opacity={0.85} frustumCulled={false} userData={{ noAO: true }}
      fallback={<pointsMaterial size={0.03} map={dotTexture()} color="#d8f2ff" transparent opacity={0.85} depthWrite={false} />}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[drops.pos, 3]} />
      </bufferGeometry>
    </FxPoints>
  );
}

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { WALL, SHELVES, REWARDS, ROOT, rootSolid, trailDist } from "./trails";
import { makeTree, SPECIES, LEAF_SHAPE } from "./trees";
import { barkMaterial, sprigMaterial } from "./gfx/foliageTextures";
import type { TreeKind } from "./world";
import { groundHeight, PATHS_CLEAR } from "./world";
import { rng } from "./noise";
import { refs, useGame } from "./store";
import { day } from "./DaySky";

function Many({ geo, mat, list, lift = 0 }: { geo: THREE.BufferGeometry; mat: THREE.Material; list: [number, number, number][]; lift?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!, o = new THREE.Object3D();
    list.forEach(([x, z, s], i) => {
      o.position.set(x, groundHeight(x, z) + lift * s, z);
      o.rotation.y = i * 2.4;
      o.scale.setScalar(s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [geo, list, lift]);
  return <instancedMesh ref={ref} args={[geo, mat, list.length]} receiveShadow />;
}

export function Trails({ graphics }: { graphics: string }) {
  const k = graphics === "low" ? 0.3 : graphics === "medium" ? 0.6 : 1;
  const flags = useGame((s) => s.flags);
  const a = useMemo(() => {
    const bush = makeTree("sapling", 7, 0.3 * k + 0.05, true), far = makeTree("oak", 31, 0.2, true), pine = makeTree("spruce", 32, 0.2, true);
    const leafOf = (t: TreeKind) => sprigMaterial(LEAF_SHAPE[t], ...SPECIES[t].leaf!);
    const r = rng(77);
    const walls = WALL.map(([x, z]) => [x, z, 0.55 + r() * 0.35] as [number, number, number]);
    const scrub: [number, number, number][] = [];
    for (let i = 0; scrub.length < 1100 * k && i < 6000; i++) {
      const x = r() * 150 - 75, z = r() * 150 - 58;
      if (PATHS_CLEAR(x, z) && trailDist(x, z) > 3.5) scrub.push([x, z, 0.18 + r() * r() * 0.5]);
    }
    // сплошная стена леса за границей игровой зоны
    const ring: [number, number, number][][] = [[], []];
    for (let i = 0; i < 700 * k; i++) {
      const side = i % 3, x = side === 2 ? r() * 200 - 100 : (side ? 1 : -1) * (72 + r() * 48), z = side === 2 ? 96 + r() * 45 : r() * 170 - 60;
      ring[i % 2].push([x, z, 0.8 + r() * 0.8]);
    }
    const glow: [number, number, number][] = [];
    while (glow.length < 150) {
      const x = r() * 110 - 55, z = r() * 125 - 55;
      if (PATHS_CLEAR(x, z)) for (let j = 0; j < 5; j++) glow.push([x + r() * 1.6, z + r() * 1.6, 0.5 + r()]);
    }
    return {
      bush, far, pine, walls, scrub, ring, glow, leaf: leafOf("sapling"), crowns: [leafOf("oak"), leafOf("spruce")],
      bark: barkMaterial(),
      shine: new THREE.MeshBasicMaterial({ color: "#7dffd9" }),
      cap: new THREE.SphereGeometry(0.11, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    };
  }, [k]);
  const space = useRef(false);
  useEffect(() => {
    const set = (v: boolean) => (e: KeyboardEvent) => e.code === "Space" && (space.current = v);
    const d = set(true), u = set(false);
    window.addEventListener("keydown", d);
    window.addEventListener("keyup", u);
    return () => { window.removeEventListener("keydown", d); window.removeEventListener("keyup", u); };
  }, []);
  const lights = useRef<THREE.Group>(null), shine = useRef<THREE.Group>(null), leaf = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const p = refs.player, s = useGame.getState();
    const gliding = !!s.flags.glide && space.current && !p.grounded && p.vy < -1.4;
    if (gliding) p.vy = -1.4;
    if (leaf.current) { leaf.current.visible = gliding; leaf.current.position.set(p.x, p.y + 1.5, p.z); }
    for (const r of REWARDS) {
      const top = groundHeight(r.on.x, r.on.z) + r.on.h;
      if (!s.flags[r.id] && Math.hypot(p.x - r.on.x, p.z - r.on.z) < 1.2 && Math.abs(p.y - top) < 0.8)
        s.set({ flags: { ...s.flags, [r.id]: true }, hearts: 12, toast: r.toast });
    }
    // корни поддаются только закалённым резцам: подойди и грызи (F)
    if (!s.flags.root && Math.hypot(p.x - (ROOT.ax + ROOT.bx) / 2, p.z - (ROOT.az + ROOT.bz) / 2) < 3.5) {
      if (!s.flags.teeth) { if (!s.toast) s.set({ toast: "Старые корни. Нужны резцы покрепче" }); }
      else if (s.gnawing) s.set({ flags: { ...s.flags, root: true }, toast: "Корни прогрызены!" });
    }
    rootSolid.r = s.flags.root ? 0 : ROOT.r;
    rootSolid.ax = s.flags.root ? 999 : ROOT.ax;
    rootSolid.bx = s.flags.root ? 999.1 : ROOT.bx;
    if (shine.current) shine.current.visible = day.night > 0.35;
    lights.current?.children.forEach((c, i) => {
      const near = a.glow.filter((_, j) => j % 5 === 0).sort((u, v) => Math.hypot(u[0] - p.x, u[1] - p.z) - Math.hypot(v[0] - p.x, v[1] - p.z))[i];
      c.position.set(near[0], groundHeight(near[0], near[1]) + 0.8, near[1]);
      (c as THREE.PointLight).intensity = day.night * 3;
    });
  });
  return (
    <group>
      <Many geo={a.bush.wood} mat={a.bark} list={a.walls} />
      <Many geo={a.bush.leaves!} mat={a.leaf} list={a.walls} />
      <Many geo={a.bush.leaves!} mat={a.leaf} list={a.scrub} lift={-1.6} />
      {[a.far, a.pine].map((t, i) => (
        <group key={i}><Many geo={t.wood} mat={a.bark} list={a.ring[i]} /><Many geo={t.leaves!} mat={a.crowns[i]} list={a.ring[i]} /></group>
      ))}
      <group ref={shine}><Many geo={a.cap} mat={a.shine} list={a.glow} lift={0.2} /></group>
      <group ref={lights}>{[0, 1, 2, 3].map((i) => <pointLight key={i} color="#5fffd0" distance={9} intensity={0} />)}</group>
      {SHELVES.map((s, i) => (
        <group key={i} position={[s.x, groundHeight(s.x, s.z), s.z]}>
          <mesh position={[0, s.h - 0.15, 0]} castShadow receiveShadow><cylinderGeometry args={[s.r, s.r * 0.7, 0.3, 14]} /><meshStandardMaterial color="#9a7448" /></mesh>
          <mesh position={[0, (s.h - 0.3) / 2, 0]} castShadow><cylinderGeometry args={[0.2, 0.34, Math.max(0.1, s.h - 0.3), 9]} /><meshStandardMaterial color="#5b4330" /></mesh>
        </group>
      ))}
      {REWARDS.map((r) => !flags[r.id] && (
        <mesh key={r.id} position={[r.on.x, groundHeight(r.on.x, r.on.z) + r.on.h + 0.6, r.on.z]}>
          <octahedronGeometry args={[0.3]} /><meshStandardMaterial color="#ffd978" emissive="#ffb52e" emissiveIntensity={1.4} />
        </mesh>
      ))}
      {!flags.root && [0, 1, 2, 3, 4, 5].map((i) => {
        const x = ROOT.ax + ((ROOT.bx - ROOT.ax) * i) / 5, z = ROOT.az + ((ROOT.bz - ROOT.az) * i) / 5;
        return <mesh key={i} position={[x, groundHeight(x, z) + 1.3, z]} rotation={[Math.sin(i * 4) * 0.3, i, Math.cos(i * 3) * 0.35]} castShadow><cylinderGeometry args={[0.2, 0.5, 3.4, 8]} /><meshStandardMaterial color="#4a3322" /></mesh>;
      })}
      <mesh ref={leaf} visible={false} scale={[1.1, 0.12, 0.8]}><sphereGeometry args={[1, 16, 8]} /><meshStandardMaterial color="#6da03c" /></mesh>
    </group>
  );
}

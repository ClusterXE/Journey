import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { refs, useGame } from "./store";
import { groundHeight, NPC_SPOTS } from "./world";
import { caveFloor as burrowFloor } from "./cave";
import { createRatRig, defaultInput, PALETTES, type Emote } from "./models/ratRig";
import { createBeetle, createFrog, createSparrow, createSquirrel, createHedgehog, createSnail, type Creature } from "./models/creatures";

type NpcId = "elder" | "mila" | "frog" | "sparrow" | "beetle" | "squirrel" | "hedgehog" | "snail";

/** Что сейчас делает NPC в диалоге */
function npcAct(id: NpcId): { emote: Emote; talking: boolean; inDlg: boolean } {
  const d = useGame.getState().dialogue;
  if (!d || d.npcId !== id) return { emote: "idle", talking: false, inDlg: false };
  const line = d.lines[d.index];
  const mine = line?.speaker === "npc";
  return {
    emote: mine ? line.emote ?? "explain" : d.index % 2 ? "nod" : "idle",
    talking: refs.talking === "npc",
    inDlg: true,
  };
}

/** поворот всего тела к крысёнку */
function useFacing(ref: React.RefObject<THREE.Group | null>, id: NpcId, x: number, z: number) {
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const p = refs.player;
    const inDlg = npcAct(id).inDlg;
    if (!inDlg && Math.hypot(p.x - x, p.z - z) > 9) return;
    let dy = Math.atan2(p.x - x, p.z - z) - g.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    g.rotation.y += dy * Math.min(1, (inDlg ? 7 : 2.5) * Math.min(dt, 0.05));
  });
}

// ── Кристалл в духе The Sims (золотой) ──
const crystalGeo = (() => {
  const g = new THREE.OctahedronGeometry(1, 0).toNonIndexed();
  // шестигранная бипирамида
  const verts: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, b = ((i + 1) / 6) * Math.PI * 2;
    const p1 = [Math.cos(a), 0, Math.sin(a)], p2 = [Math.cos(b), 0, Math.sin(b)];
    verts.push(0, 1.75, 0, ...p2, ...p1);
    verts.push(0, -1.75, 0, ...p1, ...p2);
  }
  g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  out.computeVertexNormals();
  return out;
})();

function Crystal({ height, active }: { height: number; active: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((st) => {
    const m = ref.current;
    if (!m) return;
    const t = st.clock.elapsedTime;
    m.rotation.y = t * 1.7;
    m.position.y = height + Math.sin(t * 2.4) * 0.06;
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.emissiveIntensity = active ? 0.55 + Math.sin(t * 4) * 0.2 : 0.25;
    m.visible = useGame.getState().phase !== "intro";
  });
  return (
    <mesh ref={ref} position={[0, height, 0]} scale={active ? 0.13 : 0.1} geometry={crystalGeo} userData={{ noAO: true }}>
      <meshStandardMaterial color="#ffc62e" emissive="#e08a00" metalness={0.65} roughness={0.18} flatShading />
    </mesh>
  );
}

// ── Мыши (на крысином риге) ──
function MouseNpc({ id, scale, quests, crystal }: { id: "elder" | "mila"; scale: number; quests: number[]; crystal: number }) {
  const g = useRef<THREE.Group>(null);
  const graphics = useGame((s) => s.graphics);
  const quest = useGame((s) => s.quest);
  const { x, z } = NPC_SPOTS[id];
  const y = groundHeight(x, z);
  const rat = useMemo(() => {
    const r = createRatRig(graphics, PALETTES[id], id);
    const bones = r.rig.bones;
    const std = (color: string, rough = 0.9) => new THREE.MeshStandardMaterial({ color, roughness: rough });
    const add = (bone: string, geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], sc: [number, number, number] = [1, 1, 1]) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos).sub(r.rig.bind[bone]);
      m.rotation.set(...rot);
      m.scale.set(...sc);
      m.castShadow = true;
      bones[bone].add(m);
    };
    if (id === "elder") {
      const hair = std("#eeeae0", 1);
      // пышная борода из прядей и брови
      const tuft = new THREE.SphereGeometry(1, 14, 10);
      for (let row = 0; row < 3; row++) {
        const n = 6 - row;
        for (let i = 0; i < n; i++) {
          const u = (i / (n - 1) - 0.5) * 2;
          add("jaw", tuft, hair, [u * (0.07 - row * 0.017), 0.908 - row * 0.042 + Math.abs(u) * 0.014, 0.245 - Math.abs(u) * 0.04 - row * 0.008],
            [-0.25, 0, u * 0.35], [0.024, 0.052 + (row === 2 ? 0.012 : 0), 0.022]);
        }
      }
      for (const m of [-1, 1]) {
        add("head", new THREE.CapsuleGeometry(0.014, 0.07, 4, 8), hair, [m * 0.095, 1.11, 0.205], [0, m * 0.4, Math.PI / 2 + m * 0.3]);
        add("head", new THREE.ConeGeometry(0.014, 0.13, 8), hair, [m * 0.075, 0.953, 0.315], [0, 0, m * 2.1]);
      }
      // плащ из листа
      const cape = new THREE.SphereGeometry(0.23, 20, 14, Math.PI * 0.95, Math.PI * 1.1, 0.35, 1.9);
      const leaf = std("#8a6a2c");
      leaf.side = THREE.DoubleSide;
      add("chest", cape, leaf, [0, 0.64, -0.015], [0, 0, 0], [1, 1.25, 0.95]);
    } else {
      const bow = std("#ef6f9d", 0.55);
      for (const m of [-1, 1]) add("head", new THREE.ConeGeometry(0.038, 0.09, 8), bow, [0.11 + m * 0.045, 1.17, 0.075], [0, 0, m * Math.PI / 2], [1, 1, 0.55]);
      add("head", new THREE.SphereGeometry(0.022, 10, 8), bow, [0.11, 1.17, 0.085]);
      // сумка для семечек
      add("hips", new THREE.SphereGeometry(0.1, 16, 12), std("#7c5a36"), [0.21, 0.45, 0.06], [0, 0, 0], [0.75, 1, 1]);
      add("chest", new THREE.TorusGeometry(0.2, 0.014, 6, 32), std("#5e4226"), [0.005, 0.63, 0.005], [Math.PI / 2, -0.75, 0], [1, 0.85, 1]);
    }
    r.rig.group.scale.setScalar(scale);
    return r;
  }, [graphics, id, scale]);

  const staff = useMemo(() => {
    if (id !== "elder") return null;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 0, 0), new THREE.Vector3(-0.02, 0.35, 0.01), new THREE.Vector3(0.015, 0.7, -0.01),
      new THREE.Vector3(-0.01, 0.98, 0), new THREE.Vector3(0.07, 1.08, 0), new THREE.Vector3(0.11, 1.0, 0),
    ]);
    return new THREE.TubeGeometry(curve, 40, 0.025, 8);
  }, [id]);
  const staffRef = useRef<THREE.Mesh>(null);

  useEffect(() => () => rat.dispose(), [rat]);
  useFacing(g, id, x, z);

  const input = useRef(defaultInput());
  const hand = useMemo(() => new THREE.Vector3(), []);
  useFrame((st, dt) => {
    if (!g.current || g.current.position.distanceToSquared(st.camera.position) > 3600) return;
    const act = npcAct(id);
    const inp = input.current;
    inp.emote = act.emote;
    inp.talking = act.talking;
    inp.old = id === "elder" ? 1 : 0;
    inp.floorY = y;
    rat.update(Math.min(dt, 0.05), st.clock.elapsedTime + (id === "mila" ? 7 : 3), inp);
    if (staffRef.current) {
      // посох следует за правой лапой, оставаясь опорой на земле
      rat.handR.updateWorldMatrix(true, false);
      g.current.worldToLocal(rat.handR.getWorldPosition(hand));
      const resting = hand.y < 0.75;
      staffRef.current.position.set(resting ? hand.x - 0.03 : -0.3, 0, resting ? hand.z + 0.02 : 0.12);
    }
  });

  return (
    <group ref={g} position={[x, y, z]}>
      <primitive object={rat.rig.group} />
      {staff && (
        <mesh ref={staffRef} geometry={staff} castShadow>
          <meshStandardMaterial color="#6b4a2c" roughness={0.95} />
        </mesh>
      )}
      <Crystal height={crystal} active={quests.includes(quest)} />
    </group>
  );
}

// ── Лягушка, воробей, жук ──
function CreatureNpc({ id, make, quests, crystal, lift = 0, children }: {
  id: "frog" | "sparrow" | "beetle" | "squirrel" | "hedgehog" | "snail";
  make: (graphics: string) => Creature;
  quests: number[];
  crystal: number;
  lift?: number;
  children?: React.ReactNode;
}) {
  const g = useRef<THREE.Group>(null);
  const graphics = useGame((s) => s.graphics);
  const quest = useGame((s) => s.quest);
  const { x, z } = NPC_SPOTS[id];
  const y = id === "beetle" ? burrowFloor(x, z) : groundHeight(x, z);
  const c = useMemo(() => make(graphics), [make, graphics]);
  useFacing(g, id, x, z);
  useFrame((st, dt) => {
    if (!g.current || Math.hypot(x - st.camera.position.x, z - st.camera.position.z) > 60) return;
    const act = npcAct(id);
    c.update(Math.min(dt, 0.05), st.clock.elapsedTime, act.emote, act.talking);
  });
  return (
    <group position={[x, y, z]}>
      {children}
      <group ref={g} position={[0, 0, 0]}>
        <group position={[0, lift, 0]}>
          <primitive object={c.group} />
        </group>
        <Crystal height={crystal} active={quests.includes(quest)} />
      </group>
    </group>
  );
}

export function NPCs() {
  const flags = useGame((s) => s.flags);
  // кристалл горит над теми, у кого есть дело
  const side = (done?: boolean) => (done ? [] : [0, 1, 2, 3, 4, 5, 6]);
  return (
    <group>
      <MouseNpc id="elder" scale={1.04} quests={[0]} crystal={1.62} />
      <MouseNpc id="mila" scale={0.86} quests={[2]} crystal={1.4} />
      <CreatureNpc id="beetle" make={createBeetle} quests={[1]} crystal={1.0} />
      <CreatureNpc id="squirrel" make={createSquirrel} quests={side(flags.squirrelDone)} crystal={1.55} />
      <CreatureNpc id="hedgehog" make={createHedgehog} quests={side(flags.hedgehogDone)} crystal={1.15} />
      <CreatureNpc id="snail" make={createSnail} quests={side(!!flags.metSnail)} crystal={1.3} />
      <CreatureNpc id="frog" make={createFrog} quests={[4]} crystal={1.45}>
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[1.0, 40, 0.3, Math.PI * 2 - 0.3]} />
          <meshStandardMaterial color="#2f7a3b" roughness={0.7} side={THREE.DoubleSide} />
        </mesh>
      </CreatureNpc>
      <CreatureNpc id="sparrow" make={createSparrow} quests={[5]} crystal={2.0} lift={0.92}>
        {/* пенёк, на котором сидит Чик */}
        <mesh position={[0, 0.43, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.26, 0.38, 0.9, 14]} />
          <meshStandardMaterial color="#5a4232" roughness={1} />
        </mesh>
        <mesh position={[0, 0.885, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.25, 14]} />
          <meshStandardMaterial color="#a5825a" roughness={1} />
        </mesh>
      </CreatureNpc>
    </group>
  );
}

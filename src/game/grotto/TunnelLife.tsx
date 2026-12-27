// Убранство лазов и четыре мини-истории: гости вылезают прямо из стены
import { useLayoutEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SEGMENTS, HOLES, CRAWL_Y, climbIn } from "./burrows";
import { rng } from "../noise";
import { refs, useGame, type DialogueLine } from "../store";
import { earn } from "./logic";

const n = (text: string): DialogueLine => ({ speaker: "npc", text });
const ask = (...choices: [string, string][]): DialogueLine => ({ speaker: "hero", text: "…", emote: "think", choices });

interface Story { seg: number; who: string; color: string; body: string; lines: DialogueLine[]; prize: number }
const STORIES: Story[] = [
  { seg: 1, who: "Крот Пахом", color: "#c9a0a0", body: "#2e2a2c", prize: 5, lines: [n("Тьфу! Опять не туда вырыл. Ты чего тут со спичкой? Глазам больно!"), ask(["Прости, я приглушу.", "Воспитанный. Держи — нашёл, пока рыл."], ["А чего ты без стука?", "У земли дверей нет, малыш. На, не сердись."])] },
  { seg: 9, who: "Сороконожка Клава", color: "#e8b070", body: "#a8502c", prize: 4, lines: [n("Ой-ой! Я потеряла башмачок. Один из сорока. Ходить теперь косо!"), ask(["Какой именно?", "Двадцать третий левый… Ах, вот же он, на мне! Спасибо за вопрос!"], ["Можно и без одного.", "Без одного?! Хотя… так даже модно. Держи за совет."])] },
  { seg: 13, who: "Летучая мышь Ночка", color: "#b0a0e0", body: "#3c3458", prize: 6, lines: [n("Погаси! Нет, не гаси — темно ему станет, бедному. Это ты Орешков сын?"), ask(["Ты знала отца?", "Он полз здесь с такой же спичкой. Искал короткий путь к горам."], ["Откуда ты знаешь?", "Эхо всё помнит. Пахнешь так же: семечками и упрямством."])] },
  { seg: 17, who: "Жук-почтальон Фома", color: "#90d0b0", body: "#1f6a55", prize: 7, lines: [n("Почта! Тридцать лет несу письмо по этим лазам. Адресат — «первому, кто с огоньком»."), ask(["Это я!", "«Не бойся темноты, бойся пройти мимо друга». Всё. Наконец-то в отпуск!"], ["А кто написал?", "Подпись съел слизняк. Оставь себе, и монетки тоже."])] },
];
const mid = (i: number) => { const [a, b] = SEGMENTS[i]; return new THREE.Vector2((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); };

/** корни, грибы, кристаллы и камешки вдоль всех ходов */
function Decor({ kind }: { kind: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const spots = SEGMENTS.flatMap(([a, b]) => {
    const count = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.3);
    return Array.from({ length: count }, (_, i) => [a, b, (i + 0.5) / count] as const);
  })
    .filter(([a, b, u]) => !HOLES.some((h) => Math.hypot(a[0] + (b[0] - a[0]) * u - h.x, a[1] + (b[1] - a[1]) * u - h.z) < 2.5));
  useLayoutEffect(() => {
    const m = ref.current!, o = new THREE.Object3D(), r = rng(300 + kind);
    spots.forEach(([a, b, u], i) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), side = r() < 0.5 ? -1 : 1;
      const off = side * (kind === 0 ? r() * 0.6 : 0.55 + r() * 0.2);
      o.position.set(a[0] + (b[0] - a[0]) * u - ((b[1] - a[1]) / len) * off, CRAWL_Y + [1.55, 0.14, 0.2, 0.05][kind], a[1] + (b[1] - a[1]) * u + ((b[0] - a[0]) / len) * off);
      o.rotation.set((r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7);
      o.scale.setScalar((i + kind) % 2 ? 0.5 + r() : 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [kind]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} frustumCulled={false}>
      {kind === 0 ? <cylinderGeometry args={[0.035, 0.008, 0.7, 5]} /> : kind === 1 ? <sphereGeometry args={[0.13, 10, 6, 0, 6.3, 0, 1.6]} /> : kind === 2 ? <octahedronGeometry args={[0.15]} /> : <dodecahedronGeometry args={[0.11]} />}
      <meshStandardMaterial color={["#6b4a2c", "#9affd0", "#c0a0ff", "#a49a8c"][kind]} emissive={["#000000", "#3fd8a0", "#7a50d8", "#000000"][kind]} emissiveIntensity={0.8} roughness={0.7} />
    </instancedMesh>
  );
}

export function TunnelLife() {
  const [on, setOn] = useState<number | null>(null);
  const guest = useRef<THREE.Group>(null), t0 = useRef(0), root = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const p = refs.player, s = useGame.getState();
    if (root.current) root.current.visible = p.crawl;
    if (!p.crawl || climbIn.t >= 0) return;
    if (on === null) {
      const i = STORIES.findIndex((q, k) => !s.flags[`story${k}`] && mid(q.seg).distanceTo(new THREE.Vector2(p.x, p.z)) < 1.3 && p.actT <= 0);
      if (i < 0) return;
      setOn(i); t0.current = clock.elapsedTime;
      const q = STORIES[i];
      s.startDialogue({ npcId: "cine", npcName: q.who, npcColor: q.color, lines: q.lines, index: 0, onDone: `story${i}` });
      return;
    }
    const g = guest.current;
    if (g) {
      const k = THREE.MathUtils.smoothstep(clock.elapsedTime - t0.current, 0, 0.9);
      const sx = Math.sin(p.yaw), sz = Math.cos(p.yaw), side = 1.1 * (1 - k);
      g.position.set(p.x + sx * 1.35 - sz * side, CRAWL_Y + 0.35 + Math.sin(clock.elapsedTime * 3) * 0.04, p.z + sz * 1.35 + sx * side);
      g.rotation.y = p.yaw + Math.PI;
      g.scale.setScalar(0.3 + k * 0.7);
    }
    if (!s.dialogue) { earn(STORIES[on].prize, STORIES[on].who); setOn(null); }
  });
  const q = on !== null ? STORIES[on] : null;
  return (
    <group ref={root}>
      {[0, 1, 2, 3].map((k) => <Decor key={k} kind={k} />)}
      {q && (
        <group ref={guest}>
          <mesh scale={[1, 0.9, 1.15]}><sphereGeometry args={[0.34, 16, 12]} /><meshStandardMaterial color={q.body} roughness={0.8} /></mesh>
          <mesh position={[0, 0.16, 0.33]}><sphereGeometry args={[0.19, 14, 10]} /><meshStandardMaterial color={q.body} /></mesh>
          {[-0.08, 0.08].map((x) => <mesh key={x} position={[x, 0.22, 0.49]}><sphereGeometry args={[0.035, 8, 6]} /><meshBasicMaterial color="#fff2c0" /></mesh>)}
          <mesh position={[0, 0.12, 0.54]}><sphereGeometry args={[0.055, 8, 6]} /><meshStandardMaterial color="#d9898a" /></mesh>
          {on === 2 && [-1, 1].map((d) => <mesh key={d} position={[d * 0.45, 0.1, 0]} rotation={[0, 0, d * 0.5]} scale={[1, 0.08, 0.6]}><coneGeometry args={[0.3, 0.7, 4]} /><meshStandardMaterial color={q.body} /></mesh>)}
          {on === 1 && [0, 1, 2, 3].map((i) => <mesh key={i} position={[0, -0.04, -0.3 - i * 0.24]}><sphereGeometry args={[0.2 - i * 0.02, 10, 8]} /><meshStandardMaterial color={q.body} /></mesh>)}
        </group>
      )}
    </group>
  );
}

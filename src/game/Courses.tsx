import { COURSES } from "./landforms";
import { pads } from "./pads";
import { groundHeight } from "./world";

export function Courses() {
  return (
    <group>
      {pads().filter((p) => p.kind !== "bridge").map((p, i) => {
        const y = groundHeight(p.x, p.z), shroom = p.kind === "shroom";
        return (
          <group key={i} position={[p.x, y, p.z]}>
            <mesh position={[0, (p.h - 0.4) / 2 - 0.2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={shroom ? [0.42, 0.65, p.h, 12] : [p.r * 0.92, p.r * 1.15, p.h, 11]} />
              <meshStandardMaterial color={shroom ? "#d9ceb0" : "#6a4a32"} roughness={0.95} />
            </mesh>
            <mesh position={[0, p.h - 0.2, 0]} rotation={[0, i, 0]} castShadow receiveShadow>
              <cylinderGeometry args={shroom ? [p.r, p.r * 1.18, 0.4, 24] : [p.r, p.r * 0.95, 0.4, 11]} />
              <meshStandardMaterial color={shroom ? "#b5532f" : "#b08a5a"} roughness={0.85} />
            </mesh>
          </group>
        );
      })}
      {COURSES.map((c, i) => {
        const a = c[4], b = c[5], dx = b.x - a.x, dz = b.z - a.z;
        return (
          <group key={i} position={[(a.x + b.x) / 2, groundHeight(c[0].x, c[0].z) + a.h - 0.3, (a.z + b.z) / 2]} rotation={[0, Math.atan2(dx, dz), 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.3, 0.36, Math.hypot(dx, dz), 9]} />
              <meshStandardMaterial color="#7a5a3a" roughness={0.95} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

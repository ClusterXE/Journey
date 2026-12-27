// Перенос крысёнка между поверхностью и гротами. Вызывается под чёрным экраном загрузки.
import { BURROW_PORTALS, groundHeight } from "./world";
import { caveFloor } from "./cave";
import { refs, useGame } from "./store";

/** состояние подгрузки локации под экраном перехода: экран пишет moved, загрузчик в сцене — done */
export const travelLoad = { moved: false, done: false };

export function performTravel() {
  const st = useGame.getState();
  const t = st.travel;
  if (!t) return;
  const portal = BURROW_PORTALS.find((q) => q.id === t.id);
  if (!portal) return;
  const p = refs.player;
  const down = t.dir === "down";
  p.underground = down;
  p.x = down ? portal.bottom.x : portal.top.x + 1.5;
  p.z = down ? portal.bottom.z : portal.top.z + 1.5;
  p.y = (down ? caveFloor(p.x, p.z) : groundHeight(p.x, p.z)) + 0.5;
  p.vx = p.vy = p.vz = p.speed = 0;
  p.iframes = 3;
  refs.camSnap = true;
  st.set({
    playerY: p.y,
    toast: down ? "Ты спустился в гроты — пахнет корнями и грибами" : "Ты выбрался на поверхность. Пригнись — лес следит!",
  });
}

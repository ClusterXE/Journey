// Мелкие, но заметные настройки «ультра»: мягкие тени с большим числом выборок,
// сглаживание краёв листвы (alpha-to-coverage) и плотность пикселей.
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

// ── Тени: при карте 8192 фильтр берёт 24 выборки вместо 5 ──
// Ветка выбирается по размеру карты, поэтому перекомпиляция при смене качества не нужна.
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
const patched = chunk.replace(
  /(float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;)([\s\S]*?\) \* 0\.2;)/,
  `$1
				if ( shadowMapSize.x > 6000.0 ) {
					float soft = 0.0;
					for ( int i = 0; i < 24; i ++ ) soft += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 24, phi ) * radius, shadowCoord.z ) );
					shadow = soft / 24.0;
				} else {
					$2
				}`,
);
if (patched === chunk) console.warn("[графика] фильтр теней не изменён: другая версия three");
THREE.ShaderChunk.shadowmap_pars_fragment = patched;

// Штатный alpha-to-coverage в three сдвигает порог вверх, и тонкая листва вдали тает.
// Центрируем переход вокруг alphaTest: силуэт тот же, что без сглаживания, но край мягкий.
THREE.ShaderChunk.alphatest_fragment = THREE.ShaderChunk.alphatest_fragment.replace(
  "smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a )",
  "clamp( ( diffuseColor.a - alphaTest ) / max( fwidth( diffuseColor.a ), 1e-4 ) + 0.5, 0.0, 1.0 )",
);

/** плотность пикселей «ультра»: суперсэмплинг, но не больше 4K в сумме */
export function ultraDpr() {
  const base = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
  const cap = Math.sqrt((3840 * 2160) / (window.innerWidth * window.innerHeight));
  return Math.min(base, Math.max(1, cap));
}

/** края листьев и травы сглаживаются MSAA вместо жёсткого отсечения */
export function FoliageAA({ graphics }: { graphics: string }) {
  const next = useRef(0);
  const last = useRef("");
  useFrame(({ clock, scene }) => {
    const changed = last.current !== graphics;
    if (!changed && clock.elapsedTime < next.current) return;
    last.current = graphics;
    next.current = clock.elapsedTime + 1; // модели догружаются позже
    const on = graphics === "ultra";
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial || !(m.alphaTest > 0) || m.transparent || m.alphaToCoverage === on) return;
      m.alphaToCoverage = on;
      m.needsUpdate = true;
    });
  });
  return null;
}

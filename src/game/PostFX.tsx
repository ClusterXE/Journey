// Постобработка: GTAO → bloom → тонмаппинг → цветокоррекция с виньеткой.
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299,0.587,0.114));
      c = mix(vec3(l), c, 1.1);                                  // насыщенность
      c += mix(vec3(-0.012,0.0,0.022), vec3(0.028,0.012,-0.015), smoothstep(0.1,0.8,l)); // холодные тени, тёплый свет
      vec2 d = vUv - 0.5;
      c *= 1.0 - dot(d,d) * 0.55;                                 // виньетка
      c += (fract(sin(dot(vUv * 913.0 + fract(uTime), vec2(12.9898,78.233))) * 43758.5453) - 0.5) / 190.0;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// ── Рендер сцены + GTAO (horizon-based) по буферу глубины ──
const quadVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const aoFrag = (dirs: number, steps: number) => `
  uniform sampler2D tDepth; uniform mat4 uProj, uInvProj; uniform vec2 uTexel; uniform float uRadius;
  varying vec2 vUv;
  vec3 viewPos(vec2 uv){
    float d = texture2D(tDepth, uv).x;
    vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
  void main(){
    float depth = texture2D(tDepth, vUv).x;
    if (depth >= 0.99999) { gl_FragColor = vec4(1.0); return; }
    vec3 P = viewPos(vUv);
    // нормаль из соседних глубин (берём ближайшую сторону, без ореолов на краях)
    vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - P, l = P - viewPos(vUv - vec2(uTexel.x, 0.0));
    vec3 u = viewPos(vUv + vec2(0.0, uTexel.y)) - P, d = P - viewPos(vUv - vec2(0.0, uTexel.y));
    vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
    float radUv = uRadius * uProj[1][1] * 0.5 / -P.z;
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float occ = 0.0;
    for (int i = 0; i < ${dirs}; i++) {
      float a = (float(i) + noise) * 6.2831853 / ${dirs}.0;
      vec2 dir = vec2(cos(a) * uProj[0][0] / uProj[1][1], sin(a)) * min(radUv, 0.15);
      float horizon = 0.08;
      for (int j = 0; j < ${steps}; j++) {
        float t = (float(j) + fract(noise * 7.13)) / ${steps}.0;
        vec3 v = viewPos(vUv + dir * (t * t + 0.02)) - P;
        float len = length(v);
        float h = dot(N, v) / max(len, 1e-4) * clamp(1.0 - len * len / (uRadius * uRadius * 2.0), 0.0, 1.0);
        horizon = max(horizon, h);
      }
      occ += horizon - 0.08;
    }
    float ao = clamp(1.0 - occ / ${dirs}.0 * 1.5, 0.0, 1.0);
    gl_FragColor = vec4(vec3(mix(ao, 1.0, smoothstep(25.0, 60.0, -P.z))), 1.0);
  }`;

const compositeFrag = `
  uniform sampler2D tColor, tAO, tDepth; uniform vec2 uTexel; uniform float uNear, uFar;
  varying vec2 vUv;
  float lin(vec2 uv){ float d = texture2D(tDepth, uv).x; return uNear * uFar / (uFar - d * (uFar - uNear)); }
  void main(){
    float z = lin(vUv), sum = 0.0, wsum = 0.0;
    for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
      vec2 uv = vUv + (vec2(float(x), float(y)) + 0.5) * uTexel;
      float w = exp(-abs(lin(uv) - z) / (0.04 * z)) + 1e-4;
      sum += texture2D(tAO, uv).x * w; wsum += w;
    }
    vec4 c = texture2D(tColor, vUv);
    float ao = sum / wsum;
    gl_FragColor = vec4(c.rgb * mix(vec3(0.28, 0.3, 0.38), vec3(1.0), ao), 1.0);
  }`;

class SceneAOPass extends Pass {
  private sceneRT: THREE.WebGLRenderTarget;
  private aoRT = new THREE.WebGLRenderTarget(1, 1);
  private ao: THREE.ShaderMaterial;
  private comp: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, dirs: number, steps: number) {
    super();
    this.needsSwap = true;
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.sceneRT.depthTexture = new THREE.DepthTexture(1, 1);
    this.ao = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: aoFrag(dirs, steps), depthTest: false, depthWrite: false,
      uniforms: { tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.55 } },
    });
    this.comp = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: compositeFrag, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, tAO: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 600 } },
    });
  }

  setSize(w: number, h: number) {
    this.sceneRT.setSize(w, h);
    const aw = Math.max(1, Math.floor(w * 0.6)), ah = Math.max(1, Math.floor(h * 0.6));
    this.aoRT.setSize(aw, ah);
    this.ao.uniforms.uTexel.value.set(1 / aw, 1 / ah);
    this.comp.uniforms.uTexel.value.set(1 / aw, 1 / ah);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget) {
    renderer.setRenderTarget(this.sceneRT);
    renderer.render(this.scene, this.camera);

    const a = this.ao.uniforms;
    a.tDepth.value = this.sceneRT.depthTexture;
    a.uProj.value.copy(this.camera.projectionMatrix);
    a.uInvProj.value.copy(this.camera.projectionMatrixInverse);
    this.quad.material = this.ao;
    renderer.setRenderTarget(this.aoRT);
    this.quad.render(renderer);

    const c = this.comp.uniforms;
    c.tColor.value = this.sceneRT.texture;
    c.tAO.value = this.aoRT.texture;
    c.tDepth.value = this.sceneRT.depthTexture;
    c.uNear.value = this.camera.near;
    c.uFar.value = this.camera.far;
    this.quad.material = this.comp;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.sceneRT.depthTexture?.dispose();
    this.sceneRT.dispose(); this.aoRT.dispose(); this.ao.dispose(); this.comp.dispose(); this.quad.dispose();
  }
}

export function PostFX({ graphics }: { graphics: string }) {
  if (graphics === "low") return null;
  return <Composer graphics={graphics} />;
}

function Composer({ graphics }: { graphics: string }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const fx = useMemo(() => {
    const heavy = graphics === "high" || graphics === "ultra";
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: heavy ? 0 : 4 });
    const composer = new EffectComposer(gl, target);
    if (heavy) {
      const cam = camera as THREE.PerspectiveCamera;
      composer.addPass(new SceneAOPass(scene, cam, graphics === "ultra" ? 8 : 5, graphics === "ultra" ? 5 : 3));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.3, 2.4));
    } else composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new OutputPass());
    const grade = new ShaderPass(GradeShader);
    composer.addPass(grade);
    return { composer, grade };
  }, [gl, scene, camera, graphics]);

  useEffect(() => {
    fx.composer.setPixelRatio(dpr);
    fx.composer.setSize(size.width, size.height);
  }, [fx, size, dpr]);

  useEffect(() => () => {
    fx.composer.passes.forEach((p) => p.dispose());
    fx.composer.dispose();
  }, [fx]);

  // приоритет 1 — рендерим сами, после всех обновлений сцены
  useFrame((st) => {
    (fx.grade.uniforms as typeof GradeShader.uniforms).uTime.value = st.clock.elapsedTime;
    fx.composer.render();
  }, 1);

  return null;
}

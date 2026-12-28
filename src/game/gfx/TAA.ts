// Временное сглаживание (TAA) для «ультра»: субпиксельный сдвиг камеры, репроекция по глубине,
// бикубическая выборка истории и отсечение по дисперсии соседей — без мерцания травы и шлейфов.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";

const vert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const resolveFrag = `
  uniform sampler2D tColor, tHistory, tDepth;
  uniform mat4 uInvViewProj, uViewProj, uPrevViewProj;
  uniform vec2 uTexel;
  uniform float uReset;
  varying vec2 vUv;

  // веса Кариса: яркие точки не «вспыхивают» между кадрами
  vec3 squash(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); }
  vec3 unsquash(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-4); }
  vec3 toYCoCg(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
  vec3 toRGB(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
  vec3 fetch(vec2 uv){ return toYCoCg(squash(max(texture2D(tColor, uv).rgb, 0.0))); }

  // Catmull-Rom за 5 выборок: история не размывается от кадра к кадру
  vec3 history(vec2 uv){
    vec2 pos = uv / uTexel, c = floor(pos - 0.5) + 0.5, f = pos - c;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
    vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
    vec2 w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2;
    vec2 t0 = (c - 1.0) * uTexel, t3 = (c + 2.0) * uTexel, t12 = (c + w2 / w12) * uTexel;
    vec4 s = vec4(texture2D(tHistory, vec2(t12.x, t0.y)).rgb, 1.0) * (w12.x * w0.y)
           + vec4(texture2D(tHistory, vec2(t0.x, t12.y)).rgb, 1.0) * (w0.x * w12.y)
           + vec4(texture2D(tHistory, vec2(t12.x, t12.y)).rgb, 1.0) * (w12.x * w12.y)
           + vec4(texture2D(tHistory, vec2(t3.x, t12.y)).rgb, 1.0) * (w3.x * w12.y)
           + vec4(texture2D(tHistory, vec2(t12.x, t3.y)).rgb, 1.0) * (w12.x * w3.y);
    return max(s.rgb / s.a, 0.0);
  }

  void main(){
    vec3 cur = fetch(vUv);
    vec3 m1 = vec3(0.0), m2 = vec3(0.0);
    float depth = texture2D(tDepth, vUv).x;
    vec2 near = vUv;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
      vec2 uv = vUv + vec2(float(x), float(y)) * uTexel;
      bool center = x == 0 && y == 0;
      vec3 s = center ? cur : fetch(uv); // центральный цвет и глубина уже прочитаны
      m1 += s; m2 += s * s;
      // движение берём от ближайшей поверхности — силуэты остаются чёткими
      float d = center ? depth : texture2D(tDepth, uv).x;
      if (d < depth) { depth = d; near = uv; }
    }
    vec4 world = uInvViewProj * vec4(near * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    world /= world.w;
    vec4 a = uViewProj * world, b = uPrevViewProj * world;
    vec2 velocity = (a.xy / a.w - b.xy / b.w) * 0.5;
    vec2 prevUv = vUv - velocity;

    vec3 result = cur;
    if (uReset < 0.5 && prevUv.x > 0.0 && prevUv.y > 0.0 && prevUv.x < 1.0 && prevUv.y < 1.0) {
      vec3 mean = m1 / 9.0, sigma = sqrt(max(m2 / 9.0 - mean * mean, 0.0));
      float speed = length(velocity / uTexel);
      // в покое рамка шире (накапливаем больше), в движении уже (меньше шлейфов)
      vec3 ext = sigma * mix(1.35, 0.9, clamp(speed / 6.0, 0.0, 1.0)) + 1e-4;
      vec3 h = toYCoCg(history(prevUv)); // история уже сжата
      vec3 v = h - mean, u = abs(v / ext);
      float k = max(u.x, max(u.y, u.z));
      if (k > 1.0) h = mean + v / k;
      result = mix(h, cur, clamp(0.08 + speed * 0.012, 0.08, 0.3));
    }
    gl_FragColor = vec4(clamp(toRGB(result), 0.0, 0.999), 1.0);
  }`;

function halton(i: number, base: number) {
  let f = 1, r = 0;
  while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base); }
  return r;
}
const JITTER = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

export class TAAPass extends Pass {
  private hist = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  private material: THREE.ShaderMaterial;
  private output: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();
  private projection = new THREE.Matrix4();
  private viewProj = new THREE.Matrix4();
  private prevViewProj = new THREE.Matrix4();
  private lastPos = new THREE.Vector3(1e6, 0, 0);
  private lastDir = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private size = new THREE.Vector2(1, 1);
  private frame = 0;
  private flip = 0;
  private reset = true;

  constructor(private camera: THREE.PerspectiveCamera, depth: THREE.DepthTexture) {
    super();
    this.needsSwap = true;
    const mk = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.material = mk(resolveFrag, {
      tColor: { value: null }, tHistory: { value: null }, tDepth: { value: depth },
      uInvViewProj: { value: new THREE.Matrix4() }, uViewProj: { value: this.viewProj }, uPrevViewProj: { value: this.prevViewProj },
      uTexel: { value: new THREE.Vector2() }, uReset: { value: 1 },
    });
    // история хранится сжатой по яркости, перед выводом разворачиваем обратно в HDR
    this.output = mk(`uniform sampler2D tColor; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tColor, vUv).rgb; gl_FragColor = vec4(c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3), 1.0); }`, { tColor: { value: null } });
  }

  setSize(w: number, h: number) {
    this.size.set(w, h);
    this.hist.forEach((t) => t.setSize(w, h));
    this.material.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.reset = true;
  }

  /** вызвать до рендера сцены: сдвигает проекцию на долю пикселя */
  jitter() {
    const cam = this.camera;
    cam.updateMatrixWorld();
    this.projection.copy(cam.projectionMatrix);
    this.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    // смена плана или телепорт — история недействительна
    cam.getWorldDirection(this.dir);
    if (this.lastPos.distanceTo(cam.position) > 2.5 || this.lastDir.dot(this.dir) < 0.85) this.reset = true;
    this.lastPos.copy(cam.position);
    this.lastDir.copy(this.dir);
    this.frame = (this.frame + 1) % JITTER.length;
    const [x, y] = JITTER[this.frame];
    cam.projectionMatrix.elements[8] += (2 * x) / this.size.x;
    cam.projectionMatrix.elements[9] += (2 * y) / this.size.y;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const cam = this.camera;
    const u = this.material.uniforms;
    u.tColor.value = readBuffer.texture;
    u.tHistory.value = this.hist[this.flip].texture;
    u.uInvViewProj.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    u.uReset.value = this.reset ? 1 : 0;
    // дальше по цепочке (частицы, bloom) камера снова без сдвига
    cam.projectionMatrix.copy(this.projection);
    cam.projectionMatrixInverse.copy(this.projection).invert();

    const next = 1 - this.flip;
    this.quad.material = this.material;
    renderer.setRenderTarget(this.hist[next]);
    this.quad.render(renderer);
    this.output.uniforms.tColor.value = this.hist[next].texture;
    this.quad.material = this.output;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);

    this.flip = next;
    this.reset = false;
    this.prevViewProj.copy(this.viewProj);
  }

  dispose() {
    this.hist.forEach((t) => t.dispose());
    this.material.dispose(); this.output.dispose(); this.quad.dispose();
  }
}

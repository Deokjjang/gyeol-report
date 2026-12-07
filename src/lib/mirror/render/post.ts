/**
 * 후처리(REDESIGN-01 1.4): 장면(HDR, half float) → 블룸(UnrealBloomPass, three/examples — threshold 0.62 · strength 0.85 · radius 0.55에서 시작)
 * → 비네트(가장자리 −8%) · 어둡게(계정 · 기록이 위에 열릴 때) · 섬광 · 밝기 상한 → ACES 톤매핑 + sRGB 출력(OutputPass).
 *  - 섬광(19.4): 화면 전체를 덮지 않고 한 점(빅뱅 · 큰 순간 자리) 둘레의 둥근 빛 — 한 번 터지고 0.4초 안에 사그라든다.
 *  - 밝기 상한(19.4): 한 픽셀의 가장 밝은 채널을 CAP_KNEE부터 부드럽게 눌러 CAP_MAX를 넘지 않게(색 비율은 그대로) — ACES 뒤 순백(255)이 아니라 약 235.
 * 블룸은 high 전체 해상도, mid 절반, low 끔. 입자를 더하기로 겹친 빛이 흰 얼룩으로 잘리지 않게 low도 HDR 타깃 + 톤매핑은 거친다.
 */
import type * as T from "three";
import type { EffectComposer as EC } from "three/examples/jsm/postprocessing/EffectComposer.js";
import type { UnrealBloomPass as UBP } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { ShaderPass as SP } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { OutputPass as OP } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { Three } from "./galaxyMesh";

export type PostLib = {
  EffectComposer: typeof EC; RenderPass: typeof import("three/examples/jsm/postprocessing/RenderPass.js").RenderPass;
  UnrealBloomPass: typeof UBP; ShaderPass: typeof SP; OutputPass: typeof OP;
};
export async function loadPost(): Promise<PostLib> {
  const [a, b, c, d, e] = await Promise.all([
    import("three/examples/jsm/postprocessing/EffectComposer.js"), import("three/examples/jsm/postprocessing/RenderPass.js"),
    import("three/examples/jsm/postprocessing/UnrealBloomPass.js"), import("three/examples/jsm/postprocessing/ShaderPass.js"), import("three/examples/jsm/postprocessing/OutputPass.js"),
  ]);
  return { EffectComposer: a.EffectComposer, RenderPass: b.RenderPass, UnrealBloomPass: c.UnrealBloomPass, ShaderPass: d.ShaderPass, OutputPass: e.OutputPass };
}

/** 시작값(1.4) 0.62 · 0.85 · 0.55에서 R1.5 캡처로 반경만 줄임: 친구 1단계 별(밝은 심 + 십자)이 많은 하늘에서 반경 0.55 블룸이 쌓여 별 사이가 회색이 됐다(측정: 둘레 밝기 +27). */
export const BLOOM = { threshold: 0.62, strength: 0.85, radius: 0.3 };
/** 밝기 상한(HDR 선형, 노출 1 기준): CAP_MAX 1.4 → ACES 뒤 약 0.92(235/255). */
export const CAP = { knee: 0.8, max: 1.4 };
const FINISH = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.08 }, uDim: { value: 1 }, uFlash: { value: 0 }, uFlashAt: { value: [0.5, 0.5] }, uFlashR: { value: 0.4 }, uAspect: { value: 1 }, uCapKnee: { value: CAP.knee }, uCapMax: { value: CAP.max } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform float uVignette, uDim, uFlash, uFlashR, uAspect, uCapKnee, uCapMax; uniform vec2 uFlashAt; varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  vec2 d = vUv - 0.5; float v = 1.0 - uVignette * smoothstep(0.18, 0.5, dot(d, d) * 1.4);
  vec2 q = (vUv - uFlashAt) * vec2(uAspect, 1.0);
  vec3 col = c.rgb * v * uDim + vec3(1.0, 0.97, 0.92) * uFlash * exp(-dot(q, q) / max(1e-4, uFlashR * uFlashR));
  float m = max(col.r, max(col.g, col.b));
  if (m > uCapKnee) { float span = uCapMax - uCapKnee; col *= (uCapKnee + span * (1.0 - exp(-(m - uCapKnee) / span))) / m; }
  gl_FragColor = vec4(col, 1.0);
}`,
};

export class Post {
  readonly composer: EC;
  private bloom: UBP | null = null;
  readonly finish: SP;
  private readonly output: OP;
  private bloomScale = 1;
  constructor(private readonly THREE: Three, private readonly lib: PostLib, renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, o: { width: number; height: number; dpr: number; bloom: 0 | 0.5 | 1; target?: T.WebGLRenderTarget }) {
    const target = o.target ?? new THREE.WebGLRenderTarget(o.width * o.dpr, o.height * o.dpr, { type: THREE.HalfFloatType });
    this.composer = new lib.EffectComposer(renderer, target);
    this.composer.setPixelRatio(o.dpr); this.composer.setSize(o.width, o.height);
    this.composer.addPass(new lib.RenderPass(scene, camera));
    this.finish = new lib.ShaderPass(FINISH);
    this.output = new lib.OutputPass();
    this.composer.addPass(this.finish); this.composer.addPass(this.output);
    this.setBloom(o.bloom, o.width, o.height);
  }
  /** 블룸 단계: 1 전체 · 0.5 절반 해상도 · 0 끔. */
  setBloom(k: 0 | 0.5 | 1, width: number, height: number) {
    if (this.bloom) { this.composer.removePass(this.bloom); this.bloom.dispose(); this.bloom = null; }
    this.bloomScale = k;
    if (!k) return;
    const b = new this.lib.UnrealBloomPass(new this.THREE.Vector2(width, height), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
    // 절반 해상도: composer가 넘기는 크기를 반으로.
    const orig = b.setSize.bind(b); b.setSize = (w: number, h: number) => orig(Math.max(1, Math.round(w * this.bloomScale)), Math.max(1, Math.round(h * this.bloomScale)));
    this.composer.insertPass(b, 1); this.bloom = b;
  }
  setSize(width: number, height: number, dpr: number) { this.composer.setPixelRatio(dpr); this.composer.setSize(width, height); }
  render(dt?: number) { this.composer.render(dt); }
  set dim(v: number) { this.finish.uniforms.uDim.value = v; }
  set flash(v: number) { this.finish.uniforms.uFlash.value = v; }
  /** 섬광 자리(화면 uv, 아래가 0) · 반지름(화면 높이 비율) · 화면 가로세로비. */
  flashAt(u: number, v: number, r: number, aspect: number) { const f = this.finish.uniforms; f.uFlashAt.value = [u, v]; f.uFlashR.value = r; f.uAspect.value = aspect; }
  /** 마지막 출력(톤매핑 · sRGB)을 화면 대신 이 8비트 타깃에 — 공유 카드 readPixels용. */
  renderTo(rt: T.WebGLRenderTarget, renderer: T.WebGLRenderer) {
    this.output.enabled = false;
    this.composer.renderToScreen = false;
    this.composer.render(0);
    this.output.renderToScreen = false;
    this.output.render(renderer, rt, this.composer.readBuffer, 0, false);
    this.output.enabled = true; this.composer.renderToScreen = true;
  }
  dispose() { this.bloom?.dispose(); this.composer.dispose(); this.finish.dispose?.(); this.output.dispose(); }
}

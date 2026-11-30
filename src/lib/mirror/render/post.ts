/**
 * 후처리(REDESIGN-01 1.4): 장면(HDR, half float) → 블룸(UnrealBloomPass, three/examples — threshold 0.62 · strength 0.85 · radius 0.55에서 시작)
 * → 비네트(가장자리 −8%) · 어둡게(계정 · 기록이 위에 열릴 때) · 섬광 → ACES 톤매핑 + sRGB 출력(OutputPass).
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
const FINISH = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.08 }, uDim: { value: 1 }, uFlash: { value: 0 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform float uVignette, uDim, uFlash; varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  vec2 d = vUv - 0.5; float v = 1.0 - uVignette * smoothstep(0.18, 0.5, dot(d, d) * 1.4);
  gl_FragColor = vec4(c.rgb * v * uDim + vec3(uFlash), 1.0);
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

/**
 * 책 3D 엔진(PAID-REDESIGN-01 3.3) — 고정 WebGL 캔버스 하나. Stage가 첫 글 뒤에 이 모듈(과 three)을 동적 import한다.
 *  - 등급: 무료 quality.ts 그대로(guessTier → 시작 2초 StartProbe · settleTier → 실행 중 3초 FrameMonitor(25fps) → lower, 올리지 않음). ?tier= 로 고정 가능.
 *  - 끔: WebGL 없음(무료 SkyCanvas webglAvailable()) · 만들기 실패 · context lost → onOff, 그 뒤로 다시 켜지 않는다(글 + 2D 그림).
 *  - 장면: 지금 장면 + 다음 장면만 살아 있다(setScenes). 나머지는 dispose. 새 장면은 프레임마다 하나씩 만든다.
 *  - 그리기: 움직임 등급이면 매 프레임, 하 · 동작 줄이기면 스크롤 · 크기 · 장면이 바뀔 때만 한 컷(invalidate).
 *  - 쉼: 20초 입력 없음 · 탭 숨김이면 Stage가 setActive(false) — 루프를 멈춘다.
 */
import type * as T from "three";
import { FrameMonitor, guessTier, lower, settleTier, StartProbe, TIERS, type Tier } from "../../../../lib/mirror/render/quality";
import { loadPost, Post } from "../../../../lib/mirror/render/post";
import type { Shared } from "../../../../lib/mirror/render/galaxyMesh";
import { webglAvailable } from "../../../mirror/sky/SkyCanvas";
import { stagingOf, type BookTier, type Staging } from "../../../../lib/paid/v2/staging";
import { buildScene, isGalaxyScene, LIVE_OF, type BookScene, type Frame, type LiveKey, type SceneId } from "./scenes";

const FOV = 40, TAN = Math.tan((FOV * Math.PI) / 360);

export type EngineHooks = {
  onTier(tier: BookTier, why: string): void;
  onLive(key: LiveKey, on: boolean): void;
  onFps(fps: number): void;
  onOff(why: string): void;
  onFirstFrame(): void;
};
export type EngineOptions = { canvas: HTMLCanvasElement; root: HTMLElement; seed: number; reduce: boolean; forced: Tier | null; fate: { name: string; numeral: string }; hooks: EngineHooks };
export type Engine = {
  readonly tier: Tier; readonly dpr: number; readonly staging: Staging;
  setScenes(cur: SceneId | null, next: SceneId | null): void;
  setActive(on: boolean): void;
  invalidate(): void;
  dispose(): void;
};

export async function startEngine(o: EngineOptions): Promise<Engine | null> {
  if (!webglAvailable()) { o.hooks.onOff("WebGL 없음"); return null; }
  let THREE: typeof T, post: Awaited<ReturnType<typeof loadPost>>;
  try {
    [THREE, post] = await Promise.all([import("three"), loadPost()]);
  } catch (e) { o.hooks.onOff(`three 불러오기 실패 ${(e as Error).message}`); return null; }
  try {
    return new BookEngine(THREE, post, o);
  } catch (e) { o.hooks.onOff(`만들기 실패 ${(e as Error).message}`); return null; }
}

class BookEngine implements Engine {
  tier: Tier;
  staging: Staging;
  dpr = 1;
  private readonly renderer: T.WebGLRenderer;
  private readonly scene: T.Scene;
  private readonly camera: T.PerspectiveCamera;
  private readonly post: Post;
  private readonly shared: Shared;
  private readonly probe = new StartProbe();
  private readonly monitor = new FrameMonitor();
  private readonly alive = new Map<SceneId, BookScene>();
  private want: SceneId[] = [];
  private W = 0; private H = 0;
  private raf = 0; private last = 0; private t = 0;
  private active = true; private dead = false; private first = false;
  private fpsN = 0; private fpsT = 0;
  private readonly lost = (e: Event) => { e.preventDefault(); this.off("context lost"); };
  private readonly resize = () => { this.size(); this.invalidate(); };

  constructor(private readonly THREE: typeof T, postLib: Awaited<ReturnType<typeof loadPost>>, private readonly o: EngineOptions) {
    const { canvas } = o;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const gl = this.renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
    const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : null, nav = navigator as Navigator & { deviceMemory?: number };
    const mobile = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
    this.tier = o.forced ?? guessTier(gpu, { cores: navigator.hardwareConcurrency, memory: nav.deviceMemory, mobile });
    o.hooks.onTier(this.tier, o.forced ? "forced ?tier" : `guess gpu=${gpu ?? "?"} mobile=${mobile}`);
    this.staging = stagingOf(this.tier, o.reduce);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 6000);
    this.shared = { uTime: { value: 0 }, uPx: { value: 1000 }, uDpr: { value: 1 }, uTwinkle: { value: 1 }, uMotion: { value: this.staging.motion ? 1 : 0 } };
    this.size(true);
    this.post = new Post(THREE, postLib, this.renderer, this.scene, this.camera, { width: this.W, height: this.H, dpr: this.dpr, bloom: this.staging.bloom });
    canvas.addEventListener("webglcontextlost", this.lost);
    addEventListener("resize", this.resize);
  }

  private size(init = false) {
    const W = Math.max(1, innerWidth), H = Math.max(1, this.o.canvas.clientHeight || innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, this.staging.dpr);
    if (!init && W === this.W && H === this.H && dpr === this.dpr) return;
    this.W = W; this.H = H; this.dpr = dpr;
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(W, H, false);
    const D = H / (2 * TAN);
    this.camera.aspect = W / H; this.camera.position.set(0, 0, D); this.camera.near = 1; this.camera.far = D + 3000; this.camera.updateProjectionMatrix();
    this.shared.uPx.value = D; this.shared.uDpr.value = dpr;
    if (!init) this.post.setSize(W, H, dpr);
  }

  setScenes(cur: SceneId | null, next: SceneId | null) {
    if (this.dead) return;
    const want = [cur, next].filter((x, i, a): x is SceneId => !!x && a.indexOf(x) === i);
    if (want.join() === this.want.join()) return;
    this.want = want;
    for (const [id, s] of this.alive) if (!want.includes(id)) { s.dispose(); this.alive.delete(id); const k = LIVE_OF[id]; if (k) this.o.hooks.onLive(k, false); }
    this.invalidate();
  }

  setActive(on: boolean) {
    if (this.dead || on === this.active) return;
    this.active = on;
    if (on) { this.last = 0; this.monitor.reset(); this.invalidate(); }
    else if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
  }

  invalidate() { if (!this.dead && this.active && !this.raf) this.raf = requestAnimationFrame(this.loop); }

  private readonly loop = (now: number) => {
    this.raf = 0;
    if (this.dead || !this.active) return;
    const dt = this.last ? now - this.last : 16.7; this.last = now;
    const looping = this.staging.render === "loop";
    if (looping) this.watch(dt);
    if (this.dead) return;
    this.t += (looping ? Math.min(dt, 100) : 0) / 1000; this.shared.uTime.value = this.t;
    // 장면 만들기 · 준비: 한 프레임에 하나, 예산 6ms.
    const until = performance.now() + 6;
    for (const id of this.want) {
      if (!this.alive.has(id)) {
        const s = buildScene(id, { THREE: this.THREE, shared: this.shared, root: this.o.root, seed: this.o.seed, staging: this.staging, fate: this.o.fate });
        this.scene.add(s.group); this.alive.set(id, s);
        break;
      }
    }
    let pending = false;
    for (const s of this.alive.values()) if (!s.ready) { s.prepare(until); pending ||= !s.ready; }
    const f: Frame = { W: this.W, H: this.H, dpr: this.dpr, t: this.t, dt: dt / 1000, motion: this.staging.motion, full: this.staging.shader === "full", root: this.o.root };
    let moving = false, shown = 0;
    for (const s of this.alive.values()) {
      if (!s.ready && s.id !== "S1") { s.group.visible = false; continue; }
      moving = s.update(f) || moving;
      if (s.group.visible) shown++;
      const k = LIVE_OF[s.id];
      if (k && s.ready) this.o.hooks.onLive(k, true);
    }
    try { this.post.render(dt / 1000); } catch (e) { this.off(`그리기 실패 ${(e as Error).message}`); return; }
    if (!this.first) { this.first = true; this.o.hooks.onFirstFrame(); }
    this.fpsN++; this.fpsT += dt;
    if (this.fpsT >= 1000) { this.o.hooks.onFps(looping ? Math.round((this.fpsN * 1000) / this.fpsT) : 0); this.fpsN = 0; this.fpsT = 0; }
    const again = pending || this.want.some(id => !this.alive.has(id)) || (looping && moving && shown > 0);
    if (again) this.raf = requestAnimationFrame(this.loop);
  };

  /** 등급 재기(quality.ts): 시작 2초 평균으로 한 번 정하고, 그 뒤 3초 평균 25fps 아래면 한 단계 내린다. */
  private watch(dt: number) {
    if (this.o.forced) return;
    const avg = this.probe.push(dt);
    if (avg !== null) { const t = settleTier(this.tier, avg); if (t !== this.tier) this.retier(t, `start avg ${avg.toFixed(1)}ms`); return; }
    if (this.monitor.push(dt)) { const t = lower(this.tier); if (t !== this.tier) this.retier(t, "3s avg < 25fps"); }
  }

  private retier(t: Tier, why: string) {
    this.tier = t; this.staging = stagingOf(t, this.o.reduce);
    this.o.hooks.onTier(t, why);
    this.shared.uMotion.value = this.staging.motion ? 1 : 0;
    this.size(true); this.post.setSize(this.W, this.H, this.dpr); this.post.setBloom(this.staging.bloom, this.W, this.H);
    // 은하는 입자 수만 줄이고(무료 limit), 나머지 장면은 새 등급으로 다시 만든다.
    for (const [id, s] of this.alive) {
      if (isGalaxyScene(s)) { s.limit(TIERS[t].me); continue; }
      s.dispose(); this.alive.delete(id);
    }
    this.monitor.reset();
  }

  private off(why: string) {
    if (this.dead) return;
    this.o.hooks.onOff(why);
    this.dispose();
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.resize);
    this.o.canvas.removeEventListener("webglcontextlost", this.lost);
    for (const [id, s] of this.alive) { try { s.dispose(); } catch { /* 이미 잃은 context */ } const k = LIVE_OF[id]; if (k) this.o.hooks.onLive(k, false); }
    this.alive.clear();
    try { this.post.dispose(); } catch { /* 위와 같음 */ }
    try { this.renderer.dispose(); } catch { /* 위와 같음 */ }
  }
}

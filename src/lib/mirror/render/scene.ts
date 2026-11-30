/**
 * 하늘 장면(REDESIGN-01 1.1 · 1.8 · 1.9 · 2장) — 레이아웃에 상주하는 WebGLRenderer 하나. 「캔버스 하나, 화면 전환은 카메라 이동」.
 *  - 내 측정(self): 어둠 → 첫 빛 → 답마다 빛이 모임(구름 → 제자리) → 17문항마다 단계 · 빅뱅 섬광 → 은하 탄생 → 집(home).
 *  - 하늘(sky): 내 은하 가운데(화면 짧은 변의 42%), 친구 은하는 layout.ts 무리 배치. 가까운 친구는 진짜 입자, 그 밖은 impostor.
 *  - 카메라: 임계 감쇠 스프링. 하늘 열기 = 먼 곳에서 1.6초 dolly-in + 친구 은하는 거리 순으로 0.6초씩 나타남, 은하 탭 = 0.8초 이동,
 *    새 친구 = 화면 밖에서 혜성 꼬리로 날아와 빛이 한 번 터지고 0.9초 동안 자람. 동작 줄이기 · low = 카메라 이동 대신 0.3초 페이드, 회전 · 반짝임 끔.
 *  - 예전 three 하늘(mirror/01 scene3d.ts, a0393008에서 지움)에서 가져온 것: three 동적 import · 컨텍스트 손실 때 2D로 덮기(SkyCanvas) ·
 *    지수 감쇠로 천천히 멈추는 값 · 프레임 평균으로 해상도 내리기(→ quality.ts 단계로) · 더하기 섞기 + depthWrite false 점 셰이더 틀.
 *  - 카드 렌더(2장): 같은 장면에서 카메라만 바꿔 오프스크린 타깃 → readPixels → 2D 캔버스(글자는 drawCard가 그 위에).
 */
import type * as T from "three";
import { galaxyGlow, galaxyParams, SKY_DRAW_MAX } from "../galaxy";
import { FRIEND_RADIUS, ME_RADIUS, skyCoreY, skyLayout, type Placed } from "./layout";
import { GalaxyMesh, type Shared, type Three } from "./galaxyMesh";
import { BAKE_MS, Impostors, IMPOSTOR_MARGIN } from "./impostor";
import { Starfield } from "./starfield";
import { Post, type PostLib } from "./post";
import { FrameMonitor, guessTier, lower, settleTier, StartProbe, TIERS, type Tier } from "./quality";

export type SelfPhase = "dark" | "light" | "build" | "birth" | "home";
export type SkyGalaxy = { key: string; seed: number; stage: number; group?: number | null; agree?: number | null };
export type SceneInput = {
  mode: "self" | "sky";
  phase: SelfPhase;
  /** 가운데 은하(주인). 없으면 어둠만. */ center: { seed: number; halo: boolean } | null;
  answered: number; total: number;
  /** 친구 은하(도착 순서). */ friends: readonly SkyGalaxy[];
  /** 이 은하만 화면 가운데 크게("center" = 가운데 은하). */ solo: string | null;
  dim: boolean;
};
export type ShotFrame = "card" | "preview" | "galaxy";
export type SceneStats = { tier: Tier; fps: number; friends: number; baked: number; real: number; frame: number };

/** 화면 지름이 이 CSS px를 넘으면 진짜 입자로(0.3초 크로스페이드). 100 아래로 내려오면 다시 그림. */
const REAL_AT = 120, REAL_OFF = 100, CROSS_S = 0.3, REAL_MAX = 4;
/** 카드 · 미리보기에서 친구 은하 크기 배율(자리는 배치 그대로 — 모두 담으려 물러난 카메라에서도 은하로 보이게). */
export const SHOT_FRIEND_SCALE = 1.6;
/** 별 하나의 크기(은하 반지름 1 기준) — 세계 크기는 은하 반지름을 곱한다(가까이 가면 별도 같이 커진다). */
const STAR = 0.012;
const FOV = 40, TAN = Math.tan((FOV * Math.PI) / 360);
const coreYOf = (p: SelfPhase) => (p === "home" ? 0.42 : p === "build" ? 0.3 : 0.4);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => r()));
/** 카메라에서 이 깊이까지가 지금 보는 거리(viewD)의 50% 아래면 사라지고 80% 위면 그대로. 카메라 뒤면 0. */
const nearFade = (camZ: number, z: number, viewD: number) => (camZ <= z ? 0 : clamp01(((camZ - z) / Math.max(0.05, viewD) - 0.5) / 0.3));

/** 임계 감쇠 스프링(닫힌 꼴): 목표까지 T초 안팎(ω = 6/T). */
class Spring {
  v = 0;
  constructor(public x: number, public target = x, public omega = 6) {}
  to(target: number, seconds?: number) { this.target = target; if (seconds) this.omega = 6 / seconds; }
  jump(x: number) { this.x = this.target = x; this.v = 0; }
  step(dt: number) {
    const y = this.x - this.target, w = this.omega, e = Math.exp(-w * dt), k = this.v + w * y;
    this.x = this.target + (y + k * dt) * e; this.v = (this.v - w * k * dt) * e;
  }
}

type Friend = SkyGalaxy & { place: Placed; appearAt: number; shown: number; real: GalaxyMesh | null; realK: number; arrive: { start: number; from: T.Vector3 } | null; grow: number };

export class SkyScene {
  onTap: ((key: string) => void) | null = null;
  onTier: ((t: Tier) => void) | null = null;
  private readonly THREE: Three;
  private readonly renderer: T.WebGLRenderer;
  private readonly scene: T.Scene;
  private readonly camera: T.PerspectiveCamera;
  private readonly shared: Shared;
  private field!: Starfield;
  private fieldReady = false;
  private post: Post;
  private impostors: Impostors;
  private me: GalaxyMesh | null = null;
  private meSeed: number | null = null;
  private meHalo = false;
  private friends = new Map<string, Friend>();
  private order: string[] = [];
  private input: SceneInput = { mode: "self", phase: "dark", center: null, answered: 0, total: 85, friends: [], solo: null, dim: false };
  private tier: Tier;
  private readonly probe = new StartProbe();
  private readonly monitor = new FrameMonitor();
  private readonly reduce: boolean;
  private cam = { x: new Spring(0), y: new Spring(0), z: new Spring(0), s: new Spring(Math.log(40)), coreY: new Spring(0.42) };
  private W = 1; private H = 1;
  private raf = 0; private last = 0; private t = 0; private frames = 0; private disposed = false;
  private fps = 60;
  private fade = { k: 1, dir: 0, pending: null as null | (() => void) };
  private self = { light: 0, born: 0, birthStart: 0, birthDur: 3600, onBorn: null as null | (() => void), pulse: 0, flash: 0, lastStage: 0, halo: 0, dim: 1, field: 0.25 };
  private focusKey: string | null = null;
  private openedAt = -1;
  private settleAnim: { key: string; start: number; ms: number; onDone?: () => void } | null = null;
  private comets!: T.Points;
  private cometGeo: T.BufferGeometry;
  private down: { x: number; y: number } | null = null;

  constructor(THREE: Three, private readonly postLib: PostLib, private readonly canvas: HTMLCanvasElement, o: { reduce: boolean }) {
    this.THREE = THREE; this.reduce = o.reduce;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
    this.renderer.setClearColor(0x000000, 1);
    // 셰이더 오류 검사(getProgramInfoLog)는 링크가 끝날 때까지 메인 스레드를 막는다 — 개발 빌드에서만.
    this.renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const gl = this.renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
    const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : null, nav = navigator as Navigator & { deviceMemory?: number };
    this.tier = guessTier(gpu, { cores: navigator.hardwareConcurrency, memory: nav.deviceMemory, mobile: /Mobi|Android|iPhone|iPad/.test(navigator.userAgent) });
    const forced = new URLSearchParams(location.search).get("tier");
    if (forced === "high" || forced === "mid" || forced === "low") this.tier = forced;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 600);
    this.shared = { uTime: { value: 0 }, uPx: { value: 1000 }, uDpr: { value: 1 }, uTwinkle: { value: 1 }, uMotion: { value: this.reduce || !TIERS[this.tier].motion ? 0 : 1 } };
    this.impostors = new Impostors(THREE, this.renderer, TIERS[this.tier].tile, TIERS[this.tier].bake);
    this.scene.add(this.impostors.group);
    // 혜성 꼬리(새 친구 도착, 최대 5개 × 28점) + 도착 섬광(회절 십자).
    this.cometGeo = new THREE.BufferGeometry();
    const N = 5 * 29;
    this.cometGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.cometGeo.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.cometGeo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(N), 1));
    this.cometGeo.setAttribute("aTw", new THREE.BufferAttribute(new Float32Array(N * 2), 2));
    this.cometGeo.setAttribute("aShape", new THREE.BufferAttribute(new Float32Array(N * 2), 2));
    this.cometGeo.setDrawRange(0, 0);
    this.post = new Post(THREE, postLib, this.renderer, this.scene, this.camera, { width: 1, height: 1, dpr: 1, bloom: TIERS[this.tier].bloom });
    this.resize();
    addEventListener("resize", this.resize);
    // 기기 기울기 시차(1.6): 권한을 묻지 않는 범위에서만(iOS처럼 requestPermission이 있으면 듣지 않는다). 동작 줄이기면 끈다.
    const DOE = (globalThis as { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission !== "function" && !this.reduce) addEventListener("deviceorientation", this.onTilt);
    canvas.addEventListener("pointerdown", this.onDown); canvas.addEventListener("pointerup", this.onUp);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }
  /**
   * 배경(별 3층 · 먼 은하 · 안개 · 회절 십자 굽기)과 혜성 재료 — 생성자와 다른 프레임에(감속 폰에서 렌더러 만들기 17ms + 배경 22ms가 한 작업에 몰리지 않게).
   */
  addField() {
    if (this.fieldReady) return;
    const THREE = this.THREE;
    this.field = new Starfield(THREE, this.renderer, this.shared);
    this.scene.add(this.field.back, this.field.front);
    const spikeMat = (this.field.front.children.find(c => (c as T.Points).isPoints && ((c as T.Points).material as T.ShaderMaterial).uniforms.uMode.value === 2) as T.Points).material as T.ShaderMaterial;
    const cometMat = spikeMat.clone(); cometMat.uniforms = { ...spikeMat.uniforms, uAlpha: { value: 1 }, uWorld: { value: 1 }, uMode: { value: 0 }, uSpike: spikeMat.uniforms.uSpike };
    this.comets = new THREE.Points(this.cometGeo, cometMat); this.comets.frustumCulled = false; this.comets.renderOrder = 6; this.scene.add(this.comets);
    this.fieldReady = true;
  }
  private warmed = false;
  /**
   * 셰이더를 미리 굽는다(KHR_parallel_shader_compile — 메인 스레드를 막지 않음). 그 전에는 화면에 그리지 않고(검정) 입자만 채운다.
   * 첫 렌더에서 셰이더가 한꺼번에 컴파일되면 감속 폰에서 100ms 넘게 멈췄다(측정).
   */
  async warm() {
    this.addField();
    const THREE = this.THREE, sc = new THREE.Scene(), geo = new THREE.PlaneGeometry(2, 2), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    type AnyPass = { material?: T.Material; materialHighPassFilter?: T.Material; separableBlurMaterials?: T.Material[]; compositeMaterial?: T.Material; blendMaterial?: T.Material };
    for (const pass of this.post.composer.passes as unknown as AnyPass[]) {
      for (const m of [pass.material, pass.materialHighPassFilter, ...(pass.separableBlurMaterials ?? []), pass.compositeMaterial, pass.blendMaterial]) if (m && !(m as T.RawShaderMaterial).isRawShaderMaterial) { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; sc.add(q); }
    }
    // 출력(톤매핑 · sRGB)은 첫 그리기 때 정의를 바꾸므로, 같은 정의를 미리 넣고 함께 굽는다.
    const out = (this.post.composer.passes as unknown as { isOutputPass?: boolean; material: T.RawShaderMaterial; _outputColorSpace: unknown; _toneMapping: unknown }[]).find(x => x.isOutputPass);
    if (out) { out.material.defines = { SRGB_TRANSFER: "", ACES_FILMIC_TONE_MAPPING: "" }; out._outputColorSpace = this.renderer.outputColorSpace; out._toneMapping = this.renderer.toneMapping; out.material.needsUpdate = true; const q = new THREE.Mesh(geo, out.material); q.frustumCulled = false; sc.add(q); }
    try { await Promise.all([this.renderer.compileAsync(this.scene, this.camera), this.renderer.compileAsync(sc, cam)]); }
    catch { /* 못 하면 첫 렌더에서 굽는다 */ }
    // 첫 그리기도 미리 나눠서: 장면을 작은 타깃에 한 번(버퍼 올리기 · 셰이더 첫 사용), 다음 프레임에 후처리 한 번(타깃 만들기) — 한 프레임에 몰리지 않게.
    const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    await nextFrame();
    if (this.disposed) return;
    const prev = this.renderer.getRenderTarget(); this.renderer.setRenderTarget(tiny); this.renderer.render(this.scene, this.camera); this.renderer.setRenderTarget(prev);
    await nextFrame();
    if (this.disposed) return;
    this.post.dim = 0; this.post.render(0);
    tiny.dispose(); geo.dispose(); this.warmed = true;
  }

  // ---------- 입력 ----------
  set(input: SceneInput) {
    const prev = this.input; this.input = input;
    const seed = input.center?.seed ?? null;
    if (seed !== this.meSeed) { this.me?.dispose(); this.me = null; this.meSeed = seed; if (seed !== null) this.buildMe(); }
    if (this.me && input.center && input.center.halo !== this.meHalo) { this.meHalo = input.center.halo; this.me.dispose(); this.me = null; this.buildMe(); }
    const stage = Math.floor(input.answered / 17);
    if (input.mode === "self" && input.phase === "build" && stage === 2 && this.self.lastStage === 1) this.self.flash = 1;
    this.self.lastStage = stage;
    if (input.phase === "home") this.self.born = 1;
    if ((input.phase === "light" || input.phase === "home") && this.self.light === 0) this.self.light = 0.0001;
    if (input.phase === "light" && prev.phase === "dark") this.self.light = 0.0001;
    this.syncFriends(input);
    if (prev.solo !== input.solo || prev.mode !== input.mode) this.reframe(prev.mode !== input.mode ? 0.8 : 0.8);
    else if (prev.phase !== input.phase) this.reframe(0.8);
  }
  private buildMe() {
    if (this.meSeed === null) return;
    const p = galaxyParams(this.meSeed);
    this.me = new GalaxyMesh(this.THREE, this.shared, p, { count: TIERS[this.tier].me, stage: 5, halo: this.input.center?.halo });
    this.meHalo = !!this.input.center?.halo;
    this.me.root.scale.setScalar(ME_RADIUS); this.me.u.uStar.value = STAR * ME_RADIUS;
    this.scene.add(this.me.root);
  }
  private fitKey = "";
  private fit = { size: 0.42, coreY: 0.42 };
  /**
   * 하늘 틀 고르기: 내 은하 지름(짧은 변의 38~45%)과 세로 자리(0.32~0.46) 중 친구 은하가 화면 위 6% ~ 66%(이름 · 안내 · 물어보기 줄 위) 안에 가장 많이 들어오는 것.
   * 같으면 크게, 그다음 0.42에 가깝게. 배치나 화면 크기가 바뀔 때만 다시 고른다.
   */
  private skyFit() {
    const L = this.layout, key = `${this.layoutKey}|${this.W}x${this.H}`;
    if (!L || !L.friends.length) return { size: 0.42, coreY: skyCoreY([]) };
    if (key === this.fitKey) return this.fit;
    const px = this.H / (2 * TAN);
    let best = { size: 0.42, coreY: 0.42, n: -1 };
    for (let size = 0.45; size >= 0.3799; size -= 0.01) for (let coreY = 0.32; coreY <= 0.4601; coreY += 0.01) {
      const sc = (this.unit * size) / 2 / ME_RADIUS, D = px / sc, camY = -((0.5 - coreY) * this.H) / sc;
      let n = 0;
      for (const f of L.friends) {
        const d = D - f.z; if (d <= 0) continue;
        const k = px / d, x = this.W / 2 + f.x * k, y = this.H / 2 - (f.y - camY) * k, r = f.r * k;
        if (x - r > 0 && x + r < this.W && y - r > this.H * 0.06 && y + r < this.H * 0.66) n++;
      }
      const better = n > best.n || (n === best.n && (size > best.size + 1e-9 || (Math.abs(size - best.size) < 1e-9 && Math.abs(coreY - 0.42) < Math.abs(best.coreY - 0.42))));
      if (better) best = { size, coreY, n };
    }
    this.fitKey = key; this.fit = { size: best.size, coreY: best.coreY };
    return this.fit;
  }
  private layoutKey = "";
  private layout: ReturnType<typeof skyLayout> | null = null;
  private syncFriends(input: SceneInput) {
    const list = input.friends.slice(0, SKY_DRAW_MAX), owner = input.center?.seed ?? 0;
    // 배치는 자리에 영향을 주는 값(주인 · 순서 · 시드 · 무리 · 싱크로율)이 바뀔 때만 다시 계산한다(100개면 감속 폰에서 수십 ms — 화면 값이 바뀔 때마다 하지 않는다).
    const key = `${owner}|${list.map(g => `${g.key}:${g.seed}:${g.group ?? ""}:${g.agree ?? ""}`).join(",")}`;
    if (key !== this.layoutKey || !this.layout) { this.layout = skyLayout(owner, list); this.layoutKey = key; }
    const layout = this.layout, seen = new Set<string>();
    list.forEach((g, i) => {
      const place = layout.friends[i]; seen.add(g.key);
      let f = this.friends.get(g.key);
      if (!f) { f = { ...g, place, appearAt: -1, shown: 0, real: null, realK: 0, arrive: null, grow: 1 }; this.friends.set(g.key, f); }
      else if (f.stage !== g.stage && f.real) { f.real.dispose(); f.real = null; f.realK = 0; }
      Object.assign(f, g, { place });
      this.impostors.set(g.key, g.seed, g.stage, place, place.r);
    });
    for (const [k, f] of this.friends) if (!seen.has(k)) { f.real?.dispose(); this.impostors.remove(k); this.friends.delete(k); }
    // 굽는 순서: 내 은하에서 가까운 것부터(나타나는 순서와 같다).
    this.order = [...this.friends.values()].sort((a, b) => Math.hypot(a.place.x, a.place.y) - Math.hypot(b.place.x, b.place.y)).map(f => f.key);
  }

  // ---------- 카메라 ----------
  private get unit() { return Math.min(this.W, this.H); }
  /** 지금 상태의 카메라 목표: 세계 점(x, y, z)이 화면 (가운데, coreY)에 크기 s(CSS px / 세계 단위)로. */
  private targetFrame(): { x: number; y: number; z: number; s: number; coreY: number } {
    const I = this.input;
    if (I.mode === "self" || !I.center) {
      const done = Math.min(1, I.answered / Math.max(1, I.total)), born = I.phase === "home" ? 1 : this.self.born;
      const px = this.unit * (I.phase === "home" ? 0.27 : I.phase === "dark" ? 0.2 : 0.12 + 0.12 * done + 0.06 * born);
      return { x: 0, y: 0, z: 0, s: px / ME_RADIUS, coreY: coreYOf(I.phase) };
    }
    const solo = I.solo, f = solo && solo !== "center" ? this.friends.get(solo) : null;
    if (f) return { x: f.place.x, y: f.place.y, z: f.place.z, s: (this.unit * 0.27) / f.place.r, coreY: 0.42 };
    if (solo === "center") return { x: 0, y: 0, z: 0, s: (this.unit * 0.27) / ME_RADIUS, coreY: 0.42 };
    const focus = this.focusKey ? (this.focusKey === "me" ? null : this.friends.get(this.focusKey)) : null;
    if (this.focusKey === "me") return { x: 0, y: 0, z: 0, s: (this.unit * 0.21 * 2.2) / ME_RADIUS, coreY: 0.44 };
    if (focus) return { x: focus.place.x, y: focus.place.y, z: focus.place.z, s: (this.W * 0.3) / focus.place.r, coreY: 0.4 };
    // 하늘 기본: 내 은하 지름 = 화면 짧은 변의 38~45%, 세로 자리 0.32~0.46 — 친구 은하가 가장 많이 화면 안(아래 이름 줄 위)에 들어오는 틀.
    const fit = this.skyFit();
    return { x: 0, y: 0, z: 0, s: (this.unit * fit.size) / 2 / ME_RADIUS, coreY: fit.coreY };
  }
  private get still() { return this.reduce || !TIERS[this.tier].motion; }
  /** 스프링 목표만 바꾼다(이어지는 따라가기 — 동작 줄이기 · low는 바로 그 자리). */
  private retarget(seconds: number) {
    const f = this.targetFrame(), c = this.cam;
    c.x.to(f.x, seconds); c.y.to(f.y, seconds); c.z.to(f.z, seconds); c.s.to(Math.log(f.s), seconds); c.coreY.to(f.coreY, seconds);
    if (this.still || this.frames === 0) for (const s of Object.values(c)) s.jump(s.target);
  }
  /** 화면 전환: 카메라를 지금 목표로(seconds 동안). 동작 줄이기 · low는 카메라 이동 대신 0.3초 페이드(0.15초 어둡게 → 옮김 → 0.15초 밝게). */
  private reframe(seconds: number) {
    if (this.still && this.frames > 0) { this.fade.dir = -1; this.fade.pending = () => this.retarget(seconds); return; }
    this.retarget(seconds);
  }
  private placeCamera(cam: T.PerspectiveCamera, W: number, H: number, f: { x: number; y: number; z: number; s: number; coreY: number }) {
    const px = H / (2 * TAN), D = px / f.s;
    cam.aspect = W / H; cam.fov = FOV; cam.updateProjectionMatrix();
    cam.position.set(f.x, f.y - ((0.5 - f.coreY) * H) / f.s, f.z + D);
    cam.lookAt(cam.position.x, cam.position.y, f.z);
    cam.near = Math.max(0.02, D * 0.02); cam.far = D + 400; cam.updateProjectionMatrix();
  }
  /** 하늘 열기: 먼 곳에서 내 은하로 1.6초 dolly-in, 친구 은하는 거리 순으로 0.6초씩 나타난다. */
  open() {
    this.openedAt = this.t;
    let i = 0;
    for (const key of this.order) { const f = this.friends.get(key)!; f.appearAt = this.t + 0.5 + (i++ / Math.max(1, this.order.length)) * 0.9; f.shown = 0; }
    const f = this.targetFrame(), c = this.cam;
    if (this.still) { this.fade.k = 0; this.fade.dir = 1; this.retarget(0.01); return; }
    c.x.jump(f.x); c.y.jump(f.y); c.z.jump(f.z); c.coreY.jump(f.coreY); c.s.jump(Math.log(f.s / 7)); c.s.to(Math.log(f.s), 1.6);
  }
  focus(key: string | null, ms = 800) { this.focusKey = key; this.reframe(ms / 1000); }
  /** 마지막 방문 뒤 온 은하: 0.3초 간격 · 최대 5개만 혜성으로 날아온다. */
  arrive(keys: readonly string[]) {
    if (this.still) return;
    keys.slice(-5).forEach((key, i) => {
      const f = this.friends.get(key); if (!f) return;
      const a = ((f.seed % 360) * Math.PI) / 180, R = 26;
      f.arrive = { start: this.t + 0.8 + i * 0.3, from: new this.THREE.Vector3(f.place.x + Math.cos(a) * R, f.place.y + Math.sin(a) * R, f.place.z + 6) }; f.grow = 0;
    });
  }
  /** 친구 화면: 크게 보던 이 은하가 주인 하늘의 제자리로 날아가 앉는다(카메라가 하늘로 물러나며 다른 은하가 나타남). */
  settle(key: string, ms: number, onDone?: () => void) {
    this.input = { ...this.input, solo: null };
    if (this.still) { this.reframe(0.3); onDone?.(); return; }
    this.settleAnim = { key, start: this.t, ms, onDone };
    for (const k of this.order) { const f = this.friends.get(k)!; if (k !== key) { f.appearAt = this.t + 0.4 + Math.random() * 0.6; f.shown = 0; } }
    this.reframe(ms / 1000);
  }
  pulse(strong: boolean) { this.self.pulse = Math.max(this.self.pulse, strong ? 1 : 0.55); }
  unpulse() { this.self.pulse = -0.6; }
  birth(short: boolean, onDone: () => void) {
    if (this.reduce) { this.self.born = 1; onDone(); return; }
    this.self.birthStart = this.t; this.self.birthDur = short ? 1.4 : 3.6; this.self.onBorn = onDone;
  }
  skip() { const k = this.self; if (k.onBorn) { k.born = 1; k.birthStart = 0; const f = k.onBorn; k.onBorn = null; f(); } }
  /** 빛이 모이는 곳(화면 CSS px). */
  core(): [number, number] { return this.project(new this.THREE.Vector3(0, 0, 0)); }
  private project(v: T.Vector3, cam = this.camera, W = this.W, H = this.H): [number, number] { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * H]; }

  // ---------- 그리기 ----------
  private readonly resize = () => {
    const W = this.canvas.clientWidth || innerWidth, H = this.canvas.clientHeight || innerHeight, dpr = Math.min(devicePixelRatio || 1, TIERS[this.tier].dpr);
    this.W = W; this.H = H;
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(W, H, false);
    this.post.setSize(W, H, dpr);
    this.shared.uPx.value = H / (2 * TAN); this.shared.uDpr.value = dpr;
    this.retarget(0.01); for (const s of Object.values(this.cam)) s.jump(s.target);
  };
  private applyTier(t: Tier) {
    if (t === this.tier) return;
    this.tier = t; const spec = TIERS[t];
    const dpr = Math.min(devicePixelRatio || 1, spec.dpr);
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(this.W, this.H, false); this.post.setSize(this.W, this.H, dpr); this.shared.uDpr.value = dpr;
    this.post.setBloom(spec.bloom, this.W * dpr, this.H * dpr);
    this.me?.limit(spec.me);
    for (const f of this.friends.values()) f.real?.limit(spec.near);
    this.shared.uMotion.value = this.reduce || !spec.motion ? 0 : 1;
    this.onTier?.(t);
  }
  private readonly frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dtMs = now - this.last, dt = Math.min(0.05, dtMs / 1000); this.last = now; this.t += dt; this.frames++;
    this.fps = this.fps * 0.95 + (1000 / Math.max(1, dtMs)) * 0.05;
    const settled = this.probe.push(dtMs);
    if (settled !== null) this.applyTier(settleTier(this.tier, settled));
    else if (this.frames > 150 && this.monitor.push(dtMs) && this.tier !== "low") this.applyTier(lower(this.tier));
    this.shared.uTime.value = this.t;
    const t0 = performance.now(), until = t0 + BAKE_MS;
    this.update(dt, until);
    const t1 = performance.now();
    if (this.warmed) this.post.render(dt);
    // 측정용(?probe): 이 프레임 안에서 오래 걸린 일(장면 갱신 · 그리기) — 긴 프레임이 장면 밖(React · 스크립트)인지 가르기.
    const t2 = performance.now();
    if (t2 - t0 > 12 && this.slow.length < 40) this.slow.push({ at: Math.round(now), gap: Math.round(dtMs), update: Math.round(t1 - t0), render: Math.round(t2 - t1) });
  };
  private update(dt: number, until: number) {
    const I = this.input, k = this.self, c = this.cam;
    // 페이드(동작 줄이기 · low의 카메라 이동 대신).
    if (this.fade.dir) {
      this.fade.k = clamp01(this.fade.k + (this.fade.dir * dt) / 0.15);
      if (this.fade.dir < 0 && this.fade.k <= 0) { this.fade.pending?.(); this.fade.pending = null; this.fade.dir = 1; }
      else if (this.fade.dir > 0 && this.fade.k >= 1) this.fade.dir = 0;
    }
    // 내 측정 상태.
    if (k.light > 0 && k.light < 1) k.light = Math.min(1, k.light + dt / 1.5);
    k.pulse += (0 - k.pulse) * Math.min(1, dt / 0.26);
    k.flash = Math.max(0, k.flash - dt / 0.42);
    k.halo += ((I.center?.halo ? 1 : 0) - k.halo) * Math.min(1, dt / 0.9);
    k.dim += ((I.dim ? 0.55 : 1) - k.dim) * Math.min(1, dt / 0.3);
    k.field += ((I.mode === "self" && I.phase === "dark" ? 0.25 : 1) - k.field) * Math.min(1, dt / 0.8);
    if (k.onBorn && k.birthStart) {
      k.born = Math.min(1, (this.t - k.birthStart) / k.birthDur);
      if (k.born >= 1) { const f = k.onBorn; k.onBorn = null; k.birthStart = 0; f(); }
    }
    if (I.mode === "self" && (I.phase === "build" || I.phase === "birth" || I.phase === "light")) this.retarget(0.5);
    for (const s of Object.values(c)) s.step(dt);
    this.placeCamera(this.camera, this.W, this.H, { x: c.x.x, y: c.y.x, z: c.z.x, s: Math.exp(c.s.x), coreY: c.coreY.x });
    // 기울기 시차: 카메라만 살짝 옮긴다(보는 방향은 그대로) — 가까운 별 · 은하 · 먼 하늘이 층마다 다르게 밀린다.
    this.tilt.x += (this.tilt.tx - this.tilt.x) * Math.min(1, dt / 0.25); this.tilt.y += (this.tilt.ty - this.tilt.y) * Math.min(1, dt / 0.25);
    if (TIERS[this.tier].motion && (this.tilt.x || this.tilt.y)) { const k = 18 / Math.exp(c.s.x); this.camera.position.x += this.tilt.x * k; this.camera.position.y += this.tilt.y * k; }
    if (this.fieldReady) { this.field.follow(this.camera, this.W / this.H); this.field.setAlpha(k.field); }
    // 내 은하.
    const me = this.me, sky = I.mode === "sky";
    if (me) {
      if (!me.ready) me.fill(until);
      const stage = Math.floor(I.answered / 17), born = I.phase === "home" || sky ? 1 : k.born;
      const pre = stage >= 4 ? 0.4 : stage >= 3 ? 0.2 : 0, gather = sky || I.phase === "home" ? 1 : born > 0 ? pre + (1 - pre) * easeInOut(born) : pre;
      me.u.uGather.value = gather;
      me.u.uSpin.value = me.params.spin + (1 - gather) * 2.2;
      me.u.uPulse.value = Math.max(0, k.pulse);
      const done = sky || I.phase === "home" || born > 0 ? 1 : Math.min(1, I.answered / Math.max(1, I.total));
      me.setFraction(I.mode === "self" && I.phase === "light" ? 0.0002 : done);
      const hidden = I.mode === "self" && I.phase === "dark";
      const soloOther = sky && I.solo && I.solo !== "center";
      // 카메라가 지금 보는 거리보다 훨씬 가까운 은하는 흐리게(친구 은하로 다가가거나 돌아오는 중에 내 은하가 화면 한쪽에 거대하게 번지지 않게 — 친구 은하와 같은 규칙).
      const meNear = nearFade(this.camera.position.z, 0, this.shared.uPx.value / Math.exp(c.s.x));
      me.u.uAlpha.value = (hidden || soloOther ? 0 : 1) * meNear * (I.mode === "self" ? k.light : 1) * (sky && this.openedAt >= 0 ? clamp01((this.t - this.openedAt) / 0.4) : 1) * (I.mode === "self" && I.phase === "build" ? 0.75 + Math.max(-0.3, k.pulse) * 0.35 : 1) * me.progress;
      me.setGlow((gather >= 1 ? 1 : easeInOut(Math.max(0, (gather - 0.4) / 0.6))) * me.u.uAlpha.value);
      me.setHaloAlpha(k.halo * me.u.uAlpha.value);
    }
    // 친구 은하.
    const camPos = this.camera.position, pxAtDepth = (z: number) => this.shared.uPx.value / Math.max(0.05, camPos.z - z), viewD = this.shared.uPx.value / Math.exp(c.s.x);
    const bakeVisible = (key: string) => { const f = this.friends.get(key); if (!f) return false; const [x, y] = this.project(new this.THREE.Vector3(f.place.x, f.place.y, f.place.z)), m = f.place.r * pxAtDepth(f.place.z) * IMPOSTOR_MARGIN; return x > -m && x < this.W + m && y > -m && y < this.H + m && camPos.z > f.place.z; };
    if (sky && this.warmed) for (const key of this.impostors.bake(until, this.order, bakeVisible)) { const f = this.friends.get(key); if (f && f.appearAt < this.t) f.appearAt = Math.max(f.appearAt, this.t); }
    let comet = 0;
    const cp = this.cometGeo.getAttribute("position") as T.BufferAttribute, cc = this.cometGeo.getAttribute("aColor") as T.BufferAttribute, cs = this.cometGeo.getAttribute("aSize") as T.BufferAttribute;
    let realCount = 0, live = 0;
    for (const f of this.friends.values()) if (f.real) live++;
    for (const f of this.friends.values()) {
      if (!sky) { this.impostors.setAlpha(f.key, 0); if (f.real) f.real.u.uAlpha.value = 0; continue; }
      const baked = this.impostors.has(f.key);
      // 나타나기(거리 순 0.6초) · 숨기기(다른 은하만 크게 볼 때) · 카메라보다 가까운 은하는 흐리게(초점 이동 중 화면 가득 번지지 않게).
      if (f.appearAt < 0) f.appearAt = this.t;
      const appear = baked ? clamp01((this.t - Math.max(f.appearAt, 0)) / 0.6) : 0;
      const soloHide = I.solo && I.solo !== f.key ? 0 : 1, near = nearFade(camPos.z, f.place.z, viewD);
      const pos = { x: f.place.x, y: f.place.y, z: f.place.z };
      let scale = 1;
      if (f.arrive) {
        // 새 친구: 화면 밖에서 혜성처럼 날아와(1초) 빛이 한 번 터지고, 0.9초 동안 자란다.
        const u = (this.t - f.arrive.start) / 1.0, e = easeOut(u);
        if (u < 0) { scale = 0; }
        else if (u < 1) {
          scale = 0;
          for (let j = 0; j < 28 && comet < 5 * 29 - 1; j++) { const back = Math.max(0, e - j * 0.012), p = f.arrive.from.clone().lerp(new this.THREE.Vector3(f.place.x, f.place.y, f.place.z), back); cp.setXYZ(comet, p.x, p.y, p.z); const a = (1 - j / 28) ** 2; cc.setXYZ(comet, a * 1.4, a * 1.3, a * 1.6); cs.setX(comet, 2.6 * (1 - j / 34)); comet++; }
        } else {
          const g = (this.t - f.arrive.start - 1) / 0.9; scale = easeOut(g);
          if (g < 0.5) { cp.setXYZ(comet, f.place.x, f.place.y, f.place.z + 0.01); const a = Math.sin(Math.PI * Math.min(1, g / 0.5)) * 3; cc.setXYZ(comet, a, a * 0.95, a * 0.9); cs.setX(comet, 30 * (0.4 + g)); comet++; }
          if (g >= 1) { f.arrive = null; scale = 1; }
        }
      }
      if (this.settleAnim && this.settleAnim.key === f.key) {
        const u = clamp01((this.t - this.settleAnim.start) / (this.settleAnim.ms / 1000));
        if (u >= 1) { const done = this.settleAnim.onDone; this.settleAnim = null; done?.(); }
      }
      const alpha = appear * soloHide * near * (this.focusKey && this.focusKey !== f.key && this.focusKey !== "me" ? 0.55 : 1);
      // 화면 지름 → 진짜 입자로 바꾸기(0.3초 크로스페이드).
      const diam = 2 * f.place.r * pxAtDepth(f.place.z) * scale;
      const wantReal = alpha > 0 && (diam > REAL_AT || (f.real !== null && diam > REAL_OFF)) && (f.real !== null || live < REAL_MAX) && (f.key === this.focusKey || f.key === I.solo || !this.focusKey || diam > REAL_AT * 1.5);
      if (wantReal && !f.real) { live++; f.real = new GalaxyMesh(this.THREE, this.shared, galaxyParams(f.seed), { count: TIERS[this.tier].near, stage: f.stage }); f.real.root.position.set(pos.x, pos.y, pos.z); f.real.root.scale.setScalar(f.place.r); f.real.u.uStar.value = STAR * f.place.r; this.scene.add(f.real.root); }
      if (f.real) {
        f.real.fill(until);
        f.realK = clamp01(f.realK + ((wantReal && f.real.ready ? 1 : -1) * dt) / CROSS_S);
        f.real.root.position.set(pos.x, pos.y, pos.z); f.real.root.scale.setScalar(f.place.r * Math.max(0.001, scale));
        f.real.u.uAlpha.value = alpha * f.realK * f.real.progress; f.real.setGlow(alpha * f.realK);
        if (!wantReal && f.realK <= 0) { f.real.dispose(); f.real = null; }
        else realCount++;
      }
      this.impostors.setPos(f.key, pos, f.place.r * Math.max(0.001, scale));
      this.impostors.setAlpha(f.key, alpha * (1 - f.realK) * (scale > 0 ? 1 : 0));
    }
    if (comet) { cp.needsUpdate = true; cc.needsUpdate = true; cs.needsUpdate = true; }
    this.cometGeo.setDrawRange(0, comet);
    this.realCount = realCount;
    // 안개 색: 내 은하 · 무리 중심 쪽 은하 색으로.
    if (me && this.meSeed !== null) {
      const tints: { x: number; y: number; w: number; rgb: readonly [number, number, number] }[] = [];
      const at = (v: T.Vector3) => { const [x, y] = this.project(v); return { x: (x / this.W - 0.5) * (this.W / this.H), y: 0.5 - y / this.H }; };
      tints.push({ ...at(new this.THREE.Vector3(0, 0, 0)), w: 1, rgb: galaxyGlow(me.params).rgb });
      if (sky) {
        const groups = new Map<number, Friend>();
        for (const f of this.friends.values()) if (!groups.has(f.place.group)) groups.set(f.place.group, f);
        for (const f of groups.values()) tints.push({ ...at(new this.THREE.Vector3(f.place.x, f.place.y, f.place.z)), w: 0.6, rgb: galaxyGlow(galaxyParams(f.seed)).rgb });
      }
      if (this.fieldReady) this.field.tint(tints.slice(0, 4));
    }
    this.post.dim = k.dim * this.fade.k;
    this.post.flash = k.flash * 0.35;
  }
  private realCount = 0;

  private tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  private tiltBase: { b: number; g: number } | null = null;
  /** 기울기(처음 자세 기준 ±20도 → ±1) — 카메라 이동은 화면에서 ±18px 안팎. */
  private readonly onTilt = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    this.tiltBase ??= { b: e.beta, g: e.gamma };
    this.tilt.tx = Math.max(-1, Math.min(1, (e.gamma - this.tiltBase.g) / 20)); this.tilt.ty = Math.max(-1, Math.min(1, -(e.beta - this.tiltBase.b) / 20));
  };

  // ---------- 탭 ----------
  private readonly onDown = (e: PointerEvent) => { this.down = { x: e.clientX, y: e.clientY }; };
  private readonly onUp = (e: PointerEvent) => {
    const d = this.down; this.down = null;
    if (!d || !this.onTap || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || this.input.mode !== "sky") return;
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, camZ = this.camera.position.z;
    let best: string | null = null, bestD = Infinity;
    const test = (key: string, v: T.Vector3, rad: number) => {
      if (camZ <= v.z) return;
      const [sx, sy] = this.project(v), R = Math.max(28, rad * (this.shared.uPx.value / (camZ - v.z))), dd = Math.hypot(x - sx, y - sy);
      if (dd < R && dd < bestD) { best = key; bestD = dd; }
    };
    test("me", new this.THREE.Vector3(0, 0, 0), ME_RADIUS * 0.8);
    for (const f of this.friends.values()) if (this.impostors.has(f.key)) test(f.key, new this.THREE.Vector3(f.place.x, f.place.y, f.place.z), f.place.r * 1.1);
    if (best) this.onTap(best);
  };

  // ---------- 카드 렌더(2장) ----------
  /**
   * 같은 장면에서 카메라만 바꿔 그린다. card = 세로 1080×1920(내 은하 가운데, 친구 은하 전부 · 배경 별 · 먼 은하, 아래 글자 자리 비움) ·
   * preview = 1200×630 · galaxy = 내 은하만(사진 카드 오른쪽 위, 검은 바탕 — 밝게 겹치기로 합성).
   */
  shot(frame: ShotFrame, width: number, height: number): HTMLCanvasElement {
    // 별 크기 기준 화면 폭: 카드 = 폰(390), 미리보기 = 메신저 큰 미리보기(600), 내 은하만 = 그림 그대로.
    const THREE = this.THREE, r = this.renderer, cssW = frame === "galaxy" ? width : frame === "preview" ? 600 : 390, dpr = width / cssW, cssH = height / dpr;
    // 굽기 · 채우기를 끝낸다(한 번 긴 프레임 — 공유 시트를 열 때만).
    this.me?.fill(Infinity);
    this.impostors.bake(Infinity, this.order, () => true, true);
    const cam = new THREE.PerspectiveCamera(FOV, width / height, 0.05, 800);
    this.addField();
    const keepPx = this.shared.uPx.value, keepDpr = this.shared.uDpr.value, keepField = this.field.back.visible, keepFront = this.field.front.visible, keepComets = this.comets.visible;
    this.shared.uPx.value = cssH / (2 * TAN); this.shared.uDpr.value = dpr;
    const all = [...this.friends.values()];
    const hidden = new Map<string, number>();
    if (frame === "galaxy") { this.field.back.visible = false; this.field.front.visible = false; for (const f of all) this.impostors.setAlpha(f.key, 0); }
    else for (const f of all) { this.impostors.setPos(f.key, f.place, f.place.r * SHOT_FRIEND_SCALE); this.impostors.setAlpha(f.key, 1); if (f.real) { hidden.set(f.key, f.real.u.uAlpha.value); f.real.u.uAlpha.value = 0; } }
    this.field.setFront(frame === "galaxy" ? 0 : 0.55);
    this.comets.visible = false;
    const me = this.me, keep = me ? { a: me.u.uAlpha.value, g: me.u.uGather.value } : null;
    if (me) { me.u.uAlpha.value = 1; me.u.uGather.value = 1; me.setFraction(1); me.setGlow(1); }
    // 틀 맞추기: 내 은하는 가로 가운데, 모든 은하(반지름 원)가 상자 안에 들어오는 가장 가까운 거리.
    const box = frame === "card" ? { l: 0.04, r: 0.96, t: 0.1, b: 0.72 } : frame === "preview" ? { l: 0.05, r: 0.95, t: 0.08, b: 0.92 } : { l: 0.04, r: 0.96, t: 0.04, b: 0.96 };
    const items = [{ x: 0, y: 0, z: 0, r: ME_RADIUS * 1.05 }, ...(frame === "galaxy" ? [] : all.map(f => ({ x: f.place.x, y: f.place.y, z: f.place.z, r: f.place.r * SHOT_FRIEND_SCALE * 1.1 })))];
    const coreY = (box.t + box.b) / 2, fits = (s: number) => {
      this.placeCamera(cam, width, height, { x: 0, y: 0, z: 0, s, coreY });
      return items.every(it => {
        const v = new THREE.Vector3(it.x, it.y, it.z).project(cam), d = cam.position.z - it.z; if (d <= 0) return false;
        const rad = (it.r * (cssH / (2 * TAN))) / d / cssH, x = v.x * 0.5 + 0.5, y = -v.y * 0.5 + 0.5;
        return x - rad * (height / width) >= box.l && x + rad * (height / width) <= box.r && y - rad >= box.t && y + rad <= box.b;
      });
    };
    let lo = 1, hi = (cssW * 0.5) / ME_RADIUS;
    for (let i = 0; i < 30; i++) { const mid = Math.sqrt(lo * hi); if (fits(mid)) lo = mid; else hi = mid; }
    this.placeCamera(cam, width, height, { x: 0, y: 0, z: 0, s: lo, coreY });
    this.field.follow(cam, width / height);
    const rt = new THREE.WebGLRenderTarget(width, height, { type: THREE.UnsignedByteType, depthBuffer: false });
    const post = new Post(THREE, this.postLib, r, this.scene, cam, { width, height, dpr: 1, bloom: frame === "galaxy" ? 0.5 : 1 });
    post.dim = 1; post.flash = 0; post.finish.uniforms.uVignette.value = frame === "galaxy" ? 0 : 0.08;
    const keepRT = r.getRenderTarget();
    post.renderTo(rt, r);
    const px = new Uint8Array(width * height * 4);
    r.readRenderTargetPixels(rt, 0, 0, width, height, px);
    r.setRenderTarget(keepRT);
    post.dispose(); rt.dispose();
    // 되돌리기.
    this.shared.uPx.value = keepPx; this.shared.uDpr.value = keepDpr; this.field.back.visible = keepField; this.field.front.visible = keepFront; this.comets.visible = keepComets; this.field.setFront(1);
    if (me && keep) { me.u.uAlpha.value = keep.a; me.u.uGather.value = keep.g; }
    for (const [key, a] of hidden) { const f = this.friends.get(key); if (f?.real) f.real.u.uAlpha.value = a; }
    this.field.follow(this.camera, this.W / this.H);
    // 아래위 뒤집어 2D 캔버스로.
    const out = document.createElement("canvas"); out.width = width; out.height = height;
    const ctx = out.getContext("2d")!, img = ctx.createImageData(width, height), row = width * 4;
    for (let y = 0; y < height; y++) img.data.set(px.subarray((height - 1 - y) * row, (height - y) * row), y * row);
    ctx.putImageData(img, 0, 0);
    return out;
  }

  readonly slow: { at: number; gap: number; update: number; render: number }[] = [];
  stats(): SceneStats { return { tier: this.tier, fps: Math.round(this.fps), friends: this.friends.size, baked: [...this.friends.keys()].filter(k => this.impostors.has(k)).length, real: this.realCount, frame: this.frames }; }

  dispose() {
    this.disposed = true; cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.resize); removeEventListener("deviceorientation", this.onTilt);
    this.canvas.removeEventListener("pointerdown", this.onDown); this.canvas.removeEventListener("pointerup", this.onUp);
    this.me?.dispose(); for (const f of this.friends.values()) f.real?.dispose();
    this.impostors.dispose(); this.post.dispose(); this.cometGeo.dispose();
    if (this.fieldReady) { this.field.dispose(); (this.comets.material as T.Material).dispose(); }
    this.renderer.dispose();
  }
}

/** 친구 은하 기본 반지름(2D 대체가 같은 크기로 그리게). */
export const FRIEND_R = FRIEND_RADIUS;

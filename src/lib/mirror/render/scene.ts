/**
 * 하늘 장면(REDESIGN-01 1.1 · 1.8 · 1.9 · 2장 · 7장) — 레이아웃에 상주하는 WebGLRenderer 하나. 「캔버스 하나, 화면 전환은 카메라 이동」.
 *  - 내 측정(self): 어둠 → 첫 빛 → 빅뱅(첫 문항 직전) → 답마다 빛이 모임 → 17문항마다 큰 순간(19.3: 성운 · 첫 별 · 별 무리 · 은하 · 거대 은하) → 은하 탄생 → 집(home).
 *  - 하늘(sky): 내 은하 가운데(화면 짧은 변의 38~45%), 친구 은하는 layout.ts 무리 배치 · 크기 등급(7.1). 가까운 친구는 진짜 입자, 그 밖은 impostor,
 *    1 · 2단계의 회절 십자는 하늘에서 바로(CrossSprites).
 *  - 자리(7.1): 배치는 내 은하 면(z = 0)의 화면 자리 · 화면 반지름을 준다. 은하를 하늘 기본 카메라에서 그 점을 지나는 시선 위 등급 깊이로 옮기고
 *    크기를 원근만큼 거꾸로 키우므로, 기본 틀에서 화면 자리 · 지름이 배치 값 그대로다. 순위가 바뀌면 크기 · 깊이만 0.6초 동안 바뀌고
 *    화면 자리는 그대로(이 화면 안에서는 처음 본 자리를 고정).
 *  - 카메라: 임계 감쇠 스프링. 하늘 열기 = 먼 곳에서 1.6초 dolly-in + 친구 은하는 거리 순으로 0.6초씩 나타남, 은하 탭 = 0.8초 동안 짧은 변의 50%
 *    (1단계는 십자 포함 45%)까지 다가가고 나머지 은하는 알파 0.45(닫으면 0.4초 동안 돌아옴), 새 친구 = 화면 밖에서 혜성 꼬리로 날아와 빛이 한 번 터지고
 *    0.9초 동안 자람. 동작 줄이기 · low = 카메라 이동 대신 0.3초 페이드, 회전 · 반짝임 끔.
 *  - 예전 three 하늘(mirror/01 scene3d.ts, a0393008에서 지움)에서 가져온 것: three 동적 import · 컨텍스트 손실 때 2D로 덮기(SkyCanvas) ·
 *    지수 감쇠로 천천히 멈추는 값 · 프레임 평균으로 해상도 내리기(→ quality.ts 단계로) · 더하기 섞기 + depthWrite false 점 셰이더 틀.
 *  - 카드 렌더(2장 · 7.7): 같은 장면에서 카메라만 바꿔 오프스크린 타깃 → readPixels → 2D 캔버스(글자는 drawCard가 그 위에).
 */
import type * as T from "three";
import { galaxyGlow, galaxyParams, PALETTE, SKY_DRAW_MAX, type GalaxyParams } from "../galaxy";
import { BANG_MS, growthCross, LADDER, stageN, toneLin, withPalette, type Moment, type Palette } from "../growth";
import { C_MIN_PX, GALAXY_FILL, ME_RADIUS, SKY_AREA, SKY_MIN_D, SMALL_SKY, skyFrame, skyLayout, TIER_SIZE, type Placed } from "./layout";
import { CrossSprites, GalaxyMesh, type Cross, type Shared, type Three } from "./galaxyMesh";
import { Flyers, FLY_JITTER, FLY_S, Rings, SCATTER_S } from "./fx";
import { BAKE_MS, Impostors, IMPOSTOR_MARGIN } from "./impostor";
import { Starfield, type AvoidRect } from "./starfield";
import { Post, type PostLib } from "./post";
import { FrameMonitor, guessTier, lower, settleTier, SLOW_FPS, StartProbe, TIERS, type Tier } from "./quality";

export type SelfPhase = "dark" | "light" | "build" | "birth" | "home";
export type SkyGalaxy = { key: string; seed: number; stage: number; group?: number | null; agree?: number | null; /** 답한 개수(크기 등급 순위). */ answered?: number | null;
  /** 답 색(19.3) — 없으면 시드 색. */ palette?: Palette | null;
  /** 크기 등급 순위(19.6 친구 화면 — 서버가 주인 하늘과 같게 정해 보냄). */ rank?: number | null;
  /** 지금 자라는 몫의 사다리 답 수(0~85, 친구 흐름) — 없으면 단계 × 17. */ n?: number };
export type SceneInput = {
  mode: "self" | "sky";
  phase: SelfPhase;
  /** 가운데 은하(주인). 없으면 어둠만. */ center: { seed: number; halo: boolean } | null;
  answered: number; total: number;
  /** 친구 은하(도착 순서). */ friends: readonly SkyGalaxy[];
  /** 이 은하만 화면 가운데 크게("center" = 가운데 은하, "none" = 은하 없이 먼 별만 — 친구 관계 고르기 18.4, 카메라는 가운데 은하 자리). */ solo: string | null;
  dim: boolean;
  /**
   * 화면 띠(11.8 · 11.9 · REDESIGN-01 13.5 · 18.4): "words" = 내 측정 단어 3개 화면 — 내 은하가 화면 위 20% 띠 가운데에 0.6배 · 밝기 0.35로, 0.8초 뒤 나타난다(글자가 먼저).
   * "back" = 친구 화면(관계 · 17문항 · 단어) — solo 은하(보낼 별)를 화면 세로 가운데(50%)에 0.8배 · 밝기 0.7로 글자 뒤 배경에 둔다(밝기는 0.5초 동안 1 → 0.7).
   * "result" = 친구 결과 — 주인 하늘 전체(내 은하 + 친구 은하)를 화면 위 45% 띠 안에 담는다(아래 55%는 글자 블록).
   */
  band?: Band | null;
  /** 친구 첫 화면 하늘(9.1): 천천히 떠다님(초당 0.4°) + 시차. */ drift?: boolean;
  /** 설정 · 프로필 · 서재 · 오류(9.1): 0.6초 뒤 그리기를 멈추고 마지막 프레임 유지. */ freeze?: boolean;
  /** 친구 화면(15.2 · 19.6): solo가 있으면 그 별을 가운데 배경에 두되 다른 은하도 0.45로, solo가 없으면(첫 화면) 주인 하늘 기본 구도에 친구 몫 밝기 FRONT_ALPHA. */ keepSky?: boolean;
  /** 15문항 진행(0~1, 9.3): 답마다 핵이 조금씩 밝아진다. */ coreGlow?: number;
  /** 가운데 은하의 답 색(19.3) — 없으면 시드 색. 바뀌면 입자 색을 몇 프레임에 나눠 다시 칠한다. */ palette?: Palette | null;
};
export type Band = "words" | "back" | "result";
/** 띠(화면 높이 비율): 단어 = 위 20%, 친구 배경 = 가운데 50%(밝기 0.7 — 18.4 「늘 보임」), 친구 결과 = 가운데. 단어 띠 은하 = 크기 0.6배 · 밝기 0.35 · 0.8초 뒤(0.5초 동안) 나타남. */
export const BAND = {
  words: { top: 0, bottom: 0.2, scale: 0.6, alpha: 0.35, delay: 0.8, fade: 0.5 },
  back: { y: 0.5, scale: 0.8, alpha: 0.7, fade: 0.5 },
  result: { y: 0.5, margin: 0.06 },
} as const;
/** 내 측정 중 은하(15.3 · 18.4): 화면 가운데 배경, 반지름 = 짧은 변의 BUILD_R, 평소 밝기 0.7(만들어지는 몫이 늘 보이게) · 큰 순간 1.2초 동안 1.0. */
const BUILD_R = 0.3, BUILD_ALPHA = 0.7, MOMENT_S = 1.2;
/** 면 완료 불꽃(18.1): 날아가는 시간(초) · 크기(px) — 남는 별 없이 핵에 흡수된다. */
const SPARK_S = 0.6, SPARK_PX = 14;
/** 큰 순간 길이(초, 19.3 표). */
const MOMENT_MS: Record<Moment, number> = { nebula: 1.2, ignite: 1.2, cluster: 1.2, arms: 1.2, final: 1.4 };
/** 단계 전환(R6 21.2 g): 터짐 BURST_S 뒤 MORPH_S 동안 마지막 한 칸(17k−1 → 17k)을 지나며 모양이 바뀐다(growth.ts 계단식 — 합 1.1초). */
const BURST_S = 0.2, MORPH_S = 0.9;
/** 섬광 세기(19.4, HDR 선형 — 한 점 둘레 둥근 빛, 0.42초 동안 사그라듦): 빅뱅 · 첫 별 · 거대 은하 · 박히기 컷. */
const FLASH = { bang: 0.25, ignite: 0.18, final: 0.22, cut: 0.2 } as const;
/** 답 알갱이(19.3): 「확실히」 = 「조금」의 약 2배(수 · 크기 · 밝기), 꼬리 = 같은 길을 조금 늦게 나는 작은 알갱이 2개. 흡수 맥동 0.2초 — 시작은 0.34초에 한 번 이하(19.4 초당 3번). */
const GRAIN = { strong: { n: 28, size: 4.2, gain: 2.2 }, weak: { n: 14, size: 2.1, gain: 1.1 }, tail: [{ lag: 0.035, size: 0.65, gain: 0.55 }, { lag: 0.07, size: 0.42, gain: 0.3 }], absorbS: 0.2, absorbGap: 0.34 } as const;
/** 자동 노출(19.4): 하늘의 친구 몫이 많을수록 조금씩 낮춘다 — 0명 1.0 · 5명 0.9 · 40명 0.8 · 100명 0.75. */
export const exposureFor = (friends: number) => 1 - 0.25 * Math.min(1, Math.log2(1 + Math.max(0, friends)) / Math.log2(101));
export type ShotFrame = "card" | "preview" | "galaxy";
export type SceneStats = { tier: Tier; fps: number; friends: number; baked: number; real: number; frame: number };
/** 카드 틀 결과(검사 · 보고용): 내 은하 지름 / 폭, 영역 밖 친구 수, 친구 화면 지름(px). */
export type ShotInfo = { frame: ShotFrame; me: number; outside: number; friends: { key: string; tier: string; stage: number; px: number }[] };

/** 화면 지름이 이 CSS px를 넘으면 진짜 입자로(0.3초 크로스페이드). 100 아래로 내려오면 다시 그림. */
const REAL_AT = 120, REAL_OFF = 100, CROSS_S = 0.3, REAL_MAX = 4;
/** 기록 띠(8.3): focus(STRIP) — 띠 높이(CSS px) · 내 은하 지름(짧은 변 대비). */
export const STRIP = "strip", STRIP_PX = 160, STRIP_SIZE = 0.62;
/** 카드 하늘 영역(7.7, 카드 높이 비율 — 아래는 글자). 틀은 하늘과 같은 skyFrame(19.6 같은 구도: 여백 8% · 친구 크기 그대로 · 최소 14 CSS px). 미리보기는 전체. */
export const CARD_AREA = { top: 0.08, bottom: 0.66 } as const;
/** 은하 탭(7.6): 짧은 변의 50%(1단계는 십자 포함 45%)까지 · 나머지 알파 0.45 · 돌아오기 0.4초. 순위 변화 크기 전환 0.6초(7.1). */
const FOCUS = 0.5, FOCUS_STAR = 0.45, DIM = 0.45, DIM_S = 0.4, TIER_S = 0.6;
/** 친구 첫 화면(19.6): 주인 하늘과 같은 구도 · 다른 것은 밝기뿐 — 친구 몫 밝기. */
const FRONT_ALPHA = 0.7;
/** 두 손가락 확대 상한(19.6, 모두 담는 틀의 배수). */
const ZOOM_MAX = 4;
/** 별 하나의 크기(은하 반지름 1 기준) — 세계 크기는 은하 반지름을 곱한다(가까이 가면 별도 같이 커진다). */
const STAR = 0.012;
const FOV = 40, TAN = Math.tan((FOV * Math.PI) / 360);
const coreYOf = (p: SelfPhase) => (p === "home" || p === "birth" ? 0.42 : 0.5);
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

/** 사다리 십자(15.1 — 17부터 별 심 하나, 팔이 생기면 사라짐): 틀 크기(은하 반지름 1 기준) · 색 · 세기 · 갈래 길이 · 알파. */
type CrossOf = { ox: number; oy: number; oz: number; size: number; col: readonly [number, number, number]; gain: number; period: number; len: number; alpha: number };
function crossesOf(p: GalaxyParams, n: number): CrossOf[] {
  const c = growthCross(p, n);
  return c ? [{ ox: 0, oy: 0, oz: 0, size: c.size, col: c.col, gain: c.gain, period: c.period, len: c.len, alpha: c.alpha }] : [];
}
/** 사다리 답 수: 자라는 몫은 n, 그 밖은 단계 × 17. */
const nOf = (g: SkyGalaxy) => g.n ?? stageN(g.stage);
/** 시드 모양 + 답 색(19.3). */
const paramsOf = (g: { seed: number; palette?: Palette | null }): GalaxyParams => withPalette(galaxyParams(g.seed), g.palette);
const linOf = (i: number): [number, number, number] => { const c = PALETTE[((i % 12) + 12) % 12]; return [Math.pow(c[0] / 255, 2.2), Math.pow(c[1] / 255, 2.2), Math.pow(c[2] / 255, 2.2)]; };
/** 자라는 은하 하나의 상태(내 은하 또는 친구 몫): 보이는 n(0.3초 동안 따라감) · 흡수 맥동 대기(시각 · 세기) · 큰 순간 · 쌓인 회전. */
type Grow = { key: string; shown: number; goal: number; target: number; queue: { at: number; n: number }[]; absorbs: { at: number; k: number }[]; lastAbsorb: number; moment: { kind: Moment; start: number; from: number; to: number } | null; spin: number; flash: number; beat: number };

type Friend = SkyGalaxy & {
  /** 배치(지금 등급 크기 · 깊이). */ lay: Placed;
  /** 화면 자리(내 은하 면) — 이 화면 안에서는 처음 본 자리 그대로. */ p0: { x: number; y: number };
  /** 크기 · 깊이(순위가 바뀌면 0.6초 전환). */ size: { r: number; z: number; fr: number; fz: number; tr: number; tz: number; at: number };
  /** 세계 자리 · 반지름(시선 위 깊이, 원근 거꾸로). */ place: { x: number; y: number; z: number; r: number; group: number };
  crosses: CrossOf[]; crossKey: string;
  appearAt: number; shown: number; real: GalaxyMesh | null; realK: number; arrive: { start: number; from: T.Vector3 } | null; grow: number; dim: number; alpha: number;
  /** 사다리 답 수(구운 그림 = 단계 × 17, 진짜 입자 = 자라는 n). */ n: number;
  /** 박힐 때 이웃이 살짝 흔들림(시작 시각). */ shake: number;
};

export class SkyScene {
  onTap: ((key: string) => void) | null = null;
  /** 하늘에서 은하가 아닌 곳을 탭(19.6 — 친구 카드 바깥 탭으로 닫기). */
  onMiss: (() => void) | null = null;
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
  private crosses: CrossSprites;
  private flyers: Flyers;
  private rings: Rings;
  /** 지금 자라는 은하(내 측정 = "me", 친구 흐름 = 그 몫의 key). */
  private grow: Grow = { key: "", shown: 0, goal: 0, target: 0, queue: [], absorbs: [], lastAbsorb: -1, moment: null, spin: 0, flash: 0, beat: 0 };
  /** 섬광 자리(세계, null = 화면 가운데) · 반지름(세계) — 19.4 둥근 빛. */
  private flashPos: { x: number; y: number; z: number; r: number } | null = null;
  /** 빅뱅 대기(장면 시각): 자라는 은하가 생기면(최대 0.3초) 터뜨린다. */
  private bangAt = -1;
  private exposure = 1;
  /** 날아가 박히기(15.4). */
  private embedAnim: { key: string; start: number; fly: boolean; impact: number; textAt: number; onText: (() => void) | null; S: T.Vector3; C: T.Vector3; r0k: number; hit: boolean; cut: boolean } | null = null;
  private freezeAt = -1;
  private me: GalaxyMesh | null = null;
  private meSeed: number | null = null;
  private meDim = 1;
  private friends = new Map<string, Friend>();
  private order: string[] = [];
  private input: SceneInput = { mode: "self", phase: "dark", center: null, answered: 0, total: 85, friends: [], solo: null, dim: false, band: null };
  /** 지금 띠가 시작된 시각(단어 띠 은하가 0.8초 뒤 나타나게). */ private bandAt = 0;
  private tier: Tier;
  private readonly probe = new StartProbe();
  private readonly monitor = new FrameMonitor();
  private readonly reduce: boolean;
  private cam = { x: new Spring(0), y: new Spring(0), z: new Spring(0), s: new Spring(Math.log(40)), coreY: new Spring(0.42) };
  private W = 1; private H = 1;
  private raf = 0; private last = 0; private t = 0; private frames = 0; private disposed = false;
  private fps = 60;
  private fade = { k: 1, dir: 0, pending: null as null | (() => void) };
  private self = { light: 0, born: 0, birthStart: 0, birthDur: 3600, onBorn: null as null | (() => void), pulse: 0, flash: 0, halo: 0, dim: 1, field: 0.25 };
  private focusKey: string | null = null;
  private openedAt = -1;
  private comets!: T.Points;
  private cometGeo: T.BufferGeometry;
  private down: { x: number; y: number } | null = null;
  /** 두 손가락 확대(19.6): 배율(1~ZOOM_MAX) · 내 은하 면에서 본 점(세계). 두 번 탭하면 1 · 0으로. */
  private zoom = 1;
  private pan = { x: 0, y: 0 };
  private pts = new Map<number, { x: number; y: number }>();
  private pinch: { d0: number; z0: number; w: { x: number; y: number } } | null = null;
  private lastTap: { t: number; x: number; y: number } | null = null;
  private avoid: AvoidRect[] = [];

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
    const mobile = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
    this.tier = guessTier(gpu, { cores: navigator.hardwareConcurrency, memory: nav.deviceMemory, mobile });
    this.tierLog.push({ t: 0, to: this.tier, why: `guess gpu=${gpu ?? "?"} mobile=${mobile} cores=${navigator.hardwareConcurrency ?? "?"} mem=${nav.deviceMemory ?? "?"}` });
    const forced = new URLSearchParams(location.search).get("tier");
    if (forced === "high" || forced === "mid" || forced === "low") { this.tier = forced; this.tierLog.push({ t: 0, to: forced, why: "forced ?tier" }); }
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 600);
    this.shared = { uTime: { value: 0 }, uPx: { value: 1000 }, uDpr: { value: 1 }, uTwinkle: { value: 1 }, uMotion: { value: this.reduce || !TIERS[this.tier].motion ? 0 : 1 } };
    this.impostors = new Impostors(THREE, this.renderer, TIERS[this.tier].tile, TIERS[this.tier].bake);
    this.scene.add(this.impostors.group);
    this.crosses = new CrossSprites(THREE, this.shared);
    this.scene.add(this.crosses.mesh);
    this.flyers = new Flyers(THREE, this.shared); this.scene.add(this.flyers.points);
    this.rings = new Rings(THREE, this.shared); this.scene.add(this.rings.mesh);
    // 혜성 꼬리(새 친구 도착, 최대 5개 × 28점) + 도착 섬광(회절 십자).
    this.cometGeo = new THREE.BufferGeometry();
    const N = 5 * 29;
    this.cometGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.cometGeo.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.cometGeo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(N), 1));
    this.cometGeo.setAttribute("aTw", new THREE.BufferAttribute(new Float32Array(N * 2), 2));
    this.cometGeo.setAttribute("aShape", new THREE.BufferAttribute(new Float32Array(N * 2), 2));
    this.cometGeo.setAttribute("aFlag", new THREE.BufferAttribute(new Float32Array(N), 1));
    this.cometGeo.setDrawRange(0, 0);
    this.post = new Post(THREE, postLib, this.renderer, this.scene, this.camera, { width: 1, height: 1, dpr: 1, bloom: TIERS[this.tier].bloom });
    this.resize();
    addEventListener("resize", this.resize);
    // 기기 기울기 시차(1.6): 권한을 묻지 않는 범위에서만(iOS처럼 requestPermission이 있으면 듣지 않는다). 동작 줄이기면 끈다.
    const DOE = (globalThis as { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission !== "function" && !this.reduce) addEventListener("deviceorientation", this.onTilt);
    canvas.addEventListener("pointerdown", this.onDown); canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointermove", this.onMove); canvas.addEventListener("pointercancel", this.onUp);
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
    const cometMat = spikeMat.clone(); cometMat.uniforms = { ...spikeMat.uniforms, uAlpha: { value: 1 }, uWorld: { value: 1 }, uMode: { value: 0 }, uSpike: spikeMat.uniforms.uSpike, uMaxPx: { value: 1e4 } };
    this.comets = new THREE.Points(this.cometGeo, cometMat); this.comets.frustumCulled = false; this.comets.renderOrder = 6; this.scene.add(this.comets);
    this.field.setAvoid(this.avoid, this.W, this.H);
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
    // 사다리 은하 재질(빛 · 먼지 · 15문항 층 · 가까운 별 코로나)도 함께 — 내 은하가 아직 없거나 친구 몫이 처음 진짜 입자로 바뀔 때 새 컴파일이 없게(9.5).
    const dummy = new GalaxyMesh(THREE, this.shared, galaxyParams(1), { count: 8, n: 85, halo: true, close: true, rich: true });
    dummy.fill(Infinity); dummy.root.position.set(0, 0, -1e4); this.scene.add(dummy.root);
    try { await Promise.all([this.renderer.compileAsync(this.scene, this.camera), this.renderer.compileAsync(sc, cam)]); }
    catch { /* 못 하면 첫 렌더에서 굽는다 */ }
    dummy.dispose();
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
    if (prev.mode !== input.mode) { this.zoom = 1; this.pan = { x: 0, y: 0 }; this.pinch = null; }
    const seed = input.center?.seed ?? null;
    if (seed !== this.meSeed) { this.me?.dispose(); this.me = null; this.meSeed = seed; if (seed !== null) this.buildMe(); }
    else if (this.me && seed !== null) this.me.recolor(paramsOf({ seed, palette: input.palette }));
    if (input.phase === "home") this.self.born = 1;
    // 기운이 보이는 때(18.4): 내 첫 문항이 뜨는 순간(build) 가운데 흰 점이 생긴다 — 첫 빛 · 시작 화면(light)은 이어서 하기(답 1개 이상)일 때만 그 n 모습.
    //  첫 화면 없이 바로 문항으로 들어와도(계정 「테스트 · 15문항」 = 처음 그릴 때부터 build) 켜진다.
    if ((input.phase === "build" || input.phase === "home" || (input.phase === "light" && input.answered > 0)) && this.self.light === 0) this.self.light = 0.0001;
    // 15번째(9.3): 핵에서 빛 고리 하나(1.0초).
    if (input.mode === "self" && input.center?.halo && prev.center && !prev.center.halo && this.frames > 0 && !this.reduce) this.rings.add({ at: [0, 0, 0], start: this.t, dur: 1.0, r0: 0.08 * ME_RADIUS, r1: 1.3 * ME_RADIUS, width: 0.035 * ME_RADIUS, col: [1.6, 1.1, 0.5] });
    this.syncFriends(input);
    this.syncGrow(input, prev);
    if (!input.freeze) this.freezeAt = -1;
    if ((prev.band ?? null) !== (input.band ?? null)) this.bandAt = this.t;
    if (this.embedAnim) return;
    if (prev.solo !== input.solo || prev.mode !== input.mode || (prev.band ?? null) !== (input.band ?? null) || !!prev.keepSky !== !!input.keepSky) this.reframe(input.band === "words" ? 0.01 : 0.8);
    else if (prev.phase !== input.phase) this.reframe(0.8);
  }
  /** 카메라가 지금 맞춘 solo 몫의 자리(retarget 때 적어 둠) · 지금 자리 — 다르면 매 프레임 따라간다(아래 placeAll 뒤). */
  private soloSig: string | null = null;
  private soloSigNow(): string | null {
    const solo = this.input.solo, f = solo && solo !== "center" && solo !== "none" ? this.friends.get(solo) : null;
    return f ? `${f.key}:${f.place.x}:${f.place.y}:${f.place.z}:${f.place.r}` : null;
  }
  /**
   * 자라는 은하의 답 수(15.1): 내 측정 = answered, 친구 흐름 = n을 가진 몫. 답이 늘면 알갱이가 닿는 0.42초 뒤 0.3초 동안 따라가고,
   * 줄면(뒤로) 바로 줄며 알갱이가 흩어진다. 화면이 바뀌거나 다시 열면 연출 없이 그 n으로(9.2).
   */
  private syncGrow(input: SceneInput, prev: SceneInput) {
    const gf = input.mode === "sky" ? input.friends.find(f => f.n !== undefined) : undefined;
    const key = input.mode === "self" ? "me" : gf?.key ?? "", target = input.mode === "self" ? input.answered : gf?.n ?? 0, G = this.grow;
    if (key !== G.key) { Object.assign(G, { key, shown: target, goal: target, target, queue: [], absorbs: [], moment: null, flash: 0, beat: 0 }); return; }
    if (target === G.target) return;
    const live = this.frames > 0 && (input.mode === "self" ? input.phase === "build" && prev.phase === "build" : input.band === "back");
    if (!live) { Object.assign(G, { shown: target, goal: target, target, queue: [] }); return; }
    if (target < G.target) { this.scatter(); G.queue.push({ at: this.t, n: target }); }
    else G.queue.push({ at: this.t + (this.reduce ? 0 : FLY_S), n: target });
    G.target = target;
  }
  /** 자라는 은하의 세계 자리 · 반지름. */
  private growAt(): { x: number; y: number; z: number; r: number } | null {
    const G = this.grow;
    if (G.key === "me") return this.me ? { x: 0, y: 0, z: 0, r: ME_RADIUS } : null;
    const f = this.friends.get(G.key);
    return f ? { ...this.drawPos(f), r: f.place.r } : null;
  }
  /** 자라는 은하의 모양 · 색(시드 + 답 색). */
  private growParams(): GalaxyParams {
    const G = this.grow, f = G.key && G.key !== "me" ? this.friends.get(G.key) : null;
    return f ? paramsOf(f) : paramsOf({ seed: this.meSeed ?? 1, palette: this.input.palette });
  }
  /**
   * 답 한 번의 빛 알갱이(9.2 · 19.3): 누른 보기 버튼(CSS px) → 자라는 은하, 곡선 + 꼬리 0.6초. 색 = 그 문항의 면 색(facet · side — 면마다 두 톤),
   * 「확실히」(strong)는 「조금」의 약 2배(수 · 크기 · 밝기 — GRAIN). gold = 15문항(핵으로), spark = 이 답으로 면 하나를 다 답함(18.1 — 면 색 불꽃 하나).
   * small = 지나간 문항의 답 바꾸기(19.2): 알갱이 하나만, 은하는 자라지 않는다. 닿으면 0.2초 맥동(흡수).
   * 품질 low는 절반 · 꼬리 없음, 동작 줄이기는 날지 않는다(밝기 · 입자 수만 0.2초). 돌려주는 값 = 닿을 때까지 ms(진동 시각, 날지 않으면 0).
   */
  emit(x: number, y: number, o: { strong: boolean; side?: "a" | "b" | null; facet?: number | null; gold?: boolean; spark?: boolean; small?: boolean }): number {
    const at = this.growAt();
    if (!at || this.reduce) return 0;
    const low = this.tier === "low", g = o.strong ? GRAIN.strong : GRAIN.weak, cam = this.camera.position;
    const n = o.small ? 1 : Math.round(g.n * (low ? 0.5 : 1));
    // 누른 점을 은하 깊이 면으로(화면 같은 자리).
    const v = new this.THREE.Vector3((x / this.W) * 2 - 1, -(y / this.H) * 2 + 1, 0.5).unproject(this.camera), d = v.sub(cam), k = (at.z - cam.z) / (d.z || -1e-6);
    const from = [cam.x + d.x * k, cam.y + d.y * k, at.z], p = this.growParams();
    const tone: readonly number[] | null = o.gold ? [0.9, 0.6, 0.2] : o.facet != null ? toneLin(o.facet, o.side ?? "a") : null;
    const span = Math.hypot(from[0] - at.x, from[1] - at.y), list = [];
    const pxPerWorld = this.shared.uPx.value / Math.max(0.05, cam.z - at.z);
    const tails = low || o.small ? [] : GRAIN.tail;
    for (let i = 0; i < n; i++) {
      const bend = (Math.random() - 0.5) * 0.7 * span, mx = (from[0] + at.x) / 2, my = (from[1] + at.y) / 2, nx = -(at.y - from[1]) / (span || 1), ny = (at.x - from[0]) / (span || 1);
      const c = tone ?? linOf([p.color, p.dust, p.accent ?? p.color][Math.floor(Math.random() * 3)]);
      const r = (Math.random() * 6 + 2) / pxPerWorld, size = g.size * (0.7 + Math.random() * 0.6), start = this.t + Math.random() * FLY_JITTER, dur = FLY_S + (Math.random() - 0.5) * FLY_JITTER;
      const one = { from: [from[0] + (Math.random() - 0.5) * r * 3, from[1] + (Math.random() - 0.5) * r * 3, from[2]], to: [at.x + (Math.random() - 0.5) * at.r * 0.06, at.y + (Math.random() - 0.5) * at.r * 0.06, at.z], ctrl: [mx + nx * bend, my + ny * bend, at.z], at: start, dur, size, col: c.map(x => x * g.gain) };
      list.push(one);
      // 꼬리(19.3): 같은 길을 조금 늦게 나는 작고 흐린 알갱이.
      for (const t of tails) list.push({ ...one, at: start + t.lag, size: size * t.size, col: c.map(x => x * g.gain * t.gain) });
    }
    if (o.spark && tone) {
      // 면 완료 불꽃(18.1): 알갱이보다 크고 밝은 한 점, 조금 더 크게 휘어 0.6초 — 핵에 닿으면 흡수(남는 별 없음).
      const bend = (Math.random() < 0.5 ? -1 : 1) * 0.45 * span, mx = (from[0] + at.x) / 2, my = (from[1] + at.y) / 2, nx = -(at.y - from[1]) / (span || 1), ny = (at.x - from[0]) / (span || 1);
      list.push({ from, to: [at.x, at.y, at.z], ctrl: [mx + nx * bend, my + ny * bend, at.z], at: this.t, dur: SPARK_S, size: SPARK_PX * (low ? 0.8 : 1), col: tone.map(c => c * 2.9) });
    }
    this.flyers.shoot(list);
    if (!o.small) this.absorb(this.t + FLY_S, o.strong ? 1 : 0.6);
    if (o.spark) this.absorb(this.t + SPARK_S, 0.8);
    return Math.round(FLY_S * 1000);
  }
  /** 흡수 맥동 예약(19.3 · 19.4): 앞 맥동과 0.34초 안이면 합친다(초당 3번 이하). */
  private absorb(at: number, k: number) {
    const G = this.grow, prev = G.absorbs[G.absorbs.length - 1];
    if (G.lastAbsorb >= 0 && at - G.lastAbsorb < GRAIN.absorbGap) { if (prev && prev.at === G.lastAbsorb) prev.k = Math.max(prev.k, k); return; }
    G.absorbs.push({ at, k }); G.lastAbsorb = at;
  }
  /** 뒤로 가기(9.2): 알갱이가 은하에서 빠져나와 흩어진다(0.3초). */
  private scatter() {
    const at = this.growAt();
    if (!at || this.reduce) return;
    const list = [], p = this.growParams(), cols = [p.color, p.dust, p.accent ?? p.color];
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, R = at.r * (1.1 + Math.random() * 0.9);
      list.push({ from: [at.x, at.y, at.z], to: [at.x + Math.cos(a) * R, at.y + Math.sin(a) * R, at.z], ctrl: [at.x + Math.cos(a + 0.4) * R * 0.5, at.y + Math.sin(a + 0.4) * R * 0.5, at.z], at: this.t, dur: SCATTER_S, size: 2.4, col: linOf(cols[i % 3]) });
    }
    this.flyers.shoot(list);
  }
  /** 둥근 섬광 한 번(19.4): 세기(HDR 선형) · 자리(세계, null = 화면 가운데). 동작 줄이기면 없다. */
  private flashOnce(v: number, at: { x: number; y: number; z: number; r: number } | null) {
    if (this.reduce) return;
    this.self.flash = Math.max(this.self.flash, 1); this.flashGain = v; this.flashPos = at;
  }
  private flashGain = 0;
  /**
   * 첫 문항 직전 빅뱅(19.3, 1.5초): 가운데에서 빛 알갱이가 사방으로 흩어지고(1~16에서 답할 때마다 다시 모인다) 둥근 섬광 한 번 · 빛 고리 하나.
   * 자라는 은하가 아직 없으면(화면 전환 중) 생길 때까지 최대 0.3초 기다린다. 동작 줄이기면 없음(0). 돌려주는 값 = 기다릴 ms.
   */
  bang(): number {
    if (this.reduce) return 0;
    this.bangAt = this.t;
    return BANG_MS;
  }
  private fireBang(at: { x: number; y: number; z: number; r: number }) {
    const R = at.r, p = this.growParams(), cols = [p.color, p.dust, p.accent ?? p.color], N = this.tier === "low" ? 90 : 180, list = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, dist = R * (0.5 + 2.1 * Math.pow(Math.random(), 0.7)), bend = (Math.random() - 0.5) * 0.5;
      const to = [at.x + Math.cos(a) * dist, at.y + Math.sin(a) * dist * 0.8, at.z + (Math.random() - 0.5) * R * 0.4];
      const ctrl = [at.x + Math.cos(a + bend) * dist * 0.45, at.y + Math.sin(a + bend) * dist * 0.36, at.z];
      const c = Math.random() < 0.45 ? [1.2, 1.15, 1.05] : linOf(cols[i % 3]).map(x => x * 2);
      list.push({ from: [at.x, at.y, at.z], to, ctrl, at: this.t + Math.random() * 0.12, dur: 0.9 + Math.random() * 0.5, size: 2 + Math.random() * 3.2, col: c });
    }
    this.flyers.shoot(list);
    this.flashOnce(FLASH.bang, at);
    this.rings.add({ at: [at.x, at.y, at.z], start: this.t, dur: 1.2, r0: 0.05 * R, r1: 2.2 * R, width: 0.04 * R, col: [1.3, 1.25, 1.2] });
  }
  /** 큰 순간을 연다(19.3 표): 성운 피어남 · 첫 별 점화(둥근 섬광 + 고리) · 별 무리 맥동 · 은하 반 바퀴 · 거대 은하(섬광 + 큰 고리). */
  private moment(kind: Moment, to: number) {
    const G = this.grow, at = this.growAt();
    G.moment = { kind, start: this.t, from: G.shown, to };
    if (this.reduce || !at) return;
    const R = at.r, P = [at.x, at.y, at.z];
    this.burst(at);
    if (kind === "nebula") { const c = linOf(this.growParams().dust); this.rings.add({ at: P, start: this.t, dur: 1.2, r0: 0.1 * R, r1: 1.3 * R, width: 0.14 * R, col: c.map(x => x * 1.2) }); }
    if (kind === "ignite") { this.flashOnce(FLASH.ignite, { ...at, r: R * 0.5 }); this.rings.add({ at: P, start: this.t, dur: 0.9, r0: 0.05 * R, r1: 1.4 * R, width: 0.03 * R, col: [1.3, 1.25, 1.2] }); }
    if (kind === "final") { this.flashOnce(FLASH.final, at); this.rings.add({ at: P, start: this.t, dur: 1.4, r0: 0.2 * R, r1: 2.4 * R, width: 0.05 * R, col: [1.1, 1.0, 0.95] }); }
  }
  /** 단계 전환 터짐(R6 21.2 g): 가운데에서 빛 알갱이가 짧게 터져 나가고(0.5~0.8초) 작은 섬광 — 그 뒤 모양이 바뀐다(MORPH_S). */
  private burst(at: { x: number; y: number; z: number; r: number }) {
    const R = at.r, p = this.growParams(), cols = [p.color, p.dust, p.accent ?? p.color], N = this.tier === "low" ? 40 : 80, list = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, dist = R * (0.5 + 1.1 * Math.pow(Math.random(), 0.7)), bend = (Math.random() - 0.5) * 0.4;
      const c = Math.random() < 0.4 ? [1.2, 1.15, 1.05] : linOf(cols[i % 3]).map(x => x * 1.8);
      list.push({ from: [at.x, at.y, at.z], to: [at.x + Math.cos(a) * dist, at.y + Math.sin(a) * dist * 0.85, at.z], ctrl: [at.x + Math.cos(a + bend) * dist * 0.45, at.y + Math.sin(a + bend) * dist * 0.38, at.z], at: this.t + Math.random() * 0.06, dur: 0.5 + Math.random() * 0.3, size: 1.6 + Math.random() * 2.2, col: c });
    }
    this.flyers.shoot(list);
    this.flashOnce(FLASH.ignite * 0.7, { ...at, r: R * 0.6 });
  }
  /** 단어 3개를 다 골랐을 때 별이 한 번 맥동(9.4). */
  beat() { this.grow.beat = this.t; }
  /** 글자 · 버튼 금지 구역(7.4, 캔버스 기준 CSS px). 밝기 상위 5% 별과 장식 십자를 24px 넓힌 범위에서 지운다. */
  setAvoid(rects: readonly AvoidRect[]) {
    this.avoid = rects.slice(0, 4);
    if (this.fieldReady) this.field.setAvoid(this.avoid, this.W, this.H);
  }
  private buildMe() {
    if (this.meSeed === null) return;
    const p = paramsOf({ seed: this.meSeed, palette: this.input.palette });
    // 15문항 층은 늘 만들어 두고 밝기만 바꾼다(9.3: 답마다 핵이 밝아짐 — 15번째에 다시 만들지 않게).
    this.me = new GalaxyMesh(this.THREE, this.shared, p, { count: TIERS[this.tier].me, n: this.input.mode === "self" ? this.grow.shown : 85, halo: true, rich: true });
    this.me.root.scale.setScalar(ME_RADIUS); this.me.u.uStar.value = STAR * ME_RADIUS;
    this.scene.add(this.me.root);
  }
  private fitKey = "";
  private fit = { size: 0.42, coreY: 0.42, min: 1 };
  /**
   * 하늘 틀(19.6 같은 구도): 내 은하와 친구 몫 전부가 하늘 영역(SKY_AREA) 안에 여백 8%로 다 보이는 가장 큰 배율(layout.ts skyFrame — 공유 카드 · 친구 화면 ·
   * 미리보기 · 2D와 같은 함수). 친구가 많을수록 멀리서 본다. 크기는 지금 등급과 자리 크기 중 큰 것으로 잰다. 배치나 화면 크기가 바뀔 때만 다시 고른다.
   * R6(21.10): 처음 화면은 내 은하 지름 ≥ 화면 폭 SKY_MIN_D(22%) — 다 담지 못하면 바깥 친구 몇 명은 화면 밖, 핀치로 모두 담는 배율(min)까지 넓혀 본다.
   */
  private skyFit() {
    const key = `${this.layoutKey}|${this.W}x${this.H}`;
    if (key === this.fitKey) return this.fit;
    const fr = skyFrame([...this.friends.values()].map(f => ({ x: f.p0.x, y: f.p0.y, r: Math.max(f.lay.r, f.lay.slot.r) })), this.W, this.H, { ...SKY_AREA, minD: SKY_MIN_D });
    this.fitKey = key; this.fit = { size: (fr.s * 2 * ME_RADIUS) / this.unit, coreY: fr.coreY, min: Math.min(1, fr.all / fr.s) };
    return this.fit;
  }
  /** 하늘 기본 카메라: 내 은하 면 1단위 = s0 CSS px, 카메라 거리 Dc, 카메라 높이 camY. */
  private skyCam() {
    const fit = this.skyFit(), s0 = (this.unit * fit.size) / 2 / ME_RADIUS, Dc = this.H / (2 * TAN) / s0;
    return { s0, Dc, camY: -((0.5 - fit.coreY) * this.H) / s0 };
  }
  /** 친구 은하 세계 자리: 기본 카메라에서 화면 자리(p0)를 지나는 시선 위 깊이 z, 반지름은 원근만큼 키운다(기본 틀 화면 지름 = 배치 값, 최소 14px). */
  private placeAll() {
    const { s0, Dc, camY } = this.skyCam();
    for (const f of this.friends.values()) {
      const z = f.size.z, k = (Dc - z) / Dc;
      f.place.x = f.p0.x * k; f.place.y = camY + (f.p0.y - camY) * k; f.place.z = z; f.place.r = Math.max(f.size.r, C_MIN_PX / 2 / s0) * k; f.place.group = f.lay.group;
    }
  }
  private layoutKey = "";
  private layout: ReturnType<typeof skyLayout> | null = null;
  private syncFriends(input: SceneInput) {
    const list = input.friends.slice(0, SKY_DRAW_MAX), owner = input.center?.seed ?? 0;
    // 배치는 자리 · 크기에 영향을 주는 값(주인 · 순서 · 시드 · 무리 · 싱크로율 · 답한 개수 · 단계 — R8 23.3 34 배율)이 바뀔 때만 다시 계산한다(100개면 감속 폰에서 수십 ms).
    const key = `${owner}|${list.map(g => `${g.key}:${g.seed}:${g.group ?? ""}:${g.agree ?? ""}:${g.answered ?? ""}:${g.rank ?? ""}:${g.stage}`).join(",")}`;
    if (key !== this.layoutKey || !this.layout) { this.layout = skyLayout(owner, list); this.layoutKey = key; }
    const layout = this.layout, seen = new Set<string>();
    list.forEach((g, i) => {
      const lay = layout.friends[i]; seen.add(g.key);
      let f = this.friends.get(g.key);
      if (!f) {
        f = { ...g, lay, p0: { x: lay.x, y: lay.y }, size: { r: lay.r, z: lay.z, fr: lay.r, fz: lay.z, tr: lay.r, tz: lay.z, at: -1 }, place: { x: 0, y: 0, z: lay.z, r: lay.r, group: lay.group },
          crosses: [], crossKey: "", appearAt: -1, shown: 0, real: null, realK: 0, arrive: null, grow: 1, dim: 1, alpha: 0, n: nOf(g), shake: -1 };
        this.friends.set(g.key, f);
      } else {
        // 순위(등급)가 바뀌면 크기 · 깊이만 0.6초 동안 — 화면 자리(p0)는 그대로.
        if (Math.abs(lay.r - f.size.tr) > 1e-6 || Math.abs(lay.z - f.size.tz) > 1e-6) Object.assign(f.size, { fr: f.size.r, fz: f.size.z, tr: lay.r, tz: lay.z, at: this.t });
        f.lay = lay;
      }
      Object.assign(f, g);
      // 구운 그림은 끝낸 단계(× 17)로 — 자라는 몫은 진짜 입자가 n을 따라간다(답마다 다시 굽지 않게). 답 색이 바뀌면 옛 그림을 둔 채 다시 굽는다.
      this.impostors.set(g.key, g.seed, stageN(g.stage), f.place, f.place.r, g.palette ?? null);
      f.real?.recolor(paramsOf(g));
    });
    for (const [k, f] of this.friends) if (!seen.has(k)) { f.real?.dispose(); this.impostors.remove(k); this.friends.delete(k); }
    this.fitKey = "";
    this.placeAll();
    // 굽는 순서: 내 은하에서 가까운 것부터(나타나는 순서와 같다).
    this.order = [...this.friends.values()].sort((a, b) => Math.hypot(a.p0.x, a.p0.y) - Math.hypot(b.p0.x, b.p0.y)).map(f => f.key);
  }

  // ---------- 카메라 ----------
  private get unit() { return Math.min(this.W, this.H); }
  /** 지금 상태의 카메라 목표: 세계 점(x, y, z)이 화면 (가운데, coreY)에 크기 s(CSS px / 세계 단위)로. */
  private targetFrame(): { x: number; y: number; z: number; s: number; coreY: number } {
    const I = this.input, words = I.band === "words" ? BAND.words : null, back = I.band === "back" ? BAND.back : null;
    // 띠 안 크기 배율 · 세로 자리(단어 = 위 20% 가운데, 친구 배경 = 50%). 띠가 아니면 1 · 상태별 자리.
    const k = words ? words.scale : back ? back.scale : 1, bandY = words ? (words.top + words.bottom) / 2 : back ? back.y : null;
    if (I.mode === "self" || !I.center) {
      // 내 측정(15.3): 만들어지는 은하는 화면 가운데 배경(반지름 = 짧은 변의 0.3) — 큰 순간에만 살짝 다가간다. 탄생은 다가갔다가 돌아온다(9.2).
      const born = I.phase === "home" ? 1 : this.self.born, env = this.momentEnv();
      const px = this.unit * (I.phase === "home" ? 0.27 : I.phase === "birth" ? BUILD_R + 0.12 * Math.sin(Math.PI * born) : BUILD_R * (1 + 0.06 * env));
      return { x: 0, y: 0, z: 0, s: (px * k) / ME_RADIUS, coreY: bandY ?? coreYOf(I.phase) };
    }
    if (this.embedAnim && !this.embedAnim.hit) {
      // 날아가는 동안(R6 21.3): 카메라가 내 몫을 따라간다 — 주인 하늘 틀(1.35배 가까이)에서 몫 쪽으로 60% 옮긴 자리, 박히면 하늘 전체로 물러난다.
      const r = this.resultFrame(), e = this.embedAnim, f = e.cut && e.fly ? this.friends.get(e.key) : null;
      if (!f) return { ...r, s: r.s * 1.35 };
      const p = this.drawPos(f);
      return { ...r, x: r.x + (p.x - r.x) * 0.6, y: r.y + (p.y - r.y) * 0.6, z: r.z + (p.z - r.z) * 0.3, s: r.s * 1.35 };
    }
    const solo = I.solo, f = solo && solo !== "center" ? this.friends.get(solo) : null;
    if (f) return { x: f.place.x, y: f.place.y, z: f.place.z, s: (this.unit * 0.27 * k) / f.place.r, coreY: bandY ?? 0.42 };
    if (I.band === "result" || this.embedAnim) return this.resultFrame();
    if (solo === "center" || solo === "none") return { x: 0, y: 0, z: 0, s: (this.unit * 0.27 * k) / ME_RADIUS, coreY: bandY ?? 0.42 };
    const focus = this.focusKey ? (this.focusKey === "me" ? null : this.friends.get(this.focusKey)) : null;
    if (this.focusKey === "me") return { x: 0, y: 0, z: 0, s: (this.unit * 0.21 * 2.2) / ME_RADIUS, coreY: 0.44 };
    // 기록 맨 위 내 은하 띠(8.3): 하늘을 열 때처럼 내 은하로 다가가, 지름 = 짧은 변의 STRIP_SIZE로 화면 위 띠(높이 STRIP_PX) 가운데에.
    if (this.focusKey === STRIP) return { x: 0, y: 0, z: 0, s: (this.unit * STRIP_SIZE) / (2 * ME_RADIUS), coreY: STRIP_PX / 2 / this.H };
    // 은하 탭(7.6): 그 은하 지름(1단계는 십자 끝에서 끝)이 짧은 변의 50%(1단계 45%)가 되게.
    if (focus) return { x: focus.place.x, y: focus.place.y, z: focus.place.z, s: (this.unit * (focus.stage <= 1 ? FOCUS_STAR : FOCUS)) / (2 * focus.place.r), coreY: 0.4 };
    // 하늘 기본(19.6): 모두 담는 틀 × 두 손가락 확대(zoom, 집은 점이 손가락 사이에 머문다 — pan).
    const fit = this.skyFit();
    return { x: this.pan.x, y: this.pan.y, z: 0, s: ((this.unit * fit.size) / 2 / ME_RADIUS) * this.zoom, coreY: fit.coreY };
  }
  /**
   * 친구 결과(15.2): 주인 하늘을 화면 가운데에(주인 은하 = 가로 가운데 · 세로 50%). 내 은하(빛번짐 둘레 1.3배) + 친구 은하 전부(1.15배)가 실제 원근으로
   * 화면 안(여백 6%)에 드는 가장 큰 배율 — 글자 블록은 표면색 바탕으로 그 위에 겹친다. 친구가 없으면 하늘 기본 크기(짧은 변 45%)를 넘지 않는다.
   */
  private resultFrame() {
    const b = BAND.result, P = this.H / (2 * TAN), m = b.margin, coreY = b.y;
    const items = [{ x: 0, y: 0, z: 0, r: ME_RADIUS * 1.3 }, ...[...this.friends.values()].map(f => ({ x: f.place.x, y: f.place.y, z: f.place.z, r: f.place.r * 1.15 }))];
    const fits = (sc: number) => {
      const camZ = P / sc, camY = -((0.5 - coreY) * this.H) / sc;
      for (const it of items) {
        const k = P / Math.max(0.05, camZ - it.z), sx = this.W / 2 + it.x * k, sy = this.H / 2 - (it.y - camY) * k, r = it.r * k;
        if (camZ <= it.z || sx - r < this.W * m || sx + r > this.W * (1 - m) || sy - r < this.H * m || sy + r > this.H * (1 - m)) return false;
      }
      return true;
    };
    let lo = 1, hi = (this.unit * 0.45) / 2 / ME_RADIUS;
    if (fits(hi)) lo = hi; else for (let i = 0; i < 32; i++) { const mid = Math.sqrt(lo * hi); if (fits(mid)) lo = mid; else hi = mid; }
    return { x: 0, y: 0, z: 0, s: lo, coreY };
  }
  /** 큰 순간 밝기 곡선(0~1): 0.12초 올라가 머물다 마지막 0.35초에 내려온다(15.3: 1.2초 동안 1.0). */
  private momentEnv() {
    const mo = this.grow.moment; if (!mo) return 0;
    const u = (this.t - mo.start) / MOMENT_S;
    return u < 0 || u > 1 ? 0 : Math.min(1, u / 0.1, (1 - u) / 0.3);
  }
  /** 띠 은하 밝기: 단어(11.8) = 띠가 시작되고 0.8초 뒤 0.5초 동안 0 → 0.35, 친구 배경(13.5) = 0.5초 동안 1 → 0.35. 띠가 아니면 1. */
  private bandAlpha() {
    const b = this.input.band, since = this.t - this.bandAt;
    if (b === "words") { const w = BAND.words; return w.alpha * clamp01((since - w.delay) / w.fade); }
    // 큰 순간에는 배경 별도 1.2초 동안 밝게(15.3과 같은 규칙 — 보상이 보여야 한다).
    if (b === "back") { const w = BAND.back, base = 1 + (w.alpha - 1) * clamp01(since / w.fade); return base + (1 - base) * this.momentEnv(); }
    return 1;
  }
  /** 카메라 · 떠다님만 멈추는 조건(동작 줄이기 · low). 답 보상 · 큰 순간 · 박히기는 low에서도 한다(9.5 — low는 알갱이 절반 · 블룸 없음), 동작 줄이기만 뺀다. */
  private get still() { return this.reduce || !TIERS[this.tier].motion; }
  /** 스프링 목표만 바꾼다(이어지는 따라가기 — 동작 줄이기 · low는 바로 그 자리). */
  private retarget(seconds: number) {
    const f = this.targetFrame(), c = this.cam;
    this.soloSig = this.soloSigNow();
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
    this.openedAt = this.t; this.zoom = 1; this.pan = { x: 0, y: 0 };
    let i = 0;
    for (const key of this.order) { const f = this.friends.get(key)!; f.appearAt = this.t + 0.5 + (i++ / Math.max(1, this.order.length)) * 0.9; f.shown = 0; }
    const f = this.targetFrame(), c = this.cam;
    if (this.still) { this.fade.k = 0; this.fade.dir = 1; this.retarget(0.01); return; }
    c.x.jump(f.x); c.y.jump(f.y); c.z.jump(f.z); c.coreY.jump(f.coreY); c.s.jump(Math.log(f.s / 7)); c.s.to(Math.log(f.s), 1.6);
  }
  focus(key: string | null, ms = 800) { this.focusKey = key; this.reframe(ms / 1000); }
  /** 마지막 방문 뒤 온 은하(15.4 짧게 1.2초): 0.3초 간격 · 최대 5개만 — 화면 밖에서 0.6초 날아와 박히며 섬광 · 고리 1개, 0.6초 동안 자란다. 누가 보냈는지는 없다. */
  arrive(keys: readonly string[]) {
    if (this.reduce) return;
    keys.slice(-5).forEach((key, i) => {
      const f = this.friends.get(key); if (!f) return;
      const a = ((f.seed % 360) * Math.PI) / 180, R = 26;
      f.arrive = { start: this.t + 0.8 + i * 0.3, from: new this.THREE.Vector3(f.place.x + Math.cos(a) * R, f.place.y + Math.sin(a) * R, f.place.z + 6) }; f.grow = 0;
    });
  }
  /**
   * 날아가 박히기(15.4): ① 내 몫이 0.3초 번쩍임 → ② 곡선으로 주인 하늘 제자리로 날아감(0.9초, 빛 꼬리 — 카메라가 따라가며 주인 하늘이 가운데 펼쳐짐)
   * → ③ 박히며 섬광 + 고리 1개(0.4초), 이웃 별이 살짝 흔들림 → ④ 카메라가 0.8초 동안 물러나 하늘 전체 → onText(결과 글자).
   * R6(21.3): 「여기 있어요」 고리 · 글은 없앴다 — 날아가는 동안 카메라가 몫을 따라가고, 박힌 자리에는 짧은 빛(③)만 남는다.
   * fly = false(2라운드부터): 이미 제자리라 ③부터 — 박힌 자리에서 물러나며 커진 모습을 보인다. 탭하면 끝으로(skipEmbed).
   */
  embed(key: string, o: { fly: boolean; onText: () => void }) {
    const f = this.friends.get(key);
    this.input = { ...this.input, solo: null, band: "result", keepSky: false };
    if (!f || this.reduce) { this.embedAnim = null; this.reframe(0.3); o.onText(); return; }
    // 날아가는 출발점 S · 곡선 조절점 C는 0.3초 번쩍임 끝(컷)에 주인 하늘 카메라 기준으로 정한다(update) — 그 전까지는 제자리에서 번쩍인다.
    const P = new this.THREE.Vector3(f.place.x, f.place.y, f.place.z), impact = this.t + (o.fly ? 1.2 : 0.15);
    this.embedAnim = { key, start: this.t, fly: o.fly, impact, textAt: impact + (o.fly ? 1.4 : 1.2), onText: o.onText, S: P.clone(), C: P.clone(), r0k: 0.4, hit: false, cut: !o.fly };
    if (o.fly) this.grow.flash = this.t;
    for (const k of this.order) { const g = this.friends.get(k)!; if (k !== key) { g.appearAt = this.t + (o.fly ? 0.35 : 0) + Math.random() * 0.5; g.shown = 0; } }
    if (!o.fly) this.reframe(0.8);
  }
  /** 박히기 연출을 끝으로(탭). */
  skipEmbed() {
    const e = this.embedAnim; if (!e) return;
    this.embedAnim = null; this.rings.clear(); this.retarget(0.01); for (const sp of Object.values(this.cam)) sp.jump(sp.target);
    for (const f of this.friends.values()) { f.appearAt = Math.min(f.appearAt, this.t - 1); }
    e.onText?.();
  }
  /** 박히는 동안 그 몫의 그리는 자리(곡선 위) · 이웃 흔들림을 더한 세계 자리. */
  private drawPos(f: Friend): { x: number; y: number; z: number } {
    const e = this.embedAnim, p = { x: f.place.x, y: f.place.y, z: f.place.z };
    if (e && e.key === f.key && e.fly && !e.hit) {
      const u = easeInOut(clamp01((this.t - (e.impact - 0.9)) / 0.9)), a = 1 - u, P = f.place;
      p.x = a * a * e.S.x + 2 * a * u * e.C.x + u * u * P.x; p.y = a * a * e.S.y + 2 * a * u * e.C.y + u * u * P.y; p.z = a * a * e.S.z + 2 * a * u * e.C.z + u * u * P.z;
    }
    if (f.shake >= 0 && !this.reduce) { const u = (this.t - f.shake) / 0.5; if (u >= 0 && u < 1) { const amp = 0.05 * f.place.r * (1 - u); p.x += Math.sin(u * 40) * amp; p.y += Math.cos(u * 33) * amp; } }
    return p;
  }
  pulse(strong: boolean) { this.self.pulse = Math.max(this.self.pulse, strong ? 1 : 0.55); }
  unpulse() { this.self.pulse = -0.6; }
  /** 탄생(85 → 단어 다음): 은하는 이미 다 자랐으므로 카메라가 다가갔다 돌아오고 빛번짐 · 고리가 한 번(첫 번째 3.6초, 다음부터 1.4초). */
  birth(short: boolean, onDone: () => void) {
    if (this.reduce) { this.self.born = 1; onDone(); return; }
    this.self.birthStart = this.t; this.self.birthDur = short ? 1.4 : 3.6; this.self.onBorn = onDone; this.self.born = 0.0001;
    this.rings.add({ at: [0, 0, 0], start: this.t + 0.3, dur: short ? 1.0 : 1.8, r0: 0.3 * ME_RADIUS, r1: 2.2 * ME_RADIUS, width: 0.04 * ME_RADIUS, col: [1, 0.95, 0.9] });
  }
  skip() { const k = this.self; if (k.onBorn) { k.born = 1; k.birthStart = 0; const f = k.onBorn; k.onBorn = null; f(); } }
  /** 그 은하의 화면 자리(CSS px) · 반지름(px). */
  where(key: string): { x: number; y: number; r: number } | null {
    const f = this.friends.get(key); if (!f) return null;
    const p = this.drawPos(f), [x, y] = this.project(new this.THREE.Vector3(p.x, p.y, p.z)), r = f.place.r * (this.shared.uPx.value / Math.max(0.05, this.camera.position.z - p.z));
    return { x, y, r };
  }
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
    if (this.fieldReady) this.field.setAvoid(this.avoid, W, H);
    this.retarget(0.01); for (const s of Object.values(this.cam)) s.jump(s.target);
  };
  /** 품질 등급이 정해지고 바뀐 차례(검사 · 기기 진단 21.1): 장면 시각(초) · 등급 · 까닭. */
  readonly tierLog: { t: number; to: Tier; why: string }[] = [];
  private applyTier(t: Tier, why = "") {
    if (t === this.tier) return;
    this.tierLog.push({ t: +this.t.toFixed(2), to: t, why });
    this.tier = t; const spec = TIERS[t];
    const dpr = Math.min(devicePixelRatio || 1, spec.dpr);
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(this.W, this.H, false); this.post.setSize(this.W, this.H, dpr); this.shared.uDpr.value = dpr;
    this.post.setBloom(spec.bloom, this.W * dpr, this.H * dpr);
    this.me?.limit(spec.me);
    for (const f of this.friends.values()) f.real?.limit(spec.near);
    this.shared.uMotion.value = this.reduce || !spec.motion ? 0 : 1;
    this.onTier?.(t);
  }
  /** 실기기 측정(7.8, ?fps=1): 최근 1초 프레임 시각. */
  private times: number[] = [];
  private readonly frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    // 설정 · 프로필 · 서재 · 오류(9.1): 0.6초 뒤 그리기를 멈추고 마지막 프레임을 둔다(배터리).
    if (this.input.freeze && this.warmed) { if (this.freezeAt < 0) this.freezeAt = now; else if (now - this.freezeAt > 600) { this.last = now; return; } }
    const dtMs = now - this.last, dt = Math.min(0.05, dtMs / 1000); this.last = now; this.t += dt; this.frames++;
    this.fps = this.fps * 0.95 + (1000 / Math.max(1, dtMs)) * 0.05;
    this.times.push(now); while (this.times.length > 2 && now - this.times[0] > 1000) this.times.shift();
    const settled = this.probe.push(dtMs);
    if (settled !== null) this.applyTier(settleTier(this.tier, settled), `start 2s avg ${settled.toFixed(1)}ms`);
    else if (this.frames > 150 && this.monitor.push(dtMs) && this.tier !== "low") this.applyTier(lower(this.tier), `3s avg < ${SLOW_FPS}fps (fps≈${Math.round(this.fps)})`);
    this.shared.uTime.value = this.t;
    const t0 = performance.now(), until = t0 + BAKE_MS;
    this.update(dt, until);
    const t1 = performance.now();
    if (this.warmed) this.post.render(dt);
    // 측정용(?probe): 이 프레임 안에서 오래 걸린 일(장면 갱신 · 그리기) — 긴 프레임이 장면 밖(React · 스크립트)인지 가르기.
    const t2 = performance.now();
    if (t2 - t0 > 12 && this.slow.length < 40) this.slow.push({ at: Math.round(now), gap: Math.round(dtMs), update: Math.round(t1 - t0), render: Math.round(t2 - t1) });
  };
  /** 친구 1단계 별 가장 작은 화면 지름(px, 내 은하 지름 D 기준) — 장식 십자 상한(7.4)의 기준. */
  private minStarPx(D: number, minPx = C_MIN_PX, k = 1) {
    const n = this.friends.size;
    return n <= SMALL_SKY ? TIER_SIZE.S[0] * D * k : Math.max(TIER_SIZE.C[0] * D * k, minPx);
  }
  private update(dt: number, until: number) {
    const I = this.input, k = this.self, c = this.cam, G = this.grow;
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
    k.halo += ((I.center?.halo ? 1 : I.mode === "self" ? I.coreGlow ?? 0 : 0) - k.halo) * Math.min(1, dt / 0.4);
    k.dim += ((I.dim ? 0.55 : 1) - k.dim) * Math.min(1, dt / 0.3);
    k.field += ((I.mode === "self" && I.phase === "dark" ? 0.25 : 1) - k.field) * Math.min(1, dt / 0.8);
    if (k.onBorn && k.birthStart) {
      k.born = Math.min(1, (this.t - k.birthStart) / k.birthDur);
      if (k.born >= 1) { const f = k.onBorn; k.onBorn = null; k.birthStart = 0; f(); }
    }
    // 빅뱅 대기(19.3): 자라는 은하가 생기면(최대 0.3초) 그 자리에서, 아니면 지금 보는 점에서.
    if (this.bangAt >= 0) {
      const at = this.growAt();
      if (at || this.t - this.bangAt > 0.3) {
        this.bangAt = -1;
        // 친구 흐름(19.3 · 19.5): 관계 고르기(먼 별만)에서 내 몫 자리로 카메라를 바로 옮긴 뒤 터뜨린다 — 옮기는 중에 터지면 빅뱅이 화면 구석에 생긴다.
        if (at && I.mode === "sky") { this.retarget(0.01); for (const sp of Object.values(c)) sp.jump(sp.target); }
        this.fireBang(at ?? { x: c.x.x, y: c.y.x, z: c.z.x, r: ME_RADIUS });
      }
    }
    // 자라는 은하(15.1): 알갱이가 닿으면 목표 n으로, 보이는 n은 0.3초(동작 줄이기 0.2초) 동안 따라간다. 사다리 칸을 한 걸음에 넘으면 큰 순간.
    while (G.queue.length && G.queue[0].at <= this.t) {
      const q = G.queue.shift()!, before = G.goal;
      G.goal = q.n;
      if (q.n > before && q.n - before <= 2) for (const step of LADDER) if (before < step.at && q.n >= step.at) this.moment(step.moment, step.at);
    }
    const sp = (dt / (this.reduce ? 0.2 : 0.3)) * Math.max(1, Math.abs(G.goal - G.shown));
    const cross = G.moment && !this.reduce && G.goal >= G.moment.to && G.shown < G.moment.to ? G.moment : null;
    // 단계를 넘는 답(R6): 터짐(0.2초) 동안 그 단계 직전에 머물다가 0.9초 동안 마지막 칸을 지나며 모양이 바뀐다 — 보통 답은 0.3초.
    if (cross) G.shown = Math.max(G.shown, cross.from + (cross.to - cross.from) * easeInOut(clamp01((this.t - cross.start - BURST_S) / MORPH_S)));
    else G.shown = G.shown < G.goal ? Math.min(G.goal, G.shown + sp) : Math.max(G.goal, G.shown - sp);
    const mo = G.moment, mu = mo ? clamp01((this.t - mo.start) / MOMENT_MS[mo.kind]) : 1, sinU = Math.sin(Math.PI * mu);
    let boost = 0, mPulse = 0, glowK = 1, spin = G.spin;
    if (mo) {
      // 19.3 표: 17 성운이 피어남(빛무리) · 34 첫 별 점화(핵이 번쩍 — 십자는 growthCross) · 51 별들이 한 무리로(맥동) · 68 은하 탄생(반 바퀴) · 85 거대 은하.
      if (mo.kind === "nebula") { boost = 0.8 * sinU; glowK = 1 + 2.0 * sinU; }
      else if (mo.kind === "ignite") boost = 1.4 * (1 - mu) ** 2;
      else if (mo.kind === "cluster") { mPulse = 2.2 * sinU; boost = 0.5 * sinU; }
      else if (mo.kind === "arms") { spin += Math.PI * easeInOut(mu); boost = 0.3 * sinU; glowK = 1 + 0.6 * sinU; }
      else { boost = (1 - mu) ** 1.5; glowK = 1 + 2.5 * (1 - mu); }
      if (this.t - mo.start >= Math.max(MOMENT_S, MOMENT_MS[mo.kind])) { if (mo.kind === "arms") G.spin += Math.PI; G.moment = null; }
    }
    // 흡수(19.3): 알갱이가 닿는 순간 0.2초 크게 맥동(「확실히」 1 · 「조금」 0.6) · 보내기 번쩍임(0.3초, 15.4) · 단어 3개 맥동(9.4).
    G.absorbs = G.absorbs.filter(a => this.t < a.at + GRAIN.absorbS);
    for (const a of G.absorbs) if (this.t >= a.at) { const w = Math.sin((Math.PI * (this.t - a.at)) / GRAIN.absorbS) * a.k; boost = Math.max(boost, 0.55 * w); mPulse = Math.max(mPulse, 2.0 * w); }
    if (G.flash > 0) { const u = (this.t - G.flash) / 0.3; if (u >= 0 && u < 1) boost = Math.max(boost, 1.2 * Math.sin(Math.PI * u)); }
    if (G.beat > 0) { const u = (this.t - G.beat) / 0.5; if (u >= 0 && u < 1) { mPulse = Math.max(mPulse, 1.6 * Math.sin(Math.PI * u)); boost = Math.max(boost, 0.4 * Math.sin(Math.PI * u)); } }
    if (this.reduce) { mPulse = 0; spin = G.spin; }
    // 날아가 박히기(15.4) 차례.
    const E = this.embedAnim;
    if (E) {
      const f = this.friends.get(E.key);
      // 컷(0.3초 번쩍임 끝): 카메라를 주인 하늘(가까이 1.35배)로 바로 옮기고 — 번쩍임이 컷을 가린다 — 내 몫은 화면 가운데 앞에서 제자리로 0.9초 곡선으로 난다.
      if (!E.cut && this.t >= E.start + 0.3) {
        E.cut = true; this.retarget(0.01); for (const sp of Object.values(this.cam)) sp.jump(sp.target);
        if (f) {
          const fr = this.targetFrame(), D = this.H / (2 * TAN) / fr.s, cx = fr.x, cy = fr.y - ((0.5 - fr.coreY) * this.H) / fr.s, cz = fr.z + D;
          const side = f.seed % 2 ? 1 : -1, near = f.place.z + 0.7 * (cz - f.place.z);
          E.S.set(cx, cy, near);
          E.C.set((cx + f.place.x) / 2 + side * 0.3 * (cz - near) * TAN, (cy + f.place.y) / 2 + 0.25 * (cz - near) * TAN, (near + f.place.z) / 2);
        }
        this.flashOnce(FLASH.cut, null);
      }
      if (E.cut && !E.hit && E.fly) this.retarget(0.25);
      if (!E.hit && this.t >= E.impact) {
        E.hit = true;
        if (f) {
          const rf = this.resultFrame(), P = this.H / (2 * TAN), kz = P / Math.max(0.05, P / rf.s - f.place.z), r = f.place.r, at = [f.place.x, f.place.y, f.place.z];
          this.rings.add({ at, start: this.t, dur: 0.4, r0: 0.3 * r, r1: Math.max(2.2 * r, 34 / kz), width: Math.max(0.1 * r, 2.5 / kz), col: [1.4, 1.35, 1.3] });
          for (const g of this.friends.values()) if (g.key !== f.key && Math.hypot(g.place.x - f.place.x, g.place.y - f.place.y) < 6 * Math.max(f.place.r, g.place.r)) g.shake = this.t;
          G.flash = this.t - 0.15; this.flashOnce(FLASH.cut * 0.4, { x: f.place.x, y: f.place.y, z: f.place.z, r: f.place.r * 2 });
        }
        this.reframe(0.8);
      }
      if (this.t >= E.textAt && E.onText) { const go = E.onText; E.onText = null; go(); }
      if (this.t >= E.impact + 2.8) this.embedAnim = null;
    }
    if (I.mode === "self" && (I.phase === "build" || I.phase === "birth" || I.phase === "light")) this.retarget(0.5);
    for (const s of Object.values(c)) s.step(dt);
    this.placeCamera(this.camera, this.W, this.H, { x: c.x.x, y: c.y.x, z: c.z.x, s: Math.exp(c.s.x), coreY: c.coreY.x });
    // 떠다님(9.1): 보는 점을 중심으로 카메라가 천천히 돈다(가장 빠를 때 초당 0.4°) — 깊이가 다른 은하 · 별이 서로 어긋나 보인다(시차).
    if (I.drift && !this.still) {
      const A = (5.7 * Math.PI) / 180, w = (2 * Math.PI) / 90, th = A * Math.sin(w * this.t), ph = A * 0.45 * Math.sin(w * 0.7 * this.t + 1);
      const cam = this.camera, D = cam.position.z - c.z.x, L = new this.THREE.Vector3(cam.position.x, cam.position.y, c.z.x);
      cam.position.set(L.x + D * Math.sin(th) * Math.cos(ph), L.y - D * Math.sin(ph), L.z + D * Math.cos(th) * Math.cos(ph)); cam.lookAt(L);
    }
    // 기울기 시차: 카메라만 살짝 옮긴다(보는 방향은 그대로) — 가까운 별 · 은하 · 먼 하늘이 층마다 다르게 밀린다.
    this.tilt.x += (this.tilt.tx - this.tilt.x) * Math.min(1, dt / 0.25); this.tilt.y += (this.tilt.ty - this.tilt.y) * Math.min(1, dt / 0.25);
    if (TIERS[this.tier].motion && (this.tilt.x || this.tilt.y)) { const k = 18 / Math.exp(c.s.x); this.camera.position.x += this.tilt.x * k; this.camera.position.y += this.tilt.y * k; }
    if (this.fieldReady) { this.field.follow(this.camera, this.W / this.H); this.field.setAlpha(this.fieldOff ? 0 : k.field); }
    const sky = I.mode === "sky", dimStep = (dt * (1 - DIM)) / DIM_S, dimTo = (v: number, to: number) => v + Math.max(-dimStep, Math.min(dimStep, to - v));
    const crossList: Cross[] = [];
    // 나머지 은하 흐리게(은하 탭) — 내 은하도.
    this.meDim = dimTo(this.meDim, sky && this.focusKey && this.focusKey !== "me" && this.focusKey !== STRIP ? DIM : 1);
    // 내 은하.
    const me = this.me;
    if (me) {
      if (!me.ready) me.fill(until);
      const grows = !sky && G.key === "me", meN = grows ? G.shown : 85, born = I.phase === "home" || sky ? 1 : k.born;
      me.setN(meN, grows ? boost : 0);
      me.u.uPulse.value = Math.max(0, k.pulse) + (grows ? mPulse : 0);
      me.u.uSpin.value = me.params.spin + (grows ? spin : 0);
      const hidden = I.mode === "self" && I.phase === "dark";
      const soloOther = sky && I.solo && I.solo !== "center" && !I.keepSky;
      // 카메라가 지금 보는 거리보다 훨씬 가까운 은하는 흐리게(친구 은하로 다가가거나 돌아오는 중에 내 은하가 화면 한쪽에 거대하게 번지지 않게 — 친구 은하와 같은 규칙).
      const meNear = nearFade(this.camera.position.z, 0, this.shared.uPx.value / Math.exp(c.s.x));
      // 내 측정 중(15.3 · 18.4): 가운데 배경 밝기 0.7, 큰 순간에만 1.2초 동안 1.0.
      const back = I.mode === "self" && (I.phase === "build" || I.phase === "light") ? BUILD_ALPHA + (1 - BUILD_ALPHA) * this.momentEnv() : 1;
      const lightK = I.mode === "self" ? k.light : 1;
      me.u.uAlpha.value = (hidden || soloOther ? 0 : 1) * meNear * this.meDim * this.bandAlpha() * lightK * back * (I.keepSky && I.band === "back" ? 0.5 : 1) * (sky && this.openedAt >= 0 ? clamp01((this.t - this.openedAt) / 0.4) : 1) * me.progress;
      const birthGlow = !sky && k.onBorn ? 1 + 1.5 * Math.sin(Math.PI * born) : 1;
      me.setGlow((grows ? glowK : 1) * birthGlow * me.u.uAlpha.value);
      me.setHaloAlpha(k.halo * me.u.uAlpha.value);
      // 별 단계 십자(17~51). 은하 둘레 면 완료 별은 없다(18.1 — 하늘에는 내 은하와 친구 몫만).
      const ma = me.u.uAlpha.value;
      if (ma > 0.002) for (const x of crossesOf(me.params, meN)) crossList.push({ x: 0, y: 0, z: 0, size: x.size * ME_RADIUS, r: x.col[0] * x.gain * (1 + boost), g: x.col[1] * x.gain * (1 + boost), b: x.col[2] * x.gain * (1 + boost), period: x.period, alpha: ma * x.alpha, len: x.len });
    }
    // 친구 은하: 크기 · 깊이 전환(0.6초) → 세계 자리.
    for (const f of this.friends.values()) {
      const z = f.size;
      if (z.at >= 0) { const u = clamp01((this.t - z.at) / TIER_S), e = easeInOut(u); z.r = z.fr + (z.tr - z.fr) * e; z.z = z.fz + (z.tz - z.fz) * e; if (u >= 1) z.at = -1; }
    }
    if (sky) this.placeAll();
    // 가운데 둔 몫(solo — 친구 화면의 내 몫)의 자리가 바뀌면(보낸 뒤 크기 등급 · 깊이가 0.6초 동안 바뀜 — 19.6) 카메라가 따라가 화면 가운데에 둔다.
    if (sky && !E && this.soloSig !== null && this.soloSig !== this.soloSigNow()) this.retarget(0.8);
    const camPos = this.camera.position, pxAtDepth = (z: number) => this.shared.uPx.value / Math.max(0.05, camPos.z - z), viewD = this.shared.uPx.value / Math.exp(c.s.x);
    // 장식 십자 크기 상한(7.4): 친구 1단계 별 가장 작은 것의 70%(지금 카메라의 내 은하 지름 기준).
    if (this.fieldReady) this.field.setSpikeMax(0.7 * this.minStarPx(2 * ME_RADIUS * pxAtDepth(0)));
    const bakeVisible = (key: string) => { const f = this.friends.get(key); if (!f) return false; const [x, y] = this.project(new this.THREE.Vector3(f.place.x, f.place.y, f.place.z)), m = f.place.r * pxAtDepth(f.place.z) * IMPOSTOR_MARGIN; return x > -m && x < this.W + m && y > -m && y < this.H + m && camPos.z > f.place.z; };
    if (sky && this.warmed) for (const key of this.impostors.bake(until, this.order, bakeVisible)) { const f = this.friends.get(key); if (f && f.appearAt < this.t) f.appearAt = Math.max(f.appearAt, this.t); }
    let comet = 0;
    const cp = this.cometGeo.getAttribute("position") as T.BufferAttribute, cc = this.cometGeo.getAttribute("aColor") as T.BufferAttribute, cs = this.cometGeo.getAttribute("aSize") as T.BufferAttribute;
    let realCount = 0, live = 0;
    for (const f of this.friends.values()) if (f.real) live++;
    for (const f of this.friends.values()) {
      f.dim = dimTo(f.dim, this.focusKey && this.focusKey !== f.key && this.focusKey !== "me" && this.focusKey !== STRIP ? DIM : 1);
      if (!sky) { this.impostors.setAlpha(f.key, 0); if (f.real) f.real.u.uAlpha.value = 0; f.alpha = 0; continue; }
      const growing = f.key === G.key, n = growing ? G.shown : nOf(f);
      const baked = this.impostors.has(f.key);
      // 나타나기(거리 순 0.6초) · 숨기기(다른 은하만 크게 볼 때 — 2라운드부터는 주인 하늘을 흐리게 둔다) · 카메라보다 가까운 은하는 흐리게(초점 이동 중 화면 가득 번지지 않게).
      if (f.appearAt < 0) f.appearAt = this.t;
      const appear = baked || (growing && f.real) ? clamp01((this.t - Math.max(f.appearAt, 0)) / 0.6) : 0;
      const soloHide = I.solo ? (I.solo !== f.key ? (I.keepSky ? 0.45 : 0) : 1) : I.keepSky ? FRONT_ALPHA : 1, near = nearFade(camPos.z, f.place.z, viewD);
      const pos = this.drawPos(f);
      let scale = 1;
      const e = this.embedAnim;
      if (e && e.key === f.key && e.fly && !e.hit) {
        // 박히러 날아가는 중: 처음 자리(카메라 쪽)에서 반지름을 줄여 화면 크기를 그대로 두고, 날아가며 제 크기로. 지나온 길에 빛 꼬리.
        const u = easeInOut(clamp01((this.t - (e.impact - 0.9)) / 0.9)); scale = e.r0k + (1 - e.r0k) * u;
        if (u > 0) for (let j = 0; j < 28 && comet < 5 * 29 - 1; j++) {
          const w = Math.max(0, u - j * 0.012), a = 1 - w, P = f.place, q = [a * a * e.S.x + 2 * a * w * e.C.x + w * w * P.x, a * a * e.S.y + 2 * a * w * e.C.y + w * w * P.y, a * a * e.S.z + 2 * a * w * e.C.z + w * w * P.z];
          cp.setXYZ(comet, q[0], q[1], q[2]); const b = (1 - j / 28) ** 2; cc.setXYZ(comet, b * 1.4, b * 1.3, b * 1.6); cs.setX(comet, 2.6 * (1 - j / 34)); comet++;
        }
      }
      if (f.arrive) {
        // 새 친구(15.4 짧게): 화면 밖에서 0.6초 날아와 박히며 섬광 · 고리 1개, 0.6초 동안 자란다.
        const u = (this.t - f.arrive.start) / 0.6, ez = easeOut(u);
        if (u < 0) { scale = 0; }
        else if (u < 1) {
          scale = 0;
          for (let j = 0; j < 28 && comet < 5 * 29 - 1; j++) { const back = Math.max(0, ez - j * 0.012), p = f.arrive.from.clone().lerp(new this.THREE.Vector3(f.place.x, f.place.y, f.place.z), back); cp.setXYZ(comet, p.x, p.y, p.z); const a = (1 - j / 28) ** 2; cc.setXYZ(comet, a * 1.4, a * 1.3, a * 1.6); cs.setX(comet, 2.6 * (1 - j / 34)); comet++; }
        } else {
          const g = (this.t - f.arrive.start - 0.6) / 0.6; scale = easeOut(g);
          if (f.grow === 0) {
            f.grow = 0.5; const kz = pxAtDepth(f.place.z), r = f.place.r;
            this.rings.add({ at: [f.place.x, f.place.y, f.place.z], start: this.t, dur: 0.4, r0: 0.3 * r, r1: Math.max(2.2 * r, 30 / kz), width: Math.max(0.1 * r, 2.2 / kz), col: [1.3, 1.25, 1.2] });
            for (const o of this.friends.values()) if (o.key !== f.key && Math.hypot(o.place.x - f.place.x, o.place.y - f.place.y) < 6 * Math.max(f.place.r, o.place.r)) o.shake = this.t;
          }
          if (g < 0.5) { cp.setXYZ(comet, f.place.x, f.place.y, f.place.z + 0.01); const a = Math.sin(Math.PI * Math.min(1, g / 0.5)) * 3; cc.setXYZ(comet, a, a * 0.95, a * 0.9); cs.setX(comet, 30 * (0.4 + g)); comet++; }
          if (g >= 1) { f.arrive = null; scale = 1; f.grow = 1; }
        }
      }
      const alpha = appear * soloHide * near * f.dim * (I.solo === f.key ? this.bandAlpha() : 1);
      f.alpha = alpha;
      // 화면 지름 → 진짜 입자로 바꾸기(0.3초 크로스페이드). 자라는 몫은 늘 진짜 입자(답마다 다시 굽지 않게).
      const diam = 2 * f.place.r * pxAtDepth(f.place.z) * scale;
      // 탭한 은하는 자리 수(REAL_MAX)와 상관없이 진짜 입자로(7.6 · 7.10) — 작은 은하로 다가가면 이웃 큰 은하가 먼저 자리를 차지해 그림으로 남던 것을 고쳤다.
      const wantReal = alpha > 0 && (growing || ((diam > REAL_AT || (f.real !== null && diam > REAL_OFF)) && (f.real !== null || live < REAL_MAX || f.key === this.focusKey) && (f.key === this.focusKey || f.key === I.solo || !this.focusKey || diam > REAL_AT * 1.5)));
      if (wantReal && !f.real) { live++; f.real = new GalaxyMesh(this.THREE, this.shared, paramsOf(f), { count: TIERS[this.tier].near, n, close: true }); f.real.root.position.set(pos.x, pos.y, pos.z); f.real.root.scale.setScalar(f.place.r); f.real.u.uStar.value = STAR * f.place.r; this.scene.add(f.real.root); }
      if (f.real) {
        f.real.fill(until);
        f.real.setN(n, growing ? boost : 0);
        if (growing) { f.real.u.uPulse.value = mPulse; f.real.u.uSpin.value = f.real.params.spin + spin; }
        f.realK = clamp01(f.realK + ((wantReal && (f.real.ready || f.real.progress >= 1) ? 1 : -1) * dt) / CROSS_S);
        f.real.root.position.set(pos.x, pos.y, pos.z); f.real.root.scale.setScalar(f.place.r * Math.max(0.001, scale)); f.real.u.uStar.value = STAR * f.place.r * Math.max(0.001, scale);
        f.real.u.uAlpha.value = alpha * f.realK * f.real.progress; f.real.setGlow(alpha * f.realK * (growing ? glowK : 1));
        if (!wantReal && f.realK <= 0) { f.real.dispose(); f.real = null; }
        else realCount++;
      }
      this.impostors.setPos(f.key, pos, f.place.r * Math.max(0.001, scale));
      this.impostors.setAlpha(f.key, alpha * (1 - f.realK) * (scale > 0 ? 1 : 0));
      // 별 단계 십자(15.1): 그림(impostor)이 구워진 뒤부터, 은하와 같은 알파 · 크기(자라는 중이면 함께).
      const ck = `${f.seed}:${n.toFixed(2)}:${f.palette ? `${f.palette.color}.${f.palette.dust}.${f.palette.accent}` : ""}`;
      if (f.crossKey !== ck) { f.crosses = crossesOf(paramsOf(f), n); f.crossKey = ck; }
      const ca = baked || f.real ? alpha * (scale > 0 ? 1 : 0) : 0, R = f.place.r * scale, gb = growing ? 1 + boost : 1;
      if (ca > 0.002) for (const x of f.crosses) crossList.push({ x: pos.x + x.ox * R, y: pos.y + x.oy * R, z: pos.z + x.oz * R, size: x.size * R, r: x.col[0] * x.gain * gb, g: x.col[1] * x.gain * gb, b: x.col[2] * x.gain * gb, period: x.period, alpha: ca * x.alpha, len: x.len });
    }
    this.crosses.update(crossList);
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
        for (const f of groups.values()) tints.push({ ...at(new this.THREE.Vector3(f.place.x, f.place.y, f.place.z)), w: 0.6, rgb: galaxyGlow(paramsOf(f)).rgb });
      }
      if (this.fieldReady) this.field.tint(tints.slice(0, 4));
    }
    this.post.dim = k.dim * this.fade.k;
    // 섬광(19.4): 한 점 둘레 둥근 빛 — 한 번만 · 0.42초 안에 사그라든다(화면 전체를 덮지 않음).
    this.post.flash = k.flash * this.flashGain;
    if (k.flash > 0) {
      const fp = this.flashPos;
      if (fp) { const [sx, sy] = this.project(new this.THREE.Vector3(fp.x, fp.y, fp.z)), rpx = fp.r * pxAtDepth(fp.z) * 1.6; this.post.flashAt(sx / this.W, 1 - sy / this.H, Math.max(0.12, Math.min(0.6, rpx / this.H)), this.W / this.H); }
      else this.post.flashAt(0.5, 0.5, 0.45, this.W / this.H);
    }
    // 자동 노출(19.4): 하늘의 친구 몫이 많을수록 조금씩(0.6초 동안) 낮춘다.
    this.exposure += ((sky ? exposureFor(this.friends.size) : 1) - this.exposure) * Math.min(1, dt / 0.6);
    this.renderer.toneMappingExposure = this.exposure;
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
  /** 두 손가락 확대가 되는 때(19.6): 하늘 기본 틀(은하 탭 · 혼자 보기 · 띠 · 박히기가 아닐 때). */
  private get zoomable() { const I = this.input; return I.mode === "sky" && !I.solo && !I.band && !this.focusKey && !this.embedAnim; }
  /** 손가락 사이 점(캔버스 CSS px)을 지금 틀의 내 은하 면 세계 점으로. */
  private faceAt(x: number, y: number) {
    const fit = this.skyFit(), s = ((this.unit * fit.size) / 2 / ME_RADIUS) * this.zoom;
    return { x: this.pan.x + (x - this.W / 2) / s, y: this.pan.y - (y - fit.coreY * this.H) / s };
  }
  private local(e: PointerEvent) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private readonly onDown = (e: PointerEvent) => {
    this.down = this.pts.size ? null : { x: e.clientX, y: e.clientY };
    this.pts.set(e.pointerId, this.local(e));
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* 이미 끝난 포인터 */ }
    if (this.pts.size === 2 && this.zoomable) {
      const [a, b] = [...this.pts.values()], mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.pinch = { d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), z0: this.zoom, w: this.faceAt(mid.x, mid.y) };
      this.down = null; this.lastTap = null;
    }
  };
  /** 두 손가락으로 확대 · 축소(19.6): 모두 담는 배율(fit.min, R6 21.10) ~ ZOOM_MAX배, 집은 점이 손가락 사이에 머문다. 카메라는 바로 따라간다. */
  private readonly onMove = (e: PointerEvent) => {
    if (!this.pts.has(e.pointerId)) return;
    this.pts.set(e.pointerId, this.local(e));
    const P = this.pinch;
    if (!P || this.pts.size < 2 || !this.zoomable) return;
    const [a, b] = [...this.pts.values()], mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, fit = this.skyFit();
    this.zoom = Math.min(ZOOM_MAX, Math.max(fit.min, (P.z0 * Math.hypot(a.x - b.x, a.y - b.y)) / P.d0));
    const s = ((this.unit * fit.size) / 2 / ME_RADIUS) * this.zoom;
    this.pan = Math.abs(this.zoom - 1) <= 0.001 ? { x: 0, y: 0 } : { x: P.w.x - (mid.x - this.W / 2) / s, y: P.w.y + (mid.y - fit.coreY * this.H) / s };
    this.retarget(0.01); for (const sp of Object.values(this.cam)) sp.jump(sp.target);
  };
  /** 처음 모습으로(두 번 탭 · 하늘 열기). */
  resetZoom(seconds = 0.5) { this.zoom = 1; this.pan = { x: 0, y: 0 }; this.pinch = null; if (this.input.mode === "sky") this.retarget(seconds); }
  private readonly onUp = (e: PointerEvent) => {
    this.pts.delete(e.pointerId);
    if (this.pinch) { if (this.pts.size < 2) this.pinch = null; this.down = null; return; }
    const d = this.down; this.down = null;
    if (e.type !== "pointerup" || !d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || this.input.mode !== "sky") return;
    const { x, y } = this.local(e), now = performance.now(), last = this.lastTap;
    // 두 번 탭(19.6): 처음 모습으로 — 0.3초 · 30px 안.
    if (last && now - last.t < 300 && Math.hypot(x - last.x, y - last.y) < 30 && this.zoomable) { this.lastTap = null; this.resetZoom(); return; }
    this.lastTap = { t: now, x, y };
    if (!this.onTap) return;
    const camZ = this.camera.position.z;
    // 탭(11.0): 누른 점을 실제로 덮는 은하 중 가장 앞(카메라에 가까운) 것 — 겹쳐서 뒤로 보낸 작은 은하는 보이는 쪽(덮이지 않은 곳)만 탭을 받는다.
    // 덮는 은하가 없으면 지금처럼 최소 28px 안에서 중심이 가장 가까운 것.
    let front: string | null = null, frontZ = -Infinity, best: string | null = null, bestD = Infinity;
    const test = (key: string, v: T.Vector3, rad: number) => {
      if (camZ <= v.z) return;
      const [sx, sy] = this.project(v), r = rad * (this.shared.uPx.value / (camZ - v.z)), R = Math.max(28, r), dd = Math.hypot(x - sx, y - sy);
      if (dd < r && v.z > frontZ) { front = key; frontZ = v.z; }
      if (dd < R && dd < bestD) { best = key; bestD = dd; }
    };
    test("me", new this.THREE.Vector3(0, 0, 0), ME_RADIUS * 0.8);
    for (const f of this.friends.values()) if (this.impostors.has(f.key)) test(f.key, new this.THREE.Vector3(f.place.x, f.place.y, f.place.z), f.place.r * 1.1);
    const hit = front ?? best;
    if (hit) this.onTap(hit); else this.onMiss?.();
  };

  // ---------- 카드 렌더(2장 · 7.7) ----------
  /**
   * 같은 장면에서 카메라만 바꿔 그린다.
   *  - card = 세로 1080×1920: 하늘 영역(위 8% ~ 66%)에 내 은하 + 친구 전부를 감싸는 상자를 여백 6%로 맞춘다(내 은하 지름 ≥ 폭 28%).
   *    친구 크기 = 등급 × 1.6, 최소 22px(1080 폭 기준). 배경 별 · 먼 은하도. avoid = 위 줄 · 글자 블록(출력 px) — 밝은 별 · 십자를 지운다.
   *  - preview = 1200×630: 같은 상자를 화면 전체에 여백 8%로(글자 없음).
   *  - galaxy = 내 은하만, 투명 바탕(알파 = 가장 밝은 채널, 색은 그 알파로 나눈 값 — 사진 위에 screen으로 합성해도 어두워지지 않는다). 은하 지름 = 폭 × GALAXY_FILL.
   */
  shot(frame: ShotFrame, width: number, height: number, o: { avoid?: readonly AvoidRect[] } = {}): HTMLCanvasElement {
    // 별 크기 기준 화면 폭: 카드 = 폰(390), 미리보기 = 메신저 큰 미리보기(600), 내 은하만 = 그림 그대로.
    const THREE = this.THREE, r = this.renderer, cssW = frame === "galaxy" ? width : frame === "preview" ? 600 : 390, dpr = width / cssW, cssH = height / dpr;
    // 굽기 · 채우기를 끝낸다(한 번 긴 프레임 — 공유 시트를 열 때만).
    this.me?.fill(Infinity);
    this.impostors.bake(Infinity, this.order, () => true, true);
    this.addField();
    if (this.input.mode === "sky") this.placeAll();
    const cam = new THREE.PerspectiveCamera(FOV, width / height, 0.05, 800);
    const keepPx = this.shared.uPx.value, keepDpr = this.shared.uDpr.value, keepField = this.field.back.visible, keepFront = this.field.front.visible, keepComets = this.comets.visible, keepCross = this.crosses.mesh.visible;
    this.shared.uPx.value = cssH / (2 * TAN); this.shared.uDpr.value = dpr;
    const all = [...this.friends.values()], F = height / (2 * TAN);
    const hidden = new Map<string, number>();
    for (const f of all) if (f.real) { hidden.set(f.key, f.real.u.uAlpha.value); f.real.u.uAlpha.value = 0; }
    const me = this.me, keep = me ? { a: me.u.uAlpha.value, n: me.n } : null;
    if (me) { me.u.uAlpha.value = 1; me.setN(85, 0); me.setGlow(1); }
    const info: ShotInfo = { frame, me: 0, outside: 0, friends: [] };
    if (frame === "galaxy") {
      this.field.back.visible = false; this.field.front.visible = false; this.crosses.mesh.visible = false;
      for (const f of all) this.impostors.setAlpha(f.key, 0);
      this.placeCamera(cam, width, height, { x: 0, y: 0, z: 0, s: (GALAXY_FILL * width) / (2 * ME_RADIUS), coreY: 0.5 });
      info.me = GALAXY_FILL;
    } else {
      // 같은 구도(19.6): 하늘과 같은 skyFrame(카드 = 하늘 영역 위 8% ~ 66%, 미리보기 = 전체, 여백 8%, 친구 크기 그대로, 최소 14 CSS px).
      //  친구 자리 · 크기는 이 카메라의 시선 위 깊이로(하늘 placeAll과 같은 식) — 카드에서도 화면 자리 · 지름이 배치 값 그대로다.
      const area = frame === "card" ? CARD_AREA : { top: 0, bottom: 1 }, minPx = C_MIN_PX * dpr;
      const region = { x0: 0, x1: width, y0: area.top * height, y1: area.bottom * height };
      const fr = skyFrame(all.map(f => ({ x: f.p0.x, y: f.p0.y, r: Math.max(f.lay.r, f.lay.slot.r) })), width, height, { ...area, minPx });
      const s = fr.s, coreY = fr.coreY, Dc = F / s, camY = -((0.5 - coreY) * height) / s;
      this.placeCamera(cam, width, height, { x: 0, y: 0, z: 0, s, coreY });
      const crossList: Cross[] = [];
      for (const f of all) {
        const z = f.size.z, k = (Dc - z) / Dc, P = { x: f.p0.x * k, y: camY + (f.p0.y - camY) * k, z }, R = Math.max(f.size.r, minPx / 2 / s) * k, rr = (R * F) / Math.max(0.05, Dc - z);
        this.impostors.setPos(f.key, P, R); this.impostors.setAlpha(f.key, 1);
        for (const x of f.crosses) crossList.push({ x: P.x + x.ox * R, y: P.y + x.oy * R, z: P.z + x.oz * R, size: x.size * R, r: x.col[0] * x.gain, g: x.col[1] * x.gain, b: x.col[2] * x.gain, period: x.period, alpha: 1, len: x.len });
        const [sx, sy] = this.project(new THREE.Vector3(P.x, P.y, P.z), cam, width, height);
        const out = sx - rr < region.x0 || sx + rr > region.x1 || sy - rr < region.y0 || sy + rr > region.y1;
        info.friends.push({ key: f.key, tier: f.lay.tier, stage: f.stage, px: Math.round(2 * rr) }); if (out) info.outside++;
      }
      this.crosses.update(crossList);
      info.me = (2 * ME_RADIUS * s) / width;
      // 장식 십자 상한 · 금지 구역(출력 px → CSS px).
      this.field.setSpikeMax((0.7 * this.minStarPx(2 * ME_RADIUS * s, minPx)) / dpr);
      this.field.setAvoid((o.avoid ?? []).map(q => [q[0] / dpr, q[1] / dpr, q[2] / dpr, q[3] / dpr] as const), cssW, cssH);
    }
    this.field.setFront(frame === "galaxy" ? 0 : 0.55);
    this.comets.visible = false;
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
    // 되돌리기(친구 자리 · 크기 · 십자는 다음 프레임 update가 다시 쓴다).
    this.shared.uPx.value = keepPx; this.shared.uDpr.value = keepDpr; this.field.back.visible = keepField; this.field.front.visible = keepFront; this.comets.visible = keepComets; this.crosses.mesh.visible = keepCross; this.field.setFront(1);
    this.field.setAvoid(this.avoid, this.W, this.H);
    if (me && keep) { me.u.uAlpha.value = keep.a; me.setN(keep.n); }
    for (const [key, a] of hidden) { const f = this.friends.get(key); if (f?.real) f.real.u.uAlpha.value = a; }
    this.field.follow(this.camera, this.W / this.H);
    this.lastShot = info;
    // 아래위 뒤집어 2D 캔버스로. 내 은하만은 투명 바탕(알파 = 가장 밝은 채널).
    const out = document.createElement("canvas"); out.width = width; out.height = height;
    const ctx = out.getContext("2d")!, img = ctx.createImageData(width, height), row = width * 4;
    for (let y = 0; y < height; y++) img.data.set(px.subarray((height - 1 - y) * row, (height - y) * row), y * row);
    if (frame === "galaxy") {
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) { const a = Math.max(d[i], d[i + 1], d[i + 2]); if (a) { d[i] = Math.round((d[i] * 255) / a); d[i + 1] = Math.round((d[i + 1] * 255) / a); d[i + 2] = Math.round((d[i + 2] * 255) / a); } d[i + 3] = a; }
    }
    ctx.putImageData(img, 0, 0);
    return out;
  }
  lastShot: ShotInfo | null = null;

  readonly slow: { at: number; gap: number; update: number; render: number }[] = [];
  stats(): SceneStats { return { tier: this.tier, fps: Math.round(this.fps), friends: this.friends.size, baked: [...this.friends.keys()].filter(k => this.impostors.has(k)).length, real: this.realCount, frame: this.frames }; }
  /** 실기기 측정(7.8): 최근 1초 fps · 가장 긴 프레임(ms) · 품질 단계 · 그리는 DPR / 기기 DPR. */
  meter() {
    const t = this.times, n = t.length;
    let max = 0; for (let i = 1; i < n; i++) max = Math.max(max, t[i] - t[i - 1]);
    const span = n > 1 ? t[n - 1] - t[0] : 0;
    return { fps: span > 0 ? Math.round(((n - 1) * 1000) / span) : 0, max: Math.round(max), tier: this.tier, dpr: this.renderer.getPixelRatio(), device: devicePixelRatio || 1 };
  }
  /** 검사(?probe): 친구 은하 화면 지름(CSS px, 지금 카메라) · 등급 · 단계와 내 은하 지름. */
  sizes() {
    const camZ = this.camera.position.z, px = (z: number) => this.shared.uPx.value / Math.max(0.05, camZ - z);
    return { me: 2 * ME_RADIUS * px(0), friends: [...this.friends.values()].map(f => ({ key: f.key, tier: f.lay.tier, stage: f.stage, answered: f.answered ?? 0, agree: f.agree ?? null, z: +f.place.z.toFixed(2), px: 2 * f.place.r * px(f.place.z), xy: this.project(new this.THREE.Vector3(f.place.x, f.place.y, f.place.z)) })) };
  }
  /**
   * 검사(?probe, 11.8 · 11.9): 은하마다 지금 카메라의 화면 상자(CSS px, [x0, y0, x1, y1]) — 내 은하는 빛번짐 둘레까지(반지름 1.3배), 친구 은하는 1.15배(1단계 별도 등급 지름 = 십자 끝에서 끝).
   * 보이는 것(알파 > 0.01)만. all = 전부를 감싸는 상자.
   */
  bandBoxes() {
    const camZ = this.camera.position.z, px = (z: number) => this.shared.uPx.value / Math.max(0.05, camZ - z), out: { key: string; box: number[] }[] = [];
    const add = (key: string, v: T.Vector3, r: number) => { const [x, y] = this.project(v); out.push({ key, box: [x - r, y - r, x + r, y + r].map(n => +n.toFixed(1)) }); };
    if (this.me && this.me.u.uAlpha.value > 0.01) add("me", new this.THREE.Vector3(0, 0, 0), ME_RADIUS * 1.3 * px(0));
    for (const f of this.friends.values()) if (f.alpha > 0.01) add(f.key, new this.THREE.Vector3(f.place.x, f.place.y, f.place.z), Math.max(C_MIN_PX / 2, f.place.r * px(f.place.z)) * 1.15);
    const all = out.length ? [Math.min(...out.map(o => o.box[0])), Math.min(...out.map(o => o.box[1])), Math.max(...out.map(o => o.box[2])), Math.max(...out.map(o => o.box[3]))] : null;
    return { boxes: out, all, meAlpha: this.me ? +this.me.u.uAlpha.value.toFixed(3) : 0, band: this.input.band ?? null };
  }
  /** 검사(?probe): 먼 하늘(배경 별)을 끄고 켠다 — 은하 빛만의 픽셀 상자를 재려고. */
  fieldVisible(on: boolean) { if (this.fieldReady) this.field.setAlpha(on ? 1 : 0); this.fieldOff = !on; }
  private fieldOff = false;
  /** 검사(?probe): 금지 구역 안에 보이는 밝은 별 · 십자 수(셰이더와 같은 판정 — 24px 넓힌 사각형 안의 점). */
  avoidCheck() {
    if (!this.fieldReady) return null;
    const rects = this.field.avoidRects(), v = new this.THREE.Vector3();
    let inside = 0, total = 0;
    for (const p of this.field.flagged()) {
      v.fromBufferAttribute(p.layer.geometry.getAttribute("position") as T.BufferAttribute, p.index); p.layer.localToWorld(v);
      const [x, y] = this.project(v);
      if (x < 0 || y < 0 || x > this.W || y > this.H) continue;
      total++;
      if (rects.some(q => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3])) inside++;
    }
    return { rects, visibleFlagged: total, insideZones: inside };
  }

  /**
   * 검사(?probe, 7.4 픽셀 증명): 지금 카메라로 장면을 두 번 그린다(블룸 없이) — ① 지금 금지 구역, ② 화면 전체를 금지 구역으로(표시된 별 · 십자를 모두 끔).
   * 금지 구역(24px 넓힌 사각형) 안에서 ①과 ②가 같으면 그 안에 밝기 상위 5% 별 · 십자의 빛이 하나도 없다는 뜻. 다른 픽셀 수 · 가장 큰 차이(0~255)를 돌려준다.
   */
  zoneTest(control = false) {
    if (!this.fieldReady) return null;
    const THREE = this.THREE, r = this.renderer, dpr = r.getPixelRatio(), w = Math.round(this.W * dpr), h = Math.round(this.H * dpr);
    const rects = this.field.avoidRects(), grab = () => {
      const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false }), px = new Uint8Array(w * h * 4), prev = r.getRenderTarget();
      r.setRenderTarget(rt); r.setClearColor(0x000000, 1); r.clear(); r.render(this.scene, this.camera); r.readRenderTargetPixels(rt, 0, 0, w, h, px); r.setRenderTarget(prev); rt.dispose();
      return px;
    };
    // control = 대조군: ①을 금지 구역 없이 그린다(검사가 실제로 차이를 잡는지).
    if (control) this.field.setAvoid([], this.W, this.H);
    const a = grab();
    this.field.setAvoid([[-1e4, -1e4, 1e4, 1e4]], this.W, this.H);
    const b = grab();
    this.field.setAvoid(this.avoid, this.W, this.H);
    let diff = 0, max = 0, area = 0;
    for (const q of rects) {
      const x0 = Math.max(0, Math.floor(q[0] * dpr)), x1 = Math.min(w, Math.ceil(q[2] * dpr)), y0 = Math.max(0, Math.floor(q[1] * dpr)), y1 = Math.min(h, Math.ceil(q[3] * dpr));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = ((h - 1 - y) * w + x) * 4, d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
        area++; if (d > 0) { diff++; max = Math.max(max, d); }
      }
    }
    return { rects, area, diffPixels: diff, maxDiff: max };
  }

  dispose() {
    this.disposed = true; cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.resize); removeEventListener("deviceorientation", this.onTilt);
    this.canvas.removeEventListener("pointerdown", this.onDown); this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.removeEventListener("pointermove", this.onMove); this.canvas.removeEventListener("pointercancel", this.onUp);
    this.me?.dispose(); for (const f of this.friends.values()) f.real?.dispose();
    this.impostors.dispose(); this.crosses.dispose(); this.flyers.dispose(); this.rings.dispose(); this.post.dispose(); this.cometGeo.dispose();
    if (this.fieldReady) { this.field.dispose(); (this.comets.material as T.Material).dispose(); }
    this.renderer.dispose();
  }
}

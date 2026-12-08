/**
 * 책 장면 S1~S6(PAID-REDESIGN-01 3.2). 모두 한 캔버스 · 한 카메라(화면 px = 세계 1 단위, z = 0 면)에 그린다.
 * 자리는 매 프레임 DOM 자리표(data-gl)의 getBoundingClientRect로 읽는다 — 글과 3D가 어긋나지 않고, 스크롤 = 카메라 미끄러짐.
 *  S1 책의 탄생: 무료 은하(GalaxyMesh · galaxyParams(책 id 해시)) + 은하에서 표지 둘레로 모이는 금빛 입자.
 *  S2 하이라이트 무대: 깊이가 다른 별 먼지(스크롤보다 느리게 — 카메라가 미끄러지는 느낌) + 가운데 카드 아래 금빛.
 *  S3 계기판: 측정 % = 빛나는 3D 고리(호 길이 = %, 친구 점), 오행 = 셰이더 구슬 다섯(크기 · 밝기 = 개수, 0은 빈 유리).
 *     호는 빛 번짐 문턱 아래 금색(RING_GOLD_HDR)으로 앞면만 한 번 그리고, 빛은 호 바깥 띠(halo)로만 둔다(R-1.1 E).
 *  S4 만세력 · 명반: 네 기둥 = 칸 둘레의 유리 기둥 빛(천간 → 지지 오행 색), 명반 = 2D 세모 · 점선 위 빛줄기 + 사화 별 자리 별빛(2D 칸 · 원판은 그대로 — 덧입힘, R-1.2 B).
 *  S5 네 줄기 빛: 네 시선(색 넷)에서 빛줄기가 카드 확신도 점으로 모인다(밝기 = 확신도, 반대쪽 시선은 중간에서 멈춘 옅은 줄기).
 *  S6 홀로그램 카드: 앞뒤 면(2D 카드와 같은 색 캔버스 그림, 후처리 역산으로 원래 색) + 기울기를 따라 지나가는 좁은 박 띠 둘(보라 · 금 따로, R-1.2 C).
 * 화면에 한 픽셀이라도 들어온 항목은 그 2D 틀이 보이는 프레임부터 3D가 그린다(stage.ts entering · enterStep · enterK, R-1.1 D) — 3D가 맡은 장면은 2D 그림이 감춰지기 때문.
 * 등급(staging)은 입자 수(particles · density) · 셰이더(full · simple) · 움직임(motion)만 바꾼다.
 */
import type * as T from "three";
import { GalaxyMesh, type Shared, type Three } from "../../../../lib/mirror/render/galaxyMesh";
import { galaxyParams } from "../../../../lib/mirror/galaxy";
import { seededRandom } from "../../../../lib/mirror/hash";
import type { Staging } from "../../../../lib/paid/v2/staging";
import { ELEMENT_COLOR, FREE_TOKENS, GOLD, RING_DOT_HDR, RING_GOLD_HDR, SIGHT_COLOR, VIOLET, type Element as El } from "../../../../lib/paid/v2/tokens";
import { TONE_INV_GLSL } from "../../../../lib/paid/v2/tone";
import { SIGHTS, type Sight } from "../../../../lib/paid/v2/confidence";

import { enterK, enterStep, type SceneId } from "../../../../lib/paid/v2/stage";
export type { SceneId };
export type LiveKey = "s3" | "s4" | "s6";
export const LIVE_OF: Partial<Record<SceneId, LiveKey>> = { S3: "s3", S4: "s4", S6: "s6" };

export type Frame = {
  readonly W: number; readonly H: number; readonly dpr: number;
  readonly t: number; readonly dt: number; readonly motion: boolean; readonly full: boolean;
  readonly root: HTMLElement;
};
export interface BookScene {
  readonly id: SceneId;
  readonly group: T.Group;
  /** 다 준비됐나(은하 입자 채우기 등). */
  ready: boolean;
  /** 프레임 예산 안에서 준비(until = performance.now 기준). */
  prepare(until: number): void;
  /** 자리 · 시간 반영. 움직이는 중이면 true(멈춘 한 컷 모드에서 한 번 더 그릴지). */
  update(f: Frame): boolean;
  dispose(): void;
}

/* ---------- 공용 ---------- */

const ADD = (THREE: Three) => ({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
const lin = (THREE: Three, hex: string) => new THREE.Color(hex);
type Box = { x: number; y: number; w: number; h: number; top: number; bottom: number };
/** DOM 자리 → 세계(가운데 원점, y 위). */
function boxOf(el: Element | null, f: Frame): Box | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return null;
  return { x: r.left + r.width / 2 - f.W / 2, y: f.H / 2 - (r.top + r.height / 2), w: r.width, h: r.height, top: r.top, bottom: r.bottom };
}
const onScreen = (b: Box | null, f: Frame, pad = 120): b is Box => !!b && b.bottom > -pad && b.top < f.H + pad;
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return 1 - Math.pow(1 - t, 3); };
/** 2D 틀이 보이나: 책 등장 연출(Stage — .rv에 data-rv, 들어오면 data-in)이 아직 안 연 조상이 있으면 틀은 투명(opacity 0)이다. 동작 줄이기면 data-rv가 없어 늘 보임. */
const frameShown = (el: Element) => !el.closest("[data-rv]:not([data-in])");

const QUAD_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GLOW_FS = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha, uSharp; varying vec2 vUv;
void main() { vec2 d = vUv - 0.5; float r = length(d) * 2.0; float a = exp(-r * r * uSharp) * (1.0 - smoothstep(0.86, 1.0, r)); gl_FragColor = vec4(uColor * a * uAlpha, 1.0); }`;
const BEAM_FS = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha, uTime, uFull; varying vec2 vUv;
void main() {
  float across = exp(-pow((vUv.y - 0.5) * 2.0, 2.0) * 7.0);
  float along = smoothstep(0.0, 0.18, vUv.x) * mix(0.35, 1.0, vUv.x);
  float pulse = uFull * 0.9 * exp(-pow((fract(vUv.x - uTime * 0.35) - 0.5) * 9.0, 2.0));
  gl_FragColor = vec4(uColor * across * (along + pulse * along) * uAlpha, 1.0);
}`;
const FRESNEL_VS = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec2 vUv;
void main() { vUv = uv; vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;

class Glow {
  readonly mesh: T.Mesh;
  readonly mat: T.ShaderMaterial;
  constructor(THREE: Three, color: string, sharp = 4) {
    this.mat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: lin(THREE, color) }, uAlpha: { value: 1 }, uSharp: { value: sharp } }, vertexShader: QUAD_VS, fragmentShader: GLOW_FS, ...ADD(THREE) });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.frustumCulled = false;
  }
  set(x: number, y: number, size: number, alpha: number, z = 0) { this.mesh.visible = alpha > 0.002; this.mesh.position.set(x, y, z); this.mesh.scale.set(size, size, 1); this.mat.uniforms.uAlpha.value = alpha; }
  color(THREE: Three, c: string) { (this.mat.uniforms.uColor.value as T.Color).copy(lin(THREE, c)); }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

class Beam {
  readonly mesh: T.Mesh;
  readonly mat: T.ShaderMaterial;
  constructor(THREE: Three, shared: Shared) {
    this.mat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color() }, uAlpha: { value: 1 }, uTime: shared.uTime, uFull: { value: 1 } }, vertexShader: QUAD_VS, fragmentShader: BEAM_FS, ...ADD(THREE) });
    const g = new THREE.PlaneGeometry(1, 1); g.translate(0.5, 0, 0);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** (ax, ay) → (bx, by), 굵기 w(px). */
  set(THREE: Three, ax: number, ay: number, bx: number, by: number, w: number, color: string, alpha: number, full: boolean) {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    this.mesh.visible = alpha > 0.002 && len > 1;
    this.mesh.position.set(ax, ay, 0); this.mesh.rotation.z = Math.atan2(dy, dx); this.mesh.scale.set(len, w, 1);
    (this.mat.uniforms.uColor.value as T.Color).copy(lin(THREE, color)); this.mat.uniforms.uAlpha.value = alpha; this.mat.uniforms.uFull.value = full ? 1 : 0;
  }
  hide() { this.mesh.visible = false; }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

const SPARK_VS = /* glsl */ `
attribute vec3 aFrom; attribute float aSize; attribute float aSeed;
uniform float uT, uTime, uDpr, uMotion, uPx, uSpread;
varying float vA;
void main() {
  float t = clamp((uT - aSeed * 0.4) / 0.6, 0.0, 1.0); t = t * t * (3.0 - 2.0 * t);
  vec3 p = mix(aFrom, position, t) + (aFrom - position) * uSpread;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, aSize * uDpr * uPx / max(1.0, -mv.z));
  vA = 0.65 + 0.35 * sin(uTime * 2.2 + aSeed * 40.0) * uMotion;
}`;
const SPARK_FS = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha; varying float vA;
void main() { vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(uColor * exp(-r * r * 4.0) * vA * uAlpha, 1.0); }`;

function sparks(THREE: Three, shared: Shared, to: Float32Array, from: Float32Array, size: Float32Array, seed: Float32Array, color: string) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(to, 3)); g.setAttribute("aFrom", new THREE.BufferAttribute(from, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1)); g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { uColor: { value: lin(THREE, color) }, uAlpha: { value: 1 }, uT: { value: 1 }, uSpread: { value: 0 }, uTime: shared.uTime, uDpr: shared.uDpr, uMotion: shared.uMotion, uPx: shared.uPx },
    vertexShader: SPARK_VS, fragmentShader: SPARK_FS, ...ADD(THREE) });
  const p = new THREE.Points(g, m); p.frustumCulled = false;
  return { points: p, mat: m, dispose() { g.dispose(); m.dispose(); } };
}

/* ---------- S1 책의 탄생 ---------- */

class S1 implements BookScene {
  readonly id = "S1" as const;
  readonly group: T.Group;
  ready = false;
  private readonly galaxy: GalaxyMesh;
  private readonly gather: ReturnType<typeof sparks>;
  private born = -1;
  constructor(private readonly THREE: Three, shared: Shared, seed: number, st: Staging) {
    this.group = new THREE.Group();
    this.galaxy = new GalaxyMesh(THREE, shared, galaxyParams(seed), { count: Math.max(2000, st.particles), rich: true });
    this.group.add(this.galaxy.root);
    // 표지(248 × 344) 둘레 · 면 위의 점으로 모인다. 출발은 은하 원반 안(시드).
    const n = Math.round(2600 * st.density), r = seededRandom(seed ^ 0x5b1), to = new Float32Array(n * 3), from = new Float32Array(n * 3), size = new Float32Array(n), sd = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const edge = r() < 0.7, u = r(), v = r();
      let x: number, y: number;
      if (edge) { const k = r() * 4, side = Math.floor(k), q = k - side; [x, y] = side === 0 ? [q, 0] : side === 1 ? [1, q] : side === 2 ? [1 - q, 1] : [0, 1 - q]; }
      else { x = u; y = v; }
      const jx = edge ? (r() - 0.5) * 10 : 0, jy = edge ? (r() - 0.5) * 10 : 0; // 가장자리는 ±5px 흩어 딱딱한 테두리 선이 되지 않게
      to.set([(x - 0.5) * 248 + jx, (0.5 - y) * 344 + jy, (r() - 0.5) * 6], i * 3);
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 1.0;
      from.set([Math.cos(a) * d, Math.sin(a) * d * 0.55, (r() - 0.5) * 0.2], i * 3); // 은하 단위 — update에서 반지름을 곱한다
      size[i] = edge ? 1.6 + r() * 1.6 : 1 + r() * 1.2; sd[i] = r();
    }
    this.from0 = from.slice();
    this.gather = sparks(THREE, shared, to, from, size, sd, GOLD);
    this.group.add(this.gather.points);
  }
  private readonly from0: Float32Array;
  private radius = 0;
  prepare(until: number) { this.ready = this.galaxy.fill(until); }
  limit(count: number) { this.galaxy.limit(count); }
  update(f: Frame): boolean {
    const book = boxOf(f.root.querySelector('[data-gl="s1-book"]'), f);
    const vis = onScreen(book, f, 200);
    this.group.visible = vis;
    if (!vis || !book) return false;
    const open = Number(getComputedStyle(f.root.querySelector('[data-gl="s1-book"]')!).getPropertyValue("--open")) || 0;
    const R = Math.min(f.W, 460) * 0.78;
    this.galaxy.root.position.set(book.x, book.y + 10, -120); this.galaxy.root.scale.setScalar(R * (1 + open * 0.6)); this.galaxy.u.uStar.value = 0.012 * R;
    this.galaxy.u.uAlpha.value = Math.max(0, 1 - open * 0.9);
    if (R !== this.radius) {
      this.radius = R;
      const a = this.gather.points.geometry.getAttribute("aFrom") as T.BufferAttribute, arr = a.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) { arr[i] = this.from0[i] * R; arr[i + 1] = this.from0[i + 1] * R; arr[i + 2] = this.from0[i + 2] * R - 120; }
      a.needsUpdate = true;
    }
    this.gather.points.position.set(book.x, book.y, 0);
    if (this.born < 0) this.born = f.t;
    const k = f.motion ? ease((f.t - this.born) / 2.4) : 1;
    this.gather.mat.uniforms.uT.value = k;
    this.gather.mat.uniforms.uSpread.value = open * 0.6;
    // 모이는 동안 밝고, 책이 되면 옅은 반짝임만 남는다(표지는 CSS 책이 맡는다).
    this.gather.mat.uniforms.uAlpha.value = (1 - 0.82 * k) * (1 - open);
    return f.motion;
  }
  dispose() { this.galaxy.dispose(); this.gather.dispose(); this.group.removeFromParent(); }
}

/* ---------- S2 하이라이트 무대 ---------- */

const DUST_VS = /* glsl */ `
attribute float aSize; attribute float aSeed; uniform float uDpr, uPx, uTime, uMotion, uScroll, uSpanY; varying float vA;
void main() {
  vec3 p = position;
  float par = 0.25 + 0.6 * (1.0 - clamp(-p.z / 1400.0, 0.0, 1.0));
  p.y = mod(p.y + uScroll * par + uSpanY * 0.5, uSpanY) - uSpanY * 0.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, aSize * uDpr * uPx / max(1.0, -mv.z));
  vA = (0.55 + 0.45 * sin(uTime * (0.6 + aSeed) + aSeed * 30.0) * uMotion) * smoothstep(1500.0, 300.0, -mv.z + 0.0);
}`;
class S2 implements BookScene {
  readonly id = "S2" as const;
  readonly group: T.Group;
  ready = true;
  private readonly dust: T.Points;
  private readonly dustMat: T.ShaderMaterial;
  private readonly glows: Glow[];
  constructor(private readonly THREE: Three, shared: Shared, seed: number, st: Staging) {
    this.group = new THREE.Group();
    const n = Math.round(2200 * st.density), r = seededRandom(seed ^ 0x2d2), pos = new Float32Array(n * 3), size = new Float32Array(n), sd = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set([(r() - 0.5) * 1400, (r() - 0.5) * 2400, -100 - r() * 1300], i * 3); size[i] = 0.8 + r() * r() * 2.6; sd[i] = r(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aSize", new THREE.BufferAttribute(size, 1)); g.setAttribute("aSeed", new THREE.BufferAttribute(sd, 1));
    this.dustMat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: lin(THREE, "#E9E1FF") }, uAlpha: { value: 0.8 }, uDpr: shared.uDpr, uPx: shared.uPx, uTime: shared.uTime, uMotion: shared.uMotion, uScroll: { value: 0 }, uSpanY: { value: 2400 } },
      vertexShader: DUST_VS, fragmentShader: SPARK_FS, ...ADD(THREE) });
    this.dust = new THREE.Points(g, this.dustMat); this.dust.frustumCulled = false;
    this.glows = Array.from({ length: 4 }, () => new Glow(THREE, GOLD, 3));
    this.group.add(this.dust, ...this.glows.map(x => x.mesh));
  }
  prepare() {}
  update(f: Frame): boolean {
    const zone = boxOf(f.root.querySelector('[data-scene="S2"]'), f);
    const vis = !!zone && zone.bottom > -200 && zone.top < f.H + 200;
    this.group.visible = vis;
    if (!vis || !zone) return false;
    this.dustMat.uniforms.uScroll.value = -zone.top;
    this.dustMat.uniforms.uAlpha.value = Math.min(1, Math.min(zone.bottom, f.H - zone.top) / (f.H * 0.6));
    const cards = [...f.root.querySelectorAll('[data-gl="s2-card"]')].map(el => boxOf(el, f)).filter((b): b is Box => onScreen(b, f, 0));
    this.glows.forEach((g, i) => {
      const b = cards[i];
      if (!b) { g.mesh.visible = false; return; }
      const d = Math.min(1, Math.abs(b.y) / (f.H / 2));
      g.set(b.x, b.y - b.h * 0.1, Math.max(b.w, b.h) * 1.25, 0.22 * (1 - d * d), -d * d * 80);
    });
    return f.motion;
  }
  dispose() { this.dust.geometry.dispose(); this.dustMat.dispose(); this.glows.forEach(g => g.dispose()); this.group.removeFromParent(); }
}

/* ---------- S3 계기판 ---------- */

// 호(R-1.1 E): 앞면만 한 번(겹쳐 더하지 않음), 색 = 문턱 아래 HDR 금색 × 0.86~1.0(면 방향 · 지나가는 띠로만 살짝). 예전 「앞뒷면 더하기 + fresnel + 띠」는 문턱을 넘어 번지고 ACES가 흰색 쪽으로 밀었다.
const RING_FS = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha, uTime, uFull, uMotion, uDraw; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() {
  if (vUv.x > uDraw) discard;
  float face = abs(dot(vN, vV));
  float band = uFull * uMotion * exp(-pow((fract(vUv.x * 0.999 - uTime * 0.12) - 0.5) * 10.0, 2.0));
  gl_FragColor = vec4(uColor * min(1.0, 0.86 + 0.1 * face + 0.04 * band) * uAlpha, 1.0);
}`;
/** 고리 판 위 각도(12시 기준 호 시작 = 0, 고리 지역 좌표). 호 · 빛 띠 · 길이 같은 각도로 이어지게. */
const RING_ANGLE = /* glsl */ `float ang(vec3 p) { float a = atan(p.y, p.x); return a < 0.0 ? a + 6.2831853 : a; }`;
// 빛 띠: 관 가장자리 바깥(안 · 밖 양쪽)에만, 그려진 호 길이만큼. 관 위에는 더하지 않아 호 색이 흰색으로 밀리지 않는다.
// 색은 토큰 GOLD 그대로(옅은 빛에서도 색상 44~48° — 호의 HDR 금색을 옅게 쓰면 ACES 발끝에서 주황 32~39°로 간다).
const HALO_FS = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha, uArc, uDraw, uIn, uOut; varying vec3 vP;
${RING_ANGLE}
void main() {
  float a = ang(vP), end = uArc * uDraw;
  if (a > end) discard;
  float d = abs(length(vP.xy) - 1.0);
  if (d < uIn) discard;
  float x = (d - uIn) / (uOut - uIn);
  float tail = smoothstep(0.0, 0.12, end - a) * smoothstep(0.0, 0.12, a);
  gl_FragColor = vec4(uColor * 0.16 * exp(-x * x * 5.0) * (1.0 - smoothstep(0.8, 1.0, x)) * tail * uAlpha, 1.0);
}`;
// 길: 아직 안 그려진 나머지에만(호 밑에 흰 길이 깔려 호가 희어지지 않게).
const TRACK_FS = /* glsl */ `
uniform float uAlpha, uArc, uDraw; varying vec3 vP;
${RING_ANGLE}
void main() { if (ang(vP) < uArc * uDraw) discard; gl_FragColor = vec4(vec3(1.0), 0.08 * uAlpha); }`;
const ORB_FS = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha, uFill, uBright, uTime, uFull, uMotion; varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  float fr = pow(1.0 - max(dot(vN, vV), 0.0), 2.2);
  vec3 L = normalize(vec3(-0.45, 0.55, 0.75));
  float body = uFill * (0.3 + 0.7 * pow(max(dot(vN, L), 0.0), 1.4));
  float swirl = 1.0 + uFull * uMotion * 0.18 * sin(vP.y * 7.0 + vP.x * 3.0 + uTime * 1.4);
  float spec = pow(max(dot(reflect(-L, vN), vV), 0.0), 28.0) * (0.35 + 0.5 * uFill);
  vec3 c = uColor * (body * uBright * swirl + fr * (0.55 + 0.5 * uFill)) + vec3(spec);
  gl_FragColor = vec4(c * uAlpha, 1.0);
}`;

type Ring = { el: Element; group: T.Group; mats: T.ShaderMaterial[]; uDraw: { value: number }; seen: number | null };
type Orb = { el: Element; mesh: T.Mesh; mat: T.ShaderMaterial; n: number; seen: number | null };

class S3 implements BookScene {
  readonly id = "S3" as const;
  readonly group: T.Group;
  ready = false;
  private rings: Ring[] = [];
  private orbs: Orb[] = [];
  private readonly mats: T.Material[] = [];
  private readonly geos: T.BufferGeometry[] = [];
  private frames = 0;
  constructor(private readonly THREE: Three, private readonly shared: Shared, private readonly root: HTMLElement, private readonly st: Staging) {
    this.group = new THREE.Group();
  }
  prepare() {
    if (this.ready) return;
    const THREE = this.THREE, seg = this.st.shader === "full" ? 120 : 64, tube = 3.5 / 38;
    const trackGeo = new THREE.TorusGeometry(1, tube, 8, seg); this.geos.push(trackGeo);
    const haloGeo = new THREE.RingGeometry(1 - tube * 3.4, 1 + tube * 3.4, seg, 1); this.geos.push(haloGeo);
    const dotGeo = new THREE.SphereGeometry(1, 16, 8); this.geos.push(dotGeo);
    // 친구 점: 문턱 아래 회색, 호 다음에 그린다(renderOrder 2 — 호가 점 위에 더해져 희어지지 않게).
    const dotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(RING_DOT_HDR, RING_DOT_HDR, RING_DOT_HDR), transparent: true, depthWrite: false, depthTest: false }); this.mats.push(dotMat);
    const gold = new THREE.Color().setRGB(RING_GOLD_HDR[0], RING_GOLD_HDR[1], RING_GOLD_HDR[2]);
    for (const el of this.root.querySelectorAll('[data-gl="s3-ring"]')) {
      const pct = Number((el as HTMLElement).dataset.pct ?? 0), fr = (el as HTMLElement).dataset.fr, arcA = (Math.PI * 2 * pct) / 100;
      const g = new THREE.Group();
      const arcGeo = new THREE.TorusGeometry(1, tube, 10, Math.max(8, Math.round(seg * pct / 100)), arcA); this.geos.push(arcGeo);
      const uDraw = { value: 1 }, uAlpha = { value: 1 }, uArc = { value: arcA };
      const arcMat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: gold }, uAlpha, uTime: this.shared.uTime, uFull: { value: this.st.shader === "full" ? 1 : 0 }, uMotion: this.shared.uMotion, uDraw },
        vertexShader: FRESNEL_VS, fragmentShader: RING_FS, ...ADD(THREE) });
      const haloMat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: lin(THREE, GOLD) }, uAlpha, uArc, uDraw, uIn: { value: tube * 1.2 }, uOut: { value: tube * 3.4 } },
        vertexShader: FRESNEL_VS, fragmentShader: HALO_FS, ...ADD(THREE) });
      const trackMat = new THREE.ShaderMaterial({ uniforms: { uAlpha, uArc, uDraw }, vertexShader: FRESNEL_VS, fragmentShader: TRACK_FS, transparent: true, depthWrite: false, depthTest: false });
      const track = new THREE.Mesh(trackGeo, trackMat), halo = new THREE.Mesh(haloGeo, haloMat), arc = new THREE.Mesh(arcGeo, arcMat);
      arc.renderOrder = 1;
      g.add(track, halo, arc);
      if (fr) { const a = (Number(fr) / 100) * Math.PI * 2, dot = new THREE.Mesh(dotGeo, dotMat); dot.position.set(Math.cos(a), Math.sin(a), 0.05); dot.scale.setScalar(4.5 / 38); dot.renderOrder = 2; g.add(dot); }
      g.rotation.order = "ZXY";
      this.group.add(g); this.rings.push({ el, group: g, mats: [arcMat, haloMat, trackMat], uDraw, seen: null });
    }
    const orbGeo = new THREE.SphereGeometry(1, this.st.shader === "full" ? 40 : 24, this.st.shader === "full" ? 24 : 14); this.geos.push(orbGeo);
    for (const el of this.root.querySelectorAll('[data-gl="s3-orb"]')) {
      const e = (el as HTMLElement).dataset.el as El, n = Number((el as HTMLElement).dataset.n ?? 0);
      const mat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: lin(THREE, ELEMENT_COLOR[e] ?? "#FFFFFF") }, uAlpha: { value: 1 }, uFill: { value: n > 0 ? 1 : 0 }, uBright: { value: 0.55 + Math.min(n, 4) * 0.22 }, uTime: this.shared.uTime, uFull: { value: this.st.shader === "full" ? 1 : 0 }, uMotion: this.shared.uMotion },
        vertexShader: FRESNEL_VS, fragmentShader: ORB_FS, ...ADD(THREE) });
      const mesh = new THREE.Mesh(orbGeo, mat); mesh.frustumCulled = false;
      this.group.add(mesh); this.orbs.push({ el, mesh, mat, n, seen: null });
    }
    this.ready = true;
  }
  update(f: Frame): boolean {
    let moving = false;
    const first = this.frames++ === 0;
    for (const r of this.rings) {
      const svg = r.el.querySelector("svg"), b = boxOf(svg, f);
      r.group.visible = onScreen(b, f);
      if (!r.group.visible || !b) continue;
      const R = (b.w / 88) * 38;
      r.seen = enterStep(r.seen, b.top, b.bottom, f.H, f.t, first, frameShown(r.el));
      r.uDraw.value = enterK(r.seen, f.t, f.motion, 1.4);
      r.group.position.set(b.x, b.y, 0);
      r.group.scale.set(-R, R, R);
      r.group.rotation.set(f.motion ? 0.22 * Math.sin(f.t * 0.5 + b.x * 0.01) : 0, f.motion ? 0.3 * Math.sin(f.t * 0.37 + b.y * 0.01) : 0.25, -Math.PI / 2);
      moving ||= f.motion;
    }
    for (const o of this.orbs) {
      const ball = o.el.querySelector("i"), b = boxOf(ball, f);
      o.mesh.visible = onScreen(b, f);
      if (!o.mesh.visible || !b) continue;
      o.seen = enterStep(o.seen, b.top, b.bottom, f.H, f.t, first, frameShown(o.el));
      const k = enterK(o.seen, f.t, f.motion, 1.1);
      o.mesh.position.set(b.x, b.y, 0); o.mesh.scale.setScalar((b.w / 2) * (0.4 + 0.6 * k));
      o.mesh.rotation.y = f.t * 0.4; o.mat.uniforms.uAlpha.value = k;
      moving ||= f.motion;
    }
    this.group.visible = this.rings.some(r => r.group.visible) || this.orbs.some(o => o.mesh.visible);
    return moving;
  }
  dispose() { this.mats.forEach(m => m.dispose()); this.rings.forEach(r => r.mats.forEach(m => m.dispose())); this.orbs.forEach(o => o.mat.dispose()); this.geos.forEach(g => g.dispose()); this.group.removeFromParent(); }
}

/* ---------- S4 만세력 · 명반 ---------- */

/** 유리 기둥 한 면의 밝기 상한(Rec.709). 앞뒤 두 면이 더해져도(× 2) 빛 번짐 문턱(post.ts BLOOM.threshold 0.62) 아래 —
 *  기둥 빛이 번져 칸 위아래 글자(십신 · 기둥 이름)를 덮지 않는다(R-1.2 F: 판 바탕을 비우자 번짐이 글자를 씻던 것). 색상은 그대로, 밝기만 묶는다. */
export const GLASS_CAP = 0.3;
const GLASS_FS = /* glsl */ `
uniform vec3 uTop, uBot; uniform float uAlpha, uTime, uFull, uMotion; varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  float fr = pow(1.0 - abs(dot(vN, vV)), 1.6);
  float t = clamp(vP.y + 0.5, 0.0, 1.0);
  vec3 c = mix(uBot, uTop, smoothstep(0.35, 0.65, t));
  float shine = uFull * uMotion * 0.5 * exp(-pow((fract(t - uTime * 0.18) - 0.5) * 8.0, 2.0));
  vec3 col = c * (0.16 + 0.8 * fr + shine) * uAlpha;
  col *= min(1.0, ${GLASS_CAP.toFixed(2)} / max(dot(col, vec3(0.2126, 0.7152, 0.0722)), 1e-4));
  gl_FragColor = vec4(col, 1.0);
}`;
const HWA_COLOR: Readonly<Record<string, string>> = { rok: ELEMENT_COLOR.wood, gwon: ELEMENT_COLOR.earth, gwa: ELEMENT_COLOR.water, gi: ELEMENT_COLOR.fire };

class S4 implements BookScene {
  readonly id = "S4" as const;
  readonly group: T.Group;
  ready = false;
  private pillars: { el: HTMLElement; mesh: T.Mesh; mat: T.ShaderMaterial; seen: number | null }[] = [];
  private frames = 0;
  private beams: Beam[] = [];
  private stars: Glow[] = [];
  private boxGeo: T.BoxGeometry | null = null;
  constructor(private readonly THREE: Three, private readonly shared: Shared, private readonly root: HTMLElement, private readonly st: Staging) {
    this.group = new THREE.Group();
  }
  prepare() {
    if (this.ready) return;
    const THREE = this.THREE;
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-gl="s4-pillar"]')) {
      const top = ELEMENT_COLOR[el.dataset.el as El] ?? "#FFFFFF", bot = ELEMENT_COLOR[el.dataset.el2 as El] ?? top;
      const mat = new THREE.ShaderMaterial({ uniforms: { uTop: { value: lin(THREE, top) }, uBot: { value: lin(THREE, bot) }, uAlpha: { value: 1 }, uTime: this.shared.uTime, uFull: { value: this.st.shader === "full" ? 1 : 0 }, uMotion: this.shared.uMotion },
        vertexShader: FRESNEL_VS, fragmentShader: GLASS_FS, ...ADD(THREE), side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(this.boxGeo, mat); mesh.frustumCulled = false;
      this.group.add(mesh); this.pillars.push({ el, mesh, mat, seen: null });
    }
    this.beams = Array.from({ length: 4 }, () => new Beam(THREE, this.shared));
    this.stars = Array.from({ length: 4 }, () => new Glow(THREE, VIOLET, 5));
    this.group.add(...this.beams.map(b => b.mesh), ...this.stars.map(s => s.mesh));
    this.ready = true;
  }
  update(f: Frame): boolean {
    const THREE = this.THREE;
    let moving = false;
    const first = this.frames++ === 0;
    for (const p of this.pillars) {
      const cells = p.el.querySelectorAll("div"), a = boxOf(cells[0] ?? null, f), b = boxOf(cells[cells.length - 1] ?? null, f);
      const vis = onScreen(a, f) || onScreen(b, f);
      p.mesh.visible = vis && !!a && !!b;
      if (!p.mesh.visible || !a || !b) continue;
      p.seen = enterStep(p.seen, a.top, b.bottom, f.H, f.t, first, frameShown(p.el));
      const k = enterK(p.seen, f.t, f.motion, 1.3);
      // 칸(2D)은 3D 모드에서도 끔과 같은 불투명 바탕이다(R-1.2 B — 글자 대비 그대로). 유리 기둥은 칸 둘레보다 조금 크게(가로 × 1.08 · 위아래 + 6px) 세워 칸 가장자리 빛으로 보인다.
      // 깊이 16: 돌린 기둥(0.35 ± 0.08 rad)의 화면 폭(약 79px)이 기둥 사이 간격(82px)보다 좁아 이웃 기둥 빛이 겹쳐 번짐 문턱을 넘지 않는다(R-1.2 F).
      const top = a.y + a.h / 2 + 6, bottom = b.y - b.h / 2 - 6, h = (top - bottom) * Math.max(0.02, k);
      p.mesh.position.set(a.x, bottom + h / 2, -24); p.mesh.scale.set(a.w * 1.08, h, 16);
      p.mesh.rotation.y = f.motion ? 0.35 + 0.08 * Math.sin(f.t * 0.6 + a.x * 0.02) : 0.35;
      moving ||= f.motion;
    }
    // 명반(R-1.2 B): 2D 그림(원판 · 12칸 · 삼방사정 세모 · 맞은편 점선 · 사화 별)은 3D 모드에서도 그대로 있고, 3D는 그 선 위에 빛줄기 · 별 자리에 별빛만 더한다.
    // 자리는 2D 그림과 같은 식 — 다이얼 가운데에서 각도(궁 data-a + 지금 회전) · 반지름(data-tri-r 세모 꼭짓점 · data-rim-r 사화 별). 회전은 돌아가는 중에도 .dial의 계산된 transform을 읽는다.
    const dial = f.root.querySelector<HTMLElement>('[data-gl="s4-dial"]'), db = boxOf(dial, f);
    const showDial = onScreen(db, f);
    this.beams.forEach(b => b.hide()); this.stars.forEach(s => (s.mesh.visible = false));
    if (showDial && dial && db) {
      const m = new DOMMatrixReadOnly(getComputedStyle(dial.firstElementChild ?? dial).transform);
      const rot = (Math.atan2(m.b, m.a) * 180) / Math.PI, triR = Number(dial.dataset.triR ?? 96), rimR = Number(dial.dataset.rimR ?? 150);
      const at = (a: number, r: number) => { const t = ((a + rot) * Math.PI) / 180; return [db.x + r * Math.sin(t), db.y + r * Math.cos(t)] as const; };
      const ps = [...dial.querySelectorAll<HTMLElement>("[data-p]")].map(el => ({ a: Number(el.dataset.a ?? 0), role: el.dataset.role, hwa: el.dataset.hwa }));
      const life = ps.find(p => p.role === "life");
      if (life) {
        const L = at(life.a, triR), S1 = at(life.a + 120, triR), S2 = at(life.a + 240, triR), O = at(life.a + 180, triR);
        const draw = f.motion ? 0.75 + 0.25 * Math.sin(f.t * 1.6) : 1, full = this.st.shader === "full";
        this.beams[0].set(THREE, L[0], L[1], S1[0], S1[1], 5, VIOLET, 0.9 * draw, full);
        this.beams[1].set(THREE, L[0], L[1], S2[0], S2[1], 5, VIOLET, 0.9 * draw, full);
        this.beams[2].set(THREE, S1[0], S1[1], S2[0], S2[1], 4, VIOLET, 0.45, false);
        this.beams[3].set(THREE, L[0], L[1], O[0], O[1], 3, VIOLET, 0.35, false);
      }
      ps.filter(p => p.hwa).slice(0, 4).forEach((p, i) => {
        const tw = f.motion ? 0.75 + 0.25 * Math.sin(f.t * 2.4 + i * 1.7) : 1, [x, y] = at(p.a, rimR);
        this.stars[i].color(THREE, HWA_COLOR[p.hwa!] ?? GOLD); this.stars[i].set(x, y, 30, 0.95 * tw);
      });
      moving ||= f.motion;
    }
    return moving;
  }
  dispose() { this.boxGeo?.dispose(); this.pillars.forEach(p => p.mat.dispose()); this.beams.forEach(b => b.dispose()); this.stars.forEach(s => s.dispose()); this.group.removeFromParent(); }
}

/* ---------- S5 네 줄기 빛 ---------- */

const ORIGIN: Readonly<Record<Sight, readonly [number, number]>> = { measure: [-0.08, 0.06], myeongri: [1.08, 0.06], ziwei: [-0.08, 0.94], mbti: [1.08, 0.94] };
const LEVEL_LIGHT: Readonly<Record<string, number>> = { strong: 1, medium: 0.72, split: 0.55, solo: 0.42, gap: 0.42 };

class S5 implements BookScene {
  readonly id = "S5" as const;
  readonly group: T.Group;
  ready = true;
  private readonly beams: Beam[];
  private readonly glows: Glow[];
  constructor(private readonly THREE: Three, shared: Shared, private readonly st: Staging) {
    this.group = new THREE.Group();
    this.beams = Array.from({ length: 12 }, () => new Beam(THREE, shared));
    this.glows = Array.from({ length: 10 }, () => new Glow(THREE, GOLD, 5));
    this.group.add(...this.beams.map(b => b.mesh), ...this.glows.map(g => g.mesh));
  }
  prepare() {}
  update(f: Frame): boolean {
    const THREE = this.THREE;
    this.beams.forEach(b => b.hide()); this.glows.forEach(g => (g.mesh.visible = false));
    const zones = [...f.root.querySelectorAll('[data-scene="S5"]')].map(z => boxOf(z, f)).filter((b): b is Box => onScreen(b, f, 0));
    if (!zones.length) { this.group.visible = false; return false; }
    this.group.visible = true;
    // 화면 가운데에 가까운 카드 셋까지.
    const cards = [...f.root.querySelectorAll<HTMLElement>('[data-gl="s5-card"]')]
      .map(el => ({ el, b: boxOf(el, f) })).filter((c): c is { el: HTMLElement; b: Box } => onScreen(c.b, f, -40))
      .sort((p, q) => Math.abs(p.b.y) - Math.abs(q.b.y)).slice(0, 3);
    let bi = 0, gi = 0;
    for (const c of cards) {
      const at = boxOf(c.el.querySelector("[data-gl-at]"), f) ?? { x: c.b.x - c.b.w / 2 + 44, y: c.b.y + c.b.h / 2 - 34 } as Box;
      const center = 1 - Math.min(1, Math.abs(c.b.y) / (f.H * 0.6));
      const light = (LEVEL_LIGHT[c.el.dataset.level ?? "solo"] ?? 0.4) * center;
      const same = (c.el.dataset.sights ?? "").split(",").filter(Boolean) as Sight[];
      const against = new Set((c.el.dataset.against ?? "").split(",").filter(Boolean));
      for (const x of SIGHTS) {
        if (bi >= this.beams.length) break;
        const [ox, oy] = ORIGIN[x], ax = ox * f.W - f.W / 2, ay = f.H / 2 - oy * f.H;
        if (same.includes(x)) this.beams[bi++].set(THREE, ax, ay, at.x, at.y, 7, SIGHT_COLOR[x], 0.75 * light, this.st.shader === "full");
        else if (against.has(x)) { const k = 0.55; this.beams[bi++].set(THREE, ax, ay, ax + (at.x - ax) * k, ay + (at.y - ay) * k, 5, SIGHT_COLOR[x], 0.3 * light, false); }
      }
      if (gi < this.glows.length) { this.glows[gi].color(THREE, GOLD); this.glows[gi++].set(at.x, at.y, 40 + 60 * light, 0.9 * light); }
    }
    for (const el of f.root.querySelectorAll<HTMLElement>('[data-gl="s5-row"]')) {
      if (gi >= this.glows.length) break;
      const b = boxOf(el, f);
      if (!onScreen(b, f, 0)) continue;
      const n = (el.dataset.marks ?? "").split(",").filter(m => m === "same").length;
      this.glows[gi].color(THREE, GOLD); this.glows[gi++].set(b.x - b.w / 2 - 8, b.y, 14 + n * 8, 0.25 + n * 0.18);
    }
    return f.motion;
  }
  dispose() { this.beams.forEach(b => b.dispose()); this.glows.forEach(g => g.dispose()); this.group.removeFromParent(); }
}

/* ---------- S6 홀로그램 카드 ---------- */

// 박(R-1.2 C): 카드 대각선(왼쪽 아래 → 오른쪽 위, k = (u + v) / 2) 위의 좁은 띠 둘 — 보라(uA)와 금(uB)이 섞이지 않게 HOLO_GAP만큼 떨어져 따로 지나간다.
// 기울기(uTx · uTy)가 두 띠의 가운데를 같이 옮긴다. 띠 꼴은 exp(-x⁴)(가운데는 차고 가장자리는 가파름 — 옅은 꼬리가 넓게 올리브 · 주황으로 번지지 않게), |x| > 1.6이면 0.
// 바탕: 카드 그림(2D 카드와 같은 색으로 그린 캔버스)을 후처리 역산(tone.ts unTone)으로 되돌려, 띠 밖은 2D 카드 원래 색 그대로 보인다(예전: 바탕 × 0.62 + 넓은 띠 = 카드 전체가 올리브색).
// 한 픽셀 밝기(Rec.709)는 0.56에서 묶어 빛 번짐 문턱(0.62) 아래에 둔다 — 반복 줄 · 무지개 · 반짝이 없음(3.4).
export const HOLO = { gap: 0.12, width: 0.04, peak: 0.55 } as const;
const HOLO_FS = /* glsl */ `
uniform sampler2D uMap; uniform vec3 uA, uB; uniform float uTx, uTy, uAlpha; varying vec2 vUv;
${TONE_INV_GLSL}
float foil(float k, float c) { float x = (k - c) / ${HOLO.width}; return abs(x) < 1.6 ? exp(-x * x * x * x) : 0.0; }
void main() {
  vec4 base = texture2D(uMap, vUv);
  float k = (vUv.x + vUv.y) * 0.5, c = 0.5 + uTx * 0.018 - uTy * 0.012;
  vec3 col = unTone(base.rgb) + (uA * foil(k, c - ${HOLO.gap}) + uB * foil(k, c + ${HOLO.gap})) * ${HOLO.peak} * base.a;
  col *= min(1.0, 0.56 / max(dot(col, vec3(0.2126, 0.7152, 0.0722)), 1e-4));
  gl_FragColor = vec4(col * uAlpha, base.a * uAlpha);
}`;

/** 2D 카드 면 바탕(book.module.css .fateFace: color-mix(in srgb, var(--violet) 8%, var(--ink)))과 같은 색. */
export const CARD_FACE = (() => {
  const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const v = hex(VIOLET), k = hex(FREE_TOKENS["--ink"]);
  return `rgb(${v.map((x, i) => Math.round(x * 0.08 + k[i] * 0.92)).join(",")})`;
})();

function cardFace(name: string, numeral: string, font: string, back: boolean): HTMLCanvasElement {
  const W = 400, H = 600, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const rr = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  g.fillStyle = CARD_FACE; rr(0, 0, W, H, 36); g.fill(); // 2D .fateFace 바탕과 같은 색(보라 8% + 먹)
  g.lineWidth = 3; g.strokeStyle = "rgba(197,155,255,0.7)"; rr(1.5, 1.5, W - 3, H - 3, 35); g.stroke();
  const s = W / 168;
  g.save(); g.scale(s, s); g.strokeStyle = VIOLET; g.fillStyle = "#E9E1FF";
  if (!back) {
    let seed = 7; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < 34; i++) { const x = 8 + rnd() * 152, y = 10 + rnd() * 120, r = 0.6 + rnd() * 1.6; rnd(); g.globalAlpha = 0.7; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1; g.lineWidth = 2; g.beginPath(); g.moveTo(24, 150); g.quadraticCurveTo(84, 70, 144, 150); g.stroke();
    g.lineWidth = 1.2; g.globalAlpha = 0.6; g.beginPath(); for (const [x, y] of [[24, 150], [144, 150], [54, 116], [84, 104], [114, 116]]) { g.moveTo(x, y); g.lineTo(x, 176); } g.stroke();
    g.globalAlpha = 1; g.lineWidth = 1.5; g.beginPath(); g.moveTo(12, 176); g.lineTo(156, 176); g.stroke();
  } else {
    g.globalAlpha = 0.5; g.lineWidth = 1; g.strokeRect(10, 10, 148, 232);
    g.globalAlpha = 1; g.lineWidth = 1.2; g.beginPath(); g.arc(84, 126, 34, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 0.5; g.beginPath(); g.arc(84, 126, 20, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 0.6; g.beginPath(); for (const [a, b, x, y] of [[84, 70, 84, 92], [84, 160, 84, 182], [28, 126, 50, 126], [118, 126, 140, 126]]) { g.moveTo(a, b); g.lineTo(x, y); } g.stroke();
  }
  g.restore();
  if (!back) {
    g.textAlign = "center"; g.fillStyle = "#F2F2F2"; g.font = `700 56px ${font}`; g.fillText(name, W / 2, H - 78);
    g.fillStyle = VIOLET; g.font = `600 22px ${font}`; (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "4px"; g.fillText(numeral, W / 2, H - 40);
  }
  return c;
}

class S6 implements BookScene {
  readonly id = "S6" as const;
  readonly group: T.Group;
  ready = false;
  private readonly pivot: T.Group;
  private meshes: T.Mesh[] = [];
  private mats: T.ShaderMaterial[] = [];
  private tex: T.Texture[] = [];
  private geo: T.PlaneGeometry | null = null;
  private flip = 0;
  private busy = false;
  constructor(private readonly THREE: Three, private readonly root: HTMLElement, private readonly name: string, private readonly numeral: string) {
    this.group = new THREE.Group(); this.pivot = new THREE.Group(); this.group.add(this.pivot);
  }
  prepare() {
    if (this.ready || this.busy) return;
    this.busy = true;
    const font = getComputedStyle(this.root).fontFamily || "sans-serif";
    const build = () => {
      const THREE = this.THREE;
      this.geo = new THREE.PlaneGeometry(1, 1);
      for (const back of [false, true]) {
        const t = new THREE.CanvasTexture(cardFace(this.name, this.numeral, font, back)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.tex.push(t);
        const m = new THREE.ShaderMaterial({ uniforms: { uMap: { value: t }, uA: { value: lin(THREE, VIOLET) }, uB: { value: lin(THREE, GOLD) }, uTx: { value: 0 }, uTy: { value: 0 }, uAlpha: { value: 1 } },
          vertexShader: FRESNEL_VS, fragmentShader: HOLO_FS, transparent: true, depthWrite: false, depthTest: false });
        const mesh = new THREE.Mesh(this.geo, m); mesh.frustumCulled = false;
        if (back) mesh.rotation.y = Math.PI;
        this.pivot.add(mesh); this.meshes.push(mesh); this.mats.push(m);
      }
      this.ready = true;
    };
    (document.fonts?.ready ?? Promise.resolve()).then(build, build);
  }
  update(f: Frame): boolean {
    const el = f.root.querySelector<HTMLElement>('[data-gl="s6-card"]'), b = boxOf(el, f);
    const vis = this.ready && onScreen(b, f);
    this.group.visible = vis;
    if (!vis || !b || !el) return false;
    const tx = Number(el.dataset.tx ?? 0), ty = Number(el.dataset.ty ?? 0), flip = Number(el.dataset.flip ?? 0);
    this.flip = f.motion ? this.flip + (flip - this.flip) * Math.min(1, f.dt * 7) : flip;
    this.group.position.set(b.x, b.y, 0);
    this.pivot.scale.set(b.w, b.h, 1);
    this.pivot.rotation.set((-ty * Math.PI) / 180, (tx * Math.PI) / 180 + this.flip * Math.PI, 0);
    // 앞 · 뒤 판: 지금 보이는 면만(반대 면은 숨김 — 깊이 시험 없이 겹치지 않게).
    const facing = Math.cos(this.pivot.rotation.y) * Math.cos(this.pivot.rotation.x) >= 0;
    this.meshes[0].visible = facing; this.meshes[1].visible = !facing;
    for (const m of this.mats) { m.uniforms.uTx.value = tx; m.uniforms.uTy.value = ty; }
    return f.motion || Math.abs(flip - this.flip) > 0.002;
  }
  dispose() { this.geo?.dispose(); this.mats.forEach(m => m.dispose()); this.tex.forEach(t => t.dispose()); this.group.removeFromParent(); }
}

/* ---------- 만들기 ---------- */

export type SceneInput = { THREE: Three; shared: Shared; root: HTMLElement; seed: number; staging: Staging; fate: { name: string; numeral: string } };
export function buildScene(id: SceneId, x: SceneInput): BookScene {
  switch (id) {
    case "S1": return new S1(x.THREE, x.shared, x.seed, x.staging);
    case "S2": return new S2(x.THREE, x.shared, x.seed, x.staging);
    case "S3": return new S3(x.THREE, x.shared, x.root, x.staging);
    case "S4": return new S4(x.THREE, x.shared, x.root, x.staging);
    case "S5": return new S5(x.THREE, x.shared, x.staging);
    case "S6": return new S6(x.THREE, x.root, x.fate.name, x.fate.numeral);
  }
}
export function isGalaxyScene(s: BookScene): s is BookScene & { limit(count: number): void } { return s.id === "S1"; }

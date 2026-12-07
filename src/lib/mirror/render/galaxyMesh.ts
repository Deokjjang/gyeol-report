/**
 * 은하 → 입자(REDESIGN-01 1.2 · 1.3 · 15.1). growth.ts fillGrowth가 만든 입자(완성 은하 + 사다리 「이전 자리」)를 THREE.Points 두 벌(빛 = 더하기 섞기, 먼지 = 일반 섞기로 별 앞)로 그린다.
 *  - 사다리(19.3): setN(n)이 growthState(n)을 uGrow · uGrow2로 넘기고, GROW_VS가 이전 자리 → 완성 자리를 보간한다(n = 85는 완성 은하 그대로). 그리는 수는 growthDraw(n).
 *  - vertex: 크기 = 기본 크기 × 밝기 × 거리 감쇠 × DPR. 화면 지름이 1.5 기기 px 아래면 1.5에 고정하고 밝기만 (지름/1.5)²로 줄인다(반짝이다 깨지지 않게).
 *  - fragment: 원형 가우시안 exp(-r²·4.5) + 가운데 심(r < 0.25에서 +0.35), r > 1은 버림 — 점 네모 가장자리는 0.
 *  - 움직임: 차등 회전(팽대부 · 헤일로는 안쪽이 빠르고, 팔 무늬는 함께 돌아 감기지 않는다. 한 바퀴 약 120초), 반짝임은 밝은 별만(3~7초).
 *  - 입자는 시간을 나눠 채운다(fill: 한 프레임 예산 안에서만) — 120명 하늘을 열 때 긴 프레임이 생기지 않게.
 *  - 입자 i는 (시드, i)로만 정해지므로 앞 n개만 그리면 같은 은하를 n개로 그린 것: 품질 단계를 내릴 때 다시 만들지 않고 그리는 수만 줄인다(밝기는 uGain으로 맞춘다).
 */
import type * as T from "three";
import { dustCount, galaxyGlow, makeParticles, PK, preGalaxy, type GalaxyParams, type Particles } from "../galaxy";
import { fillGrowth, GAS_BRIGHT, GAS_SIZE, growthDraw, growthGlow, growthState, makeGrowth, type GrowthParticles, type GrowthState } from "../growth";
import { hash32, seededRandom } from "../hash";

export type Three = typeof T;
/** 모든 은하가 같이 쓰는 값(한 객체를 넘겨 공유). */
export type Shared = { uTime: T.IUniform<number>; uPx: T.IUniform<number>; uDpr: T.IUniform<number>; uTwinkle: T.IUniform<number>; uMotion: T.IUniform<number> };
/** 은하 하나의 값. */
export type GalaxyUniforms = { uGather: T.IUniform<number>; uSpin: T.IUniform<number>; uOmega: T.IUniform<number>; uGain: T.IUniform<number>; uAlpha: T.IUniform<number>; uPulse: T.IUniform<number>; uStar: T.IUniform<number> };
/** 사다리 값(growth.ts growthState, 19.3): uGrow = (e 모임, s 별 켜짐, m 성운, a 팔), uGrow2 = (g 거대 은하, b 성운 탄생, 큰 순간 밝기 더함, f 첫 별 점화). */
export type GrowUniforms = GalaxyUniforms & { uGrow: T.IUniform<T.Vector4>; uGrow2: T.IUniform<T.Vector4> };

/** 나선 한 바퀴 약 120초. */
export const OMEGA = (Math.PI * 2) / 120;
/** 입자 수 → 밝기 보정 기준(이 수일 때 1). */
const GAIN_REF = 20000;
/** 반짝임 세기(R6 21.2 g — 가만히 있을 때 흔들림을 크게 줄임, 0.45 → 0.12). */
export const TWINKLE = 0.12;
/**
 * 점 최소 지름(R6 21.2 f — 화면 배율에 맞춤): CSS 0.75px(= 기기 px 0.75 × DPR, 최소 1 버퍼 px). 그보다 작으면 그 크기에 고정하고 밝기만 (지름/최소)²로 줄인다.
 * 예전에는 버퍼 1.5px 고정이라 DPR 1(low 등급)에서 CSS 1.5px — 맥(DPR 2)의 두 배 동그라미가 됐다.
 */
export const minPointPx = (dpr: number): number => Math.max(1, 0.75 * dpr);
const MIN_PX_GLSL = "float mn = max(1.0, 0.75 * uDpr); if (px < mn) { alpha *= px * px / (mn * mn); px = mn; }";

export const POINT_VS = /* glsl */ `
attribute vec3 aCloud; attribute vec3 aColor; attribute float aSize; attribute vec3 aMeta;
uniform float uTime, uPx, uDpr, uTwinkle, uMotion, uGather, uSpin, uOmega, uGain, uAlpha, uPulse, uStar;
varying vec3 vColor; varying float vAlpha;
void main() {
  vec3 p = mix(aCloud, position, uGather);
  float kind = aMeta.x;
  float r = length(p.xy);
  // 차등 회전: 팽대부(4) · 헤일로(5)는 안쪽일수록 빠르게, 팔 · 별무리 · 안개 · 먼지(무늬)는 함께 돈다.
  float w = uOmega * (1.0 + step(3.5, kind) * 1.4 * exp(-r / 0.18));
  float a = uSpin + uTime * w * uMotion;
  float c = cos(a), s = sin(a);
  p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y) * (1.0 + uPulse * 0.04);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = max(0.05, -mv.z);
  bool dust = abs(kind - 1.0) < 0.5;
  // 밝기: 보통 입자는 입자 수 보정(uGain), 밝은 별은 그대로. 반짝임은 밝은 별만(주기 aMeta.y초).
  float bright = dust ? 1.0 : mix(uGain, 1.0, aMeta.z);
  float tw = aMeta.y > 0.0 ? 1.0 + uTwinkle * uMotion * ${TWINKLE.toFixed(2)} * sin(6.2831853 * uTime / aMeta.y + aMeta.y * 17.0) : 1.0;
  float px = aSize * uStar * uPx / depth * uDpr * (dust ? 1.0 : mix(1.0, 1.35, aMeta.z));
  float alpha = uAlpha * (dust ? aMeta.z * smoothstep(0.6, 1.0, uGather) : 1.0);
  ${MIN_PX_GLSL}
  gl_PointSize = min(px, 96.0);
  vColor = aColor * bright * tw;
  vAlpha = alpha;
}`;
export const POINT_FS = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  // 원형 가우시안(가장자리 r = 1에서 정확히 0) + 가운데 심.
  float g = (exp(-r2 * 4.5) - 0.011109) / 0.988891;
  float a = g + 0.35 * (1.0 - smoothstep(0.2, 0.25, sqrt(r2)));
  gl_FragColor = vec4(vColor, a * vAlpha);
}`;
/**
 * 사다리 입자(REDESIGN-01 15.1, growth.ts growthPoint와 같은 식): 이전 자리(aCloud — 별 심 · 성운 가스 · 풀린 팔) → 완성 은하 자리(position)를 팔 값 A로 섞는다.
 * 역할 aRole = (0 심 · 1 가스 · 2 은하 별 · 3 먼지, 나타나는 차례, 심 표시 2 흰 심 · 1 흰빛 · 0 후광). 이전 색(aPcol)은 입자 수 보정 없이 그대로(값에 이미 들어 있다).
 */
export const GROW_VS = /* glsl */ `
attribute vec3 aCloud; attribute vec3 aColor; attribute float aSize; attribute vec3 aMeta; attribute vec3 aPcol; attribute float aPsize; attribute vec3 aRole;
uniform float uTime, uPx, uDpr, uTwinkle, uMotion, uSpin, uOmega, uGain, uAlpha, uPulse, uStar;
uniform vec4 uGrow; uniform vec4 uGrow2;
varying vec3 vColor; varying float vAlpha; varying float vSoft;
void main() {
  float e = uGrow.x, s = uGrow.y, m = uGrow.z, a = uGrow.w, g = uGrow2.x, b = uGrow2.y, boost = uGrow2.z, f = uGrow2.w;
  float A = a * a * (3.0 - 2.0 * a), role = aRole.x, ord = aRole.y, pf = aRole.z;
  vec3 q = aCloud; float preA = 1.0, preS = aPsize, preB = 1.0; vSoft = 0.0;
  if (role < 0.5) {
    q *= 1.0 + 0.5 * m + 0.3 * s;
    preA = pf > 1.5 ? 0.85 + 0.15 * max(e, f) : max((pf > 0.5 ? 0.45 : 0.55) * m * b, f);
    preS *= (1.0 + 0.2 * m) * (1.0 - 0.4 * s) * (pf > 1.5 ? 1.0 + 0.6 * (1.0 - f) : 1.0); preB = (0.7 + 0.3 * f) * (1.0 - 0.6 * s) * (1.0 + boost);
  } else if (role < 1.5) {
    q *= mix(2.6 - 2.45 * e, 0.45 + 0.35 * m, b);
    float grain = (0.35 + 0.55 * e) * step(ord, 0.4) * (1.0 - b);
    float neb = smoothstep(ord * 0.9, ord * 0.9 + 0.1, 0.3 + 0.7 * m) * b * (1.0 - 0.75 * s);
    preA = grain + neb; preS = mix(2.6, preS * ${GAS_SIZE.toFixed(2)}, b); preB = mix(9.0, ${GAS_BRIGHT.toFixed(2)} * (1.2 + 0.3 * m + boost), b);
    vSoft = b * (1.0 - A);
  } else if (role > 2.5) { preA = 0.0; }
  float vis = (role > 1.5 && role < 2.5) ? smoothstep(ord - 0.04, ord, 0.35 * s + 0.25 * a + 0.4 * g + 0.001) : 1.0;
  float tw0 = (role > 0.5 && role < 2.5) ? (1.0 - A) * 1.6 : 0.0, c0 = cos(tw0), s0 = sin(tw0);
  q.xy = vec2(c0 * q.x - s0 * q.y, s0 * q.x + c0 * q.y);
  vec3 p = mix(q, position * (0.7 + 0.3 * g), A);
  float kind = aMeta.x, r = length(p.xy);
  // 차등 회전은 은하가 된 뒤(A)만 — 성운 · 별 · 별 무리는 통째로 천천히 돈다(R6 21.2 g: 알갱이가 서로 미끄러지며 꿈틀대지 않게).
  float w = uOmega * (1.0 + step(3.5, kind) * 1.4 * exp(-r / 0.18) * A);
  float ang = uSpin + uTime * w * uMotion, c = cos(ang), sn = sin(ang);
  p.xy = vec2(c * p.x - sn * p.y, sn * p.x + c * p.y) * (1.0 + uPulse * 0.04);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = max(0.05, -mv.z);
  bool dust = role > 2.5;
  float bright = dust ? 1.0 : mix(uGain, 1.0, aMeta.z) * (1.0 + boost * 0.5 * (1.0 - g)) * (0.7 + 0.3 * g);
  float tw = aMeta.y > 0.0 ? 1.0 + uTwinkle * uMotion * ${TWINKLE.toFixed(2)} * sin(6.2831853 * uTime / aMeta.y + aMeta.y * 17.0) : 1.0;
  float size = mix(preS, aSize * (dust ? 1.0 : mix(1.0, 1.35, aMeta.z)), A);
  float px = size * uStar * uPx / depth * uDpr;
  float alpha = uAlpha * mix(preA, dust ? aMeta.z : 1.0, A) * vis;
  ${MIN_PX_GLSL}
  gl_PointSize = min(px, 96.0);
  vColor = mix(aPcol * preB, aColor * bright * tw, A);
  vAlpha = alpha;
}`;
/** 사다리 점(R6): 보통 점은 POINT_FS와 같고, 성운 가스(vSoft)는 심 없는 넓은 가우시안 — 점이 아니라 번진 가스로 보인다. */
export const GROW_FS = /* glsl */ `
varying vec3 vColor; varying float vAlpha; varying float vSoft;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float g = (exp(-r2 * 4.5) - 0.011109) / 0.988891;
  float a = g + 0.35 * (1.0 - smoothstep(0.2, 0.25, sqrt(r2)));
  float soft = exp(-r2 * 2.2) * (1.0 - r2) * 0.7;
  gl_FragColor = vec4(vColor, mix(a, soft, vSoft) * vAlpha);
}`;
const GLOW_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GLOW_FS = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha, uK; varying vec2 vUv;
void main() { float r2 = dot(vUv, vUv); if (r2 > 1.0) discard; float a = exp(-r2 * uK) * (1.0 - r2) * uAlpha; gl_FragColor = vec4(uColor, a); }`;
/** 타원 내 은하의 바깥(7.5): 판 반지름(은하 반지름 1 기준). */
const OUTER_R = 2.8;
/**
 * 타원 내 은하의 헤일로 + 껍질(7.5): 헤일로는 반지름 2.5배까지 r⁻²(2.5에서 알파 0.02, 안쪽은 0.3에서 멈춤), 껍질은 한쪽으로 치우친 얇은 호
 * (uShell = 반지름 · 가운데 각 · 반쪽 폭(라디안) · 알파). 알파는 화면에 보이는 불투명도(sRGB)라 선형으로 바꿔 더한다(≈ a^2.2 / 0.6 — ACES 어두운 쪽 보정).
 * 판은 원반 면에 놓여 납작함 · 기울기만큼 눌린다.
 */
const OUTER_FS = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha; uniform vec4 uShell[3]; uniform vec2 uShift; varying vec2 vUv;
void main() {
  vec2 p = vUv * ${OUTER_R.toFixed(1)}; float rho = length(p);
  float a = min(0.3, 0.125 / max(rho * rho, 0.01)) * (1.0 - smoothstep(2.5, 2.8, rho));
  // 껍질: 가운데가 반대쪽으로 조금 밀린 호(한쪽으로 치우침) — 끝으로 갈수록 흐려지는 부드러운 띠.
  for (int k = 0; k < 3; k++) {
    vec4 sh = uShell[k];
    vec2 q = p + uShift * (0.25 + 0.12 * float(k));
    float d = (length(q) - sh.x) / 0.045, da = abs(mod(atan(q.y, q.x) - sh.y + 3.14159265, 6.2831853) - 3.14159265);
    float win = da < sh.z ? 0.5 + 0.5 * cos(3.14159265 * da / sh.z) : 0.0;
    a += sh.w * exp(-d * d) * win;
  }
  gl_FragColor = vec4(uColor, pow(a, 2.2) / 0.6 * uAlpha);
}`;

export function pointMaterial(THREE: Three, shared: Shared, u: GalaxyUniforms, dust: boolean, grow = false): T.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, ...u }, vertexShader: grow ? GROW_VS : POINT_VS, fragmentShader: grow ? GROW_FS : POINT_FS, transparent: true, depthWrite: false, depthTest: false,
    blending: dust ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
}

const lin = (c: number) => Math.pow(c / 255, 2.2);

export class GalaxyMesh {
  /** 세계 자리 · 크기(반지름 = 1 은하 단위). */ readonly root: T.Group;
  readonly u: GrowUniforms;
  params: GalaxyParams;
  private readonly orient: T.Group;
  private readonly L: GrowthParticles;
  private readonly D: GrowthParticles;
  private readonly light: T.Points;
  private readonly dust: T.Points;
  private readonly glows: T.Mesh[] = [];
  private readonly glowMats: T.ShaderMaterial[] = [];
  private halo: T.Points | null = null;
  private filled = 0;
  private draw: number;
  /** 사다리 답 수(0~85, 소수 가능 — 늘어난 입자가 0.3초 동안 나타나게). */ n: number;
  private st: GrowthState;
  private glowK = 1;
  /** 보조 층(타원 구상성단 · 가까이 본 별의 코로나)의 밝기 배율 — 그 층이 보이는 단계에서만. */
  private auxOuter = 1; private auxClose = 1;

  /**
   * growth(seed, n) 하나로 그린다(REDESIGN-01 15.1): n = 0~85(기본 85 = 완성 은하). rich = 가운데 내 은하(타원이면 7.5의 헤일로 · 구상성단 · 껍질을 더한다 — 팔 단계부터 보인다).
   * 입자는 완성 기준 count개 + 먼지. 앞 n에 맞는 역할만 그린다(growthDraw).
   */
  constructor(private readonly THREE: Three, shared: Shared, p: GalaxyParams, o: { count: number; n?: number; halo?: boolean; rich?: boolean; /** 탭해서 가까이 볼 때(진짜 입자) — 별 단계면 코로나 · 동반성(7.10). */ close?: boolean }) {
    this.params = p; this.n = o.n ?? 85; this.st = growthState(this.n);
    const nl = Math.max(1, o.count), nd = dustCount(p, o.count, 5);
    this.L = makeGrowth(nl); this.D = makeGrowth(nd); this.draw = nl;
    this.u = { uGather: { value: 1 }, uSpin: { value: p.spin }, uOmega: { value: OMEGA * (p.kind === "elliptical" ? 0.3 : p.kind === "irregular" ? 0.5 : 1) }, uGain: { value: this.gainFor(nl) }, uAlpha: { value: 1 }, uPulse: { value: 0 }, uStar: { value: 0.018 },
      uGrow: { value: new THREE.Vector4() }, uGrow2: { value: new THREE.Vector4() } };
    this.root = new THREE.Group(); this.orient = new THREE.Group(); this.root.add(this.orient);
    // 은하 좌표 → 세계: 기울기(x축) 다음 화면 회전각(z축). 원반 안 회전(spin)은 셰이더가 시간과 함께 건다.
    this.orient.rotation.set(0, 0, 0); this.orient.rotateZ(p.pa); this.orient.rotateX(p.tilt);
    this.light = this.points(this.L, pointMaterial(THREE, shared, this.u, false, true), 2);
    this.dust = this.points(this.D, pointMaterial(THREE, shared, this.u, true, true), 3);
    // 중심 빛번짐(galaxyGlow, 2D · SVG와 같은 값): 원반 면에 놓아 기울기만큼 눌린다. 타원은 바깥 헤일로 한 겹 더. 세기는 사다리(growthGlow)를 따른다.
    const g = galaxyGlow(p);
    for (const layer of [g.outer, g]) {
      if (!layer) continue;
      const m = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(lin(layer.rgb[0]), lin(layer.rgb[1]), lin(layer.rgb[2])) }, uAlpha: { value: layer.alpha * (p.kind === "elliptical" ? 0.18 : 0.3) }, uK: { value: layer === g ? 6 : 3 }, uBase: { value: layer.alpha * (p.kind === "elliptical" ? 0.18 : 0.3) } },
        vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
      mesh.scale.set(layer.radius * 1.2, layer.radius * 1.2 * (p.kind === "elliptical" ? p.flat : 1), 1); mesh.renderOrder = 1; mesh.frustumCulled = false;
      this.orient.add(mesh); this.glows.push(mesh); this.glowMats.push(m);
    }
    if (o.halo) this.setHalo(shared);
    if (o.rich && p.kind === "elliptical") this.setOuter(shared);
    if (o.close) this.setClose(shared);
    this.setN(this.n);
  }
  /** 보조 층 재질 값: 밝기만 그 층 배율을 곱한 값(나머지는 은하와 같은 값을 같이 쓴다). */
  private auxU(k: () => number): GalaxyUniforms {
    const u = this.u;
    return { ...u, uAlpha: { get value() { return u.uAlpha.value * k(); }, set value(_v: number) { /* 은하 값을 따른다 */ } } };
  }
  /**
   * 1단계 별을 가까이서 볼 때만(7.10): 그 친구 색의 얇은 코로나(구 껍질 — 화면에서는 가장자리가 조금 밝은 원) + 동반성 3~5개(시드).
   * 그림(impostor)에는 굽지 않는다 — 멀리서는 지금 그대로.
   */
  private setClose(shared: Shared) {
    const pre = preGalaxy(this.params), r = seededRandom(hash32(`close:${this.params.seed}`));
    // 코로나: 흰 빛무리(심 둘레 ~0.3) 바깥, 반지름 0.44~0.52 얇은 껍질(화면에서는 가장자리가 밝은 원) · 동반성: 0.5~0.9 거리, 작은 반짝이는 별 + 옅은 빛무리.
    const ring = 420, mates = 3 + Math.floor(r() * 3), buf = makeParticles(ring + mates * 2), rad = 0.44 + r() * 0.08;
    for (let i = 0; i < ring; i++) {
      const u = r() * 2 - 1, a = r() * Math.PI * 2, s0 = Math.sqrt(1 - u * u), q = rad * (1 + (r() - 0.5) * 0.06), j = i * 3;
      const at = [q * s0 * Math.cos(a), q * s0 * Math.sin(a), q * u];
      buf.pos.set(at, j); buf.cloud.set(at, j); buf.col.set(pre.vivid.map(c => c * (0.1 + r() * 0.06)), j); buf.size[i] = 1.4 + r() * 1; buf.meta.set([PK.haze, 0, 0], j);
    }
    for (let k = 0; k < mates; k++) {
      const a = (k / mates) * Math.PI * 2 + r() * 1.2, d = 0.5 + r() * 0.4, z = (r() - 0.5) * 0.2, at = [Math.cos(a) * d, Math.sin(a) * d, z], warm = r();
      const col = [0.75 + 0.25 * warm, 0.78 + 0.1 * warm, 1 - 0.35 * warm], b = 1 + r() * 0.5;
      for (const [j, size, bright, kind] of [[ring + 2 * k, 1.6 + r() * 0.8, b, PK.star], [ring + 2 * k + 1, 4, 0.08 * b, PK.haze]] as const) {
        buf.pos.set(at, j * 3); buf.cloud.set(at, j * 3); buf.col.set(col.map(c => c * bright), j * 3); buf.size[j] = size; buf.meta.set([kind, kind === PK.star ? 3 + r() * 4 : 0, kind === PK.star ? 1 : 0], j * 3);
      }
    }
    const pts = this.points(buf, pointMaterial(this.THREE, shared, this.auxU(() => this.auxClose), false), 2);
    pts.geometry.setDrawRange(0, ring + mates * 2); this.closeUp = pts;
  }
  private closeUp: T.Points | null = null;
  /** 입자 수 보정(이 수일 때 밝기 1). 타원은 0.4배 — 빽빽한 가운데가 블룸으로 하늘 전체를 회색으로 덮지 않게(측정: 블룸이 둘레 밝기를 17 → 68로). 이전 자리 색(별 · 성운)은 보정하지 않는다. */
  private gainFor(n: number) { return Math.min(6, GAIN_REF / n) * (this.params.kind === "elliptical" ? 0.4 : 1); }
  /**
   * 타원 내 은하(7.5): 헤일로(반지름 2.5배, r⁻²) · 껍질 2~3겹(한쪽으로 치우친 얇은 호, 각도 90~160°, 알파 0.06~0.10) 판 하나 +
   * 구상성단 8~14개(헤일로 안, 시드): 하나마다 밝은 점(하늘 기본 틀에서 2~4px) + 작은 후광.
   */
  private setOuter(shared: Shared) {
    const THREE = this.THREE, p = this.params, r = seededRandom(hash32(`outer:${p.seed}`));
    const side = r() * Math.PI * 2, shells = 2 + Math.floor(r() * 2);
    const shell = [0, 1, 2].map(k => k < shells ? new THREE.Vector4(1.15 + k * 0.38 + r() * 0.12, side + (r() - 0.5) * 0.5, ((90 + r() * 70) * Math.PI) / 360, 0.06 + r() * 0.04) : new THREE.Vector4(0, 0, 0, 0));
    const m = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(1, 0.62, 0.26) }, uAlpha: { value: 1 }, uBase: { value: 1 }, uShell: { value: shell }, uShift: { value: new THREE.Vector2(Math.cos(side), Math.sin(side)) } },
      vertexShader: GLOW_VS, fragmentShader: OUTER_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    mesh.scale.set(OUTER_R, OUTER_R * p.flat, 1); mesh.renderOrder = 1; mesh.frustumCulled = false;
    this.orient.add(mesh); this.glows.push(mesh); this.glowMats.push(m);
    const n = 8 + Math.floor(r() * 7), buf = makeParticles(n * 2);
    for (let i = 0; i < n; i++) {
      const rho = 0.75 + r() * 1.55, a = r() * Math.PI * 2, z = (r() - 0.5) * rho, x = Math.cos(a) * rho, y = Math.sin(a) * rho * p.flat, b = 1.2 + r() * 0.6;
      for (const [j, size, bright, kind] of [[2 * i, 1.5 + r() * 1.5, b, 0], [2 * i + 1, 6, 0.1, 2]] as const) {
        buf.pos.set([x, y, z], j * 3); buf.cloud.set([x, y, z], j * 3); buf.col.set([1, 0.69 * bright, 0.5 * bright].map((c, k) => (k ? c : bright)), j * 3);
        buf.size[j] = size; buf.meta.set([kind, 0, kind ? 0 : 1], j * 3);
      }
    }
    const gc = this.points(buf, pointMaterial(THREE, shared, this.auxU(() => this.auxOuter), false), 2);
    gc.geometry.setDrawRange(0, n * 2); this.outer = gc;
  }
  private outer: T.Points | null = null;
  private points(buf: Particles | GrowthParticles, mat: T.ShaderMaterial, order: number): T.Points {
    const THREE = this.THREE, geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(buf.pos, 3)); geo.setAttribute("aCloud", new THREE.BufferAttribute(buf.cloud, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(buf.col, 3)); geo.setAttribute("aSize", new THREE.BufferAttribute(buf.size, 1)); geo.setAttribute("aMeta", new THREE.BufferAttribute(buf.meta, 3));
    if ("role" in buf) { geo.setAttribute("aPcol", new THREE.BufferAttribute(buf.pcol, 3)); geo.setAttribute("aPsize", new THREE.BufferAttribute(buf.psize, 1)); geo.setAttribute("aRole", new THREE.BufferAttribute(buf.role, 3)); }
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.8); geo.setDrawRange(0, 0);
    const pts = new THREE.Points(geo, mat); pts.renderOrder = order; pts.frustumCulled = false;
    this.orient.add(pts); return pts;
  }
  /**
   * 나만 아는 나 15문항 층: 나선 · 고리 · 불규칙은 안쪽 빛무리 고리(반지름 0.26).
   * 타원은 고리 대신 핵 둘레 빛무리(3D 가우시안, 축비 = flat) — 타원 은하에 점 고리가 보이면 안 된다(7.10: card-1-self의 핵 둘레 점 고리 원인이 이 층이었다).
   */
  private setHalo(shared: Shared) {
    const THREE = this.THREE, n = 420, buf = makeParticles(n), ell = this.params.kind === "elliptical", flat = this.params.flat;
    let s = (this.params.seed ^ 0x5bd1e995) >>> 0;
    const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const g = () => (r() + r() + r() + r() - 2) * 1.7320508;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      if (ell) {
        const q = 0.13;
        buf.pos.set([g() * q, g() * q * flat, g() * q * 0.65], j); buf.cloud.set([0, 0, 0], j); buf.col.set([1, 0.82, 0.58].map(c => c * (0.25 + r() * 0.2)), j);
        buf.size[i] = 2.2 + r() * 1.6; buf.meta.set([PK.haze, 0, 0], j);
      } else {
        const a = r() * Math.PI * 2, rad = 0.26 + (r() - 0.5) * 0.12;
        buf.pos.set([Math.cos(a) * rad, Math.sin(a) * rad, (r() - 0.5) * 0.01], j); buf.cloud.set([0, 0, 0], j); buf.col.set([0.9, 0.78, 0.6].map(c => c * (0.6 + r() * 0.5)), j);
        buf.size[i] = 0.8; buf.meta.set([5, 0, 1], j);
      }
    }
    const hu: GalaxyUniforms = { ...this.u, uAlpha: { value: 0 }, uGain: { value: 0.5 } };
    this.halo = this.points(buf, pointMaterial(THREE, shared, hu, false), 2);
    this.halo.geometry.setDrawRange(0, n);
    this.haloU = hu;
  }
  private haloU: GalaxyUniforms | null = null;
  setHaloAlpha(a: number) { if (this.haloU) this.haloU.uAlpha.value = a; }

  /** 아직 안 채운 입자를 until(performance.now 기준)까지 채운다. 다 채웠으면 true. 지금 n에서 그리는 역할부터(기운 · 별은 앞 수백 개면 된다). */
  fill(until: number): boolean {
    const total = this.L.n + this.D.n;
    while (this.filled < total) {
      if (performance.now() > until) break;
      const from = this.filled, to = Math.min(total, from + 400);
      if (from < this.L.n) { const b = Math.min(to, this.L.n); fillGrowth(this.params, this.L, from, b); this.mark(this.light, from, b); this.filled = b; }
      else { const a = from - this.L.n, b = to - this.L.n; fillGrowth(this.params, this.D, a, b, { dust: true }); this.mark(this.dust, a, b); this.filled = to; }
    }
    // 답 색이 바뀜(19.3 recolor): 채운 입자를 같은 자리 · 새 색으로 다시 쓴다(그리는 범위는 그대로 — 사라지지 않는다).
    while (this.redo >= 0 && this.redo < this.filled) {
      if (performance.now() > until) break;
      const from = this.redo, to = Math.min(this.filled, from + 400);
      if (from < this.L.n) { const b = Math.min(to, this.L.n); fillGrowth(this.params, this.L, from, b); this.mark(this.light, from, b); this.redo = b; }
      else { const a = from - this.L.n, b = to - this.L.n; fillGrowth(this.params, this.D, a, b, { dust: true }); this.mark(this.dust, a, b); this.redo = to; }
    }
    if (this.redo >= this.filled) this.redo = -1;
    this.applyRange();
    return this.ready;
  }
  get ready(): boolean { return this.filled >= this.L.n + this.D.n && this.redo < 0; }
  private redo = -1;
  /** 답 색을 바꾼다(19.3): 모양(시드)은 같고 색만 — 채운 입자를 다음 프레임들에서 다시 쓰고, 빛번짐 색도 바꾼다. */
  recolor(p: GalaxyParams) {
    if (p.color === this.params.color && p.dust === this.params.dust && p.accent === this.params.accent) return;
    this.params = p; this.redo = 0;
    const g = galaxyGlow(p);
    [g.outer, g].filter(Boolean).forEach((layer, i) => { const m = this.glowMats[i]; if (layer && m) (m.uniforms.uColor.value as T.Color).setRGB(lin(layer.rgb[0]), lin(layer.rgb[1]), lin(layer.rgb[2])); });
  }
  /** 채운 비율(0~1): 하늘을 열 때 늦게 채워진 은하가 서서히 나타나게. 지금 n에서 그릴 입자를 다 채웠으면 1. */
  get progress(): number { const need = this.n >= 51 ? this.L.n + this.D.n : growthDraw(this.n, this.L.n, this.draw); return need ? Math.min(1, this.filled / need) : 1; }
  private mark(p: T.Points, a: number, b: number) {
    for (const [name, size] of [["position", 3], ["aCloud", 3], ["aColor", 3], ["aSize", 1], ["aMeta", 3], ["aPcol", 3], ["aPsize", 1], ["aRole", 3]] as const) {
      const attr = p.geometry.getAttribute(name) as T.BufferAttribute;
      attr.addUpdateRange(a * size, (b - a) * size); attr.needsUpdate = true;
    }
  }
  private applyRange() {
    this.light.geometry.setDrawRange(0, Math.min(this.filled, growthDraw(this.n, this.L.n, this.draw)));
    this.dust.geometry.setDrawRange(0, this.n >= 51 ? Math.max(0, this.filled - this.L.n) : 0);
  }
  /** 품질 단계를 내릴 때: 앞 count개만 그리고 밝기를 그만큼 올린다. */
  limit(count: number) { this.draw = Math.min(this.L.n, Math.max(1, count)); this.u.uGain.value = this.gainFor(this.draw); this.applyRange(); }
  /** 사다리 답 수(0~85, 소수 가능). boost = 큰 순간 밝기 더함(0~1). */
  setN(n: number, boost = this.u.uGrow2.value.z) {
    this.n = Math.max(0, Math.min(85, n)); const st = growthState(this.n); this.st = st;
    this.u.uGrow.value.set(st.e, st.s, st.m, st.a); this.u.uGrow2.value.set(st.g, st.b, boost, st.f);
    const A = st.a * st.a * (3 - 2 * st.a);
    this.auxOuter = A; this.auxClose = st.f * (1 - A); // 첫 별(34)부터 팔이 생길 때까지 곁별
    this.applyRange(); this.applyGlow();
  }
  setBoost(b: number) { this.u.uGrow2.value.z = b; }
  setGlow(k: number) { this.glowK = k; this.applyGlow(); }
  private applyGlow() { const k = this.glowK * growthGlow(this.st); this.glowMats.forEach(m => { m.uniforms.uAlpha.value = m.uniforms.uBase.value * k; }); }
  dispose() {
    for (const p of [this.light, this.dust, this.halo, this.outer, this.closeUp]) if (p) { p.geometry.dispose(); (p.material as T.Material).dispose(); }
    for (const g of this.glows) g.geometry.dispose();
    for (const m of this.glowMats) m.dispose();
    this.root.removeFromParent();
  }
}

/**
 * 친구 1 · 2단계의 회절 십자(7.3 — 긴 4갈래 + 짧은 4갈래, 45도 엇갈림): impostor에 굽지 않고 하늘에서 바로 그린다(작게 보여도 선이 기기 1px 아래로 뭉개지지 않게).
 * 화면을 향한 판(인스턴스 하나 = 십자 하나), 크기 = 끝에서 끝까지 전체 길이(세계 단위). 반짝임은 그 별 입자와 같은 주기 · 위상(POINT_VS와 같은 식).
 */
const CROSS_VS = /* glsl */ `
attribute vec3 iPos; attribute float iSize; attribute vec3 iColor; attribute float iTw; attribute float iAlpha; attribute float iLen;
uniform float uTime, uMotion, uTwinkle, uPx, uDpr;
varying vec2 vQ; varying vec3 vC; varying float vA; varying float vHalf; varying float vLen;
void main() {
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  float hp = iSize * 0.5 * uPx / max(0.05, -mv.z) * uDpr, grow = max(1.0, 3.0 / max(hp, 0.001));
  mv.xy += position.xy * iSize * grow;
  gl_Position = projectionMatrix * mv;
  float tw = iTw > 0.0 ? 1.0 + uTwinkle * uMotion * 0.45 * sin(6.2831853 * uTime / iTw + iTw * 17.0) : 1.0;
  vQ = position.xy * 2.0; vC = iColor * tw; vA = iAlpha / (grow * grow); vHalf = hp * grow; vLen = iLen;
}`;
/**
 * 회절 십자(7.10, JWST식): 긴 6갈래(세로 포함 60° 간격 — 세 줄) + 짧은 2갈래(가로). 갈래는 끝으로 갈수록 가늘고 흐려진다.
 * 갈래 길이 vLen(틀 반폭 대비) = 밝기^0.5 × 시드 0.85~1.15(crossLength). 가운데 심은 그대로.
 */
export const CROSS_RAY_GLSL = /* glsl */ `
float ray(vec2 p, float ang, float len, float w, float minW) {
  float c = cos(ang), s = sin(ang); vec2 d = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  float along = abs(d.x) / len; if (along > 1.0) return 0.0;
  float ww = max(w * (1.0 - 0.8 * along), minW);
  return exp(-d.y * d.y / (ww * ww)) * pow(1.0 - along, 1.4);
}
float jwst(vec2 p, float len, float w, float minW) {
  return ray(p, 1.5707963, len, w, minW) + ray(p, 0.5235988, len, w, minW) + ray(p, 2.6179939, len, w, minW)
    + 0.55 * ray(p, 0.0, 0.42 * len, w * 0.85, minW);
}`;
const CROSS_FS = /* glsl */ `
varying vec2 vQ; varying vec3 vC; varying float vA; varying float vHalf; varying float vLen;
${CROSS_RAY_GLSL}
void main() {
  float r = length(vQ); if (vA <= 0.0 || r > 1.42) discard;
  float w = 0.014 + 0.012 * (1.0 - min(r, 1.0));
  float sp = jwst(vQ, vLen, w, 0.9 / max(vHalf, 1.0));
  float core = exp(-r * r * 140.0) * 1.6 + exp(-r * r * 22.0) * 0.35;
  gl_FragColor = vec4(vC * (core + sp * 0.9), vA);
}`;
/** 갈래 길이(틀 반폭 대비, 7.10): 밝기^0.5(최대 밝기 1 기준) × 시드 0.85~1.15, 1.0을 넘지 않게 1.15로 나눈다. */
export const crossLength = (bright: number, u: number): number => Math.min(1, (Math.sqrt(Math.max(0, Math.min(1, bright))) * (0.85 + 0.3 * u)) / 1.15);
/** len = 갈래 길이(틀 반폭 대비, crossLength). */
export type Cross = { x: number; y: number; z: number; size: number; r: number; g: number; b: number; period: number; alpha: number; len: number };
export class CrossSprites {
  readonly mesh: T.Mesh;
  private readonly geo: T.InstancedBufferGeometry;
  private readonly attrs: Record<"iPos" | "iSize" | "iColor" | "iTw" | "iAlpha" | "iLen", T.InstancedBufferAttribute>;
  constructor(THREE: Three, shared: Shared, private readonly max = 512) {
    const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute("position", base.getAttribute("position"));
    const mk = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.attrs = { iPos: mk(3), iSize: mk(1), iColor: mk(3), iTw: mk(1), iAlpha: mk(1), iLen: mk(1) };
    for (const [k, a] of Object.entries(this.attrs)) geo.setAttribute(k, a);
    geo.instanceCount = 0; this.geo = geo;
    const mat = new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime, uMotion: shared.uMotion, uTwinkle: shared.uTwinkle, uPx: shared.uPx, uDpr: shared.uDpr }, vertexShader: CROSS_VS, fragmentShader: CROSS_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  /** 이번 프레임의 십자 전부(알파 0은 빼고 넘겨도 된다). */
  update(list: readonly Cross[]) {
    const n = Math.min(this.max, list.length), a = this.attrs;
    for (let i = 0; i < n; i++) { const c = list[i]; a.iPos.setXYZ(i, c.x, c.y, c.z); a.iSize.setX(i, c.size); a.iColor.setXYZ(i, c.r, c.g, c.b); a.iTw.setX(i, c.period); a.iAlpha.setX(i, c.alpha); a.iLen.setX(i, c.len); }
    for (const x of Object.values(a)) { x.addUpdateRange(0, n * x.itemSize); x.needsUpdate = true; }
    this.geo.instanceCount = n;
  }
  dispose() { this.geo.dispose(); (this.mesh.material as T.Material).dispose(); this.mesh.removeFromParent(); }
}

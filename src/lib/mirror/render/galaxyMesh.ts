/**
 * 은하 → 입자(REDESIGN-01 1.2 · 1.3). galaxy.ts fillParticles가 만든 입자를 THREE.Points 두 벌(빛 = 더하기 섞기, 먼지 = 일반 섞기로 별 앞)로 그린다.
 *  - vertex: 크기 = 기본 크기 × 밝기 × 거리 감쇠 × DPR. 화면 지름이 1.5 기기 px 아래면 1.5에 고정하고 밝기만 (지름/1.5)²로 줄인다(반짝이다 깨지지 않게).
 *  - fragment: 원형 가우시안 exp(-r²·4.5) + 가운데 심(r < 0.25에서 +0.35), r > 1은 버림 — 점 네모 가장자리는 0.
 *  - 움직임: 차등 회전(팽대부 · 헤일로는 안쪽이 빠르고, 팔 무늬는 함께 돌아 감기지 않는다. 한 바퀴 약 120초), 반짝임은 밝은 별만(3~7초).
 *  - 입자는 시간을 나눠 채운다(fill: 한 프레임 예산 안에서만) — 120명 하늘을 열 때 긴 프레임이 생기지 않게.
 *  - 입자 i는 (시드, i)로만 정해지므로 앞 n개만 그리면 같은 은하를 n개로 그린 것: 품질 단계를 내릴 때 다시 만들지 않고 그리는 수만 줄인다(밝기는 uGain으로 맞춘다).
 */
import type * as T from "three";
import { dustCount, fillParticles, galaxyGlow, lightCount, makeParticles, type GalaxyParams, type Particles } from "../galaxy";

export type Three = typeof T;
/** 모든 은하가 같이 쓰는 값(한 객체를 넘겨 공유). */
export type Shared = { uTime: T.IUniform<number>; uPx: T.IUniform<number>; uDpr: T.IUniform<number>; uTwinkle: T.IUniform<number>; uMotion: T.IUniform<number> };
/** 은하 하나의 값. */
export type GalaxyUniforms = { uGather: T.IUniform<number>; uSpin: T.IUniform<number>; uOmega: T.IUniform<number>; uGain: T.IUniform<number>; uAlpha: T.IUniform<number>; uPulse: T.IUniform<number>; uStar: T.IUniform<number> };

/** 나선 한 바퀴 약 120초. */
export const OMEGA = (Math.PI * 2) / 120;
/** 입자 수 → 밝기 보정 기준(이 수일 때 1). */
const GAIN_REF = 20000;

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
  float tw = aMeta.y > 0.0 ? 1.0 + uTwinkle * uMotion * 0.45 * sin(6.2831853 * uTime / aMeta.y + aMeta.y * 17.0) : 1.0;
  float px = aSize * uStar * uPx / depth * uDpr * (dust ? 1.0 : mix(1.0, 1.35, aMeta.z));
  float alpha = uAlpha * (dust ? aMeta.z * smoothstep(0.6, 1.0, uGather) : 1.0);
  if (px < 1.5) { alpha *= px * px / 2.25; px = 1.5; }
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
const GLOW_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GLOW_FS = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha, uK; varying vec2 vUv;
void main() { float r2 = dot(vUv, vUv); if (r2 > 1.0) discard; float a = exp(-r2 * uK) * (1.0 - r2) * uAlpha; gl_FragColor = vec4(uColor, a); }`;

export function pointMaterial(THREE: Three, shared: Shared, u: GalaxyUniforms, dust: boolean): T.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, ...u }, vertexShader: POINT_VS, fragmentShader: POINT_FS, transparent: true, depthWrite: false, depthTest: false,
    blending: dust ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
}

const lin = (c: number) => Math.pow(c / 255, 2.2);

export class GalaxyMesh {
  /** 세계 자리 · 크기(반지름 = 1 은하 단위). */ readonly root: T.Group;
  readonly u: GalaxyUniforms;
  readonly params: GalaxyParams;
  private readonly orient: T.Group;
  private readonly L: Particles;
  private readonly D: Particles;
  private readonly light: T.Points;
  private readonly dust: T.Points;
  private readonly glows: T.Mesh[] = [];
  private readonly glowMats: T.ShaderMaterial[] = [];
  private halo: T.Points | null = null;
  private filled = 0;
  private draw: number;
  private fraction = 1;
  readonly stage: number;

  constructor(private readonly THREE: Three, shared: Shared, p: GalaxyParams, o: { count: number; stage?: number; halo?: boolean }) {
    this.params = p; this.stage = o.stage ?? 5;
    const nl = lightCount(o.count, this.stage), nd = dustCount(p, o.count, this.stage);
    this.L = makeParticles(nl); this.D = makeParticles(nd); this.draw = nl;
    this.u = { uGather: { value: 1 }, uSpin: { value: p.spin }, uOmega: { value: OMEGA * (p.kind === "elliptical" ? 0.3 : p.kind === "irregular" ? 0.5 : 1) }, uGain: { value: Math.min(6, GAIN_REF / nl) }, uAlpha: { value: 1 }, uPulse: { value: 0 }, uStar: { value: 0.018 } };
    this.root = new THREE.Group(); this.orient = new THREE.Group(); this.root.add(this.orient);
    // 은하 좌표 → 세계: 기울기(x축) 다음 화면 회전각(z축). 원반 안 회전(spin)은 셰이더가 시간과 함께 건다.
    this.orient.rotation.set(0, 0, 0); this.orient.rotateZ(p.pa); this.orient.rotateX(p.tilt);
    this.light = this.points(this.L, pointMaterial(THREE, shared, this.u, false), 2);
    this.dust = this.points(this.D, pointMaterial(THREE, shared, this.u, true), 3);
    // 중심 빛번짐(galaxyGlow, 2D · SVG와 같은 값): 원반 면에 놓아 기울기만큼 눌린다. 타원은 바깥 헤일로 한 겹 더.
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
  }
  private points(buf: Particles, mat: T.ShaderMaterial, order: number): T.Points {
    const THREE = this.THREE, geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(buf.pos, 3)); geo.setAttribute("aCloud", new THREE.BufferAttribute(buf.cloud, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(buf.col, 3)); geo.setAttribute("aSize", new THREE.BufferAttribute(buf.size, 1)); geo.setAttribute("aMeta", new THREE.BufferAttribute(buf.meta, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.8); geo.setDrawRange(0, 0);
    const pts = new THREE.Points(geo, mat); pts.renderOrder = order; pts.frustumCulled = false;
    this.orient.add(pts); return pts;
  }
  /** 나만 아는 나 15문항 층(안쪽 빛무리 고리). */
  private setHalo(shared: Shared) {
    const THREE = this.THREE, n = 420, buf = makeParticles(n);
    let s = (this.params.seed ^ 0x5bd1e995) >>> 0;
    const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, rad = 0.26 + (r() - 0.5) * 0.12, j = i * 3;
      buf.pos.set([Math.cos(a) * rad, Math.sin(a) * rad, (r() - 0.5) * 0.01], j); buf.cloud.set([0, 0, 0], j); buf.col.set([0.9, 0.78, 0.6].map(c => c * (0.6 + r() * 0.5)), j);
      buf.size[i] = 0.8; buf.meta.set([5, 0, 1], j);
    }
    const hu: GalaxyUniforms = { ...this.u, uAlpha: { value: 0 }, uGain: { value: 0.5 } };
    this.halo = this.points(buf, pointMaterial(THREE, shared, hu, false), 2);
    this.halo.geometry.setDrawRange(0, n);
    this.haloU = hu;
  }
  private haloU: GalaxyUniforms | null = null;
  setHaloAlpha(a: number) { if (this.haloU) this.haloU.uAlpha.value = a; }

  /** 아직 안 채운 입자를 until(performance.now 기준)까지 채운다. 다 채웠으면 true. */
  fill(until: number): boolean {
    const total = this.L.n + this.D.n;
    while (this.filled < total) {
      if (performance.now() > until) break;
      const from = this.filled, to = Math.min(total, from + 400);
      if (from < this.L.n) { const b = Math.min(to, this.L.n); fillParticles(this.params, this.L, from, b, { stage: this.stage }); this.mark(this.light, from, b); this.filled = b; }
      else { const a = from - this.L.n, b = to - this.L.n; fillParticles(this.params, this.D, a, b, { stage: this.stage, dust: true }); this.mark(this.dust, a, b); this.filled = to; }
    }
    this.applyRange();
    return this.filled >= total;
  }
  get ready(): boolean { return this.filled >= this.L.n + this.D.n; }
  /** 채운 비율(0~1): 하늘을 열 때 늦게 채워진 은하가 서서히 나타나게. */
  get progress(): number { const t = this.L.n + this.D.n; return t ? this.filled / t : 1; }
  private mark(p: T.Points, a: number, b: number) {
    for (const [name, size] of [["position", 3], ["aCloud", 3], ["aColor", 3], ["aSize", 1], ["aMeta", 3]] as const) {
      const attr = p.geometry.getAttribute(name) as T.BufferAttribute;
      attr.addUpdateRange(a * size, (b - a) * size); attr.needsUpdate = true;
    }
  }
  private applyRange() {
    const nl = Math.min(this.draw, this.filled), shown = Math.max(0, Math.round(nl * this.fraction));
    this.light.geometry.setDrawRange(0, this.fraction < 1 ? Math.max(Math.min(6, nl), shown) : nl);
    this.dust.geometry.setDrawRange(0, Math.max(0, this.filled - this.L.n) * (this.fraction >= 1 ? 1 : 0));
  }
  /** 품질 단계를 내릴 때: 앞 n개만 그리고 밝기를 그만큼 올린다. */
  limit(count: number) { this.draw = Math.min(this.L.n, lightCount(count, this.stage)); this.u.uGain.value = Math.min(6, GAIN_REF / this.draw); this.applyRange(); }
  /** 설문 중: 답한 만큼만 빛이 모여 있다(0~1). */
  setFraction(f: number) { this.fraction = Math.max(0, Math.min(1, f)); this.applyRange(); }
  setGlow(k: number) { this.glowMats.forEach(m => { m.uniforms.uAlpha.value = m.uniforms.uBase.value * k; }); }
  dispose() {
    for (const p of [this.light, this.dust, this.halo]) if (p) { p.geometry.dispose(); (p.material as T.Material).dispose(); }
    for (const g of this.glows) g.geometry.dispose();
    for (const m of this.glowMats) m.dispose();
    this.root.removeFromParent();
  }
}

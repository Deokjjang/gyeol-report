/**
 * 답할 때 보상 연출의 GPU 재료(REDESIGN-01 9.2 · 9.5 · 15.1 · 15.4): 셰이더가 시간으로 움직이므로 CPU는 쏠 때만 값을 쓴다.
 *  - Flyers(빛 알갱이): 누른 보기 → 자라는 은하로 곡선 0.6초(±0.1초 엇갈림, 19.3 — 꼬리는 같은 길을 조금 늦게 나는 작은 알갱이), 끝에서 작아지며 흡수. 고리 버퍼 2,048개 — 넘으면 가장 오래된 것부터 덮는다(= 바로 흡수).
 *    거꾸로(뒤로 가기): 은하에서 빠져나와 흩어진다(0.3초).
 *  - Rings(빛 고리): 충격파(빅뱅 · 박히기 · 15번째) · 「여기 있어요」 얇은 고리(2초 머묾). 화면을 향한 판, 반지름은 세계 단위.
 * 둘 다 재질 하나 · 그리기 한 번이라 설문 전에 한 번 굽고(warm) 연출 중 새 컴파일이 없다.
 */
import type * as T from "three";
import type { Shared, Three } from "./galaxyMesh";

export const FLY_MAX = 2048, FLY_S = 0.6, FLY_JITTER = 0.1, SCATTER_S = 0.3;

const FLY_VS = /* glsl */ `
attribute vec3 aTo; attribute vec3 aCtrl; attribute vec3 aCol; attribute vec3 aT; // aT = (시작 시각, 길이, 크기 px)
uniform float uNow, uDpr;
varying vec3 vC; varying float vA;
void main() {
  float u = (uNow - aT.x) / aT.y;
  if (u < 0.0 || u > 1.0 || aT.y <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; return; }
  float k = u * u * (3.0 - 2.0 * u), a = 1.0 - k;
  vec3 p = a * a * position + 2.0 * a * k * aCtrl + k * k * aTo;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  gl_PointSize = max(1.0, aT.z * (1.0 - 0.75 * u * u) * uDpr);
  vC = aCol; vA = smoothstep(0.0, 0.08, u) * (1.0 - 0.6 * smoothstep(0.7, 1.0, u));
}`;
const FLY_FS = /* glsl */ `
varying vec3 vC; varying float vA;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0 || vA <= 0.0) discard; gl_FragColor = vec4(vC * (exp(-r2 * 3.0) + 0.6 * exp(-r2 * 18.0)), vA); }`;

export class Flyers {
  readonly points: T.Points;
  private readonly geo: T.BufferGeometry;
  private next = 0;
  private readonly mat: T.ShaderMaterial;
  constructor(THREE: Three, shared: Shared) {
    const geo = new THREE.BufferGeometry(), mk = (n: number) => { const a = new THREE.BufferAttribute(new Float32Array(FLY_MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    geo.setAttribute("position", mk(3)); geo.setAttribute("aTo", mk(3)); geo.setAttribute("aCtrl", mk(3)); geo.setAttribute("aCol", mk(3)); geo.setAttribute("aT", mk(3));
    geo.setDrawRange(0, FLY_MAX); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); this.geo = geo;
    this.mat = new THREE.ShaderMaterial({ uniforms: { uNow: shared.uTime, uDpr: shared.uDpr }, vertexShader: FLY_VS, fragmentShader: FLY_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 7;
  }
  /**
   * 알갱이 하나: from → to(세계), 곡선 조절점 ctrl, 시작 시각(장면 시각 초) · 길이 · 크기(CSS px) · 선형 색.
   * 쓰는 칸은 고리 버퍼 다음 칸 — 1,024개가 날고 있으면 가장 오래된 것을 덮는다.
   */
  shoot(list: readonly { from: readonly number[]; to: readonly number[]; ctrl: readonly number[]; at: number; dur: number; size: number; col: readonly number[] }[]) {
    const g = this.geo, attr = (n: string) => g.getAttribute(n) as T.BufferAttribute, P = attr("position"), To = attr("aTo"), C = attr("aCtrl"), Col = attr("aCol"), Tm = attr("aT");
    const first = this.next;
    for (const f of list) {
      const i = this.next; this.next = (this.next + 1) % FLY_MAX;
      P.setXYZ(i, f.from[0], f.from[1], f.from[2]); To.setXYZ(i, f.to[0], f.to[1], f.to[2]); C.setXYZ(i, f.ctrl[0], f.ctrl[1], f.ctrl[2]);
      Col.setXYZ(i, f.col[0], f.col[1], f.col[2]); Tm.setXYZ(i, f.at, f.dur, f.size);
    }
    const n = Math.min(FLY_MAX, list.length);
    for (const a of [P, To, C, Col, Tm]) {
      if (first + n <= FLY_MAX) a.addUpdateRange(first * a.itemSize, n * a.itemSize);
      else { a.addUpdateRange(first * a.itemSize, (FLY_MAX - first) * a.itemSize); a.addUpdateRange(0, (first + n - FLY_MAX) * a.itemSize); }
      a.needsUpdate = true;
    }
  }
  /** 날고 있는 알갱이 수(검사용, 장면 시각 now). */
  live(now: number): number { const t = this.geo.getAttribute("aT") as T.BufferAttribute; let k = 0; for (let i = 0; i < FLY_MAX; i++) { const s = t.getX(i), d = t.getY(i); if (d > 0 && now >= s && now <= s + d) k++; } return k; }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.points.removeFromParent(); }
}

export const RING_MAX = 8;
const RING_VS = /* glsl */ `
attribute vec3 iPos; attribute vec4 iR; attribute vec3 iCol; // iR = (시작 시각, 길이, 시작 반지름, 끝 반지름) — 길이 < 0이면 머무는 고리(|길이|초 동안 얇게)
attribute float iW;
uniform float uNow;
varying vec2 vQ; varying float vR; varying float vW; varying float vA; varying vec3 vC;
void main() {
  float d = abs(iR.y), u = (uNow - iR.x) / max(0.001, d);
  float hold = iR.y < 0.0 ? 1.0 : 0.0, k = 1.0 - pow(1.0 - clamp(u, 0.0, 1.0), 3.0);
  float R = mix(mix(iR.z, iR.w, k), iR.w, hold), size = R * 1.25 + iW * 4.0;
  vec4 mv = viewMatrix * vec4(iPos, 1.0); mv.xy += position.xy * size * 2.0;
  gl_Position = projectionMatrix * mv;
  vQ = position.xy * size * 2.0; vR = R; vW = iW * mix(1.0 + 1.5 * k, 1.0, hold); vC = iCol;
  vA = (u < 0.0 || u > 1.0) ? 0.0 : hold > 0.5 ? smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.8, 1.0, u)) * 0.55 : pow(1.0 - u, 1.6);
}`;
const RING_FS = /* glsl */ `
varying vec2 vQ; varying float vR; varying float vW; varying float vA; varying vec3 vC;
void main() { if (vA <= 0.0) discard; float d = (length(vQ) - vR) / max(1e-4, vW); gl_FragColor = vec4(vC * exp(-d * d), vA); }`;

export class Rings {
  readonly mesh: T.Mesh;
  private readonly geo: T.InstancedBufferGeometry;
  private next = 0;
  private readonly attrs: Record<"iPos" | "iR" | "iCol" | "iW", T.InstancedBufferAttribute>;
  constructor(THREE: Three, shared: Shared) {
    const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute("position", base.getAttribute("position"));
    const mk = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(RING_MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.attrs = { iPos: mk(3), iR: mk(4), iCol: mk(3), iW: mk(1) };
    for (const [k, a] of Object.entries(this.attrs)) geo.setAttribute(k, a);
    geo.instanceCount = RING_MAX; this.geo = geo;
    const mat = new THREE.ShaderMaterial({ uniforms: { uNow: shared.uTime }, vertexShader: RING_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  /** 고리 하나: 자리(세계) · 시작 시각 · 길이(초, hold면 머무는 얇은 고리) · 반지름(시작 → 끝, 세계) · 두께(세계) · 선형 색. */
  add(r: { at: readonly number[]; start: number; dur: number; r0: number; r1: number; width: number; col: readonly number[]; hold?: boolean }) {
    const i = this.next, a = this.attrs; this.next = (this.next + 1) % RING_MAX;
    a.iPos.setXYZ(i, r.at[0], r.at[1], r.at[2]); a.iR.setXYZW(i, r.start, r.hold ? -r.dur : r.dur, r.r0, r.r1); a.iCol.setXYZ(i, r.col[0], r.col[1], r.col[2]); a.iW.setX(i, r.width);
    for (const x of Object.values(a)) x.needsUpdate = true;
  }
  /** 머무는 고리를 지금 끝낸다(탭으로 건너뛰기). */
  clear() { const a = this.attrs.iR; for (let i = 0; i < RING_MAX; i++) a.setY(i, 0); a.needsUpdate = true; }
  dispose() { this.geo.dispose(); (this.mesh.material as T.Material).dispose(); this.mesh.removeFromParent(); }
}

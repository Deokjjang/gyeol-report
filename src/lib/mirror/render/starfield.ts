/**
 * 배경(REDESIGN-01 1.6) — 시드 고정.
 *  - 별 3층: 먼 별 4,000(0.6~1.2px, 흐림) · 중간 별 600 · 가까운 밝은 별 56 + 장식 회절 십자 4(7.4: 화면에 최대 4개, 밝기는 친구 1단계 별의 60% 아래,
 *    크기는 친구 1단계 별 가장 작은 것의 70% 아래 — setSpikeMax. 회절 십자가 곧 친구 별이다).
 *  - 아주 먼 작은 은하 300: 희미한 작은 타원 점. 색은 흰색 · 연노랑 · 주황 · 적갈(채도 0.35 이하), 알파 0.35~0.7, 크기는 R1의 80%(7.4 — 색종이 점 없앰).
 *  - 금지 구역(7.4): 글자 · 버튼 사각형을 24px 넓힌 범위 안에서는 밝기 상위 5% 별과 십자를 지운다(setAvoid — 하늘 화면 · 카드가 각자 사각형을 준다).
 *  - 성운 안개: 화면 전체에 3D 노이즈(시작할 때 한 번 구운 노이즈 텍스처를 두 크기 · 시간 축으로 흘림)를 알파 0.03~0.06으로, 가까운 은하 색으로 물들인다.
 *  - 시차: 먼 층은 카메라를 거의 따라가고(먼 하늘), 중간은 조금, 가까운 별은 세계에 고정 — 카메라 이동 · 기기 기울기에 따라 층마다 다르게 움직인다.
 *  - 회절 십자 스프라이트(긴 4갈래 + 짧은 4갈래, 45도 엇갈림)는 시작할 때 셰이더로 한 번 텍스처에 그린다.
 */
import type * as T from "three";
import { hash32, seededRandom } from "../hash";
import type { Shared, Three } from "./galaxyMesh";

const lin = (c: number) => Math.pow(c / 255, 2.2);
/** 층별 시차(카메라 이동 중 이 비율만큼 세계에 남는다: 1 = 세계 고정, 0 = 화면 고정). */
export const PARALLAX = { far: 0.025, galaxies: 0.05, mid: 0.12 } as const;
/** 먼 작은 은하 색(7.4, sRGB): 흰색 · 연노랑 · 주황 · 적갈 — 채도(HSV) 0.35 이하, 청록 · 초록 · 분홍 · 보라 없음. */
export const DISTANT_COLORS: readonly (readonly [number, number, number])[] = [[255, 255, 255], [255, 243, 205], [255, 214, 170], [214, 160, 140]];
/** 장식 십자 수(7.4: 화면에 최대 4개 — 전부 4개라 어느 틀에서도 4개를 넘지 않는다)와 밝기 상한(같은 십자 무늬에서 친구 1단계 별 세기 1.5의 57% — 60% 아래). */
export const SPIKE_COUNT = 4, SPIKE_BRIGHT = 0.85;
/** 금지 구역 사각형(CSS px, 왼쪽 위 기준 x0 · y0 · x1 · y1). */
export type AvoidRect = readonly [number, number, number, number];
/** 금지 구역을 넓히는 값(7.4). */
export const AVOID_PAD = 24;

const FIELD_VS = /* glsl */ `
attribute vec3 aColor; attribute float aSize; attribute vec2 aTw; attribute vec2 aShape; attribute float aFlag;
uniform float uTime, uDpr, uTwinkle, uMotion, uAlpha, uPx, uWorld, uMaxPx;
uniform vec4 uAvoid[4]; uniform vec2 uView;
varying vec3 vColor; varying float vAlpha; varying vec2 vShape;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  // 먼 층은 화면 크기 고정(CSS px), 가까운 별(uWorld = 1)은 거리 감쇠. 장식 십자는 uMaxPx(CSS px)를 넘지 않는다(친구 별이 주인공).
  float px = min(aSize * mix(1.0, uPx / max(0.5, -mv.z) * 0.02, uWorld), uMaxPx) * uDpr;
  float a = uAlpha;
  // 금지 구역(7.4): 밝기 상위 5% 별(aFlag 1) · 십자(aFlag 2)는 글자 · 버튼 사각형(24px 넓힌 값, CSS px) 안에서 0, 바깥 16px에 걸쳐 나타난다.
  if (aFlag > 0.5) {
    vec2 ndc = gl_Position.xy / gl_Position.w, css = vec2((ndc.x * 0.5 + 0.5) * uView.x, (0.5 - ndc.y * 0.5) * uView.y);
    float rad = aFlag > 1.5 ? px * 0.5 / uDpr : 0.0;
    for (int k = 0; k < 4; k++) { vec4 r = uAvoid[k]; if (r.z > r.x) { vec2 d = max(r.xy - css, css - r.zw); a *= smoothstep(0.0, 16.0, max(d.x, d.y) - rad); } }
  }
  if (px < 1.5) { a *= px * px / 2.25; px = 1.5; }
  float tw = aTw.x > 0.0 ? 1.0 + uTwinkle * uMotion * 0.4 * sin(6.2831853 * uTime / aTw.x + aTw.y) : 1.0;
  gl_PointSize = min(px, 160.0);
  vColor = aColor * tw; vAlpha = a; vShape = aShape;
}`;
const FIELD_FS = /* glsl */ `
uniform float uMode; uniform sampler2D uSpike;
varying vec3 vColor; varying float vAlpha; varying vec2 vShape;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a;
  if (uMode > 1.5) {
    // 회절 십자 스프라이트.
    vec3 t = texture2D(uSpike, gl_PointCoord).rgb;
    gl_FragColor = vec4(vColor * t, vAlpha); return;
  } else if (uMode > 0.5) {
    // 먼 작은 은하: 회전한 타원 가우시안(vShape = 축비, 각도).
    float c = cos(vShape.y), s = sin(vShape.y);
    vec2 e = vec2(c * q.x + s * q.y, (-s * q.x + c * q.y) / max(0.2, vShape.x));
    float r2 = dot(e, e); if (r2 > 1.0) discard;
    a = exp(-r2 * 3.5) * (1.0 - r2);
  } else {
    float r2 = dot(q, q); if (r2 > 1.0) discard;
    a = (exp(-r2 * 4.5) - 0.011109) / 0.988891 + 0.35 * (1.0 - smoothstep(0.2, 0.25, sqrt(r2)));
  }
  gl_FragColor = vec4(vColor, a * vAlpha);
}`;
const SPIKE_FS = /* glsl */ `
varying vec2 vUv;
float ray(vec2 p, float ang, float len, float width) {
  float c = cos(ang), s = sin(ang); vec2 d = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  float along = abs(d.x) / len; if (along > 1.0) return 0.0;
  return exp(-d.y * d.y / (width * width)) * pow(1.0 - along, 2.2);
}
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length(p);
  float core = exp(-r * r * 140.0) * 1.6 + exp(-r * r * 22.0) * 0.35 + exp(-r * 6.0) * 0.05;
  float spikes = 0.0;
  for (int k = 0; k < 2; k++) spikes += ray(p, float(k) * 1.5707963, 1.0, 0.012 + 0.01 * (1.0 - r));
  for (int k = 0; k < 2; k++) spikes += 0.55 * ray(p, 0.7853982 + float(k) * 1.5707963, 0.42, 0.01);
  vec3 col = vec3(1.0) * core + vec3(0.82, 0.88, 1.0) * spikes * 0.9;
  gl_FragColor = vec4(col, 1.0);
}`;
const NOISE_FS = /* glsl */ `
varying vec2 vUv;
float h(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
// 이음매 없는 타일: 원통 두 개로 감은 3D 노이즈(가로 · 세로 둘 다 이어진다).
float tile(vec2 uv, float z) { float a = uv.x * 6.2831853, b = uv.y * 6.2831853;
  vec3 p = vec3(cos(a) * 1.6, sin(a) * 1.6 + cos(b) * 1.6, sin(b) * 1.6 + z);
  float v = 0.0, w = 0.5; for (int k = 0; k < 5; k++) { v += w * n3(p); p *= 2.03; w *= 0.5; } return v; }
void main() { gl_FragColor = vec4(tile(vUv, 0.0), tile(vUv, 3.7), tile(vUv, 7.3), 1.0); }`;
const FOG_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FOG_FS = /* glsl */ `
uniform sampler2D uNoise; uniform float uTime, uAlpha, uAspect, uMotion; uniform vec2 uShift;
uniform vec3 uTint[4]; uniform vec3 uTintAt[4];
varying vec2 vUv;
void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  float t = uTime * 0.004 * uMotion;
  vec4 a = texture2D(uNoise, p * 0.55 + uShift * 0.6 + vec2(t, t * 0.6));
  vec4 b = texture2D(uNoise, p * 1.3 + uShift * 1.1 - vec2(t * 0.7, t * 1.3));
  // 3D 노이즈: 세 채널(세 깊이)을 시간으로 넘나들며 섞는다.
  float z = 0.5 + 0.5 * sin(uTime * 0.05 * uMotion);
  float n = mix(a.r, a.g, z) * 0.65 + mix(b.g, b.b, 1.0 - z) * 0.35;
  float d = smoothstep(0.5, 0.86, n);
  vec3 col = vec3(0.0); float wsum = 0.0;
  for (int k = 0; k < 4; k++) { vec2 at = uTintAt[k].xy; float w = uTintAt[k].z / (0.05 + dot(p - at, p - at)); col += uTint[k] * w; wsum += w; }
  col = wsum > 0.0 ? col / wsum : vec3(0.5, 0.55, 0.8);
  gl_FragColor = vec4(col, d * uAlpha);
}`;

type Layer = { pts: T.Points; mat: T.ShaderMaterial; k: number };
export class Starfield {
  readonly back: T.Group;
  readonly front: T.Group;
  readonly spike: T.WebGLRenderTarget;
  private readonly noise: T.WebGLRenderTarget;
  private readonly layers: Layer[] = [];
  private readonly fog: T.Mesh;
  readonly fogU: { uNoise: T.IUniform; uTime: T.IUniform<number>; uAlpha: T.IUniform<number>; uAspect: T.IUniform<number>; uMotion: T.IUniform<number>; uShift: T.IUniform<T.Vector2>; uTint: T.IUniform<T.Vector3[]>; uTintAt: T.IUniform<T.Vector3[]> };
  private readonly mats: T.Material[] = [];
  private readonly geos: T.BufferGeometry[] = [];
  /** 금지 구역(모든 층이 같은 값을 본다). */ private readonly avoid: T.IUniform<T.Vector4[]>;
  private readonly view: T.IUniform<T.Vector2>;
  private spikeMat!: T.ShaderMaterial;

  constructor(private readonly THREE: Three, renderer: T.WebGLRenderer, shared: Shared, seed = hash32("mirror-field-v2")) {
    const r = seededRandom(seed);
    this.back = new THREE.Group(); this.front = new THREE.Group();
    this.avoid = { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) }; this.view = { value: new THREE.Vector2(1, 1) };
    // 시작할 때 한 번: 회절 십자 · 노이즈 텍스처를 셰이더로 굽는다.
    this.spike = this.bakeTexture(renderer, 128, SPIKE_FS);
    this.noise = this.bakeTexture(renderer, 256, NOISE_FS, true);
    const temp = (t: number) => [0.62 + 0.38 * t, 0.72 + 0.2 * t, 1 - 0.42 * t];
    type Pt = { pos: [number, number, number]; col: number[]; size: number; tw: number; shape?: [number, number]; flag: number; flux: number };
    // 먼 하늘 방향(카메라 앞 ±38° × ±26°, 거리 d) — 가로 미리보기 · 세로 카드 · 폰 화면을 다 덮는다.
    const dome = (d: number) => (): [number, number, number] => [Math.tan((r() * 2 - 1) * 0.663) * d, Math.tan((r() * 2 - 1) * 0.454) * d, -d];
    const far = dome(100), mid = dome(60), gal = dome(85), lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const star = (pos: [number, number, number], col: number[], size: number, tw: number, px = size): Pt => ({ pos, col, size, tw, flag: 0, flux: lum(col) * px * px });
    const farPts = Array.from({ length: 4000 }, () => { const p = far(), t = r(); return star(p, temp(t).map(c => c * (0.22 + 0.5 * Math.pow(r(), 2.2))), 0.6 + r() * 0.6, 0); });
    // 먼 작은 은하(7.4): 정해진 4색, 알파 0.35~0.7(더하기 섞기라 색에 곱한다), 크기는 예전의 80%.
    const galPts = Array.from({ length: 300 }, (): Pt => { const p = gal(), c = DISTANT_COLORS[Math.floor(r() * DISTANT_COLORS.length)], a = 0.35 + r() * 0.35, b = 0.3 * a; return { pos: p, col: [lin(c[0]) * b, lin(c[1]) * b, lin(c[2]) * b], size: (2.5 + r() * 4.5) * 0.8, tw: 0, shape: [0.3 + r() * 0.7, r() * Math.PI], flag: 0, flux: 0 }; });
    const midPts = Array.from({ length: 600 }, () => { const p = mid(), t = r(); return star(p, temp(t).map(c => c * (0.35 + 0.6 * Math.pow(r(), 2))), 0.9 + r() * 0.9, r() < 0.25 ? 3 + r() * 4 : 0); });
    // 가까운 밝은 별 56(세계에 고정, 시차 최대, 은하들 사이 · 앞) + 장식 십자 4(하늘 기본 틀 안쪽 고리, 내 은하 둘레를 피해).
    const nearPts = Array.from({ length: 56 }, () => { const p: [number, number, number] = [(r() * 2 - 1) * 9, (r() * 2 - 1) * 13, -5 + r() * 9], t = r(), size = 2.2 + r() * 1.8; return star(p, temp(t).map(c => c * (0.8 + r() * 0.8)), size, 3 + r() * 4, size * 1.1); });
    const spikePts = Array.from({ length: SPIKE_COUNT }, (_, i): Pt => {
      const a = ((i + r() * 0.8) / SPIKE_COUNT) * Math.PI * 2, rad = 3 + r() * 2.2, t = r();
      return { pos: [Math.cos(a) * rad * 0.75, Math.sin(a) * rad * 1.3, -2.5 + r() * 4], col: temp(t).map(c => c * SPIKE_BRIGHT * (0.7 + r() * 0.3)), size: 34 + r() * 30, tw: 3 + r() * 4, flag: 2, flux: 0 };
    });
    // 밝기 상위 5%(빛 세기 = 밝기 × 화면 지름²): 금지 구역에서 지운다.
    const stars = [...farPts, ...midPts, ...nearPts], cut = stars.map(p => p.flux).sort((a, b) => b - a)[Math.floor(stars.length * 0.05)];
    for (const p of stars) if (p.flux >= cut) p.flag = 1;
    const make = (pts: Pt[], mode: number, world: number, alpha: number, order: number, k: number, group: T.Group) => {
      const n = pts.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), tw = new Float32Array(n * 2), shape = new Float32Array(n * 2), flag = new Float32Array(n);
      pts.forEach((s, i) => { pos.set(s.pos, i * 3); col.set(s.col, i * 3); size[i] = s.size; tw.set([s.tw, r() * 6.28], i * 2); shape.set(s.shape ?? [1, 0], i * 2); flag[i] = s.flag; });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3)); geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
      geo.setAttribute("aTw", new THREE.BufferAttribute(tw, 2)); geo.setAttribute("aShape", new THREE.BufferAttribute(shape, 2)); geo.setAttribute("aFlag", new THREE.BufferAttribute(flag, 1));
      const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, uAlpha: { value: alpha }, uWorld: { value: world }, uMode: { value: mode }, uSpike: { value: this.spike.texture }, uMaxPx: { value: 1e4 }, uAvoid: this.avoid, uView: this.view }, vertexShader: FIELD_VS, fragmentShader: FIELD_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const pts3 = new THREE.Points(geo, mat); pts3.frustumCulled = false; pts3.renderOrder = order;
      const holder = k < 1 ? new THREE.Group() : group; if (k < 1) { holder.add(pts3); group.add(holder); } else group.add(pts3);
      this.layers.push({ pts: pts3, mat, k }); this.mats.push(mat); this.geos.push(geo);
      return mat;
    };
    make(farPts, 0, 0, 1, -5, PARALLAX.far, this.back);
    make(galPts, 1, 0, 1, -4, PARALLAX.galaxies, this.back);
    make(midPts, 0, 0, 1, -3, PARALLAX.mid, this.back);
    make(nearPts, 0, 1, 1, 4, 1, this.front);
    this.spikeMat = make(spikePts, 2, 1, 1, 5, 1, this.front);
    // 성운 안개(화면 전체, 맨 뒤).
    this.fogU = { uNoise: { value: this.noise.texture }, uTime: shared.uTime, uAlpha: { value: 0.04 }, uAspect: { value: 0.5 }, uMotion: shared.uMotion, uShift: { value: new THREE.Vector2() },
      uTint: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0.5, 0.55, 0.8)) }, uTintAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 0)) } };
    const fogMat = new THREE.ShaderMaterial({ uniforms: this.fogU, vertexShader: FOG_VS, fragmentShader: FOG_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    this.fog = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fogMat); this.fog.frustumCulled = false; this.fog.renderOrder = -10;
    this.back.add(this.fog); this.mats.push(fogMat); this.geos.push(this.fog.geometry);
  }
  private bakeTexture(renderer: T.WebGLRenderer, size: number, fs: string, repeat = false): T.WebGLRenderTarget {
    const THREE = this.THREE, rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    if (repeat) { rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; }
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mat = new THREE.ShaderMaterial({ vertexShader: FOG_VS, fragmentShader: fs, depthTest: false, depthWrite: false }), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false; scene.add(quad);
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(prev);
    quad.geometry.dispose(); mat.dispose();
    return rt;
  }
  /** 카메라를 따라가는 층(시차): 카메라 위치의 (1 − k)만큼 따라간다. */
  follow(camera: T.Camera, aspect: number) {
    for (const l of this.layers) if (l.k < 1) { const holder = l.pts.parent!; holder.position.set(camera.position.x * (1 - l.k), camera.position.y * (1 - l.k), camera.position.z * (1 - l.k)); }
    this.fogU.uAspect.value = aspect;
    this.fogU.uShift.value.set(camera.position.x * 0.004, camera.position.y * 0.004);
  }
  /** 안개 색: 화면 좌표(-0.5~0.5, 세로 기준) · 무게 · 색 4개까지. */
  tint(list: readonly { x: number; y: number; w: number; rgb: readonly [number, number, number] }[]) {
    for (let k = 0; k < 4; k++) {
      const t = list[k];
      if (t) { this.fogU.uTint.value[k].set(lin(t.rgb[0]), lin(t.rgb[1]), lin(t.rgb[2])); this.fogU.uTintAt.value[k].set(t.x, t.y, t.w); }
      else this.fogU.uTintAt.value[k].set(0, 0, 0);
    }
  }
  /** 금지 구역(CSS px 사각형, 최대 4개 — 24px 넓혀 건다)과 그 화면 크기(CSS px). */
  setAvoid(rects: readonly AvoidRect[], width: number, height: number) {
    this.view.value.set(width, height);
    for (let k = 0; k < 4; k++) { const q = rects[k]; if (q) this.avoid.value[k].set(q[0] - AVOID_PAD, q[1] - AVOID_PAD, q[2] + AVOID_PAD, q[3] + AVOID_PAD); else this.avoid.value[k].set(0, 0, 0, 0); }
  }
  /** 지금 금지 구역(넓힌 값). */
  avoidRects(): AvoidRect[] { return this.avoid.value.filter(v => v.z > v.x).map(v => [v.x, v.y, v.z, v.w] as const); }
  /** 장식 십자 화면 크기 상한(CSS px) — 친구 1단계 별의 70%. */
  setSpikeMax(px: number) { this.spikeMat.uniforms.uMaxPx.value = Math.max(4, px); }
  /** 금지 구역 검사용: 표시가 붙은 점(1 = 밝기 상위 5%, 2 = 십자)의 세계 자리. */
  flagged(): { layer: T.Points; index: number; flag: number }[] {
    const out: { layer: T.Points; index: number; flag: number }[] = [];
    for (const l of this.layers) { const f = l.pts.geometry.getAttribute("aFlag") as T.BufferAttribute; for (let i = 0; i < f.count; i++) if (f.getX(i) > 0.5) out.push({ layer: l.pts, index: i, flag: f.getX(i) }); }
    return out;
  }
  /** 가까운 밝은 별 층만 밝기(카드 렌더에서 은하보다 튀지 않게). */
  setFront(k: number) { for (const l of this.layers) if (l.k >= 1) l.mat.uniforms.uAlpha.value = k; }
  /** 전체 밝기(어둠 화면 0.25 · 하늘 1). */
  setAlpha(a: number) { for (const l of this.layers) l.mat.uniforms.uAlpha.value = a; this.fogU.uAlpha.value = 0.04 * a; }
  dispose() {
    for (const m of this.mats) m.dispose();
    for (const g of this.geos) g.dispose();
    this.spike.dispose(); this.noise.dispose();
    this.back.removeFromParent(); this.front.removeFromParent();
  }
}

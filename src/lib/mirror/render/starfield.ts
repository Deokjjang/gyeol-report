/**
 * 배경(REDESIGN-01 1.6) — 시드 고정.
 *  - 별 3층: 먼 별 4,000(0.6~1.2px, 흐림) · 중간 별 600 · 가까운 밝은 별 60(그중 회절 십자 12개 안팎 — 1.2 「하늘 앞쪽 밝은 별 상위 2%」).
 *  - 아주 먼 작은 은하 300: 희미한 작은 타원 점, 색 여러 가지.
 *  - 성운 안개: 화면 전체에 3D 노이즈(시작할 때 한 번 구운 노이즈 텍스처를 두 크기 · 시간 축으로 흘림)를 알파 0.03~0.06으로, 가까운 은하 색으로 물들인다.
 *  - 시차: 먼 층은 카메라를 거의 따라가고(먼 하늘), 중간은 조금, 가까운 별은 세계에 고정 — 카메라 이동 · 기기 기울기에 따라 층마다 다르게 움직인다.
 *  - 회절 십자 스프라이트(긴 4갈래 + 짧은 4갈래, 45도 엇갈림)는 시작할 때 셰이더로 한 번 텍스처에 그린다.
 */
import type * as T from "three";
import { hash32, seededRandom } from "../hash";
import { PALETTE } from "../galaxy";
import type { Shared, Three } from "./galaxyMesh";

const lin = (c: number) => Math.pow(c / 255, 2.2);
/** 층별 시차(카메라 이동 중 이 비율만큼 세계에 남는다: 1 = 세계 고정, 0 = 화면 고정). */
export const PARALLAX = { far: 0.025, galaxies: 0.05, mid: 0.12 } as const;

const FIELD_VS = /* glsl */ `
attribute vec3 aColor; attribute float aSize; attribute vec2 aTw; attribute vec2 aShape;
uniform float uTime, uDpr, uTwinkle, uMotion, uAlpha, uPx, uWorld;
varying vec3 vColor; varying float vAlpha; varying vec2 vShape;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  // 먼 층은 화면 크기 고정(CSS px), 가까운 별(uWorld = 1)은 거리 감쇠.
  float px = aSize * uDpr * mix(1.0, uPx / max(0.5, -mv.z) * 0.02, uWorld);
  float a = uAlpha;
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

  constructor(private readonly THREE: Three, renderer: T.WebGLRenderer, shared: Shared, seed = hash32("mirror-field-v2")) {
    const r = seededRandom(seed);
    this.back = new THREE.Group(); this.front = new THREE.Group();
    // 시작할 때 한 번: 회절 십자 · 노이즈 텍스처를 셰이더로 굽는다.
    this.spike = this.bakeTexture(renderer, 128, SPIKE_FS);
    this.noise = this.bakeTexture(renderer, 256, NOISE_FS, true);
    const temp = (t: number) => [0.62 + 0.38 * t, 0.72 + 0.2 * t, 1 - 0.42 * t];
    const make = (n: number, place: (i: number) => [number, number, number], style: (i: number) => { col: number[]; size: number; tw: number; shape?: [number, number] }, mode: number, world: number, alpha: number, order: number, k: number, group: T.Group) => {
      const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), tw = new Float32Array(n * 2), shape = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { pos.set(place(i), i * 3); const s = style(i); col.set(s.col, i * 3); size[i] = s.size; tw.set([s.tw, r() * 6.28], i * 2); shape.set(s.shape ?? [1, 0], i * 2); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3)); geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
      geo.setAttribute("aTw", new THREE.BufferAttribute(tw, 2)); geo.setAttribute("aShape", new THREE.BufferAttribute(shape, 2));
      const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, uAlpha: { value: alpha }, uWorld: { value: world }, uMode: { value: mode }, uSpike: { value: this.spike.texture } }, vertexShader: FIELD_VS, fragmentShader: FIELD_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = order;
      const holder = k < 1 ? new THREE.Group() : group; if (k < 1) { holder.add(pts); group.add(holder); } else group.add(pts);
      this.layers.push({ pts, mat, k }); this.mats.push(mat); this.geos.push(geo);
      return mat;
    };
    // 먼 하늘 방향(카메라 앞 ±38° × ±26°, 거리 d) — 가로 미리보기 · 세로 카드 · 폰 화면을 다 덮는다.
    const dome = (d: number) => (): [number, number, number] => [Math.tan((r() * 2 - 1) * 0.663) * d, Math.tan((r() * 2 - 1) * 0.454) * d, -d];
    const far = dome(100), mid = dome(60), gal = dome(85);
    make(4000, far, () => { const t = r(); return { col: temp(t).map(c => c * (0.22 + 0.5 * Math.pow(r(), 2.2))), size: 0.6 + r() * 0.6, tw: 0 }; }, 0, 0, 1, -5, PARALLAX.far, this.back);
    make(300, gal, () => { const c = PALETTE[Math.floor(r() * 12)], b = 0.12 + r() * 0.22; return { col: [lin(c[0]) * b, lin(c[1]) * b, lin(c[2]) * b], size: 2.5 + r() * 4.5, tw: 0, shape: [0.3 + r() * 0.7, r() * Math.PI] }; }, 1, 0, 1, -4, PARALLAX.galaxies, this.back);
    make(600, mid, () => { const t = r(); return { col: temp(t).map(c => c * (0.35 + 0.6 * Math.pow(r(), 2))), size: 0.9 + r() * 0.9, tw: r() < 0.25 ? 3 + r() * 4 : 0 }; }, 0, 0, 1, -3, PARALLAX.mid, this.back);
    // 가까운 밝은 별 60: 세계에 고정(시차 최대), 은하들 사이 · 앞. 그중 12개 안팎 = 회절 십자.
    const nearAt = (): [number, number, number] => [(r() * 2 - 1) * 9, (r() * 2 - 1) * 13, -5 + r() * 9];
    const nearPos = Array.from({ length: 60 }, nearAt), spikeIdx = new Set(Array.from({ length: 60 }, (_, i) => i).filter(i => hash32(`spike:${seed}:${i}`) % 5 === 0));
    const plain = nearPos.filter((_, i) => !spikeIdx.has(i)), spiky = nearPos.filter((_, i) => spikeIdx.has(i));
    make(plain.length, i => plain[i], () => { const t = r(); return { col: temp(t).map(c => c * (0.8 + r() * 0.8)), size: 2.2 + r() * 1.8, tw: 3 + r() * 4 }; }, 0, 1, 1, 4, 1, this.front);
    make(spiky.length, i => spiky[i], () => { const t = r(); return { col: temp(t).map(c => c * (0.7 + r() * 0.5)), size: 34 + r() * 30, tw: 3 + r() * 4 }; }, 2, 1, 1, 5, 1, this.front);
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

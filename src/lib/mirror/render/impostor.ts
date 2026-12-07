/**
 * impostor(REDESIGN-01 1.5): 친구 은하는 처음 한 번 고품질 입자로 오프스크린 타깃(아틀라스 한 칸, high 320² · mid 256² · low 168² — R7 22.4)에 구워
 * 그림으로 두고, 하늘에서는 그 그림을 은하의 화면 회전각을 가진 판(빌보드)으로 그린다. 기울기는 구울 때 이미 들어 있다(위에서 본 원반이 아니라 그 은하를
 * 기운 채로 본 모습 — 팽대부 두께가 맞다). 텍스처 알파는 둥글게(가장자리 0).
 *  - 굽기는 프레임마다 예산(BAKE_MS = 6ms, D8에서 고친 방식)까지만, 화면 밖 은하는 굽지 않는다. 가까운(거리 순) 은하부터.
 *  - 그리기는 아틀라스 한 장마다 인스턴스 한 번(그리기 호출 1~2번) — 은하 100개여도 CPU 일이 작다.
 *  - 구운 그림은 밝기를 반으로 줄여 담고(8비트 여유), 그릴 때 1.5배로 — 작은 은하가 블룸에 하얀 덩어리로 번지지 않게 조금 어둡게.
 */
import type * as T from "three";
import { galaxyParams } from "../galaxy";
import { withPalette, type Palette } from "../growth";
import { GalaxyMesh, type Shared, type Three } from "./galaxyMesh";

export const BAKE_MS = 6;
/** 판 반지름 = 은하 반지름 × 이 값(헤일로 · 기울어진 팽대부 여유). */
export const IMPOSTOR_MARGIN = 1.3;
const PAGE = 2048, PAD = 3;
const samePal = (a: Palette | null, b: Palette | null) => a === b || (!!a && !!b && a.color === b.color && a.dust === b.dust && a.accent === b.accent);

const VS = /* glsl */ `
attribute vec3 iPos; attribute float iSize; attribute float iRot; attribute vec2 iUv; attribute float iAlpha;
uniform float uTile;
varying vec2 vUv; varying vec2 vQ; varying float vA;
void main() {
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  float c = cos(iRot), s = sin(iRot);
  mv.xy += vec2(c * position.x - s * position.y, s * position.x + c * position.y) * iSize;
  gl_Position = projectionMatrix * mv;
  vQ = position.xy * 2.0; vUv = iUv + (uv * (1.0 - 2.0 * ${PAD.toFixed(1)} / ${PAGE.toFixed(1)} / uTile) + ${PAD.toFixed(1)} / ${PAGE.toFixed(1)} / uTile) * uTile; vA = iAlpha;
}`;
const FS = /* glsl */ `
uniform sampler2D uMap; uniform float uGain; varying vec2 vUv; varying vec2 vQ; varying float vA;
void main() {
  float r = length(vQ);
  if (r > 1.0 || vA <= 0.0) discard;
  vec4 t = texture2D(uMap, vUv);
  float round = 1.0 - smoothstep(0.82, 1.0, r);
  gl_FragColor = vec4(t.rgb * uGain, vA * round);
}`;

type Slot = { key: string; seed: number; /** 사다리 답 수(15.1 — 친구 몫은 끝낸 단계 × 17). */ n: number; /** 답 색(19.3) — 바뀌면 옛 그림을 둔 채 다시 굽는다. */ pal: Palette | null; redo: boolean; page: number; index: number; baked: boolean; pos: T.Vector3; radius: number; rot: number; alpha: number };
type Page = { rt: T.WebGLRenderTarget; mesh: T.Mesh; geo: T.InstancedBufferGeometry; attrs: Record<"iPos" | "iSize" | "iRot" | "iUv" | "iAlpha", T.InstancedBufferAttribute>; used: number };

export class Impostors {
  readonly group: T.Group;
  private readonly pages: Page[] = [];
  private readonly slots = new Map<string, Slot>();
  private readonly perRow: number;
  private readonly perPage: number;
  private readonly bakeCam: T.OrthographicCamera;
  private readonly bakeScene: T.Scene;
  private readonly bakeShared: Shared;

  constructor(private readonly THREE: Three, private readonly renderer: T.WebGLRenderer, private readonly tile: number, private readonly bakeCount: number) {
    this.group = new THREE.Group();
    this.perRow = Math.floor(PAGE / tile); this.perPage = this.perRow * this.perRow;
    this.bakeCam = new THREE.OrthographicCamera(-IMPOSTOR_MARGIN, IMPOSTOR_MARGIN, IMPOSTOR_MARGIN, -IMPOSTOR_MARGIN, 0.1, 20); this.bakeCam.position.set(0, 0, 10); this.bakeCam.lookAt(0, 0, 0);
    this.bakeScene = new THREE.Scene();
    // 구울 때: 깊이 10 고정(직교), 별 크기는 칸 해상도 기준.
    this.bakeShared = { uTime: { value: 0 }, uPx: { value: (tile / (2 * IMPOSTOR_MARGIN)) * 10 }, uDpr: { value: 1 }, uTwinkle: { value: 0 }, uMotion: { value: 0 } };
  }
  private page(i: number): Page {
    while (this.pages.length <= i) {
      const THREE = this.THREE, rt = new THREE.WebGLRenderTarget(PAGE, PAGE, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
      geo.index = base.index; geo.setAttribute("position", base.getAttribute("position")); geo.setAttribute("uv", base.getAttribute("uv"));
      const n = this.perPage, mk = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
      const attrs = { iPos: mk(3), iSize: mk(1), iRot: mk(1), iUv: mk(2), iAlpha: mk(1) };
      for (const [k, a] of Object.entries(attrs)) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); }
      geo.instanceCount = 0;
      const mat = new THREE.ShaderMaterial({ uniforms: { uMap: { value: rt.texture }, uGain: { value: 1.5 }, uTile: { value: this.tile / PAGE } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 1;
      this.group.add(mesh);
      // 빈 아틀라스는 검정으로(안 구운 칸이 쓰레기 값을 보이지 않게).
      const prev = this.renderer.getRenderTarget(); this.renderer.setRenderTarget(rt); this.renderer.setClearColor(0x000000, 0); this.renderer.clear(true, false, false); this.renderer.setRenderTarget(prev);
      this.pages.push({ rt, mesh, geo, attrs, used: 0 });
    }
    return this.pages[i];
  }
  /** 은하를 하늘에 둔다(아직 굽지 않음). 같은 key면 자리 · 크기만 바꾼다. */
  set(key: string, seed: number, n: number, pos: { x: number; y: number; z: number }, radius: number, pal: Palette | null = null) {
    let s = this.slots.get(key);
    if (s && (s.seed !== seed || s.n !== n)) { s.seed = seed; s.n = n; s.pal = pal; s.baked = false; }
    if (s && !samePal(s.pal, pal)) { s.pal = pal; s.redo = true; }
    if (!s) {
      // 칸 번호(at)와 사다리 n은 다른 값이다 — R3b에서 n 매개변수를 더할 때 칸 번호를 n이라는 이름으로 남겨, 새 칸이 단계(n) 대신 칸 번호(0, 1, 2 …)로
      // 구워졌다(R6 원인 표 증상 1 · 3 · 4: 하늘에서 1단계가 나선, 5단계가 점 구름). 같은 key를 다시 set할 때만 고쳐져 화면마다 · 새로고침마다 달랐다.
      const at = this.slots.size, page = Math.floor(at / this.perPage), index = at % this.perPage;
      this.page(page).used = Math.max(this.page(page).used, index + 1);
      s = { key, seed, n, pal, redo: false, page, index, baked: false, pos: new this.THREE.Vector3(), radius, rot: 0, alpha: 0 };
      this.slots.set(key, s);
    }
    s.pos.set(pos.x, pos.y, pos.z); s.radius = radius; s.rot = galaxyParams(seed).pa;
    this.write(s);
  }
  has(key: string): boolean { return this.slots.get(key)?.baked ?? false; }
  /** 이 은하의 그림 밝기(0~1, 나타나기 · 크로스페이드 · 하늘에서 숨기기). */
  setAlpha(key: string, a: number) { const s = this.slots.get(key); if (s && s.alpha !== a) { s.alpha = a; this.write(s); } }
  setPos(key: string, pos: { x: number; y: number; z: number }, radius?: number) { const s = this.slots.get(key); if (s) { s.pos.set(pos.x, pos.y, pos.z); if (radius !== undefined) s.radius = radius; this.write(s); } }
  private write(s: Slot) {
    const p = this.page(s.page), i = s.index, col = i % this.perRow, row = Math.floor(i / this.perRow), u = this.tile / PAGE;
    p.attrs.iPos.setXYZ(i, s.pos.x, s.pos.y, s.pos.z); p.attrs.iSize.setX(i, s.radius * IMPOSTOR_MARGIN * 2); p.attrs.iRot.setX(i, s.rot);
    p.attrs.iUv.setXY(i, col * u, row * u); p.attrs.iAlpha.setX(i, s.baked ? s.alpha : 0);
    for (const a of Object.values(p.attrs)) a.needsUpdate = true;
    p.geo.instanceCount = p.used;
  }
  /**
   * 안 구운 은하를 until까지 굽는다. visible(key) = 화면 안인지(밖이면 건너뜀), order = 먼저 구울 순서(가까운 것부터).
   * 구운 은하 key 목록을 돌려준다(나타나기 연출 시작용).
   */
  bake(until: number, order: readonly string[], visible: (key: string) => boolean, force = false): string[] {
    const done: string[] = [];
    for (;;) {
      // 굽는 중인 은하(입자를 여러 프레임에 나눠 채운다 — CPU 4배 느린 폰에서 한 은하 채우기가 예산 6ms를 넘지 않게).
      if (!this.pending) {
        const key = order.find(k => { const s = this.slots.get(k); return !!s && (!s.baked || s.redo) && (force || visible(k)); });
        if (!key || (!force && performance.now() > until)) break;
        const s = this.slots.get(key)!, p = withPalette(galaxyParams(s.seed), s.pal), g = new GalaxyMesh(this.THREE, this.bakeShared, p, { count: this.bakeCount, n: s.n });
        // 판이 화면 회전각(pa)을 맡으므로 구울 때는 기울기만.
        g.root.rotation.set(0, 0, -p.pa); g.u.uStar.value = 0.012; g.u.uGain.value *= 0.5; g.setGlow(0.5);
        this.pending = { key, seed: s.seed, n: s.n, pal: s.pal, mesh: g }; s.redo = false;
      }
      const job = this.pending, s = this.slots.get(job.key);
      if (!s || s.seed !== job.seed || s.n !== job.n || !samePal(s.pal, job.pal)) { job.mesh.dispose(); this.pending = null; continue; }
      if (!job.mesh.fill(force ? Infinity : until)) break;
      this.render(s, job.mesh); job.mesh.dispose(); this.pending = null;
      s.baked = true; this.write(s); done.push(job.key);
    }
    return done;
  }
  private pending: { key: string; seed: number; n: number; pal: Palette | null; mesh: GalaxyMesh } | null = null;
  /** 아틀라스 한 칸에 그린다. */
  private render(s: Slot, g: GalaxyMesh) {
    const r = this.renderer;
    this.bakeScene.add(g.root);
    const page = this.page(s.page), col = s.index % this.perRow, row = Math.floor(s.index / this.perRow), x = col * this.tile + PAD, y = row * this.tile + PAD, w = this.tile - 2 * PAD;
    // 칸 하나만: 타깃의 viewport · scissor를 먼저 정해 두고 연다(setRenderTarget이 그 값을 GL에 건다). 다 그리면 three가 밉맵을 다시 만든다.
    const prev = r.getRenderTarget(), prevAuto = r.autoClear;
    page.rt.viewport.set(x, y, w, w); page.rt.scissor.set(col * this.tile, row * this.tile, this.tile, this.tile); page.rt.scissorTest = true;
    r.setRenderTarget(page.rt); r.autoClear = false;
    r.setClearColor(0x000000, 0); r.clear(true, false, false);
    r.render(this.bakeScene, this.bakeCam);
    page.rt.scissorTest = false; page.rt.viewport.set(0, 0, PAGE, PAGE); page.rt.scissor.set(0, 0, PAGE, PAGE);
    r.setRenderTarget(prev); r.autoClear = prevAuto;
    this.bakeScene.remove(g.root);
  }
  /** 다 구웠는가. */
  get complete(): boolean { for (const s of this.slots.values()) if (!s.baked || s.redo) return false; return true; }
  keys(): string[] { return [...this.slots.keys()]; }
  remove(key: string) { const s = this.slots.get(key); if (s) { s.alpha = 0; this.write(s); } }
  dispose() {
    this.pending?.mesh.dispose(); this.pending = null;
    for (const p of this.pages) { p.rt.dispose(); p.geo.dispose(); (p.mesh.material as T.Material).dispose(); }
    this.group.removeFromParent();
  }
}

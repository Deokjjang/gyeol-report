/**
 * 즉시 보상 사다리(REDESIGN-01 19.3, 실제 우주가 생긴 순서) — 생성기 하나 growth(seed, n, palette): n(답 수 0~85) 하나로 모든 단계를 그린다. 순수 계산(three 없음).
 *  - 첫 문항 직전 빅뱅(장면 연출) → 1~16 흩어진 빛 알갱이가 답할 때마다 가운데로 다시 모인다 · 17 성운 탄생(모인 빛이 색 가스 구름) ·
 *    18~34 성운이 짙어지고 가운데가 밝아진다(34 첫 별 점화 · 회절 십자) · 35~51 성운 곳곳에서 별이 켜진다(51 별들이 한 무리로) ·
 *    52~68 별 무리가 돌며 원반 · 나선 팔로(68 은하 탄생) · 69~85 작은 무리가 합쳐지며 커지고 밝아진다(85 거대 은하).
 *  - 모양은 시드가, 색은 답이 정한다(palette — 면 색 × 세기 · 쪽, 같은 답이면 같은 색).
 *  - 입자는 완성 은하(galaxy.ts fillParticles, 시드 고정) 그대로다. 입자마다 「이전 자리」(별 심 · 성운 가스 · 풀린 팔)와 나타나는 차례를 하나 더 갖고,
 *    n이 그 사이를 끊김 없이 보간한다. 그래서 n = 85는 완성 은하와 같은 그림이고(탄생 연출로 바로 이어진다), 모양(팔 수 · 기울기 · 색 · 성운 무늬)은 시드가 정한다.
 *  - 입자 i의 값은 (시드, i)만으로 정해진다 — 앞 n개만 그리면 같은 은하를 n개로 그린 것(품질 단계 · impostor), 여러 프레임에 나눠 채워도 같다.
 *  - 역할(입자 번호 차례): 별 심 CORE개 · 성운 가스(전체의 GAS_SHARE) · 나머지는 은하 별. WebGL 셰이더(render/galaxyMesh.ts GROW_VS)와 이 파일의 growthPoint가 같은 식이다.
 */
import { FACETS, QUESTION_BY_ID, QUESTIONS } from "../../data/mirror/questions";
import { fillParticles, makeParticles, PALETTE, preGalaxy, projector, type GalaxyParams, type Particles, type Star, type V3 } from "./galaxy";
import { hash32, seededRandom } from "./hash";

export const GROWTH_MAX = 85;
/** 사다리(19.3 표): 라운드 끝 답 수 · 그때 모양 이름(하늘의 친구 몫도 같은 말) · 큰 순간 · 연출 길이(ms). 예고 글 · 이정표 글은 없다(18.3 · 덕짱 12-03). */
export const LADDER = [
  { at: 17, shape: "성운", moment: "nebula", ms: 1200 },
  { at: 34, shape: "별", moment: "ignite", ms: 1200 },
  { at: 51, shape: "별 무리", moment: "cluster", ms: 1200 },
  { at: 68, shape: "은하", moment: "arms", ms: 1200 },
  { at: 85, shape: "거대 은하", moment: "final", ms: 1400 },
] as const;
/** 첫 문항 직전 빅뱅(19.3): 빛이 사방으로 흩어진다. 주인은 85문항 시작 때, 친구는 관계 고르기 뒤 첫 문항 직전. */
export const BANG_MS = 1500;
export type LadderStep = typeof LADDER[number];
export type Moment = LadderStep["moment"];
export const ladderAt = (n: number): LadderStep | null => LADDER.find(x => x.at === n) ?? null;
/** 친구 은하 단계(1~5, 17개마다) → 사다리 n. */
export const stageN = (stage: number): number => Math.max(0, Math.min(5, Math.round(stage))) * 17;
/** 하늘 친구 은하 단계 이름(7.3 「별 · 성단 · 은하」를 대신함). 0은 아직 없음. */
export const GROWTH_SHAPES = ["", ...LADDER.map(x => x.shape)] as const;

/**
 * 단계 값(0~1): e 모임(1~16) · m 성운 짙어짐(→ 34) · s 별 무리(→ 51) · a 팔(→ 68) · g 거대 은하(→ 85)
 *  · b 성운 탄생(16~17 사이 0 → 1, 알갱이 → 가스 구름) · f 첫 별 점화(33~34 사이 0 → 1).
 * R6(21.2 g): 계단식 — 단계 안 16개 답에서는 STEP_DRIFT(20%)만 자라고(답마다 한 걸음), 나머지 80%는 단계의 마지막 답(17k−1 → 17k) 한 칸에서 바뀐다.
 * 장면은 그 한 칸을 큰 순간 동안 0.9초에 걸쳐 지나가므로 「터짐 → 모양이 바뀜」이 한 번에 보인다. 17k에서의 값(하늘 · 확대 · 카드)은 예전과 같다.
 */
export type GrowthState = { n: number; e: number; s: number; m: number; a: number; g: number; b: number; f: number };
const c01 = (x: number) => Math.min(1, Math.max(0, x));
const sm01 = (x: number) => { const t = c01(x); return t * t * (3 - 2 * t); };
export const STEP_DRIFT = 0.2;
/** 단계 하나(from → from + 17)의 계단식 값. */
const stepOf = (n: number, from: number) => STEP_DRIFT * c01((n - from) / 16) + (1 - STEP_DRIFT) * sm01(n - from - 16);
export function growthState(n: number): GrowthState {
  return { n, e: c01(n / 17), m: stepOf(n, 17), s: stepOf(n, 34), a: stepOf(n, 51), g: stepOf(n, 68), b: sm01(n - 16), f: sm01(n - 33) };
}
/** 입자 역할(번호 차례): 별 심은 고정 수, 성운 가스는 전체의 비율(나머지가 은하 별). */
export const CORE = 224, INNER = 87, GAS_SHARE = 0.24;
/** 성운 가스 점(R6 21.2 b · g): 크기 · 밝기 배율 — 셰이더(GROW_VS)와 같은 값. 부드러운 점이 겹쳐 가스 구름으로 보인다. */
export const GAS_SIZE = 2.2, GAS_BRIGHT = 0.4;
export const gasCount = (n: number): number => Math.max(0, Math.min(n - CORE, Math.round(n * GAS_SHARE)));
/**
 * 이 n에서 그려야 하는 앞 입자 수(보이지 않는 역할은 그리지 않는다): 모임 · 성운 = 심 + 가스, 별이 켜지는 34부터 전부.
 * total = 입자 묶음 크기(가스 범위가 이 수로 정해진다), draw = 품질 단계로 줄인 그리는 수.
 */
export function growthDraw(n: number, total: number, draw = total): number {
  return n >= 34 ? draw : Math.min(draw, CORE + gasCount(total));
}

/**
 * 입자 묶음 + 사다리 값: cloud = 이전 자리(별 심 · 성운 · 풀린 팔), pcol = 이전 색(선형 × 밝기), psize = 이전 크기, role = [역할 0 심 · 1 가스 · 2 별 · 3 먼지, 나타나는 차례 0~1, 밝은 별 1].
 */
export type GrowthParticles = Particles & { pcol: Float32Array; psize: Float32Array; role: Float32Array };
export const makeGrowth = (n: number): GrowthParticles => ({ ...makeParticles(n), pcol: new Float32Array(n * 3), psize: new Float32Array(n), role: new Float32Array(n * 3) });

const lin = (c: number) => Math.pow(c / 255, 2.2);
const LIN: readonly V3[] = PALETTE.map(([r, g, b]) => [lin(r), lin(g), lin(b)] as const);
const WHITE: V3 = [1, 1, 1];
const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
type Lobe = { x: number; y: number; ux: number; uy: number; s: number; long: number; t: number };
/** 성운 무늬(시드): 덩어리 2~4개(방향 · 거리 · 크기 · 길쭉함 · 색 섞음) + 가는 실 비율. */
function nebulaOf(p: GalaxyParams): { lobes: Lobe[]; fil: number; filR: number } {
  const r = seededRandom(hash32(`nebula:${p.seed}`)), n = 2 + Math.floor(r() * 3), base = r() * Math.PI * 2;
  const lobes = Array.from({ length: n }, (_, k) => {
    const a = base + (k / n) * Math.PI * 2 + (r() - 0.5) * 1.2, d = 0.12 + r() * 0.3, dir = a + (r() - 0.5) * 1.6;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, ux: Math.cos(dir), uy: Math.sin(dir), s: 0.13 + r() * 0.15, long: 1 + r() * 1.2, t: r() };
  });
  return { lobes, fil: 0.12 + r() * 0.12, filR: 0.38 + r() * 0.2 };
}
const NEB = new Map<number, ReturnType<typeof nebulaOf>>();
const nebula = (p: GalaxyParams) => { let x = NEB.get(p.seed); if (!x) { if (NEB.size > 400) NEB.clear(); x = nebulaOf(p); NEB.set(p.seed, x); } return x; };
/**
 * 별 무리 매듭(R6 21.2 g — 51 「별이 여러 개로 갈라지며 무리를 이룬다」): 시드마다 5~8개, 가운데에서 0.16~0.42 거리 · 퍼짐 0.018~0.038.
 * 은하 별(역할 2)의 「이전 자리」가 이 매듭 둘레라서, 51에는 떨어진 별 덩어리 여러 개로 보이고 68에 돌며 팔로 풀린다. 매듭마다 앞 입자 하나는 밝은 별(role.z 1).
 */
export type Knot = { x: number; y: number; z: number; s: number };
function knotsOf(p: GalaxyParams): Knot[] {
  const r = seededRandom(hash32(`knots:${p.seed}`)), n = 5 + Math.floor(r() * 4), base = r() * Math.PI * 2;
  return Array.from({ length: n }, (_, k) => { const a = base + (k / n) * Math.PI * 2 + (r() - 0.5) * 0.9, d = 0.16 + r() * 0.26; return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.85, z: (r() - 0.5) * 0.08, s: 0.018 + r() * 0.02 }; });
}
const KN = new Map<number, Knot[]>();
export const growthKnots = (p: GalaxyParams): Knot[] => { let x = KN.get(p.seed); if (!x) { if (KN.size > 400) KN.clear(); x = knotsOf(p); KN.set(p.seed, x); } return x; };

/**
 * 입자 [from, to)를 채운다. dust = 먼지 입자(역할 3 — 팔과 함께 나타난다). 빛 입자는 완성 은하(fillParticles 5단계)를 먼저 채우고 역할 값을 더한다.
 */
export function fillGrowth(p: GalaxyParams, out: GrowthParticles, from: number, to: number, o: { dust?: boolean } = {}) {
  fillParticles(p, out, from, to, { stage: 5, dust: o.dust });
  const N = out.n, G = gasCount(N), pre = preGalaxy(p), neb = nebula(p);
  let st = 0;
  const r = () => { st = (st + 0x6d2b79f5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = () => (r() + r() + r() + r() - 2) * 1.7320508, base = Math.imul(p.seed ^ (o.dust ? 0x1b873593 : 0x68e31da4), 0x9e3779b1);
  const hue = LIN[p.color], dustHue = LIN[p.dust], accent = LIN[p.accent ?? p.dust];
  for (let i = from; i < Math.min(to, N); i++) {
    st = (base + Math.imul(i + 1, 0xcc9e2d51)) >>> 0;
    const j = i * 3, fx = out.pos[j], fy = out.pos[j + 1], fz = out.pos[j + 2];
    let px = fx, py = fy, pz = fz, col: V3 = [out.col[j], out.col[j + 1], out.col[j + 2]], size = out.size[i], role = 2, ord = r(), bright = 0;
    if (o.dust) { role = 3; }
    else if (i < CORE) {
      // 별 심(17 빅뱅 → 별): 흰 심 1(role.z 2) · 그 둘레 흰빛 INNER개(role.z 1) · 팔레트 주색 후광(가우시안, role.z 0) — 예전 1단계 별과 같은 꼴 · 같은 밝기 합.
      role = 0; ord = i / CORE;
      if (i === 0) { px = py = pz = 0; col = [1.15, 1.12, 1.08]; size = 2.4; bright = 2; } // 순백보다 살짝 낮춘 흰 심(19.4)
      else if (i <= INNER) { const q = g() * 0.03, u = r() * 2 - 1, a = r() * Math.PI * 2, s0 = Math.sqrt(1 - u * u); px = q * s0 * Math.cos(a); py = q * s0 * Math.sin(a); pz = q * u; col = scale3(mix3(WHITE, pre.vivid, 0.3), 0.12 + r() * 0.1); size = 1.4 + r() * 0.6; bright = 1; }
      else { px = g() * 0.11; py = g() * 0.11; pz = g() * 0.11; col = scale3(pre.vivid, 0.031 * (0.65 + 0.7 * r())); size = 3 + r() * 2; }
    } else if (i < CORE + G) {
      // 성운 가스(17~34): 시드 덩어리 + 가는 실, 덩어리마다 답 색 셋(주색 · 둘째 · 셋째) 중 하나에서 둘째 색 쪽으로. 모임 단계(1~16)에는 앞 40%가 흩어진 빛 알갱이로 모여든다.
      role = 1; ord = (i - CORE) / Math.max(1, G);
      const li = Math.floor(r() * neb.lobes.length);
      if (r() < neb.fil) { const a = r() * Math.PI * 2, rr = neb.filR * (1 + g() * 0.05); px = Math.cos(a) * rr; py = Math.sin(a) * rr * 0.8; pz = g() * 0.12; }
      else { const L = neb.lobes[li], u = g() * L.s * L.long, v = g() * L.s; px = L.x + L.ux * u - L.uy * v; py = L.y + L.uy * u + L.ux * v; pz = g() * L.s * 0.9; }
      const t = Math.min(1, Math.max(0, neb.lobes[0].t * 0.6 + r() * 0.4)), b = (0.03 + 0.03 * r()) * (3600 / Math.max(1, G)), own = [hue, dustHue, accent][li % 3];
      col = scale3(mix3(own, dustHue, t * 0.5), b); size = 5 + r() * 4;
    } else {
      // 은하 별(R6 21.2 g): 별 무리 매듭 둘레(51) — 팔 단계(52~68)에 돌며 제자리(팔)로 풀린다. 매듭마다 맨 앞 입자 하나는 밝은 별(앞 차례로 먼저 켜짐).
      const K = growthKnots(p), at = i - CORE - G;
      if (at < K.length) { const k = K[at]; px = k.x; py = k.y; pz = k.z; ord = 0.05 + (0.03 * at) / K.length; col = scale3(mix3(WHITE, hue, 0.2), 1.3); size = 2.4 + r() * 0.4; bright = 1; }
      else { const k = K[Math.floor(r() * K.length)]; px = k.x + g() * k.s; py = k.y + g() * k.s; pz = k.z + g() * k.s * 0.7; }
    }
    out.cloud[j] = px; out.cloud[j + 1] = py; out.cloud[j + 2] = pz;
    out.pcol[j] = col[0]; out.pcol[j + 1] = col[1]; out.pcol[j + 2] = col[2];
    out.psize[i] = size; out.role[j] = role; out.role[j + 1] = ord; out.role[j + 2] = bright;
  }
}

/** 한 입자의 지금 모습(셰이더 GROW_VS와 같은 식 — 시간 회전 · 반짝임 · 화면 크기 보정 빼고). 보이지 않으면 alpha 0. */
export type GrowthPoint = { x: number; y: number; z: number; r: number; g: number; b: number; size: number; alpha: number };
const smooth = (a: number, b: number, x: number) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function growthPoint(gp: GrowthParticles, i: number, st: GrowthState, gain: number, boost = 0): GrowthPoint {
  const j = i * 3, role = gp.role[j], ord = gp.role[j + 1], pflag = gp.role[j + 2], A = st.a * st.a * (3 - 2 * st.a), { e, s, m, b, f } = st;
  let qx = gp.cloud[j], qy = gp.cloud[j + 1], qz = gp.cloud[j + 2], preA = 1, preS = gp.psize[i], preB = 1;
  const pr = gp.pcol[j], pg = gp.pcol[j + 1], pb = gp.pcol[j + 2];
  if (role < 0.5) {
    // 별 심: 흰 점(n = 0부터, 18.4) → 성운 속에서 가운데가 밝아지고(m) → 34에 첫 별로 점화(f), 그 뒤 별들과 함께 자란다(s).
    // R6: 51(별 무리)에는 첫 별이 여러 별로 갈라지므로 가운데 별은 작고 어두워진다(매듭 별이 주인공).
    const k = 1 + 0.5 * m + 0.3 * s; qx *= k; qy *= k; qz *= k;
    preA = pflag > 1.5 ? 0.85 + 0.15 * Math.max(e, f) : Math.max((pflag > 0.5 ? 0.45 : 0.55) * m * b, f);
    preS *= (1 + 0.2 * m) * (1 - 0.4 * s) * (pflag > 1.5 ? 1 + 0.6 * (1 - f) : 1); preB = (0.7 + 0.3 * f) * (1 - 0.6 * s) * (1 + boost);
  } else if (role < 1.5) {
    // 가스: 흩어진 알갱이(반지름 2.6배 → 0.15배로 모임) → 17에 성운(0.45 → 1배로 짙어지며 퍼짐). R6: 성운은 크고 흐린 부드러운 점(셰이더 vSoft)이라
    // 점 덩어리가 아니라 가스 구름으로 보인다(크기 2.2배 · 밝기 0.4배), 별 무리(s)에는 엷어진다.
    const kg = 2.6 - 2.45 * e, kn = 0.45 + 0.35 * m, k = kg + (kn - kg) * b; qx *= k; qy *= k; qz *= k;
    const grain = (0.35 + 0.55 * e) * (ord <= 0.4 ? 1 : 0) * (1 - b), neb = smooth(ord * 0.9, ord * 0.9 + 0.1, 0.3 + 0.7 * m) * b * (1 - 0.75 * s);
    preA = grain + neb; preS = 2.6 + (preS * GAS_SIZE - 2.6) * b; preB = 9 + (GAS_BRIGHT * (1.2 + 0.3 * m + boost) - 9) * b;
  } else if (role > 2.5) { preA = 0; }
  // 별: 매듭 자리 그대로 켜진다(s) — 51에 떨어진 별 덩어리 여럿.
  const vis = role > 1.5 && role < 2.5 ? smooth(ord - 0.04, ord, 0.35 * s + 0.25 * st.a + 0.4 * st.g + 0.001) : 1;
  // R6(21.2 g — 85 「크기가 확 커지고 가운데가 밝아진다」): 은하(68)는 0.7배 크기 · 0.7배 밝기, 거대 은하(85)에서 1배.
  const fk = 0.7 + 0.3 * st.g, gk = 0.7 + 0.3 * st.g, fx = gp.pos[j] * fk, fy = gp.pos[j + 1] * fk, fz = gp.pos[j + 2] * fk;
  // 팔 단계: 감기기 전 자리에서 돌며 모인다(가스 · 별 — 남은 만큼 더 돈다).
  const tw = role > 0.5 && role < 2.5 ? (1 - A) * 1.6 : 0, c = Math.cos(tw), sn = Math.sin(tw);
  const rx = qx * c - qy * sn, ry = qx * sn + qy * c;
  const x = rx + (fx - rx) * A, y = ry + (fy - ry) * A, z = qz + (fz - qz) * A;
  const flag = gp.meta[j + 2], dust = role > 2.5, fb = (dust ? 1 : flag > 0 && !dust ? 1 : gain) * (dust ? 1 : gk), fs = gp.size[i] * (dust ? 1 : flag > 0 ? 1.35 : 1);
  const finalA = dust ? gp.meta[j + 2] : 1, alpha = (preA + (finalA - preA) * A) * vis;
  return {
    x, y, z, alpha, size: preS + (fs - preS) * A,
    r: pr * preB + (gp.col[j] * fb - pr * preB) * A, g: pg * preB + (gp.col[j + 1] * fb - pg * preB) * A, b: pb * preB + (gp.col[j + 2] * fb - pb * preB) * A,
  };
}

/**
 * 회절 십자(34 첫 별 점화부터): 별 심 하나에 — 갈래 길이(틀 반폭 대비) 0.7 → 1, 세기는 자랄수록. R6: 51(별 무리)로 넘어가며 첫 별이 여러 별로 갈라지므로
 * 십자는 그 전환(50 → 51)에서 사라진다(34 = 십자 하나 · 51 = 매듭 별 여럿으로 모양이 갈린다). 없으면 null.
 */
export function growthCross(p: GalaxyParams, n: number): { size: number; len: number; gain: number; alpha: number; col: V3; period: number } | null {
  if (n < 33) return null;
  const st = growthState(n), alpha = st.f * (1 - smooth(0.4, 1, st.s)) * (1 - smooth(0, 0.5, st.a));
  if (alpha <= 0.001) return null;
  const pre = preGalaxy(p);
  return { size: 2, len: 0.7 + 0.3 * st.s, gain: 1.2 + 0.5 * st.s, alpha, col: mix3(WHITE, pre.vivid, 0.3), period: pre.period };
}

/** 빛번짐 판 세기(완성 = 1): 성운이 피어나면 조금(R6: 0.5 → 0.2 — 34 첫 별이 흰 덩어리로 번지지 않고 십자 별로 보이게), 팔이 생기면서 완성 값으로. */
export const growthGlow = (st: GrowthState): number => 0.2 * st.m * (1 - st.a) + st.a * (0.6 + 0.4 * st.g);
const GAIN_REF = 20000;
/** 입자 수 → 밝기 보정(GalaxyMesh와 같은 식): 이 수일 때 1, 타원은 0.4배. */
export const growthGain = (p: GalaxyParams, n: number): number => Math.min(6, GAIN_REF / Math.max(1, n)) * (p.kind === "elliptical" ? 0.4 : 1);

const enc = (c: number) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
/**
 * 2D 대체 · 미리보기 SVG용 별 목록: growth(seed, n)을 입자 count개(완성 기준)로 — WebGL과 같은 입자 · 같은 식. 먼지는 맨 뒤.
 */
export function growthStars(p: GalaxyParams, n: number, count = 900): Star[] {
  const st = growthState(n), N = Math.max(1, Math.round(count)), L = makeGrowth(N), proj = projector(p), out: Star[] = [], gain = growthGain(p, N);
  const draw = growthDraw(n, N);
  fillGrowth(p, L, 0, draw);
  const nd = n >= 51 && p.kind !== "elliptical" ? Math.round(N * p.dustiness * 0.5) : 0, D = makeGrowth(nd);
  fillGrowth(p, D, 0, nd, { dust: true });
  for (const [buf, dust, lim] of [[L, false, draw], [D, true, nd]] as const) for (let i = 0; i < lim; i++) {
    const q = growthPoint(buf, i, st, gain);
    if (q.alpha <= 0.002) continue;
    const [x, y, z] = proj(q.x, q.y, q.z), m = Math.max(q.r, q.g, q.b, 1e-6);
    out.push({ x, y, z, cx: x, cy: y, dust, size: q.size * (dust ? 1.1 : 1), alpha: dust ? q.alpha : Math.min(1, m * 0.62 * q.alpha), css: dust ? `rgb(${enc(q.r)},${enc(q.g)},${enc(q.b)})` : `rgb(${enc(q.r / m)},${enc(q.g / m)},${enc(q.b / m)})` });
  }
  return out;
}
/** 2D 빛번짐 세기(paintGlow alpha) — 셰이더 빛번짐 판과 같은 값. */
export const growthGlowAlpha = (n: number): number => growthGlow(growthState(n));

// ── 답이 정하는 색(19.3) ────────────────────────────────
/** 답 색: 주색(심 · 팔) · 둘째(가스 · 먼지) · 셋째(성운 덩어리 하나) — 팔레트 번호(galaxy.ts PALETTE). */
export type Palette = { color: number; dust: number; accent: number };
export const TONE_COUNT = FACETS.length * 2;
const FACET_AT = new Map<string, number>(FACETS.map((f, i) => [f.id, i]));
const PER_FACET = FACETS.map(f => QUESTIONS.filter(q => q.facet === f.id).length);
/** 면 색(19.3): 면마다 두 톤 — 그 면의 A 쪽 · B 쪽(색상환 반대편). 면 20개를 12색에 고르게 편다. */
export const facetTone = (facet: number, side: "a" | "b"): number => (((facet * 5) % 12) + (side === "b" ? 6 : 0)) % 12;
/**
 * 답 → 면 색 무게(면 × 쪽 = TONE_COUNT칸): 「확실히」 2 · 「조금」 1. base(이전 무게)에 더한다. level null(모름)은 뺀다.
 * 쪽은 measure.ts pickOf와 같은 규칙(레벨 2 · 3 = 문항 key 쪽).
 */
export function toneWeights(list: Iterable<readonly [string, number | null]>, base?: readonly number[] | null): number[] {
  const w = base && base.length === TONE_COUNT ? [...base] : new Array<number>(TONE_COUNT).fill(0);
  for (const [id, level] of list) {
    const q = QUESTION_BY_ID.get(id), f = q ? FACET_AT.get(q.facet) : undefined;
    if (!q || f === undefined || level === null || level === undefined) continue;
    const side = level >= 2 ? q.key : q.key === "a" ? "b" : "a";
    w[f * 2 + (side === "a" ? 0 : 1)] += level === 0 || level === 3 ? 2 : 1;
  }
  return w;
}
/**
 * 무게 → 답 색(같은 무게면 같은 색): 면 문항 수로 나눈 쪽 세기가 큰 톤 차례로 주색 · 둘째 · 셋째(서로 다른 색). 답이 없으면 null(시드 색).
 */
export function answerPalette(w: readonly number[] | null | undefined): Palette | null {
  if (!w || !w.some(x => x > 0)) return null;
  const order = w.map((x, t) => ({ t, k: x / (2 * Math.max(1, PER_FACET[t >> 1])) })).filter(x => x.k > 0).sort((a, b) => b.k - a.k || a.t - b.t);
  const picks: number[] = [];
  for (const { t } of order) { const c = facetTone(t >> 1, t % 2 ? "b" : "a"); if (!picks.includes(c)) picks.push(c); if (picks.length === 3) break; }
  const color = picks[0], dust = picks[1] ?? (color + 4) % 12, accent = picks[2] ?? (dust + 4) % 12;
  return { color, dust, accent };
}
/** 시드 모양에 답 색을 입힌다(없으면 시드 그대로). */
export const withPalette = (p: GalaxyParams, pal: Palette | null | undefined): GalaxyParams => (pal ? { ...p, color: pal.color, dust: pal.dust, accent: pal.accent } : p);
/** 팔레트 번호 → CSS 색(단어 칩 빛 등). */
export const paletteCss = (i: number, a = 1): string => { const [r, g, b] = PALETTE[((i % 12) + 12) % 12]; return `rgba(${r},${g},${b},${a})`; };
/** 면 색 한 톤(선형 RGB, 알갱이). */
export const toneLin = (facet: number, side: "a" | "b"): V3 => LIN[facetTone(facet, side)];

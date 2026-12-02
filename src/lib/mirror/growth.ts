/**
 * 즉시 보상 사다리(REDESIGN-01 15.1) — 생성기 하나 growth(seed, n): n(답 수 0~85) 하나로 모든 단계를 그린다. 순수 계산(three 없음).
 *  - 1~16 기운: 빛 알갱이가 한 점으로 모이고 흐린 빛이 진해진다 · 17 빅뱅 → 별 · 18~34 별이 자란다(크기 · 밝기 · 십자 길이) ·
 *    35~51 별 둘레에 색 가스 성운 · 52~68 성운이 돌며 나선 팔로 모인다(은하) · 69~85 거대 은하(입자 수 · 밝기 · 크기 · 후광 최대).
 *  - 입자는 완성 은하(galaxy.ts fillParticles, 시드 고정) 그대로다. 입자마다 「이전 자리」(별 심 · 성운 가스 · 풀린 팔)와 나타나는 차례를 하나 더 갖고,
 *    n이 그 사이를 끊김 없이 보간한다. 그래서 n = 85는 완성 은하와 같은 그림이고(탄생 연출로 바로 이어진다), 모양(팔 수 · 기울기 · 색 · 성운 무늬)은 시드가 정한다.
 *  - 입자 i의 값은 (시드, i)만으로 정해진다 — 앞 n개만 그리면 같은 은하를 n개로 그린 것(품질 단계 · impostor), 여러 프레임에 나눠 채워도 같다.
 *  - 역할(입자 번호 차례): 별 심 CORE개 · 성운 가스(전체의 GAS_SHARE) · 나머지는 은하 별. WebGL 셰이더(render/galaxyMesh.ts GROW_VS)와 이 파일의 growthPoint가 같은 식이다.
 */
import { fillParticles, makeParticles, PALETTE, preGalaxy, projector, type GalaxyParams, type Particles, type Star, type V3 } from "./galaxy";
import { hash32, seededRandom } from "./hash";

export const GROWTH_MAX = 85;
/** 사다리(15.1 표): 라운드 끝 답 수 · 그때 모양 이름 · 큰 순간 · 연출 길이(ms) · 다음 모양 예고 말(라운드 시작 줄). */
export const LADDER = [
  { at: 17, shape: "별", moment: "bigbang", ms: 1200, verb: "별이 태어나요" },
  { at: 34, shape: "큰 별", moment: "pulse", ms: 800, verb: "별이 더 커져요" },
  { at: 51, shape: "성운", moment: "bloom", ms: 1000, verb: "성운이 생겨요" },
  { at: 68, shape: "은하", moment: "arms", ms: 1000, verb: "은하가 생겨요" },
  { at: 85, shape: "거대 은하", moment: "final", ms: 1400, verb: "거대 은하가 돼요" },
] as const;
export type LadderStep = typeof LADDER[number];
export type Moment = LadderStep["moment"];
export const ladderAt = (n: number): LadderStep | null => LADDER.find(x => x.at === n) ?? null;
/** 친구 은하 단계(1~5, 17개마다) → 사다리 n. */
export const stageN = (stage: number): number => Math.max(0, Math.min(5, Math.round(stage))) * 17;
/** 하늘 친구 은하 단계 이름(7.3 「별 · 성단 · 은하」를 대신함). 0은 아직 없음. */
export const GROWTH_SHAPES = ["", ...LADDER.map(x => x.shape)] as const;
/** 다음 모양까지(라운드 시작 줄 · 결과 화면 「다음: 성운」). 85 이상이면 null. */
export function nextStep(n: number): { left: number; step: LadderStep } | null {
  const step = LADDER.find(x => x.at > n);
  return step ? { left: step.at - n, step } : null;
}
/** 라운드 시작 줄(15.1): 0 → 「17개 답하면 별이 태어나요」, 그 뒤 → 「17개 더 답하면 성운이 생겨요」(이어서 하기는 남은 수). */
export function startLine(n: number): string | null {
  const x = nextStep(n);
  return x ? `${x.left}개 ${n > 0 ? "더 " : ""}답하면 ${x.step.verb}` : null;
}
/**
 * 데모 하늘(9.1 첫 화면 · 로그인): 고정 시드 나선 은하 하나 + 친구 몫 14개(별 · 큰 별 · 성운) + 작은 은하 2개 — 만든 값(실제 사용자 아님).
 */
export const DEMO_SKY = {
  seed: 20251203,
  friends: Array.from({ length: 16 }, (_, i) => ({ key: `demo${i}`, seed: hash32(`demo-sky:${i}`), stage: i < 14 ? 1 + (i % 3) : 4 + (i - 14), group: i % 3, agree: 40 + ((i * 37) % 55), answered: (i < 14 ? 1 + (i % 3) : 4 + (i - 14)) * 17 })),
} as const;
/** 가입 화면 「성운이 짙은 빈 자리」(9.1): 별 심 없이 성운만(사다리 44). */
export const NEBULA_SPOT = { seed: 20251204, n: 44 } as const;
/** 결과 화면 「17개 더 답하기」 아래 작은 글자(15.1). */
export const nextLabel = (n: number): string | null => { const x = nextStep(n); return x ? `다음: ${x.step.shape}` : null; };

/** 단계 값(0~1): e 기운 · s 별 자람 · m 성운 · a 팔(은하) · g 거대 은하 · b 별 탄생(16.6~17 사이 0 → 1, 알갱이 → 별). */
export type GrowthState = { n: number; e: number; s: number; m: number; a: number; g: number; b: number };
const c01 = (x: number) => Math.min(1, Math.max(0, x));
export function growthState(n: number): GrowthState {
  return { n, e: c01(n / 17), s: c01((n - 17) / 17), m: c01((n - 34) / 17), a: c01((n - 51) / 17), g: c01((n - 68) / 17), b: c01((5 * n - 83) / 2) }; // b = (n − 16.6) / 0.4, 17에서 정확히 1
}
/** 입자 역할(번호 차례): 별 심은 고정 수, 성운 가스는 전체의 비율(나머지가 은하 별). */
export const CORE = 224, INNER = 87, GAS_SHARE = 0.24;
export const gasCount = (n: number): number => Math.max(0, Math.min(n - CORE, Math.round(n * GAS_SHARE)));
/**
 * 이 n에서 그려야 하는 앞 입자 수(보이지 않는 역할은 그리지 않는다): 기운 = 심 + 가스(알갱이), 별 = 심, 성운 = 심 + 가스, 은하부터 전부.
 * total = 입자 묶음 크기(가스 범위가 이 수로 정해진다), draw = 품질 단계로 줄인 그리는 수.
 */
export function growthDraw(n: number, total: number, draw = total): number {
  const core = Math.min(draw, CORE), gas = Math.min(draw, CORE + gasCount(total));
  return n >= 51 ? draw : n >= 34 || n < 17 ? gas : core;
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
 * 입자 [from, to)를 채운다. dust = 먼지 입자(역할 3 — 팔과 함께 나타난다). 빛 입자는 완성 은하(fillParticles 5단계)를 먼저 채우고 역할 값을 더한다.
 */
export function fillGrowth(p: GalaxyParams, out: GrowthParticles, from: number, to: number, o: { dust?: boolean } = {}) {
  fillParticles(p, out, from, to, { stage: 5, dust: o.dust });
  const N = out.n, G = gasCount(N), pre = preGalaxy(p), neb = nebula(p);
  let st = 0;
  const r = () => { st = (st + 0x6d2b79f5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = () => (r() + r() + r() + r() - 2) * 1.7320508, base = Math.imul(p.seed ^ (o.dust ? 0x1b873593 : 0x68e31da4), 0x9e3779b1);
  const hue = LIN[p.color], dustHue = LIN[p.dust];
  for (let i = from; i < Math.min(to, N); i++) {
    st = (base + Math.imul(i + 1, 0xcc9e2d51)) >>> 0;
    const j = i * 3, fx = out.pos[j], fy = out.pos[j + 1], fz = out.pos[j + 2];
    let px = fx, py = fy, pz = fz, col: V3 = [out.col[j], out.col[j + 1], out.col[j + 2]], size = out.size[i], role = 2, ord = r(), bright = 0;
    if (o.dust) { role = 3; }
    else if (i < CORE) {
      // 별 심(17 빅뱅 → 별): 흰 심 1(role.z 2) · 그 둘레 흰빛 INNER개(role.z 1) · 팔레트 주색 후광(가우시안, role.z 0) — 예전 1단계 별과 같은 꼴 · 같은 밝기 합.
      role = 0; ord = i / CORE;
      if (i === 0) { px = py = pz = 0; col = [1.4, 1.4, 1.4]; size = 2.4; bright = 2; }
      else if (i <= INNER) { const q = g() * 0.03, u = r() * 2 - 1, a = r() * Math.PI * 2, s0 = Math.sqrt(1 - u * u); px = q * s0 * Math.cos(a); py = q * s0 * Math.sin(a); pz = q * u; col = scale3(mix3(WHITE, pre.vivid, 0.3), 0.12 + r() * 0.1); size = 1.4 + r() * 0.6; bright = 1; }
      else { px = g() * 0.11; py = g() * 0.11; pz = g() * 0.11; col = scale3(pre.vivid, 0.031 * (0.65 + 0.7 * r())); size = 3 + r() * 2; }
    } else if (i < CORE + G) {
      // 성운 가스(35~51): 시드 덩어리 + 가는 실, 은하 색과 먼지 색 사이. 기운 단계(1~16)에는 앞 25%가 작은 알갱이로 모여든다.
      role = 1; ord = (i - CORE) / Math.max(1, G);
      if (r() < neb.fil) { const a = r() * Math.PI * 2, rr = neb.filR * (1 + g() * 0.05); px = Math.cos(a) * rr; py = Math.sin(a) * rr * 0.8; pz = g() * 0.12; }
      else { const L = neb.lobes[Math.floor(r() * neb.lobes.length)], u = g() * L.s * L.long, v = g() * L.s; px = L.x + L.ux * u - L.uy * v; py = L.y + L.uy * u + L.ux * v; pz = g() * L.s * 0.9; }
      const t = Math.min(1, Math.max(0, neb.lobes[0].t * 0.6 + r() * 0.4)), b = (0.03 + 0.03 * r()) * (3600 / Math.max(1, G));
      col = scale3(mix3(hue, dustHue, t), b); size = 5 + r() * 4;
    } else {
      // 은하 별: 풀린 팔(감기기 전) — 반지름을 줄이고 각을 반대로 돌린 자리에서 팔 단계(52~68)에 제자리로 감긴다.
      const rho = Math.hypot(fx, fy), th = Math.atan2(fy, fx) - 2.2 * rho - 0.6, r2 = 0.12 + 0.55 * rho;
      px = Math.cos(th) * r2; py = Math.sin(th) * r2; pz = fz * 2.5 + g() * 0.03;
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
  const j = i * 3, role = gp.role[j], ord = gp.role[j + 1], pflag = gp.role[j + 2], A = st.a * st.a * (3 - 2 * st.a), { e, s, m, b } = st;
  let qx = gp.cloud[j], qy = gp.cloud[j + 1], qz = gp.cloud[j + 2], preA = 1, preS = gp.psize[i], preB = 1;
  const pr = gp.pcol[j], pg = gp.pcol[j + 1], pb = gp.pcol[j + 2];
  if (role < 0.5) {
    const k = 1 + 0.8 * s + 0.25 * m; qx *= k; qy *= k; qz *= k;
    preA = b + (1 - b) * (pflag > 1.5 ? 0.3 + 0.6 * e : pflag > 0.5 ? 0.6 * e : 0.55 * e);
    preS *= 1 + 0.5 * s + 0.2 * m; preB = (1 + 0.6 * s) * (1 - 0.3 * m) * (1 + boost);
  } else if (role < 1.5) {
    const kg = 2 - 1.85 * e, kn = 0.4 + 0.6 * m, k = kg + (kn - kg) * b; qx *= k; qy *= k; qz *= k;
    const grain = (0.5 + 0.4 * e) * smooth(0, 0.2, e) * (ord <= 0.25 ? 1 : 0) * (1 - b), neb = smooth(ord * 0.9, ord * 0.9 + 0.1, m) * b;
    preA = grain + neb; preS = 2.6 + (preS - 2.6) * b; preB = 9 + (1.6 + 1.4 * m + boost - 9) * b;
  } else if (role > 2.5) { preA = 0; }
  const vis = role > 1.5 && role < 2.5 ? smooth(ord - 0.04, ord, 0.55 * st.a + 0.45 * st.g + 0.001) : 1;
  const fk = 0.82 + 0.18 * st.g, fx = gp.pos[j] * fk, fy = gp.pos[j + 1] * fk, fz = gp.pos[j + 2] * fk;
  // 팔 단계: 감기기 전 자리에서 돌며 모인다(가스 · 별 — 남은 만큼 더 돈다).
  const tw = role > 0.5 && role < 2.5 ? (1 - A) * 1.6 : 0, c = Math.cos(tw), sn = Math.sin(tw);
  const rx = qx * c - qy * sn, ry = qx * sn + qy * c;
  const x = rx + (fx - rx) * A, y = ry + (fy - ry) * A, z = qz + (fz - qz) * A;
  const flag = gp.meta[j + 2], dust = role > 2.5, fb = dust ? 1 : flag > 0 && !dust ? 1 : gain, fs = gp.size[i] * (dust ? 1 : flag > 0 ? 1.35 : 1);
  const finalA = dust ? gp.meta[j + 2] : 1, alpha = (preA + (finalA - preA) * A) * vis;
  return {
    x, y, z, alpha, size: preS + (fs - preS) * A,
    r: pr * preB + (gp.col[j] * fb - pr * preB) * A, g: pg * preB + (gp.col[j + 1] * fb - pg * preB) * A, b: pb * preB + (gp.col[j + 2] * fb - pb * preB) * A,
  };
}

/** 회절 십자(17부터): 별 심 하나에 — 갈래 길이(틀 반폭 대비) 0.7 → 1(34), 세기는 자랄수록, 팔이 생기면(52~) 사라진다. 없으면 null. */
export function growthCross(p: GalaxyParams, n: number): { size: number; len: number; gain: number; alpha: number; col: V3; period: number } | null {
  if (n < 16.6) return null;
  const st = growthState(n), alpha = st.b * (1 - 0.35 * st.m) * (1 - smooth(0, 0.5, st.a));
  if (alpha <= 0.001) return null;
  const pre = preGalaxy(p);
  return { size: 2, len: 0.7 + 0.3 * st.s, gain: 1.2 + 0.5 * st.s + 0.2 * st.m, alpha, col: mix3(WHITE, pre.vivid, 0.3), period: pre.period };
}

/** 빛번짐 판 세기(완성 = 1): 성운이 피어나면 조금, 팔이 생기면서 완성 값으로. */
export const growthGlow = (st: GrowthState): number => 0.5 * st.m * (1 - st.a) + st.a * (0.6 + 0.4 * st.g);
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

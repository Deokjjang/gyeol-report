/**
 * 하늘 배치(REDESIGN-01 1.7 — 보겔 나선 폐기). 순수 함수라 하늘(WebGL) · 2D 대체 · 공유 카드 · 링크 미리보기가 같은 배치를 쓴다.
 *  - 내 은하는 가운데(0, 0, 0), 가장 크게(ME_RADIUS).
 *  - 친구 은하는 무리(은하군)로 모인다. 무리 = 친구가 고른 친밀도 묶음, 3명 미만인 묶음은 가장 가까운 무리에 합친다(mergeGroups — 친밀도 3명 미만 숨김과 같은 원칙).
 *    무리 이름 · 수는 화면에 쓰지 않는다. 공간으로만 모인다.
 *  - 무리 중심: 내 은하 둘레 원환(반지름 3~7) 위 Poisson-disc(서로 2.5 이상), 무리마다 z −4 ~ +2. 원환은 가로를 RING_X배로 눌러 세로로 긴 타원 —
 *    세로 폰 화면(내 은하 지름 = 짧은 변 42%)에서 가로쪽 무리가 화면 밖으로 나가지 않게(PROGRESS 결정). 카드 · 미리보기는 카메라가 물러나 전부 담는다.
 *  - 무리 안: 중심에서 가우시안(σ = 0.6 + 0.12·√n), 은하끼리 최소 간격 1.1 × (두 반지름 합). 크기는 시드로 0.6~1.4배.
 *  - 싱크로율이 높을수록 무리 안에서 내 은하 쪽 · 앞쪽(z+). 아직 없으면(답 12개 미만) 무리 바깥 가장자리.
 *  - 결정론 · 안정: 주인 시드 + 친구 시드가 같으면 같은 자리. 도착 순서대로 놓고(n = 그 무리에서 몇 번째인지) 앞에 놓인 은하만 피하므로,
 *    새 친구가 와도 기존 은하는 움직이지 않는다. 어떤 친구의 싱크로율 · 무리가 바뀌면 그 은하(와 그 자리를 피해 놓였던 뒤 은하)만 옮겨진다.
 */
import { hash32, seededRandom } from "../hash";

export type LayoutFriend = { key: string; seed: number; /** 무리(0~2, mergeGroups 결과). 없으면 0. */ group?: number | null; /** 싱크로율 0~100, 없으면 null. */ agree?: number | null };
export type Placed = { key: string; x: number; y: number; z: number; r: number; group: number };
export type Cluster = { x: number; y: number; z: number };
export type SkyLayout = { me: Placed; friends: Placed[]; clusters: Cluster[] };

/** 내 은하 반지름(세계 단위). */ export const ME_RADIUS = 1.5;
/** 친구 은하 기본 반지름(크기 0.6~1.4배를 곱한다). */ export const FRIEND_RADIUS = 0.18;
export const RING_MIN = 3, RING_MAX = 7, RING_X = 0.6, CLUSTER_GAP = 2.5, Z_MIN = -4, Z_MAX = 2, GROUPS = 3;
/** 은하끼리 최소 간격 = GAP × (두 반지름 합). */ export const GAP = 1.1;

/** 무리 중심 3개(주인 시드로 고정): 원환 반지름 3~7 위에서 면적 고르게 뽑고 서로 2.5 이상(던지기 Poisson-disc), z는 무리마다 −4~+2. */
export function clusterCenters(ownerSeed: number): Cluster[] {
  const r = seededRandom(hash32(`clusters:${ownerSeed}`)), out: Cluster[] = [];
  for (let tries = 0; out.length < GROUPS && tries < 500; tries++) {
    const rad = Math.sqrt(RING_MIN ** 2 + r() * (RING_MAX ** 2 - RING_MIN ** 2)), a = r() * Math.PI * 2;
    const c = { x: Math.cos(a) * rad * RING_X, y: Math.sin(a) * rad, z: Z_MIN + r() * (Z_MAX - Z_MIN) };
    if (out.every(o => Math.hypot(o.x - c.x, o.y - c.y) >= CLUSTER_GAP)) out.push(c);
  }
  return out;
}

/**
 * 친밀도(1 아는 사이 · 2 친구 · 3 가까운 사이) → 무리 번호(0~2). 3명 이상인 묶음은 제 무리, 3명 미만은 친밀도가 가장 가까운 「3명 이상 묶음」에
 * (같으면 큰 묶음 → 더 가까운 사이). 3명 이상 묶음이 없으면 모두 가장 큰 묶음 하나로(같으면 더 가까운 사이).
 */
export function mergeGroups(closeness: readonly (1 | 2 | 3)[]): number[] {
  const n = [0, 0, 0, 0];
  for (const c of closeness) n[c]++;
  const big = ([1, 2, 3] as const).filter(c => n[c] >= 3);
  const into = (c: 1 | 2 | 3): number => {
    if (n[c] >= 3) return c;
    const pool = big.length ? big : ([1, 2, 3] as const).filter(x => n[x] > 0);
    const best = [...pool].sort((a, b) => (big.length ? Math.abs(a - c) - Math.abs(b - c) : 0) || n[b] - n[a] || b - a)[0];
    return best ?? c;
  };
  return closeness.map(c => into(c) - 1);
}

/** 앞 은하 옆에 짝으로 붙을 확률. */ export const COMPANION = 0.45;
const TAIL = 0.6, CAP = 4, PAIR = 0.06, RETRY = 30;
const agreeGap = (a: number | null, b: number | null | undefined) => (a === null || b == null ? (a === null && b == null ? 0 : 200) : Math.abs(a - b));
/** 친구 은하 크기 배율(시드로 0.6~1.4). */
export const friendScale = (ownerSeed: number, seed: number): number => 0.6 + 0.8 * seededRandom(hash32(`size:${ownerSeed}:${seed}`))();

export function skyLayout(ownerSeed: number, friends: readonly LayoutFriend[]): SkyLayout {
  const clusters = clusterCenters(ownerSeed), me: Placed = { key: "me", x: 0, y: 0, z: 0, r: ME_RADIUS, group: -1 };
  const placed: Placed[] = [], inGroup = [0, 0, 0], agreeOf = new Map<string, number | null>();
  const free = (x: number, y: number, rad: number) => {
    if (Math.hypot(x, y) < GAP * (rad + ME_RADIUS)) return false;
    for (const q of placed) if (Math.hypot(x - q.x, y - q.y) < GAP * (rad + q.r)) return false;
    return true;
  };
  for (const f of friends) {
    const group = Math.min(GROUPS - 1, Math.max(0, Math.round(f.group ?? 0))), c = clusters[group] ?? clusters[0];
    const k = ++inGroup[group], sigma = 0.6 + 0.12 * Math.sqrt(k);
    const rnd = seededRandom(hash32(`place:${ownerSeed}:${f.seed}`)), g = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7320508;
    const rad = FRIEND_RADIUS * friendScale(ownerSeed, f.seed);
    // 무리 중심 → 내 은하 쪽 단위 벡터. 싱크로율이 높을수록 그쪽(안쪽) · 앞쪽, 없으면 바깥 가장자리 · 조금 뒤.
    const len = Math.hypot(c.x, c.y) || 1, ux = -c.x / len, uy = -c.y / len;
    const a = f.agree == null ? null : Math.max(-1, Math.min(1, (f.agree - 50) / 40));
    const pull = a === null ? -1.6 * sigma : 1.1 * sigma * a, zb = a === null ? -0.6 : 0.9 * a;
    // 짝(COMPANION): 같은 무리에서 싱크로율이 가장 비슷한 앞 은하 바로 옆에 붙는다 — 은하 쌍 · 작은 무리가 생겨 간격이 고르지 않다(CV).
    // 나머지는 꼬리가 긴 분포(가우시안 반지름 × 로그정규, 4σ에서 자름)로 흩어 빈 곳과 외톨이가 생긴다.
    // 자리가 막히면 같은 분포에서 다시 뽑는다(최대 RETRY번, 밀어 붙이지 않아 간격이 한 값으로 몰리지 않는다). 그래도 막히면 마지막 자리에서 나선으로.
    const mates = placed.filter(q => q.group === group), agreeAt = (q: Placed) => agreeOf.get(q.key) ?? null;
    const pair = mates.length > 0 && rnd() < COMPANION;
    const ranked = pair ? [...mates].sort((p, q) => agreeGap(agreeAt(p), f.agree) - agreeGap(agreeAt(q), f.agree)) : [];
    const propose = (): [number, number, number] => {
      if (pair) {
        const near = ranked[Math.floor(rnd() * Math.min(2, ranked.length))], ang = rnd() * Math.PI * 2, d = GAP * (rad + near.r) * (1 + rnd() * PAIR);
        return [near.x + Math.cos(ang) * d, near.y + Math.sin(ang) * d, near.z + g() * 0.25];
      }
      const ang = rnd() * Math.PI * 2, rho = Math.min(CAP * sigma, sigma * Math.sqrt(-2 * Math.log(1 - rnd() * 0.999)) * Math.exp(TAIL * g()));
      return [c.x + ux * pull + Math.cos(ang) * rho, c.y + uy * pull + Math.sin(ang) * rho, c.z + zb + g() * 0.3];
    };
    let [x, y, pz] = propose();
    for (let t = 0; !free(x, y, rad) && t < RETRY; t++) [x, y, pz] = propose();
    const [px, py] = [x, y];
    for (let t = 1; !free(x, y, rad) && t < 400; t++) { const ang = t * 2.39996323 + rnd() * 0.3, d = 0.16 * Math.sqrt(t); x = px + Math.cos(ang) * d; y = py + Math.sin(ang) * d; }
    agreeOf.set(f.key, f.agree ?? null);
    placed.push({ key: f.key, x, y, z: pz, r: rad, group });
  }
  return { me, friends: placed, clusters };
}

/**
 * 하늘 화면에서 내 은하의 세로 자리(화면 높이 비율): 친구 은하가 아래에 많으면 내 은하를 위로 올린다(아래쪽 이름 · 물어보기 줄 뒤에 은하가 숨지 않게).
 * 평균 y(세계 단위)에 따라 0.34 ~ 0.46, 친구가 없으면 0.42.
 */
export function skyCoreY(friends: readonly { y: number }[]): number {
  if (!friends.length) return 0.42;
  const mean = friends.reduce((s, f) => s + f.y, 0) / friends.length;
  return Math.min(0.46, Math.max(0.34, 0.42 + Math.max(-7, Math.min(7, mean)) * 0.012));
}

/** 최근접 이웃 거리의 변동계수(표준편차 / 평균). 점이 2개 미만이면 0. */
export function nnCV(points: readonly { x: number; y: number }[]): number {
  if (points.length < 2) return 0;
  const d = points.map((p, i) => Math.min(...points.map((q, j) => (i === j ? Infinity : Math.hypot(p.x - q.x, p.y - q.y)))));
  const mean = d.reduce((s, x) => s + x, 0) / d.length, sd = Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / d.length);
  return mean ? sd / mean : 0;
}

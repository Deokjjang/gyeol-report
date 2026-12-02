/**
 * 하늘 배치(REDESIGN-01 1.7 · 7.1 · 7.2 — 보겔 나선 폐기). 순수 함수라 하늘(WebGL) · 2D 대체 · 공유 카드가 같은 배치를 쓴다.
 *  - 좌표: x · y = 내 은하 면(z = 0)에 놓은 자리, r = 그 면에서의 반지름. 장면은 은하를 하늘 기본 카메라에서 그 점을 지나는 시선 위 깊이 z로 옮기고
 *    크기를 원근만큼 거꾸로 키우므로(scene.ts), 기본 틀에서 화면 자리 · 화면 지름이 이 값 그대로다. 깊이가 바뀌어도(순위 변화) 화면 자리는 그대로.
 *  - 내 은하는 가운데(0, 0), 반지름 ME_RADIUS. 화면 지름 D = 2 · ME_RADIUS.
 *  - 친구 은하 크기 등급(7.1): 순위 = 답한 개수(많을수록) → 싱크로율(높을수록) → 도착 순서(빠를수록).
 *    A 상위 3명 0.32~0.40·D · B 4~15위 0.15~0.22·D · C 나머지 0.07~0.11·D(화면 최소 14px) · 친구 5명 이하면 전원 0.28~0.36·D. 범위 안 값은 시드로.
 *    깊이: A는 앞(z +0.5~+2), B는 가운데, C는 뒤.
 *  - 무리(1.7): 무리 = 친구가 고른 친밀도 묶음, 3명 미만 묶음은 가장 가까운 무리에 합친다(mergeGroups). 무리 중심은 내 은하 둘레 원환 위 Poisson-disc,
 *    무리 안은 무리 중심에서 가우시안(σ ∝ 0.6 + 0.12·√n) + 짝(COMPANION) + 꼬리.
 *    공유 카드(7.7: 내 은하 지름 ≥ 영역 폭 28%로 친구 전부를 거의 정사각 영역에)에 들어가게 원환 · σ를 1.7 값보다 줄였다(PROGRESS 결정).
 *  - 자리 고정(7.10): 자리(x · y)는 도착 순서 · 시드 · 무리만으로 정한다. 순위 · 등급 · 싱크로율 · 답 수는 자리 계산에 들어가지 않는다.
 *    자리 잡을 때 쓰는 크기(slot)는 등급과 무관한 고정 값 — 도착 1~5번째 SLOT_EARLY · 6번째부터 SLOT_LATE(내 은하 지름 대비) — 이고, 깊이는 모두 같은 면으로 본다
 *    (자리 잡을 때는 1.1 × 반지름 합을 늘 지킨다). 그래서 앞 친구의 답 수 · 싱크로율이 바뀌어도 다른 친구의 자리는 0px 움직인다.
 *  - 간격(7.2 · 11.0): 그린 크기(등급)가 자리 크기보다 커져 겹치면 자리는 그대로 두고(separate) ① 큰 은하부터 이웃과 작은 쪽 지름의 30% 넘게 겹치지 않는 데까지만
 *    키운다(최소 = max(14px, 등급 하한 × 0.6) — 7.1 범위 밖, 덕짱 승인) ② 그래도 1.1 × (두 반지름 합)보다 가까우면 작은 쪽을 큰 쪽보다 DEPTH_SEP 이상 뒤로.
 *    탭은 누른 점을 덮는 은하 중 가장 앞 것이 받는다(scene.ts). 늦게 온 친구의 자리 크기 하한(SLOT_LATE_MIN 0.10)은 A의 최소(0.192·D)가 가장 작은 두 자리 사이에
 *    30% 안으로 들어가는 값이다(무작위 하늘 300개: 30% 넘는 쌍 중앙값 0 · 절반 넘게 가려짐 0 · CV 0.45 이상).
 *  - 깊이: 등급 범위 안에서 크기 · 싱크로율(높을수록 앞, 1.7) · 무리 깊이로. 깊이가 바뀌어도 화면 자리는 그대로다(scene.ts — 시선 위로만 옮긴다).
 *  - 결정론 · 안정: 도착 순서대로 놓고 앞에 놓인 은하만 피한다 — 뒤에 친구가 와도 앞 은하는 움직이지 않는다. 화면 안에서 순위가 바뀌면 크기 · 깊이만 0.6초 동안 바뀐다.
 */
import { hash32, seededRandom } from "../hash";

export type Tier = "A" | "B" | "C" | "S";
export type LayoutFriend = {
  key: string; seed: number; /** 무리(0~2, mergeGroups 결과). 없으면 0. */ group?: number | null; /** 싱크로율 0~100, 없으면 null. */ agree?: number | null;
  /** 답한 개수(순위의 첫 기준). 없으면 0. */ answered?: number | null;
};
/** x · y · r = 내 은하 면 좌표(기본 틀의 화면 자리 · 반지름), z = 깊이(등급 깊이, 겹치면 뒤로 민 값), ratio = 화면 지름 / 내 은하 지름. slot = 자리 잡을 때 쓴 크기 · 깊이(고정). */
export type Placed = { key: string; x: number; y: number; z: number; r: number; group: number; tier: Tier; ratio: number; slot: { r: number; z: number } };
export type Cluster = { x: number; y: number; depth: number };
export type SkyLayout = { me: { key: "me"; x: 0; y: 0; z: 0; r: number }; friends: Placed[]; clusters: Cluster[] };

/** 내 은하 반지름(세계 단위). */ export const ME_RADIUS = 1.5;
/** 사진 카드용 내 은하 그림(scene.ts shot("galaxy")): 은하 지름 = 그림 폭의 이 비율(타원 헤일로 2.5배까지 담는다). */
export const GALAXY_FILL = 0.4;
/** 등급별 화면 지름(내 은하 지름 대비). */
export const TIER_SIZE: Record<Tier, readonly [number, number]> = { A: [0.32, 0.4], B: [0.15, 0.22], C: [0.07, 0.11], S: [0.28, 0.36] };
/** 등급별 깊이(z, 세계 단위 — 내 은하 0). */
export const TIER_Z: Record<Tier, readonly [number, number]> = { A: [0.5, 2], B: [-1.4, 0.2], C: [-4, -1.6], S: [-1.6, 1.4] };
/** 등급 경계: 친구 이 수 이하면 전원 S, 아니면 상위 TOP명 A · MID위까지 B · 나머지 C. */
export const SMALL_SKY = 5, TOP = 3, MID = 15;
/** C 화면 최소 지름(CSS px)과, 배치가 그 크기를 잴 때 쓰는 기준 배율(390 폭 폰, 내 은하 지름 = 짧은 변 42% → 1단위 54.6px). */
export const C_MIN_PX = 14, REF_PX = (0.42 * 390) / (2 * ME_RADIUS);
export const RING_MIN = 3.2, RING_MAX = 3.8, RING_X = 0.82, CLUSTER_GAP = 2.2, GROUPS = 3;
/** 은하끼리 최소 간격 = GAP × (두 반지름 합) · 깊이 차 DEPTH_SEP 이상이면 작은 쪽 지름의 OVERLAP까지 겹침 허용. */
export const GAP = 1.1, DEPTH_SEP = 1, OVERLAP = 0.3;
/** 내 은하와의 간격은 빛번짐 둘레(반지름 × ME_GLOW)까지 잰다 — 친구 은하가 내 은하 빛 속에 묻히지 않게. */ export const ME_GLOW = 1.5;
/** 무리 안 퍼짐 σ = SIGMA × (0.6 + 0.12·√n) × (1 + SIZE_SIG × 자리 반지름) — 큰 은하일수록 넓게(작은 하늘의 큰 은하가 한 간격으로 붙지 않게). */ export const SIGMA = 0.8, SIZE_SIG = 5;
/** 앞 은하 옆에 짝으로 붙을 확률. */ export const COMPANION = 0.8;
/**
 * 자리 크기(7.10 자리 고정, 내 은하 지름 대비): 도착 1~SMALL_SKY번째는 SLOT_EARLY, 그 뒤는 시드로 SLOT_LATE 범위 안 한 값(SLOT_POW로 작은 쪽에 쏠림 — 11.0에서 0.08 · 2 → 0.10 · 3).
 * 등급 · 순위와 무관하고 한 친구에게 한 번 정해지면 바뀌지 않는다(크기가 섞여야 간격이 고르지 않다 — CV).
 */
export const SLOT_EARLY = 0.28, SLOT_LATE_MIN = 0.1, SLOT_LATE_MAX = 0.24, SLOT_POW = 3;
/** 무리 안 안팎 쏠림(σ 배수, 시드): 무리 중심에서 내 은하 쪽(+) · 바깥(−)으로 — 예전의 싱크로율 쏠림 대신 시드로(7.10). */ export const PULL_IN = 0.9, PULL_OUT = -1.4;
const TAIL = 0.6, CAP = 2.6, PAIR = 0.08, RETRY = 30;
/**
 * 경계(7.7 카드): 카드 하늘 영역(1080 × 위 8%~66%, 여백 6%)에 내 은하 지름 28%(1단위 = 100.8px)로 담기는 반폭 ±4.71 · 반높이 ±4.86에서 조금 안쪽.
 * 은하 가장자리(카드 크기 = 자리 반지름 × CARD_K)가 이 둥근 사각형(초타원 지수 BOUND_P) 안에 있어야 한다. 폰은 가로가 좁아 양옆 일부가 화면 밖이다.
 */
export const BOUND_X = 4.6, BOUND_Y = 4.85, BOUND_P = 4, CARD_K = 1.6;
/** 경계 검사에 쓰는 반지름(7.10): 자리 크기와 무관하게 나중에 어느 등급이 되어도 카드 경계 안에 남도록, 자리 반지름과 이 값 중 큰 것으로 잰다. */
export const BOUND_R = 0.5;
export const inBound = (x: number, y: number, r: number): boolean =>
  (Math.max(0, Math.abs(x) + CARD_K * r) / BOUND_X) ** BOUND_P + (Math.max(0, Math.abs(y) + CARD_K * r) / BOUND_Y) ** BOUND_P <= 1;

/** 무리 중심 3개(주인 시드로 고정): 원환 반지름 RING_MIN~RING_MAX(가로 RING_X배) 위에서 면적 고르게 뽑고 서로 CLUSTER_GAP 이상(던지기 Poisson-disc). depth 0~1 = 무리 깊이 쏠림. */
export function clusterCenters(ownerSeed: number): Cluster[] {
  const r = seededRandom(hash32(`clusters:${ownerSeed}`)), out: Cluster[] = [];
  for (let tries = 0; out.length < GROUPS && tries < 500; tries++) {
    const rad = Math.sqrt(RING_MIN ** 2 + r() * (RING_MAX ** 2 - RING_MIN ** 2)), a = r() * Math.PI * 2;
    const c = { x: Math.cos(a) * rad * RING_X, y: Math.sin(a) * rad, depth: r() };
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

/** a가 b보다 순위가 높은가(답한 개수 → 싱크로율 → 도착 순서; i · j = 도착 순서). */
const ahead = (a: LayoutFriend, i: number, b: LayoutFriend, j: number) => {
  const na = a.answered ?? 0, nb = b.answered ?? 0;
  if (na !== nb) return na > nb;
  const ga = a.agree ?? -1, gb = b.agree ?? -1;
  if (ga !== gb) return ga > gb;
  return i < j;
};
/** 순위(0부터): 답한 개수가 많을수록 → 싱크로율이 높을수록 → 먼저 온 친구일수록 앞. */
export function friendRanks(friends: readonly LayoutFriend[]): number[] {
  const idx = friends.map((_, i) => i).sort((i, j) => (ahead(friends[i], i, friends[j], j) ? -1 : ahead(friends[j], j, friends[i], i) ? 1 : 0));
  const rank = new Array<number>(friends.length);
  idx.forEach((i, r) => { rank[i] = r; });
  return rank;
}
export const tierOf = (rank: number, count: number): Tier => (count <= SMALL_SKY ? "S" : rank < TOP ? "A" : rank < MID ? "B" : "C");
/** 등급 크기(화면 지름 / 내 은하 지름) — 범위 안 값은 시드로. */
export const tierRatio = (tier: Tier, u: number): number => { const [lo, hi] = TIER_SIZE[tier]; return lo + (hi - lo) * u; };
/** 내 은하 면 반지름(C는 기준 배율에서 14px 이상). */
export const tierRadius = (tier: Tier, ratio: number): number => Math.max(ratio * ME_RADIUS, tier === "C" ? C_MIN_PX / 2 / REF_PX : 0);
const unit = (tag: string, ownerSeed: number, seed: number) => seededRandom(hash32(`${tag}:${ownerSeed}:${seed}`))();
/**
 * 등급 깊이: 등급 범위 안에서 크기(uSize — 같은 등급에서도 큰 은하가 앞, 「작은 쪽이 뒤로」) · 싱크로율(높을수록 앞) · 무리 깊이로.
 */
export function tierDepth(tier: Tier, uSize: number, agree: number | null | undefined, clusterDepth: number): number {
  const [lo, hi] = TIER_Z[tier], a = agree == null ? 0.15 : Math.max(0, Math.min(1, agree / 100));
  return lo + (hi - lo) * Math.max(0, Math.min(1, 0.8 * uSize + 0.12 * a + 0.08 * clusterDepth));
}
/** 두 은하 사이 최소 중심 거리(7.2): 깊이 차 1.0 이상이면 작은 쪽 지름의 30%까지 겹침, 아니면 1.1 × 반지름 합. */
export const minGap = (r1: number, z1: number, r2: number, z2: number): number =>
  Math.abs(z1 - z2) >= DEPTH_SEP ? r1 + r2 - 2 * OVERLAP * Math.min(r1, r2) : GAP * (r1 + r2);

/** 겹침 줄이기의 최소(11.0): max(14px, 그 등급 하한 × SHRINK_MIN) — 7.1 등급 범위보다 작아질 수 있다(덕짱 승인). */
export const SHRINK_MIN = 0.6;
export const shrinkFloor = (tier: Tier): number => Math.max(TIER_SIZE[tier][0] * SHRINK_MIN * ME_RADIUS, C_MIN_PX / 2 / REF_PX);
/** 자리 잡을 때의 반지름(7.10): 도착 순서(k, 0부터)와 시드(u, 0~1)로만. */
export const slotRadius = (k: number, u: number): number => (k < SMALL_SKY ? SLOT_EARLY : SLOT_LATE_MIN + (SLOT_LATE_MAX - SLOT_LATE_MIN) * u ** SLOT_POW) * ME_RADIUS;

/**
 * 겹침 풀기(7.2 · 11.0): ① 크기 — 큰 은하부터, 30% 허용을 넘지 않는 데까지 줄인다(최소 shrinkFloor) ② 깊이 — 그래도 1.1 × 합보다 가까운 두 은하는
 * 작은 쪽을 큰 쪽보다 DEPTH_SEP 이상 뒤로 민다. 결정론, 자리(x · y)는 그대로.
 */
export function separate(friends: Placed[]): void {
  // ① 크기(11.0): 큰 은하부터 — 이웃과 작은 쪽 지름의 30% 넘게 겹치지 않는 데까지만 키운다. 최소 = shrinkFloor(등급 하한 × 0.6, 14px 이상).
  const k = 1 - 2 * OVERLAP;
  for (let pass = 0; pass < 2; pass++) {
    const byR = friends.map((_, i) => i).sort((i, j) => friends[j].r - friends[i].r || i - j);
    for (const i of byR) {
      const f = friends[i], rMin = shrinkFloor(f.tier);
      let want = f.r;
      for (const q of friends) if (q !== f) {
        // 겹침 허용: d ≥ 큰 반지름 + k × 작은 반지름.
        const d = Math.hypot(f.x - q.x, f.y - q.y), asBig = d - k * q.r, room = asBig >= q.r ? asBig : (d - q.r) / k;
        if (room < want) want = room;
      }
      if (want < f.r) { const r = Math.max(rMin, want); f.r = r; f.ratio = r / ME_RADIUS; }
    }
  }
  const order = friends.map((_, i) => i).sort((i, j) => friends[j].r - friends[i].r || i - j);
  for (let a = 0; a < order.length; a++) {
    const big = friends[order[a]];
    for (let b = a + 1; b < order.length; b++) {
      const small = friends[order[b]];
      if (Math.hypot(big.x - small.x, big.y - small.y) >= GAP * (big.r + small.r)) continue;
      if (small.z > big.z - DEPTH_SEP) small.z = big.z - DEPTH_SEP;
    }
  }
}

export function skyLayout(ownerSeed: number, friends: readonly LayoutFriend[]): SkyLayout {
  const clusters = clusterCenters(ownerSeed), rank = friendRanks(friends), n = friends.length;
  const placed: Placed[] = [], inGroup = [0, 0, 0];
  // 막힐 때 단계(relax): 0 = 경계 안 + 내 은하 빛 둘레까지 · 1 = 경계 안 + 내 은하 반지름까지 · 2 = 경계 밖도(은하끼리 간격만은 늘 지킨다).
  const free = (x: number, y: number, rad: number, z: number, relax = 0) => {
    if (Math.hypot(x, y) < GAP * (rad + (relax ? 1 : ME_GLOW) * ME_RADIUS) || (relax < 2 && !inBound(x, y, Math.max(rad, BOUND_R)))) return false;
    for (const q of placed) if (Math.hypot(x - q.x, y - q.y) < minGap(rad, z, q.slot.r, q.slot.z)) return false;
    return true;
  };
  friends.forEach((f, k) => {
    const group = Math.min(GROUPS - 1, Math.max(0, Math.round(f.group ?? 0))), c = clusters[group] ?? clusters[0];
    const kg = ++inGroup[group];
    const rnd = seededRandom(hash32(`place:${ownerSeed}:${f.seed}`)), g = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7320508;
    const uSize = unit("size", ownerSeed, f.seed);
    // 자리 잡을 때의 크기 · 깊이(7.10): 도착 순서로만 정한 고정 값, 깊이는 모두 같은 면(0) — 등급 · 순위 · 싱크로율은 넣지 않는다.
    const slotR = slotRadius(k, unit("slot", ownerSeed, f.seed)), slotZ = 0;
    const sigma = SIGMA * (0.6 + 0.12 * Math.sqrt(kg)) * (1 + SIZE_SIG * slotR);
    // 짝(COMPANION): 같은 무리 앞 은하(최근 2개 중 하나) 바로 옆 — 은하 쌍 · 작은 무리가 생겨 간격이 고르지 않다(CV).
    // 나머지는 꼬리가 긴 분포(가우시안 반지름 × 로그정규, CAP·σ에서 자름). 자리가 막히면 같은 분포에서 다시 뽑고(RETRY번), 그래도 막히면 격자에서.
    // 무리 중심 → 내 은하 쪽 단위 벡터와 시드 쏠림.
    const len = Math.hypot(c.x, c.y) || 1, ux = -c.x / len, uy = -c.y / len, pull = sigma * (PULL_OUT + (PULL_IN - PULL_OUT) * unit("pull", ownerSeed, f.seed));
    const mates = placed.filter(q => q.group === group);
    const pair = mates.length > 0 && rnd() < COMPANION;
    const propose = (): [number, number] => {
      if (pair) {
        const near = mates[mates.length - 1 - Math.floor(rnd() * Math.min(2, mates.length))], ang = rnd() * Math.PI * 2, d = minGap(slotR, slotZ, near.slot.r, near.slot.z) * (1 + rnd() * PAIR);
        return [near.x + Math.cos(ang) * d, near.y + Math.sin(ang) * d];
      }
      const ang = rnd() * Math.PI * 2, rho = Math.min(CAP * sigma, sigma * Math.sqrt(-2 * Math.log(1 - rnd() * 0.999)) * Math.exp(TAIL * g()));
      return [c.x + ux * pull + Math.cos(ang) * rho, c.y + uy * pull + Math.sin(ang) * rho];
    };
    let [x, y] = propose();
    for (let t = 0; !free(x, y, slotR, slotZ) && t < RETRY; t++) [x, y] = propose();
    // 그래도 막히면 격자(0.08 간격)에서 마지막 자리에 가장 가까운 빈 자리 — 경계 안(카드 밖으로 나가지 않게)부터, 하늘이 꽉 찼으면 단계를 풀어 가며.
    for (let relax = 0; relax < 3 && !free(x, y, slotR, slotZ); relax++) {
      const ex = relax < 2 ? BOUND_X : BOUND_X + 3, ey = relax < 2 ? BOUND_Y : BOUND_Y + 3;
      let best: [number, number] | null = null, bestD = Infinity;
      for (let gx = -ex; gx <= ex; gx += 0.08) for (let gy = -ey; gy <= ey; gy += 0.08) {
        const d = (gx - x) ** 2 + (gy - y) ** 2;
        if (d < bestD && free(gx, gy, slotR, slotZ, relax)) { best = [gx, gy]; bestD = d; }
      }
      if (best) { [x, y] = best; break; }
    }
    // 지금 등급(전체 순위): 크기 · 깊이 — 자리에는 영향이 없다.
    const tier = tierOf(rank[k], n), ratio = tierRatio(tier, uSize);
    placed.push({ key: f.key, x, y, z: tierDepth(tier, uSize, f.agree, c.depth), r: tierRadius(tier, ratio), group, tier, ratio, slot: { r: slotR, z: slotZ } });
  });
  separate(placed);
  return { me: { key: "me", x: 0, y: 0, z: 0, r: ME_RADIUS }, friends: placed, clusters };
}

/**
 * 2D 대체 하늘에서 내 은하의 세로 자리(화면 높이 비율): 친구 은하가 아래에 많으면 내 은하를 위로 올린다(아래쪽 이름 · 물어보기 줄 뒤에 은하가 숨지 않게).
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

/**
 * 카드 틀 검사(7.7): 내 은하 + 친구 전부(카드 크기 = 등급 × 1.6, 최소 22px/1080)를 감싸는 상자가 영역(폭 1 × 높이 aspect)에 여백 margin으로 들어가는
 * 가장 큰 배율(영역 폭 기준 px / 단위)과 그때 내 은하 지름 / 영역 폭. 내 면 좌표로 잰다(깊이 원근은 몇 % 안쪽 — 장면이 실제 카메라로 다시 맞춘다).
 */
export function cardFit(L: SkyLayout, o: { aspect: number; margin: number; scale?: number; minPx?: number; width?: number }) {
  const W = o.width ?? 1080, H = W * o.aspect, mx = W * o.margin, my = H * o.margin, k = o.scale ?? 1.6, minPx = o.minPx ?? 22;
  const fits = (s: number) => {
    let x0 = -ME_RADIUS * 1.05 * s, x1 = -x0, y0 = x0, y1 = x1;
    for (const f of L.friends) { const r = Math.max(f.ratio * ME_RADIUS * k * s, minPx / 2); x0 = Math.min(x0, f.x * s - r); x1 = Math.max(x1, f.x * s + r); y0 = Math.min(y0, f.y * s - r); y1 = Math.max(y1, f.y * s + r); }
    return x1 - x0 <= W - 2 * mx && y1 - y0 <= H - 2 * my;
  };
  let lo = 1, hi = W;
  for (let i = 0; i < 40; i++) { const mid = Math.sqrt(lo * hi); if (fits(mid)) lo = mid; else hi = mid; }
  return { scale: lo, me: (2 * ME_RADIUS * lo) / W };
}

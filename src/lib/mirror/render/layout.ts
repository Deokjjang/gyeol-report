/**
 * 하늘 배치(REDESIGN-01 1.7 · 7.1 · 7.2 — 보겔 나선 폐기). 순수 함수라 하늘(WebGL) · 2D 대체 · 공유 카드가 같은 배치를 쓴다.
 *  - 좌표: x · y = 내 은하 면(z = 0)에 놓은 자리, r = 그 면에서의 반지름. 장면은 은하를 하늘 기본 카메라에서 그 점을 지나는 시선 위 깊이 z로 옮기고
 *    크기를 원근만큼 거꾸로 키우므로(scene.ts), 기본 틀에서 화면 자리 · 화면 지름이 이 값 그대로다. 깊이가 바뀌어도(순위 변화) 화면 자리는 그대로.
 *  - 내 은하는 가운데(0, 0), 반지름 ME_RADIUS. 화면 지름 D = 2 · ME_RADIUS.
 *  - 친구 은하 크기 등급(7.1 · 19.6): 순위 = 답한 개수(많을수록) → 싱크로율(높을수록) → 도착 순서(빠를수록). 내 은하 지름 = 가장 큰 친구 몫의 2~2.5배(19.6).
 *    A 상위 3명 0.40~0.50·D · B 4~15위 0.1875~0.275·D · C 나머지 0.0875~0.1375·D(화면 최소 14px) · 친구 5명 이하면 전원 0.40~0.50·D(7.1 값 × 1.25 — 등급 비율 그대로). 범위 안 값은 시드로.
 *    깊이: A는 앞(z +0.5~+2), B는 가운데, C는 뒤.
 *  - 무리(1.7 · 19.6 고리 금지): 무리 = 친구가 고른 친밀도 묶음, 3명 미만 묶음은 가장 가까운 무리에 합친다(mergeGroups). 무리마다 방향 하나(주인 시드,
 *    서로 GROUP_GAP_A 이상)가 있고, 무리 안은 그 방향 둘레(각 퍼짐 SPREAD_A)에 내 은하 빛 둘레 바로 밖부터 지수 분포로 — 가운데에서 멀어질수록 드문드문하다.
 *    늦게 온 친구일수록 조금 더 멀리까지(SCATTER_K) — 친구가 많을수록 하늘이 넓어진다. + 짝(COMPANION). 공유 카드 경계는 없다(틀은 skyFrame이 모두 담는다).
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
  /** 순위를 서버가 정해 보냄(19.6 친구 화면 — 싱크로율 없이 주인 하늘과 같은 크기 등급). 모든 친구에 있으면 이 값을 쓴다. */ rank?: number | null;
};
/** x · y · r = 내 은하 면 좌표(기본 틀의 화면 자리 · 반지름), z = 깊이(등급 깊이, 겹치면 뒤로 민 값), ratio = 화면 지름 / 내 은하 지름. slot = 자리 잡을 때 쓴 크기 · 깊이(고정). */
export type Placed = { key: string; x: number; y: number; z: number; r: number; group: number; tier: Tier; ratio: number; slot: { r: number; z: number }; /** 줄이지 않는 한 명(19.6: 내 은하 = 가장 큰 친구 몫의 2~2.5배) — separate가 고른다. */ top?: boolean };
export type Cluster = { a: number; x: number; y: number; depth: number };
export type SkyLayout = { me: { key: "me"; x: 0; y: 0; z: 0; r: number }; friends: Placed[]; clusters: Cluster[] };

/** 내 은하 반지름(세계 단위). */ export const ME_RADIUS = 1.5;
/** 사진 카드용 내 은하 그림(scene.ts shot("galaxy")): 은하 지름 = 그림 폭의 이 비율(타원 헤일로 2.5배까지 담는다). */
export const GALAXY_FILL = 0.4;
/** 등급별 화면 지름(내 은하 지름 대비, 19.6: 가장 큰 친구 몫 0.40~0.50 = 내 은하가 2~2.5배, 7.1 비율 × 1.25). */
export const TIER_SIZE: Record<Tier, readonly [number, number]> = { A: [0.4, 0.5], B: [0.1875, 0.275], C: [0.0875, 0.1375], S: [0.4, 0.5] };
/** 등급별 깊이(z, 세계 단위 — 내 은하 0). */
export const TIER_Z: Record<Tier, readonly [number, number]> = { A: [0.5, 2], B: [-1.4, 0.2], C: [-4, -1.6], S: [-1.6, 1.4] };
/** 등급 경계: 친구 이 수 이하면 전원 S, 아니면 상위 TOP명 A · MID위까지 B · 나머지 C. */
export const SMALL_SKY = 5, TOP = 3, MID = 15;
/** C 화면 최소 지름(CSS px)과, 배치가 그 크기를 잴 때 쓰는 기준 배율(390 폭 폰, 내 은하 지름 = 짧은 변 42% → 1단위 54.6px). */
export const C_MIN_PX = 14, REF_PX = (0.42 * 390) / (2 * ME_RADIUS);
/**
 * 무리 방향(19.6): 무리 3개 · 서로 GROUP_GAP_A(라디안) 이상 · 무리 안 각 퍼짐 SPREAD_A(가우시안 σ). 빛 둘레 밖 몫은 가로 SQUASH_X배 · 세로 STRETCH_Y배(세로 화면).
 * R6(21.10): 퍼짐 0.75 → 0.35, 짝도 무리 방향 쪽(PAIR_A)에 붙는다 — 무리 셋이 서로 떨어진 덩어리로 보이고, 내 은하 둘레에 고리처럼 한 겹으로 돌지 않는다
 *   (무작위 하늘 60개, 친구 100명: 30° 넘는 빈 틈 평균 1.25 → 2.25개). 무리가 길게 뻗는 만큼 가로 SQUASH_X 0.7 → 0.6 · 거리 SCATTER 1.1 → 1.0으로
 *   좁혀, 내 은하 22.5% 틀에서 화면 밖 친구를 평균 11명 안팎으로 둔다(더 좁히면 간격이 고르게 되어 CV 시험(19.6)을 넘는다).
 */
export const GROUPS = 3, GROUP_GAP_A = 1.6, SPREAD_A = 0.35, SQUASH_X = 0.6, STRETCH_Y = 1.15;
/**
 * 거리(19.6): 빛 둘레 바로 밖 + λ × (LIFT + 지수(EXP_CAP에서 자름)), λ = SCATTER × (SCATTER_0 + SCATTER_K·√k), k = 도착 순서 — 바깥으로 갈수록 드문드문,
 * 친구가 많을수록 하늘이 넓다. R6(21.10): LIFT 0.5 — 무리는 빛 둘레에서 조금 떨어져 시작한다(둘레에 붙어 고리가 되지 않게).
 */
export const SCATTER = 1.0, SCATTER_0 = 0.5, SCATTER_K = 0.22, EXP_CAP = 3.5, LIFT = 0.5;
/** 무리 방향 세로 쏠림(19.6): 뽑은 각을 atan2(sin, cos × VERT)로 — 세로 화면에서 옆으로 퍼지면 모두 담느라 내 은하가 작아진다. */
export const VERT = 0.45;
/** 은하끼리 최소 간격 = GAP × (두 반지름 합) · 깊이 차 DEPTH_SEP 이상이면 작은 쪽 지름의 OVERLAP까지 겹침 허용. */
export const GAP = 1.1, DEPTH_SEP = 1, OVERLAP = 0.3;
/** 내 은하와의 간격은 빛번짐 둘레(반지름 × ME_GLOW)까지 잰다 — 친구 은하가 내 은하 빛 속에 묻히지 않게. */ export const ME_GLOW = 1.5;
/** 앞 은하 옆에 짝으로 붙을 확률. */ export const COMPANION = 0.8;
/**
 * 자리 크기(7.10 자리 고정, 내 은하 지름 대비): 도착 1~SMALL_SKY번째는 SLOT_EARLY, 그 뒤는 시드로 SLOT_LATE 범위 안 한 값(SLOT_POW로 작은 쪽에 쏠림 — 11.0에서 0.08 · 2 → 0.10 · 3).
 * 등급 · 순위와 무관하고 한 친구에게 한 번 정해지면 바뀌지 않는다(크기가 섞여야 간격이 고르지 않다 — CV).
 */
export const SLOT_EARLY = 0.35, SLOT_LATE_MIN = 0.125, SLOT_LATE_MAX = 0.3, SLOT_POW = 3;
/** 짝 방향 퍼짐(R6 21.10, 라디안 σ): 짝은 앞 은하에서 무리 방향 둘레로 — 어느 쪽으로나 붙으면 무리가 옆으로 번져 고리가 된다. */
export const PAIR_A = 0.8;
const PAIR = 0.08, PAIR_TRY = 4, RETRY = 30, STEP_OUT = 0.12;

/** 무리 방향 3개(19.6, 주인 시드로 고정): 각 a(라디안)는 서로 GROUP_GAP_A 이상(던지기). x · y = 그 방향의 대표 자리(빛 둘레 밖 + λ), depth 0~1 = 무리 깊이 쏠림. */
export function clusterCenters(ownerSeed: number): Cluster[] {
  const r = seededRandom(hash32(`clusters:${ownerSeed}`)), out: Cluster[] = [], rad = GAP * ME_GLOW * ME_RADIUS + SCATTER;
  const gap = (a: number, b: number) => { const d = Math.abs(a - b) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); };
  // 세로 쏠림 때문에 던지기가 막히면 100번마다 간격을 10%씩 푼다(늘 3개).
  for (let tries = 0; out.length < GROUPS; tries++) {
    const a0 = r() * Math.PI * 2, a = Math.atan2(Math.sin(a0), Math.cos(a0) * VERT), depth = r(), need = GROUP_GAP_A * 0.9 ** Math.floor(tries / 100);
    if (out.every(o => gap(o.a, a) >= need)) out.push({ a, x: Math.cos(a) * rad, y: Math.sin(a) * rad, depth });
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
  if (friends.length && friends.every(f => typeof f.rank === "number")) return friends.map(f => f.rank as number);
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
/** 자리 잡을 때 두 중심 사이 최소 거리(19.6): 누가 나중에 맨 위 등급이 되어도 하한(A 0.4·D)까지 커질 때 이웃 중심을 덮지 않게 — 자리는 여전히 도착 순서 + 시드로만 정한다. */
export const NEAR_MIN = 1.05;
const placeGap = (r1: number, z1: number, r2: number, z2: number): number => Math.max(minGap(r1, z1, r2, z2), NEAR_MIN * TIER_SIZE.A[0] * ME_RADIUS);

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
  // 줄이지 않는 한 명(19.6 — 내 은하 = 가장 큰 친구 몫의 2~2.5배): 맨 위 등급 중 이웃이 바닥까지 줄었을 때 자리가 가장 넉넉한 은하.
  // 자리는 그대로 두고 크기만 고른다(도착 순서 + 시드 고정). 이웃은 그만큼 줄어든다.
  const topTier = friends.some(f => f.tier === "S") ? "S" : "A";
  let best = -Infinity;
  for (const f of friends) {
    delete f.top;
    if (f.tier !== topTier) continue;
    // 먼저 이웃 중심을 덮지 않고 등급 하한까지 클 수 있는지(가장 가까운 이웃 거리), 같으면 30% 겹침 안의 여유.
    let room = Infinity, near = Infinity;
    for (const q of friends) if (q !== f) {
      const d = Math.hypot(f.x - q.x, f.y - q.y), fl = shrinkFloor(q.tier), asBig = d - k * fl;
      room = Math.min(room, asBig >= fl ? asBig : (d - fl) / k); near = Math.min(near, d);
    }
    const score = Math.min(TIER_SIZE[f.tier][0] * ME_RADIUS, near) * 1e3 + Math.min(TIER_SIZE[f.tier][0] * ME_RADIUS, room);
    if (score > best) { best = score; for (const q of friends) delete q.top; f.top = true; }
  }
  // 그래도 이웃 중심을 덮으면(= 이웃이 절반 넘게 가려짐, 11.0 기준) 그 거리까지만 — 드물게 2.5배를 조금 넘는다.
  const top = friends.find(f => f.top);
  const topMin = top ? Math.max(shrinkFloor(top.tier), Math.min(TIER_SIZE[top.tier][0] * ME_RADIUS, ...friends.filter(q => q !== top).map(q => Math.hypot(top.x - q.x, top.y - q.y) * 0.999))) : 0;
  for (let pass = 0; pass < 2; pass++) {
    const byR = friends.map((_, i) => i).sort((i, j) => friends[j].r - friends[i].r || i - j);
    for (const i of byR) {
      // 고른 한 명은 등급 범위 아래로 줄이지 않는다(19.6 — 이웃이 대신 줄어든다).
      const f = friends[i], rMin = f.top ? topMin : shrinkFloor(f.tier);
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
  const placed: Placed[] = [];
  // 막힐 때(relax 1): 내 은하 빛 둘레 대신 내 은하 반지름까지. 은하끼리 간격은 늘 지킨다. 경계는 없다 — 틀(skyFrame)이 모두 담는다(19.6).
  const free = (x: number, y: number, rad: number, z: number, relax = 0) => {
    if (Math.hypot(x, y) < GAP * (rad + (relax ? 1 : ME_GLOW) * ME_RADIUS)) return false;
    for (const q of placed) if (Math.hypot(x - q.x, y - q.y) < placeGap(rad, z, q.slot.r, q.slot.z)) return false;
    return true;
  };
  friends.forEach((f, k) => {
    const group = Math.min(GROUPS - 1, Math.max(0, Math.round(f.group ?? 0))), c = clusters[group] ?? clusters[0];
    const rnd = seededRandom(hash32(`place:${ownerSeed}:${f.seed}`)), g = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7320508;
    const uSize = unit("size", ownerSeed, f.seed);
    // 자리 잡을 때의 크기 · 깊이(7.10): 도착 순서로만 정한 고정 값, 깊이는 모두 같은 면(0) — 등급 · 순위 · 싱크로율은 넣지 않는다.
    const slotR = slotRadius(k, unit("slot", ownerSeed, f.seed)), slotZ = 0;
    // 짝(COMPANION): 같은 무리 앞 은하(최근 2개 중 하나) 바로 옆 — 은하 쌍 · 작은 무리가 생겨 간격이 고르지 않다(CV).
    // 나머지(19.6): 무리 방향 둘레에, 내 은하 빛 둘레 바로 밖부터 지수 분포 거리 — 가운데에서 멀어질수록 드문드문. 막히면 같은 분포에서 다시 뽑고(RETRY번),
    // 그래도 막히면 그 방향으로 조금씩 바깥으로(늘 빈 자리가 있다).
    const rho0 = GAP * (slotR + ME_GLOW * ME_RADIUS), lam = SCATTER * (SCATTER_0 + SCATTER_K * Math.sqrt(k));
    const mates = placed.filter(q => q.group === group);
    const pair = mates.length > 0 && rnd() < COMPANION;
    let ang = c.a;
    const at = (a: number, rho: number): [number, number] => [Math.cos(a) * (rho0 + (rho - rho0) * SQUASH_X), Math.sin(a) * (rho0 + (rho - rho0) * STRETCH_Y)];
    const propose = (): [number, number] => {
      if (pair) {
        // 짝 자리 후보 PAIR_TRY개 중 비어 있고 가운데에 가장 가까운 것(세로 화면이라 가로 거리를 더 무겁게) — 짝이 바깥으로 사슬처럼 길게 이어지지 않게(19.6).
        const near = mates[mates.length - 1 - Math.floor(rnd() * Math.min(2, mates.length))];
        let best: [number, number] | null = null, bestD = Infinity, last: [number, number] = [near.x, near.y];
        for (let t = 0; t < PAIR_TRY; t++) {
          const a = c.a + g() * PAIR_A, d = placeGap(slotR, slotZ, near.slot.r, near.slot.z) * (1 + rnd() * PAIR), x = near.x + Math.cos(a) * d, y = near.y + Math.sin(a) * d, dd = Math.hypot(x, y / 1.4);
          last = [x, y];
          if (dd < bestD && free(x, y, slotR, slotZ)) { best = last; bestD = dd; }
        }
        const [x, y] = best ?? last; ang = Math.atan2(y, x);
        return [x, y];
      }
      ang = c.a + g() * SPREAD_A;
      return at(ang, rho0 + lam * (LIFT + Math.min(EXP_CAP, -Math.log(1 - rnd() * 0.999))));
    };
    let [x, y] = propose();
    for (let t = 0; !free(x, y, slotR, slotZ) && t < RETRY; t++) [x, y] = propose();
    // 그래도 막히면 마지막 방향으로 STEP_OUT씩 바깥으로(빛 둘레 → 반지름 순으로 풀기).
    if (!free(x, y, slotR, slotZ)) {
      let rho = Math.max(rho0, Math.hypot(x, y));
      for (let t = 0; t < 600 && !free(x, y, slotR, slotZ, t > 300 ? 1 : 0); t++) { rho += STEP_OUT; [x, y] = at(ang, rho); }
    }
    // 지금 등급(전체 순위): 크기 · 깊이 — 자리에는 영향이 없다.
    const tier = tierOf(rank[k], n), ratio = tierRatio(tier, uSize);
    placed.push({ key: f.key, x, y, z: tierDepth(tier, uSize, f.agree, c.depth), r: tierRadius(tier, ratio), group, tier, ratio, slot: { r: slotR, z: slotZ } });
  });
  separate(placed);
  return { me: { key: "me", x: 0, y: 0, z: 0, r: ME_RADIUS }, friends: placed, clusters };
}

/**
 * 같은 구도(19.6): 주인 하늘 · 친구 화면 · 공유 카드 · 링크 미리보기 · 2D 대체가 모두 이 함수로 틀을 잡는다. 내 은하(빛 둘레 × FRAME.me)와 친구 몫 전부
 * (지금 크기 × FRAME.friend, 화면 최소 minPx)가 영역(위 top ~ 아래 bottom, 화면 높이 비율) 안에 여백 margin(가로 = 폭 비율, 세로 = 영역 높이 비율)으로 드는
 * 가장 큰 배율 s(CSS px / 내 은하 면 1단위) — 친구가 많을수록 멀리서 본다. 내 은하 지름은 짧은 변의 maxD를 넘지 않는다. 내 은하는 가로 가운데,
 * 세로 자리(coreY, 화면 높이 비율)는 상자가 영역 가운데에 오게. 내 면 좌표로 잰다(기본 틀에서 화면 자리 = 배치 값 — scene.ts 시선 위 깊이).
 */
export const FRAME = { margin: 0.08, me: 1.25, friend: 1.1, maxD: 0.45 } as const;
/**
 * minD(R6 21.10): 내 은하 지름의 하한(화면 폭 비율). 모두 담는 배율이 이보다 작으면 이 배율로 보고, 가장 바깥 친구 몇 명은 화면 밖에 둔다(핀치로 넓혀 본다).
 * 그때 세로 자리는 영역(여백 안)에 중심이 드는 친구가 가장 많은 곳(같으면 넘치는 위 · 아래가 같은 곳에 가까운 쪽, 내 은하는 영역 안), all = 모두 담는 배율(핀치로 넓힐 수 있는 끝).
 */
export function skyFrame(friends: readonly { x: number; y: number; r: number }[], W: number, H: number, o: { top?: number; bottom?: number; margin?: number; maxD?: number; minPx?: number; minD?: number } = {}): { s: number; coreY: number; all: number } {
  const top = (o.top ?? 0) * H, bottom = (o.bottom ?? 1) * H, m = o.margin ?? FRAME.margin, minPx = o.minPx ?? C_MIN_PX;
  const T = top + m * (bottom - top), B = bottom - m * (bottom - top), halfW = W / 2 - m * W, meR = ME_RADIUS * FRAME.me;
  const box = (s: number) => {
    let up = meR * s, down = meR * s, wide = meR * s;
    for (const f of friends) { const r = Math.max(f.r * FRAME.friend * s, minPx / 2); wide = Math.max(wide, Math.abs(f.x) * s + r); up = Math.max(up, f.y * s + r); down = Math.max(down, -f.y * s + r); }
    return { lo: T + up, hi: B - down, wide };
  };
  const solve = (s: number) => { const b = box(s); return b.wide <= halfW && b.lo <= b.hi ? (b.lo + b.hi) / 2 : null; };
  let lo = 1e-3, hi = Math.max(lo * 2, ((o.maxD ?? FRAME.maxD) * Math.min(W, H)) / (2 * ME_RADIUS));
  if (solve(hi) !== null) lo = hi;
  else for (let i = 0; i < 40; i++) { const mid = Math.sqrt(lo * hi); if (solve(mid) !== null) lo = mid; else hi = mid; }
  const floor = o.minD ? (o.minD * W) / (2 * ME_RADIUS) : 0;
  if (floor > lo) {
    // 다 담지 못하는 배율: 내 은하(빛 둘레)가 영역 안인 자리 가운데 중심이 영역 안에 드는 친구가 가장 많은 곳 — 같으면 넘치는 위 · 아래가 같은 곳에 가까운 쪽.
    const b = box(floor), me = meR * floor, lo0 = T + me, hi0 = Math.max(lo0, B - me), mid = Math.min(hi0, Math.max(lo0, (b.lo + b.hi) / 2));
    const inside = (c: number) => friends.filter(f => Math.abs(f.x) * floor <= W / 2 && c - f.y * floor >= T && c - f.y * floor <= B).length;
    let best = mid, most = inside(mid);
    for (let i = 0; i <= 64; i++) {
      const c = lo0 + ((hi0 - lo0) * i) / 64, k = inside(c);
      if (k > most || (k === most && Math.abs(c - mid) < Math.abs(best - mid))) { best = c; most = k; }
    }
    return { s: floor, coreY: best / H, all: lo };
  }
  return { s: lo, coreY: (solve(lo) ?? (T + B) / 2) / H, all: lo };
}
/**
 * 하늘 영역(19.6, 화면 높이 비율): 위 로고 줄 아래 ~ 아래 — 주인 하늘 · 친구 화면이 같은 값.
 * R6(21.10): 아래 끝 0.7 → 0.9 — 글자 판 뒤까지 하늘을 쓴다(글자 뒤는 지금처럼 바탕이 어둡게 가린다).
 */
export const SKY_AREA = { top: 0.06, bottom: 0.9 } as const;
/** 처음 화면에서 내 은하 지름의 하한(R6 21.10 — 화면 폭의 22% 이상, R5 100명 하늘은 16%). 0.22면 393 폭에서 86.5px로 반올림 21.9%라 0.225. */
export const SKY_MIN_D = 0.225;

/** 최근접 이웃 거리의 변동계수(표준편차 / 평균). 점이 2개 미만이면 0. */
export function nnCV(points: readonly { x: number; y: number }[]): number {
  if (points.length < 2) return 0;
  const d = points.map((p, i) => Math.min(...points.map((q, j) => (i === j ? Infinity : Math.hypot(p.x - q.x, p.y - q.y)))));
  const mean = d.reduce((s, x) => s + x, 0) / d.length, sd = Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / d.length);
  return mean ? sd / mean : 0;
}

/**
 * 하늘 배치(REDESIGN-01 1.7 · 7.1 · 7.2 · R7 22.3). 순수 함수라 하늘(WebGL) · 2D 대체 · 공유 카드가 같은 배치를 쓴다.
 *  - 좌표: x · y = 내 은하 면(z = 0)에 놓은 자리, r = 그 면에서의 반지름. 장면은 은하를 하늘 기본 카메라에서 그 점을 지나는 시선 위 깊이 z로 옮기고
 *    크기를 원근만큼 거꾸로 키우므로(scene.ts), 기본 틀에서 화면 자리 · 화면 지름이 이 값 그대로다. 깊이가 바뀌어도(순위 변화) 화면 자리는 그대로.
 *  - 내 은하는 가운데(0, 0), 반지름 ME_RADIUS. 화면 지름 D = 2 · ME_RADIUS.
 *  - 친구 은하 크기 등급(7.1 · 19.6 · R7 22.4): 순위 = 답한 개수(많을수록) → 싱크로율(높을수록) → 도착 순서(빠를수록).
 *    A 상위 3명 · B 4~15위 · C 나머지 · 친구 5명 이하면 전원 S(= A 크기). 범위 안 값은 시드로. 깊이: A는 앞(z +0.5~+2), B는 가운데, C는 뒤.
 *    R7 22.4: 모든 등급을 FRIEND_SCALE배 — 맨 위 등급 85(거대 은하) 친구의 화면 지름(밝은 넓이로 잰 값)이 내 은하의 약 50%(R6 0.36).
 *    R8 23.3: 34(첫 별, 끝낸 단계 2)만 STAGE_DRAW배로 줄인다 — 빛 퍼짐(회절 십자 · 빛번짐)이 커서 같은 크기로는 밝은 지름이 내 은하의 1.09배였다(→ 0.45배 안팎).
 *  - 자리(R7 22.3 — 21.10 「무리 3개」를 대신한다): 들어온 차례 k(1, 2, 3 …)대로 해바라기 씨처럼 — 각은 황금각(약 137.5°)씩 돌리고, 거리는 √k를 따라
 *    가까운 곳부터 바깥으로(ρ² = R_IN² + C · (k − 1) — 고리 넓이가 고르게, 첫 친구가 내 은하 빛 밖에서 시작). 각 ±12° · 거리 ±10%를 그 친구의 시드로 흔들어 줄 맞춘 느낌을 없앤다.
 *    100명일 때 가장 바깥 거리(R_100)를 고정한 식이라 친구가 늘어도 앞 친구는 움직이지 않는다(100명을 넘으면 같은 식으로 바깥에 이어 놓는다).
 *    가장 안쪽은 내 은하 빛 둘레에 겹치지 않게 그 방향으로 민다. 앞 친구와 핵이 겹칠 만큼 가까우면 정해진 다른 흔들림을 차례로 시험한다(placeSunflower).
 *  - 자리 고정(7.10): 자리(x · y)는 도착 순서 · 시드만으로 정한다. 순위 · 등급 · 싱크로율 · 답 수 · 친밀도 묶음은 자리 계산에 들어가지 않는다.
 *    자리 잡을 때 쓰는 크기(slot)는 등급과 무관한 고정 값(도착 1~5번째 SLOT_EARLY · 6번째부터 SLOT_LATE, 내 은하 지름 대비 × FRIEND_SCALE)이고 깊이는 모두 같은 면이다.
 *  - 간격(7.2 · 11.0): 그린 크기(등급)가 자리 크기보다 커져 겹치면 자리는 그대로 두고(separate) ① 큰 은하부터 이웃과 작은 쪽 지름의 30% 넘게 겹치지 않는 데까지만
 *    키운다(최소 = max(14px, 등급 하한 × 0.6)) ② 그래도 1.1 × (두 반지름 합)보다 가까우면 작은 쪽을 큰 쪽보다 DEPTH_SEP 이상 뒤로. 30% 안 겹침이면 핵(반지름 절반)은 겹치지 않는다.
 *    탭은 누른 점을 덮는 은하 중 가장 앞 것이 받는다(scene.ts).
 *  - 결정론 · 안정: 도착 순서대로 놓고 앞에 놓인 은하만 본다 — 뒤에 친구가 와도 앞 은하는 움직이지 않는다. 화면 안에서 순위가 바뀌면 크기 · 깊이만 0.6초 동안 바뀐다.
 */
import { hash32, seededRandom } from "../hash";

export type Tier = "A" | "B" | "C" | "S";
export type LayoutFriend = {
  key: string; seed: number; /** 친밀도 묶음(0~2, mergeGroups 결과 — R7부터 자리에는 쓰지 않는다). 없으면 0. */ group?: number | null; /** 싱크로율 0~100, 없으면 null. */ agree?: number | null;
  /** 답한 개수(순위의 첫 기준). 없으면 0. */ answered?: number | null;
  /** 순위를 서버가 정해 보냄(19.6 친구 화면 — 싱크로율 없이 주인 하늘과 같은 크기 등급). 모든 친구에 있으면 이 값을 쓴다. */ rank?: number | null;
  /** 끝낸 단계(0~5) — 그린 크기 배율(R8 23.3 STAGE_DRAW)에만 쓴다. 자리 · 순위에는 들어가지 않는다. 없으면 배율 1. */ stage?: number | null;
};
/** x · y · r = 내 은하 면 좌표(기본 틀의 화면 자리 · 반지름), z = 깊이(등급 깊이, 겹치면 뒤로 민 값), ratio = 화면 지름 / 내 은하 지름. slot = 자리 잡을 때 쓴 크기 · 깊이(고정). */
export type Placed = { key: string; x: number; y: number; z: number; r: number; group: number; tier: Tier; ratio: number; slot: { r: number; z: number }; /** 줄이지 않는 한 명(19.6: 내 은하 = 가장 큰 친구 몫의 2~2.5배 ÷ FRIEND_SCALE) — separate가 고른다. */ top?: boolean };
export type SkyLayout = { me: { key: "me"; x: 0; y: 0; z: 0; r: number }; friends: Placed[] };

/** 내 은하 반지름(세계 단위). */ export const ME_RADIUS = 1.5;
/** 사진 카드용 내 은하 그림(scene.ts shot("galaxy")): 은하 지름 = 그림 폭의 이 비율(타원 헤일로 2.5배까지 담는다). */
export const GALAXY_FILL = 0.4;
/**
 * R7 22.4 친구 은하 크기 배율: R6 등급 크기(19.6 — 배치 지름 비율 0.40~0.50)에서 맨 위 등급 85 친구의 화면 지름(밝기 48 넘는 넓이)이 내 은하의 0.36배였다
 * (WebKit 아이폰 15 흉내, 은하 20개 중앙값). 0.5가 되게 모든 등급 · 단계를 같은 비율로 키운다.
 */
export const FRIEND_SCALE = 1.4;
const BASE_SIZE: Record<Tier, readonly [number, number]> = { A: [0.4, 0.5], B: [0.1875, 0.275], C: [0.0875, 0.1375], S: [0.4, 0.5] };
/** 등급별 화면 지름(내 은하 지름 대비) = R6 값(19.6: 7.1 비율 × 1.25) × FRIEND_SCALE. */
const scaled = (t: Tier): readonly [number, number] => [+(BASE_SIZE[t][0] * FRIEND_SCALE).toFixed(4), +(BASE_SIZE[t][1] * FRIEND_SCALE).toFixed(4)];
export const TIER_SIZE: Record<Tier, readonly [number, number]> = { A: scaled("A"), B: scaled("B"), C: scaled("C"), S: scaled("S") };
/**
 * R8 23.3 단계별 그린 크기 배율(등급 크기에 곱한다): 34(첫 별 = 끝낸 단계 2)만. R7 22.4 잰 값(밝기 48 넘는 넓이의 지름 ÷ 내 은하, WebKit 아이폰 15 흉내 20개 중앙값)
 * 34가 1.09배 → 0.45배 안팎(85 거대 은하 0.49보다 작게 — 성장 단계가 바로 읽히게). 별 빛번짐이 크기에 비례하지 않아 배율 0.41 → 0.54, 0.30 → 0.41, 0.33 → 0.45로 재어 0.33.
 * 다른 단계는 1. 자리(slot) · 순위 · 간격 계산 차례는 그대로다.
 */
export const STAGE_DRAW: Readonly<Record<number, number>> = { 2: 0.33 };
export const stageDraw = (stage: number | null | undefined): number => STAGE_DRAW[Math.round(stage ?? -1)] ?? 1;
/** 등급별 깊이(z, 세계 단위 — 내 은하 0). */
export const TIER_Z: Record<Tier, readonly [number, number]> = { A: [0.5, 2], B: [-1.4, 0.2], C: [-4, -1.6], S: [-1.6, 1.4] };
/** 등급 경계: 친구 이 수 이하면 전원 S, 아니면 상위 TOP명 A · MID위까지 B · 나머지 C. */
export const SMALL_SKY = 5, TOP = 3, MID = 15;
/** C 화면 최소 지름(CSS px)과, 배치가 그 크기를 잴 때 쓰는 기준 배율(390 폭 폰, 내 은하 지름 = 짧은 변 42% → 1단위 54.6px). */
export const C_MIN_PX = 14, REF_PX = (0.42 * 390) / (2 * ME_RADIUS);
/**
 * 해바라기 자리(R7 22.3): 황금각 GOLDEN_A, 첫 친구 거리 R_IN · 100번째 R_100(세계 단위), 흔들림 각 JITTER_A(±라디안) · 거리 JITTER_R(±비율).
 * 둥근 배치(가로 · 세로 같은 비율 — 어느 쪽으로도 치우치지 않게). R_100은 393 × 852 첫 화면에서 100명 중 약 22%가 화면 밖(22.8-16 「약 25%」 안)인 값.
 */
export const GOLDEN_A = Math.PI * (3 - Math.sqrt(5)), R_IN = 3.4, R_100 = 9.5, JITTER_A = (12 * Math.PI) / 180, JITTER_R = 0.1;
/** 해바라기 거리(흔들기 전): k = 1, 2, 3 … — 고리 넓이가 고르게 √k를 따라 바깥으로. 100명까지 고정, 그 뒤도 같은 식. */
export const sunflowerRho = (k: number): number => Math.sqrt(R_IN ** 2 + ((R_100 ** 2 - R_IN ** 2) / 99) * (k - 1));
/** 은하끼리 최소 간격 = GAP × (두 반지름 합) · 깊이 차 DEPTH_SEP 이상이면 작은 쪽 지름의 OVERLAP까지 겹침 허용. */
export const GAP = 1.1, DEPTH_SEP = 1, OVERLAP = 0.3;
/** 내 은하와의 간격은 빛번짐 둘레(반지름 × ME_GLOW)까지 잰다 — 친구 은하가 내 은하 빛 속에 묻히지 않게. */ export const ME_GLOW = 1.5;
/** 핵(R7 22.3): 은하 반지름의 이 비율 안 — 친구끼리 핵은 겹치지 않는다(바깥 빛은 조금 겹쳐도 된다). */ export const CORE = 0.5;
/**
 * 자리 크기(7.10 자리 고정, 내 은하 지름 대비 × FRIEND_SCALE): 도착 1~SMALL_SKY번째는 SLOT_EARLY, 그 뒤는 시드로 SLOT_LATE 범위 안 한 값(SLOT_POW로 작은 쪽에 쏠림).
 * 등급 · 순위와 무관하고 한 친구에게 한 번 정해지면 바뀌지 않는다. 내 은하와 띄우는 거리 · 하늘 틀(scene.ts skyFit)에 쓴다.
 */
export const SLOT_EARLY = 0.35, SLOT_LATE_MIN = 0.125, SLOT_LATE_MAX = 0.3, SLOT_POW = 3;
/** 중심끼리 최소 거리 = NEAR_MIN × A 하한(19.6) — 어느 친구가 맨 위 등급이 되어도 그 크기(내 은하의 (2~2.5) ÷ FRIEND_SCALE배)를 줄이지 않게. */
export const NEAR_MIN = 1.05;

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
 * 등급 깊이: 등급 범위 안에서 크기(uSize — 같은 등급에서도 큰 은하가 앞, 「작은 쪽이 뒤로」) · 싱크로율(높을수록 앞) · 시드 흔들림(0~1, R7 전에는 무리 깊이)으로.
 */
export function tierDepth(tier: Tier, uSize: number, agree: number | null | undefined, wobble: number): number {
  const [lo, hi] = TIER_Z[tier], a = agree == null ? 0.15 : Math.max(0, Math.min(1, agree / 100));
  return lo + (hi - lo) * Math.max(0, Math.min(1, 0.8 * uSize + 0.12 * a + 0.08 * wobble));
}
/** 두 은하 사이 최소 중심 거리(7.2): 깊이 차 1.0 이상이면 작은 쪽 지름의 30%까지 겹침, 아니면 1.1 × 반지름 합. */
export const minGap = (r1: number, z1: number, r2: number, z2: number): number =>
  Math.abs(z1 - z2) >= DEPTH_SEP ? r1 + r2 - 2 * OVERLAP * Math.min(r1, r2) : GAP * (r1 + r2);

/** 겹침 줄이기의 최소(11.0): max(14px, 그 등급 하한 × SHRINK_MIN) — 7.1 등급 범위보다 작아질 수 있다(덕짱 승인). */
export const SHRINK_MIN = 0.6;
export const shrinkFloor = (tier: Tier): number => Math.max(TIER_SIZE[tier][0] * SHRINK_MIN * ME_RADIUS, C_MIN_PX / 2 / REF_PX);
/** 자리 잡을 때의 반지름(7.10): 도착 순서(k, 0부터)와 시드(u, 0~1)로만 × FRIEND_SCALE(R7 22.4). */
export const slotRadius = (k: number, u: number): number => (k < SMALL_SKY ? SLOT_EARLY : SLOT_LATE_MIN + (SLOT_LATE_MAX - SLOT_LATE_MIN) * u ** SLOT_POW) * FRIEND_SCALE * ME_RADIUS;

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
      // 바닥은 지금 크기를 넘지 않는다(R8 23.3 — 34 배율로 이미 바닥보다 작은 은하를 바닥까지 키우지 않게. 다른 은하는 늘 바닥 이상이라 그대로).
      if (want < f.r) { const r = Math.max(Math.min(rMin, f.r), want); f.r = r; f.ratio = r / ME_RADIUS; }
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

/**
 * 해바라기 자리(R7 22.3) 하나: k = 도착 순서(1부터). 흔들기 전 자리에서 각 · 거리를 (ja, jr)만큼(−1~1, × JITTER_A · JITTER_R) 흔든다.
 * 내 은하 빛 둘레(GAP × (자리 반지름 + ME_GLOW × ME_RADIUS))보다 가까우면 그 방향으로 민다.
 */
/** 하늘마다 해바라기 전체를 돌리는 각(주인 시드로 고정) — 하늘마다 첫 친구 방향이 다르다. */
export const skyTurn = (ownerSeed: number): number => seededRandom(hash32(`sky-turn:${ownerSeed}`))() * Math.PI * 2;
export function sunflowerAt(ownerSeed: number, k: number, slotR: number, ja: number, jr: number): { x: number; y: number } {
  const a = skyTurn(ownerSeed) + k * GOLDEN_A + ja * JITTER_A, rho = sunflowerRho(k) * (1 + jr * JITTER_R);
  let x = Math.cos(a) * rho, y = Math.sin(a) * rho;
  const clear = GAP * (slotR + ME_GLOW * ME_RADIUS), d = Math.hypot(x, y);
  if (d < clear) { x *= clear / d; y *= clear / d; }
  return { x, y };
}
/**
 * 흔들림 후보(R7 22.3): 먼저 그 친구 시드의 흔들림(ja, jr). 앞 친구와 핵이 겹칠 만큼 가까우면(자리 간격 < 2 × CORE × GAP × 자리 반지름 합, 또는 중심끼리 NEAR_MIN × A 하한 미만)
 * 정해진 차례의 다른 흔들림(부호를 바꾼 셋, 그다음 −1~1을 ¼씩 나눈 격자)을 시험해 처음 맞는 것을, 모두 안 맞으면 간격이 가장 넓은 것을 쓴다.
 * 앞 친구만 보므로 뒤에 친구가 와도 앞 자리는 그대로다.
 */
const JITTER_GRID = [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1] as const;
function placeSunflower(ownerSeed: number, k: number, seed: number, slotR: number, placed: readonly Placed[]): { x: number; y: number } {
  const rnd = seededRandom(hash32(`place:${ownerSeed}:${seed}`)), ja = rnd() * 2 - 1, jr = rnd() * 2 - 1;
  const tries: (readonly [number, number])[] = [[ja, jr], [-ja, jr], [ja, -jr], [-ja, -jr]];
  for (const ta of JITTER_GRID) for (const tr of JITTER_GRID) tries.push([ta, tr]);
  const room = (p: { x: number; y: number }) => Math.min(Infinity, ...placed.map(q => Math.hypot(p.x - q.x, p.y - q.y) / Math.max(CORE * GAP * (slotR + q.slot.r) * 2, NEAR_MIN * TIER_SIZE.A[0] * ME_RADIUS)));
  let best = { x: 0, y: 0 }, most = -1;
  for (const [ta, tr] of tries) {
    const at = sunflowerAt(ownerSeed, k, slotR, ta, tr), m = room(at);
    if (m >= 1) return at;
    if (m > most) { best = at; most = m; }
  }
  return best;
}

export function skyLayout(ownerSeed: number, friends: readonly LayoutFriend[]): SkyLayout {
  const rank = friendRanks(friends), n = friends.length;
  const placed: Placed[] = [];
  friends.forEach((f, i) => {
    const k = i + 1, group = Math.max(0, Math.min(2, Math.round(f.group ?? 0)));
    const uSize = unit("size", ownerSeed, f.seed), slotR = slotRadius(i, unit("slot", ownerSeed, f.seed)), slotZ = 0;
    const at = placeSunflower(ownerSeed, k, f.seed, slotR, placed);
    // 지금 등급(전체 순위): 크기 · 깊이 — 자리에는 영향이 없다.
    const tier = tierOf(rank[i], n), ratio = tierRatio(tier, uSize) * stageDraw(f.stage);
    placed.push({ key: f.key, x: at.x, y: at.y, z: tierDepth(tier, uSize, f.agree, unit("depth", ownerSeed, f.seed)), r: tierRadius(tier, ratio), group, tier, ratio, slot: { r: slotR, z: slotZ } });
  });
  separate(placed);
  return { me: { key: "me", x: 0, y: 0, z: 0, r: ME_RADIUS }, friends: placed };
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

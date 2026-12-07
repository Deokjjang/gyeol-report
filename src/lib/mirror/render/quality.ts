/**
 * 성능 단계(REDESIGN-01 1.9). 순수 계산이라 시험할 수 있다(three 없음).
 *  - 처음 단계: GPU 정보로 먼저 짐작하고, 시작 2초 동안 평균 프레임 시간을 재서 정한다(느리면 내린다).
 *  - 실행 중: 3초 이동 평균이 SLOW_FPS 아래면 한 단계 내린다. 한 번 내리면 다시 올리지 않는다.
 *  - R6(21.2 f, 진단 기록): 아이폰 저전력 모드 · 30Hz 화면은 프레임이 30fps(33.3ms)에 묶인다 — GPU가 느린 것이 아니다. 예전 기준(20 · 33ms, 50fps)은
 *    그 폰을 low(DPR 1 · 알갱이 12k)로 두 단계 내려 「큰 동그라미」가 됐다. 이제 25fps(40ms) 아래만 내리고(17fps 아래 두 단계), 아이폰(Apple GPU)은 맥과 같은 high로 시작한다.
 *  - 단계별: DPR 상한(high 2 · mid 1.5 · low 1) · 블룸(전체 · 절반 해상도 · 끔) · 입자 수(내 은하 60k/30k/12k, 가까이 보이는 친구 8k/4k/2k)
 *    · impostor 크기(320² · 256² · 168²) · 동작(low는 회전 · 반짝임 끄고 카메라 이동은 0.3초 페이드).
 *  - R7(22.4): impostor 크기는 친구 은하를 1.4배로 키운 뒤에도 가장 큰 구운 그림(화면 지름 REAL_AT 120px × 판 여유 1.3 × 그 단계 DPR)이 칸(여백 3px씩 뺌)에
 *    늘려 그리지 않고 들어가는 값(R6 256² · 192² · 128²는 그 그림을 1.25배 늘렸다). 그리는 방식(입자 수 · 굽기 예산)은 그대로.
 */
export type Tier = "high" | "mid" | "low";
export const TIER_ORDER: readonly Tier[] = ["high", "mid", "low"];
export type TierSpec = { dpr: number; bloom: 0 | 0.5 | 1; me: number; near: number; tile: number; bake: number; motion: boolean };
export const TIERS: Record<Tier, TierSpec> = {
  high: { dpr: 2, bloom: 1, me: 60000, near: 8000, tile: 320, bake: 5000, motion: true },
  mid: { dpr: 1.5, bloom: 0.5, me: 30000, near: 4000, tile: 256, bake: 3500, motion: true },
  low: { dpr: 1, bloom: 0, me: 12000, near: 2000, tile: 168, bake: 2000, motion: false },
};
export const lower = (t: Tier): Tier => TIER_ORDER[Math.min(TIER_ORDER.length - 1, TIER_ORDER.indexOf(t) + 1)];

/** GPU 이름(WEBGL_debug_renderer_info) · 코어 수 · 메모리로 첫 짐작. 소프트웨어 렌더러 · 오래된 모바일 GPU는 low. */
export function guessTier(gpu: string | null, o: { cores?: number; memory?: number; mobile?: boolean } = {}): Tier {
  const g = (gpu ?? "").toLowerCase();
  if (/swiftshader|llvmpipe|software|microsoft basic/.test(g)) return "low";
  if (/mali-(4|t6|t7)|adreno \(tm\) (3|4|50)|powervr sgx|sgx|tegra 3/.test(g)) return "low";
  if ((o.memory ?? 8) <= 2 || (o.cores ?? 8) <= 2) return "low";
  // 아이폰 · 아이패드(Apple GPU — 사파리 · 카톡 인앱 같은 WebKit)는 맥과 같은 high(R6 21.2 f). 느린 옛 기기는 시작 2초 · 실행 중 감시가 내린다.
  if (/apple m\d|apple gpu/.test(g)) return "high";
  if (/nvidia|geforce|radeon|rtx|intel\(r\) (iris|arc)|adreno \(tm\) (7\d\d|8\d\d)|mali-g(7|9)\d\d|immortalis/.test(g)) return o.mobile ? "mid" : "high";
  return o.mobile ? "mid" : "high";
}

/** 내림 기준(R6): 평균 프레임 시간이 이보다 길면 한 단계(25fps) · 두 단계(17fps). 30fps(33.3ms — 저전력 모드 · 30Hz)는 그대로 둔다. */
export const SLOW_MS = 40, VERY_SLOW_MS = 60, SLOW_FPS = 25;
/** 시작 2초 평균 프레임 시간(ms) → 단계: 짐작보다 올리지는 않는다. SLOW_MS(25fps) 넘으면 한 단계, VERY_SLOW_MS(17fps) 넘으면 두 단계 내린다. */
export function settleTier(guess: Tier, avgMs: number): Tier {
  let t = guess;
  if (avgMs > SLOW_MS) t = lower(t);
  if (avgMs > VERY_SLOW_MS) t = lower(t);
  return t;
}

/**
 * 실행 중 감시: 프레임 간격을 쌓아 3초 이동 평균 fps가 SLOW_FPS(25) 아래면 drop() = true(그 뒤로는 다시 3초를 채울 때까지 false).
 * 탭이 숨었다 돌아온 긴 간격(>250ms)은 빼고, 한 번 떨어지면 올리지 않는다(단계는 부르는 쪽이 내린다).
 */
export class FrameMonitor {
  private q: number[] = [];
  private sum = 0;
  constructor(private windowMs = 3000, private minFps = SLOW_FPS) {}
  push(dtMs: number): boolean {
    if (!(dtMs > 0) || dtMs > 250) return false;
    this.q.push(dtMs); this.sum += dtMs;
    while (this.sum - this.q[0] >= this.windowMs) this.sum -= this.q.shift()!;
    if (this.sum < this.windowMs * 0.98) return false;
    const fps = (this.q.length * 1000) / this.sum;
    if (fps >= this.minFps) return false;
    this.q = []; this.sum = 0;
    return true;
  }
  reset() { this.q = []; this.sum = 0; }
}

/** 처음 2초 평균 재기: 프레임 간격을 받고, 2초가 차면 평균(ms)을 한 번 돌려준다. */
export class StartProbe {
  private t = 0;
  private n = 0;
  private done = false;
  constructor(private spanMs = 2000) {}
  push(dtMs: number): number | null {
    if (this.done || !(dtMs > 0) || dtMs > 250) return null;
    this.t += dtMs; this.n++;
    if (this.t < this.spanMs) return null;
    this.done = true;
    return this.t / this.n;
  }
}

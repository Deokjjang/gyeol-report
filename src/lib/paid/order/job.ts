/**
 * paid v1 결제 작업(P3 설계 2절 · 답 3 · 4 · 5). 감독 · 정산(30분 · 2차 · 비용 상한 · 자동 환불)은 runQueueJob 그대로이고, 빌드 함수만 buildPaidV1Snapshot이다.
 * - 측정: 주문(input_snapshot.paidV1)에 박힌 스냅샷 id로 읽고 주인(구매자) · schema를 다시 본다. 못 읽으면 빌더가 부르지 않는다(→ 결론 = 환불).
 * - 궁합 상대: 초대가 이 주문에 묶였는지(used · used_order_id · 초대한 사람 · 스냅샷 id) 본 뒤 상대(초대받은 사람) 주인으로 읽는다.
 * - 같은 고객 이전 책(v5 원장)은 보지 않는다(paid는 원장이 따로 없다).
 * - 운영 알림(답 2장): 정산 뒤 처리 봇으로 — 기계로 뺀 문장 · 이어 쓰기(발행 때), 입력 검사 걸림(결론 때). 시험 주입(opts.ops)이면 opts.notify만.
 */
import type { ReliabilityResult } from "@/lib/payment/paidReportReliabilityStore";
import { runQueueJob, type PaidJobOpts, type PaidQueueJob } from "@/lib/ops/generation/paidJob";
import type { BuildFn } from "@/lib/ops/generation/supervisor";
import { buildPaidV1Snapshot } from "../publish";
import { paidAlertsAfter } from "./alerts";
import type { PaidV1Input } from "./input";
import { loadPaidV1Records } from "./records";

export type PaidV1JobOpts = PaidJobOpts & { readonly notify?: (text: string) => Promise<unknown>; readonly codeSha?: string | null };
/** P-4d: 측정 읽기(loadPaidV1Records)는 records.ts로 옮겼다(셈 그대로 — 대기 화면 결과지 먼저 보기가 작업 모듈을 끌어오지 않게). 부르던 곳은 그대로. */
export { loadPaidV1Records } from "./records";

const productOf = (p: unknown) => { const k = (p as { productKey?: unknown } | null)?.productKey; return typeof k === "string" ? k : null; };

export async function runPaidV1Job(job: PaidQueueJob, input: PaidV1Input, finish: (data: Record<string, unknown>) => Promise<ReliabilityResult>, opts: PaidV1JobOpts = {}): Promise<ReliabilityResult> {
  const db = opts.ops ? opts.ops.db ?? null : (await import("@/lib/ops/store")).createOpsStores().db;
  const records = await loadPaidV1Records(db, input, job.order_id);
  const order = { input, ...records, codeSha: opts.codeSha ?? process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) ?? null };
  const build: BuildFn = a => buildPaidV1Snapshot({ ...a, order });
  const notify = opts.notify ?? (opts.ops ? null : async (text: string) => (await (await import("@/lib/ops/generation/alerts")).opsBotSender())(text));
  const { notify: _n, codeSha: _c, ...base } = opts; void _n; void _c;
  return runQueueJob(job, finish, base, { build, prior: false, after: async (d, settled) => {
    if (!notify) return;
    for (const text of paidAlertsAfter(d, settled.ok === true, { reportId: job.report_id, product: productOf(job.payload) })) { try { await notify(text); } catch { /* 알림 실패는 무시 */ } }
  } });
}

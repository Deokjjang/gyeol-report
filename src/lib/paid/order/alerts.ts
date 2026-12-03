/**
 * paid v1 운영 알림 줄(P3 답 2장 — 지금 처리 봇 알림 경로, 새 채널 없음). 보내기는 alerts.ts opsBotSender(텔레그램 HTML)를 쓴다.
 * - 기계로 뺀 문장(답 3): 발행됐을 때 한 번 — 몇 장 · 어떤 검사 · 뺀 문장 앞부분.
 * - 이어 쓰기(답 4): 발행됐을 때 한 번 — 몇 장부터 이어 썼는지.
 * - 입력 검사 걸림(답 5): 결론(자동 환불)일 때 한 번 — 사유.
 * 고객 이름 · 생년월일은 넣지 않는다(주문 번호 · 상품 · 장 번호만).
 */
import type { Decision } from "@/lib/ops/generation/supervisor";
import { productLabel } from "@/lib/ops/generation/alerts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const head = (icon: string, what: string, product: string | null, reportId: string) => `${icon} 유료 책 ${what} · ${esc(productLabel(product))} · ${esc(reportId.slice(0, 8))}`;

export type RemovedLine = { readonly chapter: number; readonly sentence: string; readonly ids: readonly string[] };
export function removedAlertText(a: { reportId: string; product: string | null; removed: readonly RemovedLine[] }): string {
  return [head("✂️", `문장 ${a.removed.length}개 기계로 뺌(발행됨)`, a.product, a.reportId),
    ...a.removed.map(r => `· ${r.chapter}장 ${esc(r.ids.join(","))} 「${esc(r.sentence.slice(0, 60))}${r.sentence.length > 60 ? "…" : ""}」`)].join("\n");
}
export function continuationAlertText(a: { reportId: string; product: string | null; from: number }): string {
  return `${head("🔁", "이어 쓰기(발행됨)", a.product, a.reportId)}\n· ${a.from}장부터 이어 씀(앞 ${a.from - 1}장은 저장본)`;
}
export function inputCheckAlertText(a: { reportId: string; product: string | null; reason: string }): string {
  return `${head("🚫", "입력 검사 걸림 → 부르지 않고 자동 환불", a.product, a.reportId)}\n· ${esc(a.reason.slice(0, 160))}`;
}

/** 정산 뒤 알림 줄들(발행 → 뺀 문장 · 이어 쓰기, 결론 → 입력 검사). 발행 · 결론이 실제로 됐을 때만(ok). */
export function paidAlertsAfter(d: Decision, ok: boolean, a: { reportId: string; product: string | null }): string[] {
  if (!ok) return [];
  if (d.kind === "publish") {
    const e = (d.snapshot.evidencePacket ?? {}) as { removed?: RemovedLine[]; continuation?: { from?: number } | null };
    return [...(e.removed?.length ? [removedAlertText({ ...a, removed: e.removed })] : []), ...(e.continuation?.from ? [continuationAlertText({ ...a, from: e.continuation.from })] : [])];
  }
  if (d.kind === "give_up" && /input_check/.test(d.reason)) return [inputCheckAlertText({ ...a, reason: d.reason })];
  return [];
}

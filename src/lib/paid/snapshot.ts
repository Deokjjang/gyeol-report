/**
 * paid v1 발행 꼴(P3 설계 2절 7). envelope는 v5와 같은 꼴(ProductPreviewSnapshot — isProductPreviewSnapshot이 그대로 받는다), productVersion만 "paid-v1".
 * - draft: 결과지 줄 · 상품 사실 표 · 장(본문만 — 근거 표시 지움). 화면은 P-4, P-3은 장 제목 + 본문만 그리는 임시 보기.
 * - evidencePacket: paid-book-v1 json(입력 · 측정 스냅샷 사본 · 카드 · 판정 · 계획 · 검사 · 사용량 · 원문 · 뺀 문장 · 이어 쓰기).
 * 열람 기한: finish_job 트리거(report_access_by_version)가 productVersion 'paid-v1'을 기한 없음으로 둔다(20261204100000).
 */
import type { ProductPreviewProductType, ProductPreviewSnapshot } from "@/lib/report-generation/productPreviewSnapshot";
import { productSlugByType } from "@/lib/report-generation/productPreviewSnapshot";
import { PAID_BOOK_FORMAT } from "./book";

export const PAID_V1_PRODUCT_VERSION = "paid-v1" as const;
export const PAID_V1_DRAFT_VERSION = "paid-v1-book-1" as const;
/** 장 하나(본문은 마크다운 — ### 소제목 · 문단, 근거 표시 · [결론] 표지 없음). id는 계획의 장 id(summary · consult-… 등). */
export type PaidV1Chapter = { readonly n: number; readonly id: string; readonly title: string; readonly text: string };
export type PaidV1Draft = {
  readonly version: typeof PAID_V1_DRAFT_VERSION; readonly productType: ProductPreviewProductType; readonly productVersion: typeof PAID_V1_PRODUCT_VERSION;
  readonly title: string; readonly callName: string; readonly sheet: readonly string[]; readonly facts: readonly string[]; readonly chapters: readonly PaidV1Chapter[];
};
export type PaidV1Evidence = { readonly format: typeof PAID_BOOK_FORMAT; readonly productType: string; readonly reportId: string; readonly generatedAt: string } & Readonly<Record<string, unknown>>;

export function createPaidV1Snapshot(a: { reportId: string; createdAtIso: string; draft: PaidV1Draft; evidence: PaidV1Evidence }): ProductPreviewSnapshot {
  const type = a.draft.productType;
  return { id: `paid-v1-${a.reportId}`, reportId: a.reportId, createdAtIso: a.createdAtIso, productKey: type, productSlug: productSlugByType[type], productType: type, productVersion: PAID_V1_PRODUCT_VERSION,
    draft: a.draft as unknown as ProductPreviewSnapshot["draft"], evidencePacket: a.evidence, access: { mode: "paid", isPaid: true, isUnlocked: true } };
}

const str = (v: unknown) => typeof v === "string" && v.trim().length > 0;
/** 저장된 paid-v1 초안 · 근거가 발행 · 열람 가능한 모양인가(validateV5Publication과 같은 {ok, errors} 꼴). 장은 1부터 빠짐없이. */
export function validatePaidV1Publication(product: string, draft: unknown, evidence: unknown): { ok: boolean; errors: string[] } {
  const d = draft as Partial<PaidV1Draft> | null, e = evidence as Partial<PaidV1Evidence> | null;
  const errors: string[] = [];
  if (!d || typeof d !== "object" || d.version !== PAID_V1_DRAFT_VERSION || d.productVersion !== PAID_V1_PRODUCT_VERSION || d.productType !== product) errors.push("PAID_V1_DRAFT_INVALID");
  else if (!Array.isArray(d.chapters) || !d.chapters.length || d.chapters.some((c, i) => !c || c.n !== i + 1 || !str(c.title) || !str(c.text) || typeof c.id !== "string")) errors.push("PAID_V1_CHAPTERS_INVALID");
  else if (!Array.isArray(d.sheet) || !Array.isArray(d.facts) || !str(d.title)) errors.push("PAID_V1_DRAFT_INVALID");
  if (!e || typeof e !== "object" || e.format !== PAID_BOOK_FORMAT || e.productType !== product || typeof e.reportId !== "string") errors.push("PAID_V1_EVIDENCE_INVALID");
  return { ok: errors.length === 0, errors };
}

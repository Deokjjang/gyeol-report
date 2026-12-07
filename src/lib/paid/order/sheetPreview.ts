/**
 * P-4d 「결과지 먼저 보기」(P3-8 답 5 · P-4e 5절 · P-4e 답 3장): 주문 id → 결과지 줄 · 사실 줄(호출 0). 책 저장 전 대기 화면이 열람과 같은 표(<PaidResultSheet>)를 그린다.
 * 워커와 같은 셈이다: 주문 묶음(report_input_snapshots.payload_json) → loadPaidV1Records(측정 · 상대 초대 확인) → paidPeopleOf → buildProductBook(기준일 = bookGeneration.evaluatedAt, 서울 날짜).
 *   워커: paidRuntime.ts policyAt = evaluatedAt → publish.ts buildPaidV1Snapshot → buildProductBook(kstDate(policyAt)) → draft.sheet · facts. 지침은 결과지에 쓰이지 않는다(운영 기본 지침을 그대로 넘김).
 * - 주인 확인은 부르는 쪽(generationProgressServer.readWaitingSheet)이 먼저 한다. 이 함수는 고객 정보를 읽으므로 주인 확인 뒤에만 부른다.
 * - 표를 그릴 수 없으면 null(대기 화면은 기다림만): 묶음이 없거나 기한(expires_at)이 지남 · paid-v1 묶음이 아님 · 측정을 못 읽음(없음 · 주인 다름 · 꼴 · DB 끊김) · 상대 초대 확인 전.
 *   측정 기록(mirror_snapshots)에는 기한 칸이 없다(덕짱 12-07: 「만료」는 읽기 실패 + 주문 입력 기한으로 읽는다 — 새 기한 규칙은 만들지 않는다).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReportInputPayload } from "@/lib/report-generation/reportInputTypes";
import { writerKnowledge } from "@/lib/writer/knowledge";
import { PAID_V1_BINDING } from "../flags";
import { buildProductBook } from "../products/books";
import { PAID_DEFAULT_GUIDE } from "../prompt";
import { paidPeopleOf, readPaidV1Input } from "./input";
import { loadPaidV1Records } from "./records";

type Db = Pick<SupabaseClient, "from" | "rpc">;
export type PaidSheetPreview = { readonly lines: readonly string[]; readonly facts: readonly string[]; readonly pair: boolean; readonly product: string };

const rec = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const kstDate = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);

/** 주문 묶음(payload_json) 하나 → 결과지(워커와 같은 셈). 묶음 꼴이 아니거나 측정 · 초대를 못 읽으면 null. */
export async function paidSheetOf(db: Db, input: unknown, orderId: string): Promise<PaidSheetPreview | null> {
  if (!rec(input) || !rec(input.bookGeneration) || input.bookGeneration.version !== PAID_V1_BINDING) return null;
  const evaluatedAt = input.bookGeneration.evaluatedAt, payload = input.reportInputPayload, paidV1 = readPaidV1Input(input.paidV1);
  if (typeof evaluatedAt !== "string" || !Number.isFinite(Date.parse(evaluatedAt)) || !paidV1 || !rec(payload) || typeof payload.productKey !== "string") return null;
  const records = await loadPaidV1Records(db, paidV1, orderId);
  if (!records.self || records.loadError) return null;
  try {
    const { spec, find } = paidPeopleOf(payload as unknown as ReportInputPayload, paidV1, { self: records.self, partner: records.partner });
    const { k, version } = writerKnowledge();
    const pb = buildProductBook(spec, kstDate(new Date(evaluatedAt).toISOString()), version, new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]])), find, PAID_DEFAULT_GUIDE);
    return { lines: pb.sheet, facts: pb.facts, pair: payload.productKey === "saju_mbti_compatibility", product: payload.productKey };
  } catch { return null; }
}

/** 주문 id → 결과지. 묶음은 기한 안의 것만(find_order와 같은 기준). 읽기 실패는 null. */
export async function paidSheetPreview(db: Db | null, orderId: string, now = Date.now()): Promise<PaidSheetPreview | null> {
  if (!db || !orderId) return null;
  let row: { payload_json?: unknown; expires_at?: unknown } | undefined;
  try {
    const r = await db.from("report_input_snapshots").select("payload_json,expires_at").eq("order_id", orderId).limit(1);
    if (r.error) return null;
    row = (r.data as { payload_json?: unknown; expires_at?: unknown }[] | null)?.[0];
  } catch { return null; }
  // 기한 없음('infinity' — v5로 발행된 책의 입력만 가진다)은 지나지 않은 것으로 본다. 못 읽는 값은 지난 것으로.
  const e = row?.expires_at, until = e === "infinity" || e === Infinity ? Infinity : e instanceof Date ? e.getTime() : typeof e === "string" ? Date.parse(e) : NaN;
  if (!row || !(until > now)) return null;
  return paidSheetOf(db, row.payload_json, orderId);
}

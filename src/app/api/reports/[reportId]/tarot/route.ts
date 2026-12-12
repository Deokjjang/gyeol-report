import { NextResponse } from "next/server";
/**
 * PKG-1 02 §4 — 유료 신년운 책 타로(읽는 중 두 번 뽑기). 권한은 책 열람과 같은 확인(canReadPurchasedBook)을 그대로 다시 쓴다 — 새 권한 규칙 없음.
 *  GET  → 저장된 카드 전부(자리 · 칸 · 카드 · 방향 + 그 방향 본문).
 *  POST {spot, slot} → 고르는 순간 서버가 남은 카드에서 무작위로 정해 저장(이미 있으면 그 값 — 두 번 눌러도 하나만 저장).
 * 저장 = paid_book_tarot_draws(service_role만). JSON 요청만 받는다(단순 폼 교차 요청 막기).
 */
export const dynamic = "force-dynamic";
const HEADERS = { "cache-control": "no-store" };
const REPORT_ID = /^report_[a-z0-9]{13,64}$/;
const BODY_LIMIT = 512;
type Ctx = { params: Promise<{ reportId: string }> };

async function gate(context: Ctx): Promise<{ reportId: string } | NextResponse> {
  const reportId = (await context.params).reportId ?? "";
  if (!REPORT_ID.test(reportId)) return NextResponse.json({ ok: false, code: "BAD_REQUEST" }, { status: 400, headers: HEADERS });
  const { canReadPurchasedBook } = await import("../../../../../lib/book/ownerAccess");
  if (!(await canReadPurchasedBook(reportId))) return NextResponse.json({ ok: false, code: "FORBIDDEN" }, { status: 403, headers: HEADERS });
  return { reportId };
}
async function store() {
  const db = (await import("../../../../../lib/ops/store")).createOpsStores().db;
  if (!db) return null;
  const { supabaseTarotStore } = await import("../../../../../lib/paid/v2/tarotStore");
  return supabaseTarotStore(db as unknown as Parameters<typeof supabaseTarotStore>[0]);
}
const unavailable = () => NextResponse.json({ ok: false, code: "STORAGE" }, { status: 503, headers: HEADERS });

export async function GET(_request: Request, context: Ctx) {
  const g = await gate(context);
  if (g instanceof NextResponse) return g;
  const s = await store();
  if (!s) return unavailable();
  const { listShown } = await import("../../../../../lib/paid/v2/tarotServer");
  try { return NextResponse.json({ ok: true, picks: await listShown(s, g.reportId) }, { headers: HEADERS }); } catch { return unavailable(); }
}

export async function POST(request: Request, context: Ctx) {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return NextResponse.json({ ok: false, code: "JSON_REQUIRED" }, { status: 415, headers: HEADERS });
  const raw = await request.text();
  if (raw.length > BODY_LIMIT) return NextResponse.json({ ok: false, code: "BODY_TOO_LARGE" }, { status: 413, headers: HEADERS });
  let body: { spot?: unknown; slot?: unknown };
  try { body = JSON.parse(raw) as typeof body; } catch { return NextResponse.json({ ok: false, code: "BAD_REQUEST" }, { status: 400, headers: HEADERS }); }
  const g = await gate(context);
  if (g instanceof NextResponse) return g;
  const s = await store();
  if (!s) return unavailable();
  const { drawShown } = await import("../../../../../lib/paid/v2/tarotServer");
  const r = await drawShown(s, g.reportId, body?.spot, body?.slot);
  return r.ok ? NextResponse.json(r, { headers: HEADERS }) : NextResponse.json(r, { status: r.code === "BAD_SLOT" ? 400 : 503, headers: HEADERS });
}

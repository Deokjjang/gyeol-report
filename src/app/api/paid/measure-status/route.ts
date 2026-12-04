import { NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * P-4b(P4-design 3절 ① · ⑤): paid 입력 0단계의 측정 확인 — 로그인한 사람의 가장 최근 측정 스냅샷이 있는지 · schema · 「내 답으로 계산한 유형」(MBTI 「모름」 줄). 쓰기 없음.
 * 결제 준비(preparePaidV1)와 같은 읽기(latestMeasureSnapshot → loadMeasureSnapshot)다. 유료가 읽지 못하는 스냅샷이면 측정 없음으로 본다(결제 준비도 PAID_MEASURE_REQUIRED로 막는다).
 * 비로그인은 login:false — 화면은 v5처럼 입력을 받고 주문서에서 로그인으로 보낸 뒤, 돌아와 다시 묻는다.
 * paid가 닫혀 있으면(PAID_V1_PRODUCTS 빈 배열, 로컬 개발 아님) 404. 측정 상태 조회를 계정 동작(auth/[action])에 두지 않은 것은 mirror/02와 겹치지 않게(P4-design 7절).
 */
const H = { "cache-control": "no-store" };
export async function GET(request: Request) {
  const { paidRoutesEnabled } = await import("../../../../lib/paid/flags");
  if (!paidRoutesEnabled()) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404, headers: H });
  const { accountPublicEnabled } = await import("../../../../lib/account/gate");
  const { createAccountPort } = await import("../../../../lib/account/supabase");
  const { accountPortFor } = await import("../../../../lib/ops/orders/buyer");
  const port = accountPublicEnabled() ? accountPortFor(request, createAccountPort) : null;
  const user = port ? await port.currentUser().catch(() => null) : null;
  if (!user) return NextResponse.json({ ok: true, login: false }, { headers: H });
  const { createOpsStores } = await import("../../../../lib/ops/store");
  const db = createOpsStores().db;
  if (!db) return NextResponse.json({ ok: false, code: "UNAVAILABLE" }, { status: 503, headers: H });
  const { latestMeasureSnapshot, loadMeasureSnapshot } = await import("../../../../lib/paid/measure/store");
  const { computedMbti } = await import("../../../../lib/paid/measure/mbti");
  try {
    const latest = await latestMeasureSnapshot(db, user.id);
    if (!latest) return NextResponse.json({ ok: true, login: true, measured: false }, { headers: H });
    const r = await loadMeasureSnapshot(db, { snapshotId: latest.snapshotId, userId: user.id });
    if (!r.ok) return r.code === "MEASURE_UNAVAILABLE" ? NextResponse.json({ ok: false, code: "UNAVAILABLE" }, { status: 503, headers: H }) : NextResponse.json({ ok: true, login: true, measured: false }, { headers: H });
    return NextResponse.json({ ok: true, login: true, measured: true, schema: latest.schema, mbti: computedMbti(r.record) }, { headers: H });
  } catch { return NextResponse.json({ ok: false, code: "UNAVAILABLE" }, { status: 503, headers: H }); }
}

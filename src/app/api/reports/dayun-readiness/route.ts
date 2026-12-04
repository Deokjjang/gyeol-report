import { dayunReadiness } from "../../../../lib/saju/dayunReadiness";
import { calendarClaimFrom, PAID_LUNAR_INVALID_MESSAGE, solarDateOf } from "../../../../lib/paid/order/calendar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * AM2-4 7부 입력 단계 대운 판정(계산만 — 주문·생성 없음): 대운 입력 첫 쪽에서 출생 시각을 「모름·대략」으로 고르면 부른다.
 * 응답: { ok: true } | { ok: false, code: "DAYUN_NEED_SLOT", slots } | { ok: false, code: "DAYUN_UNDETERMINABLE", recommend: "annual_fortune" }.
 * 결제·주문 서버(payment-checkout/prepare)도 같은 엔진 판정(normalizeReportInputPayload)으로 대운을 거절한다 — 이 응답은 안내용.
 * P-4c(P-4b 답 1장 4): paid 입력은 paid: { calendars: { A } }를 함께 보낸다 — 음력이면 양력으로 바꾼 날짜로 판정한다(없는 음력 날짜는 화면과 같은 말로 거절). 없으면 지금 그대로.
 */
export async function POST(request: Request): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  try {
    const text = await request.text();
    if (text.length > 4_096) return Response.json({ ok: false, message: "입력 정보를 확인해 주세요." }, { status: 400, headers });
    const p = JSON.parse(text) as Record<string, unknown>;
    if (!p || typeof p !== "object" || typeof p.birthDate !== "string" || (p.gender !== "MALE" && p.gender !== "FEMALE")) return Response.json({ ok: true }, { headers });
    const paid = p.paid && typeof p.paid === "object" ? p.paid as { calendars?: { A?: unknown } } : null;
    const cal = paid ? calendarClaimFrom(paid.calendars?.A) : null, birthDate = cal ? solarDateOf(p.birthDate, cal) : p.birthDate;
    if (!birthDate) return Response.json({ ok: false, code: "PAID_LUNAR_DATE_INVALID", message: PAID_LUNAR_INVALID_MESSAGE }, { status: 400, headers });
    const r = dayunReadiness({ birthDate, birthTime: typeof p.birthTime === "string" ? p.birthTime : "", birthTimeUnknown: p.birthTimeUnknown === true, approximateBirthTimeSlot: typeof p.approximateBirthTimeSlot === "string" ? p.approximateBirthTimeSlot : "", gender: p.gender, name: "" });
    return Response.json(r, { headers });
  } catch {
    return Response.json({ ok: false, message: "입력 정보를 확인해 주세요." }, { status: 400, headers });
  }
}

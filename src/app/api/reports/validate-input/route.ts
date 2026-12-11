import { normalizeReportInputPayload } from "../../../../lib/report-generation/reportInputAdapter";
import { DAYUN_UNCERTAIN_MESSAGE } from "../../../../lib/saju/customerDayun";
import { dayunReadiness } from "../../../../lib/saju/dayunReadiness";
import { PAID_LUNAR_INVALID_MESSAGE, solarPayloadOf } from "../../../../lib/paid/order/calendar";
import { birthConfirmProduct, type BirthTimeView } from "../../../../lib/paid/order/birthTimeCopy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Compatibility allows unknown hours; only a solar-term birth day makes the chart itself undecidable.
const COMPATIBILITY_BIRTH_TIME_UNCERTAIN_MESSAGE = "절기가 바뀌는 날에 태어난 분은 태어난 시각에 따라 사주가 달라집니다. 그분의 태어난 시각을 입력해 주세요.";

// Calculation-only readiness check (Dayun products and compatibility). Never generates a report or prepares an order.
// P-4c(P-4b 답 1장 4): paid 입력은 몸통에 paid: { calendars }를 함께 보낸다 — 음력이면 양력으로 바꾼 날짜로 본다(없는 음력 날짜는 화면과 같은 말로 거절). 없으면 지금 그대로.
// ORD-1 1(INTERP-01 §23): paid 신년운은 paid.places도 보낸다 — 출생 시간 갈래(known · A · B)를 판정해 답 birthTime으로 돌려준다(주문서 결제 전 확인 창).
// 절기 날(시간 없이 원국을 못 정함) 시간 모름 사람(갈래 B)은 막지 않고 v5 검사를 정오 사본으로 본다 — 결제 준비가 같은 판정 + 동의를 다시 본다.
// INT-4.1: 대략 시진이 절기 바뀌는 칸이면(시간이 있는 주문) 창 없이 v5 검사가 지금처럼 시간을 다시 묻는다(400 안내).
export async function POST(request: Request): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  try {
    const text = await request.text();
    if (text.length > 16_384) return Response.json({ ok: false, message: "입력 정보를 확인해 주세요." }, { status: 400, headers });
    const body: unknown = JSON.parse(text);
    const { paid, ...rest } = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : { paid: undefined };
    const view = paid !== undefined ? solarPayloadOf(rest, paid) : null;
    if (view && !view.ok) return Response.json({ ok: false, code: "PAID_LUNAR_DATE_INVALID", message: PAID_LUNAR_INVALID_MESSAGE }, { status: 400, headers });
    const payload: unknown = view?.ok ? view.payload : body;
    if (!payload || typeof payload !== "object" || !("productKey" in payload) ||
        (payload.productKey !== "major_fortune" && payload.productKey !== "annual_fortune" && payload.productKey !== "saju_mbti_compatibility")) {
      return Response.json({ ok: false, message: "입력 정보를 확인해 주세요." }, { status: 400, headers });
    }
    let birthTime: BirthTimeView | null = null, checked: unknown = payload;
    if (paid !== undefined && birthConfirmProduct(String(payload.productKey))) {
      const { birthNoonIds, birthTimeViewOf, judgeBirthTimes, noonValidationPayload } = await import("../../../../lib/paid/order/birthTime");
      const judged = await judgeBirthTimes(rest, paid);
      if (judged) {
        birthTime = birthTimeViewOf(judged);
        checked = noonValidationPayload(payload, birthNoonIds(judged));
      }
    }
    const result = normalizeReportInputPayload(checked);
    // AM2-4 7부: 대운을 정할 수 없는 생일 — 대략 시간대로 정해지면 시간대를 묻고, 그래도 안 되면 대운 결제 전에 막고 세운을 권한다.
    if (!result.ok && result.error === "DAYUN_UNCERTAIN" && payload.productKey === "major_fortune" && "person" in payload && payload.person && typeof payload.person === "object") {
      const r = dayunReadiness(payload.person as never);
      if (!r.ok) return Response.json({ ok: false, code: r.code, message: r.message, ...(r.code === "DAYUN_NEED_SLOT" ? { slots: r.slots } : { recommend: r.recommend }) }, { status: 400, headers });
    }
    if (!result.ok) {
      const message = result.error === "DAYUN_GENDER_REQUIRED" ? "성별을 선택해 주세요."
        : payload.productKey === "saju_mbti_compatibility" && result.error === "BIRTH_TIME_UNCERTAIN" ? COMPATIBILITY_BIRTH_TIME_UNCERTAIN_MESSAGE
        : result.error === "DAYUN_UNCERTAIN" || result.error === "BIRTH_TIME_UNCERTAIN" ? DAYUN_UNCERTAIN_MESSAGE
        : result.error === "DAYUN_CYCLE_UNAVAILABLE" ? "선택한 연도에 제공할 대운 구간이 없습니다. 입력 정보를 확인해 주세요."
        : "리포트 입력 정보를 확인해 주세요.";
      return Response.json({ ok: false, message }, { status: 400, headers });
    }
    return Response.json(birthTime ? { ok: true, birthTime } : { ok: true }, { headers });
  } catch {
    return Response.json({ ok: false, message: "입력 정보를 확인해 주세요." }, { status: 400, headers });
  }
}

import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAccountPort } from "../../../../lib/account/supabase";
import { META_CONSENT_COOKIE, META_CONSENT_VERSION, metaConsentValue, metaDefaultOn, metaMaySend, metaOrigin, metaLocalReview, metaCookieName } from "../../../../lib/analytics/metaConsent";
import { AD_CLICK_COOKIE, validFbc } from "../../../../lib/analytics/adClick";
import { AD_COHORT_COOKIE, AD_COHORT_MAX_AGE, accountBeforeNotice, adCohort, adCohortMarkKind, adCohortWindow, adCookieEvidence, adNoticeOn, adOnFor, type AdCohort } from "../../../../lib/analytics/adCohort";
import { TEST_BROWSER_COOKIE } from "../../../../lib/analytics/funnelModel";
import { browserMetaEvent, claimMetaBrowserEvents, metaAccountChoice, metaDeliveryReady, metaPublicRequest, metaRequestConsent, metaRequestData, metaUserMatch, recordMetaConsent, transmitMeta } from "../../../../lib/analytics/metaDelivery";
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "private, no-store", "referrer-policy": "no-referrer" } });
// ads-01.1 응답 칸: ad = 이 브라우저에 X·무료 이벤트·광고 클릭 식별자를 켜는지(시행일 뒤 모두, 공지일부터 신규만), cohort = 신규·기존(공지일부터만 — 그 전 응답은 예전 그대로).
const adFields = (cohort: AdCohort) => ({ ...(adOnFor(cohort) ? { ad: true } : {}), ...(adNoticeOn() ? { cohort } : {}) });
/**
 * 판정 표시 쿠키(공지일~시행일 전에만): 새 판정이면 쓰고, 이미 있으면 서버 쿠키로 다시 써서 1년을 지킨다(브라우저가 쓴 쿠키는 Safari가 7일로 줄일 수 있다).
 * 공지 기간에 켜지 않는 브라우저(기존)에 광고 클릭 식별자 쿠키가 남아 있으면 지운다 — 신규로 보던 브라우저가 공지일 전 가입 계정으로 로그인해 기존으로 바뀐 때.
 * 공지 전에는 쓰지도 지우지도 않는다(응답이 운영 e9d82f02와 같다).
 */
function adReply(request: NextRequest, response: NextResponse, cohort: AdCohort, mark: string | null, local: boolean) {
  const kept = request.cookies.get(AD_COHORT_COOKIE)?.value, value = mark ?? (adCohortWindow() && adCohortMarkKind(kept) ? kept : null);
  if (value) response.cookies.set(AD_COHORT_COOKIE, value, { secure: !local, sameSite: "lax", path: "/", maxAge: AD_COHORT_MAX_AGE });
  if (adCohortWindow() && !adOnFor(cohort)) for (const name of Object.values(AD_CLICK_COOKIE)) if (request.cookies.get(name)) response.cookies.set(name, "", { secure: !local, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
export async function GET(request: NextRequest) {
  const local = metaLocalReview(new URL(request.url));
  if (!local && !metaOrigin(new URL(request.url).origin)) return json({}, 404);
  if (!request.headers.get("x-request-id")) return json({ ok: false, error: "REQUEST_ID_REQUIRED" }, 400);
  // optout = 기본 측정 시행 여부(서버 시계, 덕짱님 결정 2026-11-09). 화면은 이 값으로 카드 판(시행일 전: 동의·거부·자세히 / 뒤: 거부·자세히·확인)과 전송 여부를 정한다.
  // ads-01.1: ad·cohort(adFields) — 신규·기존 판정은 쿠키(표시·예전 카드·예전 동의/거부)와, 공지일~시행일 전 신규로 보던 브라우저의 로그인 계정 가입일로 한다(analytics/adCohort).
  const optout = metaDefaultOn(), evidence = adCookieEvidence(name => request.cookies.get(name)?.value);
  if (local) { const { cohort, mark } = adCohort(evidence); return adReply(request, json({ choice: metaConsentValue(request.cookies.get(metaCookieName(true))?.value), ready: true, optout, ...adFields(cohort) }), cohort, mark, true); }
  // F 추가 3: 「시험」 브라우저(시험 계정으로 로그인한 적이 있는 브라우저)에는 픽셀을 열지 않고 아무것도 보내지 않는다(판정 표시도 쓰지 않음).
  if (request.cookies.get(TEST_BROWSER_COOKIE)?.value === "1") return json({ choice: null, ready: false, optout, tester: true, ...adFields(adCohort(evidence).cohort) });
  const ready = metaDeliveryReady(), choice = await metaRequestConsent(request), signedIn = request.cookies.getAll().some(c => c.name.startsWith("sb-"));
  // 시행일 뒤, 설정 쿠키 없는 브라우저(기본 허용)에 로그인 세션이 있으면 그 계정이 다른 곳에서 거부했는지 본다. 거부면 이 브라우저에도 거부 쿠키를 남긴다(DB 기록은 이미 있음).
  // 시행일 전에는 기록 없음 = 보내지 않음이라 볼 필요가 없다(예전 그대로 — DB 호출도 예전과 같음).
  const accountChoice = ready && optout && choice === null && !request.cookies.get(META_CONSENT_COOKIE) && signedIn;
  // ads-01.1: 공지일~시행일 전, 쿠키로는 신규인 브라우저에 로그인 세션이 있으면 그 계정의 가입일을 본다(공지일 전 가입이면 기존으로 바꾼다). 기존으로 정해진 브라우저는 다시 보지 않는다.
  const accountCohort = adCohortWindow() && signedIn && adCohort(evidence).cohort === "new";
  if (!accountChoice && !accountCohort) { const { cohort, mark } = adCohort(evidence); return adReply(request, json({ choice, ready, optout, ...adFields(cohort) }), cohort, mark, false); }
  const auth = createAccountPort(request), user = await auth?.currentUser();
  const { cohort, mark } = adCohort({ ...evidence, oldAccount: accountCohort && Boolean(user) && accountBeforeNotice(user!.createdAt) });
  const reply = (body: object) => adReply(request, auth?.finish(json({ ...body, ...adFields(cohort) })) ?? json({ ...body, ...adFields(cohort) }), cohort, mark, false);
  if (!accountChoice) return reply({ choice, ready, optout });
  const account = auth && user ? await metaAccountChoice(user.id) : null;
  // 계정 설정을 못 읽으면 이번 화면에서는 보내지 않는다(쿠키는 남기지 않음 — 다음 화면에서 다시 확인).
  if (account !== false) return reply({ choice: account === undefined ? false : choice, ready, optout });
  const response = reply({ choice: false, ready, optout });
  response.cookies.set(META_CONSENT_COOKIE, `${META_CONSENT_VERSION}:no:${randomUUID()}`, { secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return response;
}
export async function POST(request: NextRequest) {
  const local = metaLocalReview(new URL(request.url));
  const localUrl = new URL(request.url);
  if (local && request.headers.get("host")) localUrl.host = request.headers.get("host")!;
  if (!metaPublicRequest(request) && !(local && request.headers.get("origin") === localUrl.origin)) return json({}, 403);
  try {
    const text = await request.text(); if (text.length > 512) return json({}, 413);
    const body = JSON.parse(text);
    if (!body?.requestId) return json({ ok: false, error: "REQUEST_ID_REQUIRED" }, 400);
    if (typeof body.requestId !== "string" || !/^[a-f0-9-]{36}$/.test(body.requestId)) return json({}, 400);
    if (typeof body.agreed === "boolean" && Object.keys(body).every(k => ["agreed", "measurement", "metaUse", "overseas", "requestId"].includes(k))) {
      if (body.agreed && (body.measurement !== true || body.metaUse !== true || body.overseas !== true)) return json({ ok: false, error: "SEPARATE_CONSENTS_REQUIRED" }, 400);
      const previous = request.cookies.get(metaCookieName(local))?.value;
      const visitor = metaConsentValue(previous) === null ? randomUUID() : previous!.split(":")[2];
      const value = `${META_CONSENT_VERSION}:${body.agreed ? "yes" : "no"}:${visitor}`;
      if (local) {
        const response = json({ ok: true, choice: body.agreed });
        response.cookies.set(metaCookieName(true), value, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
        return response; // Isolated UI adapter: NO production DB or vendor network.
      }
      request.cookies.set(META_CONSENT_COOKIE, value);
      const auth = createAccountPort(request), user = await auth?.currentUser();
      if (!await recordMetaConsent(request, user?.id ?? null)) return json({ ok: false }, 503);
      const response = auth?.finish(json({ ok: true, choice: body.agreed })) ?? json({ ok: true, choice: body.agreed });
      response.cookies.set(META_CONSENT_COOKIE, value, { secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
      return response;
    }
    // 시행일 전: 동의한 브라우저만(예전 그대로). 시행일 뒤(덕짱님 결정 A): 거부한 브라우저만 막는다.
    // 개인 식별 정보는 선택 동의(choice === true)한 로그인 회원에게만 붙인다(시행일 전에는 DB meta_user_match가 빈 값).
    const choice = metaDeliveryReady() ? await metaRequestConsent(request) : false;
    if (!metaMaySend(choice, metaDefaultOn())) return json({ ok: false, ready: false, choice: choice === false ? false : null }, 202);
    // F 추가 3: 시험 브라우저의 직접 전송(PageView·ViewContent·InitiateCheckout)·픽셀 거울은 보내지 않는다(DB 대기표는 SQL이 따로 막는다).
    if (request.cookies.get(TEST_BROWSER_COOKIE)?.value === "1") return json({ ok: false, ready: false, choice: null, tester: true }, 202);
    if (body.poll === true && Object.keys(body).every(k => ["poll", "requestId"].includes(k))) {
      const auth = createAccountPort(request), user = await auth?.currentUser();
      return auth?.finish(json({ ok: true, events: await claimMetaBrowserEvents(request, user?.id ?? null) })) ?? json({ ok: true, events: [] });
    }
    const event = browserMetaEvent(body), userData = metaRequestData(request);
    if (!event) return json({}, 400);
    if (!userData) return json({ ok: false }, 202);
    const eventId = body.requestId;
    const auth = choice === true ? createAccountPort(request) : null, user = await auth?.currentUser();
    const match = user ? await metaUserMatch(user.id) : {};
    // ads-01: 광고 클릭 식별자(fbc)는 켜진 브라우저(시행일 뒤 모두, 공지일부터 신규 — adOnFor)만, 거부하지 않은 브라우저(위에서 이미 걸렀다)의 1st-party 쿠키 값(형식 검사)만.
    // 대기표 전송(결제·가입 완료)에는 붙이지 않는다(DB 칸 없음).
    const fbc = adOnFor(adCohort(adCookieEvidence(name => request.cookies.get(name)?.value)).cohort) ? request.cookies.get(AD_CLICK_COOKIE.fbc)?.value : undefined;
    const ok = await transmitMeta({ event_name: event.event, event_id: eventId, event_time: Math.floor(Date.now() / 1000), user_data: { ...userData, ...match, ...(validFbc(fbc) ? { fbc } : {}) }, custom_data: event.params });
    return auth?.finish(json({ ok, pixel: { ...event, eventId } })) ?? json({ ok, pixel: { ...event, eventId } });
  } catch { return json({ ok: false }, 503); }
}

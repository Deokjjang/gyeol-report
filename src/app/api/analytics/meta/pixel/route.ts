import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { FREE_AD_EVENTS, X_EVENT_IDS, X_EVENT_OF, X_PIXEL_ID, metaDefaultOn, metaMaySend, metaOrigin, xEventId } from "../../../../../lib/analytics/metaConsent";
import { adCohort, adCookieEvidence, adOnFor } from "../../../../../lib/analytics/adCohort";
import { metaDeliveryReady, metaRequestConsent } from "../../../../../lib/analytics/metaDelivery";
import { TEST_BROWSER_COOKIE } from "../../../../../lib/analytics/funnelModel";
import { AD_CLICK_COOKIE, validTwclid } from "../../../../../lib/analytics/adClick";

// The SDK can only see this constant, empty document. Opaque sandbox origin
// prevents it from reading the parent's URL, DOM, auth cookies or report inputs.
// 시행일 전에는 동의한 브라우저에만, 시행일 뒤(덕짱님 결정 A)에는 거부하지 않은 브라우저에 연다. 픽셀에는 개인 식별 정보(Advanced Matching)를 넣지 않는다 — init에 사용자 값 없음.
// ads-01(MAIN-01 §12): 켜진 브라우저(시행일 AD_CHANGE_FROM 뒤 모두, ads-01.1 — 공지일 AD_NOTICE_FROM부터 신규 이용자)에만 같은 창에 X 기본 코드(twq('config','ri334'))·무료 이벤트를 넣는다.
//  판정은 GET /api/analytics/meta와 같은 함수(analytics/adCohort)로, 이 창은 쿠키(판정 표시·예전 카드·예전 동의/거부)만 본다 — 로그인 계정 가입일은 GET이 먼저 보고 표시에 남긴다(창은 GET 답 뒤에 열린다).
//  꺼진 브라우저(공지일 전 모두, 시행일 전 기존 이용자)에는 X 코드가 아예 없다.
//  X도 이 창의 규칙을 그대로 탄다(거부·서버 답 전·시험 브라우저·운영 주소 아님 → 창 자체가 404 또는 그려지지 않음). X가 받는 문서 주소는 이 창의 고정 주소뿐(쿼리 없음).
//  광고 클릭 식별자 twclid는 X 스크립트가 격리 창에서 주소·쿠키로 읽을 수 없어, 이 서버가 1st-party 쿠키 값(형식 검사)을 config 값으로 넘긴다(uwt.js 2.4.14에서 확인).
export async function GET(request: NextRequest) {
  // F 추가 3: 「시험」 브라우저에는 픽셀을 열지 않는다.
  if (request.cookies.get(TEST_BROWSER_COOKIE)?.value === "1") return new Response(null, { status: 404 });
  if (!metaOrigin(new URL(request.url).origin) || !metaDeliveryReady() ||
    !metaMaySend(await metaRequestConsent(request), metaDefaultOn()) || new URL(request.url).search) return new Response(null, { status: 404 });
  const nonce = randomBytes(16).toString("base64");
  // 켜진 브라우저에만: X 픽셀 ID·이벤트 ID(꼴이 맞는 것만)·twclid(꼴이 맞는 것만). 모두 서버 상수·검사한 값이라 글자 그대로 넣어도 스크립트를 깨지 않는다.
  // 꺼진 브라우저에는 아래 조각이 모두 빈 글자라 창 문서가 운영(e9d82f02)과 글자까지 같다(nonce만 다름).
  const on = adOnFor(adCohort(adCookieEvidence(name => request.cookies.get(name)?.value)).cohort), twclid = request.cookies.get(AD_CLICK_COOKIE.twclid)?.value;
  const ad = on ? JSON.stringify({
    free: FREE_AD_EVENTS, id: X_PIXEL_ID, twclid: validTwclid(twclid) ? twclid : null,
    events: Object.fromEntries(Object.entries(X_EVENT_OF).flatMap(([event, key]) => { const id = xEventId(X_EVENT_IDS[key]); return id ? [[event, id]] : []; })),
  }) : "";
  const x = on ? {
    vars: `, sent=new Set(), ad=${ad}`,
    base: `\n    const twq=window.twq=function(){twq.exe?twq.exe.apply(twq,arguments):twq.queue.push(arguments)};twq.version='1.1';twq.queue=[];twq('config',ad.id,ad.twclid?{twclid:ad.twclid,tw_clid_src:1}:{});`,
    free: `\n      const free=ad.free.includes(d.event);`, allow: "&&!free",
    check: `\n      if(free&&(!/^[a-f0-9-]{36}$/.test(d.eventId)||Object.keys(p).length||sent.has(d.event)))return;`,
    send: `\n      if(free){sent.add(d.event);fbq('trackSingleCustom',pixel,d.event,{},{eventID:d.eventId});}else fbq('trackSingle',pixel,d.event,p,{eventID:d.eventId});\n      const x=ad.events[d.event];if(x)twq('event',x,d.event==='Purchase'?{value:p.value,currency:p.currency}:{});`,
    load: `\n    const x=()=>{const t=document.createElement('script');t.async=true;t.referrerPolicy='no-referrer';t.src='https://static.ads-twitter.com/uwt.js';document.head.appendChild(t);};`,
    ready: `{parent.postMessage({type:'gyeol:pixel-ready'},'*');x();};s.onerror=x;`,
  } : { vars: "", base: "", free: "", allow: "", check: "", send: "fbq('trackSingle',pixel,d.event,p,{eventID:d.eventId});", load: "", ready: "parent.postMessage({type:'gyeol:pixel-ready'},'*');" };
  return new Response(`<!doctype html><html><head><meta name="referrer" content="no-referrer"><title>광고 성과 측정</title></head><body><script nonce="${nonce}">
  (() => {
    const pixel='1912751453433745', seen=new Set()${x.vars};
    const fbq=window.fbq=function(){fbq.callMethod?fbq.callMethod.apply(fbq,arguments):fbq.queue.push(arguments)};
    fbq.queue=[];fbq.loaded=true;fbq.version='2.0';window._fbq=fbq;
    fbq('set','autoConfig',false,pixel);fbq('consent','grant');fbq('init',pixel);${x.base}
    addEventListener('message',e=>{
      if(e.source!==parent||!['https://www.gyeolreport.com','https://gyeolreport.com'].includes(e.origin))return;
      const d=e.data;if(!d||d.type!=='gyeol:pixel'||!d.event||!d.eventId||typeof d.eventId!=='string'||!/^([a-f0-9-]{36}|(registration|purchase)_[a-f0-9]{32})$/.test(d.eventId)||seen.has(d.eventId))return;${x.free}
      if(!['PageView','ViewContent','InitiateCheckout','CompleteRegistration','Purchase'].includes(d.event)${x.allow})return;
      const p=d.params||{},allowed=['content_ids','content_type','num_items','value','currency'];
      if(Object.keys(p).some(k=>!allowed.includes(k)))return;
      if(['ViewContent','InitiateCheckout','Purchase'].includes(d.event)&&(!Array.isArray(p.content_ids)||p.content_ids.length!==1||!['saju_mbti_full','career_money_study','love_marriage_child','saju_mbti_compatibility','major_fortune','annual_fortune'].includes(p.content_ids[0])||p.content_type!=='product'||!Number.isSafeInteger(p.value)||p.value<=0||p.currency!=='KRW'||(p.num_items!==undefined&&p.num_items!==1)))return;
      if(d.event==='PageView'&&Object.keys(p).length)return;
      if(d.event==='CompleteRegistration'&&(!d.eventId.startsWith('registration_')||Object.keys(p).length))return;
      if(d.event==='Purchase'&&(!d.eventId.startsWith('purchase_')||!(p.value>0)||p.currency!=='KRW'))return;${x.check}
      if(seen.size>=100)return;seen.add(d.eventId);${x.send}
    });
    const s=document.createElement('script');s.async=true;s.referrerPolicy='no-referrer';s.src='https://connect.facebook.net/en_US/fbevents.js';${x.load}
    s.onload=()=>${x.ready}document.head.appendChild(s);
  })();</script></body></html>`, { headers: {
    "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "referrer-policy": "no-referrer",
    // X 주소는 실제 요청을 보고 필요한 것만(켜진 브라우저에만): 스크립트 static.ads-twitter.com, 전송(sendBeacon) t.co·analytics.twitter.com.
    "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}' https://connect.facebook.net${on ? " https://static.ads-twitter.com" : ""}; connect-src https://www.facebook.com https://connect.facebook.net${on ? " https://t.co https://analytics.twitter.com" : ""}; img-src https://www.facebook.com; sandbox allow-scripts; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`,
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
  } });
}

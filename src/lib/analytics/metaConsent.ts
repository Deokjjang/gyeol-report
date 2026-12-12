export const META_CONSENT_VERSION = "meta-20261020-v2";
export const META_CONSENT_COOKIE = "__Host-gyeol-meta-consent";
// Explicit production origins. Build-time production alone also includes previews.
export const metaOrigin = (value: string) => value === "https://www.gyeolreport.com" || value === "https://gyeolreport.com";
export const metaConsentValue = (value?: string) => value?.startsWith(`${META_CONSENT_VERSION}:yes:`) && /^[a-f0-9-]{36}$/.test(value.split(":")[2] ?? "") ? true : value?.startsWith(`${META_CONSENT_VERSION}:no:`) && /^[a-f0-9-]{36}$/.test(value.split(":")[2] ?? "") ? false : null;
// 덕짱님 결정(2026-11-09, consent-01 배포): 기본 측정(거부하지 않으면 보냄)은 처리방침 16번 「불리한 변경은 30일 전 공지」대로
// 2026-11-09부터 알리고 META_DEFAULT_FROM에 켠다. 그 전에는 예전 그대로 동의한 사람만 보낸다(카드·광고 설정 창·처리방침이 두 판을 함께 싣는다).
// 시행 여부는 서버 시계로만 정한다(GET /api/analytics/meta 응답 optout). SQL meta_optout_effective()의 시각과 같아야 한다(시험이 대조).
// 법률 검토 결과로 시행일 전에 바꿀 수 있는 것(코드 한 줄 + 배포, migration 없음):
//   META_DEFAULT_FROM = null → 기본 측정 전체를 켜지 않는다(시행일 뒤에도 동의한 사람만). 「기본 단계에서 IP 제외」 결론이면 이것 —
//     픽셀은 브라우저가 Meta에 직접 접속해 IP가 드러나고, IP 없는 서버 전송은 Meta가 무효로 볼 수 있다.
//   META_DEFAULT_PURCHASE = false → 결제(Purchase)만 선택 동의한 사람에게.
//   둘 다 처리방침 13번·카드 문구도 함께 고친다(보내는 항목이 바뀜). SQL 쪽 기본 결제 줄은 코드가 회원을 넘기지 않으면 IP가 안 채워져 보내지 않는다.
export const META_DEFAULT_FROM: string | null = "2026-12-10T00:00:00+09:00";
export const META_DEFAULT_PURCHASE: boolean = true;
export const metaDefaultOn = (now = Date.now(), from: string | null = META_DEFAULT_FROM) => from !== null && now >= Date.parse(from);
/** 이 설정으로 보내도 되는지: 동의(true)는 언제나, 기록 없음(null)은 시행일부터(결제는 META_DEFAULT_PURCHASE일 때만), 거부(false)·서버 답 전(undefined)은 안 됨. */
export const metaMaySend = (choice: boolean | null | undefined, defaultOn: boolean, event?: string, purchase = META_DEFAULT_PURCHASE) =>
  choice === true || (choice === null && defaultOn && (event !== "Purchase" || purchase));
const kstDay = (iso: string, days = 0) => {
  const d = new Date(Date.parse(iso) + 9 * 3600e3 + days * 86400e3);
  const week = "일월화수목금토"[d.getUTCDay()];
  return { full: `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`, short: `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${week})`, week };
};
const FROM = kstDay(META_DEFAULT_FROM ?? "2026-12-10T00:00:00+09:00"), UNTIL = kstDay(META_DEFAULT_FROM ?? "2026-12-10T00:00:00+09:00", -1);
/** 「2026년 12월 10일」·「12월 10일(목)」·「2026년 12월 9일」 — 카드·광고 설정 창·처리방침이 같은 날짜를 쓴다. */
export const META_DEFAULT_FROM_KO = FROM.full, META_DEFAULT_FROM_SHORT_KO = FROM.short, META_OPTIN_UNTIL_KO = UNTIL.full;
/** 공지 시작일(처리방침 16번 「서비스 화면에 알림」) = 이 판의 운영 배포일(KST). 배포가 자정을 넘기면 이 한 줄을 고친다. */
export const META_NOTICE_FROM_KO = "2026년 11월 9일";
// 시행일 전(META_OPTIN_UNTIL_KO까지) 쓰는 지금 문구 — v5/main dc5dc158 그대로(처리방침 13번 「12월 9일까지」도 이 문장).
export const metaOptInNotice = "광고 성과 측정은 선택 사항입니다. 허용하면 방문·상품 조회·결제 시작·실제 유료 결제·이벤트 적격 신규 가입 완료 여부, 발생 시각, 무작위 전환 식별자, 상품 분류·유료 결제금액, IP 주소·브라우저 정보가 Meta에 전달됩니다. Meta 픽셀은 Meta 쿠키 등 온라인 식별자를 수신할 수 있습니다. 이름·이메일·생년월일·MBTI 값·사주·계정 ID·공유 토큰·원문 URL은 보내지 않습니다. Meta는 이 정보를 광고 측정·맞춤형 광고·서비스 개선에도 이용할 수 있습니다. 거부해도 가입·무료 이용권·결제·리포트 이용에 영향이 없습니다.";
export const metaOptInTransferNotice = "이전받는 자: Meta Platforms, Inc. / 국가: 미국 / 연락처: Privacy Operations, 1 Meta Way, Menlo Park, CA 94025, USA 및 Meta 개인정보처리방침의 문의 창구. 위 측정 항목은 동의 후 이벤트 발생 시(서버 전송은 재시도 포함) HTTPS로 이전됩니다. 목적: 광고 성과 측정, 광고 타게팅·게재 및 Meta 서비스 개선. Meta 이벤트 데이터 보유기간: 최대 2년(비즈니스 도구 약관 제4조). 결리포트의 동의·전환 기록은 최대 180일, IP·브라우저 정보는 전송 성공·거부 시 또는 최대 7일 뒤 삭제합니다. 동의를 거부하거나 사이트의 광고 측정 설정에서 철회할 수 있으며 서비스 이용상 불이익은 없습니다. 이미 Meta로 이전된 정보의 처리·삭제 요청은 Meta 개인정보처리방침의 권리 행사 창구에서도 진행할 수 있습니다.";
// 덕짱님 결정 A(2026-11-09): 개인 식별 정보 없는 행태정보는 시행일(META_DEFAULT_FROM)부터 기본으로 보내고 거부한 사람에게는 보내지 않는다(opt-out).
// 이메일·휴대폰 번호 해시값(개인 식별 정보)과 가입 완료 여부는 로그인한 채 선택 동의한 회원만(opt-in). 판(META_CONSENT_VERSION)은 그대로 —
// 올리면 기존 동의·거부 기록과 쿠키가 모두 풀린다. 처리방침 13번이 이 문구를 그대로 싣는다(문서 개정 공지, 동의 버전 그대로).
export const metaTrackingNotice = "결리포트는 광고 성과를 재려고 행태정보를 Meta에 보냅니다: 방문·상품 조회·결제 시작·유료 결제 여부와 발생 시각, 무작위 전환 식별자, 상품 분류·결제금액, 보낼 때 함께 전달되는 IP 주소·브라우저 정보. Meta 픽셀은 Meta 쿠키 등 온라인 식별자를 받을 수 있습니다. 이름·이메일·전화번호·생년월일·MBTI 값·사주·계정 ID·공유 토큰·방문한 페이지 주소는 보내지 않습니다. 원하지 않으면 개인정보처리방침 맨 위 「광고 설정」에서 거부할 수 있습니다. 거부하면 그 브라우저에서는 보내지 않고, 로그인한 채 거부하면 그 계정으로 로그인한 다른 브라우저와 그 계정의 결제도 보내지 않습니다. 거부해도 가입·무료 이용권·결제·리포트 이용에 영향이 없습니다.";
export const metaPiiNotice = "선택 동의(개인 식별 정보): 로그인한 채 따로 동의한 회원만, 가입 정보의 이메일과 휴대폰 번호(입력한 경우)를 되돌릴 수 없는 값(SHA-256 해시)으로 바꿔 서버 전송에 함께 붙이고, 이벤트 적격 신규 가입 완료 여부도 보냅니다. 광고 성과를 더 정확히 재는 데 씁니다. 동의하지 않아도 위 기본 측정만 하며 이용에 영향이 없습니다. 동의를 거두려면 「광고 설정」에서 「거부」를 누르세요(기본 측정도 함께 멈춥니다).";
export const metaTransferNotice = "이전받는 자: Meta Platforms, Inc. / 국가: 미국 / 연락처: Privacy Operations, 1 Meta Way, Menlo Park, CA 94025, USA 및 Meta 개인정보처리방침의 문의 창구. 위 측정 항목은 이벤트 발생 시(서버 전송은 재시도 포함) HTTPS로 이전되며, 이메일·휴대폰 번호 해시값은 선택 동의한 경우에만 이전됩니다. 목적: 광고 성과 측정, 광고 타게팅·게재 및 Meta 서비스 개선. Meta 이벤트 데이터 보유기간: 최대 2년(비즈니스 도구 약관 제4조). 결리포트의 광고 설정·전환 기록은 최대 180일, IP·브라우저 정보는 전송 성공·거부 시 또는 최대 7일 뒤 삭제합니다. 사이트의 「광고 설정」에서 언제든 거부할 수 있으며 서비스 이용상 불이익은 없습니다. 이미 Meta로 이전된 정보의 처리·삭제 요청은 Meta 개인정보처리방침의 권리 행사 창구에서도 진행할 수 있습니다.";
/** 처리방침 13번 표(행태정보 항목·목적·거부 방법). */
export const metaBehaviorRows = [
  ["보내는 행태정보", "방문(PageView)·상품 조회(ViewContent)·결제 시작(InitiateCheckout)·유료 결제(Purchase) 여부와 발생 시각, 무작위 전환 식별자, 상품 분류·결제금액, 보낼 때 함께 전달되는 IP 주소·브라우저 정보, Meta 픽셀이 받는 Meta 쿠키 등 온라인 식별자"],
  ["보내지 않는 정보", "이름·이메일·전화번호·생년월일·MBTI 값·사주·계정 ID·공유 토큰·방문한 페이지 주소(선택 동의한 회원의 이메일·휴대폰 번호 해시값은 아래 「선택 동의」)"],
  ["수집 방법", "사이트에 넣은 Meta 픽셀(사이트 화면·주소·로그인 정보를 읽을 수 없는 격리된 창)과 서버 전송(Meta 전환 API)"],
  ["목적", "광고 성과 측정(어떤 광고가 방문·결제로 이어졌는지), 광고 게재·최적화. Meta는 이 정보를 광고 측정·맞춤형 광고·서비스 개선에도 이용할 수 있습니다."],
  ["받는 자", "Meta Platforms, Inc.(미국) — 아래 이전 안내"],
  ["거부 방법", "개인정보처리방침 맨 위 「광고 설정」 → 「거부」. 거부하면 그 브라우저에서는 보내지 않고, 로그인한 채 거부하면 그 계정으로 로그인한 다른 브라우저와 그 계정의 결제도 보내지 않습니다. 브라우저 쿠키를 지우면 거부 기록도 지워지니 다시 거부해 주세요. 거부해도 이용에 영향이 없습니다."],
  ["선택 동의", "로그인한 채 따로 동의한 회원만 이메일·휴대폰 번호 해시값(SHA-256)과 이벤트 적격 신규 가입 완료 여부를 함께 보냅니다. 동의하지 않으면 보내지 않습니다."],
] as const;
/** 공지(처리방침 16번 「서비스 화면에 알림」): 바뀌는 점·보내는 항목·목적·거부 방법·시행일. 광고 설정 창(시행일 전)과 처리방침 13번이 같은 표를 쓴다. */
export const metaChangeRows = [
  ["시행일", `${META_DEFAULT_FROM_KO}(${FROM.week}) 0시(한국 시간)부터. ${META_NOTICE_FROM_KO}부터 미리 알립니다.`],
  ["바뀌는 점", `${META_OPTIN_UNTIL_KO}까지는 동의한 경우에만 Meta에 보냅니다. ${META_DEFAULT_FROM_SHORT_KO}부터는 거부하지 않으면 기본으로 보냅니다(이름·이메일·전화번호가 없는 행태정보만). 이메일·휴대폰 번호 해시값과 가입 완료 여부는 그 뒤에도 로그인한 채 따로 동의한 회원만 보냅니다.`],
  ["보내는 항목", metaBehaviorRows[0][1]],
  ["목적", metaBehaviorRows[3][1]],
  ["받는 자", metaBehaviorRows[4][1]],
  ["거부 방법", `${metaBehaviorRows[5][1]} 지금 거부해 두면 ${META_DEFAULT_FROM_SHORT_KO} 뒤에도 보내지 않습니다.`],
] as const;
/** 시행일 전 첫 방문 카드(동의·거부·자세히, 닫기 = 결정 보류). */
export const metaChangeCardNotice = `광고 성과 측정 방식이 ${META_DEFAULT_FROM_SHORT_KO}부터 바뀝니다. 지금은 동의한 경우에만 방문·상품 조회·결제 여부 같은 행동 정보를 Meta에 보내지만, 그날부터는 거부하지 않으면 기본으로 보냅니다. 이름·이메일·전화번호는 보내지 않습니다. 원하지 않으면 거부를 누르세요. 거부해도 이용에 영향이 없습니다.`;
/** 시행일 전 동의 칸 첫 줄: 지금 항목에 더해, 시행일부터 이 동의가 「선택 동의」로 읽혀 붙는 해시값까지 알리고 받는다. */
export const metaOptInMeasurementLabel = `[선택] 위 항목의 광고 측정 수집·이용에 동의(${META_DEFAULT_FROM_SHORT_KO}부터는 로그인한 채 동의한 회원의 이메일·휴대폰 번호 해시값도 함께 — 「선택 동의」)`;

// ── ads-01(MAIN-01 §12, 덕짱님 결정 2026-12-10): X 픽셀 · 무료 이벤트(Meta·X) · 광고 클릭 식별자 — 세 가지를 같은 때 함께 켠다. ──
// 받는 자(X)와 보내는 항목이 늘어 처리방침 16번 「이용자에게 불리한 변경은 30일 전부터 서비스 화면에 알림」 대상으로 본다.
// 공지 시작 = 이 판의 운영 배포일, 시행 = 그날 + 31일 0시(KST).
// ads-01.1(§12 끝 줄 수정): 기존 이용자(공지 전 방문·가입 기록이 있는 브라우저)는 시행일부터, 신규 이용자(공지 뒤 처음 온 브라우저)는 공지일부터 — 판정은 analytics/adCohort 한 함수.
//   공지일 전에는 아무에게도 보내지 않는다(픽셀 창에 X 코드 없음·무료 이벤트 없음·클릭 식별자 저장 없음).
// 켜진 뒤 규칙은 Meta와 같다: 거부 = 모두 안 보냄, 기록 없음 = 보냄, 동의 = 보냄. 이메일·휴대폰 번호 해시값은 Meta 선택 동의 회원만 그대로 — X에는 보내지 않는다.
// ★ 배포가 밀리면 아래 두 줄만 고친다(AD_NOTICE_FROM = 운영 배포일 KST, AD_CHANGE_FROM = 그날 + 31일 0시 KST). 카드·광고 설정 창·처리방침·서버가 모두 이 두 값을 읽는다(시험이 +31일을 대조).
export const AD_NOTICE_FROM = "2026-12-12";
export const AD_CHANGE_FROM = "2027-01-12T00:00:00+09:00";
/** 시행 여부는 서버 시계로만 정한다(GET /api/analytics/meta 응답 ad, 픽셀 창 X 코드, 서버 전송 fbc). 공지일~시행일 전 신규 이용자는 analytics/adCohort adOnFor. */
export const adChangeOn = (now = Date.now(), from: string = AD_CHANGE_FROM) => now >= Date.parse(from);
const AD = kstDay(AD_CHANGE_FROM), AD_UNTIL = kstDay(AD_CHANGE_FROM, -1), AD_NOTICE = kstDay(`${AD_NOTICE_FROM}T00:00:00+09:00`);
/** 「2027년 1월 12일」·「1월 12일(화)」·「2027년 1월 12일(화)」·「2027년 1월 11일」·「2026년 12월 12일」. */
export const AD_CHANGE_FROM_KO = AD.full, AD_CHANGE_FROM_SHORT_KO = AD.short, AD_CHANGE_FROM_DAY_KO = `${AD.full}(${AD.week})`, AD_UNTIL_KO = AD_UNTIL.full, AD_NOTICE_FROM_KO = AD_NOTICE.full;

/** X 픽셀 기본 코드 twq('config', X_PIXEL_ID) — 페이지 주소가 X로 가지 않게 루트 레이아웃이 아니라 Meta와 같은 격리 창(/api/analytics/meta/pixel)에서만 연다. */
export const X_PIXEL_ID = "ri334";
export type XEventKey = "start" | "core" | "share" | "purchase";
/**
 * X 이벤트 ID(덕짱님이 X 이벤트 관리자에서 만듦, 2026-12-10 — ~/Desktop/gyeol-review/ads-01/X-EVENTS.md, 4개 모두 「코드로 정의」). 꼴 tw-ri334-xxxxx.
 * 비어 있거나 꼴이 틀리면 그 이벤트만 X로 보내지 않는다(기본 코드의 방문은 그대로).
 * 결제(purchase)는 서버가 확인한 사실(픽셀 거울 mirrorFacts, purchase_ id)만, 금액·통화만 붙인다.
 * FreeCoreDone은 X 이벤트 관리자에 Lead 유형이 없어 「Sign up(가입)」 유형으로 만들었다 — X 보고서의 「가입」은 실제 회원가입이 아니다(이름으로 구분).
 */
export const X_EVENT_IDS: Readonly<Record<XEventKey, string>> = { start: "tw-ri334-rmvfn", core: "tw-ri334-rmvfx", share: "tw-ri334-rmvfr", purchase: "tw-ri334-rmvfu" };
export const xEventId = (id: unknown): string | null => typeof id === "string" && new RegExp(`^tw-${X_PIXEL_ID}-[a-z0-9]{3,10}$`).test(id) ? id : null;
/** 무료(심리·성향 테스트) 광고 이벤트 — Meta 사용자 지정 이벤트 이름(값 없음). 이름은 결과가 드러나지 않게 중립(시작·필수 완료·공유). */
export const FREE_AD_EVENTS = ["FreeStart", "FreeCoreDone", "FreeShare"] as const;
export type FreeAdEvent = typeof FREE_AD_EVENTS[number];
/** 퍼널 단계 이름표 → 무료 이벤트. ads-01은 이 이름표(문자열)만 안다 — 단계 목록 FUNNEL_STEPS는 mirror-01이 고친다. 이름표에 없는 단계는 무시. */
export const FREE_AD_STEP_EVENTS: Readonly<Record<string, FreeAdEvent>> = { m_q_first: "FreeStart", m_q_core: "FreeCoreDone", m_share_first: "FreeShare" };
export const freeAdEvent = (step: unknown): FreeAdEvent | null => typeof step === "string" && Object.prototype.hasOwnProperty.call(FREE_AD_STEP_EVENTS, step) ? FREE_AD_STEP_EVENTS[step] : null;
/** 픽셀 창 이벤트 → X 이벤트 ID 칸. 여기 없는 이벤트(방문·상품 조회·결제 시작·가입 완료)는 X로 보내지 않는다(방문은 기본 코드가 센다). */
export const X_EVENT_OF: Readonly<Record<FreeAdEvent | "Purchase", XEventKey>> = { FreeStart: "start", FreeCoreDone: "core", FreeShare: "share", Purchase: "purchase" };

/**
 * X 제공·국외 이전 안내(ads-01.1). 이전받는 자·국가·연락처·목적·보유 기간은 덕짱님이 2026-12-10 16:20경(KST) Chrome에서 직접 연 원문 기준이다
 * (~/Desktop/gyeol-review/ads-01/X-PRIVACY-CHECK.md, 캡처 captures-x/P01~P17 — docs/v5/final4/legal-review.md 「ads-01」):
 *  - X 개인정보처리방침(https://x.com/ko/privacy · /en/privacy, 효력 발생일 2026-01-15) 10절: EU·EFTA·영국 밖(한국 포함) 이용자의 데이터 컨트롤러 X Corp.,
 *    주소 「X Corp., Attn: Privacy Policy Inquiry, 800 W Cesar Chavez St., Austin, TX 78701」, 문의 양식 https://help.x.com/forms/privacy.
 *    4절: 광고·비즈니스 파트너가 공유한 정보·광고 조회·상호작용 정보 최대 12개월, 쿠키 최대 13개월. 6.2절: 전 세계 여러 국가로 전송(국가 목록 없음).
 *  - X 한국 광고 약관(https://legal.x.com/ads-terms/korea.html, 영문 우선 — 영문 2026-08-14·국문 2025-04-25): 계약 상대 X Asia Pacific Internet Pte. Ltd.(싱가포르).
 *    목적(쓰임 네 가지 — 전환 측정·보고, 맞춤 오디언스, 광고 타게팅·게재 최적화, X 제품 개발)은 2026-12-10 설계 창이 같은 약관 원문에서 확인했다(ads-01.2, 캡처 생략).
 *  두 문서가 맡는 회사를 다르게 적어 둘 다 적는다(받는 쪽을 넓게 알리는 쪽이 안전). 「확인 안 됨」(국내대리인·픽셀 데이터만의 기간·나라 목록)은 쓰지 않는다.
 * 이전 방법(브라우저가 격리 창의 X 픽셀로 X 서버에 HTTPS 직접 전송, 결리포트 서버는 X에 보내지 않음)은 이 코드의 실제 동작이다.
 */
export const xTransferNotice = "이전받는 자: X Corp.(미국 — X 개인정보처리방침에서 한국 이용자 정보를 책임지는 회사), X Asia Pacific Internet Pte. Ltd.(싱가포르 — X 한국 광고 약관의 계약 상대) / 국가: 미국·싱가포르, 그리고 X가 데이터를 처리하는 그 밖의 국가 / 연락처: X Corp., Attn: Privacy Policy Inquiry, 800 W Cesar Chavez St., Austin, TX 78701 및 X 개인정보 문의 양식(https://help.x.com/forms/privacy). 위 표의 X로 보내는 항목은 이벤트가 생길 때마다 이용자의 브라우저가 X 픽셀(사이트 화면·주소·로그인 정보를 읽을 수 없는 격리된 창)로 X 서버에 HTTPS로 직접 보냅니다(결리포트 서버는 X에 보내지 않습니다). 목적: X 한국 광고 약관에 적힌 쓰임 — 전환 측정·보고, 맞춤 오디언스, 광고 타게팅·게재 최적화, X 제품 개발. X 보유 기간: X 개인정보처리방침에 따름 — 광고주가 보낸 정보·광고 상호작용 최대 12개월, 쿠키 최대 13개월. 결리포트는 X로 보내는 정보를 따로 저장하지 않고, 광고 클릭 식별자(twclid)는 이용자 브라우저의 쿠키에 7일 둡니다. 사이트의 「광고 설정」에서 언제든 거부할 수 있으며(거부하면 Meta·X 모두 보내지 않고 광고 클릭 식별자도 바로 지웁니다) 서비스 이용상 불이익은 없습니다. 이미 X로 이전된 정보의 처리·삭제 요청과 X의 맞춤형 광고 설정은 X 개인정보처리방침의 창구에서도 할 수 있습니다.";
/** X 받는 자(표 칸). */
export const X_RECIPIENTS_KO = "X Corp.(미국)·X Asia Pacific Internet Pte. Ltd.(싱가포르)";
/** AD_CHANGE_FROM부터의 기본 안내(광고 설정 창·처리방침 13번 「…부터」 판). 그 전에는 metaTrackingNotice 그대로. */
export const adTrackingNotice = "결리포트는 광고 성과를 재려고 행태정보를 Meta와 X에 보냅니다: 방문·상품 조회·결제 시작·유료 결제 여부와 발생 시각, 심리·성향 테스트 시작·필수 완료·공유 여부와 시각, 무작위 전환 식별자, 상품 분류·결제금액, 광고 클릭 식별자(광고를 눌러 들어온 주소의 fbclid·twclid 값, 브라우저 7일 보관), 보낼 때 함께 전달되는 IP 주소·브라우저 정보. X에는 이 가운데 방문·테스트·유료 결제 여부와 결제금액, 광고 클릭 식별자(twclid), IP 주소·브라우저 정보만 갑니다. Meta 픽셀·X 픽셀은 각 회사의 쿠키 등 온라인 식별자를 받을 수 있습니다. 이름·이메일·전화번호·생년월일·MBTI 값·사주·계정 ID·공유 토큰·방문한 페이지 주소와 심리·성향 테스트의 답·결과·애착 이름은 보내지 않습니다. 원하지 않으면 개인정보처리방침 맨 위 「광고 설정」에서 거부할 수 있습니다. 거부하면 그 브라우저에서는 Meta·X 모두 보내지 않고, 로그인한 채 거부하면 그 계정으로 로그인한 다른 브라우저와 그 계정의 결제도 보내지 않습니다. 거부해도 가입·무료 이용권·결제·리포트 이용에 영향이 없습니다.";
/** 이메일·휴대폰 번호 해시값(선택 동의)은 Meta에만 — 광고 설정 창이 선택 동의 안내 옆에 붙인다. */
export const adPiiNote = "이메일·휴대폰 번호 해시값은 Meta에만 보내고 X에는 보내지 않습니다.";
/** 처리방침 13번 표(AD_CHANGE_FROM부터): Meta 표(metaBehaviorRows)에 X·무료 이벤트·광고 클릭 식별자를 더한 판. */
export const adBehaviorRows = [
  ["보내는 행태정보", "Meta: 방문(PageView)·상품 조회(ViewContent)·결제 시작(InitiateCheckout)·유료 결제(Purchase) 여부와 발생 시각, 무작위 전환 식별자, 상품 분류·결제금액, 보낼 때 함께 전달되는 IP 주소·브라우저 정보, Meta 픽셀이 받는 Meta 쿠키 등 온라인 식별자. X: 방문 여부, 유료 결제 여부와 결제금액·통화, 발생 시각, 보낼 때 함께 전달되는 IP 주소·브라우저 정보, X 픽셀이 받는 X 쿠키 등 온라인 식별자. Meta·X 모두: 심리·성향 테스트 시작·필수 완료·공유 여부와 시각, 광고 클릭 식별자(광고를 눌러 들어온 주소의 fbclid는 Meta에, twclid는 X에 — 브라우저 7일 보관)"],
  ["보내지 않는 정보", "이름·이메일·전화번호·생년월일·MBTI 값·사주·계정 ID·공유 토큰·방문한 페이지 주소, 심리·성향 테스트의 답·결과·애착 이름(선택 동의한 회원의 이메일·휴대폰 번호 해시값은 아래 「선택 동의」 — Meta에만)"],
  ["수집 방법", "사이트에 넣은 Meta 픽셀·X 픽셀(사이트 화면·주소·로그인 정보를 읽을 수 없는 격리된 창 하나)과 Meta 서버 전송(Meta 전환 API). X에는 서버 전송을 하지 않습니다. 광고 클릭 식별자는 처음 들어온 주소에서 값만 읽어 이 사이트의 쿠키에 7일 둡니다."],
  ["목적", "광고 성과 측정(어떤 광고가 방문·테스트·결제로 이어졌는지), 광고 게재·최적화. Meta와 X는 이 정보를 광고 측정·맞춤형 광고·서비스 개선에도 이용할 수 있습니다."],
  ["받는 자", `Meta Platforms, Inc.(미국), ${X_RECIPIENTS_KO} — 아래 이전 안내`],
  ["거부 방법", `${metaBehaviorRows[5][1]} 거부하면 Meta와 X 모두에 보내지 않고, 저장해 둔 광고 클릭 식별자도 바로 지웁니다.`],
  ["선택 동의", `${metaBehaviorRows[6][1]} X에는 보내지 않습니다.`],
] as const;
/** 기존 이용자의 뜻(처리방침 13·16번·변경 이력·광고 설정 창이 같은 문장). 판정은 analytics/adCohort. */
export const adExistingUserKo = `새 방침 게시(${AD_NOTICE_FROM_KO}) 전에 이 사이트를 방문했거나 가입한 적이 있는 이용자 — 이 브라우저에 게시 전 광고 안내·광고 설정(동의·거부) 기록이 있거나, 게시 전에 가입한 계정으로 로그인한 경우`;
/** 적용 대상(ads-01.1): 새 방침 게시 뒤 처음 이용하는 분은 게시일부터, 그 전부터 이용하던 분은 시행일부터. */
export const adApplyKo = `새 방침 게시 뒤 처음 이용하는 분에게는 게시일(${AD_NOTICE_FROM_KO})부터, 그 전부터 이용하던 분(${adExistingUserKo})에게는 시행일(${AD_CHANGE_FROM_KO})부터 적용합니다.`;
/** 공지(처리방침 16번 「서비스 화면에 알림」): 광고 설정 창(시행 전 기존 이용자)과 처리방침 13번이 같은 표를 쓴다. */
export const adChangeRows = [
  ["시행일", `${AD_CHANGE_FROM_DAY_KO} 0시(한국 시간)부터. ${AD_NOTICE_FROM_KO}부터 미리 알립니다.`],
  ["적용 대상", adApplyKo],
  ["바뀌는 점", `그 전부터 이용하던 분에게는 ${AD_UNTIL_KO}까지 Meta에만 보냅니다. ${AD_CHANGE_FROM_SHORT_KO}부터는 X에도 보내고, 심리·성향 테스트 시작·필수 완료·공유 여부와 광고 클릭 식별자를 더해 보냅니다. 거부하지 않으면 보내는 방식과 「광고 설정」의 거부 방법은 그대로이고, 이메일·휴대폰 번호 해시값은 그 뒤에도 선택 동의한 회원만 Meta에만 보냅니다.`],
  ["더하는 항목", "심리·성향 테스트 시작·필수 완료·공유 여부와 시각(Meta·X), 광고 클릭 식별자(광고를 눌러 들어온 주소의 fbclid는 Meta에, twclid는 X에 — 브라우저 7일 보관), X 픽셀로 X에 가는 방문·유료 결제 여부와 결제금액·통화, IP 주소·브라우저 정보, X 쿠키 등 온라인 식별자"],
  ["보내지 않는 정보", adBehaviorRows[1][1]],
  ["받는 자", `${X_RECIPIENTS_KO}를 더합니다(Meta Platforms, Inc.(미국)는 그대로) — 아래 X 이전 안내`],
  ["거부 방법", `${adBehaviorRows[5][1]} 지금 거부해 두면 ${AD_CHANGE_FROM_SHORT_KO} 뒤에도 Meta·X 모두 보내지 않습니다.`],
] as const;
/** 안내 카드 — 기존 이용자 판(지금 안내 + 이 한 줄). 날짜를 박아 시행일 앞뒤 모두 맞다. 기록 없음 + 동의한 기존 이용자에게 한 번(30일 공지). */
export const adCardNotice = `${AD_CHANGE_FROM_DAY_KO}부터는 X에도 보내고, 심리·성향 테스트 시작·완료·공유 여부와 광고 클릭 식별자(브라우저 7일 보관)를 더해 보냅니다.`;
/** 안내 카드 — 신규 이용자 판(공지일 뒤 처음 온 브라우저): 지금 보내는 곳(Meta · X)과 항목. */
export const adNewCardNotice = "광고 성과를 재려고 방문·상품 조회·결제 여부, 심리·성향 테스트 시작·완료·공유 여부 같은 행동 정보와 광고 클릭 식별자(브라우저 7일 보관)를 Meta와 X에 보냅니다. 이름·이메일·전화번호는 보내지 않습니다. 원하지 않으면 거부를 누르세요. 거부해도 이용에 영향이 없고, 개인정보처리방침 맨 위 ‘광고 설정’에서 언제든 바꿀 수 있습니다.";

export const metaLocalReview = (url: URL) => process.env.NODE_ENV === "development" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
export const metaCookieName = (local: boolean) => local ? "gyeol-local-meta-consent" : META_CONSENT_COOKIE;
// Footer "광고 설정" link ↔ consent panel. 시행일 뒤 안내 카드는 안내 판마다 한 번(기본 허용으로 바뀌어 이미 카드를 본 사람도 새 안내를 한 번 본다).
// 시행일 전 카드는 정할 때(동의·거부)까지 방문마다 — 닫으면 그 방문(브라우저 세션) 동안만 숨긴다(결정 보류, 거부로 저장 안 함).
export const META_SETTINGS_EVENT = "gyeol:meta-settings";
export const META_AVAILABLE_EVENT = "gyeol:meta-available";
/**
 * W3 P2: 생성 대기 화면에서는 광고 측정 카드를 숨긴다(본 것으로 치지 않고, 대기 화면을 떠나면 보인다). 대기 화면이 떠 있는 동안 html에 표시를 남긴다.
 * holdMetaCard()는 표시를 걸고 푸는 함수를 돌려준다(useEffect 정리 함수로 쓴다).
 */
export const META_CARD_HOLD_EVENT = "gyeol:meta-card-hold";
export const metaCardHeld = () => typeof document !== "undefined" && document.documentElement?.dataset?.metaCardHold === "1";
export function holdMetaCard(): () => void {
  if (typeof document === "undefined" || !document.documentElement?.dataset) return () => undefined;
  const root = document.documentElement, notify = () => { try { window.dispatchEvent(new Event(META_CARD_HOLD_EVENT)); } catch { /* 이벤트를 못 보내면 다음 확인 때 반영 */ } };
  root.dataset.metaCardHold = "1"; notify();
  return () => { delete root.dataset.metaCardHold; notify(); };
}
// ads-01: X 추가 공지(AD_NOTICE_FROM)로 판을 올려, 안내를 이미 본 사람도 한 번 더 본다. 동의 판(META_CONSENT_VERSION)은 그대로 — 올리면 기존 동의·거부 기록이 풀린다.
// ads-01.1: 예전 판(notice-20261109-optout 등)의 카드 기록은 「기존 이용자」 증거다(analytics/adCohort OLD_NOTICE_VERSIONS).
export const META_NOTICE_VERSION = "notice-20261212-x";
export const META_CARD_SEEN_KEY = `gyeol-meta-card-seen:${META_NOTICE_VERSION}`;
export const META_CARD_LATER_KEY = "gyeol-meta-card-later";

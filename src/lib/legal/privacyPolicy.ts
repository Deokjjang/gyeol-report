/**
 * 개인정보처리방침 원문(v5 최종3). 화면 두 곳(/privacy 예전 문서 화면, 책 화면의 정책 문서)이 이 sections를 그대로 그린다.
 * 항목·위탁·국외 이전·보관 기간은 코드에서 실제로 쓰는 것만 적는다(추출 표: docs/v5/final3/legal-ops-report.md).
 * 문구를 바꾸면 CHECKOUT_POLICY_VERSIONS.privacy를 올린다(회원 재동의). 예외: 운영 Q(2026-11-07)·광고 측정 기본 허용(결정 A, 2026-11-09) 개정은 덕짱님 결정으로 문서 개정 공지만(동의 버전 그대로, policyVersions.ts).
 * Meta 광고 측정 문구는 analytics/metaConsent 한 곳에서 고친다(광고 설정 창과 13번이 같은 문장).
 * ads-01(X 픽셀·무료 이벤트·광고 클릭 식별자): AD_NOTICE_FROM부터 공지, AD_CHANGE_FROM 시행 — 13번에 「…부터」 판을 날짜를 박아 함께 싣는다(consent-01과 같은 방식). 동의 버전 그대로.
 */
import { GYEOL_BUSINESS_INFO as business } from "./businessInfo";
import { POLICY_EFFECTIVE_DATES_KO, POLICY_HISTORY } from "./policyVersions";
import { META_DEFAULT_FROM_KO, META_NOTICE_FROM_KO, META_OPTIN_UNTIL_KO, metaBehaviorRows, metaChangeRows, metaOptInNotice, metaOptInTransferNotice, metaTrackingNotice, metaTransferNotice,
  AD_CHANGE_FROM_KO, AD_NOTICE_FROM_KO, AD_UNTIL_KO, adApplyKo, adBehaviorRows, adChangeRows, adTrackingNotice, xTransferNotice } from "../analytics/metaConsent";
import { META_OPTOUT_POLICY_EFFECTIVE_DATE_KO } from "./policyVersions";

export type PolicyTable = { readonly captionKo: string; readonly head: readonly string[]; readonly rows: readonly (readonly string[])[] };
export type PolicyBlock =
  | { readonly kind: "p"; readonly text: string }
  | { readonly kind: "ul"; readonly items: readonly string[] }
  | { readonly kind: "table"; readonly table: PolicyTable };
export type PolicySection = { readonly titleKo: string; readonly blocks: readonly PolicyBlock[] };
const p = (text: string): PolicyBlock => ({ kind: "p", text });
const ul = (...items: string[]): PolicyBlock => ({ kind: "ul", items });
const table = (captionKo: string, head: readonly string[], rows: readonly (readonly string[])[]): PolicyBlock => ({ kind: "table", table: { captionKo, head, rows } });
/** 문서 한 편의 모든 글(시험·검사용): 문단·목록·표 칸. */
export const policyText = (sections: readonly PolicySection[]) => sections.flatMap(s => [s.titleKo, ...s.blocks.flatMap(b => b.kind === "p" ? [b.text] : b.kind === "ul" ? b.items : [b.table.captionKo, ...b.table.head, ...b.table.rows.flat()])]);

export const privacyPolicyProcessingScopeKo =
  `${business.businessName}(이하 "회사")는 결리포트 서비스를 운영하면서 아래 목적에 필요한 범위에서만 개인정보를 처리하고, 개인정보 보호법 등 관련 법령을 지킵니다.`;

/** 1. 처리 목적 */
export const privacyPolicyPurposeItems = [
  "회원 가입·로그인과 회원 식별",
  "리포트(책) 만들기와 열람 제공",
  "결제 처리, 주문 확인, 영수증 안내",
  "이용권 관리(증정·사용·선물·만료)",
  "환불·재생성 요청과 고객 문의 처리",
  "서비스 공지와 긴급 안내(제작 지연, 장애, 정책 변경 등 꼭 알려야 하는 안내)",
  "같은 사람의 이전 리포트 참조(같은 계정에서 이름·생년월일·출생시간이 같은 사람의 이전 리포트와 표현이 겹치지 않게 하기)",
  "혜택 알림 보내기(새 책·이벤트·할인 소식, 따로 동의한 회원만)",
  "광고 성과 측정(아래 13번, 「광고 설정」에서 거부할 수 있음)",
  "「남이 본 나」 제공(공개 링크로 친구 답 받기, 내 답과 친구 답을 모아 결과지·기록·공유 카드 보여 주기, 공유 카드에 고른 사진(선택)을 카드와 친구 첫 화면에 보여 주고 올릴 때 검사하기, 같은 브라우저에서 이어 답하기·다시 하기, 로그인 전 답 임시 보관과 로그인 뒤 계정에 붙이기)",
  "「남이 본 나」 질문 고치기(질문별 답 분포 같은 통계를 개인을 알아볼 수 없게 모아 봄)",
  "부정 이용 방지, 서비스 안정성 확보, 법령에 따른 기록 보존",
] as const;

/** 2. 처리 항목(수집 경로별). */
export const privacyPolicyCollectionRows = [
  ["카카오 로그인", "카카오 회원 식별자(로그인 식별자), 이메일(필수 동의), 닉네임, 이메일 확인 여부, 카카오톡 채널(결리포트) 추가 상태(선택 동의)"],
  ["Google 로그인", "Google 계정 식별자(로그인 식별자), 이메일, 이름, 이메일 확인 여부"],
  ["가입 정보 입력", "이름(필수), 이메일(필수), 휴대폰 번호(선택), 혜택 알림 동의 여부와 동의·철회 일시(선택)"],
  ["약관 동의", "동의한 문서와 버전, 동의 일시"],
  ["리포트 입력", "이름 또는 닉네임, 생년월일, 출생시간(모르면 입력하지 않음), 성별, MBTI(선택), 현재 하는 일(직업 상태·하는 일, 선택), 연애 상태(선택), 관심 분야(선택), 세운 리포트의 「이루고 싶은 것이나 요즘 고민」(선택, 200자 이내 — 리포트를 쓰는 자료로만 쓰며 다른 입력값과 같은 기간 보관·삭제)"],
  ["궁합 리포트 입력", "관계 종류, 상대방의 이름 또는 닉네임·생년월일·출생시간·성별·MBTI"],
  ["이용권·선물", "이용권 증정·사용·만료 기록(장수, 증정 사유, 만든 상품과 책), 선물을 보낸·받은 계정, 선물 링크(원문 대신 암호화한 값), 받은 일시, 가입 이용권을 받은 로그인 계정의 되돌릴 수 없게 바꾼 값(로그인 제공자와 회원번호로 만든 해시 — 같은 사람에게 두 번 주지 않기 위해, 원래 값·이메일은 남기지 않음)"],
  ["결제", "주문코드·주문번호, 상품, 결제 금액, 결제 승인·취소·환불 기록, 결제 키, 영수증 주소, 구매자 이름·이메일·휴대폰 번호(선택), 결제 전 동의 기록(동의 항목·문서 버전·일시, 만 14세 이상·미성년 여부)"],
  ["문의·요청", "요청 종류(책이 안 나오거나 안 열림, 두 번 결제), 접수할 때의 기기·브라우저 종류(예: 아이폰 사파리), 처리 방법과 처리 기록"],
  ["「남이 본 나」 가입·프로필", "이름(닉네임), 아이디와 예전 아이디, 아이디를 바꾼 시각, MBTI(선택), 만 14세 이상 확인 일시, 답 받기 켜짐 여부, 공유 카드 한 줄(선택, 테스트마다)과 친구 수 표시 여부, 결과지 번호(무작위로 만든 값), 화면 표시용 값(계정 번호에서 되돌릴 수 없게 만든 값)"],
  ["「남이 본 나」 공유 카드 사진(선택)", "회원이 고른 사진(폰에서 긴 변 1600px JPEG로 줄인 것 — 촬영 정보(EXIF)·위치 정보는 줄이면서 빠짐), 테스트마다 고른 쪽(표지·내 사진)과 맞춘 자리, 사진 검사 결과(통과·검사 전), 올린 시각, 운영자가 표지로 바꿨다는 표시"],
  ["「남이 본 나」 내 답", "기본 질문 60개, 더 답하는 질문 25개, 「나만 아는 나」 질문 15개의 답과 답한 시각, 다시 하기 이력(이전 답 포함), 나를 나타내는 단어 3개, 결과지와 그때 계산한 결과 기록, 기록 링크 값(회원이 기록을 처음 열 때 무작위로 만든 값)"],
  ["「남이 본 나」 로그인 전 답", "로그인하기 전에 답한 기본 질문 60개, 더 답하는 질문 25개, 「나만 아는 나」 질문 15개의 답과 답한 시각, 나를 나타내는 단어 3개, 질문 순서 값·화면 표시용 값(무작위로 만든 값), 처음·마지막으로 답한 시각, 그 브라우저의 식별값(되돌릴 수 없게 바꾼 값). 이름·연락처·계정 정보는 받지 않음"],
  ["「남이 본 나」 친구 답(공개 링크로 답한 사람)", "친밀도(아는 사이·친구·가까운 사이 중 하나), 친구 묶음에 낸 질문 목록, 질문 답(네 칸 중 하나)과 답한 시각, 고른 단어 3개(선택), 질문·단어 순서 값(회원과 브라우저 식별값에서 만든 값), 끝낸 횟수와 시작·끝낸 시각, 브라우저 식별값(되돌릴 수 없게 바꾼 값), 로그인한 채 답했다면 그 계정과의 연결, 너무 빠른 답이라 무효로 한 기록. 친구의 이름·연락처는 받지 않음"],
  ["「남이 본 나」 기기·남용 방지", "로그인한 채 쓴 브라우저의 식별값(되돌릴 수 없게 바꾼 값)과 처음·마지막으로 쓴 시각, 앱 안 브라우저에서 기본 브라우저로 넘어갈 때 쓰는 일회용 값(되돌릴 수 없게 바꾼 값)과 요청한 IP 주소를 서버 비밀값으로 바꾼 값, 요청 수를 세는 값(IP 주소·브라우저 식별값 등을 서버 비밀값으로 되돌릴 수 없게 바꾼 값)과 시간대별 횟수. IP 주소 원래 값은 저장하지 않음"],
  ["자동 수집", "최근 로그인 일시, 리포트 생성·열람 기록, 쿠키·브라우저 저장소 값(아래 10번), 서비스 이용 중 서버가 받는 접속 정보(IP 주소, 브라우저 정보, 요청 주소), 광고 성과 측정용 행태정보(아래 13번)"],
] as const;
/** 화면 요약·시험용: 항목 열만. */
export const privacyPolicyCollectionItems = privacyPolicyCollectionRows.map(([, items]) => items);

export const privacyPolicyPaymentNoticeKo =
  "결제는 결제대행사 토스페이먼츠의 결제창에서 토스페이(주식회사 비바리퍼블리카) 또는 카카오페이(주식회사 카카오페이)로 합니다. 결제수단 정보는 이 회사들이 처리하며, 회사는 결제수단 상세 정보를 저장하지 않습니다.";
export const privacyPolicyPartnerConsentKo =
  "궁합 상대·선물을 받을 사람의 정보는 그 사람에게 동의를 받은 뒤 입력해 주세요. 회사는 입력한 상대 정보를 리포트를 만들고 보여 주는 데만 씁니다.";
export const privacyPolicySensitiveInfoLimitKo =
  "회사는 건강정보, 질병정보, 정신질환 정보, 정치적 견해, 종교, 성생활 정보, 범죄경력 등 민감정보 입력을 요구하지 않습니다. 문의 과정이나 세운 리포트의 「이루고 싶은 것이나 요즘 고민」 칸에 건강·금융처럼 민감한 내용은 적지 않아도 됩니다.";
export const privacyPolicyNoResidentRegistrationNumberKo = "회사는 주민등록번호를 수집하지 않습니다.";

/** 3. 보유 기간. 리포트 열람은 버전별(v5 이전 90일 / v5부터 탈퇴·삭제 요청·서비스 종료 시까지). */
export const privacyPolicyRetentionRows = [
  ["회원 정보(로그인 식별자, 이름, 이메일, 휴대폰 번호, 카카오톡 채널 추가 상태, 혜택 알림 동의 여부)", "회원 탈퇴 시까지(탈퇴하면 바로 삭제)"],
  ["리포트와 리포트 입력정보 — v5부터 발행한 리포트", "회원 탈퇴, 삭제 요청, 서비스 종료 시까지"],
  ["리포트와 리포트 입력정보 — v5 이전에 발행한 리포트", "처음 발행일로부터 90일"],
  ["결제 후 아직 발행되지 않은 리포트 입력정보", "결제일로부터 90일(그 안에 발행되면 위 리포트 기준)"],
  ["리포트를 만드는 동안 저장하는 AI 작성 원문(다시 시도할 때 같은 글을 쓰기 위한 작업용 사본)", "리포트 발행 완료 30일 뒤 자동 삭제(발행하지 못한 주문은 처리가 끝난 날부터 30일 뒤). 발행된 리포트의 작성 기록에 함께 저장된 원문은 그 리포트의 보유 기간(위 리포트 행)과 같습니다."],
  ["이용권·선물 기록", "회원 탈퇴 시까지. 탈퇴 뒤에는 계정 정보와 분리해 부정 취득 확인과 분쟁 대비를 위해 5년"],
  ["계약 또는 청약철회 등에 관한 기록", "5년(전자상거래 등에서의 소비자보호에 관한 법률)"],
  ["대금 결제 및 재화 등의 공급에 관한 기록", "5년(같은 법률)"],
  ["소비자의 불만 또는 분쟁 처리에 관한 기록(문의·환불·재생성 요청)", "3년(같은 법률)"],
  ["로그인 기록", "3개월(통신비밀보호법)"],
  ["혜택 알림 동의·철회 일시 기록", "동의 철회 또는 탈퇴 후 3년(동의 사실 확인과 분쟁 대비)"],
  ["「남이 본 나」 프로필, 내 답(다시 하기 이력 포함), 단어, 결과지와 계산 기록, 기록 링크, 공유 카드 설정(테스트마다 한 줄·고른 쪽·맞춘 자리), 내 링크로 받은 친구 답, 로그인한 기기 기록", "회원 탈퇴 시까지(탈퇴하면 바로 삭제, 아래 16번)"],
  ["「남이 본 나」 친구로 남긴 답(친밀도·단어·브라우저 식별값 포함)", "답을 받은 회원이 탈퇴할 때까지. 친구가 같은 브라우저에서 「다시 하기」를 누르면 그때 답과 단어를 지움(그 전에 결과에 반영하며 회원의 결과 기록에 함께 남은 사본은 답을 받은 회원이 탈퇴할 때 지움). 답한 친구가 회원이고 탈퇴하면 계정과의 연결만 끊고 익명으로 남음"],
  ["「남이 본 나」 공유 카드 사진", "새 사진으로 바꾸거나, 내리거나(×), 탈퇴하면 바로 삭제. 운영자가 표지로 바꾸면 그때 삭제. 이미 저장하거나 보낸 카드 그림(내 기기에 저장한 그림, 카카오톡 등으로 보낸 카드)은 회사가 지울 수 없어 남습니다"],
  ["「남이 본 나」 탈퇴한 회원의 아이디(글자만, 계정과 연결 없음)", "계속 보관(누구도 같은 아이디를 다시 쓰지 못하게)"],
  ["「남이 본 나」 로그인 전 답", "마지막으로 답한 때부터 7일. 7일 안에 로그인하면 그 계정의 내 답으로 옮기고(이미 측정을 끝낸 계정은 새 「다시 하기」로) 로그인 전 기록은 바로 지움. 로그인하지 않으면 7일이 지난 뒤로는 쓰지 않고 매일 한 번 정리할 때 지움(길어도 하루 안)"],
  ["「남이 본 나」 요청 수를 세는 값", "하루가 지나면 지움(매일 한 번 정리, 길어도 이틀 안)"],
  ["「남이 본 나」 기기 넘김 일회용 값", "3분. 쓰면 바로 지우고, 쓰지 않은 값은 기한이 지난 뒤 다음 넘김 요청 때나 매일 한 번 정리할 때 지움(길어도 하루 안)"],
] as const;
export const privacyPolicyServiceRetentionKo =
  "v5부터 발행한 리포트는 회원 탈퇴, 삭제 요청, 서비스 종료 전까지 계속 열람할 수 있습니다. v5 이전에 발행한 리포트는 처음 발행일로부터 90일 동안 열람할 수 있고, 그 뒤 리포트 원고와 입력정보를 지웁니다(법령에 따라 보관하는 주문·결제 기록은 아래 표의 기간 동안 따로 보관). v5 리포트는 결리포트 새 버전(v5)으로 발행한 리포트이며, 리포트별 열람 기한은 내 서재에서 확인할 수 있습니다.";
export const privacyPolicyLegalRetentionKo =
  "회원 탈퇴 뒤에도 법령에 따라 보관해야 하는 주문·결제·환불 기록은 다른 정보와 분리해 위 기간 동안만 보관합니다.";

/** 4. 파기 */
export const privacyPolicyDestructionItems = [
  "보유 기간이 끝나거나 처리 목적을 이루면 지체 없이 파기합니다. 전자 파일은 되살릴 수 없는 방법으로 지웁니다.",
  "법령에 따라 보관해야 하는 기록은 다른 정보와 분리해 보관하고, 보관 기간이 끝나면 파기합니다.",
  "v5 이전 리포트는 열람 기간(90일)이 끝나면 원고와 입력정보(주문할 때 적은 이름 또는 닉네임, 생년월일, 출생시간 등)를 자동으로 지웁니다. 이때 전자상거래법에 따라 주문번호·상품·결제 금액·결제 일시·처리 상태만 남겨 5년 동안 따로 보관하며, 이 기록은 서비스 화면에 보이지 않습니다. v5부터 발행한 리포트는 자동 삭제 대상이 아니며, 탈퇴·삭제 요청·서비스 종료 때 지웁니다.",
  "리포트를 만드는 동안 저장한 AI 작성 원문(작업용 사본)은 발행이 끝나고 30일 뒤, 발행하지 못한 주문은 처리가 끝나고 30일 뒤 자동으로 지웁니다. 발행된 리포트의 작성 기록에 함께 저장된 원문은 리포트를 지울 때 함께 지웁니다.",
  "회원 탈퇴 시: 계정·연락처·리포트 입력정보를 바로 지우고, 구매한 리포트는 열람이 끝납니다(되살릴 수 없음). 남은 이용권은 사라집니다. 카카오로 가입했다면 카카오 계정 연결을 끊습니다. 주문·결제 기록만 위 법정 기간 동안 분리 보관합니다.",
  "「남이 본 나」를 쓴 회원이 탈퇴할 때 지우는 것과 익명으로 남는 것은 아래 16번에 적었습니다.",
] as const;

/** 5·6. 제3자 제공·처리 위탁 */
export const privacyPolicyThirdPartyKo =
  `회사는 이용자의 개인정보를 이 방침에 적은 범위를 넘어 이용하거나 제3자에게 제공하지 않습니다. 다만 이용자가 따로 동의한 경우(아래 13번 광고 측정의 선택 동의 등)와 법령에 특별한 규정이 있는 경우는 예외입니다. 광고 성과 측정을 위해 Meta에(${AD_CHANGE_FROM_KO}부터는 X에도 — 새 방침 게시 뒤 처음 이용하는 분은 ${AD_NOTICE_FROM_KO}부터) 보내는 행태정보와 거부 방법은 아래 13번에 적었습니다.`;
export const privacyPolicyProcessorRows = [
  ["토스페이먼츠(주)", "결제 승인·취소·환불, 결제 내역 확인, 영수증", "국내"],
  ["Supabase", "회원·주문·리포트·이용권·「남이 본 나」 정보(공유 카드 사진 포함) 저장, 로그인 처리", "저장 위치 국내(서울), 운영사 국외(아래 7번)"],
  ["Anthropic", "리포트 입력정보와 계산된 명리 해석 근거로 리포트 문장 작성(AI)", "국외(아래 7번)"],
  ["Vercel Inc.", "웹 서비스 호스팅과 서버 실행", "국외(아래 7번)"],
  ["OpenAI", "「남이 본 나」 공유 카드 사진 검사(성적·폭력·잔인·자해 그림 걸러 내기)", "국외(아래 7번)"],
  ["Telegram Messenger Inc.", "운영자 주문 알림·문의 처리", "국외(아래 7번)"],
] as const;
export const privacyPolicyLoginProviderKo =
  "카카오·Google 로그인을 고르면 해당 회사에서 위 2번 항목을 받아 로그인에 씁니다. 카카오로 가입한 회원이 탈퇴하면 카카오에 회원 식별자를 보내 연결을 끊습니다. 공유 기능(카카오톡 공유)은 이용자가 누를 때만 책 제목·주소가 카카오로 전달됩니다. 「남이 본 나」 공유 카드를 카카오톡으로 보낼 때 「내 사진」 쪽이면 고른 사진(카드에 맞춘 자리의 가운데를 잘라 줄인 그림)이 카카오로 전송되어 카카오 정책에 따라 카카오 서버에 최대 100일 보관됩니다.";

/** 7. 국외 이전(업체별). 열: 이전받는 자·국가·연락처 / 항목 / 시기·방법 / 목적 / 보유 기간 / 거부 방법과 효과. */
export const privacyPolicyOverseasHead = ["이전받는 자 · 국가 · 연락처", "이전 항목", "이전 시기와 방법", "이용 목적", "보유·이용 기간", "거부 방법과 효과"] as const;
export const privacyPolicyOverseasRows = [
  ["Anthropic, PBC · 미국(문장 작성은 Anthropic이 운영하는 다른 지역 서버에서 처리될 수 있음) · 548 Market St, PMB 90375, San Francisco, CA 94104, USA · privacy@anthropic.com",
    "리포트 입력정보(이름 또는 닉네임, 생년월일·출생시간, 성별, MBTI, 현재 하는 일·연애 상태·관심 분야, 궁합 상대의 같은 항목), 계산된 명리 해석 근거, 같은 사람의 이전 리포트에서 겹치지 않게 할 표현",
    "리포트를 만들 때마다 암호화된 통신(HTTPS)으로 전송",
    "리포트 문장 작성(학습에 쓰지 않는 API)",
    "Anthropic 정책에 따라 받은 날부터 30일 이내 삭제(이용 정책 위반으로 판정된 내용은 최대 2년)",
    "이전을 원하지 않으면 리포트를 만들지 않으면 됩니다. 거부하면 리포트(책)를 만들 수 없습니다."],
  // W3 P2(30분 결론): 대체 작가(OpenAI)를 쓰지 않는다 — 처리 위탁·국외 이전 표에서 뺐다(30분 안에 못 만들면 자동 전액 환불·이용권 반환).
  ["Supabase Pte. Ltd. · 싱가포르(운영사). 데이터 저장 위치: 대한민국 서울(AWS 아시아 태평양 서울 리전, ap-northeast-2) · 65 Chulia Street #38-02/03, OCBC Centre, Singapore 049513 · privacy@supabase.com",
    "위 2번의 회원·주문·결제·리포트·이용권·문의·「남이 본 나」 정보",
    "서비스를 이용할 때마다 암호화된 통신(HTTPS)으로 저장·조회",
    "데이터 저장, 로그인 처리",
    "이 방침 3번의 보유 기간까지(위탁 계약이 끝나면 30일 안에 삭제)",
    "회원 가입·결제·리포트 저장에 꼭 필요해 거부하면 서비스를 이용할 수 없습니다."],
  ["Vercel Inc. · 미국(서버 실행 위치: 미국 워싱턴 D.C.) · 440 N Barranca Avenue #4133, Covina, CA 91723, USA · privacy@vercel.com",
    "서비스 이용 중 주고받는 정보(위 2번 항목 포함), 접속 정보(IP 주소, 브라우저 정보, 요청 주소)",
    "웹 페이지를 열거나 요청을 보낼 때마다 암호화된 통신(HTTPS)으로 전송",
    "웹 서비스 호스팅과 서버 실행",
    "요청을 처리하는 동안만 쓰며, 서버 실행 기록은 Vercel 요금제에 따라 최대 30일 보관 후 삭제",
    "웹 서비스 제공에 꼭 필요해 거부하면 서비스를 이용할 수 없습니다."],
  // MAIN-06: 「남이 본 나」 공유 카드 사진 검사(모더레이션 API — 올릴 때 한 번, 검사가 실패했으면 다시 열 때 한 번 더). 이전받는 자·연락처는 v5 배포 때 실은 OpenAI 행 그대로,
  //  보유 기간은 OpenAI API 공식 문서 「Your data」의 남용 감시 기록 상한(최대 30일, 학습에 쓰지 않음)으로 적는다.
  ["OpenAI, LLC · 미국 · dsar@openai.com",
    "「남이 본 나」 공유 카드에 고른 사진(긴 변 1600px로 줄인 JPEG)",
    "사진을 올릴 때 한 번(검사가 실패했으면 다음에 공유 창을 열 때 한 번 더) 암호화된 통신(HTTPS)으로 전송",
    "성적·폭력·잔인·자해 그림인지 검사(학습에 쓰지 않는 API)",
    "OpenAI 정책에 따라 남용 감시 기록으로 최대 30일 보관 후 삭제(법령상 더 오래 보관해야 하는 경우는 예외)",
    "이전을 원하지 않으면 공유 카드에 내 사진을 쓰지 않으면 됩니다(표지 카드는 그대로 쓸 수 있음). 거부하면 공유 카드에 내 사진을 쓸 수 없습니다."],
  // 운영 Q(2026-11-07 개정, 동의 버전 그대로): 운영자 주문 알림 봇. 이전받는 자·국가·연락처는 Telegram 공식 문서(2026-11-06 확인)만 옮긴다 —
  // https://telegram.org/privacy (1번 「Telegram Messenger Inc.」, 1.4 EEA 밖에 있음, 12번 문의 창구) · https://telegram.org/faq (개발팀 두바이, 여러 데이터센터).
  ["Telegram Messenger Inc. · 아랍에미리트(두바이, 개발팀 소재) 및 여러 나라의 데이터센터 · 텔레그램 앱 설정의 「Ask a Question」(Telegram 개인정보처리방침 12번)",
    "주문코드, 상품, 금액, 결제 시각, 결제수단, 기기 정보",
    "알림이 생길 때 텔레그램 봇 API(HTTPS)로 전송",
    "운영자 주문 알림·문의 처리",
    "처리 후 메시지 정리",
    "주문 처리에 쓰는 운영자 알림이라 따로 거부할 수 없습니다. 이전을 원하지 않으면 결제하지 않으면 됩니다."],
] as const;
export const privacyPolicyOverseasNoteKo =
  `회사는 위 업체와의 계약에서 개인정보 보호 의무를 정하고, 위탁 업무 외 이용을 금지합니다. 광고 성과 측정(Meta, ${AD_CHANGE_FROM_KO}부터 X도 — 새 방침 게시 뒤 처음 이용하는 분은 ${AD_NOTICE_FROM_KO}부터)으로 보내는 정보와 국외 이전(이전받는 자·국가·연락처·항목·시기와 방법·목적·보유 기간)·거부 방법은 아래 13번에 적었습니다(이메일·휴대폰 번호 해시값은 선택 동의한 경우에만, Meta에만).`;

/** 8. 권리 */
export const privacyPolicyUserRightsKo =
  "이용자(정보주체)는 언제든 자기 개인정보의 열람, 정정, 삭제, 처리정지, 동의 철회를 요청할 수 있습니다.";
export const privacyPolicyRightsItems = [
  "내 서재 → 계정 정보에서 혜택 알림을 끄거나 회원 탈퇴를 직접 할 수 있습니다.",
  `그 밖의 요청은 이메일(${business.privacyOfficerEmail}), 전화(${business.customerServicePhone}), 카카오톡 채널 채팅으로 해 주세요. 법정대리인이나 위임받은 사람도 위임장을 내고 요청할 수 있습니다.`,
  "회사는 요청을 받은 날부터 10일 안에 처리하고 결과를 알려 드립니다. 법령에 따라 열람·삭제를 할 수 없거나 미뤄야 하면 그 이유를 알려 드립니다.",
  "리포트 삭제 요청: 탈퇴하지 않고 지우고 싶은 리포트(로그인하지 않고 예전에 산 리포트 포함)는 위 창구로 주문코드 또는 리포트 주소를 알려 주시면 지웁니다.",
  "「남이 본 나」: 회원은 계정 화면에서 이름·아이디·MBTI를 고치고 「답 받기」를 끌 수 있습니다. 친구가 자기 답을 지우는 방법은 아래 16번에 적었습니다.",
] as const;

/** 9. 아동 */
export const privacyPolicyUnder14Ko = "만 14세 미만은 서비스를 이용할 수 없습니다.";
export const privacyPolicyMinorNoticeKo =
  "만 19세 미만 미성년자는 결제 시 법정대리인 동의가 필요하며, 동의 없는 계약은 본인 또는 법정대리인이 취소할 수 있습니다.";
export const privacyPolicyMirrorAgeKo =
  "「남이 본 나」는 가입 첫 화면에서 만 14세 이상임을 확인하고, 확인한 일시를 기록합니다. 친구의 나이 확인은 안내만 하고 기록하지 않습니다.";

/** 10. 자동 수집 장치 */
export const privacyPolicyCookieRows = [
  ["로그인 유지(Supabase 로그인 쿠키)", "로그인 상태 유지", "로그아웃하거나 로그인 기한이 끝날 때까지"],
  ["로그인 진행·돌아갈 주소", "소셜 로그인 확인과 로그인 뒤 원래 화면으로 돌아가기", "10분"],
  ["친구 초대·캠페인 연결", "초대·캠페인으로 들어온 경우 혜택 연결", "10분"],
  ["광고 설정 기록", `광고 성과 측정 동의·거부 기록, 광고 측정 안내를 봤는지, 새 방침 게시(${AD_NOTICE_FROM_KO}) 뒤 처음 온 브라우저인지(아래 13번 변경을 언제부터 적용할지 — 값은 안내 판·날짜뿐, 식별자 아님)`, "1년"],
  ["광고 클릭 식별자", `광고를 눌러 들어온 주소의 클릭 식별자(fbclid·twclid 값만)를 광고 성과 측정에 쓰기(새 방침 게시 뒤 처음 온 브라우저는 ${AD_NOTICE_FROM_KO}부터, 그 전부터 이용하던 브라우저는 ${AD_CHANGE_FROM_KO}부터. 「광고 설정」에서 거부하지 않은 브라우저만 — 거부하면 바로 지움)`, "7일"],
  ["로그인 완료 표시", "방문 통계에서 로그인 완료를 한 번 세기(값은 「member」뿐, 식별자 아님)", "2분(읽으면 바로 지움)"],
  ["운영자 시험 표시", "운영자(관리자) 계정으로 로그인한 브라우저를 방문 통계·광고 측정에서 빼기(값은 「1」뿐, 식별자 아님)", "1년"],
  ["유입 표시", "처음 들어온 광고 주소의 유입 값(utm_source·utm_campaign·utm_content — 예: meta·free_book_1111)을 기억해, 로그인 뒤 가입·무료 책·결제를 그 유입의 방문 통계로 세기(광고 주소의 값뿐, 식별자 아님)", "30일"],
  ["브라우저 저장소(세션)", "입력 중인 리포트 정보 임시 저장, 결제·이용권 진행 상태 확인, 광고 측정 변경 안내를 이번 방문에 미뤘는지, 심리·성향 테스트 광고 측정 이벤트를 이번 방문에 한 번만 보냈는지, 방문 통계(유입 표시를 쿠키에 못 쓸 때의 사본, 같은 단계를 한 번만 셌는지), 「남이 본 나」 질문을 마친 뒤 돌아갈 화면(사이트 안 주소, 돌아가면 지움)", "브라우저 창을 닫을 때까지"],
  ["브라우저 저장소(로컬)", "안내 창을 이미 봤는지 기억, 「남이 본 나」에서 아직 보내지 않은 친구 답 임시 저장(한 묶음을 다 답해 보내거나 「다시 하기」를 누르면 지움), 처음 공유했을 때의 친구 수 기억, 방문 통계의 「첫 공유」를 이미 셌는지, 「로그인하기」를 누른 시각(로그인 뒤 로그인 전 답을 이 계정에 붙일지 확인하는 데 1시간 안에만 쓰고, 붙이면 지움)", "이용자가 지울 때까지"],
  ["「남이 본 나」 브라우저 식별값", "공개 링크로 답한 친구가 같은 브라우저로 이어 답하거나 다시 하기, 회원 자신의 기기에서 남긴 답을 친구 답에서 빼기, 로그인 전 답을 그 브라우저에 묶어 두기, 요청 수 세기(무작위 값이며, 서버에는 되돌릴 수 없게 바꾼 값만 저장)", "400일"],
  ["「남이 본 나」 기기 넘김 표시", "앱 안 브라우저에서 기본 브라우저로 넘어온 뒤 로그인하면, 넘어오기 전 브라우저도 내 기기로 기록", "30분(로그인하면 바로 지움)"],
] as const;
/** F: 방문 통계(개인을 알아볼 수 없는 집계). */
export const privacyPolicyVisitStatsKo =
  "방문 통계: 서비스를 고치는 데 쓰려고 날짜·방문 단계(예: 상품 화면 조회, 입력 완료, 결제 완료)·유입 표시(처음 들어온 광고 주소의 utm_source·utm_campaign·utm_content 값)별 횟수만 셉니다. 회원 식별자·IP 주소·쿠키 식별자는 저장하지 않아 개인을 알아볼 수 없습니다.";
export const privacyPolicyCookieRefuseKo =
  "브라우저 설정에서 쿠키 저장을 거부하거나 지울 수 있습니다(예: 크롬 설정 → 개인정보 및 보안 → 서드파티 쿠키 및 사이트 데이터). 다만 로그인 쿠키를 거부하면 로그인·결제·내 서재를 이용하기 어렵습니다. 광고 성과 측정은 개인정보처리방침 맨 위 「광고 설정」에서 언제든 거부할 수 있습니다(아래 13번).";

/** 11. 안전성 확보 조치 */
export const privacyPolicySecurityItems = [
  "관리적 조치: 개인정보를 다루는 사람을 최소화하고, 관리자 화면은 지정한 관리자 계정만 열 수 있으며 환불·이용권 증정·내보내기는 관리자 PIN을 다시 확인합니다. 관리자 작업은 기록으로 남깁니다.",
  "기술적 조치: 모든 통신을 암호화(HTTPS)하고, 데이터베이스는 서버에서만 접근하도록 막았습니다. 선물 링크 값은 원문 대신 되돌릴 수 없게 바꾼 값으로 저장하고, 「남이 본 나」의 브라우저 식별값과 IP 주소는 되돌릴 수 없게 바꾼 값만 저장하며, 관리자 화면에서도 이메일·휴대폰 번호는 가려서 보여 줍니다. 결제수단 정보는 저장하지 않습니다.",
  "물리적 조치: 데이터는 보안 인증을 받은 클라우드 사업자(위 7번)의 데이터센터에 보관합니다.",
] as const;

/** 12. 보호책임자 */
export const privacyPolicyOfficerKo = `개인정보 보호책임자: ${business.privacyOfficerName}(대표) · 이메일 ${business.privacyOfficerEmail} · 전화 ${business.customerServicePhone}`;
export const privacyPolicyOfficerNoteKo = "개인정보 관련 문의, 불만 처리, 피해 구제는 보호책임자에게 연락해 주세요. 지체 없이 답변하고 처리합니다.";

/** 14. 권익침해 구제 */
export const privacyPolicyRemedyItems = [
  "개인정보분쟁조정위원회: 1833-6972, www.kopico.go.kr",
  "개인정보침해신고센터(한국인터넷진흥원): 118, privacy.kisa.or.kr",
  "경찰청 사이버수사국: 182, ecrm.police.go.kr",
] as const;

/** 15. 자동화된 결정 */
export const privacyPolicyAutomatedKo =
  "리포트 문장은 AI가 작성하지만, 이용자의 권리나 의무에 영향을 주는 결정(가입·결제 승인 거절 등)을 AI만으로 하지 않습니다.";

/**
 * 16. 「남이 본 나」(무료, 2026-12-03.1). 실제 저장 항목: supabase/migrations/20261127120000_mirror_core.sql(mirror_* 13표) + 20261208120000_mirror_record_links.sql(기록 링크, R8 23.1)
 *   + 20261208140000_mirror_guest_drafts.sql(로그인 전 답, R9 24.3) — 방침 버전은 배포 때 올린다,
 * 탈퇴 = mirror_withdraw(같은 파일) + 계정 탈퇴(account/profile.ts). 표시 규칙 = mirror/report.ts(3명 규칙 · reflectFriends 반영 규칙).
 */
export const privacyPolicyMirrorIntroKo =
  "「남이 본 나」는 회원이 자신에 대한 질문에 답하고, 공개 링크(gyeolreport.com/@아이디)로 친구들의 답을 받아 모아 보여 주는 무료 서비스입니다. 친구는 로그인하지 않고 답하며, 회사는 친구의 이름이나 연락처를 받지 않습니다.";
/** 로그인 전 답(REDESIGN-01 24.3): 표 mirror_guest_drafts · mirror_guest_answers(20261208140000_mirror_guest_drafts.sql) · 7일 = api.ts GUEST_TTL_DAYS · 정리 = store.ts mirrorCleanup. */
export const privacyPolicyMirrorGuestItems = [
  "처음 온 사람은 로그인하지 않고 질문에 답하고 자기 기록을 볼 수 있습니다. 이때 답은 그 브라우저의 식별값(아래, 되돌릴 수 없게 바꾼 값)에 묶어 서버에 임시로 두며, 이름·연락처·계정 정보는 받지 않습니다.",
  "마지막으로 답한 때부터 7일 안에 로그인하지 않으면 그 답은 더 쓰지 않고, 매일 한 번 정리할 때 지웁니다(길어도 하루 안).",
  "로그인하면 그 답을 계정의 내 답으로 옮기고 로그인 전 기록은 바로 지웁니다. 이미 측정을 끝낸 계정이면 새 「다시 하기」로 붙이고, 이전 기록은 그대로 남습니다.",
  "앱 안 브라우저(카카오톡·인스타그램 등)에서 로그인하려고 기본 브라우저로 넘어가면, 로그인 전 답도 넘어간 브라우저로 옮깁니다.",
  "로그인하기 전에는 공유, 친구 답 받기, 기록 링크를 쓸 수 없습니다.",
] as const;
export const privacyPolicyMirrorFriendDataItems = [
  "친밀도(아는 사이·친구·가까운 사이 중 하나), 질문 답, 고른 단어 3개(선택), 답한 시각: 회원의 결과를 계산하는 데 씁니다.",
  "브라우저 식별값: 처음 들어올 때 그 브라우저에 무작위 값(쿠키, 400일)을 두고, 서버에는 이 값을 되돌릴 수 없게 바꾼 값만 저장합니다. 한 브라우저가 한 회원에게 답을 하나만 만들게 하고, 같은 브라우저로 다시 와서 이어 답하거나 다시 하게 하는 데 씁니다.",
  "IP 주소: 요청이 지나치게 많이 들어오는지 세는 데만 씁니다. 원래 주소는 저장하지 않고, 서버 비밀값으로 되돌릴 수 없게 바꾼 값과 시간대별 횟수만 저장하며, 하루가 지나면 매일 한 번 정리할 때 지웁니다.",
  "로그인한 채 답했다면 그 계정과 답을 이어 둡니다(다른 기기에서도 이어 답할 수 있게). 이 연결은 답을 받은 회원에게 보이지 않습니다.",
  "한 묶음(질문 20개, 회원이 유머·맞춤 질문까지 마쳤다면 마지막 묶음은 25개)을 다 답하기 전의 답은 그 브라우저 안에만 임시로 두고, 다 답하면 한꺼번에 보냅니다.",
] as const;
export const privacyPolicyMirrorDisplayItems = [
  "친구 답은 익명입니다. 회원에게 친구의 이름, 답한 시각, 친구 한 사람이 어떤 질문에 어떻게 답했는지는 보이지 않습니다.",
  "친구 답은 한 묶음을 끝까지 답한 단위로 셉니다. 단어 3개는 첫 묶음을 마친 뒤 한 번 묻는 선택 항목이며, 고르지 않아도 끝낸 답은 셉니다.",
  "3명 규칙: 질문별로 친구들이 어떻게 답했는지(분포)는 그 질문에 친구 3명 이상이 답했을 때만 보입니다. 「친구 답 몇 개 중 몇 개가 어느 쪽」 같은 줄도 그 성향에 친구 3명 이상이 답했을 때만 씁니다. 친밀도별 값도 그 친밀도를 고른 친구가 3명 이상일 때만 따로 보여 줍니다.",
  "반영 규칙: 새 친구 답은 마지막으로 결과에 반영한 뒤 서로 다른 친구 2명 이상의 새 답이 모였을 때 한꺼번에 반영합니다. 한 친구의 답이 따로 드러나지 않게 하기 위해서입니다. 다만 지금까지 답한 친구가 1명뿐이면 그 답을 바로 반영합니다. 그래서 새 답이 결과에 늦게 보일 수 있습니다.",
  "회원 자신의 기기(그 계정으로 로그인한 적 있는 브라우저)에서 남긴 답과, 사람이 하기 어려운 속도로 들어온 묶음의 답(한 묶음의 답이 문항당 평균 0.5초보다 빨리 들어온 경우 — 20개 묶음은 10초, 25개 묶음은 12.5초 안)은 결과 계산에서 뺍니다.",
] as const;
export const privacyPolicyMirrorLinkItems = [
  "공개 링크를 아는 사람은 누구나 회원의 이름(닉네임)을 보고 답할 수 있습니다. 링크 미리보기에는 이름과 그 테스트에 회원이 쓴 한 줄, 그 테스트의 표지 그림이 보입니다(회원 사진은 쓰지 않음). 회원이 저장하거나 보내는 공유 카드에는 결 이름과 싱크로율 같은 결과 요약, 그 테스트의 한 줄, 링크 주소(아이디 포함), 회원이 고른 경우 회원 사진이 보이고, 친구 수는 회원이 켠 경우에만 보입니다.",
  "공개 링크는 검색 엔진이 검색 결과에 싣지 않도록 표시해 둡니다.",
  "기록 링크: 회원이 기록 화면을 처음 열 때(공유 창을 기다림 없이 열 수 있게 미리) 회사가 추측할 수 없는 주소를 하나 만들고, 그 뒤로는 같은 주소를 씁니다. 이 주소는 회원이 기록 화면 오른쪽 위 공유 단추로 보낼 때만 다른 사람에게 갑니다. 회원이 보낸 이 링크를 가진 사람은 누구나 로그인 없이 회원의 기록(결과지)을 볼 수 있습니다. 보이는 내용은 회원이 보는 기록과 같고(질문별 내 답 포함) 열 때의 값으로 그립니다. 결과에 반영된 친구가 3명이 되기 전에는 친구 답에서 나온 부분(싱크로율, 친구들이 본 대표 결, 나와 친구 비교, 친구들만 고른 단어)을 숨깁니다. 기록 링크는 공개 링크(@아이디)와 다른 주소이고 검색 엔진에 싣지 않도록 표시하며, 따로 끄는 스위치는 없고 회원이 탈퇴하면 지웁니다.",
  "회원은 계정 화면에서 「답 받기」를 끌 수 있습니다. 끄면 그때부터 링크로 새 답을 받지 않고, 링크 미리보기에서 이름·한 줄이 빠지고 결리포트 기본 그림만 보입니다. 이미 받은 답은 그대로 남습니다.",
  "아이디를 바꾸면 예전 링크는 새 링크로 이어지고, 예전 아이디는 다른 사람이 쓸 수 없습니다.",
  "친구가 답하는 화면에도 다른 화면과 같이 방문 통계와 광고 성과 측정(위 10·13번)이 적용됩니다. 질문 답·친밀도·단어·아이디는 Meta에 보내지 않습니다. 거부하려면 처음 방문 때 뜨는 안내에서 거부하거나, 설정 화면(가입한 경우) 맨 아래 또는 개인정보처리방침 맨 위 「광고 설정」을 이용해 주세요.",
] as const;
/** 공유 카드 사진(MAIN-06 · FREE-01 §6 · §9): 표 mirror_share_cards · 저장소 mirror-share-photos(20261212140000_mirror_share_cards.sql) · 검사 = mirror/photos.ts. */
export const privacyPolicyMirrorPhotoItems = [
  "공유 카드에 내 사진을 쓰는 것은 선택입니다. 고른 사진은 그 테스트의 공유 카드에 쓰이고, 검사를 통과하면 친구가 회원의 링크를 열었을 때 첫 화면에도 보입니다(검사 전에는 그 테스트 표지).",
  "사진은 폰에서 긴 변 1600px JPEG로 줄여 올리며, 회사만 열 수 있는 비공개 저장소에 두고 화면에는 1시간만 쓰는 주소로 보여 줍니다.",
  "올릴 때 한 번 OpenAI(미국)로 보내 성적·폭력·잔인·자해 그림인지 검사합니다(위 7번). 걸리면 그 사진은 저장하지 않고 카드에도 쓰지 않습니다. 검사가 실패하거나 5초 안에 답이 없으면 카드에는 쓰되 친구 첫 화면에는 표지를 보이고, 다음에 공유 창을 열 때 다시 검사합니다.",
  "사진은 새 사진으로 바꾸거나, 미리보기의 ×로 내리거나, 탈퇴하면 바로 지웁니다. 이미 저장하거나 보낸 카드 그림은 받은 사람의 기기·메신저에 남아 회사가 지울 수 없습니다.",
  "카카오톡으로 보낼 때 「내 사진」 쪽이면 고른 사진이 카카오로 전송되어 카카오 서버에 최대 100일 보관됩니다(위 6번).",
  "다른 사람의 권리를 침해한다는 요청을 받으면 확인한 뒤 그 사진을 지우고 표지로 바꿀 수 있으며, 회원이 다음에 접속할 때 알려 드립니다.",
] as const;
export const privacyPolicyMirrorFriendRightsItems = [
  "같은 브라우저에서 답하다가 중간에 나간 뒤 다시 열면 「다시 하기」가 보입니다. 누르면 그 회원에게 남긴 답과 단어를 지우고 처음부터 다시 답합니다(하루 3번까지, 하루는 한국 시간 자정에 새로 셉니다). 그 전에 결과에 반영된 사본은 답을 받은 회원이 탈퇴할 때 지웁니다. 한 묶음을 다 보낸 뒤 다시 열었을 때는 화면에 「다시 하기」가 없습니다.",
  "브라우저 쿠키를 지운 뒤에는 회사도 그 답이 어느 브라우저에서 왔는지 알 수 없어, 그 답만 찾아 지울 수 없습니다.",
] as const;
export const privacyPolicyMirrorWithdrawItems = [
  "회원이 탈퇴하면 프로필, 내 답과 다시 하기 이력, 단어, 결과지와 계산 기록, 기록 링크, 공유 카드 설정과 사진, 내 링크로 받은 친구 답, 로그인한 기기 기록을 바로 지우고 공개 링크와 기록 링크를 닫습니다.",
  "쓰던 아이디(예전 아이디 포함)는 계정과 연결하지 않은 글자만 남겨, 누구도 다시 쓰지 못하게 합니다. 다른 사람이 같은 아이디로 탈퇴한 회원인 척하지 못하게 하기 위해서입니다.",
  "탈퇴한 회원이 다른 회원의 링크에 친구로 남긴 답은 그 회원의 결과에 익명으로 남습니다. 탈퇴한 회원의 계정과의 연결만 끊으므로, 그 답이 누구 것인지는 알 수 없습니다. 이 답은 답을 받은 회원이 탈퇴할 때 함께 지웁니다.",
] as const;

export const prePaymentPrivacyNoticeKo =
  "리포트 생성을 위해 이름 또는 닉네임, 생년월일, 출생시간, 성별, MBTI가 처리됩니다.";

// 광고 성과 측정(Meta) 문구는 광고 설정 창과 같은 문장(metaConsent)을 가져온다.
// 13번은 시행일 전후 두 판을 날짜를 박아 함께 싣는다(덕짱님 결정 2026-11-09: 30일 공지 뒤 시행) — 그리는 시각에 따라 바뀌지 않아
// 정적으로 만든 화면도 시행일 앞뒤 모두 맞다. 시행일이 지나 「12월 9일까지」 판을 뺄 때는 변경 이력에 남긴다.
export const privacyPolicyMetaChangeKo = `광고 성과 측정 방식이 ${META_DEFAULT_FROM_KO} 0시(한국 시간)부터 바뀝니다. ${META_OPTIN_UNTIL_KO}까지는 아래 「${META_OPTIN_UNTIL_KO}까지」대로 동의한 경우에만 보내고, ${META_DEFAULT_FROM_KO}부터는 「${META_DEFAULT_FROM_KO}부터」대로 거부하지 않으면 기본으로 보냅니다. ${META_NOTICE_FROM_KO}부터 서비스 화면(첫 방문 안내·사이트 맨 아래 「광고 설정」)과 이 방침에 알립니다.`;
export { metaTrackingNotice as privacyPolicyMetaNoticeKo, metaTransferNotice as privacyPolicyMetaRetentionKo } from "../analytics/metaConsent";
// ads-01: X 추가·무료 이벤트·광고 클릭 식별자(AD_CHANGE_FROM 시행) — 위 12월 10일 판 뒤에 같은 꼴(변경 안내 문단·표 + 「…부터」 판 + 이전 안내)으로 잇는다.
// ads-01.1: 새 방침 게시 뒤 처음 이용하는 분은 게시일부터, 그 전부터 이용하던 분은 시행일부터(덕짱님 결정 2026-12-10 — 판정 analytics/adCohort).
export const privacyPolicyAdChangeKo = `광고 성과 측정이 ${AD_CHANGE_FROM_KO} 0시(한국 시간)부터 바뀝니다. 그 전부터 이용하던 분에게는 ${AD_UNTIL_KO}까지 위 「${META_DEFAULT_FROM_KO}부터」대로 Meta에만 보내고, ${AD_CHANGE_FROM_KO}부터는 아래 「${AD_CHANGE_FROM_KO}부터」대로 X에도 보내며 보내는 항목이 늘어납니다. ${adApplyKo} ${AD_NOTICE_FROM_KO}부터 서비스 화면(첫 방문 안내·사이트 맨 아래 「광고 설정」)과 이 방침에 알립니다.`;
export const privacyPolicyAdMetaTransferKo = `이전 항목은 위 표에서 Meta로 보내는 항목이고, 이전받는 자·국가·연락처·이전 시기와 방법·목적·보유 기간·거부 방법은 위 「${META_DEFAULT_FROM_KO}부터 · Meta 제공·국외 이전」과 같습니다.`;

/** 화면 두 곳이 그대로 그리는 순서(법정 필수 항목 전부). */
export const privacyPolicySections: readonly PolicySection[] = [
  { titleKo: "1. 개인정보의 처리 목적", blocks: [ul(...privacyPolicyPurposeItems), p("혜택 알림은 따로 동의한 회원에게만 보내며, 동의하지 않아도 서비스를 이용할 수 있습니다. 서비스 공지와 긴급 안내는 혜택 알림 동의와 상관없이 보냅니다.")] },
  { titleKo: "2. 처리하는 개인정보 항목", blocks: [table("수집 경로별 항목", ["수집 경로", "항목"], privacyPolicyCollectionRows), p(privacyPolicyPaymentNoticeKo), p(privacyPolicyPartnerConsentKo), p(privacyPolicySensitiveInfoLimitKo), p(privacyPolicyNoResidentRegistrationNumberKo)] },
  { titleKo: "3. 개인정보의 보유 기간", blocks: [p(privacyPolicyServiceRetentionKo), table("항목별 보유 기간", ["구분", "보유 기간"], privacyPolicyRetentionRows), p(privacyPolicyLegalRetentionKo)] },
  { titleKo: "4. 개인정보의 파기 절차와 방법", blocks: [ul(...privacyPolicyDestructionItems)] },
  { titleKo: "5. 개인정보의 제3자 제공", blocks: [p(privacyPolicyThirdPartyKo)] },
  { titleKo: "6. 개인정보 처리 위탁", blocks: [table("처리 위탁", ["수탁자", "위탁 업무", "위치"], privacyPolicyProcessorRows), p(privacyPolicyLoginProviderKo)] },
  { titleKo: "7. 개인정보의 국외 이전", blocks: [p("회사는 서비스 제공(계약 이행)을 위해 아래와 같이 개인정보를 국외로 이전하거나 국외 사업자에게 처리를 맡깁니다."), table("국외 이전", privacyPolicyOverseasHead, privacyPolicyOverseasRows), p(privacyPolicyOverseasNoteKo)] },
  { titleKo: "8. 정보주체의 권리와 행사 방법", blocks: [p(privacyPolicyUserRightsKo), ul(...privacyPolicyRightsItems)] },
  { titleKo: "9. 만 14세 미만 아동과 미성년자", blocks: [p(privacyPolicyUnder14Ko), p(privacyPolicyMirrorAgeKo), p(privacyPolicyMinorNoticeKo)] },
  { titleKo: "10. 자동 수집 장치(쿠키 등)의 설치·운영과 거부", blocks: [table("쿠키·브라우저 저장소", ["종류", "목적", "보관 기간"], privacyPolicyCookieRows), p(privacyPolicyVisitStatsKo), p(privacyPolicyCookieRefuseKo)] },
  { titleKo: "11. 개인정보의 안전성 확보 조치", blocks: [ul(...privacyPolicySecurityItems)] },
  { titleKo: "12. 개인정보 보호책임자", blocks: [p(privacyPolicyOfficerKo), p(privacyPolicyOfficerNoteKo)] },
  { titleKo: "13. 행태정보와 광고 성과 측정(Meta · X)", blocks: [
    p(privacyPolicyMetaChangeKo), table(`광고 성과 측정 변경 안내(${META_DEFAULT_FROM_KO} 시행)`, ["구분", "내용"], metaChangeRows),
    p(`[${META_OPTIN_UNTIL_KO}까지] ${metaOptInNotice}`), p(`[${META_OPTIN_UNTIL_KO}까지 · Meta 제공·국외 이전] ${metaOptInTransferNotice}`),
    p(`[${META_DEFAULT_FROM_KO}부터] ${metaTrackingNotice}`), table(`${META_DEFAULT_FROM_KO}부터 광고 성과 측정으로 보내는 행태정보`, ["구분", "내용"], metaBehaviorRows),
    p(`[${META_DEFAULT_FROM_KO}부터 · Meta 제공·국외 이전] ${metaTransferNotice}`),
    p(privacyPolicyAdChangeKo), table(`광고 성과 측정 변경 안내(${AD_CHANGE_FROM_KO} 시행)`, ["구분", "내용"], adChangeRows),
    p(`[${AD_CHANGE_FROM_KO}부터] ${adTrackingNotice}`), table(`${AD_CHANGE_FROM_KO}부터 광고 성과 측정으로 보내는 행태정보`, ["구분", "내용"], adBehaviorRows),
    p(`[${AD_CHANGE_FROM_KO}부터 · Meta 제공·국외 이전] ${privacyPolicyAdMetaTransferKo}`), p(`[${AD_CHANGE_FROM_KO}부터 · X 제공·국외 이전] ${xTransferNotice}`)] },
  { titleKo: "14. 권익침해 구제 방법", blocks: [p("개인정보 침해로 상담이나 구제가 필요하면 아래 기관에 문의할 수 있습니다."), ul(...privacyPolicyRemedyItems)] },
  { titleKo: "15. 자동화된 결정", blocks: [p(privacyPolicyAutomatedKo)] },
  { titleKo: "16. 「남이 본 나」에서 친구 답을 다루는 방식", blocks: [
    p(privacyPolicyMirrorIntroKo),
    p("로그인 전 답"), ul(...privacyPolicyMirrorGuestItems),
    p("친구가 답할 때 처리하는 정보와 쓰는 곳"), ul(...privacyPolicyMirrorFriendDataItems),
    p("회원에게 보이는 것과 보이지 않는 것"), ul(...privacyPolicyMirrorDisplayItems),
    p("공개 링크와 답 받기"), ul(...privacyPolicyMirrorLinkItems),
    p("공유 카드 사진(선택)"), ul(...privacyPolicyMirrorPhotoItems),
    p("친구가 자기 답을 지우는 방법"), ul(...privacyPolicyMirrorFriendRightsItems),
    p("탈퇴할 때 지우는 것과 익명으로 남는 것"), ul(...privacyPolicyMirrorWithdrawItems)] },
  { titleKo: "17. 방침의 변경과 시행일", blocks: [p(`이 방침은 ${POLICY_EFFECTIVE_DATES_KO.privacy}부터 시행합니다. 다만 13번 광고 성과 측정의 변경은 아래 변경 이력에 적은 날(${META_OPTOUT_POLICY_EFFECTIVE_DATE_KO}, ${AD_CHANGE_FROM_KO})부터 시행합니다. ${AD_CHANGE_FROM_KO} 변경은 ${adApplyKo} 내용이 바뀌면 시행 7일 전(이용자에게 불리한 변경은 30일 전)부터 서비스 화면에 알립니다. 다시 동의를 받는 변경은 이용자가 동의한 때부터 적용합니다.`), ul(...POLICY_HISTORY.privacy)] },
];

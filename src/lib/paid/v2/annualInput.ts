import "server-only";
/**
 * 신년운 입력 꼴(MAT-3.1 · SELECT-02 §1 · §2.1) — 서버 전용. 주문서 화면은 R-3에서 만든다. 이번에는 시안 입력 파일(json)로 넣는다.
 *  - 상황 필수: 일 상태 · 연애 상태(reportInputTypes 지금 값 그대로). 빈 값 · 모르는 값이면 오류 — 신년운 브리프를 만들지 않는다.
 *  - 나의 한 줄: 종류(고민 · 소망) · 한 줄(5~60자) · 영역(6 중 하나). 영역은 낱말 표(결정론)로 미리 고르고, 고객이 고친 값이 있으면 그 값.
 *    낱말이 하나도 안 걸리면 고객이 고른다(영역 값이 없으면 오류).
 *  - 거르기: 전화 · 주소 · 주민번호 꼴은 「(가림)」으로 가린다. 욕설 · 성적 표현은 받지 않는다(오류 code "rejected" — 다시 쓰게).
 *    위기 한 줄(SELECT-03 §1)은 막는 오류(code "crisis" · guide = CRISIS_GUIDE): 주문서가 그 자리에서 안내를 보이고 그 한 줄로는 다음으로 가지 않는다.
 *    위기 한 줄은 결제 · 책 · 저장에 들어가지 않는다(검증된 입력이 없다). 낱말 표는 lineWords.ts, 뜻으로 한 번 더 보는 거르개는 lineScreen.ts.
 *    의료 · 법률 · 투자 결정이면 decision(답은 흐름 · 시기만).
 *  - 보관: 한 줄은 책 안에만 쓴다. 이 모듈은 한 줄을 로그 · 분석 이벤트 · 진단으로 내보내지 않는다(오류 글에도 한 줄을 넣지 않는다).
 */
import { JOB_STATUSES, RELATIONSHIP_STATUSES } from "../../report-generation/reportInputTypes";
import { AREAS, type AreaId } from "./fortune";
import { situationFromInput, type BriefJob, type BriefLove } from "./annualBrief";
import { CRISIS_GUIDE, REJECT_WHY, type Decision } from "./lineText";
import { isCrisisLine, isRejectedLine } from "./lineWords";

export const ANNUAL_INPUT_VERSION = "annual-input-1" as const;
export const LINE_KINDS = ["고민", "소망"] as const;
export type LineKind = (typeof LINE_KINDS)[number];
export const LINE_MIN = 5, LINE_MAX = 60;
export type Masked = "전화" | "주소" | "주민번호";
export type { Decision } from "./lineText";

/** 거른 한 줄(책에 찍는 글은 text — 가린 뒤). */
export type AnnualLine = {
  readonly kind: LineKind;
  readonly text: string;
  readonly area: AreaId;
  readonly areaFrom: "낱말 표" | "고객";
  /** 낱말 표가 고른 값(없으면 null — 고객이 고름). */
  readonly suggested: AreaId | null;
  readonly masked: readonly Masked[];
  /** 위기 한 줄은 검증에서 막혀 여기 오지 않는다(늘 false). 책 안 안전망(lineWords crisisOf)이 읽는 자리로 남긴다. */
  readonly crisis: boolean;
  readonly decision: Decision | null;
};
export type AnnualOrderInput = {
  readonly jobStatus: string; readonly relationshipStatus: string;
  readonly situation: { readonly job: BriefJob; readonly love: BriefLove };
  readonly line: AnnualLine;
};
export type AnnualInputField = "jobStatus" | "relationshipStatus" | "line.kind" | "line.text" | "line.area";
/** code: crisis = 위기 한 줄(주문서가 guide를 그대로 보인다) · rejected = 욕설 · 성적 · 혐오 · 폭력(다시 쓰게). 오류 글에는 고객의 한 줄을 넣지 않는다. */
export type AnnualInputErrorCode = "crisis" | "rejected";
export type AnnualInputError = { readonly field: AnnualInputField; readonly why: string; readonly code?: AnnualInputErrorCode; readonly guide?: readonly string[] };
export const CRISIS_ERROR: AnnualInputError = { field: "line.text", code: "crisis", why: CRISIS_GUIDE[0], guide: CRISIS_GUIDE };
export const REJECT_ERROR: AnnualInputError = { field: "line.text", code: "rejected", why: REJECT_WHY };
export type AnnualInputResult = { readonly ok: true; readonly input: AnnualOrderInput } | { readonly ok: false; readonly errors: readonly AnnualInputError[] };

// ---------- 영역 낱말 표(결정론) ----------
type Word = string | RegExp;
/** 영역마다 낱말. 「작업」은 일 낱말이 아니다(「내 작업으로 부수입」은 돈). 겹치면 서로 다른 낱말 수 → 첫 낱말 자리 → AREAS 차례. */
export const AREA_WORDS: Readonly<Record<AreaId, readonly Word[]>> = {
  work: ["회사", "직장", "이직", "퇴사", "취업", "취직", "입사", "승진", "업무", "일자리", "커리어", "프리랜서", "면접", "시험", "공부", "합격", "자격증", "학교", "대학", "학업", "성적", "진로", "직업", "공무원", "사업", "창업", "프로젝트", "팀장"],
  money: [/(?<![정혼])돈(?!독)/, "부수입", "수입", "월급", "연봉", "저축", "재테크", "투자", "주식", "코인", "빚", "대출", "생활비", "적금", "월세", "전세", "매출", "수익", "부업", "지출", "소비", "통장", "재산", "내 집 마련"],
  love: ["연애", "사랑", "결혼", "남자친구", "여자친구", "남친", "여친", "남편", "아내", "애인", "연인", /(?<![가-힣])썸/, "소개팅", "인연", "배우자", "이별", "재회", "고백", "데이트", "헤어진", "헤어졌", "짝사랑", "프러포즈", "청혼", "신혼", "커플", "만남"],
  people: ["친구", "동료", "상사", "사이가", "사이를", "관계", "가족", "부모님", "엄마", "아빠", "형제", "자매", "언니", "오빠", "동생", "모임", "서운", "다투", "다툼", "싸움", "싸웠", "갈등", "화해", "사람들", "시댁", "처가", "자녀", "아이와", "아이들"],
  condition: ["건강", /몸(이|을|도|은|과|에)/, "다이어트", "운동", /잠(을|이|도|은)/, "수면", "피로", "피곤", "체력", "컨디션", "스트레스", "번아웃", "휴식", "쉬고 싶", "지쳤", "지쳐", "살을 빼", "살 빼", "우울", /불안(?!정)/],
  change: [/이사(?!님|회|장)/, "이민", "유학", "여행", "독립", "변화", "떠나", "해외", "새로운 도시", "살아 보", "바꾸고", "새 출발", "새출발", "새로운 시작", "귀농", "귀촌", "이주", "정착"],
};
const firstAt = (text: string, w: Word): number => (typeof w === "string" ? text.indexOf(w) : text.search(w));
/** 한 줄 → 영역(낱말이 하나도 안 걸리면 null). */
export function areaOfLine(text: string): AreaId | null {
  let best: { id: AreaId; n: number; at: number; i: number } | null = null;
  AREAS.forEach((a, i) => {
    const at = AREA_WORDS[a.id].map(w => firstAt(text, w)).filter(x => x >= 0);
    if (!at.length) return;
    const c = { id: a.id, n: at.length, at: Math.min(...at), i };
    if (!best || c.n > best.n || (c.n === best.n && (c.at < best.at || (c.at === best.at && c.i < best.i)))) best = c;
  });
  return (best as { id: AreaId } | null)?.id ?? null;
}

// ---------- 거르기 ----------
/** 가림 꼴(전화 · 주소 · 주민번호). 주소는 「번지 · 동 호 · 길 번호 · 시 구 동」 꼴만 — 「서울로 2월에」 같은 말은 남긴다. */
const MASKS: readonly { readonly kind: Masked; readonly re: RegExp }[] = [
  { kind: "주민번호", re: /\d{6}\s?-?\s?[1-8]\d{6}/g },
  { kind: "전화", re: /(?:\+?82[-.\s]?)?0\d{1,2}[-.\s)]?\d{3,4}[-.\s]?\d{4}/g },
  { kind: "주소", re: /[가-힣]{1,10}(?:시|도)\s?[가-힣]{1,10}(?:구|군)\s?[가-힣0-9]{1,10}(?:동|읍|면|로|길)(?:\s?\d{1,5}(?:-\d{1,5})?)?/g },
  { kind: "주소", re: /\d{1,4}동\s?\d{1,4}호/g },
  { kind: "주소", re: /[가-힣0-9]{1,15}(?:대로|로|길)\s?\d{1,5}(?:-\d{1,5})?(?:번길\s?\d{1,5}(?:-\d{1,5})?)?(?!\d|\s?(?:년|월|일|주|달|시|분|초|살|세|명|개|번|등|위|층|만|천|백|억|원|%|kg|키로|회|차|점|배|권|장|곳|가지))/g },
  { kind: "주소", re: /[가-힣]{1,10}(?:동|읍|면|리)\s?\d{1,5}(?:-\d{1,5})?번지/g },
];
export const MASK_TEXT = "(가림)";
/** 의료 · 법률 · 투자 결정(먼저 나온 자리). 답은 흐름 · 시기만 — 지시하지 않는다(MATERIALS-03 §1 4층). */
const DECISIONS: readonly { readonly kind: Decision; readonly re: RegExp }[] = [
  { kind: "의료", re: /수술|시술|입원|치료|진단|약을\s?(?:끊|먹|바꾸|줄이)|병원을\s?(?:옮|바꾸)/ },
  { kind: "법률", re: /소송|고소|고발|변호사|법원|재판|위자료|합의금/ },
  { kind: "투자", re: /주식|코인|비트코인|가상화폐|투자|펀드|매수|매도|대출을\s?받|청약/ },
];
export { isCrisisLine, isRejectedLine } from "./lineWords";
export function decisionOf(text: string): Decision | null {
  const hit = DECISIONS.map(d => ({ d: d.kind, at: text.search(d.re) })).filter(x => x.at >= 0).sort((x, y) => x.at - y.at)[0];
  return hit?.d ?? null;
}
export function maskLine(text: string): { readonly text: string; readonly masked: readonly Masked[] } {
  let out = text; const masked = new Set<Masked>();
  for (const m of MASKS) out = out.replace(m.re, () => { masked.add(m.kind); return MASK_TEXT; });
  return { text: out, masked: [...masked] };
}

/** 위기 한 줄의 고정 안내 글 · 결정 한 줄의 고정 꼬리 — 화면 값도 읽게 lineText.ts에 둔다(여기서는 다시 내보낸다). */
export { CRISIS_GUIDE, DECISION_NOTE, REJECT_WHY } from "./lineText";

// ---------- 검증 ----------
/** 한 줄 글자 다듬기(제어 문자 → 빈칸 · 빈칸 하나로 · 앞뒤 빈칸 없앰). 문자열이 아니면 빈 글. */
export const normalizeLine = (v: unknown): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "");
const isOneOf = <T extends string>(xs: readonly T[], v: unknown): v is T => typeof v === "string" && (xs as readonly string[]).includes(v);
/** 시안 입력 파일 · 주문서 값 → 검증된 신년운 입력. 오류 글에는 고객의 한 줄을 넣지 않는다. */
export function parseAnnualInput(raw: unknown): AnnualInputResult {
  const r = (raw ?? {}) as { jobStatus?: unknown; relationshipStatus?: unknown; line?: { kind?: unknown; text?: unknown; area?: unknown } };
  const errors: AnnualInputError[] = [];
  const job = isOneOf(JOB_STATUSES, r.jobStatus) ? r.jobStatus : "";
  const rel = isOneOf(RELATIONSHIP_STATUSES, r.relationshipStatus) ? r.relationshipStatus : "";
  const sit = situationFromInput(job, rel);
  if (!sit.job) errors.push({ field: "jobStatus", why: "일 상태는 필수예요(상황 모름으로는 신년운을 만들지 않아요)." });
  if (!sit.love) errors.push({ field: "relationshipStatus", why: "연애 상태는 필수예요(상황 모름으로는 신년운을 만들지 않아요)." });
  const line = r.line ?? {};
  if (!isOneOf(LINE_KINDS, line.kind)) errors.push({ field: "line.kind", why: "「고민」 · 「소망」 중 하나를 골라 주세요." });
  const text = normalizeLine(line.text);
  const len = [...text].length;
  if (len < LINE_MIN || len > LINE_MAX) errors.push({ field: "line.text", why: `한 줄은 ${LINE_MIN}~${LINE_MAX}자로 써 주세요(지금 ${len}자).` });
  // 위기가 먼저(욕설이 섞여 있어도 안내를 보인다).
  else if (isCrisisLine(text)) errors.push(CRISIS_ERROR);
  else if (isRejectedLine(text)) errors.push(REJECT_ERROR);
  const picked = line.area === undefined || line.area === null || line.area === "" ? null : line.area;
  if (picked !== null && !AREAS.some(a => a.id === picked)) errors.push({ field: "line.area", why: "영역 값이 여섯 영역 중 하나가 아니에요." });
  const masked = maskLine(text), suggested = areaOfLine(masked.text);
  const area = (picked as AreaId | null) ?? suggested;
  if (!area && !errors.some(e => e.field === "line.text")) errors.push({ field: "line.area", why: "낱말로 영역을 고르지 못했어요. 영역을 하나 골라 주세요." });
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    input: {
      jobStatus: job, relationshipStatus: rel, situation: { job: sit.job!, love: sit.love! },
      line: { kind: line.kind as LineKind, text: masked.text, area: area!, areaFrom: picked ? "고객" : "낱말 표", suggested, masked: masked.masked, crisis: false, decision: decisionOf(text) },
    },
  };
}

// ---------- 보관(SELECT-03 §2) ----------
/**
 * 주문에 저장하는 꼴: inputSnapshot.paidV1.annual(R-3 주문서가 채운다) → report_input_snapshots.payload_json.
 *  - 책과 같이 보관: 책이 발행되면 그 입력의 만료가 없어지고(서비스 종료 또는 탈퇴까지), 탈퇴하면 ops_account('withdraw')가 report_input_snapshots를 지우고 책 원고를 비운다.
 *  - 관리 화면: 주문 상세 RPC는 payload_json의 reportInputPayload만 돌려준다(paidV1은 안 돌려준다) — 한 줄 글자 0. 「한 줄 있음」 표시는 RPC가 유무만 돌려줘야 해서 R-3(SQL).
 *  - 가림 처리 뒤 글자만(가린 꼴 이름은 남긴다). 위기 여부 · 거르개 응답 · 낱말 표가 고른 영역 값은 저장하지 않는다(다시 계산한다).
 */
export type AnnualStoredInput = {
  readonly v: typeof ANNUAL_INPUT_VERSION;
  readonly jobStatus: string; readonly relationshipStatus: string;
  /** masked = 가린 꼴 이름만(전화 · 주소 · 주민번호 — 가린 글자는 없다). */
  readonly line: { readonly kind: LineKind; readonly text: string; readonly area: AreaId; readonly areaFrom: AnnualLine["areaFrom"]; readonly masked: readonly Masked[] };
};
export function annualStoredOf(input: AnnualOrderInput): AnnualStoredInput {
  const L = input.line;
  return { v: ANNUAL_INPUT_VERSION, jobStatus: input.jobStatus, relationshipStatus: input.relationshipStatus, line: { kind: L.kind, text: L.text, area: L.area, areaFrom: L.areaFrom, masked: L.masked } };
}
/** 저장 값 → 검증된 입력(같은 검증을 다시 지난다 — 가림은 다시 해도 같다). 고객이 고른 영역이 아니면 낱말 표가 다시 고른다. */
export function annualInputOfStored(stored: AnnualStoredInput): AnnualInputResult {
  const L = stored.line;
  const r = parseAnnualInput({ jobStatus: stored.jobStatus, relationshipStatus: stored.relationshipStatus, line: { kind: L.kind, text: L.text, area: L.areaFrom === "고객" ? L.area : undefined } });
  return r.ok ? { ok: true, input: { ...r.input, line: { ...r.input.line, masked: L.masked } } } : r;
}
/** 관리 화면 표시(SELECT-03 §2): 「한 줄 있음」만 — 글자 · 길이 · 영역도 내지 않는다. */
export function annualLineAdminLabel(paidV1: unknown): "한 줄 있음" | null {
  const a = (paidV1 as { annual?: { line?: { text?: unknown } } } | null)?.annual?.line?.text;
  return typeof a === "string" && a.length > 0 ? "한 줄 있음" : null;
}

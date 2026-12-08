import "server-only";
/**
 * 신년운 입력 꼴(MAT-3.1 · SELECT-02 §1 · §2.1) — 서버 전용. 주문서 화면은 R-3에서 만든다. 이번에는 시안 입력 파일(json)로 넣는다.
 *  - 상황 필수: 일 상태 · 연애 상태(reportInputTypes 지금 값 그대로). 빈 값 · 모르는 값이면 오류 — 신년운 브리프를 만들지 않는다.
 *  - 나의 한 줄: 종류(고민 · 소망) · 한 줄(5~60자) · 영역(6 중 하나). 영역은 낱말 표(결정론)로 미리 고르고, 고객이 고친 값이 있으면 그 값.
 *    낱말이 하나도 안 걸리면 고객이 고른다(영역 값이 없으면 오류).
 *  - 거르기: 전화 · 주소 · 주민번호 꼴은 「(가림)」으로 가린다. 욕설 · 성적 표현은 받지 않는다(오류 — 다시 쓰게).
 *    위기 낱말은 crisis(7장에 운세 답 대신 고정 안내 글 — 안내 번호는 R-3에서 공식 출처로 확인). 의료 · 법률 · 투자 결정이면 decision(답은 흐름 · 시기만).
 *  - 보관: 한 줄은 책 안에만 쓴다. 이 모듈은 한 줄을 로그 · 분석 이벤트 · 진단으로 내보내지 않는다(오류 글에도 한 줄을 넣지 않는다).
 */
import { JOB_STATUSES, RELATIONSHIP_STATUSES } from "../../report-generation/reportInputTypes";
import { AREAS, type AreaId } from "./fortune";
import { situationFromInput, type BriefJob, type BriefLove } from "./annualBrief";

export const ANNUAL_INPUT_VERSION = "annual-input-1" as const;
export const LINE_KINDS = ["고민", "소망"] as const;
export type LineKind = (typeof LINE_KINDS)[number];
export const LINE_MIN = 5, LINE_MAX = 60;
export type Masked = "전화" | "주소" | "주민번호";
export type Decision = "의료" | "법률" | "투자";

/** 거른 한 줄(책에 찍는 글은 text — 가린 뒤). */
export type AnnualLine = {
  readonly kind: LineKind;
  readonly text: string;
  readonly area: AreaId;
  readonly areaFrom: "낱말 표" | "고객";
  /** 낱말 표가 고른 값(없으면 null — 고객이 고름). */
  readonly suggested: AreaId | null;
  readonly masked: readonly Masked[];
  readonly crisis: boolean;
  readonly decision: Decision | null;
};
export type AnnualOrderInput = {
  readonly jobStatus: string; readonly relationshipStatus: string;
  readonly situation: { readonly job: BriefJob; readonly love: BriefLove };
  readonly line: AnnualLine;
};
export type AnnualInputField = "jobStatus" | "relationshipStatus" | "line.kind" | "line.text" | "line.area";
export type AnnualInputError = { readonly field: AnnualInputField; readonly why: string };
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
/** 욕설 · 성적 표현. 글자 사이 빈칸으로 피해 가는 꼴(「존 나」)도 걸고, 다른 낱말의 일부(「시발점 · 전성기 · 자위대 · 아저씨 발 · 기존 나의」)는 걸지 않는다(낱말 첫머리만). */
const REJECT: readonly RegExp[] = [
  /(?<![가-힣])씨\s*발|(?<![가-힣])씨\s*바|(?<![가-힣])시\s*발(?!점)|ㅅㅂ|ㅆㅂ|(?<![가-힣])병신|ㅂㅅ|개\s*새\s*끼|개색기|좆|(?<![가-힣])존\s*나|(?<![가-힣])지랄|미친\s*(?:놈|년)|썅|엿\s*먹/,
  /섹\s*스|야동|(?<![가-힣])자위(?!대)|성관계|(?<![가-힣])성기(?!능)|떡\s*치/,
];
/** 위기 낱말. 두 글자 낱말(자해 · 자살)은 낱말 첫머리만(「혼자 살아」는 걸지 않음), 긴 말은 글자 사이 빈칸을 허용한다(「살 기 싫 어」). 걸리면 운세 답 대신 고정 안내 글. */
const flex = (w: string) => [...w].join("\\s*");
const CRISIS: RegExp = new RegExp(`(?<![가-힣])(?:자해|자살)|${["죽고싶", "죽어버리고싶", "사라지고싶", "없어지고싶", "살기싫", "살고싶지않", "그만살고싶", "목숨을끊", "삶을끝내", "생을마감", "극단적선택", "극단적인선택", "죽음을생각", "죽을생각", "뛰어내리고싶", "손목을긋"].map(flex).join("|")}`);
/** 의료 · 법률 · 투자 결정(먼저 나온 자리). 답은 흐름 · 시기만 — 지시하지 않는다(MATERIALS-03 §1 4층). */
const DECISIONS: readonly { readonly kind: Decision; readonly re: RegExp }[] = [
  { kind: "의료", re: /수술|시술|입원|치료|진단|약을\s?(?:끊|먹|바꾸|줄이)|병원을\s?(?:옮|바꾸)/ },
  { kind: "법률", re: /소송|고소|고발|변호사|법원|재판|위자료|합의금/ },
  { kind: "투자", re: /주식|코인|비트코인|가상화폐|투자|펀드|매수|매도|대출을\s?받|청약/ },
];
export function isCrisisLine(text: string): boolean { return CRISIS.test(text); }
export function isRejectedLine(text: string): boolean { return REJECT.some(re => re.test(text)); }
export function decisionOf(text: string): Decision | null {
  const hit = DECISIONS.map(d => ({ d: d.kind, at: text.search(d.re) })).filter(x => x.at >= 0).sort((x, y) => x.at - y.at)[0];
  return hit?.d ?? null;
}
export function maskLine(text: string): { readonly text: string; readonly masked: readonly Masked[] } {
  let out = text; const masked = new Set<Masked>();
  for (const m of MASKS) out = out.replace(m.re, () => { masked.add(m.kind); return MASK_TEXT; });
  return { text: out, masked: [...masked] };
}

/** 위기 한 줄의 고정 안내 글(운세 답 대신). 안내 번호는 넣지 않는다 — R-3에서 공식 출처로 확인해 넣는다(MAT-3.1 issues). */
export const CRISIS_GUIDE = [
  "이 한 줄에는 운세로 답하지 않을게요.",
  "지금 마음이 많이 무겁다면 혼자 견디지 말고, 믿을 수 있는 사람이나 전문 상담 기관에 지금 마음을 그대로 이야기해 주세요.",
  "도움을 청하는 일은 약한 게 아니라 나를 지키는 일이에요.",
] as const;
/** 의료 · 법률 · 투자 결정 한 줄의 고정 꼬리(7장 아래). */
export const DECISION_NOTE: Readonly<Record<Decision, string>> = {
  의료: "이 답은 올해 흐름과 시기만 말해요. 몸에 관한 결정은 의료 전문가와 함께 정해 주세요.",
  법률: "이 답은 올해 흐름과 시기만 말해요. 법에 관한 결정은 법률 전문가와 함께 정해 주세요.",
  투자: "이 답은 올해 흐름과 시기만 말해요. 돈을 넣고 빼는 결정은 금융 전문가와 함께 정해 주세요.",
};

// ---------- 검증 ----------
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
  const text = typeof line.text === "string" ? line.text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "";
  const len = [...text].length;
  if (len < LINE_MIN || len > LINE_MAX) errors.push({ field: "line.text", why: `한 줄은 ${LINE_MIN}~${LINE_MAX}자로 써 주세요(지금 ${len}자).` });
  else if (isRejectedLine(text)) errors.push({ field: "line.text", why: "욕설 · 성적 표현은 받지 않아요. 다시 써 주세요." });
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
      line: { kind: line.kind as LineKind, text: masked.text, area: area!, areaFrom: picked ? "고객" : "낱말 표", suggested, masked: masked.masked, crisis: isCrisisLine(text), decision: decisionOf(text) },
    },
  };
}

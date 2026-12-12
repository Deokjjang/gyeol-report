/**
 * 신년운 책의 코드 글(작가가 쓰지 않는 글) 목록(INT-1 · INTERP-01 §2) — 화면(AnnualV2)이 그대로 찍고, 검사(interpRules)가 말투를 본다.
 *  - 값 선언 · 원리 한 줄(CODE_LINES): 계산 값 · 근거를 말하는 코드 문장 = 니다체. INT-1에서 해요 → 니다로 바꾼 글은 이것뿐이다.
 *  - 만든 방법 · 뒷장 고지(annualMade): 고정 글 = 모두 니다체(R-1.3부터 니다체 — 글은 그대로, 자리만 이 파일로 옮김).
 *  - 안내(NOTICE_LINES): 값 선언이 아닌 빈 칸 안내 — 해요체 그대로(위로 · 안내 글 쪽).
 *  - 마무리 머리 글(USE_LINES — LAY-1 10장): 쓰는 법 · 장 머리 = 해요체(INTERP-01 §2).
 *  - 이름표(LABELS — LAY-1): 소제목 · 표 머리 낱말(문장이 아님 — 말투를 보지 않는다).
 * 「이 책 읽는 법」은 guide.ts(LAY-1부터 니다체 — INT-1 결정 2), 위기 안내는 lineText.ts CRISIS_GUIDE(해요체)에 있다.
 */
import type { AnnualView } from "./annualView";
import { MUTAGEN_NAMES, STAR_NAMES } from "../../ziwei/ids";
import { NOON_LINES } from "../order/birthTimeCopy";
import { TAROT_MADE_LINE } from "./tarotSpread";

export const CODE_LINES = {
  /** 2장 원국 × 올해 표 아래 — 원리 한 줄. 뒤의 열쇠(TOUCH_KEYS)는 낱말 표(문장이 아님). */
  touchLegend: "아래 표시는 올해 글자가 그 자리와 이루는 관계입니다.",
  /** 5 · 13장 근거 접기 — 그 영역에 닿은 신호가 0일 때(판 2.2 — 영역은 5장). */
  noSignal: "올해 기둥에는 이 영역을 가리키는 신호가 없습니다.",
  /** 1장 요약 상자(좋은 달 · 쉬어 갈 달 줄) · 5장 근거 접기 — 비긴 달을 모두 적었을 때. */
  tied: "점수가 같아 모두 적었습니다.",
} as const;
export const TOUCH_KEYS = "합 = 묶임 · 충 = 부딪힘 · 형 = 엇걸림";
/** LAY-1: 나의 한 줄 장(LAY-1 12장 — R-2.1부터 13장) — 「이 장은 비워 두었어요」 → 「한 줄 답은 비워 두었어요」. */
export const NOTICE_LINES = {
  noLine: "주문서에 나의 한 줄이 없어 한 줄 답은 비워 두었어요.",
  /** INT-2 3장(출생 시간 없음): 명반이 필요한 자리(장 끝 명반 접기 자리)에만 한 줄 — 궁 · 명반 낱말 없이. */
  noTime: "출생 시간을 알면 내 자리가 보여요.",
  /** INT-5 9장: 「기록 없음」 갈래 성향이 하나라도 보이면 장 끝에 작게 한 줄(빈칸 · 「테스트를 안 해서」 같은 말 없이 — 그 성향은 MBTI · 일간 · 명궁으로 읽었다). */
  lensDeeper: "무료 성향 테스트를 하면 이 장이 더 깊어져요.",
} as const;
/** 10장 「올해를 쓰는 법」 머리 글 한 줄(해요체 — INT-5: 영역마다 무엇(운) × 어떻게(성향 · MBTI)). */
export const USE_LINES = { head: "앞에서 읽은 올해의 운과 내 결을 맞대어, 영역마다 쓰는 법 하나로 모았어요." } as const;
/** 소제목 · 표 머리 낱말(LAY-1). */
export const LABELS = {
  /** 10장: 영역 목록 뒤 두 칸(INT-5 use.year · use.self)의 소제목. */
  useYear: "올해 전체로", useSelf: "내 성향으로",
  /** 1장 요약 상자 · 5장 영역 요약표 · 9장 비교표 머리. */
  useList: "영역별 쓰는 법", areaTable: ["영역", "세기", "좋은 달"], traitTable: ["성향", "나", "친구들"],
  /** 근거 접기(장 끝 하나). */
  why: "근거 보기 ›",
  /** INT-2 3장: 네 별 표 머리(시간 있음만) · 유년 명궁 · 대한 줄 머리 · 시간 없음 소제목 · 명반 전체 접기. */
  zwTable: ["사화", "별", "떨어진 궁", "쉬운 뜻"], zwLife: "올해 유년 명궁", zwDecadal: "지금 대한", zwNoTime: "올해 네 별이 하는 일",
  zwChart: "명반 전체 · 열두 궁", zwChartLegend: "칸마다 궁 · 지지 · 주성 · 타고난 사화 · 올해 사화(굵게)", zwBody: "신궁", zwNoMajor: "주성 없음",
  /** INT-3 2장: 장 끝 근거 접기 안 대운표 머리 · 지금 표시. */
  dayunTable: "대운표", dayunNow: "지금",
} as const;

export type MadeRow = { readonly key: string; readonly label: string; readonly text: string };
/**
 * 13장 자미 기준 줄(INT-2 · INTERP-01 판 2.2 §7 — 니다체). 사화 표는 그해 천간의 표 그대로(엔진 값 — 책에 고정한 별 넷), 기준마다 표가 다른 해인지도 책 값(basis.variantYear).
 * INT-3(INT-2 결정 ④): 학파 · 배치법 이름 낱말을 뺀다 — 「명반은 태어난 날과 시각으로 세우고, 별 자리는 널리 쓰는 배치법을 따릅니다. 2027년(丁年)의 네 표시는 어느 기준으로 봐도 같습니다.」 꼴.
 * 출생 시간 없음: 별 자리(명반)를 세우지 않았다는 말만 — 궁 · 명반 낱말을 쓰지 않는다(사실 대조가 막는다).
 */
export function ziweiMadeText(z: AnnualView["ziwei"]): string {
  const table = z.rows.map(r => `${MUTAGEN_NAMES[r.mutagen].ko} ${STAR_NAMES[r.star].ko}`).join(" · ");
  const yr = `${z.year}년(${z.stem}年)`;
  const same = z.basis.variantYear ? "기준마다 달라, 널리 쓰는 사화표를 따랐습니다." : "어느 기준으로 봐도 같습니다.";
  return z.hasChart
    ? `명반은 태어난 날과 시각으로 세우고, 별 자리는 널리 쓰는 배치법을 따릅니다. ${yr}의 네 표시는 ${same} 그 네 표시는 ${table}입니다.`
    : `${yr} 네 표시는 ${table}이며, 그해 천간으로 정합니다. 네 표시는 ${same} 출생 시간이 없어 네 별이 앉은 자리는 계산하지 않았습니다.`;
}
/** 13장 명리 기준 줄(INT-3 · INT-3.1 — INTERP-01 §4 채움 판정 판 2.3 · 니다체): 지금 10년은 대운표에서, 올해 기운이 내 판에 하는 일은 조후 · 오행 판정으로만(억부 안 씀) — 판정 여섯 갈래를 적는다. */
export const MYEONGRI_MADE = "지금 10년(대운)은 태어난 달에서 출발한 대운표에서 그해의 칸을 읽습니다. 올해 기운이 내 판에 하는 일은 조후(태어난 계절에 필요한 기운)와 오행 판정(기운의 많고 적음)으로만 봅니다. 필요한 기운이 오면 채움(이미 있으면 더함), 없던 기운이 오면 빈칸 채움, 적은 기운이 오면 보탬, 가장 많은 기운이 낳는 기운이 오면 흘림, 가장 많은 기운이 또 오면 넘침으로 적고, 올해(세운)와 지금 10년(대운)은 나눠 봅니다. 억부(일간의 세고 약함)는 학파마다 판단이 갈려 쓰지 않습니다.";

/**
 * 13장 두 풀이 맞춰 보기 줄(INT-4 · INT-4.1 · INTERP-01 §23 · §24 — 니다체): 영역마다 명리 세기 × 그 영역 궁의 올해 사화(cross.ts 판정과 같은 규칙 — 겹침 + 화기 = 화기도 함께 · 1장 한 줄 아님).
 *  출생 시간 없음: 맞춰 보지 않았다는 말만 — 궁 · 명반 낱말을 쓰지 않는다(사실 대조가 막는다).
 */
export function crossMadeText(hasChart: boolean): string {
  return hasChart
    ? "명리와 자미는 영역마다 맞춰 봅니다. 그 영역의 명리 세기가 보통 이상이고 그 영역 궁에 올해 화록 · 화권 · 화과가 있으면 두 풀이가 함께 가리키는 곳으로 적습니다. 함께 가리키는 영역에 화기도 있으면 그 화기도 함께 적고, 1장의 한 줄로는 고르지 않습니다. 명리 세기가 뚜렷한데 화기가 있거나, 명리 세기가 조용 · 은은한 영역인데 화록이 있으면 두 풀이가 엇갈리는 곳으로 적습니다. 그 밖의 영역은 억지로 잇지 않습니다."
    : "출생 시간이 없어 명리와 자미를 영역마다 맞춰 보지 않았습니다.";
}
/**
 * 14장(만든 방법) 성향 · MBTI 읽기 줄(INT-5 · INTERP-01 §5.3 · §6 — 니다체): 쓰는 법의 「어떻게」는 성격 정답지 20가지 결로 읽고, 값을 찾는 차례를 적는다(how.ts howProfileOf와 같은 차례).
 *  출생 시간 없음: 명궁 주성은 시각이 있어야 정해져 차례에서 뺀다. MBTI 입력 없음: MBTI 단계 · 어긋남 문장을 뺀다(MBTI 낱말 0 — 쓰지 않은 재료는 적지 않는다, MAT-3 #12).
 */
export function howMadeText(hasHour: boolean, hasMbti: boolean): string {
  return `쓰는 법의 「어떻게」는 성격 정답지 20가지 결로 읽습니다. 결마다 값은 친구가 본 나 → 내가 답한 성향 → ${hasMbti ? "입력한 MBTI → " : ""}${hasHour ? "명궁 주성 → " : ""}일간 차례로 찾${hasMbti ? "고, 내 답과 MBTI가 어긋나면 내 답을 앞에 둡" : "습"}니다. 운과 성향의 근거가 둘 다 있을 때만 한 칸에 잇고, 성향 근거가 없는 칸은 운의 쓰는 법만 적습니다.`;
}
/**
 * 13장 만든 방법 줄(규칙표 접기 앞 · 뒤) · 뒷장 고지. 계산 기준 줄은 원국 표의 값(라벨 꼴)이라 말투 검사에서 뺀다(role label).
 * ORD-1 5: 임의 기준(정오) 책(assumed)은 계산 기준 줄 = 정오 기준 문장(니다체 — 덕짱 문구 그대로), 명리 기준 끝에 대운 · 채움이 가정이라는 한 문장.
 */
export function annualMade(v: Pick<AnnualView, "made" | "year" | "asOf" | "line" | "hasHour" | "ziwei"> & { readonly assumed?: boolean }): { readonly before: readonly MadeRow[]; readonly after: readonly MadeRow[]; readonly back: string } {
  return {
    before: [
      { key: "input", label: "재료", text: `태어난 날 · ${v.hasHour ? "시각 · " : ""}곳${v.made.facets ? `, 내가 답한 성향 ${v.made.facets}가지` : ""}${v.made.facets && v.made.friends ? ` · ${v.made.friends}의 답` : ""}${v.made.mbtiInput ? ` · 입력한 MBTI ${v.made.mbtiInput}` : ""}${v.line ? " · 주문서에 적은 나의 한 줄" : ""}입니다.` },
      { key: "chart", label: "계산 기준", text: v.assumed ? NOON_LINES.made : v.made.chartLine?.replace(/^계산 기준: /, "") ?? "" },
      { key: "luck", label: "운의 세기", text: `이 책의 운의 세기는 세운 · 월운의 십성, 원국과의 합 · 충 · 형, 신살, 12운성을 정해진 규칙표로 계산한 값입니다. 달은 절기 기준이며 ${v.year}년 입춘부터 셉니다.` },
      { key: "area", label: "영역 세기", text: "영역마다 신호가 모이는 길의 수가 달라, 같은 영역 안에서 견줘 세기를 정합니다. 영역마다 기준선을 따로 두고, 첫 기준선 아래는 「조용」으로 적습니다. 조용은 나쁘다는 뜻이 아닙니다." },
      { key: "myeongri", label: "명리 기준", text: v.assumed ? `${MYEONGRI_MADE} ${NOON_LINES.madeMyeongri}` : MYEONGRI_MADE },
      { key: "ziwei", label: "자미 기준", text: ziweiMadeText(v.ziwei) },
      { key: "cross", label: "두 풀이 맞춰 보기", text: crossMadeText(v.ziwei.hasChart) },
      { key: "how", label: v.made.mbtiInput ? "성향 · MBTI 읽기" : "성향 읽기", text: howMadeText(v.hasHour, !!v.made.mbtiInput) },
    ],
    after: [
      { key: "figure", label: "그림", text: "숫자 · 점 · 표 · 히트맵은 모두 계산값 그대로입니다. 운의 세기는 좋고 나쁨이 아니라 그 운을 가리키는 신호의 무게(점수)입니다. 영역 세기와 히트맵은 영역마다 정한 기준선으로 나눈 단계입니다." },
      { key: "tarot", label: "타로", text: TAROT_MADE_LINE },
      { key: "asOf", label: "기준일", text: `${v.asOf} 기준으로 만들었습니다. 같은 입력이면 언제 열어도 같은 값이 나옵니다.` },
      { key: "notice", label: "알림", text: "운세는 참고용 해석이며, 투자 · 의료 · 법률 판단을 대신하지 않습니다." },
    ],
    back: "사주 · 자미두수 · 올해 운 · 23가지 성향과 나의 한 줄을 바탕으로 AI가 작성했습니다.",
  };
}

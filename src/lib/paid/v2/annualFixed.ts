/**
 * 신년운 책의 코드 글(작가가 쓰지 않는 글) 목록(INT-1 · INTERP-01 §2) — 화면(AnnualV2)이 그대로 찍고, 검사(interpRules)가 말투를 본다.
 *  - 값 선언 · 원리 한 줄(CODE_LINES): 계산 값 · 근거를 말하는 코드 문장 = 니다체. INT-1에서 해요 → 니다로 바꾼 글은 이것뿐이다.
 *  - 만든 방법 · 뒷장 고지(annualMade): 고정 글 = 모두 니다체(R-1.3부터 니다체 — 글은 그대로, 자리만 이 파일로 옮김).
 *  - 안내(NOTICE_LINES): 값 선언이 아닌 빈 장 안내 — 해요체 그대로(위로 · 안내 글 쪽).
 * 「이 책 읽는 법」은 guide.ts(해요체 고정 글 — 02 §3.1), 위기 안내는 lineText.ts CRISIS_GUIDE(해요체)에 있다.
 */
import type { AnnualView } from "./annualView";

export const CODE_LINES = {
  /** 3장 기둥 그림 아래 — 원리 한 줄. 뒤의 열쇠(TOUCH_KEYS)는 낱말 표(문장이 아님). */
  touchLegend: "아래 표시는 올해 글자가 그 자리와 이루는 관계입니다.",
  /** 4 · 7장 근거 접기 — 그 영역에 닿은 신호가 0일 때. */
  noSignal: "올해 기둥에는 이 영역을 가리키는 신호가 없습니다.",
  /** 1장 좋은 달 · 쉬어 갈 달 칸, 4장 근거 접기 — 비긴 달을 모두 적었을 때. */
  tied: "점수가 같아 모두 적었습니다.",
} as const;
export const TOUCH_KEYS = "합 = 묶임 · 충 = 부딪힘 · 형 = 엇걸림";
export const NOTICE_LINES = { noLine: "주문서에 나의 한 줄이 없어 이 장은 비워 두었어요." } as const;

export type MadeRow = { readonly key: string; readonly label: string; readonly text: string };
/** 10장 만든 방법 줄(규칙표 접기 앞 · 뒤) · 뒷장 고지. 계산 기준 줄은 원국 표의 값(라벨 꼴)이라 말투 검사에서 뺀다(role label). */
export function annualMade(v: Pick<AnnualView, "made" | "year" | "asOf" | "line">): { readonly before: readonly MadeRow[]; readonly after: readonly MadeRow[]; readonly back: string } {
  return {
    before: [
      { key: "input", label: "재료", text: `태어난 날 · 시각 · 곳, 내가 답한 성향 ${v.made.facets}가지${v.made.friends ? ` · ${v.made.friends}의 답` : ""}${v.line ? " · 주문서에 적은 나의 한 줄" : ""}입니다.` },
      { key: "chart", label: "계산 기준", text: v.made.chartLine?.replace(/^계산 기준: /, "") ?? "" },
      { key: "luck", label: "운의 세기", text: `이 책의 운의 세기는 세운 · 월운의 십성, 원국과의 합 · 충 · 형, 신살, 12운성을 정해진 규칙표로 계산한 값입니다. 달은 절기 기준이며 ${v.year}년 입춘부터 셉니다.` },
      { key: "area", label: "영역 세기", text: "영역마다 신호가 모이는 길의 수가 달라, 같은 영역 안에서 견줘 세기를 정합니다. 영역마다 기준선을 따로 두고, 첫 기준선 아래는 「조용」으로 적습니다. 조용은 나쁘다는 뜻이 아닙니다." },
    ],
    after: [
      { key: "figure", label: "그림", text: "숫자 · 점 · 표 · 히트맵은 모두 계산값 그대로입니다. 운의 세기는 좋고 나쁨이 아니라 그 운을 가리키는 신호의 무게(점수)입니다. 영역 세기와 히트맵은 영역마다 정한 기준선으로 나눈 단계입니다." },
      { key: "asOf", label: "기준일", text: `${v.asOf} 기준으로 만들었습니다. 같은 입력이면 언제 열어도 같은 값이 나옵니다.` },
      { key: "notice", label: "알림", text: "운세는 참고용 해석이며, 투자 · 의료 · 법률 판단을 대신하지 않습니다." },
    ],
    back: "사주 · 올해 운 · 20가지 성향과 나의 한 줄을 바탕으로 AI가 작성했습니다.",
  };
}

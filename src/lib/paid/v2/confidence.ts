/**
 * 확신도(PAID-REDESIGN-01 2.1 · 2.2): 판정(judge.ts Judgement)이 몇 개의 「시선」에서 같은 쪽인지 센다. 계산값만 쓴다(호출 0).
 *  - 시선 넷 = 측정 · 명리 · 자미 · MBTI. 측정-나(measureSelf) · 측정-남(measureOthers)은 한 시선(측정)으로 센다.
 *    judge.ts의 출처 묶음(groups: 나 = measureSelf + mbti)과는 다른 셈이다 — 확신도는 「네 시선」 기준.
 *  - agree: 같은 쪽 시선 3~4 = 강 · 2 = 중 · 1 = 단독. split = 엇갈림(양쪽을 다 쓴다). 렌즈의 극은 judge.ts가 STRENGTH_WEIGHT로 이미 정했다.
 *  - 설계 말에 없는 두 꼴(R-1에서 정함, 보고서 기록): gap(측정 나 ↔ 친구 차이) = 「차이」, solo(한 렌즈뿐) = 「단독」. 둘 다 확신도 점을 달지 않는다.
 */
import type { Judgement, LensReading, Pole } from "../judge";
import type { Lens } from "../cards/types";

export type Sight = "measure" | "myeongri" | "ziwei" | "mbti";
/** 시선 순서 = 캔버스 일치표 열 순서(측정 · 명리 · 자미 · MBTI). */
export const SIGHTS: readonly Sight[] = ["measure", "myeongri", "ziwei", "mbti"];
export const SIGHT_OF: Readonly<Record<Lens, Sight>> = { measureSelf: "measure", measureOthers: "measure", mbti: "mbti", myeongri: "myeongri", ziwei: "ziwei" };
export const SIGHT_NAME: Readonly<Record<Sight, string>> = { measure: "측정", myeongri: "명리", ziwei: "자미", mbti: "MBTI" };

export type ConfidenceLevel = "strong" | "medium" | "split" | "gap" | "solo";
export const CONFIDENCE_LABEL: Readonly<Record<ConfidenceLevel, string>> = { strong: "강", medium: "중", split: "엇갈림", gap: "차이", solo: "단독" };

export type Confidence = {
  readonly level: ConfidenceLevel;
  readonly label: string;
  /** 기준 쪽(agree는 판정 쪽, split은 시선이 더 많은 쪽 — 같으면 +). */
  readonly pole: "+" | "-";
  /** 기준 쪽 시선(SIGHTS 순서). */
  readonly sights: readonly Sight[];
  /** 반대쪽 시선(split만). */
  readonly against: readonly Sight[];
  /** 확신도 점(●●●○ — 기준 쪽 시선 수 / 4). gap · solo는 null. */
  readonly dots: string | null;
};

const sightsOn = (lenses: readonly LensReading[], pole: Pole): Sight[] => SIGHTS.filter(s => lenses.some(l => SIGHT_OF[l.lens] === s && l.pole === pole));
const dotsOf = (n: number) => "●".repeat(n) + "○".repeat(Math.max(0, 4 - n));

/** 판정 → 확신도. pole을 주면 그 쪽을 기준으로 센다(일치표 줄이 반대 극을 기준으로 할 때 — 캔버스 「기대기」 줄). */
export function confidenceOf(j: Judgement, pole?: "+" | "-"): Confidence {
  const plus = sightsOn(j.lenses, "+"), minus = sightsOn(j.lenses, "-");
  const ref: "+" | "-" = pole ?? (j.kind === "split" ? (minus.length > plus.length ? "-" : "+") : (j.lenses.find(l => l.pole !== "mid")?.pole as "+" | "-" | undefined) ?? "+");
  const on = ref === "+" ? plus : minus, off = ref === "+" ? minus : plus;
  if (j.kind === "gap") return { level: "gap", label: CONFIDENCE_LABEL.gap, pole: ref, sights: ["measure"], against: [], dots: null };
  if (j.kind === "split") return { level: "split", label: CONFIDENCE_LABEL.split, pole: ref, sights: on, against: off, dots: null };
  const level: ConfidenceLevel = j.kind === "solo" || on.length <= 1 ? "solo" : on.length >= 3 ? "strong" : "medium";
  return { level, label: CONFIDENCE_LABEL[level], pole: ref, sights: on, against: off, dots: level === "solo" ? null : dotsOf(on.length) };
}

/** 일치표 한 줄(캔버스 「네 시선을 한 판에」): 시선마다 같은 쪽 · 반대쪽 · 말하지 않음. */
export type MatrixMark = "same" | "opposite" | "quiet";
export function matrixRow(j: Judgement, pole?: "+" | "-"): Readonly<Record<Sight, MatrixMark>> {
  const c = confidenceOf(j, pole);
  return Object.fromEntries(SIGHTS.map(s => [s, c.sights.includes(s) ? "same" : c.against.includes(s) ? "opposite" : "quiet"])) as Record<Sight, MatrixMark>;
}

/** 만든 방법 「네 시선」 줄(고객 말, R-1.1 G). 수는 판정 계산값 그대로 · 0인 항목은 뺀다. 강 · 중은 「같이 가리킨 결」 하나로 묶고 괄호에 나눈다. */
export function sightsLine(n: Readonly<Partial<Record<ConfidenceLevel, number>>>): string {
  const strong = n.strong ?? 0, medium = n.medium ?? 0;
  const inner = [strong ? `강하게 ${strong}` : "", medium ? `대체로 ${medium}` : ""].filter(Boolean).join(" · ");
  return [
    strong + medium ? `네 시선이 같이 가리킨 결 ${strong + medium}(${inner})` : "",
    n.split ? `장면에 따라 달라지는 결 ${n.split}` : "",
    n.gap ? `나와 친구가 다르게 본 결 ${n.gap}` : "",
    n.solo ? `한 시선만 본 결 ${n.solo}` : "",
  ].filter(Boolean).join(" · ");
}

/**
 * paid v1 명리 원국: 운영 calculateSaju와 같은 분석 단계를, 새 시간 모듈(src/lib/paid/time)이 정한 시간 문맥으로 돈다.
 * 운영 함수는 기본 정책(127.5° · Asia/Seoul) 고정이라 새로 부르지 않고 단계만 같게 쓴다 — 출생지 모름이면 운영과 결과가 같다(tests/unit/paid/saju.test.ts 대조).
 * 음력 입력은 time 모듈이 KASI로 이미 양력으로 바꿨다(converted에 원 음력을 남긴다).
 */
import { analyzeFullElements, analyzeFullTenGods, analyzeVisibleYinYang } from "@/lib/saju/analyze";
import { analyzeRelations } from "@/lib/saju/relations";
import { detectShinsal } from "@/lib/saju/shinsal";
import { analyzeSajuStructure } from "@/lib/saju/structureAnalysis";
import type { SajuCalcResult } from "@/lib/saju/types";
import type { PaidBirthTime } from "./time/resolve";

const BIRTH_TIME_UNKNOWN_NOTICE = "출생시간을 모르면 년·월·일주 중심으로 분석됩니다.";
const fmt = (r: { pair: readonly [string, string]; positions: readonly [string, string] }) => `${r.positions[0]}-${r.positions[1]}:${r.pair[0]}${r.pair[1]}`;

export function paidSaju(t: PaidBirthTime, gender: "MALE" | "FEMALE"): SajuCalcResult {
  const { year, month, day, hour } = t.context.confirmed;
  if (!year || !month || !day) throw new Error("원국을 하나로 정하지 못했다(절기 경계)");
  const pillars = { year, month, day, ...(hour ? { hour } : {}) };
  const relationAnalysis = analyzeRelations(pillars);
  const lunar = t.input.calendar === "lunar";
  const input = {
    birthDate: t.clock?.date ?? t.solarDate, ...(t.clock ? { birthTime: t.clock.time } : {}), birthTimeUnknown: t.clock === null,
    calendarType: "SOLAR", gender, timezone: "Asia/Seoul",
  } as unknown as SajuCalcResult["input"];
  const base = {
    input, calculationVersion: t.context.calendarVersion, birthTimeContext: t.context,
    converted: { solarDate: t.solarDate, ...(lunar ? { lunarDate: t.input.date, isLeapMonth: t.input.leapMonth === true } : {}) },
    pillars, dayMaster: pillars.day.stem, tenGods: analyzeFullTenGods(pillars), elements: analyzeFullElements(pillars), yinYang: analyzeVisibleYinYang(pillars),
    relations: { stemCombinations: relationAnalysis.stemCombinations.map(fmt), branchCombinations: relationAnalysis.branchCombinations.map(fmt), branchClashes: relationAnalysis.branchClashes.map(fmt) },
    shinsal: detectShinsal(pillars), notices: t.clock === null ? [BIRTH_TIME_UNKNOWN_NOTICE] : [],
  } as Omit<SajuCalcResult, "structureAnalysis">;
  return { ...base, structureAnalysis: analyzeSajuStructure(base) } as SajuCalcResult;
}

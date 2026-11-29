/**
 * paid v1 P1-8 자미 대조용 명반 덤프(API 0). 시간 대조표와 같은 사례를 출생지 태양시 정책으로 명반을 내서
 * 골든 출처(fortel-ziweidoushu, 중주파)에 같은 음력 날짜 · 시진을 넣어 비교할 재료를 만든다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/ziwei-cases.ts <출력 json>
 */
import { writeFileSync } from "node:fs";
import { computeZiweiChart } from "@/lib/ziwei/chart";
import { ZH_BRANCH, ZH_STAR, ZH_FIVE_CLASS } from "@/lib/ziwei/ids";
import { paidPolicy, type BirthPlace } from "@/lib/paid/time/policy";
import { resolvePaidBirthTime } from "@/lib/paid/time/resolve";

const out = process.argv[2];
if (!out) throw new Error("usage: ziwei-cases.ts <out.json>");
const zhOf = <T extends string>(table: Readonly<Record<string, T>>) => Object.fromEntries(Object.entries(table).map(([zh, id]) => [id, zh])) as Record<T, string>;
const STAR_ZH = zhOf(ZH_STAR), BRANCH_ZH = zhOf(ZH_BRANCH), CLASS_ZH = zhOf(ZH_FIVE_CLASS);

const kr = (name: string, lat: number, lon: number): BirthPlace => ({ kind: "kr", code: "-", sido: "-", name, lat, lon });
const abroad = (name: string, lat: number, lon: number, zone: string): BirthPlace => ({ kind: "abroad", id: 0, country: "-", name, lat, lon, zone });
const SEOUL = kr("서울", 37.566, 126.9784), BUSAN = kr("부산", 35.10168, 129.03004);
const CASES = [
  { id: "P1", date: "1999-03-14", time: "08:20", gender: "FEMALE", place: SEOUL },
  { id: "P2", date: "2001-11-02", time: "23:40", gender: "MALE", place: BUSAN },
  { id: "P4", date: "1998-05-09", time: "14:10", gender: "MALE", place: abroad("로스앤젤레스", 34.05223, -118.24368, "America/Los_Angeles") },
  { id: "T1", date: "1958-08-15", time: "06:50", gender: "FEMALE", place: SEOUL },
  { id: "T2", date: "1987-07-01", time: "00:20", gender: "MALE", place: SEOUL },
  { id: "E1", date: "2000-11-03", time: "09:20", gender: "FEMALE", place: SEOUL },
  { id: "E2", date: "2010-02-11", time: "11:29", gender: "MALE", place: BUSAN },
  { id: "E3", date: "1985-11-01", time: "23:25", gender: "FEMALE", place: kr("목포", 34.81226, 126.39179) },
  { id: "E4", date: "1990-05-14", time: "07:27", gender: "MALE", place: kr("강릉", 37.7519, 128.87825) },
  { id: "E5", date: "2023-03-21", time: "05:00", gender: "FEMALE", place: kr("제주", 33.44223, 126.52926) },
  { id: "O1", date: "1975-12-25", time: "07:10", gender: "MALE", place: abroad("뉴욕", 40.71427, -74.00597, "America/New_York") },
  { id: "O2", date: "2002-06-30", time: "22:50", gender: "FEMALE", place: abroad("시드니", -33.86785, 151.20732, "Australia/Sydney") },
] as const;

const rows = CASES.map(c => {
  const t = resolvePaidBirthTime({ date: c.date, calendar: "solar", time: c.time, place: c.place });
  const chart = computeZiweiChart({ birthDate: c.date, birthTime: c.time, birthTimeUnknown: false, gender: c.gender }, "2026-11-30", paidPolicy(c.place));
  const majors: Record<string, string> = {};
  for (const s of chart.stars) if (s.kind === "major") majors[STAR_ZH[s.id]] = BRANCH_ZH[s.branch];
  return {
    id: c.id, input: `${c.date} ${c.time} ${c.place.kind === "unknown" ? "-" : c.place.name}`, gender: c.gender,
    sajuDayHour: `${t.pillars.day} ${t.pillars.hour}`,
    lunar: { year: chart.birth.lunar.year, month: chart.birth.month, day: chart.birth.day, leap: chart.birth.lunar.leap },
    hourBranchZh: BRANCH_ZH[chart.birth.hourBranch], yearGanzhi: `${chart.year.stem}${chart.year.branch}`,
    lifeBranch: BRANCH_ZH[chart.lifePalace.branch], bodyBranch: BRANCH_ZH[chart.bodyPalace.branch], fiveClass: CLASS_ZH[chart.fiveClass.id],
    majors, mutagens: chart.mutagens.map(m => ({ mutagen: m.mutagen, star: STAR_ZH[m.star], schoolVariant: m.schoolVariant })),
  };
});
writeFileSync(out, JSON.stringify(rows, null, 2));
console.log(rows.map(r => `${r.id} 음${r.lunar.year}-${r.lunar.month}-${r.lunar.day}${r.lunar.leap ? "윤" : ""} ${r.hourBranchZh}時 命${r.lifeBranch} 身${r.bodyBranch} ${r.fiveClass}`).join("\n"));

/**
 * paid v1 P1-11 가상 인물 표준 세트 표(API 0): 출생 → 시간 모듈 · 원국 · 자미 요약, 가짜 측정 스냅샷 값.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/people-table.ts <출력 md> [<출력 json>]
 */
import { writeFileSync } from "node:fs";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { FACET_IDS, FACET_TEXT, HIDDEN_FACETS, WORDS } from "@/lib/paid/measure/snapshot";
import { paidPolicy } from "@/lib/paid/time/policy";
import { resolvePaidBirthTime } from "@/lib/paid/time/resolve";
import { computeZiweiChart } from "@/lib/ziwei/chart";

const [mdPath, jsonPath] = process.argv.slice(2);
if (!mdPath) throw new Error("usage: people-table.ts <out.md> [out.json]");
const r1 = (x: number | null | undefined) => (x == null ? "—" : String(Math.round(x)));
const L: string[] = ["# 가상 인물 표준 세트와 측정 가짜 데이터 (P1-11)", "", "코드: `src/lib/paid/people.ts` · `src/lib/paid/measure/fixture.ts`(무료 엔진과 같은 셈 — 레벨 0~3 → 0·33·67·100, 남이 본 나 = 사람 단위 가중 평균 n/(n+1)). 이름(callName)은 P1에서 정함.", ""];
L.push("| 인물 | 이름 | 출생 | 원국(새 시간 모듈) | 자미 명궁 · 오행국 | 안내 | 메모 |", "| --- | --- | --- | --- | --- | --- | --- |");
const dump: unknown[] = [];
for (const p of STANDARD_PEOPLE) {
  const t = resolvePaidBirthTime(p.birth);
  const pl = t.pillars;
  let zw = "뺌(시간 모름)";
  if (p.birth.time) {
    const c = computeZiweiChart({ birthDate: t.solarDate, birthTime: p.birth.time, birthTimeUnknown: false, gender: p.gender }, "2026-11-30", paidPolicy(p.birth.place));
    const life = c.palaces.find(x => x.id === "myeong")!;
    zw = `命 ${c.lifePalace.branch} ${life.majors.length ? life.majors.join("·") : `공궁(${life.borrowFrom})`} · ${c.fiveClass.id}`;
  }
  const place = p.birth.place.kind === "unknown" ? "모름" : p.birth.place.name;
  L.push(`| ${p.id} | ${p.callName} | ${p.gender === "MALE" ? "남" : "여"} ${p.birth.date} ${p.birth.time ?? "시간 모름"} ${place} | ${pl.year} ${pl.month} ${pl.day} ${pl.hour ?? "—"} | ${zw} | ${[...t.chartLines, ...t.notes].join(" ") || "—"} | ${p.note} |`);
  dump.push({ id: p.id, callName: p.callName, time: { pillars: pl, chartLines: t.chartLines, notes: t.notes, methods: t.methods ?? null }, snapshot: p.snapshot });
}
L.push("", "## 측정(내가 본 나 / 남이 본 나, %)", "", `| 면 | ${STANDARD_PEOPLE.map(p => p.id).join(" | ")} |`, `| --- | ${STANDARD_PEOPLE.map(() => "---").join(" | ")} |`);
for (const f of FACET_IDS) {
  const cells = STANDARD_PEOPLE.map(p => {
    const s = p.snapshot!.data;
    return HIDDEN_FACETS.includes(f) ? r1(s.self[f]) : `${r1(s.self[f])} / ${r1(s.others[f])}`;
  });
  L.push(`| ${FACET_TEXT[f].name}${HIDDEN_FACETS.includes(f) ? "(나만)" : ""} | ${cells.join(" | ")} |`);
}
L.push(`| 친구 수(가까운 사이 · 친구 · 아는 사이) | ${STANDARD_PEOPLE.map(p => { const s = p.snapshot!.data; return `${s.people} (${s.peopleByCloseness[3]} · ${s.peopleByCloseness[2]} · ${s.peopleByCloseness[1]})`; }).join(" | ")} |`);
L.push(`| 면별 답 수(17면 각) | ${STANDARD_PEOPLE.map(p => p.snapshot!.data.answersByFacet.soc).join(" | ")} |`);
L.push(`| 내 단어 | ${STANDARD_PEOPLE.map(p => p.snapshot!.data.selfWords.map(i => WORDS[i]).join(" · ")).join(" | ")} |`);
L.push(`| 친구 단어(횟수) | ${STANDARD_PEOPLE.map(p => p.snapshot!.data.friendWords.map(w => `${WORDS[w.word]} ${w.count}`).join(" · ") || "—").join(" | ")} |`);
L.push(`| MBTI | ${STANDARD_PEOPLE.map(p => p.snapshot!.data.mbti ?? "—").join(" | ")} |`);
writeFileSync(mdPath, L.join("\n") + "\n");
if (jsonPath) writeFileSync(jsonPath, JSON.stringify(dump, null, 2));
console.log("ok", STANDARD_PEOPLE.length);

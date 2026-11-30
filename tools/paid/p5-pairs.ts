/**
 * P5 1회차 인물 고르기(호출 0, S4-r3 답 4): 상품마다 그 상품이 쓰는 재료에서 서로 가장 다른 2명.
 * 점수 = 상품이 쓰는 재료 칸마다 다르면 더한다(무게는 아래 W — 렌즈가 통째로 빠지는 차이(시간 모름 → 자미 없음)를 2로, 나머지 1, 측정 면은 반대 극 2 · 극 대 가운데 1).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/p5-pairs.ts 2027
 * 쓰기: ~/Desktop/gyeol-review/paid-01/P5/pairs.md
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { writerKnowledge } from "@/lib/writer/publish";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { dayunOf } from "@/lib/paid/sheet";
import { STAR_NAMES } from "@/lib/ziwei/ids";
import { getTenGod } from "@/lib/saju/tenGods";
import { HIDDEN_STEMS } from "@/lib/saju/constants";
import type { EarthlyBranch, HeavenlyStem, TenGod } from "@/lib/saju/types";

const seunYear = Number(process.argv[2] ?? 2027);
const GROUP_OF: Readonly<Record<TenGod, string>> = { 比肩: "비겁", 劫財: "비겁", 食神: "식상", 傷官: "식상", 偏財: "재성", 正財: "재성", 偏官: "관성", 正官: "관성", 偏印: "인성", 正印: "인성" };
const GKEY: Readonly<Record<string, string>> = { 비겁: "PEER", 식상: "OUTPUT", 재성: "WEALTH", 관성: "OFFICER", 인성: "RESOURCE" };
const STEMS = "甲乙丙丁戊己庚辛壬癸", BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const yearGanji = (y: number) => STEMS[(y - 4) % 10] + BRANCHES[(y - 4) % 12];

type F = { id: string; label: string; m: PersonMaterial };
const people: F[] = STANDARD_PEOPLE.map(p => { const m = assemblePerson(p, "2026-11-30", writerKnowledge().version); return { id: p.id, label: `${p.id} ${p.callName}`, m }; });
const status = (m: PersonMaterial, g: string) => { const c = m.cards.find(x => x.key === `paid:tenGodBalance:${GKEY[g]}:NONE`); return c ? (c.basis.hidden ? "숨음" : "없음") : "있음"; };
const pole = (x: number | null | undefined) => (x === null || x === undefined ? null : x >= 60 ? "+" : x <= 39 ? "-" : "mid");
const facetDiff = (a: PersonMaterial, b: PersonMaterial, fs: readonly string[]) => fs.reduce((s, f) => {
  const pa = pole((a.measure?.facets as Record<string, { self: { pct: number } | null }> | undefined)?.[f]?.self?.pct), pb = pole((b.measure?.facets as Record<string, { self: { pct: number } | null }> | undefined)?.[f]?.self?.pct);
  if (!pa || !pb || pa === pb) return s; return s + (pa !== "mid" && pb !== "mid" ? 2 : 1);
}, 0);
const mbtiDiff = (a: PersonMaterial, b: PersonMaterial) => { const x = a.person.snapshot?.data.mbti ?? "", y = b.person.snapshot?.data.mbti ?? ""; return [...x].filter((c, i) => c !== y[i]).length; };
const othersLens = (m: PersonMaterial) => Boolean(m.measure && Object.values(m.measure.facets).some(f => f.others));
const palace = (m: PersonMaterial, id: string) => (m.ziwei ? (m.ziwei.palaces.find(p => p.id === id)?.majors ?? []).map(s => STAR_NAMES[s].ko).join("·") || "빈 궁" : null);
const dayunGroups = (m: PersonMaterial) => { const d = dayunOf(m, 2026); if (!d.ok || !d.current) return "—"; const dm = m.saju.dayMaster; const br = d.current.ganji[1] as EarthlyBranch; return `${GROUP_OF[getTenGod(dm, d.current.ganji[0] as HeavenlyStem)]}·${GROUP_OF[getTenGod(dm, HIDDEN_STEMS[br].find(h => h.kind === "MAIN")!.stem as HeavenlyStem)]}`; };
const seun = (m: PersonMaterial) => { const g = yearGanji(seunYear), dm = m.saju.dayMaster; return `${GROUP_OF[getTenGod(dm, g[0] as HeavenlyStem)]}·${GROUP_OF[getTenGod(dm, HIDDEN_STEMS[g[1] as EarthlyBranch].find(h => h.kind === "MAIN")!.stem as HeavenlyStem)]}`; };
const spouse = (m: PersonMaterial) => status(m, m.person.gender === "MALE" ? "재성" : "관성");
const dohwa = (m: PersonMaterial) => (m.saju as unknown as { shinsal: { code: string }[] }).shinsal.some(s => s.code === "DOHWASAL" || s.code === "TWELVE_NYEONSAL");
/** 명리 대운 방향: 양남 · 음녀 순행, 음남 · 양녀 역행(연간 음양 × 성별). */
const dayunDir = (m: PersonMaterial) => ((STEMS.indexOf(m.saju.pillars.year.stem) % 2 === 0) === (m.person.gender === "MALE") ? "순" : "역");
const neq = (x: unknown, y: unknown) => (JSON.stringify(x) !== JSON.stringify(y) ? 1 : 0);
const timeDiff = (a: PersonMaterial, b: PersonMaterial) => (Boolean(a.ziwei) !== Boolean(b.ziwei) ? 2 : 0);
const both = (a: PersonMaterial, b: PersonMaterial, f: (m: PersonMaterial) => unknown) => (a.ziwei && b.ziwei ? neq(f(a), f(b)) : 0);

type Product = { key: string; name: string; parts: readonly [string, (a: PersonMaterial, b: PersonMaterial) => number][] };
const common = (gender: boolean, mbti: boolean, others: boolean): [string, (a: PersonMaterial, b: PersonMaterial) => number][] => [
  ["시간(자미 있음/없음) ×2", timeDiff], ...(mbti ? [["MBTI 글자 수", mbtiDiff] as [string, (a: PersonMaterial, b: PersonMaterial) => number]] : []),
  ...(gender ? [["성별", (a: PersonMaterial, b: PersonMaterial) => neq(a.person.gender, b.person.gender)] as [string, (a: PersonMaterial, b: PersonMaterial) => number]] : []),
  ...(others ? [["남 렌즈 있음/없음", (a: PersonMaterial, b: PersonMaterial) => neq(othersLens(a), othersLens(b))] as [string, (a: PersonMaterial, b: PersonMaterial) => number]] : []),
];
const PRODUCTS: readonly Product[] = [
  { key: "career_money_study", name: "커리어", parts: [...common(true, true, true), ["관성 · 재성 · 식상 상태", (a, b) => ["관성", "재성", "식상"].reduce((s, g) => s + neq(status(a, g), status(b, g)), 0)], ["지금 대운 십성 묶음", (a, b) => neq(dayunGroups(a), dayunGroups(b))], ["관록 · 재백 · 천이 주성(둘 다 자미)", (a, b) => ["gwanrok", "jaebaek", "cheoni"].reduce((s, p) => s + both(a, b, m => palace(m, p)), 0)], ["측정 계획 · 추진 · 주도 · 탐구 · 얻기 · 지키기", (a, b) => facetDiff(a, b, ["plan", "drive", "lead", "inq", "gain", "guard"])]] },
  { key: "love_marriage_child", name: "연애", parts: [...common(true, true, true), ["배우자성 상태", (a, b) => neq(spouse(a), spouse(b))], ["배우자궁(일지)", (a, b) => neq(a.saju.pillars.day.branch, b.saju.pillars.day.branch)], ["도화", (a, b) => neq(dohwa(a), dohwa(b))], ["부처 · 복덕 주성(둘 다 자미)", (a, b) => ["bucheo", "bokdeok"].reduce((s, p) => s + both(a, b, m => palace(m, p)), 0)], ["측정 확인 · 거리 · 공감 · 감정 · 분위기 · 회복", (a, b) => facetDiff(a, b, ["check", "dist", "emp", "emo", "mood", "cope"])]] },
  { key: "saju_mbti_compatibility", name: "궁합(한 쌍 두 방향)", parts: [...common(true, true, true), ["일지", (a, b) => neq(a.saju.pillars.day.branch, b.saju.pillars.day.branch)], ["일간 오행", (a, b) => neq(Math.floor(STEMS.indexOf(a.saju.dayMaster) / 2), Math.floor(STEMS.indexOf(b.saju.dayMaster) / 2))], ["측정 17면(친구도 답하는 면)", (a, b) => facetDiff(a, b, ["soc", "lead", "emp", "trust", "plan", "drive", "imag", "inq", "emo", "worry", "check", "dist", "mood", "cope", "tease", "selfdp", "adapt"])]] },
  { key: "annual_fortune", name: "세운", parts: [...common(true, false, false), [`${seunYear} 세운 십성 묶음`, (a, b) => neq(seun(a), seun(b))], ["측정 얻기 · 지키기 · 걱정", (a, b) => facetDiff(a, b, ["gain", "guard", "worry"])]] },
  { key: "major_fortune", name: "대운", parts: [...common(true, false, false), ["지금 대운 십성 묶음", (a, b) => neq(dayunGroups(a), dayunGroups(b))], ["대운 방향(순 · 역)", (a, b) => neq(dayunDir(a), dayunDir(b))]] },
];
const pairs: [F, F][] = [];
for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) pairs.push([people[i], people[j]]);
const L = [`# P5 1회차 인물 고르기 (호출 0, 세운 ${seunYear}년 ${yearGanji(seunYear)})`, "", "상품이 쓰는 재료 칸마다 다르면 점수를 더한다. 시간 모름(자미 렌즈가 빠짐)은 2, 측정 면은 반대 극 2 · 극 대 가운데 1, 나머지 칸은 1.", "",
  "## 사람별 재료", "", "| 인물 | 성별 | 시간 | MBTI | 남 렌즈 | 관성 · 재성 · 식상 | 배우자성 | 일지 | 도화 | 지금 대운 · 방향 | 세운 | 관록 · 재백 · 천이 | 부처 · 복덕 |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ...people.map(({ label, m }) => `| ${label} | ${m.person.gender === "MALE" ? "남" : "여"} | ${m.ziwei ? "앎" : "모름"} | ${m.person.snapshot?.data.mbti ?? "—"} | ${othersLens(m) ? "있음" : "없음"} | ${["관성", "재성", "식상"].map(g => status(m, g)).join(" · ")} | ${m.person.gender === "MALE" ? "재성" : "관성"} ${spouse(m)} | ${m.saju.pillars.day.branch} | ${dohwa(m) ? "있음" : "없음"} | ${dayunGroups(m)} · ${dayunDir(m)} | ${seun(m)} | ${["gwanrok", "jaebaek", "cheoni"].map(p => palace(m, p) ?? "—").join(" / ")} | ${["bucheo", "bokdeok"].map(p => palace(m, p) ?? "—").join(" / ")} |`), ""];
for (const pr of PRODUCTS) {
  const scored = pairs.map(([a, b]) => ({ a, b, parts: pr.parts.map(([n, f]) => [n, f(a.m, b.m)] as const) })).map(x => ({ ...x, total: x.parts.reduce((s, [, v]) => s + v, 0) })).sort((x, y) => y.total - x.total);
  L.push(`## ${pr.name} (${pr.key})`, "", `| 짝 | 합계 | ${pr.parts.map(([n]) => n).join(" | ")} |`, `| --- | --- | ${pr.parts.map(() => "---").join(" | ")} |`, ...scored.map(x => `| ${x.a.id}–${x.b.id} | **${x.total}** | ${x.parts.map(([, v]) => v).join(" | ")} |`), "", `고름: **${scored[0].a.label} · ${scored[0].b.label}** (${scored[0].total}${scored[1].total === scored[0].total ? ` — ${scored[1].a.id}–${scored[1].b.id}와 같음` : ""})`, "");
}
mkdirSync(join(homedir(), "Desktop", "gyeol-review", "paid-01", "P5"), { recursive: true });
writeFileSync(join(homedir(), "Desktop", "gyeol-review", "paid-01", "P5", "pairs.md"), L.join("\n"));
console.log(L.join("\n"));

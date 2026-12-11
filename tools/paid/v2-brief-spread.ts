/**
 * MAT-3 4 — 책 사이 측정(SELECT-01 §7, 글 없이 고르기만). 합성 출생 200명(v2-fortune-spread와 같은 씨앗 · 1985~2005년 · 엔진 calculateSaju) × 2027에
 * 상황(일 상태 6 × 연애 상태 3)을 고정 씨앗으로 고르게 돌려 주고, 측정 면 12개 · 운명 카드도 고정 씨앗으로 정해 브리프(src/lib/paid/v2/annualBrief.ts)를 만든다. 호출 0.
 * 잰다: 빈 칸 · 같은 단위 · 조건 어긋남(모두 0이어야) · 옛 장면 비율 · 조용한 영역 수 · 두 책이 함께 쓴 단위 비율(무작위 쌍 평균 · 같은 일간 쌍 평균 · 상위 5%).
 * 목표는 정하지 않는다(값을 보고 설계 창이 정한다).
 * MAT-3.1: 상황은 늘 배정한다(상황 필수 — SELECT-02 §1). 나의 한 줄도 고정 씨앗으로 정한다(종류 2 × 영역 6, 예문은 영역마다 둘 — 입력 검증 parseAnnualInput을 지난다).
 *   같은 사람을 상황 모름으로 넣으면 입력 검증 · 브리프 둘 다 오류로 막히는지(막힌 수)를 함께 낸다.
 *   한 줄 20명마다 1명은 위기 낱말 한 줄, 1명은 의료 · 법률 · 투자 결정 한 줄(돌아가며)로 바꿔 7 · 8 · 9장 갈래도 잰다.
 *   더 잰다(MAT-3.1 5): 영역 카드 장면 수가 need(2)보다 적은 카드 · 해 볼 것이 첫 장면과 같은 신호인 비율 · 생활 장면이 간 곳 · 닿은 영역 밖 단위(순위 100+) · 위로 칸 갈래 · 큰 흐름 문단 수.
 * 함께 쓴 비율(한 쌍) = 두 책이 함께 쓴 단위 수 ÷ 두 책 단위 수의 평균(= 2|A∩B| / (|A| + |B|)). 운명 카드(T1)는 카드가 같을 때만 겹치므로 「T1 빼고」도 함께 낸다.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-brief-spread.ts <출력 폴더> [--year 2027] [--n 200]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { calculateSaju } from "@/lib/saju/calculateSaju";
import { computeFortune, fortuneInputOf, AREAS } from "@/lib/paid/v2/fortune";
import { buildAnnualBrief, briefPool, briefProblems, isLifeScene, SITUATION_KO, UNKNOWN_SITUATION, type AnnualBrief, type BriefJob, type BriefLove, type BriefProblemKind, type BriefSituation } from "@/lib/paid/v2/annualBrief";
import { parseAnnualInput, type AnnualLine } from "@/lib/paid/v2/annualInput";
import { safetyNetInputOf } from "./v2-brief";
import { computeZiweiChart } from "@/lib/ziwei/chart";
import { annualZiweiOf } from "@/lib/paid/v2/ziwei";
import { myeongriOfBirth } from "./v2-myeongri-fix";
import { GROUP_FACETS, type MeasureRow } from "@/lib/paid/v2/annualView";
import { TAROT_DRAW_VERSION, type TarotDraw } from "@/lib/paid/v2/tarot";

const args = process.argv.slice(2);
const out = args[0];
if (!out) throw new Error("출력 폴더를 주세요");
const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const YEAR = Number(opt("--year", "2027")), N = Number(opt("--n", "200")), SEED = Number(opt("--seed", "20261208"));
/** 자미 명반 기준일(엔진 computeZiweiChart asOf — 합성 표본 고정). */
const ZW_AS_OF = "2026-12-09";

/** mulberry32 — 고정 씨앗 의사 난수(사람 데이터 아님, 시험용 표본 만들기). */
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const JOBS: BriefJob[] = ["employee", "job_seeker", "student", "business", "freelancer", "other"];
const LOVES: BriefLove[] = ["single", "dating", "married"];
const FACETS = [...new Set(Object.values(GROUP_FACETS).flat())];
/** 브리프 상황 → 주문서 지금 값(입력 검증을 지나게). */
const RAW_JOB: Readonly<Record<BriefJob, string>> = { employee: "employee", job_seeker: "job_seeker", student: "student", business: "self_employed", freelancer: "freelancer", other: "other" };
/** 합성 한 줄: 영역마다 고민 · 소망 예문(낱말 표가 그 영역을 고르는 글). */
const LINES: Readonly<Record<string, readonly [string, string]>> = {
  work: ["올해 이직해도 될까요?", "자격증 공부를 끝내고 싶어요"], money: ["월급만으로 생활이 빠듯해요", "올해는 목돈을 모으고 싶어요"],
  love: ["소개팅이 잘 안 돼요", "좋은 인연을 만나고 싶어요"], people: ["직장 동료와 사이가 불편해요", "친구들과 더 가까워지고 싶어요"],
  condition: ["번아웃이 온 것 같아요", "운동을 꾸준히 하고 싶어요"], change: ["올해 이사를 가도 될까요?", "해외로 떠나 보고 싶어요"],
};
/** 갈래 한 줄: 위기 낱말(영역은 고객이 고른 컨디션) · 결정 셋(투자 = 돈 · 의료 = 고객이 고른 컨디션 · 법률 = 사랑). */
const CRISIS_LINE = { kind: "고민", text: "요즘은 그냥 사라지고 싶다는 생각만 들어요", area: "condition" } as const;
const DECISION_LINES = [
  { kind: "고민", text: "주식 투자를 시작해도 될까요?" },
  { kind: "고민", text: "수술 날짜를 언제로 잡을지 고민이에요", area: "condition" },
  { kind: "고민", text: "전 남자친구에게 소송을 걸어도 될까요?" },
] as const;
const PROBLEM_KINDS: readonly BriefProblemKind[] = ["빈 칸", "같은 단위", "조건 어긋남", "쓰는 법 둘", "같은 신호 같은 영역 · 종류", "영역 카드 첫 장면", "해 볼 것 신호", "신호 묶음", "위로 칸", "7장 칸", "8장 칸", "9장 칸"];

type Person = { id: number; birth: string; natal: string; dayStem: string; sit: BriefSituation; line: AnnualLine; brief: AnnualBrief; ids: Set<string>; idsNoT1: Set<string> };

function main() {
  const rnd = mulberry32(SEED), from = Date.UTC(1985, 0, 1), to = Date.UTC(2005, 11, 31);
  const pad = (n: number) => String(n).padStart(2, "0");
  // 상황은 18가지를 고르게: 0..N-1에 (i mod 18)을 주고 씨앗으로 섞는다.
  const combos = JOBS.flatMap(job => LOVES.map(love => ({ job, love })));
  const sitRnd = mulberry32(SEED + 1), order = Array.from({ length: N }, (_, i) => combos[i % combos.length]);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(sitRnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const mRnd = mulberry32(SEED + 2), lRnd = mulberry32(SEED + 3);
  const people: Person[] = [];
  let blockedInput = 0, blockedBrief = 0, blockedCrisis = 0;
  for (let i = 0; i < N; i++) {
    const d = new Date(from + Math.floor(rnd() * ((to - from) / 86400000 + 1)) * 86400000);
    const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, time = `${pad(Math.floor(rnd() * 24))}:${pad(Math.floor(rnd() * 60))}`;
    // INT-2: 성별 뽑기를 앞으로 꺼냄(같은 자리의 rnd() 한 번 — 표본은 그대로). 자미 값은 같은 출생으로 엔진이 계산(3장 칸).
    const gender = rnd() < 0.5 ? "MALE" as const : "FEMALE" as const;
    const r = calculateSaju({ birthDate: date, birthTime: time, birthTimeUnknown: false, calendarType: "SOLAR", timezone: "Asia/Seoul", gender });
    const ziwei = annualZiweiOf(computeZiweiChart({ birthDate: date, birthTime: time, birthTimeUnknown: false, gender }, ZW_AS_OF), YEAR, "spread-seed", () => new Date(`${ZW_AS_OF}T00:00:00.000Z`));
    const natal = { year: r.pillars.year, month: r.pillars.month, day: r.pillars.day, hour: r.pillars.hour ?? null };
    const fortune = computeFortune(fortuneInputOf(natal, YEAR));
    // INT-3: 명리 값(2장 단계 칸)도 같은 출생으로 엔진이 계산.
    const myeongri = myeongriOfBirth({ date, time, gender }, natal, YEAR, "spread-seed", () => new Date(`${ZW_AS_OF}T00:00:00.000Z`));
    const measure: MeasureRow[] = FACETS.map(facet => ({ facet, me: 5 + Math.floor(mRnd() * 91), friend: null }));
    const tarot: TarotDraw = { version: TAROT_DRAW_VERSION, n: Math.floor(mRnd() * 22), reversed: mRnd() < 0.5, drawnAt: "2026-12-09T00:00:00.000Z", by: "spread-seed" };
    const key = `annual:S${i + 1}:${YEAR}`, sit = order[i];
    const areaId = AREAS[Math.floor(lRnd() * AREAS.length)].id, kindI = lRnd() < 0.5 ? 0 : 1;
    const rawLine = i % 20 === 7 ? CRISIS_LINE : i % 20 === 13 ? DECISION_LINES[Math.floor(i / 20) % DECISION_LINES.length] : { kind: kindI ? "소망" : "고민", text: LINES[areaId][kindI] };
    // 위기 한 줄(SELECT-03 §1)은 주문서에서 막힌다(code crisis) — 막힌 수를 세고, 책 칸은 안전망(고정 안내)으로 잰다.
    const rawIn = { jobStatus: RAW_JOB[sit.job!], relationshipStatus: sit.love!, line: rawLine };
    const first = parseAnnualInput(rawIn);
    if (rawLine === CRISIS_LINE && !first.ok && first.errors[0]?.code === "crisis") blockedCrisis++;
    const parsed = rawLine === CRISIS_LINE ? { ok: true as const, input: safetyNetInputOf(rawIn) } : first;
    if (!parsed.ok) throw new Error(`합성 입력 오류 S${i + 1}: ${parsed.errors.map(e => e.field).join(",")}`);
    const { line } = parsed.input;
    const brief = buildAnnualBrief({ key, callName: `S${i + 1}`, fortune, situation: parsed.input.situation, measure, tarot, line, ziwei, myeongri });
    // 같은 사람을 상황 모름으로: 입력 검증 · 브리프 둘 다 막혀야 한다.
    if (!parseAnnualInput({ jobStatus: "", relationshipStatus: "", line: rawLine }).ok) blockedInput++;
    try { buildAnnualBrief({ key, callName: `S${i + 1}`, fortune, situation: { job: null, love: null }, measure, tarot, line, ziwei, myeongri }); } catch (e) { if ((e as Error).message === UNKNOWN_SITUATION) blockedBrief++; }
    const us = brief.slots.flatMap(s => s.units);
    people.push({ id: i + 1, birth: `${date} ${time}`, natal: [natal.year, natal.month, natal.day, natal.hour].map(p => (p ? `${p.stem}${p.branch}` : "—")).join(" "), dayStem: natal.day.stem, sit, line, brief,
      ids: new Set(us.map(u => u.id)), idsNoT1: new Set(us.filter(u => u.row !== "T1").map(u => u.id)) });
  }

  // ---- 책마다 ----
  const probs = people.map(p => briefProblems(p.brief));
  const kinds = [...new Set([...PROBLEM_KINDS, ...probs.flat().map(x => x.kind)])];
  const count = (ps: ReturnType<typeof briefProblems>[], k: string) => ps.flat().filter(x => x.kind === k).length;
  const units = people.map(p => p.brief.slots.flatMap(s => s.units));
  const legacyShare = units.map(us => us.filter(u => u.legacy).length / us.length);
  const quiet = people.map(p => p.brief.calc.areas.filter(a => a.n === 0).length);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

  // ---- 쌍 ----
  const dice = (a: Set<string>, b: Set<string>) => { let n = 0; for (const x of a) if (b.has(x)) n++; return (2 * n) / (a.size + b.size); };
  const pairs: { a: number; b: number; all: number; noT1: number; sameStem: boolean; sameSit: boolean }[] = [];
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
    const A = people[i], B = people[j];
    pairs.push({ a: A.id, b: B.id, all: dice(A.ids, B.ids), noT1: dice(A.idsNoT1, B.idsNoT1), sameStem: A.dayStem === B.dayStem, sameSit: A.sit.job === B.sit.job && A.sit.love === B.sit.love });
  }
  const top5 = (xs: number[]) => { const s = [...xs].sort((x, y) => y - x), k = Math.max(1, Math.ceil(s.length * 0.05)); return { cut: s[k - 1], mean: avg(s.slice(0, k)), max: s[0] }; };
  const row = (name: string, ps: typeof pairs) => {
    const t = top5(ps.map(p => p.all)), u = top5(ps.map(p => p.noT1));
    return `| ${name} | ${ps.length} | ${pct(avg(ps.map(p => p.all)))} | ${pct(t.cut)} · ${pct(t.mean)} | ${pct(t.max)} | ${pct(avg(ps.map(p => p.noT1)))} | ${pct(u.cut)} · ${pct(u.mean)} | ${pct(u.max)} |`;
  };
  const sameStem = pairs.filter(p => p.sameStem), sameStemSit = sameStem.filter(p => p.sameSit);
  const topPairs = [...pairs].sort((x, y) => y.noT1 - x.noT1).slice(0, 5);

  const L: string[] = [];
  L.push(`# 책 사이 측정 — 브리프 고르기만(MAT-3 4 · MAT-3.1) · 합성 ${N}명 × ${YEAR}`, "",
    `- 표본: 씨앗 ${SEED} · 1985~2005년 출생(시 앎) · 엔진 calculateSaju — v2-fortune-spread와 같은 사람들`,
    `- 상황: 일 상태 6 × 연애 상태 3 = 18가지를 고르게(씨앗 ${SEED + 1}로 섞음) — 늘 배정(상황 필수) · 측정 면 12개 내 값 5~95(씨앗 ${SEED + 2}) · 운명 카드 22장 × 방향(같은 씨앗)`,
    `- 나의 한 줄: 영역 6 × 종류 2(씨앗 ${SEED + 3}) — ${AREAS.map(a => `${a.name} ${people.filter(p => p.line.area === a.id).length}`).join(" · ")} · 고민 ${people.filter(p => p.line.kind === "고민").length} · 소망 ${people.filter(p => p.line.kind === "소망").length}`,
    `- 책 열쇠 annual:S<번호>:${YEAR} · 목표는 정하지 않음(설계 창이 정한다)`, "",
    "## 1. 0이어야 하는 것", "", `| 잰 것 | ${N}권 |`, "| --- | --- |",
    ...kinds.map(k => `| ${k} | ${count(probs, k)} |`), "",
    `- 상황 모름으로 막힌 책: 0/${N}(상황을 늘 배정 — 입력 검증을 지난 책만 만든다)`,
    `- 같은 사람을 상황 모름으로 넣으면: 입력 검증 오류 ${blockedInput}/${N} · 브리프 오류(「${UNKNOWN_SITUATION}」) ${blockedBrief}/${N}`,
    `- 위기 한 줄(SELECT-03 §1): 주문서 입력 검증에서 막힘(code crisis) ${blockedCrisis}/${people.filter(p => p.line.crisis).length} — 책 칸은 안전망(고정 안내)으로 잰다`, "");
  L.push("## 2. 옛 장면(knowledge-v5) 비율 · 조용한 영역 수", "",
    `- 옛 장면을 쓴 책: ${units.filter(us => us.some(u => u.legacy)).length}/${N}권 · 책마다 옛 장면 비율 평균 ${pct(avg(legacyShare))} · 최대 ${pct(Math.max(...legacyShare))} · 옛 장면 단위 합 ${units.flat().filter(u => u.legacy).length}/${units.flat().length}`,
    `- 책마다 단위 수: 평균 ${avg(units.map(u => u.length)).toFixed(1)} · 최소 ${Math.min(...units.map(u => u.length))} · 최대 ${Math.max(...units.map(u => u.length))}`,
    `- 조용한 영역(올해 점수 0) 수: ${[0, 1, 2, 3, 4, 5, 6].map(n => `${n}개 ${quiet.filter(q => q === n).length}권`).join(" · ")} · 평균 ${avg(quiet).toFixed(2)}`,
    `- 영역마다 조용한 책: ${AREAS.map(a => `${a.name} ${people.filter(p => p.brief.calc.areas.find(x => x.id === a.id)!.n === 0).length}`).join(" · ")}`, "");
  L.push("## 3. 두 책이 함께 쓴 단위 비율", "",
    "| 쌍 | 쌍 수 | 평균 | 상위 5% 경계 · 평균 | 최대 | T1 빼고 평균 | T1 빼고 상위 5% 경계 · 평균 | T1 빼고 최대 |", "| --- | --- | --- | --- | --- | --- | --- | --- |",
    row("무작위 쌍(모든 쌍)", pairs), row("같은 일간 쌍", sameStem), row("같은 일간 · 같은 상황 쌍", sameStemSit), row("같은 상황 쌍", pairs.filter(p => p.sameSit)), "",
    "- 가장 많이 겹친 쌍(T1 빼고) 5:", ...topPairs.map(p => { const A = people[p.a - 1], B = people[p.b - 1]; return `  - S${p.a}(${A.natal} · ${SITUATION_KO.job[A.sit.job!]} · ${SITUATION_KO.love[A.sit.love!]}) × S${p.b}(${B.natal} · ${SITUATION_KO.job[B.sit.job!]} · ${SITUATION_KO.love[B.sit.love!]}) — ${pct(p.noT1)}`; }), "");
  // ---- MAT-3.1 새 칸 · 글 규칙 ----
  const src = new Map(briefPool().all.map(u => [u.id, u] as const));
  const slotsOf = (pre: string) => people.flatMap(p => p.brief.slots.filter(s => s.path.startsWith(pre)).map(s => ({ p, s })));
  const cards = slotsOf("areas.").map(({ p, s }) => {
    const a = p.brief.calc.areas.find(x => `areas.${x.id}` === s.path)!, sc = s.units.filter(u => u.kind === "장면"), tip = s.units.find(u => u.kind === "쓰는 법");
    return { p, a, sc, tip, lineArea: !p.brief.calc.line.crisis && p.brief.calc.line.area === a.id };
  });
  const short = cards.filter(c => c.a.n > 0 && c.sc.length < 2);
  const lifeAt = new Map<string, number>();
  for (const p of people) for (const s of p.brief.slots) for (const u of s.units) { const x = src.get(u.id); if (x && isLifeScene(x)) { const k = s.path.split(".").slice(0, 2).join("."); lifeAt.set(k.startsWith("months") ? "months" : k, (lifeAt.get(k.startsWith("months") ? "months" : k) ?? 0) + 1); } }
  const off = people.flatMap(p => p.brief.slots.flatMap(s => s.units.filter(u => u.why.rank >= 100).map(() => s.path.startsWith("months") ? "달 카드" : s.path)));
  const lines = people.map(p => p.brief.calc.line), ls = slotsOf("line").map(x => x.s);
  const flowN = people.map(p => p.brief.slots.filter(s => s.path.startsWith("flow.signal.")).length);
  L.push("## 4. MAT-3.1 새 칸 · 글 규칙(SELECT-02 §2 · §4 · §5)", "",
    `- 7장: 고민 ${lines.filter(l => !l.crisis && l.kind === "고민").length} · 소망 ${lines.filter(l => !l.crisis && l.kind === "소망").length} · 위기 낱말(고정 안내) ${lines.filter(l => l.crisis).length} · 결정(흐름 · 시기만) ${lines.filter(l => l.decision).map(l => l.decision).join(" · ") || "0"} · 영역이 조용 ${lines.filter(l => !l.crisis && l.quiet).length}`,
    `- 7장 해 볼 것이 장면과 같은 신호: ${ls.filter(s => s.units.length === 2 && s.units[0].why.key === s.units[1].why.key).length}/${ls.filter(s => s.units.length === 2).length}`,
    `- 8장 칸: ${["work", "money", "love", "relationships", "condition", "year"].map(f => `${f} ${lines.filter(l => l.cardField === f).length}`).join(" · ")}(위기 낱말은 올해 · 조언)`,
    `- 9장 다시 부를 분기: ${[0, 1, 2, 3].map(q => `${q + 1}분기 ${lines.filter(l => l.recall?.quarter === q).length}`).join(" · ")} · 없음 ${lines.filter(l => !l.recall).length}`,
    `- 위로 칸: 쉬어 갈 신호 R1 ${people.filter(p => p.brief.calc.restSignal).length} · 가장 센 운의 뜻 ${people.filter(p => !p.brief.calc.restSignal).length} · 신호 ${[...new Set(people.flatMap(p => (p.brief.calc.restSignal ? [p.brief.calc.restSignal.key] : [])))].map(k => `${k} ${people.filter(p => p.brief.calc.restSignal?.key === k).length}`).join(" · ")}`,
    `- 영역 카드 해 볼 것이 첫 장면과 같은 재료 열쇠: ${cards.filter(c => c.tip && c.sc[0] && c.tip.why.key === c.sc[0].why.key).length}/${cards.length} · 같은 신호(이름) ${cards.filter(c => c.tip && c.sc[0] && c.tip.why.signal === c.sc[0].why.signal).length}/${cards.length}`,
    `- 조용 아닌 영역 카드 가운데 장면 2개 미만: ${short.length}/${cards.filter(c => c.a.n > 0).length} — 7장과 같은 영역 ${short.filter(c => c.lineArea).length} · ${AREAS.map(a => `${a.name} ${short.filter(c => c.a.id === a.id).length}`).join(" · ")}`,
    `- 생활 장면이 간 곳: ${[...lifeAt.entries()].map(([k, n]) => `${k} ${n}`).join(" · ") || "없음"}(사랑 카드 · 사랑 7장은 0이어야 — 1번 표 「영역 카드 첫 장면」)`,
    `- 닿은 영역 밖 단위(순위 100+): ${[...new Set(off)].map(k => `${k} ${off.filter(x => x === k).length}`).join(" · ") || "없음"}`,
    `- 큰 흐름 문단 수: ${[0, 1, 2, 3, 4, 5].map(n => `${n}개 ${flowN.filter(x => x === n).length}권`).join(" · ")}`, "");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "brief-spread.md"), L.join("\n"));
  const csv = (rows: (string | number)[][]) => "﻿" + rows.map(r => r.map(v => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n") + "\n";
  writeFileSync(join(out, "brief-spread-people.csv"), csv([["id", "birth", "natal", "job", "love", "lineKind", "lineArea", "units", "legacy", "quietAreas", "problems"],
    ...people.map((p, i) => [p.id, p.birth, p.natal, p.sit.job!, p.sit.love!, p.line.kind, p.line.area, units[i].length, units[i].filter(u => u.legacy).length, quiet[i], probs[i].length])]));
  console.log(L.join("\n"));
}
main();

/**
 * MAT-3.2(SELECT-03 §3) — 돈 칸 채움 측정(호출 0). 합성 출생 200명(v2-brief-spread와 같은 씨앗 · 사람) × 주문서 일 상태 7 × 연애 상태 3 = 21 조합,
 * 나의 한 줄은 돈 영역(소망 「올해는 목돈을 모으고 싶어요」 — 7장이 돈 재료를 먼저 가져가는 가장 빠듯한 경우)으로 넣고 4장 돈 카드 · 7장 칸을 잰다.
 *  채움 = 장면 수가 need 이상(조용 아니면 2 · 조용이면 1) · 해 볼 것이 돈 영역(다른 영역 쓰는 법으로 메우지 않음) · 옛 장면 0.
 *  식상생재: 그해 식상생재 신호가 있는 책에서 돈 카드 · 7장이 식상생재 재료(식신 · 상관 돈 단위 · OUTPUT 돈 상황 단위)를 쓴 수.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-money-cover.ts <출력 md> [--n 200]
 */
import { writeFileSync } from "node:fs";
import { calculateSaju } from "@/lib/saju/calculateSaju";
import { computeFortune, fortuneInputOf } from "@/lib/paid/v2/fortune";
import { buildAnnualBrief, SITUATION_KO, type BriefSlot } from "@/lib/paid/v2/annualBrief";
import { parseAnnualInput } from "@/lib/paid/v2/annualInput";
import { GROUP_FACETS, type MeasureRow } from "@/lib/paid/v2/annualView";
import { TAROT_DRAW_VERSION, type TarotDraw } from "@/lib/paid/v2/tarot";
import { computeZiweiChart } from "@/lib/ziwei/chart";
import { annualZiweiOf } from "@/lib/paid/v2/ziwei";
import { myeongriOfBirth } from "./v2-myeongri-fix";

const args = process.argv.slice(2), out = args[0];
if (!out) throw new Error("출력 md 경로를 주세요");
const N = Number(args.includes("--n") ? args[args.indexOf("--n") + 1] : "200"), SEED = 20261208, YEAR = 2027;
/** 자미 명반 기준일(엔진 computeZiweiChart asOf — 합성 표본 고정). */
const ZW_AS_OF = "2026-12-09";
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** 주문서 값(지금 값 그대로 — SELECT-02 §1): 일 상태 7 × 연애 상태 3(연애 상태는 브리프 셋으로 모이는 대표 값). */
const JOBS = ["employee", "student", "self_employed", "business_owner", "freelancer", "job_seeker", "other"] as const;
const JOB_KO: Record<(typeof JOBS)[number], string> = { employee: "직장인", student: "학생", self_employed: "자영업", business_owner: "사업", freelancer: "프리랜서", job_seeker: "구직", other: "그 밖" };
const LOVES = ["single", "dating", "married"] as const;
const FACETS = [...new Set(Object.values(GROUP_FACETS).flat())];
const LINE = { kind: "소망", text: "올해는 목돈을 모으고 싶어요" } as const;

type Cell = { books: number; short: number; offTip: number; legacy: number; noTip: number; saengBooks: number; saengUsed: number };
const cell = (): Cell => ({ books: 0, short: 0, offTip: 0, legacy: 0, noTip: 0, saengBooks: 0, saengUsed: 0 });
const isSaengUnit = (id: string) => /^p1\.(食神|傷官)\.money\./.test(id) || /^p1s\.OUTPUT@status:[a-z_]+\.money\./.test(id);

function main() {
  const rnd = mulberry32(SEED), mRnd = mulberry32(SEED + 2), from = Date.UTC(1985, 0, 1), to = Date.UTC(2005, 11, 31);
  const pad = (n: number) => String(n).padStart(2, "0");
  const people = Array.from({ length: N }, () => {
    const d = new Date(from + Math.floor(rnd() * ((to - from) / 86400000 + 1)) * 86400000);
    const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, time = `${pad(Math.floor(rnd() * 24))}:${pad(Math.floor(rnd() * 60))}`;
    // INT-2: 성별 뽑기를 앞으로 꺼냄(같은 자리의 rnd() 한 번 — 표본은 그대로). 자미 값은 같은 출생으로 엔진이 계산(3장 칸).
    const gender = rnd() < 0.5 ? "MALE" as const : "FEMALE" as const;
    const r = calculateSaju({ birthDate: date, birthTime: time, birthTimeUnknown: false, calendarType: "SOLAR", timezone: "Asia/Seoul", gender });
    const ziwei = annualZiweiOf(computeZiweiChart({ birthDate: date, birthTime: time, birthTimeUnknown: false, gender }, ZW_AS_OF), YEAR, "spread-seed", () => new Date(`${ZW_AS_OF}T00:00:00.000Z`));
    const natal = { year: r.pillars.year, month: r.pillars.month, day: r.pillars.day, hour: r.pillars.hour ?? null };
    const measure: MeasureRow[] = FACETS.map(facet => ({ facet, me: 5 + Math.floor(mRnd() * 91), friend: null }));
    const tarot: TarotDraw = { version: TAROT_DRAW_VERSION, n: Math.floor(mRnd() * 22), reversed: mRnd() < 0.5, drawnAt: "2026-12-09T00:00:00.000Z", by: "spread-seed" };
    const myeongri = myeongriOfBirth({ date, time, gender }, natal, YEAR, "spread-seed", () => new Date(`${ZW_AS_OF}T00:00:00.000Z`));
    return { fortune: computeFortune(fortuneInputOf(natal, YEAR)), measure, tarot, ziwei, myeongri };
  });
  const card: Record<string, Cell> = {}, line: Record<string, Cell> = {};
  const shortList: string[] = [];
  const judge = (c: Cell, s: BriefSlot, quiet: boolean, need: number, saeng: boolean) => {
    c.books++;
    const sc = s.units.filter(u => u.kind === "장면"), tip = s.units.filter(u => u.kind === "쓰는 법");
    if (sc.length < (quiet ? 1 : need)) c.short++;
    if (!tip.length) c.noTip++;
    if (s.need.includes("그 영역 쓰는 법이 남지 않아")) c.offTip++;
    if (s.units.some(u => u.legacy)) c.legacy++;
    if (saeng) { c.saengBooks++; if (s.units.some(u => isSaengUnit(u.id))) c.saengUsed++; }
  };
  for (const job of JOBS) for (const love of LOVES) {
    const k = `${job}|${love}`; card[k] = cell(); line[k] = cell();
    people.forEach((p, i) => {
      const parsed = parseAnnualInput({ jobStatus: job, relationshipStatus: love, line: LINE });
      if (!parsed.ok) throw new Error("입력 오류");
      const br = buildAnnualBrief({ key: `annual:S${i + 1}:${YEAR}`, callName: `S${i + 1}`, fortune: p.fortune, situation: parsed.input.situation, measure: p.measure, tarot: p.tarot, line: parsed.input.line, ziwei: p.ziwei, myeongri: p.myeongri });
      const money = br.calc.areas.find(a => a.id === "money")!, quiet = money.n === 0;
      const saeng = p.fortune.yearUnit.signals.some(s => s.kind === "saeng");
      const cs = br.slots.find(s => s.path === "areas.money")!, ls = br.slots.find(s => s.path === "line")!;
      judge(card[k], cs, quiet, 2, saeng); judge(line[k], ls, quiet, 1, saeng);
      if (cs.units.filter(u => u.kind === "장면").length < (quiet ? 1 : 2) && shortList.length < 12) shortList.push(`S${i + 1} ${JOB_KO[job]} · ${love} · 돈 ${money.n}점 · 신호 ${money.signals.join(" / ") || "없음"} · 카드 ${cs.units.map(u => u.id).join(", ")} · 7장 ${ls.units.map(u => u.id).join(", ")}`);
    });
  }
  const sum = (m: Record<string, Cell>, f: keyof Cell) => Object.values(m).reduce((n, c) => n + c[f], 0);
  const row = (k: string) => { const [job, love] = k.split("|") as [(typeof JOBS)[number], (typeof LOVES)[number]]; const c = card[k], l = line[k];
    return `| ${JOB_KO[job]} · ${SITUATION_KO.love[love]} | ${c.short} | ${c.offTip} | ${c.noTip} | ${c.legacy} | ${c.saengUsed}/${c.saengBooks} | ${l.short} | ${l.offTip} | ${l.noTip} | ${l.legacy} | ${l.saengUsed}/${l.saengBooks} |`; };
  const L = [
    `# 돈 칸 채움 — 합성 ${N}명 × 주문서 21 조합(일 상태 7 × 연애 상태 3) × ${YEAR} · 나의 한 줄 = 돈(소망)`, "",
    `- 책 ${N * 21}권 · 0이어야: 돈 카드 장면 모자람 ${sum(card, "short")} · 다른 영역 해 볼 것 ${sum(card, "offTip")} · 해 볼 것 없음 ${sum(card, "noTip")} · 옛 장면 ${sum(card, "legacy")} / 7장 장면 모자람 ${sum(line, "short")} · 다른 영역 해 볼 것 ${sum(line, "offTip")} · 해 볼 것 없음 ${sum(line, "noTip")} · 옛 장면 ${sum(line, "legacy")}`,
    `- 식상생재 신호가 있는 책: ${card[`employee|single`].saengBooks}/${N}명 — 식상생재 재료를 쓴 책(조합 합): 돈 카드 ${sum(card, "saengUsed")}/${sum(card, "saengBooks")} · 7장 ${sum(line, "saengUsed")}/${sum(line, "saengBooks")}(7장이 먼저 고르고, 돈 카드는 남은 식상생재 열쇠를 씀)`, "",
    "| 조합 | 카드 장면 모자람 | 카드 다른 영역 해 볼 것 | 카드 해 볼 것 없음 | 카드 옛 장면 | 카드 식상생재 재료 | 7장 장면 모자람 | 7장 다른 영역 해 볼 것 | 7장 해 볼 것 없음 | 7장 옛 장면 | 7장 식상생재 재료 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |", ...Object.keys(card).map(row), "",
    ...(shortList.length ? ["## 모자란 돈 카드 보기(앞 12)", "", ...shortList.map(x => `- ${x}`), ""] : []),
  ];
  writeFileSync(out, L.join("\n"));
  console.log(L.slice(0, 4).join("\n"));
}
main();

/**
 * S5-A 미리보기 판독본(호출 0, S4-r4 답 3장 A): 6개 책의 작가 입력을 사람이 읽는 꼴로 — 장별 질문 · 배정 판정 · 카드(이름 · 근거 · 글감 · 장면) · 피할 주제 · 사실 줄 · 코드 표.
 * 작가에게 가는 payload(buildWriterInput) 그대로를 풀어 쓴다. 궁합은 두 방향(받는 사람 P1 · P2)을 나란히 비교한다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/p5-preview.ts [기준일 2026-12-02] [보고 폴더 S5-A]
 * 쓰기: ~/Desktop/gyeol-review/paid-01/<보고 폴더>/preview/*.md(지난 보고 판독본은 덮지 않게 폴더를 바꾼다 — S5-B는 A2 반영본).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { SETTINGS } from "@/lib/paid/book";
import { checkBook } from "@/lib/paid/check";
import { planComprehensive, type ChapterPlan } from "@/lib/paid/edit";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { compatBook } from "@/lib/paid/products/compat";
import { careerBook, loveBook } from "@/lib/paid/products/person";
import { annualBook, majorBook } from "@/lib/paid/products/timeline";
import { buildWriterInput } from "@/lib/paid/prompt";
import { resultSheet } from "@/lib/paid/sheet";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "./run";
import { MAX_TOKENS } from "@/lib/paid/products/books";
import { firmContra, inputChecks } from "@/lib/paid/textChecks";
import { worstCost } from "../llm/budget";

const asOf = process.argv[2] ?? "2026-12-02";
const STAGE = process.argv[3] ?? "S5-A", OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01", STAGE, "preview");
mkdirSync(OUT, { recursive: true });
const k = loadKnowledge(), kv = writerKnowledge().version;
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const P = (id: string) => STANDARD_PEOPLE.find(p => p.id === id)!;
type W = { id: string; from: string; name: string; where: string; meaning?: string; image?: string; good?: string[]; overuse?: string[]; scenes?: string[]; area?: string; avoid?: string[]; careful?: string[]; hidden?: string; glyph?: string[]; next?: unknown; lines?: string[]; brief?: string };
type Payload = { person: Record<string, unknown>; firm: { topic: string; side: string }[]; careful: { topic: string; why: string }[]; chapters: { n: number; title: string; questions: string[]; notes?: string[]; cards: W[]; judgements: Record<string, unknown>[] }[] };

function render(title: string, m: PersonMaterial, plan: readonly ChapterPlan[], input: ReturnType<typeof buildWriterInput>, facts: readonly string[], maxTokens: number): string {
  const p = input.payload as Payload, worst = worstCost({ provider: "anthropic", model: SETTINGS.C4.model, system: input.system, user: input.user, maxOutputTokens: maxTokens });
  const mock = checkBook(mockManuscript(plan), m, plan), pre = inputChecks(input.payload, firmContra(m));
  const L = [`# ${title}`, "", `- 기준일 ${asOf} · 장 ${plan.length} · 카드 ${m.cards.length}(검수 전 ${m.cards.filter(c => c.draft).length}) · 판정 ${m.judgements.length}`,
    `- 작가 입력: 지침 ${input.system.length.toLocaleString()}자 + 재료 ${input.user.length.toLocaleString()}자 · 출력 한도 ${maxTokens.toLocaleString()} · **권당 최악 $${worst.toFixed(3)}**`,
    `- 가짜 원고(받은 id만 인용) 검사 후보 ${mock.blocking}${Object.keys(mock.byId).length ? ` ${JSON.stringify(mock.byId)}` : ""} — 계획 · 검사 흐름 확인용`,
    `- 작가 입력 검사(C24 간지 조사 · C25 확실한 결 반대 · F3 상대 시간 · 시각): ${pre.length ? pre.map(f => `${f.id} ${f.path} ${f.detail}`).join(" / ") : "0"}`,
    `- F2로 뺀 문장: ${input.dropped.length ? input.dropped.map(d => `${d.where}(${d.topic}) 「${d.text}」`).join(" / ") : "없음"}`, "",
    `- 사람: ${JSON.stringify(p.person)}`, `- 확실한 결(firm): ${p.firm.map(f => `${f.topic}(${f.side})`).join(" · ") || "없음"}`, `- 조심할 주제(careful): ${p.careful.map(c => `${c.topic}[${c.why}]`).join(" · ") || "없음"}`, ""];
  if (facts.length) L.push("## 코드가 그리는 사실 표", "", ...facts, "");
  for (const ch of p.chapters) {
    L.push(`## ${ch.n}. ${ch.title}`, "", ...ch.questions.map(q => `- 질문: ${q}`), ...(ch.notes ?? []).map(n => `- 사실 · 안내: ${n}`), "");
    if (ch.judgements.length) { L.push("**판정**", ""); for (const j of ch.judgements) L.push(`- ${String(j.id)} ${String(j.kind)} · ${String(j.topic)} — ${j.sides ? (j.sides as unknown[]).map(s => (typeof s === "string" ? s : `${(s as { from: string }).from}: ${(s as { side: string }).side}`)).join(" / ") : String(j.side ?? "")}${j.strongSelf ? ` · ${String(j.strongSelf)}` : ""}${j.friendsSplit ? " · 친구들 사이에서도 갈림" : ""}${j.note ? ` · (${String(j.note)})` : ""}`); L.push(""); }
    for (const c of ch.cards) {
      L.push(`**${c.id}** ${c.name} — ${c.from}`, `- 근거: ${c.where}`);
      if (c.meaning) L.push(`- 뜻: ${c.meaning}`);
      if (c.hidden) L.push(`- 숨음: ${c.hidden}`);
      if (c.image) L.push(`- 그림: ${c.image}`);
      if (c.glyph?.length) L.push(`- 글자 그림(비유만): ${c.glyph.join(" · ")}`);
      for (const g of c.good ?? []) L.push(`- 좋은 면: ${g}`);
      for (const o of c.overuse ?? []) L.push(`- 과사용: ${o}`);
      for (const s of c.scenes ?? []) L.push(`- 장면(${c.area}): ${s}`);
      for (const l of c.lines ?? []) L.push(`- 뜻 줄: ${l}`);
      if (c.brief) L.push(`- brief: ${c.brief}`);
      if (c.avoid?.length) L.push(`- 피할 주제(avoid): ${c.avoid.join(" · ")}`);
      if (c.careful?.length) L.push(`- 조심할 주제: ${c.careful.join(" · ")}`);
      if (!c.meaning && !c.good?.length && !c.scenes?.length && !c.lines?.length && !c.brief) L.push("- (글감 없음 — 이름 · 근거 줄만)");
      L.push("");
    }
  }
  return L.join("\n");
}
const out: { file: string; title: string; worst: number; chapters: number }[] = [];
const write = (file: string, title: string, m: PersonMaterial, plan: readonly ChapterPlan[], input: ReturnType<typeof buildWriterInput>, facts: readonly string[], maxTokens: number) => {
  writeFileSync(join(OUT, file), render(title, m, plan, input, facts, maxTokens));
  out.push({ file, title, worst: worstCost({ provider: "anthropic", model: SETTINGS.C4.model, system: input.system, user: input.user, maxOutputTokens: maxTokens }), chapters: plan.length });
};
// 1 종합 P4(r5 후보)
{ const m = assemblePerson(P("P4"), asOf, kv), plan = planComprehensive(m, dims); write("1-종합-P4.md", "종합 · P4 태오 (B 단계 r5 후보)", m, plan, buildWriterInput(m, plan, { useDraft: false }), resultSheet(m).markdown, 80_000); }
// 2 커리어 P1
{ const b = careerBook(P("P1"), asOf, kv, dims); write("2-커리어-P1.md", "커리어 · 돈 · 공부 · P1 유나", b.m, b.plan, buildWriterInput(b.m, b.plan, { useDraft: false, addendum: b.addendum }), resultSheet(b.m).markdown, 80_000); }
// 3 연애 P2
{ const b = loveBook(P("P2"), asOf, kv, dims); write("3-연애-P2.md", "연애 · 결혼 · 자녀 · P2 민재", b.m, b.plan, buildWriterInput(b.m, b.plan, { useDraft: false, addendum: b.addendum }), resultSheet(b.m).markdown, 80_000); }
// 4 궁합 love P1 × P2 — 두 방향
const ca = compatBook(P("P1"), P("P2"), "A", "love", asOf, kv), cb = compatBook(P("P1"), P("P2"), "B", "love", asOf, kv);
const ia = buildWriterInput(ca.m, ca.plan, { useDraft: false, addendum: ca.addendum, extra: ca.extra }), ib = buildWriterInput(cb.m, cb.plan, { useDraft: false, addendum: cb.addendum, extra: cb.extra });
write("4-궁합-love-P1받음.md", "궁합(연인) · 받는 사람 P1 유나 · 상대 P2 민재 (C 단계 1회차)", ca.m, ca.plan, ia, ca.facts, 80_000);
write("4b-궁합-love-P2받음.md", "궁합(연인) · 받는 사람 P2 민재 · 상대 P1 유나 (2회차 후보 — 비교용)", cb.m, cb.plan, ib, cb.facts, 80_000);
{
  const cardsOf = (b: typeof ca) => new Map(b.m.cards.map(c => [c.key, c]));
  const A = cardsOf(ca), B = cardsOf(cb);
  const L = ["# 궁합 두 방향 비교 (호출 0)", "", "같은 쌍(P1 유나 × P2 민재, 연인) · 받는 사람만 바꿨다. 점수는 A/B 순서 고정 계약이라 같고, 방향 줄 · MBTI 조합 · 컨설팅 처방 재료가 다르다.", "",
    "| 칸 | P1 받음(「당신」 = 유나) | P2 받음(「당신」 = 민재) | 같은가 |", "| --- | --- | --- | --- |"];
  const row = (label: string, x?: string, y?: string) => L.push(`| ${label} | ${x ?? "—"} | ${y ?? "—"} | ${x === y ? "같음" : "다름"} |`);
  row("점수", A.get("compat:score")?.name, B.get("compat:score")?.name);
  row("점수 항목", A.get("compat:score")?.where, B.get("compat:score")?.where);
  row("나 → 상대 방향 줄", A.get("compat:direction:me")?.where, B.get("compat:direction:me")?.where);
  row("상대 → 나 방향 줄", A.get("compat:direction:other")?.where, B.get("compat:direction:other")?.where);
  const mbA = [...A.values()].find(c => c.key.startsWith("compat:mbti:")), mbB = [...B.values()].find(c => c.key.startsWith("compat:mbti:"));
  row("MBTI 조합(내 쪽에서 본 상대)", `${mbA?.name} — ${mbA?.meaning}`, `${mbB?.name} — ${mbB?.meaning}`);
  row("컨설팅 주제", ca.plan.filter(c => c.id.startsWith("consult-")).map(c => c.title.split(":")[0]).join(" · "), cb.plan.filter(c => c.id.startsWith("consult-")).map(c => c.title.split(":")[0]).join(" · "));
  row("측정 쌍 카드(앞 3)", [...A.values()].filter(c => c.key.startsWith("compat:facet:")).slice(0, 3).map(c => c.name).join(" / "), [...B.values()].filter(c => c.key.startsWith("compat:facet:")).slice(0, 3).map(c => c.name).join(" / "));
  row("작가 지침 「당신」", ca.addendum.match(/「당신」은 [^.]+/)?.[0], cb.addendum.match(/「당신」은 [^.]+/)?.[0]);
  L.push("", "- 처방(「부딪힐 때 당신이 해 볼 것」)은 같은 장면 카드에서 받는 사람 쪽으로 쓴다 — 재료는 같고 「당신」과 방향 줄 · MBTI 조합 줄이 달라진다. 2회차(반대 방향)에서 원고로 확인한다.");
  writeFileSync(join(OUT, "4c-궁합-두방향-비교.md"), L.join("\n") + "\n");
}
// 5 세운 P2 2027
{ const b = annualBook(P("P2"), 2027, asOf, kv); write("5-세운-2027-P2.md", "세운 2027 정미 · P2 민재", b.m, b.plan, buildWriterInput(b.m, b.plan, { useDraft: false, addendum: b.addendum }), b.facts, MAX_TOKENS.annual); }
// 6 대운 P4
{ const b = majorBook(P("P4"), asOf, kv); write("6-대운-P4.md", "대운 · P4 태오", b.m, b.plan, buildWriterInput(b.m, b.plan, { useDraft: false, addendum: b.addendum }), b.facts, MAX_TOKENS.annual); }
const idx = [`# ${STAGE} 미리보기 판독본 (호출 0)`, "", `기준일 ${asOf}. 작가에게 실제로 가는 입력을 풀어 쓴 것이다. 검수 전 글감(draft)은 이름 · 근거 줄만 간다.`, "", "| 파일 | 책 | 장 | 권당 최악 |", "| --- | --- | --- | --- |", ...out.map(o => `| ${o.file} | ${o.title} | ${o.chapters} | $${o.worst.toFixed(3)} |`), "", "- 4c-궁합-두방향-비교.md: 받는 사람을 바꿨을 때 달라지는 칸", ""];
writeFileSync(join(OUT, "README.md"), idx.join("\n"));
console.log(idx.join("\n"));

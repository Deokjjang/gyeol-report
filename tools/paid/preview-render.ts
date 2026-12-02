/**
 * 판독본 한 권 그리기(호출 0) — p5-preview.ts · p2-preview.ts가 같이 쓴다. 작가에게 가는 payload(buildWriterInput) 그대로를 풀어 쓴다.
 */
import type { PersonMaterial } from "@/lib/paid/assemble";
import { SETTINGS } from "@/lib/paid/book";
import { checkBook } from "@/lib/paid/check";
import type { ChapterPlan } from "@/lib/paid/edit";
import type { buildWriterInput } from "@/lib/paid/prompt";
import { firmContra, inputChecks } from "@/lib/paid/textChecks";
import { worstCost } from "../llm/budget";
import { mockManuscript } from "./run";

type W = { id: string; from: string; name: string; where: string; meaning?: string; image?: string; good?: string[]; overuse?: string[]; scenes?: string[]; area?: string; avoid?: string[]; careful?: string[]; hidden?: string; glyph?: string[]; next?: unknown; lines?: string[]; brief?: string };
type Payload = { person: Record<string, unknown>; firm: { topic: string; side: string }[]; careful: { topic: string; why: string }[]; chapters: { n: number; title: string; questions: string[]; notes?: string[]; cards: W[]; judgements: Record<string, unknown>[] }[] };

export function renderPreview(title: string, m: PersonMaterial, plan: readonly ChapterPlan[], input: ReturnType<typeof buildWriterInput>, facts: readonly string[], maxTokens: number, asOf: string): string {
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

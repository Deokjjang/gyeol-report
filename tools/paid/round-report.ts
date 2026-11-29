/**
 * paid v1 회차 보고 거들기(호출 0): ① E1로 뺀 장면 · 과사용 목록(그 회차 책의 카드 · 판정 그대로) ② 앞 회차 대비 표(같은 인물 · 설정).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/round-report.ts r2 r1
 * 쓰기: ~/Desktop/gyeol-review/paid-01/<회차>/contra.md · vs-<앞 회차>.md
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { AREA_NAME, type PaidCard } from "@/lib/paid/cards/types";
import { carefulTopics, contraCards, firmJudgements } from "@/lib/paid/edit";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { ROOT } from "../llm/env";

const [round, prev] = process.argv.slice(2);
if (!round || !prev) throw new Error("usage: round-report.ts r2 r1");
const OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01");
const BOOKS = join(ROOT, ".cache/paid/books");
const load = (r: string) => Object.fromEntries(readdirSync(BOOKS).filter(f => f.startsWith(`${r}-`) && f.endsWith(".json") && !f.endsWith(".recheck.json")).map(f => {
  const b = JSON.parse(readFileSync(join(BOOKS, f), "utf8")), rp = join(BOOKS, f.replace(/\.json$/, ".recheck.json"));
  return [`${b.person.id}-${b.writer.name}`, { b, check: existsSync(rp) ? JSON.parse(readFileSync(rp, "utf8")).check : b.check }];
}));
const cur = load(round), old = load(prev);

// ① E1 목록 — 그 회차 책에 실린 카드 · 판정으로 다시 센다(사람마다 한 번, A · C4 같은 재료).
const L = [`# ${round} — E1로 뺀 장면 · 과사용 (확실한 결과 반대 쪽 카드)`, "", "규칙: 확실한 결(일치 · 출처 묶음 2 이상) 축에서 카드 태그 |값| ≥ 0.4가 반대 쪽이면 그 카드의 컨설팅 장면 · 렌즈 장 과사용을 싣지 않는다. 뜻 · 좋은 면은 렌즈 장에 남는다. 작가에게는 avoid(그 주제)로 넘긴다.", ""];
const seen = new Set<string>();
const missing = Object.keys(old).filter(k => !Object.keys(cur).some(c => c.split("-")[0] === k.split("-")[0]));
for (const key of [...Object.keys(cur), ...missing].sort()) {
  const inCur = key in cur, src = inCur ? cur[key].b : old[key].b; if (seen.has(src.person.id)) continue; seen.add(src.person.id);
  const person = STANDARD_PEOPLE.find(p => p.id === src.person.id)!;
  const base = assemblePerson(person, "2026-11-30", src.versions.knowledge);
  // 이번 회차 책이 없으면 지금 코드 재료(이번 회차에 보냈을 것, 호출 0).
  const m: PersonMaterial = inCur ? { ...base, cards: src.cards, judgements: src.judgements } : base;
  const b = { ...src, cards: m.cards };
  const cs = contraCards(m), byId = new Map((b.cards as PaidCard[]).map(c => [c.id, c]));
  L.push(`## ${b.person.id} ${b.person.callName}${inCur ? "" : " — 이번 회차 책 없음, 지금 코드 재료(호출 0)"}`, "", `- 확실한 결 ${firmJudgements(m).map(j => `${j.axisName}(${j.poleText[j.lenses[0].pole === "+" ? "+" : "-"]})`).join(" · ") || "없음"}`, `- 조심할 주제 ${carefulTopics(m).length}개`, "");
  if (!cs.length) { L.push("- 뺀 카드 없음", ""); continue; }
  for (const c of cs) {
    const card = byId.get(c.card)!;
    L.push(`### ${c.card} ${card.name} — ${c.topic} 확실한 결 「${c.firm}」 ↔ 카드 「${c.cardSide}」(태그 ${c.tag})`, "");
    const noneLine = (card.basis as { noneLine?: string }).noneLine;
    if (noneLine) L.push(`- 「없음」 좋은 면 줄(뺌): ${noneLine}`);
    for (const o of card.overuse) L.push(`- 과사용(뺌): ${o}`);
    for (const [a, list] of Object.entries(card.scenes)) for (const s of list ?? []) L.push(`- 장면 ${AREA_NAME[a as keyof typeof AREA_NAME]}(뺌): ${s.text}`);
    L.push("");
  }
}
writeFileSync(join(OUT, round, "contra.md"), L.join("\n") + "\n");

// ② 앞 회차 대비(같은 인물 · 설정) — 숫자만.
const fmt = (c: { blocking: number; byId: Record<string, number> }) => `${c.blocking}${Object.keys(c.byId).length ? ` (${Object.entries(c.byId).map(([k, v]) => `${k} ${v}`).join(" · ")})` : ""}`;
type BookLite = { check: { style: { total: number } }; usage: { costUsd: number; totalMs: number; thinkingTokens: number | null }; cards: unknown[]; judgements: unknown[] };
const row = (_k: string, x: { b: BookLite; check: { blocking: number; byId: Record<string, number> } } | undefined) => x
  ? `${x.b.check.style.total.toLocaleString()}자 · $${x.b.usage.costUsd.toFixed(4)} · ${Math.round(x.b.usage.totalMs / 1000)}초 · 생각 ${x.b.usage.thinkingTokens ?? "—"} · 카드 ${x.b.cards.length} · 판정 ${x.b.judgements.length} · 검사 ${fmt(x.check)}` : "—";
const V = [`# ${round} 대 ${prev} — 같은 인물 · 설정`, "", `${prev} 검사는 다시 검사(recheck) 값, ${round}는 생성 때 값(같은 검사 코드면 같다).`, "", `| 책 | ${prev} | ${round} |`, "| --- | --- | --- |",
  ...[...new Set([...Object.keys(old), ...Object.keys(cur)])].sort().map(k => `| ${k} | ${row(k, old[k])} | ${row(k, cur[k])} |`), ""];
// ③ 재료 바뀜(같은 인물 · C4 책 기준 — 없으면 A): 카드(키) · 판정(주제 · 종류 · 렌즈 극)이 앞 회차와 어떻게 달라졌나.
type CardLite = { id: string; key: string; lens: string; name: string; where: string; good: string[] };
type JLite = { id: string; axisName: string; kind: string; lenses: { lens: string; pole: string }[] };
const pick = (set: typeof cur, pid: string) => set[`${pid}-C4`] ?? set[`${pid}-A`];
// 이번 회차 책이 없는 인물(예: 부르기 전 비용 검사로 멈춤)은 지금 코드 재료로 센다(호출 0) — 이번 회차에 보냈을 카드 · 판정.
const fromCode = (pid: string, knowledge: string) => { const p = STANDARD_PEOPLE.find(x => x.id === pid)!; const m = assemblePerson(p, "2026-11-30", knowledge); return { b: { cards: m.cards, judgements: m.judgements } as unknown as BookLite, check: { blocking: 0, byId: {} } }; };
V.push("## 재료 바뀜(카드 · 판정)", "");
for (const pid of [...new Set([...Object.keys(cur), ...Object.keys(old)].map(k => k.split("-")[0]))].sort()) {
  const a = pick(old, pid), inCur = pick(cur, pid), b = inCur ?? (a && fromCode(pid, (a.b as unknown as { versions: { knowledge: string } }).versions.knowledge)); if (!a || !b) continue;
  const oc = new Map((a.b.cards as unknown as CardLite[]).map(c => [c.key, c])), nc = new Map((b.b.cards as unknown as CardLite[]).map(c => [c.key, c]));
  const sig = (j: JLite) => `${j.axisName} ${({ agree: "일치", split: "갈림", gap: "나와 남 차이", solo: "단독" } as Record<string, string>)[j.kind] ?? j.kind}(${j.lenses.map(l => `${l.lens}${l.pole}`).join(" · ")})`;
  const os = new Set((a.b.judgements as unknown as JLite[]).map(sig)), ns = new Set((b.b.judgements as unknown as JLite[]).map(sig));
  V.push(`### ${pid}${inCur ? "" : " — 이번 회차 책 없음, 지금 코드 재료(호출 0)"}`, "");
  for (const [k, c] of oc) if (!nc.has(k)) V.push(`- 카드 빠짐: ${c.name} (${k})`);
  for (const [k, c] of nc) if (!oc.has(k)) V.push(`- 카드 새로: ${c.name} — ${c.where} (${k})`);
  for (const [k, c] of nc) { const o = oc.get(k); if (o && (o.name !== c.name || o.where !== c.where || o.good.length !== c.good.length)) V.push(`- 카드 바뀜: ${o.name} → ${c.name}${o.where !== c.where ? ` · 근거 「${c.where}」` : ""}${o.good.length !== c.good.length ? ` · 좋은 면 ${o.good.length} → ${c.good.length}` : ""}`); }
  for (const x of os) if (!ns.has(x)) V.push(`- 판정 빠짐: ${x}`);
  for (const x of ns) if (!os.has(x)) V.push(`- 판정 새로: ${x}`);
  V.push("");
}
writeFileSync(join(OUT, round, `vs-${prev}.md`), V.join("\n"));
console.log(L.slice(0, 60).join("\n")); console.log(V.join("\n"));

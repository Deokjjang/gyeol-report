/**
 * S5-C3 보고 거들기(호출 0, S5-C2 답 4장).
 * ① 부르기 전: 세운 P2 2027 · 대운 P4 작가 입력에서 달 · 해마다 H1 재료(원국 관계 · 내 결 · 대운 겹침 · 그림) · H2 같은 십성 · H3 여는 꼴이 들어갔는지 표.
 * ② c3 책이 있으면: 달 · 해마다 「쓰인 근거」 표(원고에 그 재료 말이 나왔는지 — 기계 대조, 읽기는 원문으로) · 같은 구절(C29) · 여는 틀(앞달 · 앞 해) · 생활 팁(C31) · 글자 수(최소 · 중앙 · 최대).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/s5c3-report.ts [회차 c3] [보고 폴더 S5-C3]
 * 쓰기: ~/Desktop/gyeol-review/paid-01/<보고 폴더>/h1-material.md · (책이 있으면) h1-used.md
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { SETTINGS } from "@/lib/paid/book";
import { parseManuscript } from "@/lib/paid/check";
import { buildProductBook, parseProductSpec, type ProductBook } from "@/lib/paid/products/books";
import { BASIS_WORD, GENERIC_TIP, PREV_FRAME, samePhrases, SENTENCE_SPLIT } from "@/lib/paid/textChecks";
import { FACET_TEXT, type FacetId } from "@/lib/paid/measure/snapshot";
import { writerKnowledge } from "@/lib/writer/publish";
import { worstCost } from "../llm/budget";
import { ROOT } from "../llm/env";

const ROUND = process.argv[2] ?? "c3", OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01", process.argv[3] ?? "S5-C3");
mkdirSync(OUT, { recursive: true });
const k = loadKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const SPECS = ["annual:P2:2027", "major:P4"];
const books = SPECS.map(s => buildProductBook(parseProductSpec(s), "2026-12-02", writerKnowledge().version, dims));
const unitsOf = (b: ProductBook) => b.plan.filter(p => /^(month|year)-/.test(p.id)).map(p => ({ p, c: b.m.cards.find(c => c.id === p.parts[0].card)! }));
const cell = (t: string) => t.replace(/\|/g, "/");

// ① 재료 표
const M: string[] = ["# S5-C3 H1 재료 표 — 작가 입력 그대로 (호출 0)", "", "달 · 해 카드 lines(원국 관계 · 내 결 · 대운 겹침 · 그림)와 장 notes(같은 십성 · 여는 꼴)를 작가에게 가는 계획에서 뽑았다. 원국 관계는 일주 · 월주의 충 · 합 · 형을 먼저, 2줄까지.", ""];
let worstSum = 0;
for (const b of books) {
  const w = worstCost({ provider: "anthropic", model: SETTINGS.C4.model, system: b.input.system, user: b.input.user, maxOutputTokens: b.maxTokens });
  worstSum += w;
  const us = unitsOf(b);
  M.push(`## ${b.title}`, "", `- 작가 입력: 지침 ${b.input.system.length.toLocaleString()}자 + 재료 ${b.input.user.length.toLocaleString()}자 · 출력 한도 ${b.maxTokens.toLocaleString()} · 권당 최악 $${w.toFixed(3)}`, "",
    "| 장 | 십성(천간 · 지지) | 원국 관계 줄 | 내 결 | 대운 겹침 | 그림 | 같은 십성(피할 문장) | 여는 꼴 |", "| --- | --- | --- | --- | --- | --- | --- | --- |");
  let nRel = 0, nGrain = 0, nDy = 0, nRep = 0;
  const openCount = new Map<string, number>();
  for (const { p, c } of us) {
    const lines = (c.basis.lines as string[]) ?? [], rel = lines.filter(l => l.startsWith("원국 관계:")), gr = lines.find(l => l.startsWith("내 결:")), dy = lines.filter(l => l.startsWith("대운 겹침:")), pic = lines.find(l => l.startsWith("그림"));
    const opener = p.notes.find(n => n.startsWith("여는 꼴:"))?.replace(/^여는 꼴: /, "").split(" — ")[0] ?? "—", place = p.notes.find(n => n.startsWith("첫 장면 장소:"))?.match(/첫 장면 장소: (\S+)/)?.[1];
    openCount.set(opener, (openCount.get(opener) ?? 0) + 1);
    nRel += rel.length ? 1 : 0; nGrain += gr ? 1 : 0; nDy += dy.length ? 1 : 0; nRep += c.basis.repeatOf ? 1 : 0;
    M.push(`| ${p.n}. ${p.title} | ${c.name.match(/\(([^)]+)\)/)?.[1] ?? ""} | ${rel.length ? rel.map(l => cell(l.replace(/^원국 관계: /, ""))).join("<br>") : "—"} | ${gr ? cell(gr.replace(/^내 결: /, "")) : "—"} | ${dy.length ? dy.map(l => cell(l.replace(/^대운 겹침: /, ""))).join("<br>") : "—"} | ${pic ? "1문장" : "—"} | ${c.basis.repeatOf ? `${String(c.basis.repeatOf)} 풀이 피함` : "첫 번째(십성 풀이 넘김)"} | ${opener}${place ? `(${place})` : ""} |`);
  }
  M.push("", `- ${us.length}${b.spec.kind === "annual" ? "달" : "해"} 가운데 원국 관계 줄 ${nRel} · 내 결 ${nGrain} · 대운 겹침 ${nDy} · 같은 십성 두 번째(풀이 글 없음) ${nRep}`,
    `- 여는 꼴: ${[...openCount].map(([o, n]) => `${o} ${n}`).join(" · ")} — 이웃한 장 같은 꼴 ${us.filter((u, i) => i && u.p.notes.find(n => n.startsWith("여는 꼴:"))?.split(" — ")[0] === us[i - 1].p.notes.find(n => n.startsWith("여는 꼴:"))?.split(" — ")[0]).length}`, "");
  const zw = b.m.cards.filter(c => c.lens === "ziwei");
  if (zw.length) { M.push("### 자미 카드 뜻 줄(H4)", ""); for (const c of zw) M.push(`- **${c.id}** ${c.name}`, ...((c.basis.lines as string[]) ?? []).map(l => `  - ${l}`)); M.push(""); }
}
M.splice(3, 0, `- C3 두 권 최악 합 **$${worstSum.toFixed(3)}** (단계 상한 $1.40)`, "");
writeFileSync(join(OUT, "h1-material.md"), M.join("\n"));
console.log(M.slice(3, 4).join("\n"));
for (const b of books) console.log(b.title, b.input.user.length, b.input.system.length);

// ② 원고(c3 책이 있으면)
const U: string[] = ["# S5-C3 쓰인 근거 표 — 원고 기계 대조 (호출 0)", "", "원고에 그 재료의 말이 나왔는지만 본다(원국 관계 = 자리 이름 + 관계 이름 또는 궁위 영역 말 · 내 결 = 면 이름 또는 극 말 · 대운 겹침 = 「대운」). 뜻이 맞는지는 원문으로 읽는다.", ""];
let any = false;
for (const b of books) {
  const path = join(ROOT, ".cache/paid/books", `${ROUND}-${b.slug}.json`);
  if (!existsSync(path)) { U.push(`## ${b.title} — 책 없음`, ""); continue; }
  const saved = JSON.parse(readFileSync(path, "utf8")) as { raw: string; plan: { n: number; id: string; title: string }[]; cards: { id: string; basis: Record<string, unknown> }[]; usage: { requestId?: string } };
  if (saved.usage.requestId === "dry") { U.push(`## ${b.title} — 가짜 작가(--dry) 책이라 뺌`, ""); continue; }
  any = true;
  const chs = parseManuscript(saved.raw), unit = b.spec.kind === "annual" ? "달" : "해";
  const units = saved.plan.map((p, i) => ({ p, c: chs[i] })).filter(x => /^(month|year)-/.test(x.p.id) && x.c);
  U.push(`## ${b.title}`, "", `| 장 | 원국 관계 | 내 결 | 대운 겹침 | 해 볼 것에 근거 | 첫 문장 | 글자 |`, "| --- | --- | --- | --- | --- | --- | --- |");
  const lens: number[] = [];
  const used = { rel: 0, grain: 0, dy: 0, tip: 0 }, have = { rel: 0, grain: 0, dy: 0 };
  for (const { p, c } of units) {
    const card = saved.cards.find(x => x.id === (b.plan.find(q => q.id === p.id)?.parts[0].card ?? ""))!;
    const lines = (card.basis.lines as string[]) ?? [], text = c.paragraphs.map(x => x.text).join(" "), chars = c.paragraphs.reduce((a, x) => a + x.text.length, 0);
    lens.push(chars);
    const rels = lines.filter(l => l.startsWith("원국 관계:"));
    const relHit = rels.map(l => { const m = /^원국 관계: ([^ ]+)와 ([^ ]+) — /.exec(l)!; const poss = m[1].split("·"), rel = m[2]; const area = [...l.matchAll(/는 ([^,]+?) 자리/g)].map(x => x[1].split(" · ")[0]); return (poss.some(x => text.includes(x)) && text.includes(rel)) || area.some(a => text.includes(a)) ? `${m[1]}와 ${rel}` : null; }).filter(Boolean);
    const gr = lines.find(l => l.startsWith("내 결:")), f = card.basis.grain as FacetId | null;
    const grHit = gr && f ? [FACET_TEXT[f].name, FACET_TEXT[f].high.slice(0, 4), FACET_TEXT[f].low.slice(0, 4)].some(w => text.includes(w)) : false;
    const dyLine = lines.some(l => l.startsWith("대운 겹침:")), dyHit = dyLine && /대운/.test(text);
    const ss = text.split(SENTENCE_SPLIT), adv = ss.filter(x => /(세요|보세요|해 봐요|두세요)[.!]?$/.test(x.trim())), lastAdv = adv[adv.length - 1] ?? "";
    const tipBasis = Boolean(lastAdv) && BASIS_WORD.test(lastAdv) && !(GENERIC_TIP.test(lastAdv) && !BASIS_WORD.test(lastAdv));
    have.rel += rels.length ? 1 : 0; have.grain += gr ? 1 : 0; have.dy += dyLine ? 1 : 0;
    used.rel += relHit.length ? 1 : 0; used.grain += grHit ? 1 : 0; used.dy += dyHit ? 1 : 0; used.tip += tipBasis ? 1 : 0;
    U.push(`| ${c.n}. ${p.title} | ${rels.length ? (relHit.length ? `✓ ${relHit.join(" · ")}` : "✗") : "줄 없음"} | ${gr ? (grHit ? `✓ ${FACET_TEXT[f!].name}` : `✗ (${FACET_TEXT[f!].name})`) : "줄 없음"} | ${dyLine ? (dyHit ? "✓" : "✗") : "—"} | ${lastAdv ? (tipBasis ? "✓" : "✗") : "권하는 문장 없음"} | ${cell((ss[0] ?? "").slice(0, 60))} | ${chars} |`);
  }
  const sorted = [...lens].sort((a, x) => a - x), med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : Math.round((sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2);
  const same = samePhrases(units.map(x => ({ n: x.c.n, text: x.c.paragraphs.map(y => y.text).join(" ") })));
  const prevFrame = units.flatMap(x => x.c.paragraphs.flatMap(y => y.text.split(SENTENCE_SPLIT)).filter(s => PREV_FRAME.test(s.trim())).map(() => x.c.n));
  const tips = units.flatMap(x => x.c.paragraphs.flatMap(y => y.text.split(SENTENCE_SPLIT)).filter(s => GENERIC_TIP.test(s) && !BASIS_WORD.test(s)).map(s => `${x.c.n}장 ${s.trim()}`));
  U.push("", `- 쓰인 근거: 원국 관계 ${used.rel}/${have.rel} · 내 결 ${used.grain}/${have.grain} · 대운 겹침 ${used.dy}/${have.dy} · 해 볼 것에 근거 말 ${used.tip}/${units.length}`,
    `- ${unit}마다 글자 수: 최소 ${sorted[0]} · 중앙 ${med} · 최대 ${sorted[sorted.length - 1]} (${unit} ${units.length}개 합 ${lens.reduce((a, x) => a + x, 0).toLocaleString()}자)`,
    `- 같은 구절(8자 이상, ${unit} 장 사이): ${same.length}${same.length ? ` — ${same.map(x => `${x.a} · ${x.b}장 「${x.phrase}」`).join(" / ")}` : ""}`,
    `- 「앞${unit === "달" ? "달" : " 해"}」로 여는 문장: ${prevFrame.length}${prevFrame.length ? `(${prevFrame.join(" · ")}장)` : ""}`,
    `- 근거 없는 생활 팁: ${tips.length}${tips.length ? ` — ${tips.join(" / ")}` : ""}`, "");
}
if (any) { writeFileSync(join(OUT, "h1-used.md"), U.join("\n")); console.log(U.filter(l => l.startsWith("- ")).join("\n")); }

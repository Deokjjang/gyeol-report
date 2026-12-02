/**
 * S5-C3 보고 거들기(호출 0, S5-C2 답 4장).
 * ① 부르기 전: 세운 P2 2027 · 대운 P4 작가 입력에서 달 · 해마다 H1 재료(원국 관계 · 내 결 · 대운 겹침 · 그림) · H2 같은 십성 · H3 여는 꼴이 들어갔는지 표.
 * ② c3 책이 있으면: 달 · 해마다 「쓰인 근거」 표(원고에 그 재료 말이 나왔는지 — 기계 대조, 읽기는 원문으로) · 같은 구절(C29) · 여는 틀(앞달 · 앞 해) · 생활 팁(C31) · 글자 수(최소 · 중앙 · 최대).
 * ③ --from <회차>(S5-C3 답 3장 1): 그 회차 책이 작가에게 넘긴 달 · 해 줄(카드 lines · brief 대운 카드 · 좋은 면)과 지금 코드가 넘기는 줄을 나란히(lines-diff.md).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/s5c3-report.ts [회차 c3] [보고 폴더 S5-C3] [--from c3]
 * 쓰기: ~/Desktop/gyeol-review/paid-01/<보고 폴더>/h1-material.md · (책이 있으면) h1-used.md · (--from) lines-diff.md
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { SETTINGS } from "@/lib/paid/book";
import { parseManuscript } from "@/lib/paid/check";
import { buildProductBook, parseProductSpec, type ProductBook } from "@/lib/paid/products/books";
import { BASIS_WORD, GENERIC_TIP, PREV_FRAME, samePhrases, SENTENCE_SPLIT, tryLinked } from "@/lib/paid/textChecks";
import { FACET_TEXT, type FacetId } from "@/lib/paid/measure/snapshot";
import { writerKnowledge } from "@/lib/writer/publish";
import { worstCost } from "../llm/budget";
import { ROOT } from "../llm/env";

const args = process.argv.slice(2).filter((a, i, all) => a !== "--from" && all[i - 1] !== "--from"), FROM = process.argv.includes("--from") ? process.argv[process.argv.indexOf("--from") + 1] : null;
const ROUND = args[0] ?? "c3", OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01", args[1] ?? "S5-C3");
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
    "| 장 | 십성(천간 · 지지) | 원국 관계 줄 | 영역 | 내 결 | 대운 겹침 | 그림 | 같은 십성(피할 문장) | 여는 꼴 | 대운 카드(brief) |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  let nRel = 0, nGrain = 0, nDy = 0, nRep = 0;
  const openCount = new Map<string, number>();
  for (const { p, c } of us) {
    const lines = (c.basis.lines as string[]) ?? [], rel = lines.filter(l => l.startsWith("원국 관계:")), gr = lines.find(l => l.startsWith("내 결:")), dy = lines.filter(l => l.startsWith("대운 겹침:")), pic = lines.find(l => l.startsWith("그림")), area = lines.find(l => l.startsWith("영역:"));
    const opener = p.notes.find(n => n.startsWith("여는 꼴:"))?.replace(/^여는 꼴: /, "").split(" — ")[0] ?? "—", place = p.notes.find(n => n.startsWith("첫 장면 장소:"))?.match(/첫 장면 장소: (\S+)/)?.[1];
    openCount.set(opener, (openCount.get(opener) ?? 0) + 1);
    nRel += rel.length ? 1 : 0; nGrain += gr ? 1 : 0; nDy += dy.length ? 1 : 0; nRep += c.basis.repeatOf ? 1 : 0;
    M.push(`| ${p.n}. ${p.title} | ${c.name.match(/\(([^)]+)\)/)?.[1] ?? ""} | ${rel.length ? rel.map(l => cell(l.replace(/^원국 관계: /, ""))).join("<br>") : "—"} | ${area ? cell(area.replace(/^영역: /, "")) : "—"} | ${gr ? cell(gr.replace(/^내 결: /, "")) : "—"} | ${dy.length ? dy.map(l => cell(l.replace(/^대운 겹침: /, ""))).join("<br>") : "—"} | ${pic ? "1문장" : "—"} | ${c.basis.repeatOf ? `${String(c.basis.repeatOf)} 풀이 피함` : "첫 번째(십성 풀이 넘김)"} | ${opener}${place ? `(${place})` : ""} | ${p.parts.filter(x => x.brief).map(x => x.ref).join(" · ") || "—"} |`);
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
const U: string[] = [`# 쓰인 근거 표 — ${ROUND} 원고 기계 대조 (호출 0)`, "", "원고에 그 재료의 말이 나왔는지만 본다(원국 관계 = 자리 이름 + 관계 이름 또는 궁위 영역 말 · 영역 = 영역 줄 말 · 내 결 = 면 이름 또는 극 말 · 대운 겹침 = 「대운」). 해 볼 것 근거 = 해 볼 것 절 전체가 같은 장 근거 말에 이어지는지(S5-C3 답 2-5, textChecks.tryLinked). 뜻이 맞는지는 원문으로 읽는다.", ""];
let any = false;
for (const b of books) {
  const path = join(ROOT, ".cache/paid/books", `${ROUND}-${b.slug}.json`);
  if (!existsSync(path)) { U.push(`## ${b.title} — 책 없음`, ""); continue; }
  const saved = JSON.parse(readFileSync(path, "utf8")) as { raw: string; plan: { n: number; id: string; title: string }[]; cards: { id: string; basis: Record<string, unknown> }[]; usage: { requestId?: string } };
  if (saved.usage.requestId === "dry") { U.push(`## ${b.title} — 가짜 작가(--dry) 책이라 뺌`, ""); continue; }
  any = true;
  const chs = parseManuscript(saved.raw), unit = b.spec.kind === "annual" ? "달" : "해";
  const units = saved.plan.map((p, i) => ({ p, c: chs[i] })).filter(x => /^(month|year)-/.test(x.p.id) && x.c);
  U.push(`## ${b.title}`, "", `| 장 | 원국 관계 | 영역 | 내 결 | 대운 겹침 | 해 볼 것에 근거 | 첫 문장 | 글자 |`, "| --- | --- | --- | --- | --- | --- | --- | --- |");
  const secs = saved.raw.split(/\n(?=## \d+\. )/);
  const lens: number[] = [];
  const used = { rel: 0, area: 0, grain: 0, dy: 0, tip: 0 }, have = { rel: 0, area: 0, grain: 0, dy: 0 };
  for (const { p, c } of units) {
    const card = saved.cards.find(x => x.id === (b.plan.find(q => q.id === p.id)?.parts[0].card ?? ""))!;
    const lines = (card.basis.lines as string[]) ?? [], text = c.paragraphs.map(x => x.text).join(" "), chars = c.paragraphs.reduce((a, x) => a + x.text.length, 0);
    lens.push(chars);
    const rels = lines.filter(l => l.startsWith("원국 관계:"));
    // 옛 줄(「월주와 충 — 월주는 … 자리, …」)과 새 줄(「월주 · 충」) 둘 다.
    const relHit = rels.map(l => { const m = /^원국 관계: (\S+?)(?:와 | · )(\S+)/.exec(l)!; const poss = m[1].split("·"), rel = m[2]; const area = [...l.matchAll(/는 ([^,]+?) 자리/g)].map(x => x[1].split(" · ")[0]); return (poss.some(x => text.includes(x)) && text.includes(rel)) || area.some(a => text.includes(a)) ? `${m[1]}와 ${rel}` : null; }).filter(Boolean);
    const areaLine = lines.find(l => l.startsWith("영역:")), areaWord = areaLine ? /^영역: (\S+?)\(/.exec(areaLine)?.[1] ?? "" : "", areaHit = Boolean(areaWord) && text.includes(areaWord);
    const gr = lines.find(l => l.startsWith("내 결:")), f = card.basis.grain as FacetId | null;
    const grHit = gr && f ? [FACET_TEXT[f].name, FACET_TEXT[f].high.slice(0, 4), FACET_TEXT[f].low.slice(0, 4)].some(w => text.includes(w)) : false;
    const dyLine = lines.some(l => l.startsWith("대운 겹침:")), dyHit = dyLine && /대운/.test(text);
    const ss = text.split(SENTENCE_SPLIT), tl = tryLinked(secs.find((s: string) => s.startsWith(`## ${c.n}. `)) ?? "");
    have.rel += rels.length ? 1 : 0; have.area += areaLine ? 1 : 0; have.grain += gr ? 1 : 0; have.dy += dyLine ? 1 : 0;
    used.rel += relHit.length ? 1 : 0; used.area += areaHit ? 1 : 0; used.grain += grHit ? 1 : 0; used.dy += dyHit ? 1 : 0; used.tip += tl ? 1 : 0;
    U.push(`| ${c.n}. ${p.title} | ${rels.length ? (relHit.length ? `✓ ${relHit.join(" · ")}` : "✗") : "줄 없음"} | ${areaLine ? (areaHit ? `✓ ${areaWord}` : `✗ (${areaWord})`) : "—"} | ${gr ? (grHit ? `✓ ${FACET_TEXT[f!].name}` : `✗ (${FACET_TEXT[f!].name})`) : "줄 없음"} | ${dyLine ? (dyHit ? "✓" : "✗") : "—"} | ${tl === null ? "해 볼 것 절 없음" : tl ? "✓" : "✗"} | ${cell((ss[0] ?? "").slice(0, 60))} | ${chars} |`);
  }
  const sorted = [...lens].sort((a, x) => a - x), med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : Math.round((sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2);
  const same = samePhrases(units.map(x => ({ n: x.c.n, text: x.c.paragraphs.map(y => y.text).join(" ") })));
  const prevFrame = units.flatMap(x => x.c.paragraphs.flatMap(y => y.text.split(SENTENCE_SPLIT)).filter(s => PREV_FRAME.test(s.trim())).map(() => x.c.n));
  const tips = units.flatMap(x => x.c.paragraphs.flatMap(y => y.text.split(SENTENCE_SPLIT)).filter(s => GENERIC_TIP.test(s) && !BASIS_WORD.test(s)).map(s => `${x.c.n}장 ${s.trim()}`));
  U.push("", `- 쓰인 근거: 원국 관계 ${used.rel}/${have.rel}${have.area ? ` · 영역 ${used.area}/${have.area}` : ""} · 내 결 ${used.grain}/${have.grain} · 대운 겹침 ${used.dy}/${have.dy} · 해 볼 것 근거 ${used.tip}/${units.length}`,
    `- ${unit}마다 글자 수: 최소 ${sorted[0]} · 중앙 ${med} · 최대 ${sorted[sorted.length - 1]} (${unit} ${units.length}개 합 ${lens.reduce((a, x) => a + x, 0).toLocaleString()}자)`,
    `- 같은 구절(8자 이상, ${unit} 장 사이): ${same.length}${same.length ? ` — ${same.map(x => `${x.a} · ${x.b}장 「${x.phrase}」`).join(" / ")}` : ""}`,
    `- 「앞${unit === "달" ? "달" : " 해"}」로 여는 문장: ${prevFrame.length}${prevFrame.length ? `(${prevFrame.join(" · ")}장)` : ""}`,
    `- 근거 없는 생활 팁: ${tips.length}${tips.length ? ` — ${tips.join(" / ")}` : ""}`, "");
}
if (any) { writeFileSync(join(OUT, "h1-used.md"), U.join("\n")); console.log(U.filter(l => l.startsWith("- ")).join("\n")); }

// ③ 넘기는 줄 전후(--from 회차의 책이 작가에게 넘긴 줄 ↔ 지금 코드)
if (FROM) {
  const D: string[] = [`# 넘기는 줄 전후 — ${FROM} 책이 작가에게 넘긴 줄 ↔ 지금 코드 (호출 0)`, "", "전 = 저장된 책의 카드 lines · 장 parts · 좋은 면(작가가 실제로 받은 것), 후 = 지금 buildProductBook. 바뀐 줄만 굵게.", ""];
  for (const b of books) {
    const path = join(ROOT, ".cache/paid/books", `${FROM}-${b.slug}.json`);
    if (!existsSync(path)) { D.push(`## ${b.title} — ${FROM} 책 없음`, ""); continue; }
    const saved = JSON.parse(readFileSync(path, "utf8")) as { plan: { id: string; parts: { ref: string; brief?: boolean }[] }[]; cards: { id: string; good: string[]; basis: Record<string, unknown> }[] };
    D.push(`## ${b.title}`, "", "| 장 | 전(작가가 받은 줄) | 후(지금 넘기는 줄) |", "| --- | --- | --- |");
    let nSame = 0, nTot = 0;
    for (const { p, c } of unitsOf(b)) {
      const sp = saved.plan.find(x => x.id === p.id), sc = saved.cards.find(x => x.id === c.id);
      const before = [...((sc?.basis.lines as string[]) ?? []), ...(sp?.parts.filter(x => x.brief).map(x => `대운 카드(brief): ${x.ref}`) ?? []), ...(sc?.good.length ? [`좋은 면: ${sc.good.join(", ")}`] : [])];
      const after = [...((c.basis.lines as string[]) ?? []), ...p.parts.filter(x => x.brief).map(x => `대운 카드(brief): ${x.ref}`), ...(c.good.length ? [`좋은 면: ${c.good.join(", ")}`] : [])];
      const bs = new Set(before), as = new Set(after);
      nTot += after.length; nSame += after.filter(x => bs.has(x)).length;
      D.push(`| ${p.n}. ${p.title} | ${before.map(x => (as.has(x) ? cell(x) : `~~${cell(x)}~~`)).join("<br>")} | ${after.map(x => (bs.has(x) ? cell(x) : `**${cell(x)}**`)).join("<br>")} |`);
    }
    D.push("", `- 지금 넘기는 줄 ${nTot}개 가운데 그대로 ${nSame} · 새로 ${nTot - nSame}`, "");
  }
  D.push("## 지침(addendum)에 새로 든 것", "", "```", books[0].input.system.slice(books[0].input.system.indexOf("- 원국 관계 줄은")).split("\n").slice(0, 11).join("\n"), "```", "");
  writeFileSync(join(OUT, "lines-diff.md"), D.join("\n"));
  console.log(`lines-diff.md: ${D.filter(l => l.startsWith("- 지금")).join(" / ")}`);
}


/**
 * P2-C 입력 확인(P2-B 답 3장 3번, 호출 0): 부르기 전에 두 권의 작가 입력을 run.ts와 같은 함수로 만들어 본다.
 *   ① 작가 입력 검사(run.ts와 같은 inputChecks) 0 ② 두 권이 쓰는 검수 키(장 계획에 들어간 카드의 review 키)가 모두 reviewed.json에 있음
 *   ③ 연애 P1의 거리 · 회복 카드가 mild 글(P2-B 답 0장). 측정 카드 · MBTI 카드는 작가가 받는 원문(JSON) 그대로 싣는다.
 *   ④ P2-C2 답 3장 3(2026-12-03): 측정 카드(측정-나 · 친구들이 본 나 · 지도)가 작가에게 넘기는 글에 1인칭 0. 작가 입력 전체의 1인칭(v5 카드 글 · 시선 이름표 · 장 제목)은 수만 싣는다(이번 정리 범위 밖).
 * 하나라도 걸리면 종료 코드 1 — 부르지 않고 멈춘다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/p2c-input.ts <기준일> <보고 md> [명세…](없으면 P2-C 두 권)
 */
import { writeFileSync } from "node:fs";
import MEASURE_LINES from "@/data/paid/measure-lines.json";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { SETTINGS } from "@/lib/paid/book";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { REVIEWED_KEYS } from "@/lib/paid/review";
import { firmContra, hasFirstPerson, inputChecks } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";
import { worstCost } from "../llm/budget";

const [asOf, out, ...argSpecs] = process.argv.slice(2);
if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf ?? "") || !out) throw new Error("usage: p2c-input.ts <YYYY-MM-DD> <보고 md>");
export const P2C_SPECS = ["compat-parentChild:K1nm:P1:B", "love:P1"] as const;
const SPECS: readonly string[] = argSpecs.length ? argSpecs : P2C_SPECS;
/** JSON 안 글(경로 · 글). */
const strings = (v: unknown, path: string, acc: [string, string][] = []): [string, string][] => { if (typeof v === "string") acc.push([path, v]); else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, acc)); else if (v && typeof v === "object") for (const [kk, x] of Object.entries(v)) strings(x, path ? `${path}.${kk}` : kk, acc); return acc; };
const k = loadKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const MILD = new Map(((MEASURE_LINES as unknown as { mild: { facet: string; pole: string; meaning: string }[] }).mild).map(x => [`${x.facet}:${x.pole}`, x.meaning]));
type PCard = { id: string } & Record<string, unknown>;
type Payload = { chapters: { n: number; title: string; cards: PCard[] }[] };
const L: string[] = [`# 입력 확인 (호출 0, 기준일 ${asOf})`, "", "P2-B 답 3장 3번(+ P2-C2 답 3장 3 ④ 측정 카드 1인칭 0). 작가 입력은 run.ts와 같은 함수(buildProductBook · inputChecks)로 만들었다. 하나라도 걸리면 부르지 않는다.", ""];
const fails: string[] = [], summary: string[] = [];
for (const spec of SPECS) {
  const pb = buildProductBook(parseProductSpec(spec), asOf, writerKnowledge().version, dims);
  const req = { provider: "anthropic" as const, model: SETTINGS.C4.model, system: pb.input.system, user: pb.input.user, maxOutputTokens: pb.maxTokens, timeoutMs: 1_200_000, cacheSystem: false, ...(SETTINGS.C4.effort ? { thinking: { type: "adaptive" as const, effort: SETTINGS.C4.effort as "high" } } : {}) };
  const worst = worstCost(req);
  const byId = new Map(pb.m.cards.map(c => [c.id, c]));
  // ① 작가 입력 검사
  const pre = inputChecks(pb.input.payload, firmContra(pb.m));
  // ② 장 계획에 들어간 카드의 검수 키
  const used = new Map<string, Set<string>>();
  for (const ch of pb.plan) for (const p of ch.parts) for (const key of byId.get(p.card)?.review ?? []) { const s = used.get(key) ?? new Set<string>(); s.add(`${ch.n}장 ${p.card}`); used.set(key, s); }
  const open = [...used.keys()].filter(key => !REVIEWED_KEYS.has(key));
  const drafts = [...new Set(pb.plan.flatMap(ch => ch.parts.map(p => p.card)))].filter(id => byId.get(id)?.draft);
  // ③ 연애 P1 거리 · 회복 카드가 mild 글
  const mild: string[] = [];
  if (spec === "love:P1") for (const f of ["dist", "cope"]) {
    const c = pb.m.cards.find(x => x.lens === "measureSelf" && x.key === `facet:${f}`);
    const pole = c && Number(c.basis.pct) >= 50 ? "high" : "low", want = `measure-lines:${f}:${pole}:mild`;
    const ok = Boolean(c && c.review?.length === 1 && c.review[0] === want && c.meaning === MILD.get(`${f}:${pole}`) && pb.plan.some(ch => ch.parts.some(p => p.card === c.id)));
    mild.push(`${f}: ${c ? `${c.id} ${c.name} · ${c.review?.join(" · ")}` : "카드 없음"} — ${ok ? "mild 글" : "**mild 아님**"}`);
    if (!ok) fails.push(`${spec} ${f} 카드가 mild 글이 아님`);
  }
  // ④ 측정 카드 1인칭(작가가 받는 글 — from 이름표 · id · name · where 줄은 뺀다) · 작가 입력 전체 1인칭(참고)
  const pay = pb.input.payload as Payload;
  const measureFp = pay.chapters.flatMap(ch => ch.cards.filter(c => ["measureSelf", "measureOthers"].includes(byId.get(c.id.split(".")[0])?.lens ?? "")).flatMap(c => strings(c, `${ch.n}장 ${c.id}`).filter(([p, t]) => !/\.(from|id|name|where)$/.test(p) && hasFirstPerson(t))));
  const allFp = strings(pay, "").filter(([, t]) => hasFirstPerson(t));
  if (measureFp.length) fails.push(`${spec} 측정 카드 1인칭 ${measureFp.length}곳`);
  if (pre.length) fails.push(`${spec} 작가 입력 검사 ${pre.length}건`);
  if (open.length) fails.push(`${spec} 검수 전 키 ${open.join(" · ")}`);
  if (drafts.length) fails.push(`${spec} draft 카드 ${drafts.join(" · ")}`);
  summary.push(`| ${pb.title} \`${spec}\` | ${pb.plan.length} | ${pre.length} | ${used.size}개 중 검수 전 ${open.length} · draft 카드 ${drafts.length} | ${spec === "love:P1" ? mild.map(x => (x.includes("**") ? "아님" : "mild")).join(" · ") : "—"} | ${measureFp.length} | ${allFp.length} | $${worst.toFixed(3)} |`);
  L.push(`## ${pb.title} — \`${spec}\``, "", `- 장 ${pb.plan.length} · 카드 ${pb.m.cards.length} · 판정 ${pb.m.judgements.length} · 입력 ${pb.input.system.length + pb.input.user.length}자 · 입력 해시 ${pb.input.hash} · 최악 $${worst.toFixed(3)}(출력 한도 ${pb.maxTokens})`,
    `- ① 작가 입력 검사: ${pre.length}건${pre.length ? `\n${pre.map(f => `  - ${f.id} ${f.path}: ${f.detail}`).join("\n")}` : ""}`,
    `- ② 검수 키 ${used.size}개 — 검수 전 ${open.length}${open.length ? `(${open.join(" · ")})` : ""} · draft 카드 ${drafts.length}`,
    ...(spec === "love:P1" ? [`- ③ 거리 · 회복 카드: ${mild.join(" / ")}`] : []),
    `- ④ 측정 카드 1인칭: ${measureFp.length}곳${measureFp.length ? `\n${measureFp.map(([p, t]) => `  - ${p}: ${t}`).join("\n")}` : ""}`,
    `- (참고) 작가 입력 전체의 1인칭 ${allFp.length}곳 — 측정 밖(v5 카드 글 · 시선 이름표 · 장 제목 · 질문), 이번 정리 범위 밖:`, ...allFp.map(([p, t]) => `  - \`${p}\`: ${t.slice(0, 160)}`), "",
    "| 검수 키 | 상태 | 쓰이는 장 · 카드 |", "| --- | --- | --- |",
    ...[...used.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, s]) => `| \`${key}\` | ${REVIEWED_KEYS.has(key) ? "통과" : "**검수 전**"} | ${[...s].join(" · ")} |`), "",
    "### 측정 카드 · MBTI 카드 원문(작가가 받는 JSON 그대로, 장마다)", "");
  for (const ch of (pb.input.payload as Payload).chapters) {
    const cs = ch.cards.filter(c => { const lens = byId.get(c.id)?.lens; return lens === "measureSelf" || lens === "measureOthers" || lens === "mbti"; });
    if (!cs.length) continue;
    L.push(`#### ${ch.n}. ${ch.title}`, "", ...cs.flatMap(c => ["```json", JSON.stringify(c, null, 1), "```"]), "");
  }
}
L.splice(4, 0, "| 책 | 장 | ① 작가 입력 검사 | ② 검수 키 | ③ 거리 · 회복 mild | ④ 측정 카드 1인칭 | (참고) 입력 전체 1인칭 | 최악 |", "| --- | --- | --- | --- | --- | --- | --- | --- |", ...summary, "", fails.length ? `**걸림 ${fails.length}** — 부르지 않는다:\n${fails.map(f => `- ${f}`).join("\n")}` : "**걸림 0** — 부를 수 있다.", "");
writeFileSync(out, L.join("\n") + "\n");
console.log(summary.join("\n"));
if (fails.length) { console.error(`걸림 ${fails.length}:\n${fails.join("\n")}`); process.exit(1); }
console.log("걸림 0");

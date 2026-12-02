/**
 * P2-C2 답 1장 3(2026-12-03) 검수 목록 2(호출 0): 검수 전 측정 칸 전부 — 뚜렷 글감 · 가운데 줄 · 남 카드 문장 · 지도 · 친구 쪽 가까움.
 * 쓰이는 인물 · 상품이 없어도 모두 싣는다. 글은 1인칭 정리(TEXT_FIXES) 뒤의 카드 글 그대로, 고친 칸은 고치기 전 글도 함께.
 * 쓰이는 곳은 지금 가상 인물 책(명세 목록)을 실제로 엮어 장 계획에 들어간 카드만 센다. reviewed.json은 건드리지 않는다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/p2-review-list-2.ts <기준일> <출력 md> <명세…>
 */
import { writeFileSync } from "node:fs";
import { loadKnowledge } from "@/lib/brief/knowledge";
import MEASURE_LINES from "@/data/paid/measure-lines.json";
import MAP_NEAR from "@/data/paid/map-near.json";
import { fixText, REVIEWED_KEYS } from "@/lib/paid/review";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { FACET_TEXT, type FacetId } from "@/lib/paid/measure/snapshot";
import { writerKnowledge } from "@/lib/writer/publish";

const [asOf, out, ...specs] = process.argv.slice(2);
if (!asOf || !out || !specs.length) throw new Error("usage: p2-review-list-2.ts <기준일> <출력 md> <명세…>");
const k = loadKnowledge(), kv = writerKnowledge().version, dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const uses = new Map<string, Set<string>>();
for (const spec of specs) {
  const b = buildProductBook(parseProductSpec(spec), asOf, kv, dims), byId = new Map(b.m.cards.map(c => [c.id, c]));
  for (const ch of b.plan) for (const p of ch.parts) for (const key of byId.get(p.card)?.review ?? []) uses.set(key, (uses.get(key) ?? new Set()).add(`${spec} ${ch.n}장`));
}
type Line = { facet: FacetId; pole: "low" | "high"; band: string; side: string; meaning: string; good: string; overuse: string; scene: string | null };
const L = MEASURE_LINES as unknown as {
  lines: Line[]; others: { facet: FacetId; kind: string; text: string; from: string }[]; mids: { facet: FacetId; text: string; from: string }[];
  maps: { attach: Record<string, { name: string; self: { text: string; from: string } | null; others: { text: string; from: string } | null; differ: { text: string; from: string } | null }>; focus: Record<string, { name: string; text: { text: string; from: string } | null }> };
};
const NEAR = MAP_NEAR as unknown as { attachOthers: Record<string, Record<string, { text: string; status: string }>> };
const cell = (t: string) => { const f = fixText(t); return f === t ? f : `${f}<br>〔고치기 전〕 ${t}`; };
const used = (key: string) => { const u = uses.get(key); return u ? [...u].join(" · ") : "없음"; };
const esc = (s: string) => s.replace(/\|/g, "/");
const KIND_KO: Readonly<Record<string, string>> = { "agree-high": "나 · 친구 같은 쪽(높음)", "agree-low": "나 · 친구 같은 쪽(낮음)", "gap-higher-20": "친구가 20점 넘게 더 높게", "gap-higher-40": "친구가 40점 넘게 더 높게", "gap-lower-20": "친구가 20점 넘게 더 낮게", "gap-lower-40": "친구가 40점 넘게 더 낮게" };

const extreme = L.lines.filter(x => !REVIEWED_KEYS.has(`measure-lines:${x.facet}:${x.pole}`));
const mids = L.mids.filter(x => !REVIEWED_KEYS.has(`bank:${x.from}`));
const others = L.others.filter(x => !REVIEWED_KEYS.has(`bank:${x.from}`));
type MapRow = { key: string; where: string; name: string; text: string };
const maps: MapRow[] = [
  ...Object.entries(L.maps.attach).flatMap(([t, v]) => (["self", "others", "differ"] as const).flatMap(s => (v[s] ? [{ key: `bank:${v[s]!.from}`, where: `가까운 관계 지도 ${v.name} · ${s === "self" ? "나" : s === "others" ? "친구들" : "둘이 다름"}`, name: v.name, text: v[s]!.text }] : []))),
  ...Object.entries(L.maps.focus).flatMap(([, v]) => (v.text ? [{ key: `bank:${v.text.from}`, where: `얻기 · 지키기 지도 ${v.name}`, name: v.name, text: v.text.text }] : [])),
].filter(x => !REVIEWED_KEYS.has(x.key));
const near = Object.entries(NEAR.attachOthers).flatMap(([t, v]) => Object.entries(v).map(([m, x]) => ({ key: `paid:map-near:attachOthers.${t}.${m}`, type: t, mid: m, ...x }))).filter(x => !REVIEWED_KEYS.has(x.key));
const fixedN = [...extreme.flatMap(x => [x.meaning, x.good, x.overuse, x.scene ?? ""]), ...mids.map(x => x.text), ...others.map(x => x.text), ...maps.map(x => x.text)].filter(t => t && fixText(t) !== t).length;

const D: string[] = [
  `# P2 검수 목록 2 — 검수 전 측정 칸 전부 (P2-C2 답 1장 3, 호출 0)`, "",
  `기준일 ${asOf}. 설계 · 검수 창이 한 번에 검수한다(P-6 전). 통과한 키만 \`src/data/paid/reviewed.json\`에 넣는다 — 여기 없는 칸은 카드가 이름 · 근거 줄만 간다.`, "",
  `- 글은 카드에 실리는 글 그대로다(1인칭 정리 TEXT_FIXES 뒤). 1인칭을 고친 칸은 「〔고치기 전〕」 글을 함께 싣는다(${fixedN}칸).`,
  `- 「쓰이는 곳」은 지금 가상 인물 책 ${specs.length}권을 엮어 장 계획에 들어간 곳이다. 「없음」이어도 실제 고객의 값에 따라 실린다.`, "",
  "| 묶음 | 칸 수 |", "| --- | --- |", `| 1. 뚜렷 글감(80% 이상, 면 · 쪽마다 뜻 · 좋은 면 · 과사용 · 장면) | ${extreme.length} |`, `| 2. 가운데 줄(41~59%) | ${mids.length} |`, `| 3. 남 카드 문장(친구들이 본 나) | ${others.length} |`, `| 4. 지도 문장 | ${maps.length} |`, `| 5. 친구 쪽 지도 「~에 가까움」 초안 | ${near.length} |`, "",
  `## 1. 뚜렷 글감 ${extreme.length}칸`, "",
  ...extreme.flatMap(x => [`### \`measure-lines:${x.facet}:${x.pole}\` — ${FACET_TEXT[x.facet].name} ${x.side}(${x.band})`, "", "| 칸 | 글 |", "| --- | --- |",
    `| 뜻 | ${esc(cell(x.meaning))} |`, `| 좋은 면 | ${esc(cell(x.good))} |`, `| 과사용 | ${esc(cell(x.overuse))} |`, ...(x.scene ? [`| 장면 | ${esc(cell(x.scene))} |`] : []), "", `- 쓰이는 곳: ${used(`measure-lines:${x.facet}:${x.pole}`)}`, ""]),
  `## 2. 가운데 줄 ${mids.length}칸`, "", "| 키 | 면 | 글 | 쓰이는 곳 |", "| --- | --- | --- | --- |",
  ...mids.map(x => `| \`bank:${x.from}\` | ${FACET_TEXT[x.facet].name} | ${esc(cell(x.text))} | ${used(`bank:${x.from}`)} |`), "",
  `## 3. 남 카드 문장 ${others.length}칸`, "", "| 키 | 면 · 경우 | 글 | 쓰이는 곳 |", "| --- | --- | --- | --- |",
  ...others.map(x => `| \`bank:${x.from}\` | ${FACET_TEXT[x.facet].name} · ${KIND_KO[x.kind] ?? x.kind} | ${esc(cell(x.text))} | ${used(`bank:${x.from}`)} |`), "",
  `## 4. 지도 문장 ${maps.length}칸`, "", "| 키 | 칸 | 글 | 쓰이는 곳 |", "| --- | --- | --- | --- |",
  ...maps.map(x => `| \`${x.key}\` | ${x.where} | ${esc(cell(x.text))} | ${used(x.key)} |`), "",
  `## 5. 친구 쪽 지도 「~에 가까움」 초안 ${near.length}칸 (P2-C 답 2장 4 · AskUserQuestion (가))`, "", "친구 지도가 「~에 가까움」(한 면이 가운데)이면 내 유형과 상관없이 이 글을 쓴다.", "", "| 키 | 유형 · 가운데 면 | 글 | 상태 | 쓰이는 곳 |", "| --- | --- | --- | --- | --- |",
  ...near.map(x => `| \`${x.key}\` | ${x.type} · ${x.mid} | ${esc(x.text)} | ${x.status} | ${used(x.key)} |`), "",
];
writeFileSync(out, D.join("\n") + "\n");
console.log(`뚜렷 ${extreme.length} · 가운데 ${mids.length} · 남 카드 ${others.length} · 지도 ${maps.length} · 친구 쪽 가까움 ${near.length} · 1인칭 고친 칸 ${fixedN} → ${out}`);

/**
 * paid v1 측정 카드 글감 40줄(20면 × 높음 · 낮음, S2 결정 5). 무료 문장 뱅크(credit-1130/report-bank/bank.json)의 양 끝 구간
 * (낮음 = 0-19 · 높음 = 80-100) 문장에서 고른다 → 무료와 같은 면은 같은 뜻. 같은 폴더 위 LOG.md에 「t1 끝」이 있을 때만 읽는다.
 * 칸: 뜻(conclusion) · 좋은 면(strength) · 과사용(direct) · 장면(strength 다른 변형) · 해 볼 것(tip). 자리표({…})가 있는 변형과
 * 문장 검사(sentenceViolation)에 걸린 변형은 건너뛴다. 덕짱 검수 전(status)이라 생성에 쓰지 않는다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/import-measure-lines.ts <bank.json> <LOG.md> <보고 md>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sentenceViolation } from "@/lib/writer/safety/sentences";
import { splitSentences } from "@/lib/writer/safety/patterns";
import { FACET_IDS, FACET_TEXT } from "@/lib/paid/measure/snapshot";

const [bankPath, logPath, reportPath] = process.argv.slice(2);
if (!bankPath || !logPath || !reportPath) throw new Error("usage: import-measure-lines.ts <bank.json> <LOG.md> <report.md>");
if (!/t1 끝/.test(readFileSync(logPath, "utf8"))) { console.error("bank 끝 표시(t1 끝)가 LOG.md에 없다 — 읽지 않는다"); process.exit(3); }
type Band = { conclusion: string[]; strength: string[]; direct: string[]; tip: string[] };
const bank = JSON.parse(readFileSync(bankPath, "utf8")) as { meta: { generatedAt: string; model: string; status: string }; facets: Record<string, { name: string; low: string; high: string; bands: Record<string, Band> }> };
const FACTS = { birthTimeKnown: true, mbti: null, relationship: "unknown", children: "unknown", job: "none" } as const;
/** 덕짱 S3 검수(2026-11-30): 「이 사람」은 2인칭으로. 지도 문장의 {이름}도 「당신」(유료 작가 규칙 — 이름은 정한 장에서만). */
const you = (t: string) => t.replace(/이 사람/g, "당신").replace(/\{이름\}/g, "당신");
const ok = (t: string) => !/[{}]/.test(t) && splitSentences(t).every(s => sentenceViolation(s, FACTS) === null);
/** 고르기는 원문 기준(검수한 문장이 그대로 남게), 고른 문장에만 2인칭 고침. 지도(nameOk)만 {이름} 변형도 쓴다. tip은 「이 사람」이 상대를 가리켜 고치지 않는다(카드에 안 씀). */
const pick = (xs: readonly string[], skip: number, path: string, note: string[], o: { nameOk?: boolean; keep?: boolean } = {}) => {
  const fix = (t: string) => (o.keep ? t : you(t));
  const good = xs.filter(t => ok(o.nameOk ? t.replace(/\{이름\}/g, "당신") : t));
  if (good.length <= skip) { note.push(`${path}: 쓸 변형 없음(${xs.length}개 중 통과 ${good.length})`); return null; }
  return { text: fix(good[skip]), from: `${path}[${xs.indexOf(good[skip])}]` };
};
const lines: unknown[] = [], notes: string[] = [];
for (const f of FACET_IDS) {
  const e = bank.facets[f];
  if (!e || e.name !== FACET_TEXT[f].name || e.low !== FACET_TEXT[f].low || e.high !== FACET_TEXT[f].high) { notes.push(`${f}: 뱅크 면 이름 · 양끝이 무료 문항과 다름 — 건너뜀`); continue; }
  for (const [pole, band] of [["low", "0-19"], ["high", "80-100"]] as const) {
    const b = e.bands[band], base = `facets.${f}.bands.${band}`;
    const meaning = pick(b.conclusion, 0, `${base}.conclusion`, notes), good = pick(b.strength, 0, `${base}.strength`, notes), scene = pick(b.strength, 1, `${base}.strength`, notes);
    const overuse = pick(b.direct, 0, `${base}.direct`, notes), tip = pick(b.tip, 0, `${base}.tip`, notes, { keep: true });
    if (!meaning || !good || !overuse || !scene) { notes.push(`${f}.${pole}: 칸이 모자라 뺌`); continue; }
    lines.push({ facet: f, pole, band, side: pole === "high" ? FACET_TEXT[f].high : FACET_TEXT[f].low, meaning: meaning.text, good: good.text, overuse: overuse.text, scene: scene.text, ...(tip ? { tip: tip.text } : {}), from: [meaning.from, good.from, scene.from, overuse.from, ...(tip ? [tip.from] : [])] });
  }
}
// 남이 본 나 카드 글감: 같은 쪽(agree.high · low) · 차이(gap.higher · lower × 20-39 · 40+) 결론 문장. 뱅크 점검에서 미통과한 슬롯은 쓰지 않는다.
type Gap = Record<"higher" | "lower", Record<string, { conclusion: string[] }>>;
const failed = new Set(((bank.meta as { check?: { failed?: { slot: string }[] } }).check?.failed ?? []).map(x => x.slot));
const others: unknown[] = [];
for (const f of FACET_IDS) {
  const e = bank.facets[f] as unknown as { friend?: boolean; agree?: Record<"high" | "low", string[]>; gap?: Gap };
  if (!e?.agree || !e.gap) continue;
  for (const pole of ["high", "low"] as const) { const x = pick(e.agree[pole], 0, `facets.${f}.agree.${pole}`, notes); if (x) others.push({ facet: f, kind: `agree-${pole}`, text: x.text, from: x.from }); }
  for (const dir of ["higher", "lower"] as const) for (const [band, tag] of [["20-39", "20"], ["40+", "40"]] as const) {
    const slot = `facet:${f}:gap.${dir}.g${tag}.conclusion`;
    if (failed.has(slot)) { notes.push(`${slot}: 뱅크 점검 미통과 — 건너뜀`); continue; }
    const x = pick(e.gap[dir]?.[band]?.conclusion ?? [], 0, `facets.${f}.gap.${dir}.${band}.conclusion`, notes);
    if (x) others.push({ facet: f, kind: `gap-${dir}-${tag}`, text: x.text, from: x.from });
  }
}
// 가운데(40-59) 결론 한 줄(S3 답 A — 나와 남 차이 면에서 나가 가운데일 때만 쓴다).
const mids: unknown[] = [];
for (const f of FACET_IDS) { const b = bank.facets[f]?.bands["40-59"]; const x = b ? pick(b.conclusion, 0, `facets.${f}.bands.40-59.conclusion`, notes) : null; if (x) mids.push({ facet: f, text: x.text, from: x.from }); }
// 측정 지도(S3 답 5): 무료 뱅크 「가까운 관계 4유형」(나 · 남 · 둘이 다름) · 「얻기·지키기 4칸」. 가운데 줄은 무료 mirror/01 reportBank.ts MIDDLE_LINE(0555aa19) 그대로.
type MapCell = { name: string; self?: string[]; others?: string[]; differ?: string[]; variants?: string[] };
const B = bank as unknown as { attach: Record<string, MapCell>; focus: Record<string, MapCell> };
const cell = (sec: "attach" | "focus", key: string, slot: "self" | "others" | "differ" | "variants") => { const x = pick(B[sec][key]?.[slot] ?? [], 0, `${sec}.${key}.${slot}`, notes, { nameOk: true }); return x ? { text: x.text, from: x.from } : null; };
const maps = {
  attach: Object.fromEntries(["secure", "anxious", "avoidant", "fearful"].map(k => [k, { name: B.attach[k].name, self: cell("attach", k, "self"), others: cell("attach", k, "others"), differ: cell("attach", k, "differ") }])),
  focus: Object.fromEntries(["aggressive", "defensive", "allround", "easygoing"].map(k => [k, { name: B.focus[k].name, text: cell("focus", k, "variants") }])),
  middle: { attach: "가까운 사이에서는 어느 쪽으로도 기울지 않았어요. 상대와 그날 상황에 따라 달라지는 쪽이에요.", focus: "얻는 쪽과 지키는 쪽, 어느 쪽으로도 기울지 않았어요.", attachOthers: "친구들은 가까운 사이의 나를 어느 쪽으로도 기울지 않게 봤어요.", from: "mirror/01 src/data/mirror/reportBank.ts MIDDLE_LINE (0555aa19)" },
};
writeFileSync(join(process.cwd(), "src/data/paid/measure-lines.json"), JSON.stringify({
  version: "paid-measure-lines-v1", status: "검수 전(덕짱 S3 검수 뒤 생성에 씀)",
  source: { bank: "credit-1130/report-bank/bank.json", bankGeneratedAt: bank.meta.generatedAt, bankModel: bank.meta.model, bankStatus: bank.meta.status, rule: "양 끝 구간(낮음 0-19 · 높음 80-100) 문장에서 고름, 자리표 · 문장 검사 걸린 변형 건너뜀" },
  review: "덕짱 S3 검수 2026-11-30: 측정 글감 · 남 카드 통과(「이 사람」 → 2인칭), 가운데 줄 · 지도는 S3 답 A · 5로 채움",
  lines, others, mids, maps,
}, null, 1) + "\n");
const L = ["# 측정 카드 글감 40줄 (P2, 검수 전)", "", `원천: 무료 문장 뱅크 bank.json(${bank.meta.generatedAt}, ${bank.meta.status}). 양 끝 구간에서 골랐다 — 무료 결 보고서와 같은 문장이라 같은 면은 같은 뜻이다. 줄 ${lines.length}/40.`, "",
  "| 면 | 쪽 | 뜻 | 좋은 면 | 과사용(팩폭) | 장면 | 해 볼 것 |", "| --- | --- | --- | --- | --- | --- | --- |",
  ...(lines as { facet: string; pole: string; side: string; meaning: string; good: string; overuse: string; scene: string; tip?: string }[]).map(x => `| ${(FACET_TEXT as Readonly<Record<string, { name: string }>>)[x.facet].name} | ${x.pole === "high" ? "높음" : "낮음"}(${x.side}) | ${x.meaning} | ${x.good} | ${x.overuse} | ${x.scene} | ${x.tip ?? "—"} |`),
  "", "## 메모", "", ...(notes.length ? notes.map(n => `- ${n}`) : ["- 없음(모든 칸을 첫 통과 변형으로 채움)"])];
writeFileSync(reportPath, L.join("\n") + "\n");
L.push("", `## 남이 본 나 카드 글감 (${others.length}줄)`, "", "| 면 | 종류 | 문장 |", "| --- | --- | --- |", ...(others as { facet: string; kind: string; text: string }[]).map(x => `| ${(FACET_TEXT as Readonly<Record<string, { name: string }>>)[x.facet].name} | ${x.kind} | ${x.text} |`));
writeFileSync(reportPath, L.join("\n") + "\n");
console.log(`lines ${lines.length} · others ${others.length} · mids ${mids.length} · notes ${notes.length}`);

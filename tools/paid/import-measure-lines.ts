/**
 * paid v1 측정 카드 글감 40줄(20면 × 높음 · 낮음, S2 결정 5). 무료 문장 뱅크(credit-1130/report-bank/bank.json)의 양 끝 구간
 * (낮음 = 0-19 · 높음 = 80-100) 문장에서 고른다 → 무료와 같은 면은 같은 뜻. 같은 폴더 위 LOG.md에 「t1 끝」이 있을 때만 읽는다.
 * P2-B 답 0장(2026-12-03): 기운 쪽 60~79%(「조금」)는 bank-v2의 「조금」 구간(낮음 20-39 · 높음 60-79)에서 따로 40줄(mild)을 고른다 — 넷째 인자 <bank-v2.json>.
 *   칸 대응 · 자리표 · 문장 검사는 같고, bank-v2 표시는 〔친구〕 변형은 늘 거르고 〔dup〕은 같은 칸에서 이미 고른 변형과 겹칠 때만 거른다(P2-B 답 1장 · 덕짱 AskUserQuestion (가)).
 * 칸: 뜻(conclusion) · 좋은 면(strength) · 과사용(direct) · 장면(strength 다른 변형) · 해 볼 것(tip). 자리표({…})가 있는 변형과
 * 문장 검사(sentenceViolation)에 걸린 변형은 건너뛴다. 덕짱 검수 전(status)이라 생성에 쓰지 않는다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/import-measure-lines.ts <bank.json> <LOG.md> <보고 md> [bank-v2.json]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sentenceViolation } from "@/lib/writer/safety/sentences";
import { splitSentences } from "@/lib/writer/safety/patterns";
import { FACET_IDS, FACET_TEXT } from "@/lib/paid/measure/snapshot";

const [bankPath, logPath, reportPath, bankV2Path] = process.argv.slice(2);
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
// P2-B 답 0장 · 1장: 「조금」(기운 쪽 60~79%) 40줄 — bank-v2(정비본)의 20-39 · 60-79 구간. 변형은 {text, flags}.
type V2 = { text: string; flags: { opp: boolean; friends: boolean; dup: number[] } | null };
/** P2-B 답 1장: dist 20-39 과사용은 direct[1] 또는 [2] — direct[0](「반쯤 정리하고 오는데」)은 기대는 쪽과 결이 어긋난다. */
const MILD_DROP = new Set(["facets.dist.bands.20-39.direct[0]"]);
const pickV2 = (xs: readonly V2[], n: number, path: string) => {
  const chosen: number[] = [];
  xs.forEach((v, i) => {
    if (chosen.length >= n || MILD_DROP.has(`${path}[${i}]`) || v.flags?.friends || !ok(v.text)) return;
    // 〔dup n〕은 1부터 센 같은 칸 번호(bank-v2.md 읽는 법).
    if (chosen.some(c => v.flags?.dup?.includes(c + 1) || xs[c].flags?.dup?.includes(i + 1))) return;
    chosen.push(i);
  });
  return chosen.map(i => ({ text: you(xs[i].text), from: `${path}[${i}]` }));
};
const mild: unknown[] = [];
let bankV2Meta: { generatedAt: string; model: string; status: string } | null = null;
if (bankV2Path) {
  const v2 = JSON.parse(readFileSync(bankV2Path, "utf8")) as { meta: { v2: { generatedAt: string; model: string; title: string } }; facets: Record<string, { name: string; low: string; high: string; bands: Record<string, Record<"conclusion" | "strength" | "direct" | "tip", V2[]>> }> };
  bankV2Meta = { generatedAt: v2.meta.v2.generatedAt, model: v2.meta.v2.model, status: v2.meta.v2.title };
  for (const f of FACET_IDS) {
    const e = v2.facets[f];
    if (!e || e.name !== FACET_TEXT[f].name || e.low !== FACET_TEXT[f].low || e.high !== FACET_TEXT[f].high) { notes.push(`${f}: bank-v2 면 이름 · 양끝이 무료 문항과 다름 — mild 건너뜀`); continue; }
    for (const [pole, band] of [["low", "20-39"], ["high", "60-79"]] as const) {
      const b = e.bands[band], base = `facets.${f}.bands.${band}`;
      const [meaning] = pickV2(b.conclusion, 1, `${base}.conclusion`), [good, scene] = pickV2(b.strength, 2, `${base}.strength`), [overuse] = pickV2(b.direct, 1, `${base}.direct`), [tip] = pickV2(b.tip, 1, `${base}.tip`);
      if (!meaning || !good || !overuse) { notes.push(`${f}.${pole}.mild: 칸이 모자라 뺌`); continue; }
      if (!scene) notes.push(`${f}.${pole}.mild: 장면 칸 없음(strength에서 표시 없는 둘째 변형이 없다) — 장면 없이 넘김`);
      mild.push({ facet: f, pole, band, side: pole === "high" ? FACET_TEXT[f].high : FACET_TEXT[f].low, meaning: meaning.text, good: good.text, overuse: overuse.text, scene: scene?.text ?? null, ...(tip ? { tip: tip.text } : {}), from: [meaning.from, good.from, ...(scene ? [scene.from] : []), overuse.from, ...(tip ? [tip.from] : [])] });
    }
  }
}
writeFileSync(join(process.cwd(), "src/data/paid/measure-lines.json"), JSON.stringify({
  version: bankV2Path ? "paid-measure-lines-v2" : "paid-measure-lines-v1", status: "검수 상태는 키마다 src/data/paid/reviewed.json(여기 없는 키는 이름 · 근거 줄만)",
  source: { bank: "credit-1130/report-bank/bank.json", bankGeneratedAt: bank.meta.generatedAt, bankModel: bank.meta.model, bankStatus: bank.meta.status, rule: "양 끝 구간(낮음 0-19 · 높음 80-100) 문장에서 고름, 자리표 · 문장 검사 걸린 변형 건너뜀",
    ...(bankV2Meta ? { bankV2: "credit-1130/report-bank/bank-v2.json", bankV2GeneratedAt: bankV2Meta.generatedAt, bankV2Model: bankV2Meta.model, bankV2Status: bankV2Meta.status, mildRule: "기운 쪽 60~79%(「조금」) = bank-v2 낮음 20-39 · 높음 60-79 구간에서 고름. 칸 대응 · 자리표 · 문장 검사는 lines와 같음. 〔친구〕 변형은 늘 거르고 〔dup〕은 같은 칸에서 이미 고른 변형과 겹칠 때만 거름. dist 20-39 direct[0]은 뺌(P2-B 답 1장)" } : {}) },
  review: "덕짱 S3 검수 2026-11-30: 측정 글감 · 남 카드 통과(「이 사람」 → 2인칭), 가운데 줄 · 지도는 S3 답 A · 5로 채움. P2-B 답 0장(2026-12-03): lines는 기운 쪽 80% 이상(뚜렷)에만, 60~79%는 mild",
  lines, others, mids, maps, ...(bankV2Path ? { mild } : {}),
}, null, 1) + "\n");
const L = ["# 측정 카드 글감 40줄 (P2, 검수 전)", "", `원천: 무료 문장 뱅크 bank.json(${bank.meta.generatedAt}, ${bank.meta.status}). 양 끝 구간에서 골랐다 — 무료 결 보고서와 같은 문장이라 같은 면은 같은 뜻이다. 줄 ${lines.length}/40.`, "",
  "| 면 | 쪽 | 뜻 | 좋은 면 | 과사용(팩폭) | 장면 | 해 볼 것 |", "| --- | --- | --- | --- | --- | --- | --- |",
  ...(lines as { facet: string; pole: string; side: string; meaning: string; good: string; overuse: string; scene: string; tip?: string }[]).map(x => `| ${(FACET_TEXT as Readonly<Record<string, { name: string }>>)[x.facet].name} | ${x.pole === "high" ? "높음" : "낮음"}(${x.side}) | ${x.meaning} | ${x.good} | ${x.overuse} | ${x.scene} | ${x.tip ?? "—"} |`),
  "", "## 메모", "", ...(notes.length ? notes.map(n => `- ${n}`) : ["- 없음(모든 칸을 첫 통과 변형으로 채움)"])];
writeFileSync(reportPath, L.join("\n") + "\n");
L.push("", `## 남이 본 나 카드 글감 (${others.length}줄)`, "", "| 면 | 종류 | 문장 |", "| --- | --- | --- |", ...(others as { facet: string; kind: string; text: string }[]).map(x => `| ${(FACET_TEXT as Readonly<Record<string, { name: string }>>)[x.facet].name} | ${x.kind} | ${x.text} |`));
if (bankV2Path) L.push("", `## 「조금」 구간 mild (${mild.length}줄, bank-v2 · P2-B 답 0장)`, "", "| 면 | 쪽 | 뜻 | 좋은 면 | 과사용(팩폭) | 장면 | 출처 |", "| --- | --- | --- | --- | --- | --- | --- |",
  ...(mild as { facet: string; pole: string; side: string; meaning: string; good: string; overuse: string; scene: string | null; from: string[] }[]).map(x => `| ${(FACET_TEXT as Readonly<Record<string, { name: string }>>)[x.facet].name} | ${x.pole === "high" ? "높음 60-79" : "낮음 20-39"}(${x.side}) | ${x.meaning} | ${x.good} | ${x.overuse} | ${x.scene ?? "—(없음)"} | ${x.from.map(f => f.replace(/^facets\.\w+\.bands\.[\d-]+\./, "")).join(" · ")} |`));
writeFileSync(reportPath, L.join("\n") + "\n");
console.log(`lines ${lines.length} · others ${others.length} · mids ${mids.length} · mild ${mild.length} · notes ${notes.length}`);

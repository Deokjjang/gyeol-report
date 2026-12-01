/**
 * K4 점검표(호출 0, S4-r4 답): 16유형 × 감정 표현 · 직설성 · 공감 — MBTI 렌즈를 정하는 규칙(fusion · mbtiLinks · 자미 MBTI)이 가리키는 극과 유형 기본 결(mbtiBaseline.ts).
 * 규칙이 가리키는 극 = 공명이면 그 카드 태그 쪽, 긴장이면 반대 쪽(judge.ts ruleMbti와 같은 셈). |태그| < 0.3인 카드는 판정에 안 들어가므로 뺀다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/k4-mbti-check.ts
 * 쓰기: ~/Desktop/gyeol-review/paid-01/S5-A/K4-mbti-check.md
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { loadZiweiKnowledge } from "@/lib/ziwei/knowledge";
import { TAG_MIN } from "@/lib/paid/judge";
import { BASELINE_WHY, MBTI_BASELINE, againstBaseline } from "@/lib/paid/mbtiBaseline";
import { MBTI_TYPES } from "@/lib/paid/measure/snapshot";

const k = loadKnowledge(), zk = loadZiweiKnowledge();
const DIMS = ["emotionalExpression", "directness"] as const;
const NAME: Record<string, string> = { emotionalExpression: "감정 표현(+ 겉으로 드러냄 / − 속에 담아 둠)", directness: "직설성(+ 바로 말함 / − 돌려 말함)" };
type Row = { id: string; source: string; feature: string; kind: string; tag: number; pole: 1 | -1; why: string };
const rows = new Map<string, Row[]>();
const push = (type: string, dim: string, r: Row) => { const key = `${type}:${dim}`; rows.set(key, [...(rows.get(key) ?? []), r]); };
const sign = (x: number) => (x > 0 ? 1 : -1) as 1 | -1;
for (const f of k.features.values()) {
  const fusion = k.fusionByFeature.get(f.id) ?? [];
  for (const type of MBTI_TYPES) {
    const fr = fusion.filter(r => r.mbtiTarget === type && (r.kind === "resonance" || r.kind === "tension") && r.dimension);
    for (const r of fr) {
      const tag = f.dimensionTags[r.dimension as string] ?? 0;
      if ((DIMS as readonly string[]).includes(r.dimension as string) && Math.abs(tag) >= TAG_MIN) push(type, r.dimension as string, { id: r.id, source: "fusion", feature: f.id, kind: r.kind, tag, pole: (r.kind === "resonance" ? sign(tag) : -sign(tag)) as 1 | -1, why: r.why });
    }
    if (fr.length) continue;
    const top = Object.entries(f.dimensionTags).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || a[0].localeCompare(b[0]))[0];
    if (!top || !(DIMS as readonly string[]).includes(top[0]) || Math.abs(top[1]) < TAG_MIN) continue;
    (f.mbtiLinks ?? []).filter(l => l.target === type && (l.kind === "resonance" || l.kind === "tension")).forEach((l, i) => push(type, top[0], { id: `mbtiLink:${f.id}:${type}:${i}`, source: "mbtiLink", feature: f.id, kind: l.kind, tag: top[1], pole: (l.kind === "resonance" ? sign(top[1]) : -sign(top[1])) as 1 | -1, why: l.why }));
  }
}
for (const [key, r] of zk.mbti.entries()) {
  const [star, type] = key.split(":");
  const s = zk.stars.get(star); const tag = s?.dimensionTags[r.dimension] ?? 0;
  if (!(DIMS as readonly string[]).includes(r.dimension) || Math.abs(tag) < TAG_MIN || (r.kind !== "resonance" && r.kind !== "tension")) continue;
  push(type, r.dimension, { id: r.id, source: "ziwei-mbti", feature: `zw:star:${star}`, kind: r.kind, tag, pole: (r.kind === "resonance" ? sign(tag) : -sign(tag)) as 1 | -1, why: r.why });
}
const P = (x: number) => (x === 1 ? "+" : x === -1 ? "−" : "0");
const L = ["# K4 점검표 — 16유형 × 감정 표현 · 직설성 · 공감 (호출 0)", "",
  "- MBTI 렌즈는 글자 축(E/I · S/N · T/F · J/P)이 있는 면은 글자로, 없는 차원은 규칙으로 정한다. **공감은 T/F 글자 축이라 규칙이 끼지 않는다**(F = 마음부터 · T = 해결부터, 16유형 모두 글자 그대로).",
  "- 감정 표현 · 직설성은 규칙이 정한다. 규칙이 가리키는 극 = 공명이면 그 카드(명리 특징 · 자미 별)의 태그 쪽, 긴장이면 반대 쪽.",
  "- **기본 결**(src/lib/paid/mbtiBaseline.ts, 덕짱 검수 전): " + DIMS.map(d => `${NAME[d]} — ${BASELINE_WHY[d]}`).join(" · "),
  "- 기본 결과 반대 극을 가리키는 규칙은 판정에 쓰지 않는다(judge.ts — v5 파일은 고치지 않음). 기본 결 0인 유형은 거르지 않는다.", "",
  "## 요약", "", "| 유형 | 감정 표현 기본 | 규칙 + / − | 거름 | 직설성 기본 | 규칙 + / − | 거름 | 공감(글자) |", "| --- | --- | --- | --- | --- | --- | --- | --- |"];
let dropped = 0, total = 0;
for (const t of MBTI_TYPES) {
  const cell = (d: string) => { const xs = rows.get(`${t}:${d}`) ?? []; const bad = xs.filter(x => againstBaseline(t, d, x.pole)); dropped += bad.length; total += xs.length; return `${xs.filter(x => x.pole === 1).length} / ${xs.filter(x => x.pole === -1).length} | ${bad.length}`; };
  L.push(`| ${t} | ${P(MBTI_BASELINE.emotionalExpression[t] ?? 0)} | ${cell("emotionalExpression")} | ${P(MBTI_BASELINE.directness[t] ?? 0)} | ${cell("directness")} | ${t.includes("F") ? "+ 마음부터" : "− 해결부터"} |`);
}
L.splice(L.indexOf("## 요약") + 1, 0, "", `규칙 ${total}개 중 기본 결과 반대라 거르는 것 **${dropped}개**.`);
L.push("", "## 거르는 규칙 전부(기본 결과 반대)", "", "| 유형 | 차원 | 규칙 | 카드 | 공명/긴장 · 태그 | 가리키는 극 | 규칙 글(앞 80자) |", "| --- | --- | --- | --- | --- | --- | --- |");
for (const t of MBTI_TYPES) for (const d of DIMS) for (const x of (rows.get(`${t}:${d}`) ?? []).filter(r => againstBaseline(t, d, r.pole))) L.push(`| ${t} | ${d === "directness" ? "직설성" : "감정 표현"} | ${x.id} | ${x.feature} | ${x.kind === "resonance" ? "공명" : "긴장"} ${x.tag} | ${P(x.pole)} | ${x.why.replace(/\|/g, "/").slice(0, 80)} |`);
mkdirSync(join(homedir(), "Desktop", "gyeol-review", "paid-01", "S5-A"), { recursive: true });
writeFileSync(join(homedir(), "Desktop", "gyeol-review", "paid-01", "S5-A", "K4-mbti-check.md"), L.join("\n") + "\n");
console.log(L.slice(0, 30).join("\n"));

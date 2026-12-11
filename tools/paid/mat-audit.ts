/* eslint-disable @typescript-eslint/no-explicit-any -- 서로 다른 꼴의 재료 JSON을 한 번에 훑는 감사 스크립트 */
/**
 * MAT-1 유료 해석 재료 감사(호출 0 · 데이터 · 엔진 · 화면 코드 쓰기 0). 기준 ~/Desktop/gyeol-review/paid-01/MATERIALS-01.md(14bb30f168104fed).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/mat-audit.ts <결과 폴더>
 * 결과 폴더에만 CSV · summary.json을 쓴다(저장소 · .cache는 읽기만).
 *
 * 해석 단위 = 고객 글이 될 수 있는 문자열 하나(열쇠말 목록 하나 = 1). broad(넓은 꼴)는 같은 장면의 다른 꼴이라 세지 않는다.
 * 종류(§3): 뜻 · 이미지 · 장면 · 강점 · 조심 · 쓰는 법 · 지금 맥락 + (열쇠말 · 이름 — 최소 수 판정에는 넣지 않음).
 * 영역(§3): 일 · 돈 · 공부 · 연애 · 결혼 · 관계 · 혼자 (+ 기간 상품 컨디션). 영역이 없는 글은 「공통」.
 * 빈칸 판정은 두 셈을 함께 낸다 — A: §3 머리 규칙을 값 × 영역 칸마다(타고난 장면 3 · 쓰는 법 2 / 기간 장면 6), B: 값 하나에 영역 없이 같은 수.
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { MAJOR_STARS, HELPER_STARS, MALEFIC_STARS, PALACES, MUTAGENS } from "@/lib/ziwei/ids";
import { FACET_IDS, FACET_TEXT } from "@/lib/paid/measure/snapshot";
import { seededRandom } from "@/lib/mirror/hash";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { assemblePerson } from "@/lib/paid/assemble";
import { analyzeChartDetections, analyzeIncoming } from "@/lib/saju/detections/analyze";
import { getAnnualPillar, getMonthlyPillars } from "@/lib/saju/detections/timeline";
import { annualFlow } from "@/lib/ziwei/horoscope";
import { computeFortune, fortuneInputOf, LUCKS } from "@/lib/paid/v2/fortune";
import { buildAnnualView, type AnnualBookLike } from "@/lib/paid/v2/annualView";
import { TAROT, TAROT_DRAW_VERSION, isTarotDraw, type TarotDraw } from "@/lib/paid/v2/tarot";
import { annualTexts, type AnnualSlots } from "@/lib/paid/v2/annualSlots";
import { READING_GUIDE } from "@/lib/paid/v2/guide";
import { SHINSAL_DOMAINS, TAROT_FIELDS as TAROT_V2_FIELDS, situationOf, type V2Requires } from "@/data/paid/v2/schema";
import { isAnnualZiwei } from "@/lib/paid/v2/ziwei";
import { readMyeongri } from "./v2-brief";

const OUT = process.argv[2];
if (!OUT) throw new Error("usage: mat-audit.ts <결과 폴더>");
mkdirSync(OUT, { recursive: true });
const ROOT = process.cwd();
const rel = (p: string) => relative(ROOT, p);
const readJson = (p: string): any => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const listJson = (dir: string): string[] => readdirSync(join(ROOT, dir)).filter(f => f.endsWith(".json")).sort().map(f => `${dir}/${f}`);
const csvCell = (v: unknown) => { const s = v === undefined || v === null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const writeCsv = (name: string, head: readonly string[], rows: readonly (readonly unknown[])[]) => writeFileSync(join(OUT, name), "\uFEFF" + [head, ...rows].map(r => r.map(csvCell).join(",")).join("\n") + "\n");
const HANGUL = /[가-힣]/;

// ── 1. 해석 단위 뽑기 ─────────────────────────────────────────
type Kind = "뜻" | "이미지" | "장면" | "강점" | "조심" | "쓰는 법" | "지금 맥락" | "열쇠말" | "이름";
type Unit = { lens: string; file: string; group: string; key: string; vid: string; field: string; kind: Kind; domain: string; pos: string; period: string; cond: string; text: string };
const units: Unit[] = [];
const DOMAIN: Record<string, string> = { work: "일", money: "돈", study: "공부", love: "연애", marriage: "결혼", relationships: "관계", alone: "혼자", people: "관계", mind: "혼자", rel: "관계", condition: "컨디션", move: "이동", change: "변화", common: "공통" };
const D7 = ["일", "돈", "공부", "연애", "결혼", "관계", "혼자"] as const;
const D8 = [...D7, "컨디션"] as const;
const condOf = (r: any): string => (r ? Object.entries(r).filter(([, v]) => v !== "any" && v !== undefined && !(Array.isArray(v) && !v.length)).map(([k, v]) => `${k}:${Array.isArray(v) ? v.join("+") : v}`).join(" · ") : "");
type Base = Omit<Unit, "field" | "kind" | "text" | "domain" | "pos" | "period" | "cond"> & Partial<Pick<Unit, "domain" | "pos" | "period" | "cond">>;
function push(b: Base, field: string, kind: Kind, text: unknown, extra: Partial<Unit> = {}) {
  if (typeof text !== "string" || !text.trim()) return;
  units.push({ domain: "공통", pos: "", period: "", cond: "", ...b, ...extra, field, kind, text });
}
const pushAll = (b: Base, field: string, kind: Kind, xs: unknown, extra: Partial<Unit> = {}) => { if (Array.isArray(xs)) xs.forEach((t, i) => push(b, `${field}[${i}]`, kind, typeof t === "string" ? t : t?.text, extra)); };
const pushScenes = (b: Base, field: string, scenes: any) => { for (const [d, list] of Object.entries(scenes ?? {})) if (Array.isArray(list)) list.forEach((s: any, i: number) => push(b, `${field}.${d}[${i}]`, "장면", typeof s === "string" ? s : s?.text, { domain: DOMAIN[d] ?? d, cond: condOf(s?.requires) })); };
const pushImage = (b: Base, field: string, img: any) => { if (img) { push(b, `${field}.metaphor`, "이미지", img.metaphor); push(b, `${field}.visual`, "이미지", img.visual); } };

const KV = "src/data/knowledge-v5";
// (a) 명리 타고난 가족
for (const file of listJson(`${KV}/myeongri`)) for (const f of readJson(file).features) {
  const b: Base = { lens: "명리·타고난", file, group: f.family, key: f.id, vid: f.id };
  push(b, "oneLiner", "뜻", f.oneLiner); push(b, "meaning", "뜻", f.meaning); pushImage(b, "image", f.image);
  (f.imageVariants ?? []).forEach((v: any, i: number) => pushImage(b, `imageVariants[${i}]`, v));
  pushScenes(b, "scenes", f.scenes); push(b, "life", "장면", f.life);
  pushAll(b, "strengths", "강점", f.strengths);
  for (const [k, v] of Object.entries(f.forYou ?? {})) push(b, `forYou.${k}`, "강점", v, { cond: k === "base" ? "" : `세기:${k}` });
  pushAll(b, "overuse", "조심", f.overuse); push(b, "shadow", "조심", f.shadow);
  for (const [p, v] of Object.entries(f.positionNuance ?? {})) push(b, `positionNuance.${p}`, "뜻", v, { pos: p });
  for (const k of ["strong", "weak", "duplicate", "clash"]) push(b, `strengthRules.${k}`, "뜻", f.strengthRules?.[k], { cond: `세기:${k}` });
  (f.mbtiLinks ?? []).forEach((m: any, i: number) => push({ lens: "결합", file, group: "명리×MBTI(mbtiLinks)", key: `${f.id}|${m.target}`, vid: f.id }, `mbtiLinks[${i}].why`, "뜻", m.why));
  (f.variants ?? []).forEach((v: any, i: number) => { const vb = { ...b, key: `${f.id}/${v.key}` }; push(vb, `variants[${i}].oneLiner`, "뜻", v.oneLiner); pushImage(vb, `variants[${i}].image`, v.image); push(vb, `variants[${i}].nuance`, "뜻", v.nuance); });
  if (f.remedy) { pushAll(b, "remedy.actions", "쓰는 법", f.remedy.actions); pushAll(b, "remedy.partner", "장면", f.remedy.partner, { domain: "연애" }); push(b, "remedy.places", "쓰는 법", (f.remedy.places ?? []).join(" · ")); }
}
// (b) MBTI 프로필 · 씨앗 · 결합
for (const file of listJson(`${KV}/mbti`)) for (const p of readJson(file).profiles) {
  const b: Base = { lens: "MBTI", file, group: "유형 프로필", key: p.type, vid: `mbti:${p.type}` };
  push(b, "oneLiner", "뜻", p.oneLiner); pushImage(b, "image", p.image);
  p.cognitiveFunctions.forEach((c: any, i: number) => push({ ...b, key: `${p.type}:fn:${c.code}` }, `cognitiveFunctions[${i}].easy`, "뜻", c.easy));
  pushScenes(b, "signals", p.signals); pushAll(b, "shadows", "조심", p.shadows); push(b, "jobs", "이름", (p.jobs ?? []).join(" · "), { domain: "일" });
  (p.conventionalCompat ?? []).forEach((c: any, i: number) => push({ ...b, group: "통념 궁합" }, `conventionalCompat[${i}].why`, "뜻", c.why, { domain: "관계" }));
}
for (const file of listJson(`${KV}/mbti-seeds`)) { const j = readJson(file); for (const [d, list] of Object.entries(j.seeds)) (list as any[]).forEach((s, i) => push({ lens: "MBTI", file, group: "장면 씨앗", key: j.type, vid: `mbti:${j.type}` }, `seeds.${d}[${i}]`, "장면", s.text, { domain: DOMAIN[d], cond: condOf({ rel: s.rel, job: s.job, ctx: s.ctx }) })); }
for (const file of listJson(`${KV}/fusion`)) for (const r of readJson(file).rules) { const b: Base = { lens: "결합", file, group: "명리×MBTI(fusion)", key: `${r.myeongriId}|${r.mbtiTarget}`, vid: r.myeongriId }; push(b, "why", "뜻", r.why); push(b, "scene.text", "장면", r.scene?.text, { cond: condOf(r.scene?.requires) }); }
// (c) 기간(timeline)
{
  const file = `${KV}/timeline/ganji.json`;
  for (const g of readJson(file).entries) {
    const b: Base = { lens: "명리·기간", file, group: "갑자", key: g.ganji, vid: `ganji:${g.ganji}` };
    pushImage(b, "image", g.image); push(b, "imageLine", "이미지", g.imageLine);
    for (const per of ["year", "month"] as const) { const x = g[per], period = per === "year" ? "해" : "달"; push(b, `${per}.mood`, "뜻", x.mood, { period }); push(b, `${per}.keywords`, "열쇠말", x.keywords.join(" · "), { period }); push(b, `${per}.action`, "쓰는 법", x.action, { period }); }
  }
}
{
  const file = `${KV}/timeline/ten-god-period.json`;
  for (const e of readJson(file).entries) {
    const b: Base = { lens: "명리·기간", file, group: "십성 기간", key: e.tenGod, vid: `period:${e.tenGod}` };
    for (const per of ["year", "month"] as const) {
      const x = e[per], period = per === "year" ? "세운" : "월운";
      push(b, `${per}.meaning`, "뜻", x.meaning, { period }); push(b, `${per}.keywords`, "열쇠말", x.keywords.join(" · "), { period });
      x.scenes.forEach((s: any, i: number) => push(b, `${per}.scenes[${i}]`, "장면", s.text, { period, cond: condOf(s.requires) }));
      push(b, `${per}.action`, "쓰는 법", x.action, { period });
      (x.caution ?? []).forEach((c: any, i: number) => push(b, `${per}.caution[${i}]`, "조심", c.text, { period, cond: condOf(c.when) }));
    }
  }
}
{ const file = `${KV}/timeline/badges.json`; for (const x of readJson(file).badges) push({ lens: "명리·기간", file, group: "관계 배지", key: `${x.kind}${x.pair ? `:${x.pair}` : ""}`, vid: `rel:${x.kind}` }, "line", "뜻", x.line); }
{
  const file = `${KV}/timeline/action-templates.json`;
  for (const t of readJson(file).templates) { const w = t.when; const key = w.tenGod ?? w.element ?? w.badge ?? `flow:${(w.flow ?? []).join("")}`; pushAll({ lens: "명리·기간", file, group: "행동 틀", key, vid: w.tenGod ? `period:${w.tenGod}` : `action:${key}` }, "text", "쓰는 법", t.text, { domain: w.domain ? DOMAIN[w.domain] : "공통", cond: w.flow ? `흐름:${w.flow.join("")}` : "" }); }
}
{
  const file = `${KV}/timeline/annual-extra.json`, j = readJson(file);
  for (const [k, v] of Object.entries(j.samjae.lines)) push({ lens: "명리·기간", file, group: "삼재", key: k, vid: `samjae:${k}` }, `samjae.lines.${k}`, "뜻", v);
  for (const [e, v] of Object.entries(j.lucky) as [string, any][]) push({ lens: "명리·기간", file, group: "행운 소품", key: e, vid: `lucky:${e}` }, `lucky.${e}`, "이름", [...v.colors, v.direction, ...v.places].join(" · "));
}
// (d) deep(심화) — 주제마다 렌즈 · 종류 · 영역을 정한다(파일 note 기준)
type DeepRule = { lens: string; period?: string; kind: (facet: string, i: number) => Kind; domain: (facet: string) => string; vid: (key: string, when: string) => string; pos?: (facet: string) => string; cond?: (key: string, facet: string) => string };
const natalVid = (key: string, when: string) => {
  const [t, v] = key.split(":");
  if (t === "group") return when === "any" ? `group:${v}` : `tenGodBalance:${v}:${when.toUpperCase()}`;
  if (t === "element") return when === "any" ? `element:${v}` : `element:${v}:${when.toUpperCase()}`;
  return key; // tenGod:比肩 · shinsal:X · mbti:X · relation:X · seat:X · status:X · ganji:X
};
const periodVid = (key: string) => (key.startsWith("tenGod:") ? `period:${key.slice(7)}` : key.startsWith("group:") ? `periodGroup:${key.slice(6)}` : key);
const DEEP: Record<string, DeepRule> = {
  "annual-domain": { lens: "명리·기간", period: "세운·월운", kind: () => "장면", domain: f => DOMAIN[f] ?? f, vid: k => periodVid(k) },
  "annual-mbti": { lens: "결합", period: "세운·월운", kind: () => "쓰는 법", domain: () => "공통", vid: k => k },
  "annual-relation": { lens: "명리·기간", period: "세운·월운", kind: (_f, i) => (i === 0 ? "쓰는 법" : "조심"), domain: () => "공통", vid: k => `rel:${k.slice(9)}`, pos: f => f.replace("seat:", "") },
  "annual-situation": { lens: "명리·기간", period: "세운·월운", kind: () => "장면", domain: () => "공통", vid: () => "", cond: k => k },
  documents: { lens: "명리·타고난", kind: () => "쓰는 법", domain: f => (f === "exam" ? "공부" : f === "yearTrend" ? "공통" : "일"), vid: natalVid },
  "element-appeal": { lens: "명리·타고난", kind: f => (f === "power" ? "강점" : "쓰는 법"), domain: f => (["loveImage", "profile", "firstMeet"].includes(f) ? "연애" : "일"), vid: natalVid },
  invest: { lens: "명리·타고난", kind: f => (f === "mistake" ? "조심" : f === "principle" ? "쓰는 법" : "뜻"), domain: () => "돈", vid: natalVid },
  "love-attract": { lens: "명리·타고난", kind: () => "장면", domain: () => "연애", vid: natalVid },
  "major-domain": { lens: "명리·기간", period: "대운", kind: () => "장면", domain: f => DOMAIN[f] ?? f, vid: k => periodVid(k) },
  "major-mind": { lens: "명리·기간", period: "대운", kind: () => "쓰는 법", domain: () => "공통", vid: k => periodVid(k) },
  "mbti-growth": { lens: "MBTI", kind: () => "뜻", domain: () => "공통", vid: k => k },
  "red-flags": { lens: "명리·타고난", kind: () => "조심", domain: () => "연애", vid: natalVid },
  "seat-meaning": { lens: "명리·타고난", kind: () => "뜻", domain: () => "공통", vid: k => k, pos: () => "", cond: (_k, f) => (f === "base" ? "" : f) },
  "status-scenes": { lens: "장면 소재", kind: () => "장면", domain: () => "공통", vid: k => k, cond: k => k },
  "work-engine": { lens: "명리·타고난", kind: f => (f === "decision" ? "쓰는 법" : "장면"), domain: () => "일", vid: natalVid },
  "workplace-people": { lens: "명리·타고난", kind: f => (f === "person" ? "뜻" : f === "partnerCaution" ? "조심" : "쓰는 법"), domain: f => (f === "helper" ? "관계" : "일"), vid: natalVid },
  "year-energy": { lens: "명리·기간", period: "해", kind: f => (f === "image" ? "이미지" : f === "easy" ? "뜻" : "장면"), domain: f => DOMAIN[f] ?? "공통", vid: k => k },
};
for (const file of listJson(`${KV}/deep`)) {
  const j = readJson(file), rule = DEEP[j.topic];
  if (!rule) throw new Error(`deep 주제 규칙 없음: ${j.topic}`);
  for (const e of j.entries) {
    const when = e.when ?? "any";
    for (const [facet, xs] of Object.entries(e.items) as [string, string[]][]) xs.forEach((t, i) => push(
      { lens: rule.lens, file, group: `deep:${j.topic}`, key: `${e.key}${when !== "any" ? `/${when}` : ""}`, vid: rule.vid(e.key, when) || (j.topic === "annual-situation" ? `periodGroup:${facet}` : "") },
      `items.${facet}[${i}]`, rule.kind(facet, i), t,
      { domain: rule.domain(facet), period: rule.period ?? "", pos: rule.pos?.(facet) ?? (j.topic === "seat-meaning" ? e.key.replace("seat:", "") : ""), cond: [rule.cond?.(e.key, facet) ?? "", when !== "any" ? `세기:${when}` : ""].filter(Boolean).join(" · ") },
    ));
  }
}
// (e) 연애 신호 · 커리어 · 궁합 장면
{ const file = `${KV}/love/signals.json`; for (const e of readJson(file).entries) { const lens = e.key.startsWith("mbti:") ? "MBTI" : "명리·타고난", b: Base = { lens, file, group: "연애 신호", key: e.key, vid: e.key }; for (const a of ["crush", "contact", "pushPull"]) { push(b, `${a}.line`, "뜻", e[a].line, { domain: "연애" }); e[a].scenes.forEach((s: any, i: number) => push(b, `${a}.scenes[${i}]`, "장면", s.text, { domain: "연애", cond: condOf(s.requires) })); } } }
{
  const file = `${KV}/career/jobs.json`, j = readJson(file);
  for (const t of j.titles) t.jobs.forEach((x: any, i: number) => { const b: Base = { lens: "명리·타고난", file, group: "직무 추천", key: t.key, vid: t.key.startsWith("group:") ? `group:${t.key.slice(6)}` : t.key }; push(b, `jobs[${i}].title`, "이름", x.title, { domain: "일" }); push(b, `jobs[${i}].why`, "쓰는 법", x.why, { domain: "일" }); });
  for (const f of j.fits) for (const [g, v] of Object.entries(f.grow)) push({ lens: "명리·타고난", file, group: "지금 직업 키울 역할", key: `${f.jobId}|${g}`, vid: `group:${g}` }, `grow.${g}`, "쓰는 법", v, { domain: "일", cond: `직업:${f.jobId}` });
}
{ const file = `${KV}/career/catalog.json`; for (const x of readJson(file).jobs) { const b: Base = { lens: "명리·타고난", file, group: "직무 카탈로그", key: x.title, vid: x.keys?.[0] ?? `group:${x.groups[0]}` }; push(b, "title", "이름", x.title, { domain: "일" }); push(b, "why", "쓰는 법", x.why, { domain: "일", cond: x.stages?.length ? `단계:${x.stages.join("+")}` : "" }); } }
{ const file = `${KV}/compat/scenes.json`; for (const t of readJson(file).types) for (const tp of t.topics) { const b: Base = { lens: "궁합", file, group: `관계:${t.type}`, key: tp.key, vid: `compat:${t.type}:${tp.key}` }; push(b, "label", "이름", tp.label); (tp.scenes ?? []).forEach((s: any, i: number) => push(b, `scenes[${i}]`, "장면", s.text)); } }
// (f) 자미
const PALACE_DOMAIN: Record<string, string> = { myeong: "공통", jaebaek: "돈", gwanrok: "일", bucheo: "연애" };
for (const file of listJson(`${KV}/ziwei`)) {
  const j = readJson(file), fam = j.family as string;
  for (const e of j.entries ?? []) {
    if (fam === "deep") {
      const b: Base = { lens: "자미", file, group: `깊은 풀이:${e.palace}`, key: `${e.palace}:${e.bundle}`, vid: `zw:deep:${e.palace}:${e.bundle}` }, dom = PALACE_DOMAIN[e.palace] ?? "공통";
      push(b, "headline", "뜻", e.headline, { domain: dom }); pushAll(b, "reading", "뜻", e.reading, { domain: dom }); pushAll(b, "strengths", "강점", e.strengths, { domain: dom }); pushAll(b, "watch", "조심", e.watch, { domain: dom });
      push(b, "scene.text", "장면", e.scene?.text, { domain: dom, cond: condOf(e.scene?.requires) });
    } else if (e.ziweiId) {
      const b: Base = { lens: "결합", file, group: "자미×MBTI", key: `${e.ziweiId}|${e.mbtiTarget}`, vid: e.ziweiId }; push(b, "why", "뜻", e.why); push(b, "scene.text", "장면", e.scene?.text, { cond: condOf(e.scene?.requires) });
    } else if (e.meaning || e.oneLiner) {
      const b: Base = { lens: "자미", file, group: fam, key: e.id, vid: e.id };
      push(b, "oneLiner", "뜻", e.oneLiner); push(b, "meaning", "뜻", e.meaning); pushImage(b, "image", e.image); (e.imageVariants ?? []).forEach((v: any, i: number) => pushImage(b, `imageVariants[${i}]`, v));
      for (const [k, v] of Object.entries(e.forYou ?? {})) push(b, `forYou.${k}`, "강점", v, { cond: k === "base" ? "" : `밝기:${k}` });
      pushAll(b, "strengths", "강점", e.strengths); pushAll(b, "overuse", "조심", e.overuse); push(b, "shadow", "조심", e.shadow); pushScenes(b, "scenes", e.scenes);
    }
  }
}
// (g) 유료 보강 지식(paid/knowledge)
{
  const P = "src/data/paid/knowledge";
  for (const x of readJson(`${P}/period.json`).items) for (const per of ["major", "annual"] as const) { const b: Base = { lens: "명리·기간", file: `${P}/period.json`, group: "기간 보강", key: x.tenGod, vid: per === "annual" ? `period:${x.tenGod}` : `periodMajor:${x.tenGod}` }; const period = per === "major" ? "대운" : "세운·월운"; push(b, `${per}.periodShadow`, "조심", x[per].periodShadow, { period }); for (const [d, list] of Object.entries(x[per].periodScenes)) (list as any[]).forEach((s, i) => push(b, `${per}.periodScenes.${d}[${i}]`, "장면", s.text, { period, domain: DOMAIN[d], cond: condOf(s.requires) })); }
  for (const x of readJson(`${P}/relation-pairs.json`).items) { const b: Base = { lens: "명리·타고난", file: `${P}/relation-pairs.json`, group: "관계 쌍", key: `${x.featureId}:${x.key}`, vid: x.featureId }; pushAll(b, "strengths", "강점", x.strengths); pushScenes(b, "scenes", x.scenes); }
  for (const x of readJson(`${P}/ten-god-group-none.json`).items) { const b: Base = { lens: "명리·타고난", file: `${P}/ten-god-group-none.json`, group: "묶음 없음", key: x.group, vid: `tenGodBalance:${x.group}:NONE` }; push(b, "oneLiner", "뜻", x.oneLiner); push(b, "meaning", "뜻", x.meaning); push(b, "none", "뜻", x.none); pushAll(b, "strengths", "강점", x.strengths); push(b, "shadow", "조심", x.shadow); push(b, "life", "장면", x.life); }
  for (const x of readJson(`${P}/mbti-strengths.json`).items) pushAll({ lens: "MBTI", file: `${P}/mbti-strengths.json`, group: "유료 강점", key: x.type, vid: `mbti:${x.type}` }, "strengths", "강점", x.strengths);
}
// (h) 측정 — 유료 글감(measure-lines · map-near) · 무료 은행(reportBankC)
const FACET_AREA: Record<string, string> = { 에너지: "관계", 관계: "관계", 일: "일", 생각: "혼자", 마음: "혼자", "가까운 관계": "연애", 유머: "관계", 맞춤: "관계", "나만 아는 나": "혼자" }; // paid/assemble.ts FACET_AREA와 같은 대응
{
  const file = "src/data/paid/measure-lines.json", j = readJson(file);
  for (const [grp, list] of [["양 끝 글감(80 이상 · 20 이하)", j.lines], ["조금 글감(60~79 · 21~40)", j.mild]] as const) for (const l of list as any[]) {
    const b: Base = { lens: "측정", file, group: grp, key: `${l.facet}:${l.pole}`, vid: `facet:${l.facet}:${l.pole}` }, cond = `구간:${l.band}`;
    push(b, "meaning", "뜻", l.meaning, { cond }); push(b, "good", "강점", l.good, { cond }); push(b, "overuse", "조심", l.overuse, { cond });
    push(b, "scene", "장면", l.scene, { cond, domain: FACET_AREA[FACET_TEXT[l.facet as keyof typeof FACET_TEXT].group] ?? "혼자" }); push(b, "tip", "쓰는 법", l.tip, { cond });
  }
  for (const o of j.others) push({ lens: "측정", file, group: "차이 · 일치(친구)", key: `${o.facet}:${o.kind}`, vid: `facet:${o.facet}` }, "text", "뜻", o.text, { cond: o.kind });
  for (const m of j.mids) push({ lens: "측정", file, group: "가운데", key: m.facet, vid: `facet:${m.facet}` }, "text", "뜻", m.text);
  for (const [t, v] of Object.entries(j.maps.attach) as [string, any][]) for (const s of ["self", "others", "differ"]) push({ lens: "측정", file, group: "지도:애착", key: t, vid: `map:attach:${t}` }, `maps.attach.${t}.${s}`, "뜻", v[s]?.text, { cond: s });
  for (const [t, v] of Object.entries(j.maps.focus) as [string, any][]) push({ lens: "측정", file, group: "지도:집중", key: t, vid: `map:focus:${t}` }, `maps.focus.${t}.text`, "뜻", v.text?.text);
  for (const k of ["attach", "focus", "attachOthers"]) push({ lens: "측정", file, group: "지도:가운데", key: k, vid: `map:mid:${k}` }, `maps.middle.${k}`, "뜻", j.maps.middle[k]);
}
{ const file = "src/data/paid/map-near.json", j = readJson(file); for (const [sec, types] of Object.entries(j.attach ? { attach: j.attach, focus: j.focus, attachOthers: j.attachOthers } : {}) as [string, any][]) for (const [t, v] of Object.entries(types) as [string, any][]) for (const [k, x] of Object.entries(v) as [string, any][]) push({ lens: "측정", file, group: `지도 가까움:${sec}`, key: `${t}.${k}`, vid: `map:${sec === "focus" ? "focus" : "attach"}:${t}` }, `${sec}.${t}.${k}`, "뜻", x.text); }
const BANK = "src/data/mirror/reportBankC.json";
{
  const b = readJson(BANK), T = (x: any) => x?.text;
  const SLOT: Record<string, Kind> = { conclusion: "뜻", strength: "강점", direct: "조심", tip: "쓰는 법", interpret: "뜻" };
  for (const [f, v] of Object.entries(b.facets) as [string, any][]) {
    for (const [band, slots] of Object.entries(v.bands) as [string, any][]) for (const [s, list] of Object.entries(slots) as [string, any[]][]) list.forEach((x, i) => push({ lens: "측정", file: BANK, group: "5구간", key: f, vid: `facet:${f}:${Number(band.split("-")[0]) >= 60 ? "high" : Number(band.split("-")[0]) <= 20 ? "low" : "mid"}` }, `facets.${f}.bands.${band}.${s}[${i}]`, SLOT[s] ?? "뜻", T(x), { cond: `구간:${band}` }));
    for (const [dir, bands] of Object.entries(v.gap ?? {}) as [string, any][]) for (const [band, slots] of Object.entries(bands) as [string, any][]) for (const [s, list] of Object.entries(slots) as [string, any[]][]) list.forEach((x, i) => push({ lens: "측정", file: BANK, group: "나/친구 차이", key: `${f}:${dir}`, vid: `gap:${f}:${dir}` }, `facets.${f}.gap.${dir}.${band}.${s}[${i}]`, SLOT[s] ?? "뜻", T(x), { cond: `차이:${band}` }));
    for (const [hl, list] of Object.entries(v.agree ?? {}) as [string, any[]][]) list.forEach((x, i) => push({ lens: "측정", file: BANK, group: "나/친구 일치", key: `${f}:${hl}`, vid: `agree:${f}:${hl}` }, `facets.${f}.agree.${hl}[${i}]`, "뜻", T(x)));
  }
  for (const [a, v] of Object.entries(b.areas) as [string, any][]) for (const [c, list] of Object.entries(v.combos) as [string, any[]][]) list.forEach((x, i) => push({ lens: "측정", file: BANK, group: "면 결합(같은 묶음 두 면)", key: `${v.facets.join("×")}`, vid: `pair:${v.facets.join("×")}` }, `areas.${a}.combos.${c}[${i}]`, "뜻", T(x), { cond: c }));
  for (const [t, v] of Object.entries(b.attach) as [string, any][]) for (const s of ["self", "others", "differ"]) (v[s] ?? []).forEach((x: any, i: number) => push({ lens: "측정", file: BANK, group: "지도:애착", key: t, vid: `map:attach:${t}` }, `attach.${t}.${s}[${i}]`, "뜻", T(x), { cond: s }));
  for (const [t, list] of Object.entries(b.humor) as [string, any[]][]) list.forEach((x, i) => push({ lens: "측정", file: BANK, group: "지도:유머", key: t, vid: `map:humor:${t}` }, `humor.${t}[${i}]`, "뜻", T(x)));
  for (const [t, list] of Object.entries(b.adapt) as [string, any[]][]) list.forEach((x, i) => push({ lens: "측정", file: BANK, group: "지도:적응", key: t, vid: `map:adapt:${t}` }, `adapt.${t}[${i}]`, "뜻", T(x)));
  for (const [t, v] of Object.entries(b.focus) as [string, any][]) (v.variants ?? []).forEach((x: any, i: number) => push({ lens: "측정", file: BANK, group: "지도:집중", key: t, vid: `map:focus:${t}` }, `focus.${t}.variants[${i}]`, "뜻", T(x)));
  for (const [t, list] of Object.entries(b.sense) as [string, any[]][]) list.forEach((x, i) => push({ lens: "측정", file: BANK, group: "지도:감각", key: t, vid: `map:sense:${t}` }, `sense.${t}[${i}]`, "뜻", T(x)));
  for (const [ax, v] of Object.entries(b.mbti) as [string, any][]) for (const st of ["same", "opposite", "slight"]) for (const side of ["self", "others"]) (v[st]?.[side] ?? []).forEach((x: any, i: number) => push({ lens: "결합", file: BANK, group: "MBTI×측정(무료)", key: `${ax}:${st}:${side}`, vid: `mbtiAxis:${ax}:${st}:${side}` }, `mbti.${ax}.${st}.${side}[${i}]`, "뜻", T(x)));
  b.verdict.forEach((x: any, i: number) => push({ lens: "측정", file: BANK, group: "판정 틀", key: "verdict", vid: "verdict" }, `verdict[${i}]`, "뜻", T(x)));
  for (const [k, list] of Object.entries(b.johari) as [string, any[]][]) list.forEach((x, i) => push({ lens: "측정", file: BANK, group: "조하리", key: k, vid: `johari:${k}` }, `johari.${k}[${i}]`, "뜻", T(x)));
}
// (i) 타로 · 그 밖
{ const file = "src/data/paid/tarot-major.json"; for (const c of readJson(file).cards) { const b: Base = { lens: "타로", file, group: "메이저 22", key: `${c.n}`, vid: `tarot:${c.n}` }; push(b, "upright", "열쇠말", c.upright.join(" · "), { cond: "정방향" }); push(b, "reversed", "열쇠말", c.reversed.join(" · "), { cond: "역방향" }); } }
{
  const file = `${KV}/behavior-ontology.json`, j = readJson(file);
  for (const d of j.dimensions) { const b: Base = { lens: "장면 소재", file, group: "행동 차원", key: d.id, vid: `dim:${d.id}` }; push(b, "definition", "뜻", d.definition); push(b, "poles.plus", "뜻", d.poles.plus.description); push(b, "poles.minus", "뜻", d.poles.minus.description); d.sceneTemplates.forEach((s: any, i: number) => push(b, `sceneTemplates[${i}]`, "장면", s.text, { domain: DOMAIN[s.domain], cond: `극:${s.pole}` })); }
  for (const d of j.persona?.dims ?? []) { const b: Base = { lens: "장면 소재", file, group: "정답지 차원", key: d.id, vid: `dim:${d.id}` }; push(b, "plus", "뜻", d.plus); push(b, "minus", "뜻", d.minus); }
}
{
  const file = `${KV}/materials.json`, m = readJson(file).items as Record<string, string>, tags = readJson(`${KV}/persona-tags.json`).items as Record<string, { k: string }>;
  const K: Record<string, Kind> = { situ: "장면", trait: "뜻", explain: "뜻", flow: "뜻", pair: "장면", advice: "쓰는 법" };
  for (const [id, text] of Object.entries(m)) { const k = tags[id]?.k ?? "untagged"; push({ lens: "장면 소재", file, group: `작가 재료(파생):${k}`, key: id, vid: "" }, "text", K[k] ?? "뜻", text); }
}

// (j) 유료 v2 재료(MAT-2a · src/data/paid/v2) — 행(P1 · P2 · P3 · P4 · P1s · M6 · C1) 단위 + 타로 DB(T1)
const V2DIR = "src/data/paid/v2";
type V2U = { row: string; file: string; id: string; key: string; seat?: string; domain: string; kind: string; requires: V2Requires; text: string };
const v2Units: V2U[] = [];
let v2Tarot: any = null;
{
  const V2_LENS: Record<string, string> = { P1: "명리·기간", P2: "명리·기간", P3: "명리·기간", P4: "명리·기간", P1s: "명리·기간", M6: "측정", C1: "지금 맥락" };
  const v2Vid = (row: string, u: any): string => (row === "P1" ? `period:${u.key}` : row === "P2" ? `v2rel:${u.key}@${u.seat}` : row === "P3" ? `v2shin:${u.key}` : row === "P4" ? `v2stage:${u.key}` : row === "P1s" ? `periodGroup:${u.key.split("@")[0]}` : row === "M6" ? `v2m6:${u.key}` : `ctx:${u.key}`);
  if (existsSync(join(ROOT, V2DIR))) for (const file of listJson(V2DIR)) {
    const j = readJson(file);
    if (/\/t1-tarot-[^/]*\.json$/.test(file)) {
      v2Tarot = { cards: [...(v2Tarot?.cards ?? []), ...j.cards] };
      for (const c of j.cards) { const b: Base = { lens: "타로", file, group: "v2:T1", key: `${c.n}`, vid: `tarot:${c.n}` }; push(b, "nameLine", "뜻", c.nameLine); for (const side of ["upright", "reversed"] as const) for (const f of TAROT_V2_FIELDS) push(b, `${side}.${f}`, f === "symbols" ? "이미지" : f === "advice" ? "쓰는 법" : f === "meaning" ? "뜻" : "장면", c[side][f], { cond: side === "upright" ? "정방향" : "역방향", domain: f === "work" ? "일" : f === "love" ? "연애" : f === "relationships" ? "관계" : "공통" }); }
      continue;
    }
    for (const u of j.units) {
      v2Units.push({ ...u, row: j.row, file });
      push({ lens: V2_LENS[j.row], file, group: `v2:${j.row}`, key: u.key, vid: v2Vid(j.row, u) }, u.id, u.kind, u.text, { domain: DOMAIN[u.domain] ?? u.domain, pos: u.seat ?? "", period: u.period === "공통" ? "" : u.period, cond: condOf(u.requires) });
    }
  }
}

// ── 2. 파일 전수 목록 · 읽는 코드 ─────────────────────────────────
const walk = (dir: string, ok: (p: string) => boolean): string[] => readdirSync(join(ROOT, dir)).flatMap(n => { const p = `${dir}/${n}`, s = statSync(join(ROOT, p)); return s.isDirectory() ? (["node_modules", ".next", ".cache"].includes(n) ? [] : walk(p, ok)) : ok(p) ? [p] : []; });
const DATA_FILES = [...walk(KV, p => p.endsWith(".json")), ...walk("src/data/paid", p => p.endsWith(".json")), BANK, "src/lib/brief/data/terms.json", "src/lib/brief/data/props.json"];
const CODE = [...walk("src", p => /\.(ts|tsx)$/.test(p) && !p.startsWith("src/data/")), ...walk("src/data", p => /\.ts$/.test(p))].map(p => ({ p, s: readFileSync(join(ROOT, p), "utf8") }));
const TOOLS = [...walk("tools", p => /\.(ts|mjs)$/.test(p)), ...walk("scripts", p => /\.(ts|mjs)$/.test(p))].filter(p => p !== "tools/paid/mat-audit.ts").map(p => ({ p, s: readFileSync(join(ROOT, p), "utf8") }));
const FIELD: Record<string, string> = { myeongri: "features", mbti: "mbti", fusion: "fusionByFeature", "mbti-seeds": "mbtiSeeds", "timeline/ganji": "ganji", "timeline/ten-god-period": "tenGodPeriod", "timeline/badges": "badges", "timeline/flow-rule": "flowRule", "timeline/action-templates": "actions", "product-narratives": "narratives", "behavior-ontology": "ontology", "love/signals": "loveSignals", "career/jobs": "career", "career/catalog": "catalog", "compat/scenes": "compatScenes", materials: "materials", "persona-tags": "personaTags" };
const areaOf = (p: string) => (p.startsWith("src/lib/paid/v2/") || p.startsWith("src/components/paid/v2/") || p.startsWith("src/app/dev/book-v2") ? "v2 시안" : p.startsWith("src/lib/paid/") ? "paid v1" : /^src\/(lib|components|data)\/mirror\//.test(p) ? "무료 mirror" : /^src\/lib\/(brief|writer|factsheet)\//.test(p) ? "운영 v5(brief · writer)" : p.startsWith("src/lib/ziwei/") ? "자미 모듈" : p.startsWith("src/lib/report-knowledge/") || p.startsWith("src/lib/interpretation-v") ? "옛 v3 · v4" : "그 밖");
function readersOf(file: string): { code: string[]; tools: number } {
  const base = file.split("/").pop()!, sub = file.replace(`${KV}/`, "").replace(/\.json$/, "");
  const dir = sub.split("/")[0];
  const hits = new Set<string>();
  const direct = (s: string) => s.includes(base) && (s.includes(`/${base}`) || s.includes(`"${base}"`) || s.includes(`./${base}`));
  for (const c of CODE) if (direct(c.s)) hits.add(c.p);
  if (file.startsWith(`${KV}/`) && !file.includes("/legacy/") && !file.includes("/ziwei/")) {
    const field = FIELD[sub] ?? FIELD[dir];
    if (field) for (const c of CODE) if (c.p !== "src/lib/brief/knowledge.ts" && new RegExp(`(?:^|[^\\w.])k\\.${field}\\b|\\.k\\.${field}\\b|knowledge\\.${field}\\b`).test(c.s)) hits.add(c.p);
    if (dir === "deep") { const topic = readJson(file).topic; for (const c of CODE) if (c.s.includes(`"${topic}"`)) hits.add(c.p); }
    if (field || dir === "deep") hits.add("src/lib/brief/knowledge.ts");
  }
  if (file.includes("/ziwei/")) { hits.add("src/lib/ziwei/knowledge.ts"); for (const c of CODE) if (/loadZiweiKnowledge|ZiweiKnowledge\b/.test(c.s) && c.p !== "src/lib/ziwei/knowledge.ts") hits.add(c.p); }
  const tools = TOOLS.filter(t => t.s.includes(base)).length;
  return { code: [...hits].sort(), tools };
}
const hangulLeaves = (v: any): { n: number; chars: number } => { if (typeof v === "string") return HANGUL.test(v) ? { n: 1, chars: v.length } : { n: 0, chars: 0 }; if (v && typeof v === "object") return Object.values(v).reduce((a: { n: number; chars: number }, x) => { const r = hangulLeaves(x); return { n: a.n + r.n, chars: a.chars + r.chars }; }, { n: 0, chars: 0 }); return { n: 0, chars: 0 }; };
const NOT_UNITS: Record<string, string> = {
  "id-map.json": "id 대응표(글 없음)", "input-needs.json": "입력 필요 표(글 없음)", "source-index.json": "출처 색인(내부)", "persona-tags.json": "재료 꼬리표(materials 분류에 씀)", "product-narratives.json": "장 계획 · 금지 규칙(작가 지시)", "flow-rule.json": "흐름 세기 규칙", "stage-map.json": "자미 궁 ↔ 명리 대응표",
  "places-abroad.json": "출생지 표", "places-kr.json": "출생지 표", "reviewed.json": "검수 기록", "measure-fixes.json": "글 고침 기록(TEXT_FIXES)", "input-fixes.json": "작가 입력 고침", "mbti-strengths-haeyo.json": "해요체 고침", "gender-love.json": "성별 거르기 목록(기존 장면 13줄을 가리킴)", "intro-toc.json": "책 소개 차례(해석 아님)", "compat-scenes.json": "궁합 장면 나이 · 역할 표(v5 장면 거르기 · 바꿔 끼우기)", "terms.json": "용어 → 쉬운 말 사전", "props.json": "직업별 소품 사전",
};
const legacyLens = (f: string) => (f.includes("/legacy/") ? "옛 자료(v1)" : "");
const invRows: unknown[][] = [];
for (const file of DATA_FILES) {
  const us = units.filter(u => u.file === file), base = file.split("/").pop()!, j = readJson(file), hl = hangulLeaves(j), r = readersOf(file);
  const cnt = <K extends keyof Unit>(k: K) => { const m = new Map<string, number>(); for (const u of us) m.set(u[k] as string, (m.get(u[k] as string) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(([x, n]) => `${x || "—"} ${n}`).join(" · "); };
  const keys = [...new Set(us.map(u => u.key))];
  const fields = [...new Set(us.map(u => u.field.replace(/\[\d+\]/g, "[]").replace(/^(scenes|signals|seeds|periodScenes|items)\.[^.[]+/, "$1.<영역>").replace(/\.(work|money|study|love|marriage|relationships|alone)\b/, ".<영역>")))];
  invRows.push([rel(join(ROOT, file)), legacyLens(file) || [...new Set(us.map(u => u.lens))].join(" · ") || "—", [...new Set(us.map(u => u.group))].join(" · ") || NOT_UNITS[base] || "—", keys.length, keys.slice(0, 6).join(" · "), fields.slice(0, 14).join(" · "), cnt("kind"), cnt("domain"), us.filter(u => u.cond).length ? cnt("cond").split(" · ").slice(0, 8).join(" · ") : "", us.length, us.reduce((a, u) => a + u.text.length, 0), hl.n, NOT_UNITS[base] ?? "", [...new Set(r.code.map(areaOf))].join(" · "), r.code.join(" "), r.tools]);
}
// legacy는 단위로 뽑지 않고 한글 문자열만 센다(deploy-strip.mjs가 배포에서 뺀다).
writeCsv("1-inventory-files.csv", ["파일", "렌즈", "묶음", "값 키 수", "값 키 예", "칸", "종류별 수", "영역별 수", "상황 조건(상위 8)", "해석 단위 수", "글자 수", "한글 문자열 수(전수 대조)", "해석 단위가 아닌 까닭", "읽는 쪽", "읽는 코드(src)", "읽는 도구 수(tools · scripts)"], invRows);
const agg = new Map<string, number>();
for (const u of units) { const k = [u.lens, u.file, u.group, u.kind, u.domain, u.period, u.cond ? "조건 있음" : "조건 없음"].join("\t"); agg.set(k, (agg.get(k) ?? 0) + 1); }
writeCsv("1b-units-by-group.csv", ["렌즈", "파일", "묶음", "종류", "영역", "기간", "상황 조건", "단위 수"], [...agg].map(([k, n]) => [...k.split("\t"), n]));

// ── 3. 엔진이 내는 값(§6) — 정적 대조표 + P1 유나 실제 계산 ─────────────
const P1 = STANDARD_PEOPLE.find(p => p.id === "P1")!;
const m1 = assemblePerson(P1, "2026-12-08", "mat-audit");
const det = analyzeChartDetections(m1.saju);
const inc = analyzeIncoming(m1.saju, "annual", getAnnualPillar(2027));
const months = getMonthlyPillars(2027);
const zFlow = m1.ziwei ? annualFlow(m1.ziwei, 2027) : null;
const natalP1 = { year: m1.saju.pillars.year, month: m1.saju.pillars.month, day: m1.saju.pillars.day, hour: m1.saju.pillars.hour ?? null };
const fortune = computeFortune(fortuneInputOf(natalP1, 2027));
const shinsalNames = [...new Set([...(det.shinsal ?? []).map((s: any) => s.code ?? s.name), ...(det.extraShinsal ?? []).map((s: any) => s.code ?? s.name)])];
const relKinds = [...new Set(det.relations.map((r: any) => r.kind))];
const engineRows: unknown[][] = [
  ["명리", "원국 4기둥 · 오행 · 음양", "있음", "src/lib/saju/calculateSaju.ts · analyze.ts", `${m1.saju.pillars.year.stem}${m1.saju.pillars.year.branch} ${m1.saju.pillars.month.stem}${m1.saju.pillars.month.branch} ${m1.saju.pillars.day.stem}${m1.saju.pillars.day.branch} ${m1.saju.pillars.hour ? m1.saju.pillars.hour.stem + m1.saju.pillars.hour.branch : "-"}`],
  ["명리", "십성 × 자리(천간 · 지지 · 지장간 본기)", "있음", "src/lib/saju/analyze.ts(천간 3 · 지지 지장간 전부) · src/lib/factsheet/build.ts(자리 Slot)", JSON.stringify(m1.saju.tenGods).slice(0, 160)],
  ["명리", "원국 관계(합 · 충 · 형 · 파 · 해 · 원진) + 닿는 자리", "있음", "src/lib/saju/detections/relations.ts(members[].position)", `${det.relations.length}건 · ${relKinds.join(" · ")}`],
  ["명리", "원국 신살 · 귀인", "있음(41종)", "src/lib/saju/shinsal.ts · detections/natalShinsal.ts · extraShinsal.ts", `${shinsalNames.length}종: ${shinsalNames.join(" · ")}`],
  ["명리", "원국 12운성", "있음", "src/lib/saju/detections/analyze.ts:62", det.twelveStages.map((t: any) => `${t.position}:${t.stage}`).join(" · ")],
  ["명리", "격국", "없음", "— (구조 패턴 14종 structureAnalysis.ts로 대신)", "—"],
  ["명리", "조후", "있음(규칙표)", "src/lib/saju/detections/climate.ts · tables.ts CLIMATE_TABLE", "—"],
  ["명리", "대운 · 대운 전환", "있음(전환 시각은 시간 확실할 때만)", "src/lib/saju/customerDayun.ts", "—"],
  ["명리", "세운", "있음", "src/lib/saju/detections/timeline.ts:10", `${getAnnualPillar(2027).stem}${getAnnualPillar(2027).branch}`],
  ["명리", "월운 절기 경계", "있음", "src/lib/saju/detections/timeline.ts:17", `${months.length}달 · 첫 절입 ${months[0]?.startKst}`],
  ["명리", "기간 십성(천간 · 지지 본기)", "있음(지지는 본기만)", "src/lib/saju/detections/analyze.ts:79-80", `2027 ${inc.stemTenGod ?? ""} · ${inc.branchTenGod ?? ""}`],
  ["명리", "기간 관계 × 닿는 원국 자리", "있음", "src/lib/saju/detections/analyze.ts:75 (members[].position)", `2027 ${inc.relations.length}건: ${inc.relations.map((r: any) => `${r.kind}(${r.members.map((x: any) => x.position).join("-")})`).join(" · ")}`],
  ["명리", "기간 신살", "있음(6종 · MAT-2a v2 층)", "analyzeIncoming 없음 · src/lib/paid/v2/fortune.ts periodShinsal(도화 · 역마 · 화개 · 천을귀인 · 문창 · 홍염) → unit.engine.shinsal", fortune.yearUnit.signals.filter((s: any) => s.kind === "shinsal").map((s: any) => s.text).join(" · ") || "2027 해당 없음"],
  ["명리", "기간 12운성(일간 기준)", "있음", "src/lib/saju/detections/analyze.ts:82", `2027 ${inc.twelveStage}`],
  ["자미", "12궁 주성 14", "있음", "src/lib/ziwei/chart.ts:79", m1.ziwei ? m1.ziwei.palaces.map(p => `${p.id}:${p.majors.join("+") || "공궁"}`).join(" · ") : "-"],
  ["자미", "보성 8 · 살성 6", "있음", "src/lib/ziwei/ids.ts:36-49", m1.ziwei ? `${m1.ziwei.palaces.reduce((a, p) => a + p.helpers.length, 0)} · ${m1.ziwei.palaces.reduce((a, p) => a + p.malefics.length, 0)}` : "-"],
  ["자미", "사화(태어난 해) · 닿는 궁", "있음", "src/lib/ziwei/chart.ts:168", m1.ziwei ? m1.ziwei.mutagens.map(x => `${x.mutagen}:${x.palace}`).join(" · ") : "-"],
  ["자미", "대한", "있음", "src/lib/ziwei/chart.ts:126 · horoscope.ts:26(대한 사화)", "—"],
  ["자미", "유년", "부분(유년 명궁 · 유년 사화만)", "src/lib/ziwei/horoscope.ts:42", zFlow ? `2027 유년 명궁 ${(zFlow as any).lifePalace ?? JSON.stringify(zFlow).slice(0, 40)}` : "-"],
  ["측정", "면별 점수 · 5구간", "있음", "src/lib/mirror/measure.ts:54 · :235", m1.measure ? `${Object.values(m1.measure.facets).filter((f: any) => f.self).length}면` : "-"],
  ["측정", "나/친구 차이(20점 이상)", "있음", "src/lib/mirror/measure.ts:239 · src/lib/paid/measure/read.ts:70", m1.measure ? FACET_IDS.filter(f => m1.measure!.facets[f].gap).join(" · ") : "-"],
  ["측정", "일치(싱크로율)", "있음", "src/lib/mirror/measure.ts:91 · :106", "—"],
  ["측정", "결합 쌍 판정", "없음", "— (reportBankC areas.combos 글만 있고 계산 없음)", "—"],
  ["측정", "유형 지도", "부분(애착 · 집중 2면 지도 · 유머 최고 면 · 적응 · 감각 한 면 칩)", "src/lib/mirror/measure.ts:272 · :278 · :285 · report.ts:44", "—"],
  ["MBTI", "입력 × 측정 축", "부분(유료 judge()의 4축 일치 · 갈림만)", "src/lib/paid/judge.ts:126-136 · src/lib/paid/v2/confidence.ts:49", m1.judgements.filter((j: any) => j.lenses?.some((l: any) => l.lens === "mbti")).map((j: any) => `${j.axis}:${j.kind}`).join(" · ")],
];
writeCsv("2-engine-values.csv", ["렌즈", "§6 값", "계산", "어디서", "P1 유나 실제(2027)"], engineRows);

// ── 4. 빈칸 표(§3 대비) ─────────────────────────────────────────
type Cell = { row: string; value: string; domain: string; kind: string; have: number; min: number };
const cells: Cell[] = [];
type RowDef = { id: string; sec: string; lens: string; name: string; values: number; cols: ("신년운" | "종합")[]; note: string; cellsA: Cell[]; cellsB: Cell[] };
const rows: RowDef[] = [];
const by = (f: (u: Unit) => boolean) => units.filter(f);
function addRow(id: string, sec: string, lens: string, name: string, values: readonly string[], cols: RowDef["cols"], note: string, specA: (v: string) => { domain: string; kind: string; have: number; min: number }[], specB: (v: string) => { domain: string; kind: string; have: number; min: number }[]) {
  const cellsA = values.flatMap(v => specA(v).map(c => ({ row: id, value: v, ...c, have: Math.min(c.have, 999) })));
  const cellsB = values.flatMap(v => specB(v).map(c => ({ row: id, value: v, ...c })));
  rows.push({ id, sec, lens, name, values: values.length, cols, note, cellsA, cellsB });
  cells.push(...cellsA);
}
const per = (domains: readonly string[], kinds: readonly [string, number][], have: (d: string, k: string) => number) => domains.flatMap(d => kinds.map(([k, min]) => ({ domain: d, kind: k, min, have: have(d, k) })));
const flat = (kinds: readonly [string, number][], have: (k: string) => number) => kinds.map(([k, min]) => ({ domain: "—", kind: k, min, have: have(k) }));
const NATAL_A: [string, number][] = [["장면", 3], ["쓰는 법", 2]];
const PERIOD_A: [string, number][] = [["장면", 6]];

// §3.1 측정
const bankSlot = (f: string, band: string, s: string) => by(u => u.file === BANK && u.group === "5구간" && u.key === f && u.cond === `구간:${band}` && u.field.endsWith(`]`) && u.field.includes(`.${s}[`)).length;
addRow("M1", "3.1", "측정", "면 × 5구간 × 결론 · 강점 · 직설 · 해 볼 것", FACET_IDS.flatMap(f => ["0-19", "20-39", "40-59", "60-79", "80-100"].map(b => `${f}:${b}`)), ["신년운", "종합"], "무료 은행 그대로. 신년운은 상위 성향만 씀",
  v => { const [f, b] = v.split(":"); return [["conclusion", "결론"], ["strength", "강점"], ["direct", "직설"], ["tip", "해 볼 것"]].map(([s, k]) => ({ domain: "—", kind: k, min: 1, have: bankSlot(f, b, s) })); },
  v => { const [f, b] = v.split(":"); return [["conclusion", "결론"], ["strength", "강점"], ["direct", "직설"], ["tip", "해 볼 것"]].map(([s, k]) => ({ domain: "—", kind: k, min: 1, have: bankSlot(f, b, s) })); });
const POLES = FACET_IDS.flatMap(f => ["high", "low"].map(p => `${f}:${p}`));
const poleUnits = (v: string) => by(u => u.lens === "측정" && u.vid === `facet:${v}`);
addRow("M2", "3.1", "측정", "면 × 극(높음 · 낮음) × 영역 7 → 장면 · 쓰는 법", POLES, ["종합"], "있는 것: 유료 글감 양 끝 · 조금 장면 1줄씩(면 묶음 영역 하나) · 해 볼 것(영역 없음)",
  v => per(D7, NATAL_A, (d, k) => poleUnits(v).filter(u => u.kind === k && u.domain === d).length),
  v => flat(NATAL_A, k => poleUnits(v).filter(u => u.kind === k).length));
const FRIEND = FACET_IDS.filter(f => (readJson(BANK).facets[f].friend));
const GAPV = FRIEND.flatMap(f => ["higher", "lower"].map(d => `${f}:${d}`));
addRow("M3", "3.1", "측정", "면 × 나/친구 차이(친구가 더 높게 · 더 낮게) → 뜻 · 영역 장면", GAPV, ["종합"], "뜻은 무료 은행 gap + 유료 others에 있음, 영역 장면 없음",
  v => [{ domain: "—", kind: "뜻", min: 1, have: by(u => u.vid === `gap:${v}` || (u.group === "차이 · 일치(친구)" && u.key === `${v.split(":")[0]}:gap-${v.split(":")[1]}-20`)).length }, ...per(D7, [["장면", 3]], () => 0)],
  v => [{ domain: "—", kind: "뜻", min: 1, have: by(u => u.vid === `gap:${v}`).length }, { domain: "—", kind: "장면", min: 3, have: 0 }]);
const PAIRS_HAVE = [...new Set(by(u => u.group.startsWith("면 결합")).map(u => u.key))];
const PAIRS = [...PAIRS_HAVE, ...Array.from({ length: 30 - PAIRS_HAVE.length }, (_, i) => `새 쌍 ${i + 1}(설계 창이 정함)`)];
addRow("M4", "3.1", "측정", "성향 결합(의미 있는 쌍 약 30) → 뜻 · 긴장/보완 · 장면", PAIRS, ["종합"], `있는 쌍 ${PAIRS_HAVE.length}(무료 은행 areas: 같은 묶음 두 면 · 계산 코드 없음) — 나머지 ${30 - PAIRS_HAVE.length}쌍 목록 미정`,
  v => [{ domain: "—", kind: "뜻", min: 1, have: by(u => u.vid === `pair:${v}`).length }, { domain: "—", kind: "긴장/보완", min: 1, have: 0 }, ...per(D7, [["장면", 3]], () => 0)],
  v => [{ domain: "—", kind: "뜻", min: 1, have: by(u => u.vid === `pair:${v}`).length }, { domain: "—", kind: "긴장/보완", min: 1, have: 0 }, { domain: "—", kind: "장면", min: 3, have: 0 }]);
const MAPS = [...["secure", "anxious", "avoidant", "fearful"].map(t => `attach:${t}`), ...["mood", "cope", "tease", "selfdp"].map(t => `humor:${t}`), ...["high", "low"].map(t => `adapt:${t}`), ...["aggressive", "defensive", "allround", "easygoing"].map(t => `focus:${t}`), ...["0-19", "20-39", "40-59", "60-79", "80-100"].map(t => `sense:${t}`)];
addRow("M5", "3.1", "측정", "유형 지도(애착 · 유머 · 적응 · 집중 · 감각) × 영역 → 장면", MAPS, ["종합"], "지도 글(영역 없음)은 B에서만 장면으로 셈",
  () => per(D7, [["장면", 3]], () => 0),
  v => flat([["장면", 3]], () => by(u => u.vid === `map:${v}`).length));
addRow("M6", "3.1", "측정", "면 × 기간 십성 묶음 → 쓰는 법(올해 운을 내 결로)", FACET_IDS.flatMap(f => ["PEER", "OUTPUT", "WEALTH", "OFFICER", "RESOURCE"].map(g => `${f}:${g}`)), ["신년운"], "없음(R-1.3은 GROUP_FACETS 대응표 + 시안 글로 대신)",
  () => flat([["쓰는 법", 2]], () => 0), () => flat([["쓰는 법", 2]], () => 0));

// §3.2 명리 타고난
const featureIds = (fams: readonly string[]) => [...new Set(by(u => u.file.includes("/myeongri/") && u.lens === "명리·타고난" && fams.includes(u.group)).map(u => u.vid))];
const natalHave = (vid: string, d: string | null, k: string) => by(u => u.lens === "명리·타고난" && u.vid === vid && u.kind === k && (k !== "장면" || !u.cond) && (d === null || u.domain === d)).length;
const COMP_FAMS = ["dayMaster", "dayPillar", "element", "structure", "climate", "shinsal", "gwiin"];
const OTHER_FAMS = ["tenGod", "tenGodBalance", "twelveStage", "relation", "yinYang", "stem", "branch"];
addRow("N1", "3.2", "명리·타고난", "있는 가족(§4 종합: 일간 · 일주 · 오행 · 격국(구조) · 조후 · 신살 · 귀인) × 영역 7 → 장면 · 쓰는 법", featureIds(COMP_FAMS), ["종합"], "신년운은 일간 · 일주 바탕 한 줄만(있음). 조건 걸린 장면은 빼고 셈",
  v => per(D7, NATAL_A, (d, k) => natalHave(v, d, k)), v => flat(NATAL_A, k => natalHave(v, null, k)));
addRow("N1b", "3.2", "명리·타고난", "있는 가족(§4에 이름 없음: 십성 · 십성 균형 · 12운성 · 관계 · 음양 · 천간 · 지지) × 영역 7", featureIds(OTHER_FAMS), [], "§4 신년운 · 종합 열에 이름이 없어 합계에서 뺌(커리어 · 연애 · 지금 종합 카드가 씀)",
  v => per(D7, NATAL_A, (d, k) => natalHave(v, d, k)), v => flat(NATAL_A, k => natalHave(v, null, k)));
const TG = ["比肩", "劫財", "食神", "傷官", "偏財", "正財", "偏官", "正官", "偏印", "正印"];
const GROUP_OF: Record<string, string> = { 比肩: "PEER", 劫財: "PEER", 食神: "OUTPUT", 傷官: "OUTPUT", 偏財: "WEALTH", 正財: "WEALTH", 偏官: "OFFICER", 正官: "OFFICER", 偏印: "RESOURCE", 正印: "RESOURCE" };
const SEATS = ["연간", "연지", "월간", "월지", "일지", "시간", "시지"];
addRow("N2", "3.2", "명리·타고난", "십성 × 자리(연 · 월 · 시 × 천간 · 지지, 일지) → 뜻 · 영역 장면 · 쓰는 법", TG.flatMap(t => SEATS.map(s => `${t}@${s}`)), ["종합"], "십성 가족 positionNuance는 기둥 단위(천간 · 지지 구분 없음) 40줄 — 자리 뜻으로는 0으로 셈",
  () => [{ domain: "—", kind: "뜻", min: 1, have: 0 }, ...per(D7, NATAL_A, () => 0)], () => [{ domain: "—", kind: "뜻", min: 1, have: 0 }, ...flat(NATAL_A, () => 0)]);
const COMBO_MAP: Record<string, string> = { 식신생재: "structure:OUTPUT_GENERATES_WEALTH", 재생관: "structure:WEALTH_GENERATES_OFFICER", 관살혼잡: "structure:MIXED_OFFICER_KILLING" };
const COMBOS = ["식신생재", "재생관", "관인상생", "상관견관", "식신제살", "관살혼잡", ...Array.from({ length: 10 }, (_, i) => `조합 ${i + 1}(설계 창이 정함)`)];
addRow("N3", "3.2", "명리·타고난", "십성 조합(고전 조합 약 16) → 뜻 · 영역 장면 · 쓰는 법", COMBOS, ["종합"], "구조 패턴 3개(식상생재 · 재생관 · 관살혼잡)는 엔진 · 데이터 있음. 관인상생 · 상관견관 · 식신제살은 없음. 나머지 10개 목록 미정",
  v => [{ domain: "—", kind: "뜻", min: 1, have: COMBO_MAP[v] ? natalHave(COMBO_MAP[v], null, "뜻") : 0 }, ...per(D7, NATAL_A, (d, k) => (COMBO_MAP[v] ? natalHave(COMBO_MAP[v], d, k) : 0))],
  v => [{ domain: "—", kind: "뜻", min: 1, have: COMBO_MAP[v] ? natalHave(COMBO_MAP[v], null, "뜻") : 0 }, ...flat(NATAL_A, k => (COMBO_MAP[v] ? natalHave(COMBO_MAP[v], null, k) : 0))]);
const RELK = ["STEM_HAP", "YUKHAP", "SAMHAP", "BANGHAP", "CHUNG", "HYEONG", "PA", "HAE", "WONJIN"];
const SEAT_PAIRS = ["연-월", "연-일", "연-시", "월-일", "월-시", "일-시"];
addRow("N4", "3.2", "명리·타고난", "관계(합 · 충 · 형 · 파 · 해 · 원진 9종) × 원국 자리 쌍 6 → 자리별 뜻", RELK.flatMap(r => SEAT_PAIRS.map(p => `${r}@${p}`)), ["종합"], "관계 쌍 43(글자 쌍) · 관계 가족 positionNuance(기둥 하나)는 있음 — 자리 쌍 뜻 0. 원진은 관계 가족에 없음",
  () => flat([["뜻", 1]], () => 0), () => flat([["뜻", 1]], () => 0));

// §3.3 명리 기간
const periodScenes = (tg: string, d: string | null) => by(u => u.vid === `period:${tg}` && u.kind === "장면" && !u.cond && (d === null || u.domain === d)).length;
addRow("P1", "3.3", "명리·기간", "세운 · 월운 십성 × 영역 8 → 장면 6", TG, ["신년운"], "있는 것: period.json 세운 장면 2 × 7영역 · annual-domain 3 × 6영역 · ten-god-period 장면(영역 없음 · B에만)",
  v => per(D8, PERIOD_A, d => periodScenes(v, d)), v => flat(PERIOD_A, () => periodScenes(v, null)));
const SITU = ["status:employee", "status:job_seeker", "status:student", "status:business", "status:freelancer", "status:other", "love:single", "love:dating", "love:married"];
addRow("P1s", "3.3", "명리·기간", "세운 · 월운 십성 묶음 × 상황 9(일 6 · 연애 3) → 상황 장면 1 이상", ["PEER", "OUTPUT", "WEALTH", "OFFICER", "RESOURCE"].flatMap(g => SITU.map(s => `${g}@${s}`)), ["신년운"], "annual-situation(묶음 단위)",
  v => { const [g, s] = v.split("@"); return flat([["상황 장면", 1]], () => by(u => u.group === "deep:annual-situation" && u.key === s && u.vid === `periodGroup:${g}`).length); },
  v => { const [g, s] = v.split("@"); return flat([["상황 장면", 1]], () => by(u => u.group === "deep:annual-situation" && u.key === s && u.vid === `periodGroup:${g}`).length); });
addRow("P2", "3.3", "명리·기간", "관계 9종 × 닿는 원국 자리 4 × 영역 8 → 장면 6", RELK.flatMap(r => ["year", "month", "day", "hour"].map(p => `${r}@${p}`)), ["신년운"], "annual-relation은 자리마다 쓸 거리 · 살필 거리 한 쌍(장면 아님 · 방합 없음) — 장면 0",
  () => per(D8, PERIOD_A, () => 0), () => flat(PERIOD_A, () => 0));
const PSHIN = ["DOHWASAL", "YEOKMASAL", "HWAGAE", "CHEON_EUL_GWIIN", "MUN_CHANG_GWIIN", "HONGYEOMSAL"];
addRow("P3", "3.3", "명리·기간", "기간 신살(도화 · 역마 · 화개 · 천을귀인 · 문창 + 홍염) × 영역 8 → 장면 6", PSHIN, ["신년운"], "엔진도 부분(fortune.ts 4종). love-attract의 도화 · 홍염은 타고난 연애 재료라 셈에 넣지 않음",
  () => per(D8, PERIOD_A, () => 0), () => flat(PERIOD_A, () => 0));
const STAGES = ["長生", "沐浴", "冠帶", "建祿", "帝旺", "衰", "病", "死", "墓", "絶", "胎", "養"];
addRow("P4", "3.3", "명리·기간", "기간 12운성(일간 기준) × 영역 8 → 장면 6", STAGES, ["신년운"], "엔진 있음 · 재료 0(타고난 12운성 가족 장면은 기간 글이 아님)",
  () => per(D8, PERIOD_A, () => 0), () => flat(PERIOD_A, () => 0));
addRow("P5", "3.3", "명리·기간", "해 기운(판매하는 해 2027 丁未 · 2028 戊申)", ["丁未", "戊申"], ["신년운"], "year-energy 3갑자(丙午 · 丁未 · 戊申) + ganji 60 해 줄",
  v => flat([["해 그림 · 뜻 · 영역", 1]], () => by(u => u.group === "deep:year-energy" && u.key === `ganji:${v}`).length), v => flat([["해 그림 · 뜻 · 영역", 1]], () => by(u => u.group === "deep:year-energy" && u.key === `ganji:${v}`).length));
addRow("P6", "3.3", "명리·기간", "대운 십성 묶음 × 영역 8 → 장면 6(대운 상품 열 — 참고)", ["PEER", "OUTPUT", "WEALTH", "OFFICER", "RESOURCE"], [], "major-domain 3 × 6영역(이동 포함) + period.json 대운 장면. 종합은 「대운 · 세운 요약」만이라 합계에서 뺌",
  v => per(D8, PERIOD_A, d => by(u => (u.vid === `periodGroup:${v}` || TG.filter(t => GROUP_OF[t] === v).some(t => u.vid === `periodMajor:${t}`)) && u.kind === "장면" && !u.cond && u.domain === d).length),
  v => flat(PERIOD_A, () => by(u => (u.vid === `periodGroup:${v}` || TG.filter(t => GROUP_OF[t] === v).some(t => u.vid === `periodMajor:${t}`)) && u.kind === "장면" && !u.cond && u.period === "대운").length));

// §3.4 자미
const deepStar = (palace: string, star: string) => by(u => u.group === `깊은 풀이:${palace}` && u.key.split(":")[1].split("-").includes(star));
const ZW_STARS = [...MAJOR_STARS, "empty"];
addRow("Z1", "3.4", "자미", "12궁 × 주성(14 + 공궁) → 풀이 · 장면 3 · 쓰는 법 2(영역 = 그 궁)", PALACES.flatMap(p => ZW_STARS.map(s => `${p}:${s}`)), ["종합"], "깊은 풀이 4궁(명 · 재백 · 관록 · 부처) × 39묶음(단독 14 · 쌍 24 · 공궁) — 쌍 묶음은 두 별 모두에 셈",
  v => { const [p, s] = v.split(":"), us = deepStar(p, s); return [{ domain: p, kind: "풀이", min: 1, have: us.filter(u => u.kind === "뜻").length }, { domain: p, kind: "장면", min: 3, have: us.filter(u => u.kind === "장면").length }, { domain: p, kind: "쓰는 법", min: 2, have: us.filter(u => u.kind === "쓰는 법").length }]; },
  v => { const [p, s] = v.split(":"), us = deepStar(p, s); return [{ domain: "—", kind: "풀이", min: 1, have: us.filter(u => u.kind === "뜻").length }, { domain: "—", kind: "장면", min: 3, have: us.filter(u => u.kind === "장면").length }, { domain: "—", kind: "쓰는 법", min: 2, have: us.filter(u => u.kind === "쓰는 법").length }]; });
addRow("Z2", "3.4", "자미", "사화(록 · 권 · 과 · 기) × 궁 12 → 뜻", MUTAGENS.flatMap(m => PALACES.map(p => `${m}@${p}`)), ["종합"], "사화 4개 일반 뜻만 있음(궁별 0). 지금 카드는 록 · 기만 씀",
  () => flat([["뜻", 1]], () => 0), () => flat([["뜻", 1]], () => 0));
addRow("Z3", "3.4", "자미", "보성 8 · 살성 6 × 궁 12 → 한 줄", [...HELPER_STARS, ...MALEFIC_STARS].flatMap(s => PALACES.map(p => `${s}@${p}`)), ["종합"], "별 뜻은 있음(궁별 0)",
  () => flat([["한 줄", 1]], () => 0), () => flat([["한 줄", 1]], () => 0));

// §3.5 MBTI
addRow("B2", "3.5", "MBTI", "입력 MBTI × 측정 축(4축 × 같음 · 반대 · 살짝 × 나 · 친구) → 유료 장면 3", ["EI", "SN", "TF", "JP"].flatMap(a => ["same", "opposite", "slight"].flatMap(s => ["self", "others"].map(x => `${a}:${s}:${x}`))), ["종합"], "무료 은행에 칸마다 2줄(무료 시트 글) — 유료 장면 0",
  () => flat([["장면", 3]], () => 0), () => flat([["장면", 3]], () => 0));

// §3.6 지금 맥락 기준표 · §7 타로
const CTX_NEW = [...TG, ...RELK, ...PSHIN, ...STAGES];
const CTX_COMP = [...TG, "PEER", "OUTPUT", "WEALTH", "OFFICER", "RESOURCE", ...MAJOR_STARS, ...MUTAGENS, ...PSHIN, ...RELK];
const CTX_SIT = ["공통", ...SITU];
addRow("C1a", "3.6", "지금 맥락", "지금 맥락 기준표 — 신년운 개념(십성 10 · 관계 9 · 기간 신살 6 · 12운성 12) × 공통 · 상황 9", CTX_NEW, ["신년운"], "한 곳에 모은 표 없음(개념 범위는 MAT-1 가정)",
  () => CTX_SIT.map(s => ({ domain: s, kind: "맥락 한 줄", min: 1, have: 0 })), () => flat([["맥락 한 줄", 1]], () => 0));
addRow("C1b", "3.6", "지금 맥락", "지금 맥락 기준표 — 종합 개념(십성 10 · 묶음 5 · 자미 주성 14 · 사화 4 · 신살 6 · 관계 9) × 공통 · 상황 9", CTX_COMP, ["종합"], "신년운 표와 겹치는 개념 25는 한 번만 쓰면 됨(두 열 합계에는 각각 넣음)",
  () => CTX_SIT.map(s => ({ domain: s, kind: "맥락 한 줄", min: 1, have: 0 })), () => flat([["맥락 한 줄", 1]], () => 0));
const TAROT_FIELDS = ["뜻", "그림 상징", "올해", "일", "연애", "관계", "조언"];
addRow("T1", "7", "타로", "타로 22 × 정/역 × (뜻 · 그림 상징 · 올해 · 일 · 연애 · 관계 · 조언) + 이름 한 줄 뜻", Array.from({ length: 22 }, (_, i) => String(i)), ["신년운", "종합"], "있는 것: 정 · 역 열쇠말 3개씩(문장 0)",
  () => [...["정", "역"].flatMap(o => TAROT_FIELDS.map(f => ({ domain: o, kind: f, min: 1, have: 0 }))), { domain: "—", kind: "이름 한 줄 뜻", min: 1, have: 0 }],
  () => [...["정", "역"].flatMap(o => TAROT_FIELDS.map(f => ({ domain: o, kind: f, min: 1, have: 0 }))), { domain: "—", kind: "이름 한 줄 뜻", min: 1, have: 0 }]);

// ── 4c. MATERIALS-02 §1.1 행별 목표(신년운 열 8행) — MAT-2a가 채운 뒤 빈칸 · 얇음을 다시 잰다 ──
// MAT-2a.1: P행 칸은 장면만 센다(두 문장 장면의 둘째 문장을 옮긴 「쓰는 법」은 장면이 아님). v2 단위 수 열은 쓰는 법을 포함한 전체.
type Row02 = { id: string; name: string; target: string; cells: Cell[]; v2: number };
const rows02: Row02[] = [];
const v2n = (row: string, f: (u: V2U) => boolean) => v2Units.filter(u => u.row === row && f(u)).length;
const c02 = (row: string, value: string, domain: string, kind: string, min: number, have: number): Cell => ({ row, value, domain, kind, min, have });
const D8_EN: Record<string, string> = { 일: "work", 돈: "money", 공부: "study", 연애: "love", 결혼: "marriage", 관계: "relationships", 혼자: "alone", 컨디션: "condition" };
const KO_OF: Record<string, string> = Object.fromEntries(Object.entries(D8_EN).map(([k, v]) => [v, k]).concat([["change", "변화"], ["common", "공통"]]));
const conditioned = (r: V2Requires) => r.relationship !== "any" || r.job !== "any" || r.children !== "any";
rows02.push({ id: "P1", name: "기간 십성 10 × 영역 8 → 장면 6(있는 조건 없는 장면 + v2 장면 — v2는 상황 조건 장면도 셈, MATERIALS-02 §1.3)", target: "모자란 180", v2: v2n("P1", () => true),
  cells: TG.flatMap(t => D8.map(d => c02("P1", t, d, "장면", 6, periodScenes(t, d) + v2n("P1", u => u.kind === "장면" && u.key === t && u.domain === D8_EN[d] && conditioned(u.requires))))) });
rows02.push({ id: "P2", name: "기간 관계 9 × 닿는 자리 4 → 뜻 1 + 그 자리 영역 장면 3", target: "144", v2: v2n("P2", () => true),
  cells: RELK.flatMap(r => ["year", "month", "day", "hour"].flatMap(p => [c02("P2", `${r}@${p}`, "공통", "뜻", 1, v2n("P2", u => u.key === r && u.seat === p && u.kind === "뜻")), c02("P2", `${r}@${p}`, p === "year" ? "관계" : p === "month" ? "일" : p === "day" ? "연애 · 변화" : "변화", "장면", 3, v2n("P2", u => u.key === r && u.seat === p && u.kind === "장면"))])) });
rows02.push({ id: "P3", name: "기간 신살 6 → 뜻 1 + 닿는 영역 2 × 장면 4", target: "54", v2: v2n("P3", () => true),
  cells: PSHIN.flatMap(k => [c02("P3", k, "공통", "뜻", 1, v2n("P3", u => u.key === k && u.kind === "뜻")), ...SHINSAL_DOMAINS[k as keyof typeof SHINSAL_DOMAINS].map(d => c02("P3", k, KO_OF[d], "장면", 4, v2n("P3", u => u.key === k && u.kind === "장면" && u.domain === d)))]) });
rows02.push({ id: "P4", name: "기간 12운성 12 → 뜻 1 + 컨디션 장면 2 + 일 장면 2", target: "60", v2: v2n("P4", () => true),
  cells: STAGES.flatMap(k => [c02("P4", k, "공통", "뜻", 1, v2n("P4", u => u.key === k && u.kind === "뜻")), c02("P4", k, "컨디션", "장면", 2, v2n("P4", u => u.key === k && u.kind === "장면" && u.domain === "condition")), c02("P4", k, "일", "장면", 2, v2n("P4", u => u.key === k && u.kind === "장면" && u.domain === "work"))]) });
rows02.push({ id: "P1s", name: "해 상황(annual-situation v2) — 묶음 5 × 상황 9 → 구체 장면 2(45칸을 v2 판으로 다시 씀)", target: "45칸(장면 90)", v2: v2n("P1s", () => true),
  cells: ["PEER", "OUTPUT", "WEALTH", "OFFICER", "RESOURCE"].flatMap(g => SITU.map(st => c02("P1s", `${g}@${st}`, "—", "장면", 2, v2n("P1s", u => u.kind === "장면" && u.key === `${g}@${st}`)))) });
rows02.push({ id: "M6", name: "면 20 × 극 2 × 기간 십성 묶음 5 → 쓰는 법 1", target: "200", v2: v2n("M6", () => true),
  cells: FACET_IDS.flatMap(f => ["high", "low"].flatMap(pl => ["PEER", "OUTPUT", "WEALTH", "OFFICER", "RESOURCE"].map(g => c02("M6", `${f}:${pl}@${g}`, "—", "쓰는 법", 1, v2n("M6", u => u.key === `${f}:${pl}@${g}`))))) });
const ctxOf = (k: string) => v2Units.filter(u => u.row === "C1" && u.key === k).map(u => situationOf(u.requires));
rows02.push({ id: "C1", name: "지금 맥락표(신년운 개념 37) → 공통 1 + 맞는 상황 4 이상(일 상태 1 · 연애 상태 1 이상)", target: "개념마다 공통 1 + 맞는 상황들", v2: v2n("C1", () => true),
  cells: CTX_NEW.flatMap(k => { const xs = ctxOf(k), sit = new Set(xs.filter(x => x && x !== "공통")); return [c02("C1", k, "공통", "맥락 한 줄", 1, xs.filter(x => x === "공통").length), c02("C1", k, "상황(서로 다른)", "맥락 한 줄", 4, sit.size), c02("C1", k, "일 상태", "맥락 한 줄", 1, [...sit].filter(x => String(x).startsWith("status:")).length), c02("C1", k, "연애 상태", "맥락 한 줄", 1, [...sit].filter(x => String(x).startsWith("love:")).length)]; }) });
rows02.push({ id: "T1", name: "타로 22 × 정/역 × 7칸 + 이름 한 줄 뜻", target: "330", v2: v2Tarot ? v2Tarot.cards.length * 15 : 0,
  cells: Array.from({ length: 22 }, (_, n) => { const c = v2Tarot?.cards?.find((x: any) => x.n === n); return [...(["upright", "reversed"] as const).flatMap(side => TAROT_V2_FIELDS.map(f => c02("T1", String(n), side === "upright" ? "정" : "역", f, 1, c?.[side]?.[f] ? 1 : 0))), c02("T1", String(n), "—", "이름 한 줄 뜻", 1, c?.nameLine ? 1 : 0)]; }).flat() });

const sumCells = (cs: readonly Cell[]) => ({ cells: cs.length, empty: cs.filter(c => c.have === 0).length, thin: cs.filter(c => c.have > 0 && c.have < c.min).length, ok: cs.filter(c => c.have >= c.min).length, need: cs.reduce((a, c) => a + c.min, 0), have: cs.reduce((a, c) => a + Math.min(c.have, c.min), 0), gap: cs.reduce((a, c) => a + Math.max(0, c.min - c.have), 0) });
const rowSummary = rows.map(r => ({ r, A: sumCells(r.cellsA), B: sumCells(r.cellsB) }));
writeCsv("3-gap-rows.csv", ["행", "§", "렌즈", "값 × 칸", "값 수", "신년운", "종합", "A 칸 수", "A 빈칸", "A 얇음", "A 충족", "A 필요 단위", "A 있음(최소까지)", "A 모자람", "B 칸 수", "B 빈칸", "B 얇음", "B 충족", "B 필요 단위", "B 있음(최소까지)", "B 모자람", "메모"],
  rowSummary.map(({ r, A, B }) => [r.id, r.sec, r.lens, r.name, r.values, r.cols.includes("신년운") ? "○" : "", r.cols.includes("종합") ? "○" : "", A.cells, A.empty, A.thin, A.ok, A.need, A.have, A.gap, B.cells, B.empty, B.thin, B.ok, B.need, B.have, B.gap, r.note]));
writeCsv("3b-gap-cells-A.csv", ["행", "값", "영역(칸)", "종류", "있음", "최소"], rows.flatMap(r => r.cellsA.map(c => [c.row, c.value, c.domain, c.kind, c.have, c.min])));
const colTotals = (["신년운", "종합"] as const).map(col => { const rs = rowSummary.filter(x => x.r.cols.includes(col)); const byLens = new Map<string, { A: number; B: number; needA: number; needB: number }>(); for (const x of rs) { const o = byLens.get(x.r.lens) ?? { A: 0, B: 0, needA: 0, needB: 0 }; o.A += x.A.gap; o.B += x.B.gap; o.needA += x.A.need; o.needB += x.B.need; byLens.set(x.r.lens, o); } return { col, byLens: [...byLens], A: rs.reduce((a, x) => a + x.A.gap, 0), B: rs.reduce((a, x) => a + x.B.gap, 0), rows: rs.map(x => x.r.id) }; });
writeCsv("7-fill-estimate.csv", ["상품 열", "렌즈", "A 필요", "A 모자람(채울 단위)", "B 필요", "B 모자람(채울 단위)"], colTotals.flatMap(t => [...t.byLens.map(([l, o]) => [t.col, l, o.needA, o.A, o.needB, o.B]), [t.col, "합계", "", t.A, "", t.B]]));

const row02Summary = rows02.map(r => ({ r, S: sumCells(r.cells) }));
writeCsv("3c-gap-rows-02.csv", ["행", "값 × 칸(MATERIALS-02 §1.1)", "목표", "칸 수", "빈칸", "얇음", "충족", "필요 단위", "있음(최소까지)", "모자람", "v2 단위 수"], row02Summary.map(({ r, S }) => [r.id, r.name, r.target, S.cells, S.empty, S.thin, S.ok, S.need, S.have, S.gap, r.v2]));
writeCsv("3d-gap-cells-02.csv", ["행", "값", "영역(칸)", "종류", "있음", "최소"], rows02.flatMap(r => r.cells.filter(c => c.have < c.min).map(c => [c.row, c.value, c.domain, c.kind, c.have, c.min])));

// ── 5. 실제 쓰임(저장된 책) ──────────────────────────────────────
const unitsByVid = new Map<string, number>(); for (const u of units) if (u.vid) unitsByVid.set(u.vid, (unitsByVid.get(u.vid) ?? 0) + 1);
const vidOfCard = (c: any): string[] => {
  const b = c.basis ?? {};
  if (b.featureId) return [b.featureId];
  if (b.family === "seun" || b.family === "wolun" || b.family === "dayun") return [b.tenGod && `period:${b.tenGod}`, b.branchTenGod && `branch:${b.branchTenGod}`].filter(Boolean);
  if (c.lens?.startsWith("measure") && b.facet) return [`facet:${b.facet}`];
  if (c.key?.startsWith("zw:star:")) return [c.key];
  if (c.key?.startsWith("zw:mutagen:")) return [`zw:mutagen:${b.mutagen}`];
  if (c.lens === "mbti") return [`mbti:${String(c.key).split(":")[0]}`];
  return [String(c.key)];
};
const cardTexts = (c: any): string[] => [c.meaning, c.image?.metaphor, c.image?.visual, ...(c.good ?? []), ...(c.overuse ?? []), ...Object.values(c.scenes ?? {}).flatMap((xs: any) => xs.map((x: any) => x.text))].filter((t: unknown): t is string => typeof t === "string" && t.trim().length > 0);
const dbUnitsFor = (c: any): number => { const b = c.basis ?? {}; if (c.lens?.startsWith("measure") && b.facet) { const pole = (b.pct ?? 50) >= 50 ? "high" : "low"; return unitsByVid.get(`facet:${b.facet}:${pole}`) ?? 0; } return vidOfCard(c).reduce((a, v) => a + (unitsByVid.get(v) ?? 0), 0); };
type Book = { id: string; product: string; cards: any[]; judgements: any[]; plan: any[]; facts: string[] };
const books: Book[] = [];
const BOOKS_DIR = ".cache/paid/books";
const pick = ["r6-P1-C4", "c1-career-P1", "c1-compat-love-P1xP2-A", "c1-love-P2", "c2-annual-P2-2027", "c2-compat-love-P1xP2-B", "c2-major-P4", "c3-annual-P2-2027", "c3-major-P4", "c4-compat-parentChild-K1nmxP1-B", "c4-love-P1"];
for (const id of pick) { const p = `${BOOKS_DIR}/${id}.json`; if (!existsSync(join(ROOT, p))) continue; const b = readJson(p); books.push({ id, product: b.product, cards: b.cards ?? [], judgements: b.judgements ?? [], plan: b.plan ?? [], facts: b.facts ?? [] }); }
if (existsSync(join(ROOT, ".cache/paid/reader/p37c.json"))) { const e = readJson(".cache/paid/reader/p37c.json").evidencePacket; books.unshift({ id: "p37c", product: "saju_mbti_full", cards: e.cards ?? [], judgements: e.judgements ?? [], plan: e.plan ?? [], facts: e.facts ?? [] }); }
const usageRows: unknown[][] = [], cardRows: unknown[][] = [];
for (const b of books) {
  const texts = new Map<string, number>(), valueCards = new Map<string, number>(), chaptersOf = new Map<string, Set<number>>();
  let units0 = 0, dbAvail = 0;
  for (const c of b.cards) {
    const ts = cardTexts(c); units0 += ts.length; for (const t of ts) texts.set(t, (texts.get(t) ?? 0) + 1);
    for (const v of vidOfCard(c)) valueCards.set(v, (valueCards.get(v) ?? 0) + 1);
    const avail = dbUnitsFor(c); dbAvail += avail;
    cardRows.push([b.id, c.id, c.lens, c.key, vidOfCard(c).join(" "), ts.length, avail, avail ? (ts.length / avail).toFixed(2) : "", (c.review ?? []).join(" ")]);
  }
  const ruleTexts = b.judgements.flatMap((j: any) => (j.rules ?? []).flatMap((r: any) => [r.why, r.scene])).filter(Boolean) as string[];
  for (const t of ruleTexts) texts.set(t, (texts.get(t) ?? 0) + 1);
  for (const ch of b.plan) for (const p of ch.parts ?? []) { const id = String(p.card ?? p.ref ?? "").split(".")[0]; if (!id) continue; (chaptersOf.get(id) ?? chaptersOf.set(id, new Set()).get(id)!).add(ch.n); }
  const multi = [...chaptersOf].filter(([, s]) => s.size >= 2);
  const lensCount = Object.entries(b.cards.reduce((a: Record<string, number>, c: any) => ({ ...a, [c.lens]: (a[c.lens] ?? 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(" · ");
  usageRows.push([b.id, b.product, b.cards.length, lensCount, valueCards.size, units0 + ruleTexts.length, units0, ruleTexts.length, texts.size, [...texts.values()].filter(n => n > 1).length, [...valueCards].filter(([, n]) => n > 1).map(([v, n]) => `${v}×${n}`).join(" · "), b.plan.length, multi.length, multi.length ? Math.max(...multi.map(([, s]) => s.size)) : 0, dbAvail, dbAvail ? (units0 / dbAvail).toFixed(2) : "", b.facts.length]);
}
// R-1.3 신년운(작가 없음 — 화면이 쓰는 글을 출처별로 센다)
{
  const bookP = ".cache/paid/reader/r13-annual-P1-2027.json", slotP = ".cache/paid/v2/r13-annual-P1-2027-slots.json";
  if (existsSync(join(ROOT, bookP)) && existsSync(join(ROOT, slotP))) {
    const tarotP = ".cache/paid/v2/r13-annual-P1-2027-tarot.json", stored: unknown = existsSync(join(ROOT, tarotP)) ? readJson(tarotP) : null;
    const draw: TarotDraw = isTarotDraw(stored) ? stored : { version: TAROT_DRAW_VERSION, n: 0, reversed: false, drawnAt: "1970-01-01T00:00:00.000Z", by: "test" };
    const book = readJson(bookP) as AnnualBookLike, slots = readJson(slotP) as AnnualSlots, view = buildAnnualView(book, slots, draw, null, (z => { if (!isAnnualZiwei(z)) throw new Error("자미 값 꼴이 아님"); return z; })(readJson(".cache/paid/v2/r13-annual-P1-2027-ziwei.json")), readMyeongri(".cache/paid/v2/r13-annual-P1-2027-myeongri.json"));
    const slotSet = new Set(annualTexts(slots).map(t => t.text)), luckMean = new Set(LUCKS.map(l => l.mean)), luckName = new Set(LUCKS.map(l => l.name));
    const tarotWords = new Set(TAROT.flatMap(c => [...c.upright, ...c.reversed])), guide = new Set(JSON.stringify(READING_GUIDE).match(/[가-힣][^"\\]{8,}/g) ?? []);
    const facetWords = new Set(FACET_IDS.flatMap(f => [FACET_TEXT[f].name, FACET_TEXT[f].low, FACET_TEXT[f].high]));
    const src = new Map<string, Map<string, number>>();
    const add = (k: string, t: string) => { const m = src.get(k) ?? src.set(k, new Map()).get(k)!; m.set(t, (m.get(t) ?? 0) + 1); };
    const walkV = (v: unknown): void => { if (typeof v === "string") { if (!HANGUL.test(v)) return; add(slotSet.has(v) ? "시안 글(칸)" : luckMean.has(v) ? "코드 표 LUCKS 뜻(fortune.ts)" : luckName.has(v) ? "코드 표 LUCKS 이름" : tarotWords.has(v) ? "타로 열쇠말(tarot-major.json)" : guide.has(v) ? "코드 고정 글(guide.ts)" : facetWords.has(v) ? "측정 이름표(FACET_TEXT)" : "계산 · 표시 줄", v); } else if (Array.isArray(v)) v.forEach(walkV); else if (v && typeof v === "object") Object.values(v).forEach(walkV); };
    walkV(view);
    for (const [k, m] of src) usageRows.push(["R-1.3 신년운(화면)", "annual_fortune(v2)", "", k, m.size, [...m.values()].reduce((a, n) => a + n, 0), "", "", m.size, [...m.values()].filter(n => n > 1).length, [...m].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t, n]) => `${t.slice(0, 18)}×${n}`).join(" · "), "", "", "", "", "", ""]);
  }
}
writeCsv("4-usage-books.csv", ["책", "상품", "카드 수", "렌즈별 카드", "서로 다른 값 수", "작가 입력 해석 단위(카드 + 판정 근거)", "카드 글", "판정 근거 글", "서로 다른 글", "두 번 이상 나온 글", "같은 값이 2장 이상 카드에(값×장)", "장 수", "2장 이상에 배정된 카드", "한 카드 최대 배정 장", "그 값들의 DB 단위 합", "카드 글 / DB 단위", "사실 줄"], usageRows);
writeCsv("4b-usage-cards.csv", ["책", "카드", "렌즈", "카드 키", "값 id", "카드 글 수", "그 값의 DB 단위 수", "비율", "검수 키"], cardRows);

// ── 6. 지금 맥락 표본(렌즈별 12개 · 씨앗 고정) + 요즘 소품 표지 비율 ─────────
const SAMPLE_LENSES = ["측정", "명리·타고난", "명리·기간", "자미", "MBTI", "결합"];
const rng = seededRandom(20261208);
const sampleRows: unknown[][] = [];
for (const l of SAMPLE_LENSES) {
  const pool = units.filter(u => u.lens === l && (u.kind === "장면" || u.kind === "쓰는 법") && !u.file.includes("/legacy/"));
  const seen = new Set<number>();
  while (seen.size < Math.min(12, pool.length)) seen.add(Math.floor(rng() * pool.length));
  [...seen].forEach((i, n) => { const u = pool[i]; sampleRows.push([`${l}-${n + 1}`, l, u.file.replace("src/data/", ""), u.group, u.key, u.kind, u.domain, u.cond, u.text, pool.length]); });
}
writeCsv("5-context-sample.csv", ["번호", "렌즈", "파일", "묶음", "값", "종류", "영역", "조건", "글", "모집단(그 렌즈 장면 · 쓰는 법)"], sampleRows);
const MODERN = /앱|단톡|톡방|카톡|메신저|DM|SNS|인스타|유튜브|구독|알림|배달|재택|줌|화상|온라인|스마트폰|휴대폰|노트북|이모티콘|피드|댓글|넷플릭스|OTT|헬스장|필라테스|러닝|편의점|택배|중고|부업|N잡|사이드|프리랜서|이직|연봉|성과급|면접|포트폴리오|링크드인|노션|슬랙|캘린더|가계부|주식|코인|ETF|청약|전세|월세|워홀|출장|회의|보고서|발표|팀장|프로젝트|공유 문서|소개팅|데이팅|메시지|답장|읽씹|단체방|일정표|구독료|카드값|자동이체|적금|월급|알바|인턴|스터디|강의|자격증|대학원|유학|캠퍼스|카페/;
const markerRows = [...new Set(units.map(u => u.lens))].map(l => { const us = units.filter(u => u.lens === l && (u.kind === "장면" || u.kind === "쓰는 법") && !u.file.includes("/legacy/")); const n = us.filter(u => MODERN.test(u.text)).length; return [l, us.length, n, us.length ? (n / us.length).toFixed(2) : ""]; });
writeCsv("5b-context-markers.csv", ["렌즈", "장면 · 쓰는 법 단위", "요즘 소품 낱말이 든 단위", "비율"], markerRows);

// ── 7. 타로 칸 대조 ─────────────────────────────────────────────
const tarotRows: unknown[][] = (readJson("src/data/paid/tarot-major.json").cards as any[]).map(c => [c.n, c.roman, c.ko, c.en, c.upright.join(" · "), c.reversed.join(" · "), "없음", "없음", "없음", "없음", "없음", "없음", "없음", "없음"]);
writeCsv("6-tarot.csv", ["n", "로마", "이름", "영문", "정방향 열쇠말(있음)", "역방향 열쇠말(있음)", "이름 한 줄 뜻", "뜻(문장)", "그림 상징", "올해", "일", "연애", "관계", "조언"], tarotRows);

// ── 8. 코드 안 고정 해석 글(위치 확인) ───────────────────────────────
const CODE_TEXT: [string, string, string][] = [
  ["src/lib/paid/v2/fortune.ts", "LUCKS", "v2 시안 신년운(운 15 이름 · 뜻)"], ["src/lib/paid/v2/fortune.ts", "SHINSAL_KO", "v2 시안 신년운"], ["src/lib/paid/v2/guide.ts", "READING_GUIDE", "v2 시안 「이 책 읽는 법」"],
  ["src/lib/paid/products/timeline.ts", "REL_MEANING", "paid v1 신년운 · 대운(작가 입력)"], ["src/lib/paid/products/timeline.ts", "POS_AREA", "paid v1 신년운 · 대운(작가 입력)"], ["src/lib/paid/products/timeline.ts", "MUT_WORD", "paid v1 대운(작가 입력)"],
  ["src/lib/paid/measure/snapshot.ts", "FACET_TEXT", "paid v1 · v2 측정 이름표"], ["src/lib/ziwei/ids.ts", "STAR_NAMES", "자미 쉬운 이름"],
  ["src/lib/brief/core.ts", "TEN_GOD_ROW", "운영 v5 세운 · 대운 표 뜻 줄"], ["src/lib/brief/core.ts", "REL_ROW", "운영 v5 세운 · 대운 표 뜻 줄"], ["src/lib/brief/labels.ts", "REL_PLAIN", "운영 v5 작가 · 궁합"], ["src/lib/brief/labels.ts", "TEN_GOD_EASY", "(쓰는 곳 없음)"],
  ["src/lib/brief/coreImage.ts", "CORE_IMAGES", "운영 v5 핵심 그림"], ["src/lib/brief/evidence.ts", "HONOR_HITS", "운영 v5 커리어 · 연애"], ["src/lib/brief/productEvidence.ts", "STAR_TYPE", "운영 v5 연애(배우자 별)"],
  ["src/lib/saju/shinsalConstants.ts", "SHINSAL_METADATA", "엔진 공용 신살 한 줄"], ["src/lib/report/buildReport.ts", "SHINSAL_NARRATIVE_TEXTS", "옛 리포트"], ["src/lib/interpretation-v4/tenGodSemantics.ts", "TEN_GOD_SEMANTICS", "옛 v4"],
];
const codeRows = CODE_TEXT.map(([file, name, use]) => { const p = join(ROOT, file); if (!existsSync(p)) { const hit = CODE.find(c => new RegExp(`\\b(const|function) ${name}\\b`).test(c.s)); return [hit?.p ?? file, name, hit ? hit.s.split("\n").findIndex(l => new RegExp(`\\b(const|function) ${name}\\b`).test(l)) + 1 : "못 찾음", use]; } const lines = readFileSync(p, "utf8").split("\n"); const i = lines.findIndex(l => new RegExp(`\\b(const|function) ${name}\\b`).test(l)); return [file, name, i >= 0 ? i + 1 : "못 찾음", use]; });
const rk = walk("src/lib/report-knowledge", p => p.endsWith(".ts")), iv = [...walk("src/lib/interpretation-v3", p => /\.tsx?$/.test(p)), ...walk("src/lib/interpretation-v4", p => /\.tsx?$/.test(p))];
const sizeOf = (ps: string[]) => ps.reduce((a, p) => a + statSync(join(ROOT, p)).size, 0);
codeRows.push(["src/lib/report-knowledge/**", `${rk.length}개 .ts`, `${(sizeOf(rk) / 1e6).toFixed(1)}MB`, "옛 v3 · v4 해석 지식(유료 v1은 annualMonthJie만 import)"], ["src/lib/interpretation-v3 · v4/**", `${iv.length}개`, `${(sizeOf(iv) / 1e6).toFixed(1)}MB`, "옛 v3 · v4 결정론 빌더"]);
writeCsv("8-code-text.csv", ["파일", "상수", "줄", "쓰는 곳"], codeRows);

const summary = { generatedAt: new Date().toISOString(), units: units.length, byLens: Object.fromEntries([...new Set(units.map(u => u.lens))].map(l => [l, units.filter(u => u.lens === l).length])), byKind: Object.fromEntries([...new Set(units.map(u => u.kind))].map(k => [k, units.filter(u => u.kind === k).length])), files: DATA_FILES.length, rows: rowSummary.map(({ r, A, B }) => ({ id: r.id, values: r.values, A, B })), columns: colTotals.map(t => ({ col: t.col, A: t.A, B: t.B, rows: t.rows })), books: books.map(b => b.id), samples: sampleRows.length, rows02: row02Summary.map(({ r, S }) => ({ id: r.id, v2: r.v2, ...S })), annual02: { empty: row02Summary.reduce((a, x) => a + x.S.empty, 0), thin: row02Summary.reduce((a, x) => a + x.S.thin, 0), gap: row02Summary.reduce((a, x) => a + x.S.gap, 0), v2Units: v2Units.length, v2Tarot: v2Tarot ? v2Tarot.cards.length * 15 : 0 } };
writeFileSync(join(OUT, "summary.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ units: summary.units, byLens: summary.byLens, columns: summary.columns }, null, 1));

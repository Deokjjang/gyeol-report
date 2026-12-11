/**
 * INT-5.2 성격 꼬리표 보충(INTERP-01 §28) — 꼬리표 없는 「어떻게」 재료 네 묶음(mbti-strength · mbti-annual · star-strength · star-overuse)에
 *  정답지 20차원 주 꼬리표만 더하는 파일(src/data/paid/v2/how/tags.json)을 만들고 · 검사하고 · 보고 표를 쓴다. 호출 0 · 재료 글은 그대로.
 *  - 줄마다 주 꼬리표 하나(차원 + 쪽 — 무게 3) · 곁 꼬리표는 무게 1(규칙 4 「같은 차원 · 쪽」은 주 꼬리표만 — how.ts tagMain). 행동이 분명하지 않으면 d = [](없음 + 까닭).
 *  - 열쇠 = 재료 원문 sha1 앞 12자(persona-tags와 같은 열쇠 — how.ts가 persona-tags에 없는 열쇠만 더한다). annual-mbti 둘째 줄(「함정 → 쓰는 법」)은 함정 쪽 재료(조심)에 단다
 *    — 쓰는 법 쪽은 조언이라 달지 않는다(persona-tags advice와 같음). 「→」 없는 둘째 줄은 줄 전체(쓰는 법 재료)에.
 *  - check = 유형 · 별의 알려진 성향(정답지 값 — dimensionTags를 from으로 옮긴 값 · MBTI 글자 E/I · J/P)과 쪽이 반대인 주 꼬리표(「확인 필요」 — 자동으로 빼지 않는다).
 * INT-5.3: 9장 모습 줄 파일(src/data/paid/v2/how/looks.json)도 검사한다 — 줄 덮음(열쇠마다 한 줄 · 그 주인 값이 그 쪽) · 열쇠(id 꼴) · 주 꼬리표 하나 · 근거 칸(원문 경로 · 열쇠 · 앞 40자가 원문과 같음) · 글 규칙.
 * 실행: pnpm exec tsx tools/paid/how-tags.ts --check [--table <md>] [--looks-table <md>]   |   --from <tsv>(id · 주 꼬리표 · 곁 꼬리표 · 까닭 — 처음 한 번 만들 때)
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { HOW_LOOKS_PATH, HOW_MIN, HOW_TAGS_PATH, PERSONA_IDS, dayMasterName, howKnowledge, howMaterials, howProfileOf, personaOf, personaRow, type HowKnowledge, type HowLookRow, type HowLookSrc, type PersonaId, type Side } from "@/lib/paid/v2/how";
import { BODY_NUMBER, TENDENCY } from "@/lib/paid/v2/howCheck";
import { isDirective } from "@/lib/paid/v2/principle";
import { bigrams, dice } from "@/lib/paid/v2/textSim";
import { lensOfRows } from "@/lib/paid/v2/lens";
import { STAR_NAMES, type MajorStarId, type StarId } from "@/lib/ziwei/ids";
import type { HeavenlyStem } from "@/lib/saju/types";

export const HOW_TAGS_FILE = HOW_TAGS_PATH;
export const HOW_TAGS_VERSION = "how-tags-1" as const;
export type HowTagGroup = "mbti-strength" | "mbti-annual" | "star-strength" | "star-overuse";
export type HowTagTarget = {
  readonly id: string; readonly group: HowTagGroup;
  /** 지식 DB 원문 줄(annual-mbti 둘째 줄은 「함정 → 쓰는 법」 전체). */
  readonly line: string;
  /** 꼬리표를 다는 재료 글(how.ts howMaterials의 text — 둘째 줄은 함정 쪽 · 「→」 없으면 줄 전체). */
  readonly text: string;
  /** 주인: MBTI 유형 또는 별 id. */
  readonly owner: string; readonly ownerKind: "mbti" | "star";
};
export type HowTagRow = {
  readonly id: string; readonly k: "trait" | "advice"; readonly head: string;
  /** [차원, 쪽, 무게] — 주 꼬리표 무게 3 · 곁 꼬리표 1. 비면 없음. */
  readonly d: readonly (readonly [PersonaId, Side, number])[];
  readonly why: string;
  readonly check?: string;
};
export type HowTagsFile = { readonly version: typeof HOW_TAGS_VERSION; readonly note: string; readonly items: Readonly<Record<string, HowTagRow>> };

export const tagKeyOf = (text: string): string => createHash("sha1").update(text).digest("hex").slice(0, 12);
export const headOf = (line: string): string => [...line].slice(0, 40).join("");

/** 네 묶음 재료 줄(how.ts howMaterials와 같은 차례 · 같은 쪼갬). */
export function howTagTargets(k: HowKnowledge = howKnowledge()): HowTagTarget[] {
  const out: HowTagTarget[] = [];
  for (const [t, ss] of k.mbtiStrengths) ss.forEach((s, i) => out.push({ id: `mb.${t}.strength.${i}`, group: "mbti-strength", line: s, text: s, owner: t, ownerKind: "mbti" }));
  for (const [t, gs] of k.annualMbti) for (const [g, ls] of Object.entries(gs)) {
    out.push({ id: `mb.${t}.annual.${g}.look`, group: "mbti-annual", line: ls[0], text: ls[0], owner: t, ownerKind: "mbti" });
    const second = ls[1] ?? "";
    const [shade, use] = second.split(/\s*→\s*/);
    out.push({ id: `mb.${t}.annual.${g}.${use ? "shade" : "use"}`, group: "mbti-annual", line: second, text: shade, owner: t, ownerKind: "mbti" });
  }
  for (const [s, st] of k.stars) {
    st.strengths.forEach((x, i) => out.push({ id: `zm.${s}.strength.${i}`, group: "star-strength", line: x, text: x, owner: s, ownerKind: "star" }));
    st.overuse.forEach((x, i) => out.push({ id: `zm.${s}.overuse.${i}`, group: "star-overuse", line: x, text: x, owner: s, ownerKind: "star" }));
  }
  return out;
}

/** 주인의 알려진 성향(정답지 값): MBTI = 유형 dimensionTags(정답지로 옮김) + 글자(E/I → 기운 채우는 곳 · J/P → 계획) · 별 = 별 dimensionTags. */
export function ownerLeanOf(t: Pick<HowTagTarget, "owner" | "ownerKind">, k: HowKnowledge = howKnowledge()): { readonly v: Partial<Record<PersonaId, number>>; readonly why: Partial<Record<PersonaId, string>> } {
  if (t.ownerKind === "star") {
    const v = personaOf(k.stars.get(t.owner)?.dimensionTags ?? {}, k);
    return { v, why: Object.fromEntries(Object.keys(v).map(d => [d, `${STAR_NAMES[t.owner as StarId]?.ko ?? t.owner} 정답지 값`])) };
  }
  const v: Partial<Record<PersonaId, number>> = { ...personaOf(k.mbti.get(t.owner)?.dimensionTags ?? {}, k) };
  const why: Partial<Record<PersonaId, string>> = Object.fromEntries(Object.keys(v).map(d => [d, `${t.owner} 정답지 값`]));
  const letter = (d: PersonaId, x: number, l: string) => { if (v[d] === undefined) { v[d] = x; why[d] = `${t.owner} 글자 ${l}`; } };
  letter("socialEnergy", t.owner[0] === "E" ? 1 : -1, t.owner[0]);
  letter("planning", t.owner[3] === "J" ? 1 : -1, t.owner[3]);
  return { v, why };
}
const sideKo = (d: PersonaId, s: Side, k: HowKnowledge) => `${personaRow(d, k).name}(${s > 0 ? personaRow(d, k).plus : personaRow(d, k).minus})`;
/** 「확인 필요」: 주 꼬리표가 주인의 알려진 성향과 반대 쪽(|값| ≥ HOW_MIN). */
export function checkOf(t: Pick<HowTagTarget, "owner" | "ownerKind">, main: readonly [PersonaId, Side] | null, k: HowKnowledge = howKnowledge()): string | undefined {
  if (!main) return undefined;
  const { v, why } = ownerLeanOf(t, k), x = v[main[0]];
  if (typeof x !== "number" || Math.abs(x) < HOW_MIN || Math.sign(x) === main[1]) return undefined;
  return `확인 필요 — ${why[main[0]]}: ${sideKo(main[0], (x > 0 ? 1 : -1) as Side, k)} 쪽(${x > 0 ? "+" : "−"}${Math.abs(Math.round(x * 100) / 100)}) · 이 줄은 반대 쪽`;
}
export const mainOf = (r: Pick<HowTagRow, "d">): readonly [PersonaId, Side] | null => { const m = r.d.find(x => x[2] === 3); return m ? [m[0], m[1]] : null; };

export function readHowTags(root = process.cwd()): HowTagsFile {
  return JSON.parse(readFileSync(join(root, HOW_TAGS_FILE), "utf8")) as HowTagsFile;
}

const NOTE = "INT-5.2 성격 꼬리표 보충(INTERP-01 §28 · tools/paid/how-tags.ts). 꼬리표 없는 「어떻게」 재료 네 묶음(mbti-strength · mbti-annual · star-strength · star-overuse)에 정답지 20차원 꼬리표만 더한다 — 재료 글 · knowledge-v5는 그대로. 열쇠 = 재료 원문 sha1 앞 12자(persona-tags와 같음 — how.ts는 persona-tags에 없는 열쇠만 더한다). d = [차원, 쪽, 무게] — 주 꼬리표 무게 3 하나 · 곁 꼬리표 무게 1(규칙 4는 주 꼬리표만). d가 비면 없음(why = 까닭). 꼬리표는 그 줄이 그리는 행동에서만 정했다(유형 · 별의 일반 성격으로 정하지 않음). annual-mbti 둘째 줄은 함정 쪽(조심 재료)에 단다(쓰는 법 쪽은 조언 — 달지 않음). check = 유형 · 별의 알려진 성향과 쪽이 반대(자동으로 빼지 않음 — 확인 필요). head = 원문 줄 앞 40자.";

/** 표(id · 주 꼬리표 · 곁 꼬리표 · 까닭) → 파일. */
export function buildFromTsv(tsv: string, k: HowKnowledge = howKnowledge()): HowTagsFile {
  const targets = new Map(howTagTargets(k).map(t => [t.id, t]));
  const items: Record<string, HowTagRow> = {};
  const parseDim = (s: string): readonly [PersonaId, Side] => {
    const m = /^([A-Za-z]+)([+-])$/.exec(s.trim());
    if (!m || !(PERSONA_IDS as readonly string[]).includes(m[1])) throw new Error(`차원 꼴이 아님: ${s}`);
    return [m[1] as PersonaId, m[2] === "+" ? 1 : -1];
  };
  const seen = new Set<string>();
  for (const raw of tsv.split("\n").filter(l => l.trim())) {
    const [id, main, side, why] = raw.split("\t");
    const t = targets.get(id);
    if (!t) throw new Error(`없는 재료 id: ${id}`);
    if (seen.has(id)) throw new Error(`id 두 번: ${id}`);
    seen.add(id);
    const d: (readonly [PersonaId, Side, number])[] = [];
    if (main && main !== "-") {
      const m = parseDim(main);
      d.push([m[0], m[1], 3]);
      for (const s of (side ?? "").split(",").filter(x => x.trim())) { const x = parseDim(s); if (x[0] === m[0]) throw new Error(`곁 꼬리표가 주 꼬리표와 같은 차원: ${id}`); d.push([x[0], x[1], 1]); }
    }
    const key = tagKeyOf(t.text);
    if (items[key]) throw new Error(`같은 재료 글 두 번: ${id} · ${items[key].id}`);
    const row: HowTagRow = { id, k: t.id.endsWith(".use") ? "advice" : "trait", head: headOf(t.line), d, why: (why ?? "").trim() };
    const c = checkOf(t, mainOf(row), k);
    items[key] = c ? { ...row, check: c } : row;
  }
  const missing = [...targets.keys()].filter(id => !seen.has(id));
  if (missing.length) throw new Error(`표에 없는 재료 ${missing.length}: ${missing.slice(0, 5).join(", ")}`);
  return { version: HOW_TAGS_VERSION, note: NOTE, items };
}

/** 파일 검사(0이어야): 네 묶음 재료마다 한 줄 · 열쇠 = 지금 원문 · head · 차원 이름 · 주 꼬리표 하나(무게 3) · 곁 꼬리표 무게 1 · 없음이면 까닭 · check 다시 계산과 같음 · persona-tags와 겹치지 않음. */
export function checkHowTags(f: HowTagsFile = readHowTags(), k: HowKnowledge = howKnowledge()): string[] {
  const out: string[] = [];
  if (f.version !== HOW_TAGS_VERSION) out.push(`판 ${f.version} ≠ ${HOW_TAGS_VERSION}`);
  const byId = new Map(Object.entries(f.items).map(([key, r]) => [r.id, { key, r }] as const));
  const targets = howTagTargets(k);
  for (const t of targets) {
    const x = byId.get(t.id);
    if (!x) { out.push(`${t.id} — 꼬리표 줄 없음`); continue; }
    const { key, r } = x;
    if (key !== tagKeyOf(t.text)) out.push(`${t.id} — 열쇠 ${key} ≠ 지금 원문 ${tagKeyOf(t.text)}(재료 글이 바뀜)`);
    if (r.head !== headOf(t.line)) out.push(`${t.id} — head가 원문 앞 40자와 다름`);
    const mains = r.d.filter(d => d[2] === 3), sides = r.d.filter(d => d[2] !== 3);
    if (r.d.some(d => !(PERSONA_IDS as readonly string[]).includes(d[0]) || (d[1] !== 1 && d[1] !== -1))) out.push(`${t.id} — 차원 · 쪽 꼴이 아님`);
    if (r.d.length && mains.length !== 1) out.push(`${t.id} — 주 꼬리표 ${mains.length}개(하나여야)`);
    if (sides.some(d => d[2] !== 1)) out.push(`${t.id} — 곁 꼬리표 무게가 1이 아님`);
    if (new Set(r.d.map(d => d[0])).size !== r.d.length) out.push(`${t.id} — 같은 차원 두 번`);
    if (!r.why.trim()) out.push(`${t.id} — 까닭 없음`);
    const c = checkOf(t, mainOf(r), k);
    if ((c ?? "") !== (r.check ?? "")) out.push(`${t.id} — check가 다시 계산한 값과 다름(${c ?? "없음"})`);
  }
  const ids = new Set(targets.map(t => t.id));
  for (const r of Object.values(f.items)) if (!ids.has(r.id)) out.push(`${r.id} — 네 묶음 재료가 아님`);
  // 보충은 persona-tags에 없는 열쇠만(how.ts가 persona-tags를 먼저 본다 — 겹치면 이 줄은 쓰이지 않는다).
  const base = JSON.parse(readFileSync(join(process.cwd(), "src/data/knowledge-v5/persona-tags.json"), "utf8")) as { items: Record<string, unknown> };
  for (const [key, r] of Object.entries(f.items)) if (base.items[key]) out.push(`${r.id} — persona-tags에 이미 있는 열쇠(${key})`);
  return out;
}

/** 보고 표(170 → 전체 줄 · 검수 창 표본 판독용). */
export function howTagsTable(f: HowTagsFile = readHowTags(), k: HowKnowledge = howKnowledge()): string {
  const targets = howTagTargets(k), byId = new Map(Object.values(f.items).map(r => [r.id, r] as const));
  const L: string[] = [];
  const groups: HowTagGroup[] = ["mbti-strength", "mbti-annual", "star-strength", "star-overuse"];
  const stat = groups.map(g => {
    const ts = targets.filter(t => t.group === g), rs = ts.map(t => byId.get(t.id)!);
    return { g, n: ts.length, tagged: rs.filter(r => r.d.length).length, none: rs.filter(r => !r.d.length).length, check: rs.filter(r => r.check).length };
  });
  L.push("| 묶음 | 줄 | 주 꼬리표 | 없음 | 확인 필요 |", "| --- | --- | --- | --- | --- |");
  for (const s of stat) L.push(`| ${s.g} | ${s.n} | ${s.tagged} | ${s.none} | ${s.check} |`);
  L.push(`| 합 | ${stat.reduce((a, s) => a + s.n, 0)} | ${stat.reduce((a, s) => a + s.tagged, 0)} | ${stat.reduce((a, s) => a + s.none, 0)} | ${stat.reduce((a, s) => a + s.check, 0)} |`, "");
  const dimCount = new Map<string, number>();
  for (const r of Object.values(f.items)) { const m = mainOf(r); if (m) dimCount.set(`${personaRow(m[0], k).name}${m[1] > 0 ? "+" : "−"}`, (dimCount.get(`${personaRow(m[0], k).name}${m[1] > 0 ? "+" : "−"}`) ?? 0) + 1); }
  L.push(`주 꼬리표 차원 · 쪽 분포: ${[...dimCount.entries()].sort((a, b) => b[1] - a[1]).map(([d, n]) => `${d} ${n}`).join(" · ")}`, "");
  for (const g of groups) {
    L.push(`### ${g}`, "", "| id | 줄 앞 40자 | 주 꼬리표(차원 · 쪽) | 곁 | 까닭 | 표시 |", "| --- | --- | --- | --- | --- | --- |");
    for (const t of targets.filter(x => x.group === g)) {
      const r = byId.get(t.id)!, m = mainOf(r);
      const side = r.d.filter(d => d[2] !== 3).map(d => `${personaRow(d[0], k).name}${d[1] > 0 ? "+" : "−"}`).join(" · ");
      const cell = (s: string) => s.replace(/\|/g, "\\|");
      L.push(`| \`${t.id}\` | ${cell(r.head)} | ${m ? `${personaRow(m[0], k).name} ${m[1] > 0 ? "+" : "−"} · ${m[1] > 0 ? personaRow(m[0], k).plus : personaRow(m[0], k).minus}` : "—"} | ${side || ""} | ${cell(r.why)} | ${m ? (r.check ? `**확인 필요** — ${cell(r.check.replace(/^확인 필요 — /, ""))}` : "") : "없음"} |`);
    }
    L.push("");
  }
  return L.join("\n");
}

// ---------- INT-5.3 9장 모습 줄(looks.json) ----------
export const HOW_LOOKS_FILE = HOW_LOOKS_PATH;
export const HOW_LOOKS_VERSION = "how-looks-1" as const;
export type HowLooksFile = { readonly version: typeof HOW_LOOKS_VERSION; readonly note: string; readonly items: readonly HowLookRow[] };
export const readHowLooks = (root = process.cwd()): HowLooksFile => JSON.parse(readFileSync(join(root, HOW_LOOKS_FILE), "utf8")) as HowLooksFile;
const K5 = "src/data/knowledge-v5";
const readJ = (root: string, p: string) => JSON.parse(readFileSync(join(root, p), "utf8")) as unknown;
/** 열쇠 안 길(「.signals.love[0].text」 꼴)을 따라간다. */
function walkKey(o: unknown, rest: string): unknown {
  let cur = o;
  for (const m of rest.matchAll(/\.([A-Za-z_][\w]*)|\[(\d+)\]/g)) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = m[1] !== undefined ? (cur as Record<string, unknown>)[m[1]] : (cur as unknown[])[Number(m[2])];
  }
  return cur;
}
/**
 * 근거 열쇠 → 원문(파일 경로 · 글). 열쇠 꼴: mbti:ENFP.signals.love[0].text · annual-mbti:ENFP.OUTPUT[1] · mbti-strengths:ENFP[2] ·
 *  dayMaster:己.forYou.base · zw:star:geomun.palaceNuance.myeong. 글이 아니면 null.
 */
export function lookBasisOf(key: string, root = process.cwd()): { readonly path: string; readonly text: string } | null {
  const str = (path: string, v: unknown) => (typeof v === "string" ? { path, text: v } : null);
  let m = /^mbti:([EI][NS][FT][JP])((?:\.|\[).*)$/.exec(key);
  if (m) { const path = `${K5}/mbti/${m[1]}.json`; return str(path, walkKey((readJ(root, path) as { profiles: unknown[] }).profiles[0], m[2])); }
  m = /^annual-mbti:([EI][NS][FT][JP])\.([A-Z]+\[\d+\])$/.exec(key);
  if (m) { const path = `${K5}/deep/annual-mbti.json`, e = (readJ(root, path) as { entries: { key: string; items: unknown }[] }).entries.find(x => x.key === `mbti:${m![1]}`); return e ? str(path, walkKey(e.items, `.${m[2]}`)) : null; }
  m = /^mbti-strengths:([EI][NS][FT][JP])\[(\d+)\]$/.exec(key);
  if (m) { const path = "src/data/paid/knowledge/mbti-strengths.json", e = (readJ(root, path) as { items: { type: string; strengths: string[] }[] }).items.find(x => x.type === m![1]); return e ? str(path, e.strengths[Number(m[2])]) : null; }
  m = /^dayMaster:([甲乙丙丁戊己庚辛壬癸])((?:\.|\[).*)$/.exec(key);
  if (m) for (const f of ["day-master-01.json", "day-master-02.json"]) { const path = `${K5}/myeongri/${f}`, e = (readJ(root, path) as { features: { id: string }[] }).features.find(x => x.id === `dayMaster:${m![1]}`); if (e) return str(path, walkKey(e, m[2])); }
  m = /^zw:star:([a-z]+)((?:\.|\[).*)$/.exec(key);
  if (m) for (const f of readdirSync(join(root, K5, "ziwei")).filter(x => /^stars-major(-a\d)?\.json$/.test(x)).sort()) { const path = `${K5}/ziwei/${f}`, e = (readJ(root, path) as { entries: { id: string }[] }).entries.find(x => x.id === `zw:star:${m![1]}`); if (e) return str(path, walkKey(e, m[2])); }
  return null;
}
/** 줄 id 꼴: look.<mb|dm|zm>.<주인>.<차원>.<p|m>. */
export const lookIdOf = (src: HowLookSrc, owner: string, dim: PersonaId, side: Side): string => `look.${src === "mbti" ? "mb" : src === "dayMaster" ? "dm" : "zm"}.${owner}.${dim}.${side > 0 ? "p" : "m"}`;
/** 주인의 정답지 값(how.ts howProfileOf가 보는 값과 같은 셈 — MBTI · 일간 · 별 dimensionTags를 정답지로). */
export const lookOwnerLean = (src: HowLookSrc, owner: string, k: HowKnowledge = howKnowledge()): Partial<Record<PersonaId, number>> =>
  personaOf((src === "mbti" ? k.mbti.get(owner) : src === "dayMaster" ? k.dayMaster.get(owner) : k.stars.get(owner))?.dimensionTags ?? {}, k);
/** 주인 이름(근거 낱말). */
export const lookOwnerKo = (src: HowLookSrc, owner: string): string => (src === "mbti" ? owner : src === "dayMaster" ? dayMasterName(owner as HeavenlyStem) : STAR_NAMES[owner as StarId]?.ko ?? owner);
/** 생활 장면 금지 낱말(직업 · 고용 형태 · 연애 · 결혼 · 자녀 · 성별을 정하지 않음). */
export const LOOK_FIXED_LIFE = /회사|직장|동료|상사|부하|후배|선배|회의|팀장|팀원|출근|퇴근|야근|월급|사장|알바|수업|학교|학생|연인|애인|남자친구|여자친구|남친|여친|배우자|결혼|신혼|남편|아내|자녀|아이(?!디)|아들|딸(?!기)|육아|데이트|연애|남자|여자|엄마|아빠|시댁|처가/;
/** 일어난 일처럼 단정(「~했죠」 · 「~했어요」). */
export const LOOK_PAST = /(?:았|었|였|했)(?:죠|어요|습니다|지요)/;
/** 세기 끝 말(늘 · 항상 · 절대 …) — 경향 말로. */
export const LOOK_ABSOLUTE = /(?:^|[\s,])(?:항상|언제나|절대|반드시|무조건|결코|전혀|늘)(?=[\s,])/;
/** 첫 두 어절. */
export const lookHead2 = (t: string): string => t.split(/\s+/).slice(0, 2).join(" ");
/** 한 줄 글 규칙(문제 목록 — 0이어야). */
export function lookTextProblems(text: string): string[] {
  const out: string[] = [];
  const sents = text.split(/(?<=[.?!])\s+/).filter(Boolean);
  if (!/요\.$/.test(text)) out.push("해요체로 끝나지 않음");
  if (/\d|%|퍼센트/.test(text) || BODY_NUMBER.test(text)) out.push("본문 숫자 · %");
  if ((text.match(/기 쉬/g) ?? []).length > 1) out.push("「~기 쉬워요」 두 번 이상");
  if (sents.some(s => (s.match(/기보다/g) ?? []).length > 1)) out.push("한 문장에 「~기보다」 두 번 이상");
  if (/쫓(?!기)/.test(text)) out.push("「쫓」은 「쫓기다」 뜻으로만");
  const fixed = LOOK_FIXED_LIFE.exec(text); if (fixed) out.push(`직업 · 관계 · 가족 · 성별을 정하는 말 「${fixed[0]}」`);
  const past = LOOK_PAST.exec(text); if (past) out.push(`일어난 일처럼 단정 「${past[0]}」`);
  const abs = LOOK_ABSOLUTE.exec(text); if (abs) out.push(`세기 끝 말 「${abs[0].trim()}」`);
  if (!TENDENCY.test(text)) out.push("경향 말 없음(「~편이에요」 · 「~곤 해요」 꼴)");
  if (sents.some(isDirective)) out.push("처방 · 시키는 꼴");
  if (sents.length > 2) out.push("문장 셋 이상(한 줄에 행동 하나 + 장면 하나)");
  return out;
}
/** 기존 재료(그 주인의 how.ts 재료 전부)와 가장 비슷한 것(글자 두 개 묶음 Dice). */
export function lookNearest(r: Pick<HowLookRow, "src" | "owner" | "text">, k: HowKnowledge = howKnowledge()): { readonly id: string; readonly sim: number; readonly text: string } | null {
  const ZW = { hasChart: false } as never;
  const prof = howProfileOf({ lens: lensOfRows([], r.src === "mbti" ? (r.owner as never) : null), dayMaster: (r.src === "dayMaster" ? r.owner : "甲") as HeavenlyStem, ziwei: ZW }, k);
  const mats = howMaterials({ ...prof, stars: r.src === "star" ? [r.owner as MajorStarId] : [] }, k).filter(m => (r.src === "mbti" ? m.src.startsWith("mbti-") : r.src === "star" ? m.src.startsWith("star-") : m.src.startsWith("dm-")));
  const b = bigrams(r.text);
  return mats.map(m => ({ id: m.id, sim: dice(b, bigrams(m.text)), text: m.text })).sort((x, y) => y.sim - x.sim)[0] ?? null;
}
/** 기존 재료와 뜻이 겹친다고 볼 비슷함(Dice) — 넘으면 문제. */
export const LOOK_SIM_MAX = 0.45;
/** 새 줄끼리 같은 첫 두 어절 상한(10%). */
export const LOOK_HEAD_MAX = 0.1;
/** looks.json 검사(0이어야). */
export function checkHowLooks(f: HowLooksFile = readHowLooks(), k: HowKnowledge = howKnowledge(), root = process.cwd()): string[] {
  const out: string[] = [];
  if (f.version !== HOW_LOOKS_VERSION) out.push(`looks 판 ${f.version} ≠ ${HOW_LOOKS_VERSION}`);
  const ids = new Set<string>(), keys = new Set<string>();
  for (const r of f.items) {
    const at = r.id || "(id 없음)";
    if (ids.has(r.id)) out.push(`${at} — id 두 번`); ids.add(r.id);
    if (!["mbti", "dayMaster", "star"].includes(r.src)) { out.push(`${at} — 출처 ${r.src}`); continue; }
    const known = r.src === "mbti" ? k.mbti.has(r.owner) : r.src === "dayMaster" ? k.dayMaster.has(r.owner) : k.stars.has(r.owner);
    if (!known) out.push(`${at} — 주인 ${r.owner}가 지식 DB에 없음`);
    if (!Array.isArray(r.tag) || r.tag.length !== 2 || !(PERSONA_IDS as readonly string[]).includes(r.tag[0]) || (r.tag[1] !== 1 && r.tag[1] !== -1)) { out.push(`${at} — 주 꼬리표가 [차원, 쪽] 하나가 아님`); continue; }
    if (r.id !== lookIdOf(r.src, r.owner, r.tag[0], r.tag[1])) out.push(`${at} — 열쇠(id)가 출처 · 주인 · 차원 · 쪽과 다름(${lookIdOf(r.src, r.owner, r.tag[0], r.tag[1])})`);
    const key = `${r.src}:${r.owner}|${r.tag[0]}|${r.tag[1]}`;
    if (keys.has(key)) out.push(`${at} — 같은 열쇠(출처 · 주인 · 차원 · 쪽) 두 줄`); keys.add(key);
    const v = lookOwnerLean(r.src, r.owner, k)[r.tag[0]];
    if (typeof v !== "number" || Math.abs(v) < HOW_MIN || Math.sign(v) !== r.tag[1]) out.push(`${at} — 줄 덮음: 주인 ${r.owner}의 정답지 값이 이 쪽이 아님(${v ?? "값 없음"}) — 쓰이지 않거나 반대 쪽`);
    if (r.group !== "common") out.push(`${at} — 묶음 ${r.group}(모습 줄은 common)`);
    if (!r.text?.trim()) out.push(`${at} — 글 없음`);
    for (const p of lookTextProblems(r.text ?? "")) out.push(`${at} — ${p}`);
    if (!r.basis?.path || !r.basis?.key || !r.basis?.head) out.push(`${at} — 근거 칸이 빔`);
    else {
      const b = lookBasisOf(r.basis.key, root);
      if (!b) out.push(`${at} — 근거 열쇠 ${r.basis.key}가 원문 글이 아님`);
      else {
        if (b.path !== r.basis.path) out.push(`${at} — 근거 경로 ${r.basis.path} ≠ ${b.path}`);
        if (!b.text.includes(r.basis.head)) out.push(`${at} — 근거 앞 40자가 원문에 없음`);
        if (r.basis.head.length < Math.min(40, b.text.length - b.text.indexOf(r.basis.head)) && [...r.basis.head].length < 40) out.push(`${at} — 근거 앞 40자가 짧음`);
      }
    }
    const near = lookNearest(r, k);
    if (near && near.sim > LOOK_SIM_MAX) out.push(`${at} — 기존 재료 ${near.id}와 겹침(${near.sim.toFixed(2)})`);
  }
  const heads = new Map<string, number>();
  for (const r of f.items) heads.set(lookHead2(r.text), (heads.get(lookHead2(r.text)) ?? 0) + 1);
  for (const [h, n] of heads) if (n > Math.max(1, Math.floor(f.items.length * LOOK_HEAD_MAX))) out.push(`첫 두 어절 「${h}」 ${n}줄(> ${LOOK_HEAD_MAX * 100}%)`);
  for (let i = 0; i < f.items.length; i++) for (let j = i + 1; j < f.items.length; j++) {
    const s = dice(bigrams(f.items[i].text), bigrams(f.items[j].text));
    if (s > LOOK_SIM_MAX) out.push(`${f.items[i].id} · ${f.items[j].id} — 새 줄끼리 겹침(${s.toFixed(2)})`);
  }
  return out;
}
/** 부록 표(검수 창이 한 줄씩 판정): id · 출처 · 차원 · 쪽 · 묶음 · 글 · 근거 경로 · 열쇠 · 원문 앞 40자 · 가장 가까운 기존 재료. */
export function howLooksTable(f: HowLooksFile = readHowLooks(), k: HowKnowledge = howKnowledge()): string {
  const cell = (s: string) => s.replace(/\|/g, "\\|");
  const SRC_KO: Record<HowLookSrc, string> = { mbti: "MBTI", dayMaster: "일간", star: "명궁 별" };
  const L = ["| # | id | 출처 | 차원 | 쪽 | 묶음 | 글 | 근거 경로 | 열쇠 | 원문 앞 40자 | 가까운 기존 재료(Dice) |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"];
  f.items.forEach((r, i) => {
    const row = personaRow(r.tag[0], k), near = lookNearest(r, k);
    L.push(`| ${i + 1} | \`${r.id}\` | ${SRC_KO[r.src]} ${cell(lookOwnerKo(r.src, r.owner))} | ${row.name} | ${r.tag[1] > 0 ? "+" : "−"} ${r.tag[1] > 0 ? row.plus : row.minus} | ${r.group} | ${cell(r.text)} | ${r.basis.path} | \`${r.basis.key}\` | ${cell(r.basis.head)} | ${near ? `${near.id} ${near.sim.toFixed(2)}` : "—"} |`);
  });
  return L.join("\n");
}

if (process.argv[1]?.endsWith("how-tags.ts")) {
  const a = process.argv.slice(2), arg = (x: string) => (a.includes(x) ? a[a.indexOf(x) + 1] : null);
  const from = arg("--from");
  if (from) {
    const f = buildFromTsv(readFileSync(from, "utf8"));
    writeFileSync(join(process.cwd(), HOW_TAGS_FILE), JSON.stringify(f, null, 1) + "\n");
    console.log(`how-tags: ${Object.keys(f.items).length}줄 → ${HOW_TAGS_FILE}`);
  }
  const probs = [...checkHowTags(), ...checkHowLooks()];
  const table = arg("--table"), looksTable = arg("--looks-table");
  if (table) writeFileSync(table, howTagsTable() + "\n");
  if (looksTable) writeFileSync(looksTable, howLooksTable() + "\n");
  console.log(`how-tags 검사: 문제 ${probs.length}${probs.length ? `\n${probs.map(p => `- ${p}`).join("\n")}` : ""}`);
  process.exit(probs.length ? 1 : 0);
}

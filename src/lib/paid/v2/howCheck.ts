/**
 * 성향 · MBTI 검사(INT-5) — 서버 · 시험 전용. 「어떻게」 칸(9장 성향 · 10장 쓰는 법 · 12장 결합 쌍 · 3장 시간 없음 「네 별 × 내 결」)을 책에 고정한 렌즈 · how.ts 계획과 대조한다.
 *  ① 칸(빈 칸이 정상인 칸 — 「있어야 하는데 빔」 · 「없어야 하는데 있음」): line.how(12장 결합 쌍이 있을 때만) · line.star(그 궁에 사화가 있을 때만) · ziwei.stars.*.mine(시간 없음 + 그 사화 짝 차원이 있을 때만) ·
 *     use.self(9장 성향이 있을 때만) · traits.items(계획의 성향마다).
 *  ② 사실 대조(규칙 11 성향): 성향 이름 + N%는 그 책 값(내 값 · 친구 값 — 기운 쪽 % 그대로)만 · 기록 없는 성향에 % 0 · MBTI 유형은 입력한 유형만(없으면 0 — 날조 금지) ·
 *     일간 이름(「을목」 꼴)은 이 책 일간만 · 명궁 주성은 시간 있는 책의 명궁 주성만 — 모든 생성 글.
 *  ③ 근거 둘(결합 칸): 10장 결합 쌍 칸 · 12장 line.how에 「무엇」 낱말(운 이름 — 조용이면 바탕 운)과 「어떻게」 낱말(성향 이름 · MBTI 유형 · 별 이름 · 일간)이 모두 · 3장 mine = 별 이름 + 「어떻게」 낱말.
 *  ④ persona_mismatch(HARD — writer/safety/persona.ts 그대로): 9 · 10 · 12장 · 3장 성향 문장이 정답지 끝 설명을 그 사람 값과 반대 방향으로 붙이면 오류.
 *  ⑤ 경향 말(경고 — 관문 아님): MBTI · 성향을 말하는 문장은 「~한 편이라면 · ~쪽이면 · ~기 쉬워요」 같은 경향 꼴로만 — 단정 꼴이면 경고.
 *  ⑥ 「기록 없음」 빈말(오류): 9장 · 10장에 「테스트를 안 해서 · 기록이 없어 · 측정하지 않아」 같은 말(빈칸을 빈칸이라 말하는 글 — 9장 끝 고정 한 줄만 허용).
 * INT-5.1(INTERP-01 §27 판독 1~7 — 모두 오류):
 *  ⑦ 차이 풀이: 9장 성향 — 친구 답 없음이면 친구 말 0 · 10점 미만이면 차이를 풀이하지 않음(「비슷」 한마디만) · 10점 이상이면 친구 문장 한 줄 · 운과 잇는 풀이(「…라는 뜻」 · 「운이 메워」) 0.
 *  ⑧ 본문 숫자: 9 · 10 · 12장 생성 글에 % · 점 숫자 0(숫자는 비교 표 · 칸 위 작은 근거 표기에만).
 *  ⑨ 세기 말: 측정 값 칸(9장 성향 · 10장 결합 쌍 · 12장 · 내 성향으로) — 60~69는 「조금 더」 꼴이 있어야 하고 「뚜렷하게」 0 · 70~84도 「뚜렷하게」 0.
 *  ⑩ 근거 없는 처방: 10장 영역 칸에 생활 · 건강 처방(먹는 시각 · 잠 · 운동 · 횟수 — useRules.isLifeRx) 0.
 *  ⑪ 첫머리 틀: 10장 영역 여섯 칸 첫 문장이 같은 틀 셋 이상 0 · 10장 「쪽이라면」 둘 이상 0.
 *  ⑫ 어색한 이음: 성향 문장 칸에 「…하는 것의 첫 칸으로」 같은 이음 틀 0.
 */
import { personaDims, personaHit, type PersonaCtx } from "../../writer/safety/persona";
import { MBTI_TYPES } from "../measure/snapshot";
import { leanPct } from "../measure/read";
import { LENS_FACETS, lensText, type AnnualLens } from "./lens";
import { dayMasterName, howKnowledge, howWord, ownerTagsOf, type HowBand, type HowKnowledge, type HowPlan } from "./how";
import { STAR_NAMES, MAJOR_STARS } from "../../ziwei/ids";
import { annualChapterOf } from "./sections";
import { AWKWARD_JOIN, IF_FORM, IF_FORM_MAX, USE_OPENING_MAX, isLifeRx, lifeRxHit, openingOf } from "./useRules";
import { AREAS, LEVEL_KO, LUCK_OF } from "./fortune";
import type { AnnualSlots } from "./annualSlots";
import type { Knowledge } from "../../brief/knowledge";

export type HowCheckRule = "칸" | "11 성향" | "근거 둘" | "persona_mismatch" | "기록 없음 빈말" | "차이 풀이" | "본문 숫자" | "세기 말" | "근거 없는 처방" | "첫머리 틀" | "어색한 이음";
export type HowProblem = { readonly rule: HowCheckRule; readonly path: string; readonly why: string; readonly sentence?: string };
export type HowWarning = { readonly rule: "경향 말"; readonly ch: number; readonly path: string; readonly why: string; readonly sentence: string };
type T = { readonly path: string; readonly text: string };

const sentences = (t: string): string[] => t.replace(/\*\*|__/g, "").split(/(?<=[.!?。])\s+/).map(x => x.trim()).filter(Boolean);
/** 성향 문장 칸(④ · ⑤ · ⑥이 보는 칸): 9장 · 10장 · 12장 결합 쌍 · 3장 mine. */
export const isHowPath = (p: string): boolean => /^(traits\.items\.|use\.|line\.(how|star)$|ziwei\.stars\.[a-z]+\.mine$)/.test(p);
const MBTI_RE = /(?<![A-Za-z])([EI][NS][FT][JP])(?![A-Za-z])/g, MBTI_ONE = /(?<![A-Za-z])[EI][NS][FT][JP](?![A-Za-z])/;
const DM_NAMES = ["갑목", "을목", "병화", "정화", "무토", "기토", "경금", "신금", "임수", "계수"];
/** 경향 꼴(⑤): 편 · 쪽 · 경향 · ~라면 · ~다면 · ~기 쉬 · ~곤 하 · ~수도 · ~일 때가 많 · ~할 때가. */
export const TENDENCY = /편이|편인|편이라|편이면|편이죠|편이에요|편일|쪽이|쪽으로 기울|경향|[라다]면|기 쉬|곤 해|곤 하|수도 있|때가 많|때가 있|편한|편해/;
/** ⑦ 친구 문장이 차이를 운 · 뜻으로 잇는 꼴. */
export const GAP_INTERP = /뜻|메워|메우|운이|운과|운을|운의|자리라|자리예요|자리에요|그래서 올해|덕분에/;
/** ⑧ 본문 숫자(% · 점). */
export const BODY_NUMBER = /\d+\s?(?:%|퍼센트|점(?![심검수]))/;
/** ⑥ 기록 없음 빈말. */
export const EMPTY_TALK = /테스트(를|도)? (안|하지 않|아직 안)|기록이 없어|기록(이|은)? 없(으니|어서|는데)|측정(하지|을 안|이 없)|답(하지|을 안) 해서|성향 (정보|기록)가?이? 없/;

export type HowCheckInput = {
  readonly slots: AnnualSlots; readonly texts: readonly T[]; readonly plan: HowPlan; readonly lens: AnnualLens; readonly callName: string;
  readonly hasChart: boolean; readonly crisis: boolean;
};

/** persona.ts 맥락(주인: 이 책 사람 = 「당신」 · 이름 — 정답지 값을 옛 축으로 되돌린 값 + 측정 축 / 입력 MBTI 유형 = 그 유형 프로필). */
export function howPersonaCtx(plan: HowPlan, lens: AnnualLens, callName: string, k: HowKnowledge = howKnowledge()): PersonaCtx {
  const self = { label: callName || "당신", re: new RegExp(`당신|${callName ? callName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "당신"}`), tags: ownerTagsOf(plan.profile, lens, k) };
  const t = plan.profile.mbti, owners = [self];
  if (t) owners.push({ label: t, re: new RegExp(`(?<![A-Za-z])${t}(?![A-Za-z])`), tags: k.mbti.get(t)?.dimensionTags ?? {} });
  return { dims: personaDims({ ontology: k.ontology } as unknown as Pick<Knowledge, "ontology">), owners, self: [self] };
}

/** 측정 값을 세기 말로 쓰는 칸(INT-5.1 — 9장 성향 · 10장 결합 쌍 · 12장 · 「내 성향으로」 · 3장 「네 별 × 내 결」): 경로 · 세기(slight · plain · clear) · 표기. */
export function bandSlotsOf(P: HowPlan): { readonly path: string; readonly band: HowBand; readonly what: string }[] {
  return [
    ...P.traits.flatMap(t => (t.band ? [{ path: `traits.items.${t.facet}`, band: t.band, what: `${t.name} ${t.me}%` }] : [])),
    ...Object.values(P.pairs).flatMap(pr => (pr?.how.band ? [{ path: `use.areas.${pr.area}`, band: pr.how.band, what: pr.how.basis }] : [])),
    ...(P.line?.how.band ? [{ path: "line.how", band: P.line.how.band, what: P.line.how.basis }] : []),
    ...(P.self?.trait.band ? [{ path: "use.self", band: P.self.trait.band, what: `${P.self.trait.name} ${P.self.trait.me}%` }] : []),
    ...P.mine.flatMap(m => (m.how.band ? [{ path: `ziwei.stars.${m.mutagen}.mine`, band: m.how.band, what: m.how.basis }] : [])),
  ];
}
/** 「뚜렷하게」를 성향 세기 말(측정 85 이상)로 써도 되는 칸 — 사실 대조(claimsCheck 2 세기)가 그 칸의 「뚜렷하게」를 운 · 영역 세기로 읽지 않게 넘긴다. */
export const clearBandPaths = (P: HowPlan): string[] => bandSlotsOf(P).filter(b => b.band === "clear").map(b => b.path);

export function checkHow(x: HowCheckInput, k: HowKnowledge = howKnowledge()): { readonly problems: readonly HowProblem[]; readonly warnings: readonly HowWarning[] } {
  const out: HowProblem[] = [], warn: HowWarning[] = [], P = x.plan, S = x.slots;
  const add = (rule: HowCheckRule, path: string, why: string, sentence?: string) => out.push({ rule, path, why, ...(sentence ? { sentence } : {}) });
  // ① 칸.
  const lineOn = !x.crisis && !!S.line;
  if (lineOn && P.line && !S.line?.how?.trim()) add("칸", "line.how", "12장 결합 쌍이 있는데 칸이 비었다(어떻게 살리고 · 무엇을 조심)");
  if (S.line?.how !== undefined && !P.line) add("칸", "line.how", "12장 결합 쌍이 없는데 칸이 있다(근거 하나 — 쌍 아님)");
  const starWant = lineOn && !!P.line?.stars.length;
  if (starWant && !S.line?.star?.trim()) add("칸", "line.star", `그 영역 궁에 사화(${P.line!.stars.map(s => `${s.mutagenKo} ${s.starKo}`).join(" · ")})가 있는데 칸이 비었다`);
  if (S.line?.star !== undefined && !starWant) add("칸", "line.star", "그 영역 궁에 사화가 없는데 칸이 있다");
  for (const [m, st] of Object.entries(S.ziwei?.stars ?? {})) {
    const want = !x.hasChart && P.mine.some(y => y.mutagen === m);
    if (want && !st.mine?.trim()) add("칸", `ziwei.stars.${m}.mine`, "시간 없음 「네 별 × 내 결」 — 같은 쪽으로 센 차원이 있는데 칸이 비었다");
    if (!want && st.mine !== undefined) add("칸", `ziwei.stars.${m}.mine`, x.hasChart ? "출생 시간 있는 책에 「네 별 × 내 결」 칸" : "같은 쪽으로 센 차원이 없는데 칸이 있다");
  }
  if (P.self && !S.use?.self?.text?.trim()) add("칸", "use.self", "9장 성향이 있는데 「내 성향으로」 칸이 비었다");
  if (!P.self && S.use?.self !== undefined) add("칸", "use.self", "9장 성향이 없는데 「내 성향으로」 칸이 있다");
  for (const t of P.traits) if (!S.traits.items[t.facet]) add("칸", `traits.items.${t.facet}`, `9장 성향 ${t.name}(${t.branch === "none" ? "기록 없음" : t.branch === "self" ? "나만" : "나 + 친구"}) 칸이 비었다`);

  // ② 사실 대조(규칙 11 성향) — 모든 생성 글.
  const allowed = new Map<string, Set<number>>();
  for (const f of LENS_FACETS) {
    const t = x.lens.traits[f], set = new Set<number>();
    if (t.me !== null) { set.add(leanPct(t.me)); if (t.friend !== null) { set.add(leanPct(t.friend)); set.add(t.me >= 50 ? t.friend : 100 - t.friend); } }
    allowed.set(lensText(f).name, set);
  }
  const names = [...allowed.keys()].sort((a, b) => b.length - a.length);
  const myDm = dayMasterName(P.profile.dayMaster).replace(/\(.*\)$/, ""), myStars = new Set(P.profile.stars.map(s => STAR_NAMES[s].ko));
  const majorsKo = MAJOR_STARS.map(s => STAR_NAMES[s].ko);
  for (const t of x.texts) for (const sn of sentences(t.text)) {
    for (const nm of names) {
      const re = new RegExp(`(?<![가-힣])${nm}(?:\\s?(?:쪽|성향|결|면))?\\s?(\\d{1,3})\\s?%`, "g");
      for (const m of sn.matchAll(re)) {
        const v = Number(m[1]), ok = allowed.get(nm)!;
        if (!ok.size) add("11 성향", t.path, `기록 없는 성향 「${nm}」에 % 값(${v}%)`, sn);
        else if (!ok.has(v)) add("11 성향", t.path, `성향 「${nm}」 ${v}% — 책 값은 ${[...ok].join(" · ")}%`, sn);
      }
    }
    for (const m of sn.matchAll(MBTI_RE)) {
      if (!(MBTI_TYPES as readonly string[]).includes(m[1])) continue;
      if (!x.lens.mbti.type) add("11 성향", t.path, `MBTI 입력이 없는데 유형 「${m[1]}」(MBTI 근거 날조)`, sn);
      else if (m[1] !== x.lens.mbti.type) add("11 성향", t.path, `MBTI 「${m[1]}」 — 책 값은 ${x.lens.mbti.type}`, sn);
    }
    for (const d of DM_NAMES) if (sn.includes(d) && d !== myDm && isHowPath(t.path)) add("11 성향", t.path, `일간 「${d}」 — 책 값은 ${myDm}`, sn);
    if (isHowPath(t.path) && /명궁/.test(sn)) for (const st of majorsKo) if (sn.includes(`명궁 ${st}`) || sn.includes(`명궁의 ${st}`)) { if (!myStars.has(st)) add("11 성향", t.path, `명궁 주성 「${st}」 — 책 값은 ${[...myStars].join(" · ") || "없음(출생 시간 없음 · 명궁 주성 없음)"}`, sn); }
  }

  // ③ 근거 둘.
  const has = (text: string, w: string) => text.replace(/\*\*|__/g, "").includes(w);
  for (const [a, pr] of Object.entries(P.pairs)) {
    const tx = S.use?.areas?.[a as keyof typeof S.use.areas]?.text; if (!pr || !tx) continue;
    const hw = howWord(pr.how), miss = [pr.what.word, hw].filter(w => !has(tx, w));
    if (miss.length) add("근거 둘", `use.areas.${a}.text`, `결합 쌍 칸에 근거 낱말 ${miss.map(w => `「${w}」`).join(" · ")} 없음(무엇 ${pr.what.word} × 어떻게 ${hw})`);
  }
  if (P.line && S.line?.how) {
    const hw = howWord(P.line.how), miss = [P.line.what.word, hw].filter(w => !has(S.line!.how!, w));
    if (miss.length) add("근거 둘", "line.how", `12장 결합 쌍에 근거 낱말 ${miss.map(w => `「${w}」`).join(" · ")} 없음`);
  }
  if (P.line?.stars.length && S.line?.star && !P.line.stars.some(s => has(S.line!.star!, s.starKo) && has(S.line!.star!, s.mutagenKo))) add("근거 둘", "line.star", `자미 한 문장에 그 궁 사화 · 별(${P.line.stars.map(s => `${s.mutagenKo} ${s.starKo}`).join(" · ")}) 낱말 없음`);
  if (!x.hasChart) for (const m of P.mine) {
    const tx = S.ziwei?.stars?.[m.mutagen]?.mine; if (!tx) continue;
    const hw = howWord(m.how), miss = [m.starKo, hw].filter(w => !has(tx, w));
    if (miss.length) add("근거 둘", `ziwei.stars.${m.mutagen}.mine`, `「네 별 × 내 결」에 근거 낱말 ${miss.map(w => `「${w}」`).join(" · ")} 없음`);
  }

  // ④ persona_mismatch · ⑤ 경향 말 · ⑥ 기록 없음 빈말 — 성향 문장 칸.
  const ctx = howPersonaCtx(P, x.lens, x.callName, k);
  const facetNames = LENS_FACETS.map(f => lensText(f).name);
  for (const t of x.texts.filter(y => isHowPath(y.path))) for (const sn of sentences(t.text)) {
    const hit = personaHit(sn, ctx);
    if (hit?.rule === "persona_mismatch") add("persona_mismatch", t.path, hit.detail, sn);
    const talksTrait = MBTI_ONE.test(sn) || facetNames.some(n => new RegExp(`(?<![가-힣])${n}\\s?\\d{1,3}\\s?%`).test(sn));
    if (talksTrait && !TENDENCY.test(sn)) warn.push({ rule: "경향 말", ch: annualChapterOf(t.path)?.n ?? -1, path: t.path, why: "MBTI · 성향을 단정 꼴로 말함(「~한 편이라면」 같은 경향 꼴로)", sentence: sn });
    if (/^(traits\.items\.|use\.)/.test(t.path) && EMPTY_TALK.test(sn)) add("기록 없음 빈말", t.path, `「${sn.match(EMPTY_TALK)![0]}」 — 빈칸을 말하는 글(9장 끝 고정 한 줄만)`, sn);
    if (AWKWARD_JOIN.test(sn)) add("어색한 이음", t.path, `「${sn.match(AWKWARD_JOIN)![0]}」 — 어색한 이음 틀`, sn);
  }

  // ⑦ 차이 풀이(9장 성향 — 친구 답 · 10점 기준).
  const textOf = (prefix: string) => x.texts.filter(y => y.path === prefix || y.path.startsWith(`${prefix}.`)).map(y => y.text).join(" ");
  for (const t of P.traits) {
    const path = `traits.items.${t.facet}`, fs = sentences(textOf(path)).filter(sn => /친구/.test(sn));
    if (t.friendSay === null) { for (const sn of fs) add("차이 풀이", path, `${t.name}: 친구 답이 없는 성향에 친구 말`, sn); continue; }
    if (t.friendSay === "similar") { for (const sn of fs) if (!/비슷/.test(sn) || /더 |덜 |차이|\d|뜻|메워|메우/.test(sn)) add("차이 풀이", path, `${t.name}: 친구와 ${t.friendPoints}점 차이(10점 미만) — 차이를 풀이함(「친구들도 비슷하게 봐요」만)`, sn); continue; }
    if (fs.length > 1) add("차이 풀이", path, `${t.name}: 친구 차이 문장 ${fs.length}줄(10점 이상 — 사실 한 줄만)`);
    for (const sn of fs) if (GAP_INTERP.test(sn)) add("차이 풀이", path, `${t.name}: 친구 차이를 운 · 뜻과 이음(「${sn.match(GAP_INTERP)![0]}」 — 사실만)`, sn);
  }
  // ⑧ 본문 숫자(9 · 10 · 12장 생성 글).
  for (const t of x.texts) if ([9, 10, 12].includes(annualChapterOf(t.path)?.n ?? -1)) for (const sn of sentences(t.text)) if (BODY_NUMBER.test(sn)) add("본문 숫자", t.path, `「${sn.match(BODY_NUMBER)![0]}」 — 본문 숫자(표 · 작은 근거 표기에만)`, sn);
  // ⑨ 세기 말(측정 값 칸).
  for (const b of bandSlotsOf(P)) {
    const tx = textOf(b.path); if (!tx) continue;
    if (b.band !== "clear" && /뚜렷하게/.test(tx)) add("세기 말", b.path, `${b.what} — 85 밑인데 「뚜렷하게」`);
    if (b.band === "slight" && !/조금|살짝|약간/.test(tx)) add("세기 말", b.path, `${b.what} — 60~69는 「조금 더 ○○ 쪽」(강한 성향처럼 그리지 않음)`);
  }
  // ⑩ 근거 없는 처방 · ⑪ 첫머리 틀(10장 영역 칸).
  const words = [...AREAS.map(a => a.name), ...AREAS.flatMap(a => a.name.split("·")), ...Object.values(LUCK_OF).map(l => l.name), ...Object.values(LEVEL_KO)];
  const opens = new Map<string, string[]>();
  for (const a of AREAS) {
    const path = `use.areas.${a.id}.text`, tx = x.texts.find(y => y.path === path)?.text; if (!tx) continue;
    for (const sn of sentences(tx)) if (isLifeRx(sn)) add("근거 없는 처방", path, `「${lifeRxHit(sn)}」 — 생활 · 건강 처방(먹는 시각 · 잠 · 운동 · 횟수)`, sn);
    const o = openingOf(sentences(tx)[0] ?? "", words);
    opens.set(o, [...(opens.get(o) ?? []), a.id]);
  }
  for (const [o, as] of opens) if (as.length > USE_OPENING_MAX) add("첫머리 틀", "use.areas", `첫머리 「${o}」 ${as.length}칸(${as.join(" · ")}) — 한 장 ${USE_OPENING_MAX}번까지`);
  const ifN = x.texts.filter(y => y.path.startsWith("use.")).reduce((n, y) => n + (y.text.match(IF_FORM)?.length ?? 0), 0);
  if (ifN > IF_FORM_MAX) add("첫머리 틀", "use", `「쪽이라면」 ${ifN}번 — 10장 ${IF_FORM_MAX}번까지`);
  return { problems: out, warnings: warn };
}

/**
 * paid v1 생성 뒤 검사(코드, API 0 — 설계안 §6 · S2 결정 4). 실질 결함 「후보」를 찾는다 — 확정은 사람이 원문으로 한다.
 * C1 근거 표시 없는 문단 · C2 없는 id / 다른 장 id · C3 시선 장에서 다른 시선 · C4 판정 방향과 반대 서술 · C5 같은 시선 같은 주제 반대 방향(모순 의심)
 * C6 금지 문장(v5 sentenceViolation · 판정 등급 말 · 유료 내부 말) · C7 시간 모름(시주 · 자미) · C8 엔진 대조(% · 간지 · 별 · MBTI)
 * C12 한 절 안 같은 출처 이름표 3번 이상(S4-r2 답 R5). C13 장마다 되묻는 문장(따옴표 밖 물음표) 2개 이상(S4-r3 답 G2).
 * S4-r4 답: C14 오행 「가장 많 · 가장 적 · 없 · 가장 강」 주장 ↔ 결과지 수 · 세기 순서(K1) · C15 출처 수를 숫자로 말함(K2) · C16 같은 판정의 숫자 + 출처 나열이 두 장 이상(D1 · G5)
 * · C17 컨설팅 절 하나에 판정 둘 이상(D2) · C18 장마다 비유 3개 이상(D4) · C19 이름에 「님」 없음(D5) · C20 「수 있어요」 12번 넘음 · 데이터 사실 문장에 씀(D7) · C21 성별과 맞지 않는 배우자 별 풀이(K3). D3 과정 말은 C6.
 * S5-A 답 2: C22 세운 · 대운 책에서 「확실」(확정 예언 금지 — 「두 체계가 같은 곳을 가리키는 해」로 쓴다).
 * S5-B 답: C23 장면 · 비유 · 여는 틀 되풀이(F4, 문체 — 후보만) · C24 간지 + 조사(F1) · C25 확실한 결 반대 극 문장(F2) · C6에 상대 시간 · 본문 시각 · 「기준일」(F3).
 * S5-C 답: C1은 절(### 아래) 단위 — 절에 근거 표시가 하나도 없을 때만 · C6 자녀 · 연인 전제는 「(가정)」 장 · 연인/부부 궁합에서 빼고 · C26 3인칭 「이 사람」(G1) · C27 점수 말(G2) · C28 판정 이름 소제목(G4) · C23 넓힘(G3 · G7).
 * S5-C2 답: C15 시기 책 고정 문구 「두 체계가 같은 곳을 가리키는 해」 · C6 「해 볼 것은 하나예요」 · C23 달 장 날짜 사실 문장은 뺀다. C23에 「앞달 / 앞 해」로 여는 문장(H3)
 * · C29 달 · 해 사이 같은 구절 8자 이상(H2) · C30 해석을 독자에게 넘기는 말(H4) · C31 근거 없는 생활 팁 책 전체 3개 이상(H5) · C32 합 · 충 좋다 · 나쁘다 단정 · 성격 근거(꼭 지킬 것). 모두 후보만.
 * S5-C3 답: C2 해 장에 그 해가 속한 대운 카드(이름 · 근거만, brief — 불러도 되고 카드 사용 횟수에는 안 셈) · C6 자미 궁 쉬운 이름(「형제와 곁의 동료」)은 가족 전제가 아님 · C22 예외 「작고 확실한」 · C32 부정문(「~라는 뜻이 아니고」) 뺌
 * · C33 책 전체 횟수 상한(「결이 뚜렷」 3 · 궁위 나열 1 · 「10년 흐름 … 겹쳐」 1 · 「~나쁘다는 뜻이 아니」 해명 1) · C34 달 · 해 장 해 볼 것이 그 장 근거에 이어지지 않음. 모두 후보만.
 * S5-E 답: C24에 관형형 낱말 + 조사(「카리스마 있는이에요」 — N2, 차단 갈래) · C35 본문 소제목 없는 달 장(1장 4) · C36 지침 · 노트 원문 12자 이상 되풀이(N1, opts.guidance가 있을 때). C35 · C36은 후보만.
 * P3-8(P3-7c 답 2장 c, 2026-12-04): C38 지지 한 글자 + 「자리」(「술 자리 명궁」, 후보만).
 * P-4a(P3-8 답 2장, 2026-12-04): C39 측정 41~59 「가운데」 → 「균형」(후보만). P-4b(P-4a 답 2장 a): C39를 소제목(###)에도 건다.
 * P2-D 답(2026-12-03): C6 가족 말은 따옴표 안 별명 · 호칭(「'등산 모임 언니'」)을 보지 않는다 · C37 원고 지문(따옴표 밖)의 1인칭 「내 · 내가 · 나를 · 나에게」(후보만) · C33에 「갈리는 지점 · 모순이 아니라」 2번(R2).
 * 차단 갈래(S5-B 답 3-2): C8 엔진 대조 · C14 사실 · C21 성별 · C24 조사 · C25 확실한 결 반대 — 걸리면 다음 권을 부르지 않는다(BLOCKING_IDS).
 * 판정 컨설팅 재사용(S4-r3 답 G1): id 표시 · 그 판정 카드 인용 · 핵심어(극 이름 · 카드 이름, judgeWords.ts)가 나온 컨설팅 장을 합쳐 2곳까지. C9 깨진 문장 · C10 구조(장 · 결론 줄 · 빈 장) · C11 카드 재사용(컨설팅 2곳 · 책 3번 · 같은 장면/근거 문장 되풀이) · 판정 재사용(설명 1곳 · 컨설팅 2곳, 1장 한 줄은 세지 않음). S1 문체 수치(기록만).
 */
import { brokenSentence } from "@/lib/writer/safety/broken";
import { exposureHits } from "@/lib/writer/safety/exposure";
import { fragmentSentence } from "@/lib/writer/safety/p6d";
import { splitSentences } from "@/lib/writer/safety/patterns";
import { INTERNAL, sentenceViolation, type SafetyFacts } from "@/lib/writer/safety/sentences";
import { MAJOR_STARS, PALACE_NAMES, STAR_NAMES } from "@/lib/ziwei/ids";
import type { PersonMaterial } from "./assemble";
import { cardConsultLimit, judgementConsultLimit, type ChapterPlan } from "./edit";
import { judgementCardIds, judgementMatcher } from "./judgeWords";
import { bookMbti } from "./measure/mbti";
import { FACET_IDS } from "./measure/snapshot";
import { adnominalJosaErrors, BASIS_WORD, BRANCH_SEAT, midWordHits, firstPersonHits, ONE_SIDE_ROLE_MAX, C22_OK, contraHit, DELEGATE, echoIndex, firmContra, ganjiJosaErrors, guidanceEcho, type GuidanceSources, monthWithoutBodyHeading, GENERIC_TIP, GENERIC_TIP_MAX, JUDGE_HEADING, LIMIT_PATTERNS, limitCounts, REL_NEGATED, REL_VALUE, repeats, samePhrases, SCORE_WORD, THIRD_PERSON, timeWordHits, tryLinked } from "./textChecks";

export type Paragraph = { readonly text: string; readonly cards: readonly string[]; readonly judgements: readonly string[]; readonly conclusion: boolean };
export type ParsedChapter = { readonly n: number; readonly title: string; readonly paragraphs: readonly Paragraph[] };
export type Flag = { readonly id: string; readonly chapter: number; readonly paragraph: number; readonly text: string; readonly detail: string };
/** blocking = 후보 전체 수(옛 이름 그대로). hard = 차단 갈래 후보 수(BLOCKING_IDS). */
export type CheckResult = { readonly blocking: number; readonly hard: number; readonly byId: Readonly<Record<string, number>>; readonly flags: readonly Flag[]; readonly style: Readonly<Record<string, unknown>> };
export const BLOCKING_IDS: readonly string[] = ["C8", "C14", "C21", "C24", "C25"];

/**
 * 근거 표시: 문단 안 어디에 있든, 순서(c · j) · 구분자(쉼표 · 띄어쓰기)와 관계없이 모두 읽는다(1회차 원고에 [j:… c:…] · [c:s5,j:j6] · 목록 줄마다 붙은 표시가 나왔다).
 * 접두 없는 id는 앞 접두를 따른다. 읽기본에서는 모두 지운다.
 */
export const CITE_ANY = /\s*\[(?:[cj]:[^\]\n]*)\]/g;
function citeIds(marker: string): { cards: string[]; judgements: string[] } {
  const cards: string[] = [], judgements: string[] = [];
  let mode: "c" | "j" = "c";
  for (const tok of marker.replace(/^\s*\[|\]$/g, "").split(/[\s,]+/).filter(Boolean)) {
    const m = /^([cj]):(.*)$/.exec(tok);
    if (m) mode = m[1] as "c" | "j";
    const id = (m ? m[2] : tok).replace(/[.。]$/, "");
    if (id) (mode === "c" ? cards : judgements).push(id);
  }
  return { cards, judgements };
}
/** 원문 → 장 · 문단(근거 표시를 떼어 따로 둔다). ### 소제목 줄은 문단이 아니다. */
export function parseManuscript(raw: string): ParsedChapter[] {
  const out: { n: number; title: string; paragraphs: Paragraph[] }[] = [];
  let buf: string[] = [];
  const flush = () => {
    const t = buf.join(" ").trim(); buf = [];
    if (!t || !out.length) return;
    const conclusion = t.startsWith("[결론]");
    const body = conclusion ? t.replace(/^\[결론\]\s*/, "") : t;
    const cards: string[] = [], judgements: string[] = [];
    for (const mk of body.match(CITE_ANY) ?? []) { const x = citeIds(mk); cards.push(...x.cards); judgements.push(...x.judgements); }
    out[out.length - 1].paragraphs.push({ text: body.replace(CITE_ANY, "").replace(/\s{2,}/g, " ").trim(), cards: [...new Set(cards)], judgements: [...new Set(judgements)], conclusion });
  };
  for (const line of raw.split("\n")) {
    const h = /^##\s+(\d+)\.\s*(.+)$/.exec(line.trim());
    if (h) { flush(); out.push({ n: Number(h[1]), title: h[2].trim(), paragraphs: [] }); continue; }
    if (/^###\s/.test(line.trim()) || !line.trim()) { flush(); continue; }
    buf.push(line.trim());
  }
  flush();
  return out;
}
/** G2: 되묻는 문장 수 = 따옴표(대사) 밖 물음표 수. 장마다 RHETORICAL_MAX까지. */
export const RHETORICAL_MAX = 1;
export const rhetoricalCount = (text: string) => (text.replace(/["“][^"”]*["”]|'[^']*'|‘[^’]*’/g, "").match(/\?/g) ?? []).length;
export const rhetoricalByChapter = (chapters: readonly ParsedChapter[]) => chapters.map(c => ({ n: c.n, count: c.paragraphs.reduce((a, p) => a + rhetoricalCount(p.text), 0) }));

/** G1: 판정마다 나온 장(표시 · 카드 인용 · 핵심어). 책 계획에 든 판정만. */
export type JudgementUse = { readonly id: string; readonly topic: string; readonly kind: string; readonly chapters: readonly { readonly n: number; readonly consult: boolean; readonly by: readonly string[] }[] };
export function judgementUse(chapters: readonly ParsedChapter[], m: PersonMaterial, plan: readonly ChapterPlan[]): JudgementUse[] {
  const ids = new Set(plan.flatMap(p => p.judgements)), shown = m.judgements.filter(j => ids.has(j.id));
  const cardName = (id: string) => { const c = m.cards.find(x => x.id === id); return c ? { name: c.name, lens: c.lens } : undefined; };
  return shown.map(j => {
    const match = judgementMatcher(j, shown, cardName), cards = new Set(judgementCardIds(j, shown));
    const out: { n: number; consult: boolean; by: string[] }[] = [];
    chapters.forEach((c, ci) => {
      const by = new Set<string>();
      for (const para of c.paragraphs) {
        if (para.judgements.includes(j.id)) by.add("표시");
        if (para.cards.some(x => cards.has(x.split(".")[0]))) by.add("카드");
        const w = match(para.text); if (w) by.add(`「${w}」`);
      }
      if (by.size) out.push({ n: c.n, consult: Boolean(plan[ci]?.id.startsWith("consult-")), by: [...by] });
    });
    return { id: j.id, topic: j.axisName, kind: j.kind, chapters: out };
  });
}

/** 읽기본: 근거 표시를 지운 원고. */
export const readableText = (raw: string) => raw.split("\n").map(l => l.replace(CITE_ANY, "").replace(/^\[결론\]\s*/, "")).join("\n");

// 주제 양끝 말(작고 보수적인 사전 — 후보만 잡는다).
const POLE_WORDS: Readonly<Record<string, { "+": RegExp; "-": RegExp }>> = {
  soc: { "+": /사람 속에서 (힘|충전)|사람이 (곧 )?충전|모일수록 힘/, "-": /혼자(서)? (충전|쉬어야 힘)|혼자 있는 시간이 (곧 )?(배터리|충전)/ },
  plan: { "+": /계획대로 (움직|해야)|미리 (짜 두|정해 두)는 편/, "-": /흐름(을)? 따라 (움직|가)|즉흥(적|이)/ },
  emp: { "+": /마음(을)? 먼저|감정(을)? 먼저 (알아|읽)/, "-": /해결(책)?(부터| 먼저)/ },
  imag: { "+": /상상(력)?(이|으로) (먼저|크)|이야기로 먼저/, "-": /현실(과 감각|적인 쪽)|사실(부터| 먼저)/ },
  emo: { "+": /감정이 (바로|곧장|그대로) (얼굴|겉|밖)|표정에 (다|바로) (드러|묻어)|(감정|마음)을 (잘 )?숨기지 못/, "-": /감정을 (잘 )?(숨기(?!지 (못|않))|누르)|차분히 (다루|삭이)/ },
  drive: { "+": /끝까지 밀어붙|끝을 보는/, "-": /여유를 즐기|느긋하게 (두|가)/ },
  inq: { "+": /원리를 (끝까지 )?파고|이유를 (끝까지 )?(묻|캐)/, "-": /(일단|바로) 해 보고/ },
  trust: { "+": /일단 믿고/, "-": /확인하고 (나서 )?믿|하나하나 따져 (보고|본 뒤) 믿/ },
};
const LENS_WORDS: Readonly<Record<string, RegExp>> = {
  measure: /(명리|사주|원국|일주(?!일)|자미|명반|명궁|MBTI|[EI][NS][TF][JP])/,
  myeongri: /(자미|명반|명궁|MBTI|[EI][NS][TF][JP]|측정|친구들이 (답|본))/,
  ziwei: /(명리|사주|원국|일주(?!일)|MBTI|[EI][NS][TF][JP]|측정|친구들이 (답|본))/,
  mbti: /(명리|사주|원국|일주(?!일)|자미|명반|명궁|측정|친구들이 (답|본))/,
};
const PAID_INTERNAL = /(대응표|판정 결과|렌즈|quiet|selfReportOnly|극 렌즈|출처 묶음|\bavoid\b|\[c:|\[j:)/;
/** S4 답 2: 입력에 없는 생활 전제 · 글쓰기 지침 말투(작고 보수적인 사전 — 후보만). */
const PAID_LIFE = /(\d+\s?년째|반상회|까지만 (말|얘기|이야기)할게요|이 장(은|에서는) [^.]{0,30}(써요|씁니다)|팩폭|같다고도 다르다고도|이 주제에서(는)? (말이 없|말하지 않|아무 말|언급하지 않)|말이 없어요)/;
const GANJI_KO = (() => { const s = "갑을병정무기경신임계", b = "자축인묘진사오미신유술해"; return Array.from({ length: 60 }, (_, i) => s[i % 10] + b[i % 12]); })();

const EL_RE = "(?<![가-힣])(목|화|토|금|수)";
/** K1 · C14: 오행 주장(가장 많 · 가장 적 · 없 · 가장 강)을 결과지 수(드러난 글자)와 세기 순서로 대조한다. */
export function elementClaims(s: string, saju: PersonMaterial["saju"]): string[] {
  const KO: Record<string, string> = { 목: "WOOD", 화: "FIRE", 토: "EARTH", 금: "METAL", 수: "WATER" };
  const v = saju.elements.visible as Record<string, number>, w = saju.elements.weighted as Record<string, number>;
  const vals = Object.values(KO).map(e => v[e] ?? 0), mx = Math.max(...vals), mn = Math.min(...vals);
  const out: string[] = [];
  for (const mm of s.matchAll(new RegExp(`${EL_RE}(?:의 기운)?(?:이|가|은|는)? ?(?:가장|제일) (많|적|강|약)`, "g"))) {
    const e = KO[mm[1]], kind = mm[2];
    if (kind === "많") { const tops = Object.entries(KO).filter(([, x]) => (v[x] ?? 0) === mx).map(([k]) => k); if ((v[e] ?? 0) !== mx) out.push(`「${mm[0]}」 — 드러난 수는 ${tops.join("·")}가 가장 많다`); else if (tops.length > 1 && !tops.every(t => s.includes(t))) out.push(`「${mm[0]}」 — ${tops.join("와 ")}가 같은 수다`); }
    if (kind === "적") { const lows = Object.entries(KO).filter(([, x]) => (v[x] ?? 0) === mn).map(([k]) => k); if ((v[e] ?? 0) !== mn) out.push(`「${mm[0]}」 — 드러난 수는 ${lows.join("·")}가 가장 적다`); else if (lows.length > 1 && !lows.every(t => s.includes(t))) out.push(`「${mm[0]}」 — ${lows.join("와 ")}가 같은 수다`); }
    if (kind === "강") { const top = Object.entries(KO).sort((a, b) => (w[b[1]] ?? 0) - (w[a[1]] ?? 0))[0][0]; if (top !== mm[1]) out.push(`「${mm[0]}」 — 세기는 ${top}가 가장 강하다`); }
  }
  for (const mm of s.matchAll(new RegExp(`${EL_RE}(?:이|가) (?:하나도 )?없(?:어요|습니다|다|는)`, "g"))) if ((v[KO[mm[1]]] ?? 0) > 0) out.push(`「${mm[0]}」 — 드러난 ${mm[1]}는 ${v[KO[mm[1]]]}개`);
  return out;
}
/** K2 · C15: 출처가 몇 개 겹쳤는지 숫자로 말함(수 + 방향 · 체계 · 앱 · 출처 · 시선 · 곳 · 군데 + 모임 말). */
export const SOURCE_COUNT = /((두|세|네|다섯|여섯|2|3|4|5)\s?(가지\s)?(방향|체계|앱|출처|시선|렌즈|곳|군데|개(의)? (앱|출처|시선|체계))|(방향|체계|앱|출처|시선|렌즈) (두|세|네|다섯|여섯|2|3|4|5)\s?(개|가지|군데|곳))[^.?!]{0,40}(같은|모두|겹|도착|가리|모여|모이|한목소리|똑같)/;
/** K3 · C21: 연애에서 상대(배우자 별)를 읽는 십성이 성별과 맞지 않음 — 남성인데 관성(대운 · 세운 포함)으로, 여성인데 재성으로 끌림 · 인연을 말함. */
const ATTRACT = /(끌[리릴림려린]|인연이|만남이 (늘|오|생기|들어)|사람이 (나타|들어|다가))/;
/** D4 · C18: 비유 표지. */
export const METAPHOR = /(로 치면|비슷해요|비슷합니다|같아요|같습니다|같은 셈|셈이에요|떠올려 보세요)/g;
export const METAPHOR_MAX = 2;
/** D7 · C20. */
export const MAYBE_MAX = 12;
const MAYBE = /수 있(어요|습니다|을 거예요)/g;
/** S5-C3 답 2-4: 가족 말이 든 자미 궁 쉬운 이름(C6 family_member에서 뺀다). */
const PALACE_EASY = Object.values(PALACE_NAMES).map(p => p.easy).filter(e => /형제|부모|자녀|배우자/.test(e));
const FACT_SENT = /(친구들(이|은|도)|스스로(는)?|당신(이|은) 직접)[^.?!]{0,40}(골랐|고른|답했|답한|매겼|매긴|찍었|찍은|봤어요|봤습니다)/;
const SRC_WORDS = /(스스로|직접 답한|친구들|MBTI|[EI][NS][TF][JP]|명리|자미두수|사주)/g;

/** opts.guidance: 작가가 받은 지침 · 노트 원문 줄(textChecks.guidanceSources) — 있으면 C36(지침 되풀이, 후보)을 본다. */
export function checkBook(raw: string, m: PersonMaterial, plan: readonly ChapterPlan[], opts: { readonly guidance?: GuidanceSources } = {}): CheckResult {
  const chapters = parseManuscript(raw), flags: Flag[] = [];
  const echo = opts.guidance ? echoIndex(opts.guidance) : null;
  const add = (id: string, ch: number, p: number, text: string, detail: string) => flags.push({ id, chapter: ch, paragraph: p, text: text.slice(0, 160), detail });
  const cardById = new Map(m.cards.map(c => [c.id, c]));
  const timeKnown = m.time.precision !== "unknown";
  /** C22: 시기 상품(세운 해 카드 p5:year · 대운 해마다 카드 p5:y)인 책. */
  const periodBook = m.cards.some(c => c.key.startsWith("p5:year:") || c.key.startsWith("p5:y:"));
  const fc = firmContra(m);
  const scoreCard = m.cards.find(c => c.key === "compat:score");
  const coupleCompat = ["love", "marriage"].includes(String(scoreCard?.basis.category ?? "")) || /\((연인|부부)\)$/.test(String(scoreCard?.name ?? ""));
  // P2-A 답 5: 계산한 유형도 MBTI 장에 쓰이므로 「MBTI 없음」으로 보지 않는다(입력 → 계산 순).
  const facts: SafetyFacts = { birthTimeKnown: timeKnown, mbti: bookMbti(m.person).type, relationship: "unknown", children: "unknown", job: "none" };
  // C10 구조
  if (chapters.length !== plan.length) add("C10", 0, 0, "", `장 수 ${chapters.length} ≠ 계획 ${plan.length}`);
  plan.forEach((p, i) => { const c = chapters[i]; if (!c) return; if (c.n !== p.n || c.title !== p.title) add("C10", c.n, 0, c.title, `장 제목 · 번호가 계획(${p.n}. ${p.title})과 다름`); if (!c.paragraphs.length) add("C10", c.n, 0, "", "빈 장"); });
  if (!chapters[0]?.paragraphs.some(x => x.conclusion)) add("C10", 1, 0, "", "1장 [결론] 줄 없음");
  // S5-C: 궁합은 상대 스냅샷의 %도 입력이다(쌍 카드 「유나님 74% · 민재님 33%」) — 간지 · MBTI처럼 상대 쪽도 넣는다.
  const pctOf = (mm: PersonMaterial | undefined) => (mm?.measure ? FACET_IDS.flatMap(f => [mm.measure!.facets[f].self?.pct, mm.measure!.facets[f].others?.pct].filter((x): x is number => typeof x === "number")) : []);
  const pctSet = new Set<number>([...pctOf(m), ...pctOf(m.partner)]);
  const ganjiOk = new Set<string>([...m.cards.flatMap(c => [String(c.name), String(c.where)])].join(" ").match(new RegExp(GANJI_KO.join("|"), "g")) ?? []);
  for (const k of ["year", "month", "day", "hour"] as const) { const p = m.saju.pillars[k]; if (p) ganjiOk.add(GANJI_KO[GANJI_KO.findIndex((_, i) => "甲乙丙丁戊己庚辛壬癸"[i % 10] === p.stem && "子丑寅卯辰巳午未申酉戌亥"[i % 12] === p.branch)]); }
  const starsIn = new Set([...(m.ziwei?.stars ?? []), ...(m.partner?.ziwei?.stars ?? [])].map(s => STAR_NAMES[s.id].ko));
  // 궁합: 상대 원국 간지 · MBTI도 입력이다.
  if (m.partner) for (const k of ["year", "month", "day", "hour"] as const) { const p = m.partner.saju.pillars[k]; if (p) ganjiOk.add(GANJI_KO[GANJI_KO.findIndex((_, i) => "甲乙丙丁戊己庚辛壬癸"[i % 10] === p.stem && "子丑寅卯辰巳午未申酉戌亥"[i % 12] === p.branch)]); }
  const mbtiOk = new Set<string>([bookMbti(m.person).type, m.partner ? bookMbti(m.partner.person).type : null].filter((x): x is NonNullable<typeof x> => Boolean(x)));
  // S4-r3 답 2: 카드 그림 칸(image)에서 온 아이 그림은 자녀 전제가 아니다 — 그림 글과 8자 넘게 겹치면 C6 자녀 후보에서 뺀다.
  const imageTexts = m.cards.flatMap(c => (c.image ? [c.image.visual, c.image.metaphor] : [])).map(t => t.replace(/\s+/g, ""));
  const fromCardImage = (s: string) => { const x = s.replace(/\s+/g, ""); return imageTexts.some(t => { for (let i = 0; i + 8 <= t.length; i++) if (x.includes(t.slice(i, i + 8))) return true; return false; }); };
  const lensAt = (c: ChapterPlan) => (["measure", "myeongri", "ziwei", "mbti"].includes(c.id) ? c.id : null);
  const consultUse = new Map<string, Set<number>>(), allUse = new Map<string, Set<number>>();
  /** 판정 재사용(S3 답 D): 설명 장(1장 뺀 비컨설팅) 1곳 · 컨설팅 2곳까지. */
  const jExplain = new Map<string, Set<number>>();
  const poleSeen = new Map<string, { "+": Flag[]; "-": Flag[] }>();
  const sentencesSeen = new Map<string, number>();
  // R5(S4-r2 답): 한 절(### 아래) 안에서 같은 출처 이름표(「MBTI의 …」 「명리의 …」 「자미두수의 …」)는 두 번까지 — 원문 절 단위로 센다.
  {
    let ch = 0, sec = "", counts = new Map<string, number>();
    const flushSec = () => { for (const [label, n] of counts) if (n > 2) add("C12", ch, 0, sec.slice(0, 80), `한 절에 「${label}」 ${n}번`); counts = new Map(); };
    for (const line of readableText(raw).split("\n")) {
      const h = /^##\s+(\d+)\./.exec(line.trim()); if (h) { flushSec(); ch = Number(h[1]); sec = ""; continue; }
      if (/^###\s/.test(line.trim())) { flushSec(); sec = line.trim(); continue; }
      for (const mm of line.matchAll(/(MBTI|명리|자미두수)의 ([가-힣]+(?: [가-힣]+){0,2})/g)) { const label = `${mm[1]}의 ${mm[2].split(" ")[0]}`; counts.set(label, (counts.get(label) ?? 0) + 1); }
    }
    flushSec();
  }
  chapters.forEach((c, ci) => {
    const p = plan[ci];
    // S4 답 1: 그 장 판정에 딸린 카드(sides.cards)는 이름 · 근거로 불러도 된다(C2 허용). 카드 사용 횟수(C11)는 그 장에 준 카드 부분(내용)을 인용할 때만 센다.
    // S5-C3 답 2-3: brief 부분(해 장에 붙인 그 해의 대운 카드 — 이름 · 근거만)은 불러도 되지만 카드 사용 횟수에는 세지 않는다(판정 카드와 같은 기준).
    const parts = new Set(p?.parts.filter(x => !x.brief).map(x => x.ref) ?? []), briefs = (p?.parts ?? []).filter(x => x.brief).map(x => x.ref);
    const jCards = new Set((p?.judgements ?? []).flatMap(id => m.judgements.find(j => j.id === id)?.lenses.flatMap(l => l.cards) ?? []));
    const allowed = new Set([...parts, ...briefs, ...jCards, ...(p?.judgements ?? [])]);
    const lens = p ? lensAt(p) : null;
    c.paragraphs.forEach((para, pi) => {
      const where = (id: string, d: string) => add(id, c.n, pi + 1, para.text, d);
      for (const id of [...para.cards, ...para.judgements]) if (!allowed.has(id)) where("C2", `이 장에 없는 id ${id}`);
      // 1장 한 줄(결론)은 카드 사용 횟수에 세지 않는다(판정과 같은 기준 — S3 답 D).
      if (p?.id !== "summary") for (const id of para.cards.filter(x => parts.has(x))) { const base = id.split(".")[0]; (allUse.get(base) ?? allUse.set(base, new Set()).get(base)!).add(c.n); if (p?.id.startsWith("consult-")) (consultUse.get(base) ?? consultUse.set(base, new Set()).get(base)!).add(c.n); }
      if (p && p.id !== "summary" && !p.id.startsWith("consult-")) for (const id of para.judgements) (jExplain.get(id) ?? jExplain.set(id, new Set()).get(id)!).add(c.n);
      if (lens) {
        const want = lens === "measure" ? ["measureSelf", "measureOthers"] : [lens];
        for (const id of para.cards) { const card = cardById.get(id.split(".")[0]); if (card && !want.includes(card.lens)) where("C3", `${lens} 장에서 ${card.lens} 카드 ${id}`); }
        const mm = para.text.match(LENS_WORDS[lens]); if (mm) where("C3", `${lens} 장에서 다른 시선 말 「${mm[0]}」`);
      }
      // C4 · C5: 인용한 카드 시선의 판정 극과 반대 말(갈림 판정을 인용한 문단은 뺀다).
      const citesSplit = para.judgements.some(j => m.judgements.find(x => x.id === j)?.kind === "split" || m.judgements.find(x => x.id === j)?.kind === "gap");
      if (!citesSplit) for (const id of para.cards) {
        const card = cardById.get(id.split(".")[0]); if (!card) continue;
        for (const j of m.judgements) {
          const lr = j.lenses.find(l => l.lens === card.lens); const words = POLE_WORDS[j.axis];
          if (!lr || !words) continue;
          const opp = lr.pole === "+" ? "-" : "+";
          if (words[opp].test(para.text)) where("C4", `${j.axisName}: ${card.lens} 판정은 「${j.poleText[lr.pole === "+" ? "+" : "-"]}」인데 반대 말`);
          for (const pole of ["+", "-"] as const) if (words[pole].test(para.text)) { const k = `${card.lens}:${j.axis}`; const e = poleSeen.get(k) ?? { "+": [], "-": [] }; e[pole].push({ id: "C5", chapter: c.n, paragraph: pi + 1, text: para.text.slice(0, 160), detail: k }); poleSeen.set(k, e); }
        }
      }
      for (const s of splitSentences(para.text)) {
        const v = sentenceViolation(s, facts), vs = String(v ?? "");
        // S5-C 답 3: 「(가정)」 장(아이가 생긴다면 · 함께 산다면) 안 자녀 · 연인 문장, 연인 · 부부 궁합 안 「연인이」는 그 범위에서 맞는 말이다.
        const hypo = Boolean(p && (/\(가정\)/.test(p.title) || p.id === "consult-child" || p.id === "consult-together"));
        const scoped = (vs.startsWith("fact_children") && (fromCardImage(s) || hypo)) || (vs.startsWith("fact_partner") && (hypo || coupleCompat));
        // S5-C2 답 3-2: 「해 볼 것은 하나예요」(v5 작가 지시 말 목록)는 유료 달 · 해 장의 자연스러운 말이다 — 그 구절만으로 걸리면 뺀다.
        const tryOnly = vs === "internal_term" && !INTERNAL.test(s.replace(/해 볼 (것|일)은 (하나|한 가지)/g, ""));
        // S5-C3 답 2-4: 자미 궁 쉬운 이름(「형제와 곁의 동료」 · 「부모와 윗사람」)은 가족이 있다는 전제가 아니다.
        const palaceName = vs === "family_member" && PALACE_EASY.some(e => s.includes(e)) && !sentenceViolation(PALACE_EASY.reduce((a, e) => a.replaceAll(e, "그 칸"), s), facts);
        const noQuote = s.replace(/["“][^"”]*["”]|'[^']*'|‘[^’]*’/g, "");
        // P2-D 답 1장 2: 따옴표 안 별명 · 호칭(「연락처에 '등산 모임 언니' 같은 이름」)은 가족 말 검사 대상이 아니다 — 따옴표를 뺀 문장에 가족 말이 없으면 뺀다.
        const quotedName = vs === "family_member" && !String(sentenceViolation(noQuote, facts) ?? "").startsWith("family_member");
        if (v && !scoped && !tryOnly && !palaceName && !quotedName) where("C6", `${v}: ${s}`);
        // P2-D 답 1장 1 · C37(후보): 지문의 1인칭(책은 2인칭 「당신」). 장 제목(「나를 지키는 사랑」 — 상품 이름)은 뺀다.
        for (const t of firstPersonHits(s, plan.map(x => x.title))) where("C37", `1인칭 「${t}」(따옴표 밖 — 「당신」으로): ${s}`);
        for (const t of noQuote.match(THIRD_PERSON) ?? []) where("C26", `3인칭 「${t}」(당신 · 상대 이름으로): ${s}`);
        // P3-8 · C38(후보): 지지 한 글자 + 「자리」(「술 자리 명궁」 — 술자리로 읽힘). 따옴표 안 대사는 뺀다.
        for (const t of noQuote.match(BRANCH_SEAT) ?? []) where("C38", `지지 + 자리 「${t}」(궁은 「술궁」 꼴로): ${s}`);
        // P-4a · C39(후보, P3-8 답 2장): 측정 41~59를 「가운데」로 — 독자에게는 「균형」. 따옴표 안 대사는 뺀다.
        for (const t of midWordHits(noQuote)) where("C39", `측정 「가운데」 「${t}」(「균형」으로): ${s}`);
        { const sw = SCORE_WORD.exec(s); if (sw) where("C27", `점수 말 「${sw[0]}」: ${s}`); }
        for (const h of exposureHits(s)) where("C6", `등급 말 ${h.text}: ${s}`);
        const pi2 = s.match(PAID_INTERNAL); if (pi2) where("C6", `내부 말 「${pi2[0]}」: ${s}`);
        const life = s.match(PAID_LIFE); if (life) where("C6", `입력에 없는 생활 · 지침 말투 「${life[0]}」: ${s}`);
        for (const e of elementClaims(s, m.saju)) where("C14", `${e}: ${s}`);
        // S5-C2 답 3-2: 시기 책의 고정 문구(S5-A 답 2 — 「두 체계가 같은 곳을 가리키는 해」 · 「두 체계가 이 영역을 함께 가리킨다」)는 출처 수 말이 아니다.
        const sc = (periodBook ? s.replace(/두 체계가 [^.?!]{0,24}?(같은 곳을 가리키는 해|함께 가리)/g, "") : s).match(SOURCE_COUNT); if (sc) where("C15", `출처 수를 숫자로 「${sc[0].slice(0, 30)}」: ${s}`);
        for (const nm of [m.person.callName, m.partner?.person.callName].filter((x): x is string => Boolean(x))) if (new RegExp(`${nm}(?!님)`).test(s.replace(/["“][^"”]*["”]/g, ""))) where("C19", `「${nm}님」이 아닌 호칭: ${s}`);
        if (FACT_SENT.test(s) && /수 있/.test(s)) where("C20", `데이터 사실 문장에 「수 있어요」: ${s}`);
        if (ATTRACT.test(s)) {
          const male = m.person.gender === "MALE", wrong = male ? /(관성|편관|정관)/ : /(재성|편재|정재)/;
          const dayunWrong = /(대운|세운)/.test(s) && m.cards.some(c => c.key.startsWith("dayun:") && (male ? /^(偏官|正官)$/ : /^(偏財|正財)$/).test(String(c.basis.tenGod)));
          if (wrong.test(s) || dayunWrong) where("C21", `${male ? "남성인데 관성" : "여성인데 재성"}으로 상대 · 끌림을 말함: ${s}`);
        }
        if (DELEGATE.test(s)) where("C30", `해석을 독자에게 넘기는 말 「${s.match(DELEGATE)![0]}」: ${s}`);
        if (REL_VALUE.test(s) && !REL_NEGATED.test(s)) where("C32", `합 · 충을 좋다 · 나쁘다로 · 성격 근거로 「${s.match(REL_VALUE)![0]}」: ${s}`);
        if (periodBook && /확실/.test(s.replace(C22_OK, ""))) where("C22", `시기 책에서 「확실」(「두 체계가 같은 곳을 가리키는 해」로): ${s}`);
        for (const e of ganjiJosaErrors(s)) where("C24", `간지 조사 「${e}」: ${s}`);
        for (const e of adnominalJosaErrors(s)) where("C24", `관형형 조사 「${e}」: ${s}`);
        { const h = contraHit(s, fc); if (h) where("C25", `확실한 결(${h.fc.topic}: ${h.fc.firm})의 반대 극 「${h.word}」: ${s}`); }
        for (const t of timeWordHits(s)) where("C6", `F3 ${t}: ${s}`);
        const b = brokenSentence(s); if (b) where("C9", `${b.kind}: ${s}`);
        if (fragmentSentence(s)) where("C9", `조각 문장: ${s}`);
        if (s.length >= 20) { const k = s.replace(/\s+/g, ""); sentencesSeen.set(k, (sentencesSeen.get(k) ?? 0) + 1); if (sentencesSeen.get(k) === 2) where("C11", `같은 문장 되풀이: ${s}`); }
        for (const pct of [...s.matchAll(/(\d{1,3})%/g)].map(x => Number(x[1]))) if (!pctSet.has(pct)) where("C8", `스냅샷에 없는 % ${pct}: ${s}`);
        for (const g of s.match(new RegExp(`(${GANJI_KO.join("|")})(일주|대운|년|월|일|시)`, "g")) ?? []) if (!ganjiOk.has(g.slice(0, 2))) where("C8", `원국 · 대운에 없는 간지 ${g}: ${s}`);
        for (const star of MAJOR_STARS.map(x => STAR_NAMES[x].ko)) if (new RegExp(`${star}(성|별|이|가|은|는|의)`).test(s) && !starsIn.has(star)) where("C8", `명반에 없는 별 ${star}: ${s}`);
        for (const t of s.match(/\b[EI][NS][TF][JP]\b/g) ?? []) if (!mbtiOk.has(t)) where("C8", `다른 MBTI ${t}: ${s}`);
        if (!timeKnown && /(자미|명반|명궁|주성|시주|태어난 시(각|간)의 기둥)/.test(s)) where("C7", `시간 모름인데: ${s}`);
      }
    });
  });
  for (const c of chapters) { const n = c.paragraphs.reduce((a, p) => a + (p.text.match(METAPHOR)?.length ?? 0), 0); if (n > METAPHOR_MAX) add("C18", c.n, 0, "", `비유 표지 ${n}개(장마다 ${METAPHOR_MAX}개까지)`); }
  { const n = chapters.reduce((a, c) => a + c.paragraphs.reduce((b, p) => b + (p.text.match(MAYBE)?.length ?? 0), 0), 0); if (n > MAYBE_MAX) add("C20", 0, 0, "", `「수 있어요」 책 전체 ${n}번(${MAYBE_MAX}번까지)`); }
  // S5-C 답 5: C1은 절 단위 — 절(### 아래, 장 첫머리 포함)에 근거 표시가 하나도 없으면 후보 하나.
  { let ch = 0, sec = "", text = "", cited = false;
    const flush = () => { if (ch && text.trim() && !cited) add("C1", ch, 0, sec.slice(0, 80), `절에 근거 표시 없음${sec ? `: ${sec}` : ""}`); text = ""; cited = false; };
    for (const line of raw.split("\n")) {
      const t = line.trim(), h = /^##\s+(\d+)\./.exec(t);
      if (h) { flush(); ch = Number(h[1]); sec = ""; continue; }
      if (/^###\s/.test(t)) { flush(); sec = t; continue; }
      if (t) { text += ` ${t}`; if (/\[[cj]:/.test(t)) cited = true; }
    }
    flush(); }
  // H2 · C29(후보): 달 · 해 장(month-* · year-*) 사이 같은 구절 8자 이상. H5 · C31(후보): 근거 없는 생활 팁이 책 전체 GENERIC_TIP_MAX 넘게.
  { const units = chapters.filter((_, i) => /^(month|year)-/.test(plan[i]?.id ?? "")).map(c => ({ n: c.n, text: c.paragraphs.map(x => x.text).join(" ") }));
    for (const r of samePhrases(units)) add("C29", r.a, 0, "", `달 · 해 사이 같은 구절 「${r.phrase}」(${r.a} · ${r.b}장)`);
    const tips = units.flatMap(u => splitSentences(u.text).filter(x => GENERIC_TIP.test(x) && !BASIS_WORD.test(x)).map(x => ({ n: u.n, s: x })));
    if (tips.length > GENERIC_TIP_MAX) for (const t of tips) add("C31", t.n, 0, t.s, `근거 없는 생활 팁 ${tips.length}개(책 전체 ${GENERIC_TIP_MAX}개까지): ${t.s}`);
    // S5-C3 답 0장 · 2-5 · C34(후보): 해 볼 것 절이 같은 장의 근거에 이어지지 않음(절 전체 · 같은 장 근거 말까지 본다).
    const secs = raw.split(/\n(?=## \d+\. )/);
    for (const u of units) { const r = secs.find(s => s.startsWith(`## ${u.n}. `)); if (r && tryLinked(r) === false) add("C34", u.n, 0, "", "해 볼 것이 이 장의 근거(원국 관계 · 영역 · 측정 결 · 십성)에 이어지지 않음"); }
    // S5-E 답 1장 4 · C35(후보): 달 장은 본문 소제목 하나 + 해 볼 것 — 본문 소제목이 없는 달 장.
    chapters.forEach((c, i) => { if (!/^month-/.test(plan[i]?.id ?? "")) return; const r = secs.find(s => s.startsWith(`## ${c.n}. `)); if (r && monthWithoutBodyHeading(r)) add("C35", c.n, 0, "", "달 장에 본문 소제목이 없음(해 볼 것 소제목만)"); }); }
  // S5-E 답 N1 · C36(후보): 지침 · 노트 원문과 ECHO_MIN자(띄어쓰기 · 문장부호 빼고) 이상 같은 구절.
  if (echo) for (const c of chapters) c.paragraphs.forEach((p, pi) => { for (const ph of guidanceEcho(p.text, echo)) add("C36", c.n, pi + 1, p.text, `지침 · 노트 원문 되풀이 「${ph}」`); });
  // S5-C3 답 1장 · 2-2 · C33(후보): 책 전체 횟수 상한.
  { const n = limitCounts(raw); for (const p of LIMIT_PATTERNS) if (n[p.name] > p.max) add("C33", 0, 0, "", `「${p.name}」 책 전체 ${n[p.name]}번(${p.max}번까지)`); }
  // G4 · C28: 소제목에 판정 이름 · 번호.
  for (const line of raw.split("\n")) { const t = line.trim(); if (/^###\s/.test(t) && JUDGE_HEADING.test(t)) add("C28", 0, 0, t, `판정 이름 · 번호 소제목: ${t}`); }
  // P-4b · C39(후보, P-4a 답 2장 a): 소제목(###)의 측정 「가운데」도 — 본문 문장과 같은 셈(midWordHits), 근거 표시 · 따옴표 안은 뺀다.
  { let ch = 0;
    for (const line of raw.split("\n")) {
      const t = line.trim(), h = /^##\s+(\d+)\./.exec(t); if (h) { ch = Number(h[1]); continue; }
      if (!/^###\s/.test(t)) continue;
      const head = t.replace(/^###\s+/, "").replace(CITE_ANY, "").replace(/["“][^"”]*["”]|'[^']*'|‘[^’]*’/g, "").trim();
      for (const x of midWordHits(head)) add("C39", ch, 0, t, `소제목 측정 「가운데」 「${x}」(「균형」으로): ${head}`);
    } }
  // F4 · C23(문체, 후보만): 같은 대사 · 여는 장면 문구 · 비유 명사 · 여는 틀 되풀이.
  // P2-C2 답 Q2: 역할이 정해진 궁합 유형(부모-자녀 · 상사-팀원)은 「한쪽은 / 다른 쪽은」 2번까지.
  const compatCategory = m.cards.find(c => c.key === "compat:score")?.basis.category;
  const roleFixed = compatCategory === "parentChild" || compatCategory === "managerReport";
  for (const r of repeats(readableText(raw), roleFixed ? { oneSideMax: ONE_SIDE_ROLE_MAX } : {})) add("C23", r.chapters[0] ?? 0, 0, "", `${r.kind}: ${r.detail}(${r.chapters.join(" · ")}장)`);
  // D1 · C16: 같은 판정의 「숫자 + 출처 둘 이상」 문단이 두 장 이상에 있으면.
  { const ids = new Set(plan.flatMap(p => p.judgements)), shown = m.judgements.filter(j => ids.has(j.id));
    const cardName = (id: string) => { const c = m.cards.find(x => x.id === id); return c ? { name: c.name, lens: c.lens } : undefined; };
    for (const j of shown) {
      const match = judgementMatcher(j, shown, cardName), chs = new Set<number>();
      for (const c of chapters) for (const p of c.paragraphs) { const srcs = new Set(p.text.match(SRC_WORDS) ?? []); if (/\d+%/.test(p.text) && srcs.size >= 2 && (p.judgements.includes(j.id) || match(p.text))) chs.add(c.n); }
      if (chs.size > 1) add("C16", [...chs][0], 0, j.id, `판정 ${j.id}(${j.axisName})의 숫자 + 출처 나열이 ${[...chs].join(" · ")}장에(교차 장 한 번만)`);
    } }
  // D2 · C17: 컨설팅 장 절(###) 하나에 판정 둘 이상(근거 표시 · 「주제 이름 + 조사」로 센다).
  { let ch = 0, sec = "", seen = new Set<string>();
    const consultN = new Set(plan.filter(p => p.id.startsWith("consult-")).map(p => p.n)), ids = new Set(plan.flatMap(p => p.judgements));
    const shown = m.judgements.filter(j => ids.has(j.id));
    const flushSec = () => { if (consultN.has(ch) && seen.size > 1) add("C17", ch, 0, sec.slice(0, 60), `한 절에 판정 ${seen.size}개(${[...seen].join(" · ")})`); seen = new Set(); };
    for (const line of raw.split("\n")) {
      const h = /^##\s+(\d+)\./.exec(line.trim()); if (h) { flushSec(); ch = Number(h[1]); sec = ""; continue; }
      if (/^###\s/.test(line.trim())) { flushSec(); sec = line.trim(); continue; }
      if (!consultN.has(ch)) continue;
      for (const mk of line.match(CITE_ANY) ?? []) for (const id of citeIds(mk).judgements) if (ids.has(id)) seen.add(shown.find(j => j.id === id)?.axisName ?? id);
      const text = line.replace(CITE_ANY, "");
      for (const j of shown) if (new RegExp(`(^|[^가-힣])${j.axisName}(은|는|도|이|가)\\s`).test(text)) seen.add(j.axisName);
    }
    flushSec(); }
  for (const [k, e] of poleSeen) if (e["+"].length && e["-"].length) add("C5", e["+"][0].chapter, e["+"][0].paragraph, e["+"][0].text, `${k} 양쪽 말이 다 나옴(${e["-"][0].chapter}장 ${e["-"][0].paragraph}문단과)`);
  // P-4b(P-4a 답 1장 2): 카드가 놓인 컨설팅 장 가운데 카드 한도를 푼 장(계획 cardMax)이 있으면 컨설팅 3곳 · 책 4곳 — 계획과 같은 셈(edit.cardConsultLimit).
  const cardMaxOf = (id: string) => cardConsultLimit([...(consultUse.get(id) ?? [])].map(n => plan.find(p => p.n === n) ?? {}));
  for (const [id, s] of consultUse) { const max = cardMaxOf(id); if (s.size > max) add("C11", [...s][0], 0, id, `카드 ${id} 컨설팅 ${s.size}곳${max > 2 ? `(상한 ${max})` : ""}`); }
  for (const [id, s] of allUse) { const max = cardMaxOf(id) + 1; if (s.size > max) add("C11", [...s][0], 0, id, `카드 ${id} 책 ${s.size}곳${max > 3 ? `(상한 ${max})` : ""}`); }
  for (const [id, s] of jExplain) if (s.size > 1) add("C11", [...s][0], 0, id, `판정 ${id} 설명 ${s.size}곳`);
  // P-4a(P3-8 답 1장 2): 판정이 닿은 컨설팅 장 가운데 G1을 푼 장(계획 g1Max)이 있으면 상한 3 — 계획과 같은 셈(edit.judgementConsultLimit).
  for (const u of judgementUse(chapters, m, plan)) { const cs = u.chapters.filter(x => x.consult), max = judgementConsultLimit(cs.map(x => plan.find(p => p.n === x.n) ?? {})); if (cs.length > max) add("C11", cs[0].n, 0, u.id, `판정 ${u.id}(${u.topic}) 컨설팅 ${cs.length}곳${max > 2 ? `(상한 ${max})` : ""} — ${cs.map(x => `${x.n}장 ${x.by.join(" · ")}`).join(" / ")}`); }
  for (const r of rhetoricalByChapter(chapters)) if (r.count > RHETORICAL_MAX) add("C13", r.n, 0, "", `되묻는 문장 ${r.count}개(장마다 ${RHETORICAL_MAX}개까지)`);
  if (!timeKnown && plan.some(p => p.id === "ziwei")) add("C7", 0, 0, "", "시간 모름인데 자미 장이 계획에 있음");
  const byId: Record<string, number> = {};
  for (const f of flags) byId[f.id] = (byId[f.id] ?? 0) + 1;
  const style = { chars: chapters.map(c => ({ n: c.n, chars: c.paragraphs.reduce((a, x) => a + x.text.length, 0), paragraphs: c.paragraphs.length })), total: chapters.reduce((a, c) => a + c.paragraphs.reduce((b, x) => b + x.text.length, 0), 0) };
  return { blocking: flags.length, hard: flags.filter(f => BLOCKING_IDS.includes(f.id)).length, byId, flags, style };
}

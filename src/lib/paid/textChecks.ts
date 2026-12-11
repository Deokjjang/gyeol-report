/**
 * S5-B 답 F1 · F2 · F3 · F4 글 검사 도구(호출 0). check.ts(원고)와 run.ts · 판독본(작가 입력)이 같이 쓴다.
 * - C24 간지 + 조사(F1): 간지 이름(갑자~계해) · 「천간/지지 X」 뒤 조사가 받침과 맞는지.
 * - C25 확실한 결 반대(F2): 확실한 결(일치 · 출처 묶음 2 이상)의 반대 극 핵심어(judgeWords)가 나온 문장.
 * - F3 상대 시간 · 시각 · 내부 말: 「기준일」 · 「약 N개월 뒤/후」 · 본문 HH:MM.
 * - C23 되풀이(F4): (가) 같은 대사 · 같은 여는 장면 문구가 두 장 이상 (나) 같은 비유 명사가 책 전체 2번 넘게 (다) 「~사람이/장면이/일이 있어요」로 여는 틀이 3번 넘게.
 */
import type { PersonMaterial } from "./assemble";
import { JUDGE_WORDS } from "./judgeWords";
import { josa, type JosaPair } from "./josa";
import { FACET_TEXT, WORDS } from "./measure/snapshot";

// ── C24 ─────────────────────────────────────────────
const STEMS = "갑을병정무기경신임계", BRANCHES = "자축인묘진사오미신유술해";
export const GANJI_HANGUL: readonly string[] = Array.from({ length: 60 }, (_, i) => STEMS[i % 10] + BRANCHES[i % 12]);
const JOSA_PAIR: Readonly<Record<string, JosaPair>> = { 은: "은/는", 는: "은/는", 이: "이/가", 가: "이/가", 을: "을/를", 를: "을/를", 과: "과/와", 와: "과/와" };
const GANJI_JOSA = new RegExp(`(?<![가-힣])(${GANJI_HANGUL.join("|")})((?:\\([^()]{1,12}\\))?)(은|는|이|가|을|를|과|와)(?![가-힣])`, "g");
/**
 * P2-C2 답 Q4(2026-12-03): 앞말이 정하는 글자만 본다 — 「~간」(천간 · 일간 · 월간 · 연간 · 시간)과 「지지 본기」 뒤는 천간 글자, 「~지」(지지 · 일지 · 월지 · 연지 · 시지) 뒤는 지지 글자.
 * 전에는 천간 · 지지를 가리지 않아 「두 사람의 일간 사이」의 「사이」를 지지 사(巳) + 「이」로 읽었다(c4 K1nm × P1 B 2장).
 */
const STEM_JOSA = new RegExp(`(천간|지지 본기|일간|월간|연간|시간) ([${STEMS}])((?:\\([^()]{1,12}\\))?)(은|는|이|가|을|를|과|와)(?![가-힣])`, "g");
const BRANCH_JOSA = new RegExp(`(지지|일지|월지|연지|시지) ([${BRANCHES}])((?:\\([^()]{1,12}\\))?)(은|는|이|가|을|를|과|와)(?![가-힣])`, "g");
/** 틀린 조사 목록(「천간 정는 → 천간 정은」). */
export function ganjiJosaErrors(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(GANJI_JOSA)) { const want = josa(m[1], JOSA_PAIR[m[3]]); if (want !== m[3]) out.push(`${m[0]} → ${m[1]}${m[2]}${want}`); }
  for (const re of [STEM_JOSA, BRANCH_JOSA]) for (const m of text.matchAll(re)) { const want = josa(m[2], JOSA_PAIR[m[4]]); if (want !== m[4]) out.push(`${m[0]} → ${m[1]} ${m[2]}${m[3]}${want}`); }
  return out;
}

/**
 * S5-E 답 N2 · C24 꼴 하나 더: 관형형(~ㄴ · ~는 · ~한 · ~인)으로 끝난 낱말 바로 뒤 「이에요 · 이 두 번 · 과 · 이」(「카리스마 있는이에요」「솔직한과」).
 * 원고에서 같은 꼴로 은 · 을 · 도 · 만(「배려 깊은은」「카리스마 있는을」)도 나와 같이 본다.
 * 낱말은 측정 단어 40개(모두 관형형)와 「있는 · 없는 · 적인 · 많은 · 좋은 · 깊은 · 빠른」으로 끝나는 말만 — 「본인이」「확인이」 같은 명사는 보지 않는다.
 * 「」로 감싼 낱말(「솔직한」과)은 걸리지 않는다.
 */
const ADN_WORDS = [...new Set([...WORDS, "있는", "없는", "적인", "많은", "좋은", "깊은", "빠른"])].sort((a, b) => b.length - a.length);
const ADN_JOSA = new RegExp(`(${ADN_WORDS.join("|")})(이에요|이었|이라|이 (?:한|두|세|네) 번|이|과|은|을|도|만)(?![가-힣])`, "g");
export function adnominalJosaErrors(text: string): string[] {
  return [...text.matchAll(ADN_JOSA)].filter(m => m.index === 0 || !/[가-힣]/.test(text[m.index! - 1]) || /(있는|없는|적인|많은|좋은|깊은|빠른)$/.test(m[1])).map(m => `${m[0]} → 「${m[1]}」${m[2]}`);
}

// ── 1인칭(P2-C 답 1장 · P2-C2 답 1장 2) ─────────────────
/** 책은 2인칭이다. 측정 글감 · 작가 입력의 「나 · 내 · 나를 · 나도 …」(따옴표 안 남의 말은 뺀다). 「화가 나도」 · 「힘이 나는」처럼 「나다」인 꼴은 빼고 본다. */
const FIRST_PERSON = /(^|[\s,.(「'"])(나|내|나를|나에게|나한테|내가|내게|나의|나와|나는|나도|나만|내겐|나보다|나까지)(?=[\s,.!?」)'"]|$)/;
const NADA = /(화가 나도|맛이 나는|기운이 나는|힘이 나는|생각이 나는|티가 나는|티 나는|소리가 나는|끝이 나는|결론이 나는|나는 게|나는 걸)/;
export const hasFirstPerson = (text: string): boolean => { const s = text.replace(/"[^"]*"|'[^']*'|“[^”]*”/g, ""); return FIRST_PERSON.test(s) && !NADA.test(s); };

// ── 1인칭 → 2인칭 · C37(P2-D 답 1장 1, 2026-12-03) ─────────
/**
 * 작가에게 가는 모든 글 재료(카드 · 뱅크 · DB · 판정 규칙 글 · 장 notes)의 따옴표 밖 1인칭을 2인칭(「당신」, 궁합 상대 카드는 「○○님」)으로 바꾼다.
 * 상품 이름 · 이름표(시선 이름 · 「나만 아는 나」 · 판정 종류 · 측정 면 양끝 이름)와 따옴표 안 대사는 그대로 둔다.
 * 「나다」 꼴(「화가 나도」 · 「힘이 나는」 · 「밖에 나와 있을」)과 「내다」 보조 꼴(「시간을 내 보세요」)은 1인칭이 아니라 그대로 둔다.
 */
export const FP_KEEP: readonly string[] = ["내가 본 나", "남이 본 나", "나만 아는 나", "나와 남 차이", FACET_TEXT.selfdp.low, FACET_TEXT.selfdp.high];
const FP_QUOTED = /"[^"]*"|'[^']*'|“[^”]*”|‘[^’]*’/g;
/** 「」는 우리말 따옴표(대사 · 해 볼 말) — 원고 C37 · 카드 글에서는 안을 그대로 둔다. 장 notes의 「피할 문장: 「…」」처럼 글감 문장을 옮겨 둔 곳은 angle=false로 안까지 바꾼다(작가가 본 카드 글과 같은 꼴). */
const FP_ANGLE = /「[^」]*」/g;
const FP_WORD = /(^|[\s,.(「·])(내가|내게|내겐|나를|나에게|나한테|나의|나와|나는|나도|나만|나보다|나까지|내|나)(?=[\s,.!?」)·]|$)/g;
/** 받침 있는 호칭(당신 · ○○님) 뒤 조사. */
const FP_TO: Readonly<Record<string, string>> = { 내가: "이", 내게: "에게", 내겐: "에겐", 나를: "을", 나에게: "에게", 나한테: "에게", 나의: "의", 나와: "과", 나는: "은", 나도: "도", 나만: "만", 나보다: "보다", 나까지: "까지", 내: "의", 나: "" };
/** 「X이/가 나는 · 나도 · 나」 = 나다(화가 나도 · 힘이 나는), 「티 나는」. */
const NADA_BEFORE = /((?:[가-힣]+(?:이|가))|티|빛|탈|흠|샘)\s$/;
/** 「밖에 나와 있다」 = 나오다. */
const NAWA_AFTER = /^\s(?:있|앉|서(?!로)|보[고면니며세]|살|놀|걷|쉬)/;
const NAWA_BEFORE = /(?:밖에|밖으로|바깥에|바깥으로|데|곳에|자리에|앞에|앞으로)\s$/;
/** 「시간을 내 보세요 · 힘을 내 주세요」 = 내다. */
const NAE_AFTER = /^\s(?:보(?:세|기|고(?!서)|면|는|아|았|려|며|자)|봐|볼(?=\s)|본(?=\s)|봤|주(?:세|기|고|면|는|었|며|자)|줘|준(?=\s)|줄(?=\s)|줬|놓|놔|둬|두(?:세|고|면|었|는|며)|버리|버려|버린|(?:서|면|야)(?=[\s,.]))/;
/** 홀로 선 「나」는 이 말 앞에서만 1인칭으로 본다(「나 자신」 · 「나 혼자」). */
const NA_ALONE_AFTER = /^\s(?:자신|혼자|홀로|같은|같이|대로|빼고|말고|부터|역시)/;
type FpHit = { readonly at: number; readonly lead: string; readonly token: string };
function fpHits(text: string, keep: readonly string[] = [], angle = true): { masked: string; hits: FpHit[]; restore: (s: string) => string } {
  const saved: string[] = [];
  const put = (m: string) => { saved.push(m); return `\u0001${saved.length - 1}\u0002`; };
  let masked = text.replace(FP_QUOTED, put);
  if (angle) masked = masked.replace(FP_ANGLE, put);
  for (const k of [...FP_KEEP, ...keep].filter(Boolean).sort((a, b) => b.length - a.length)) masked = masked.split(k).join(put(k));
  const hits: FpHit[] = [];
  for (const m of masked.matchAll(FP_WORD)) {
    const token = m[2], start = m.index! + m[1].length, before = masked.slice(0, start), after = masked.slice(start + token.length);
    if ((token === "나는" || token === "나도" || token === "나") && NADA_BEFORE.test(before)) continue;
    if (token === "나와" && (NAWA_AFTER.test(after) || NAWA_BEFORE.test(before))) continue;
    if (token === "내" && NAE_AFTER.test(after)) continue;
    if (token === "나" && !NA_ALONE_AFTER.test(after) && !(m[1] === "(" && after.startsWith(")"))) continue;   // 「일간(나)」는 바꾼다
    hits.push({ at: start, lead: m[1], token });
  }
  const restore = (s: string) => s.replace(/\u0001(\d+)\u0002/g, (_m, i: string) => saved[Number(i)]);
  return { masked, hits, restore };
}
/** 따옴표 밖 1인칭 → who(「당신」 · 「민재님」 — 받침 있는 호칭). angle=false면 「」 안도 바꾼다(장 notes). */
export function firstToSecond(text: string, who = "당신", angle = true): string {
  if (!text) return text;
  const { masked, hits, restore } = fpHits(text, [], angle);
  if (!hits.length) return text;
  let out = "", last = 0;
  for (const h of hits) { out += masked.slice(last, h.at) + who + FP_TO[h.token]; last = h.at + h.token.length; }
  return restore(out + masked.slice(last));
}
/** C37: 원고 지문(따옴표 밖)의 「내 · 내가 · 나를 · 나에게」(keep: 장 제목 등 더 둘 이름). */
export const C37_TOKENS: ReadonlySet<string> = new Set(["내", "내가", "나를", "나에게"]);
export const firstPersonHits = (text: string, keep: readonly string[] = []): string[] => fpHits(text, keep).hits.filter(h => C37_TOKENS.has(h.token)).map(h => h.token);

/**
 * C38(후보, P3-8 · P3-7c 답 2장 c): 지지 한 글자 + 「자리」(「술 자리 명궁의 천동」 — 戌을 한글로 풀어 「술자리」로 읽힘).
 * 띄어 쓴 꼴만 본다(붙여 쓴 「술자리 · 묘자리」는 그 낱말 뜻의 장면일 수 있다). 앞이 한글이면(「회사 자리」) 지지가 아니다.
 */
export const BRANCH_SEAT = /(?<![가-힣])[자축인묘진사오미신유술해] 자리/g;
/**
 * C39 · P3-8 답 2장(덕짱 12-04, 후보만): 측정 41~59를 「가운데」로 쓴 곳 — 독자에게는 「균형」(「감정은 53%로 양쪽이 균형을 이뤄요」, 무료 21.13과 같은 말).
 * 측정 뜻만 잡는다: 앞 14자 안에 「숫자%」가 있거나 뒤가 측정 꼬리(예요 · 이고 · 라서 · 에 찍혀 · 근처 · 값 · 쯤 · 괄호 · 쉼표 · 끝)인 「가운데」.
 * 여럿 중(「~ 가운데 가장 · 하나 · 어느」「가운데는 여러」) · 「한가운데」 · 「가운데서」 · 「가운데 글자」는 아니다(저장된 31권 + r6 + 7c 원고의 「가운데」 76곳으로 맞춤).
 */
const MID_AMONG = /^(\s?(가장|하나|글자|어딘가|어느|무엇|몇)|서\s|는\s)/;
const MID_TAIL = /^(예요|이에요|입니다|이고|고\s|라(서|고|,|\s)|인데|이라|쯤|\s?근처|\s?값|에 (찍|걸|놓|있)|\(|,|\.|$)/;
export function midWordHits(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/가운데/g)) {
    const i = m.index ?? 0, before = text.slice(Math.max(0, i - 14), i), after = text.slice(i + 3);
    if (before.endsWith("한") || MID_AMONG.test(after)) continue;
    if (/\d+%/.test(before) || MID_TAIL.test(after)) out.push(text.slice(Math.max(0, i - 10), i + 7).trim());
  }
  return out;
}

// ── C25 · F2 ────────────────────────────────────────
export type FirmContra = { readonly judgement: string; readonly topic: string; readonly firm: string; readonly against: string; readonly re: RegExp };
/** 확실한 결마다 반대 극 핵심어. judgeWords에 없는 축은 빠진다. 확실한 결 = edit.firmJudgements와 같은 기준(일치 · 출처 묶음 2 이상 — 시험으로 맞춤, 순환 import를 피해 여기 다시 씀). */
export const firmOf = (m: Pick<PersonMaterial, "judgements">) => m.judgements.filter(j => j.kind === "agree" && j.groups >= 2);
export function firmContra(m: Pick<PersonMaterial, "judgements">): FirmContra[] {
  return firmOf(m).flatMap(j => {
    const w = JUDGE_WORDS[j.axis], pole = j.lenses[0].pole === "+" ? "+" : "-", opp = pole === "+" ? "-" : "+";
    return w ? [{ judgement: j.id, topic: j.axisName, firm: j.poleText[pole], against: j.poleText[opp], re: w[opp] }] : [];
  });
}
export const SENTENCE_SPLIT = /(?<=[.!?。…])\s+/;
/** 권하는 문장(「~해 보세요」「~두면 …」「~면 돼요」)은 그 사람의 결을 말하는 문장이 아니다 — 반대 극 말이 있어도 세지 않는다(r1~r4 원고 대조, S5-C). */
const ADVICE = /(세요|봐요|면 돼요|면 좋아요|도움이 돼요|는 거예요|두면|해 두면|하면 |보면 )/;
/** 핵심어 바로 뒤(12자 안)에 부정 · 대조가 오면(「즉흥으로 부딪치기 전에」「~하지 않고」) 반대 극 주장이 아니다. */
const NEGATED_AFTER = /^.{0,12}?(기 전|지 않|지 말|않고|대신|보다)/;
/** 문장 하나가 확실한 결의 반대 극을 「이 사람은 그렇다」로 말하면 그 확실한 결. 따옴표 안 대사는 뺀다. */
export function contraHit(sentence: string, fc: readonly FirmContra[]): { fc: FirmContra; word: string } | null {
  const s = sentence.replace(/["“][^"”]*["”]/g, "");
  if (ADVICE.test(s)) return null;
  for (const f of fc) { const m = f.re.exec(s); if (m && !NEGATED_AFTER.test(s.slice(m.index + m[0].length))) return { fc: f, word: m[0] }; }
  return null;
}
/** F2: 글(여러 문장)에서 확실한 결 반대 극 문장을 뺀다. 뺀 문장도 돌려준다. */
export function dropContra(text: string, fc: readonly FirmContra[]): { text: string; dropped: string[] } {
  if (!fc.length || !text) return { text, dropped: [] };
  const keep: string[] = [], dropped: string[] = [];
  for (const s of text.split(SENTENCE_SPLIT)) (contraHit(s, fc) ? dropped : keep).push(s);
  return { text: keep.join(" "), dropped };
}

// ── F3 ──────────────────────────────────────────────
const REL_TIME = /약 ?\d+ ?(개월|달|주|일|년) ?(뒤|후)|기준일/;
const CLOCK = /(?<![\d:])([01]?\d|2[0-3]):[0-5]\d(?![\d:])/;
/** 본문 문장의 상대 시간 · 시각 · 「기준일」. */
export function timeWordHits(sentence: string): string[] {
  const out: string[] = [];
  const r = REL_TIME.exec(sentence); if (r) out.push(`상대 시간 · 내부 말 「${r[0]}」`);
  const c = CLOCK.exec(sentence); if (c) out.push(`본문 시각 「${c[0]}」(시 · 분은 결과지 표에만)`);
  return out;
}
/** 본문에 넘기는 날짜: 2027-05-10 → 2027년 5월 10일(시 · 분 없음). */
export const koDate = (iso: string, withYear = true) => { const y = Number(iso.slice(0, 4)), mo = Number(iso.slice(5, 7)), d = Number(iso.slice(8, 10)); return `${withYear ? `${y}년 ` : ""}${mo}월 ${d}일`; };

// ── C23 · F4 ────────────────────────────────────────
/** 비유로 자주 쓰이는 명사(작은 사전) — 「~처럼 · ~ 같은 · ~와 비슷해요 · ~로 치면」 앞말도 함께 센다. */
/** S5-C 답 4: 비유 명사는 정해 둔 목록으로만 센다(「X처럼」 앞말을 모으던 방식은 「시간」 같은 흔한 말을 잡았다). 「지도」는 측정 지도 이름(「관계 지도」「나 지도」)을 빼고 센다. */
export const METAPHOR_NOUNS: readonly string[] = ["연료", "엔진", "지도", "나침반", "불씨", "배터리", "호수", "계기판", "충전소", "브레이크", "액셀", "조명탑", "등대", "닻", "스위치", "레이더", "안테나", "돋보기", "지렛대", "톱니바퀴", "만화경", "모기향", "멀티탭", "설계도", "지휘봉", "방패", "무기", "씨앗", "날개", "신호등", "온도계", "스펀지", "자석", "소방수", "해결사", "온천탕", "노을", "달빛", "덩굴", "나팔꽃"];
/** G3(S5-C 답): 「~(사람 · 장면 · 상황 · 순간 · 일 · 때)이 있어요」로 여는 문단 — 책 전체 3번까지. */
export const OPENING_FRAME = /(사람|장면|상황|순간|일|때)이 있어요[.!]?$/;
export const OPENING_FRAME_MAX = 3;
/** G3: 「아픈 얘기를 하나 하면 · 아픈 지적을 하나 하면 · 아픈 곳을 하나 짚으면」 말버릇 — 책 전체 2번까지. */
export const PAIN_LEAD = /아픈 (얘기|이야기|지적|곳|점|지점|말)[^.?!]{0,8}하나/g;
export const PAIN_LEAD_MAX = 2;
/** G7: 「한쪽은 / 다른 쪽은」 — 책 전체 4번까지(궁합에서 누가 어느 쪽인지 흐리는 말). */
export const ONE_SIDE = /(한쪽|다른 쪽)(은|이|도|에서는)/g;
export const ONE_SIDE_MAX = 4;
/** P2-C2 답 Q2: 역할이 정해진 유형(부모-자녀 · 상사-팀원)은 책 전체 2번까지(후보). */
export const ONE_SIDE_ROLE_MAX = 2;
/** H3(S5-C2 답): 「앞달 / 앞 해」와 견주며 여는 문장(「앞달이 ~였다면」「앞 해의 ~과 달리」「지난달」) — 책 전체 2번까지. */
export const PREV_FRAME = /^(앞\s?(달|해)|지난\s?(달|해))/;
export const PREV_FRAME_MAX = 2;
/** S5-C2 답 3-2: 달 · 해 장의 사실 문장(「1월 5일 절입부터 2월 4일 절입 전까지가 신축월」 · 「천간은 겁재, 지지 본기는 정인」)은 여는 장면 문구가 아니다. */
export const UNIT_FACT = /(\d{1,2}월\s?\d{1,2}일|절입|천간|지지 본기|지지는|마지막 달|대운이 (시작|끝|바뀌))/;
export type Section = { readonly chapter: number; readonly heading: string; readonly paragraphs: readonly string[] };
/** 읽기본(근거 표시 지운 원고) → 장 · 절 단위 문단. */
export function sectionsOf(readable: string): Section[] {
  const out: { chapter: number; heading: string; paragraphs: string[] }[] = [];
  let ch = 0, buf: string[] = [];
  const flush = () => { const t = buf.join(" ").trim(); buf = []; if (t && out.length) out[out.length - 1].paragraphs.push(t); };
  for (const line of readable.split("\n")) {
    const t = line.trim(), h = /^##\s+(\d+)\./.exec(t);
    if (h) { flush(); ch = Number(h[1]); out.push({ chapter: ch, heading: t, paragraphs: [] }); continue; }
    if (/^###\s/.test(t)) { flush(); out.push({ chapter: ch, heading: t, paragraphs: [] }); continue; }
    if (!t) { flush(); continue; }
    buf.push(t);
  }
  flush();
  return out;
}
export type Repeat = { readonly kind: "장면" | "비유" | "여는 틀" | "말버릇" | "누구 쪽"; readonly detail: string; readonly chapters: readonly number[] };
const nospace = (s: string) => s.replace(/[\s"“”'‘’「」.,!?·…]/g, "");
/** C23. 장 1(한 줄 결론)은 뺀다. */
export function repeats(readable: string, opts: { readonly oneSideMax?: number } = {}): Repeat[] {
  const secs = sectionsOf(readable).filter(s => s.chapter > 1 && s.paragraphs.length);
  const out: Repeat[] = [];
  // (가) 같은 대사(따옴표 안, 공백 뺀 4자 이상) · 같은 여는 장면 문구(장 · 절 첫 문단 첫 문장, 공백 뺀 8자 이상 겹침)가 두 장 이상.
  const quotes = new Map<string, Set<number>>();
  for (const s of secs) for (const p of s.paragraphs) for (const q of p.matchAll(/["“]([^"”]{2,40})["”]/g)) { const k = nospace(q[1]); if (k.length >= 4) (quotes.get(k) ?? quotes.set(k, new Set()).get(k)!).add(s.chapter); }
  for (const [k, chs] of quotes) if (chs.size >= 2) out.push({ kind: "장면", detail: `같은 대사 「${k}」`, chapters: [...chs] });
  // 여는 문장의 끝 틀(「~때가 있지 않나요」「~사람이 있어요」)은 (다)에서 세므로 떼고, 숫자 · 출처 이름이 든 조각은 장면이 아니라 근거라 뺀다.
  const openings = secs.map(s => ({ ch: s.chapter, first: nospace((s.paragraphs[0].split(SENTENCE_SPLIT).find(x => !UNIT_FACT.test(x)) ?? "").replace(/(는|은|던|할|한)?\s?(때가|일이|사람이|장면이|순간이|때) 있(지 않나요|어요|습니다)[.?!]?$/, "")) }));
  const NOT_SCENE = /\d|%|BTI|MB|명리|자미두수|스스로|친구들|대운|세운/;
  const seenPair = new Set<string>();
  for (let i = 0; i < openings.length; i++) for (let j = i + 1; j < openings.length; j++) {
    const a = openings[i], b = openings[j]; if (a.ch === b.ch) continue;
    for (let x = 0; x + 8 <= a.first.length; x++) { const g = a.first.slice(x, x + 8); if (!NOT_SCENE.test(g) && b.first.includes(g)) { const key = `${a.ch}-${b.ch}`; if (!seenPair.has(key)) { seenPair.add(key); out.push({ kind: "장면", detail: `여는 장면 문구 겹침 「${g}」`, chapters: [a.ch, b.ch] }); } break; } }
  }
  // (나) 같은 비유 명사 — 책 전체 2번 넘게.
  const body = secs.flatMap(s => s.paragraphs.map(p => ({ ch: s.chapter, p })));
  for (const w of METAPHOR_NOUNS) {
    const re = new RegExp(`(?<![가-힣])${w === "지도" ? "(?<!(관계|나) )" : ""}${w}`, "g"), chs: number[] = [];
    let n = 0;
    for (const { ch, p } of body) { const k = p.match(re)?.length ?? 0; if (k) { n += k; chs.push(ch); } }
    if (n > 2) out.push({ kind: "비유", detail: `「${w}」 ${n}번`, chapters: [...new Set(chs)] });
  }
  // (다) 여는 틀(G3 넓힘) — 첫 문장이 「~(사람 · 장면 · 상황 · 순간 · 일 · 때)이 있어요」인 문단이 책 전체 3번 넘게.
  const frames = secs.flatMap(s => s.paragraphs.filter(p => OPENING_FRAME.test((p.split(SENTENCE_SPLIT)[0] ?? "").trim())).map(() => s.chapter));
  if (frames.length > OPENING_FRAME_MAX) out.push({ kind: "여는 틀", detail: `「~사람이/상황이/순간이 있어요」로 여는 문단 ${frames.length}번(${OPENING_FRAME_MAX}번까지)`, chapters: [...new Set(frames)] });
  // (라) 「아픈 ~ 하나」 말버릇 2번 넘게 · (마) 「한쪽은 / 다른 쪽은」 4번 넘게.
  const pain = body.flatMap(({ ch, p }) => [...p.matchAll(PAIN_LEAD)].map(() => ch));
  if (pain.length > PAIN_LEAD_MAX) out.push({ kind: "말버릇", detail: `「아픈 ~ 하나」 ${pain.length}번(${PAIN_LEAD_MAX}번까지)`, chapters: [...new Set(pain)] });
  const side = body.flatMap(({ ch, p }) => [...p.matchAll(ONE_SIDE)].map(() => ch));
  const sideMax = opts.oneSideMax ?? ONE_SIDE_MAX;
  if (side.length > sideMax) out.push({ kind: "누구 쪽", detail: `「한쪽은 / 다른 쪽은」 ${side.length}번(${sideMax}번까지${opts.oneSideMax !== undefined ? " — 역할이 정해진 유형" : ""})`, chapters: [...new Set(side)] });
  // (바) H3: 「앞달 / 앞 해」로 여는 문장 — 책 전체 2번 넘게.
  const prev = body.flatMap(({ ch, p }) => p.split(SENTENCE_SPLIT).filter(x => PREV_FRAME.test(x.trim())).map(() => ch));
  if (prev.length > PREV_FRAME_MAX) out.push({ kind: "여는 틀", detail: `「앞달 / 앞 해」로 여는 문장 ${prev.length}번(${PREV_FRAME_MAX}번까지)`, chapters: [...new Set(prev)] });
  return out;
}

// ── H2 · C29 달 · 해 사이 같은 구절 ──────────────────────
/** H2(S5-C2 답): 달 · 해 장 사이에 공백 뺀 8자 이상 같은 구절(날짜 · 숫자 조각은 뺀다). 목표 0 — 후보만. */
export const SAME_PHRASE_MIN = 8;
/** 사실 문장(UNIT_FACT — 날짜 · 절입 · 천간 · 지지 본기 십성 · 「~년의 마지막 달」 · 대운 시작 · 끝)은 카드 그대로 쓰는 줄이라 되풀이로 세지 않는다. */
export function samePhrases(chapters: readonly { readonly n: number; readonly text: string }[]): { readonly a: number; readonly b: number; readonly phrase: string }[] {
  const norm = (t: string) => t.split(SENTENCE_SPLIT).filter(x => !UNIT_FACT.test(x)).map(x => nospace(x.replace(/(\d{4}년\s?)?\d{1,2}월(\s?\d{1,2}일)?/g, " "))).filter(x => x.length >= SAME_PHRASE_MIN);
  const grams = (ss: readonly string[]) => { const g = new Set<string>(); for (const x of ss) for (let i = 0; i + SAME_PHRASE_MIN <= x.length; i++) { const k = x.slice(i, i + SAME_PHRASE_MIN); if (!/\d/.test(k)) g.add(k); } return g; };
  const cs = chapters.map(c => ({ n: c.n, ss: norm(c.text) })).map(c => ({ ...c, g: grams(c.ss) }));
  const out: { a: number; b: number; phrase: string }[] = [];
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const seen = new Set<string>();
    for (const x of cs[i].ss) {
      let start = -1;
      for (let p = 0; p + SAME_PHRASE_MIN <= x.length + 1; p++) {
        const hit = p + SAME_PHRASE_MIN <= x.length && cs[j].g.has(x.slice(p, p + SAME_PHRASE_MIN));
        if (hit && start < 0) start = p;
        if (!hit && start >= 0) { const ph = x.slice(start, p - 1 + SAME_PHRASE_MIN); if (!seen.has(ph)) { seen.add(ph); out.push({ a: cs[i].n, b: cs[j].n, phrase: ph }); } start = -1; }
      }
    }
  }
  return out;
}

// ── H4 · C30 떠넘기는 말 / H5 · C31 근거 없는 생활 팁 / C32 합 · 충 좋다 · 나쁘다 ──
/** H4: 해석을 독자에게 넘기는 말(「스스로 대 보세요」「어느 자리에 해당하는지」). */
export const DELEGATE = /(스스로|직접|각자|혼자서?)\s?(대\s?(어\s?)?보|짚어\s?보|견주어\s?보|비춰\s?보|해석해\s?보|풀어\s?보)|(어디|어느 (자리|칸|쪽|영역))에 해당하는지/;
/** H5: 누구에게나 맞는 생활 팁(일찍 자기 · 물 마시기 · 걷기 · 햇볕 …). 그 문장에 그 달 · 해 근거 말(BASIS_WORD)이 없으면 후보 — 책 전체 2개까지. */
export const GENERIC_TIP = /(일찍 (자|잠|눕|일어나)|잠자리에 (일찍 )?(드|들)|(물|따뜻한 물|따뜻한 차)(을|를)? ?(한 잔|자주|충분히|많이|챙겨)|산책|걷기|(가볍게|천천히|매일|하루) ?걷|햇볕|햇빛|스트레칭|명상|반신욕|족욕|일기를|\d+분 (일찍|먼저|동안|씩))/;
export const GENERIC_TIP_MAX = 2;
export const BASIS_WORD = /(원국|연주|월주|일주|시주|천간|지지|천간합|육합|삼합|방합|원진|(?<![가-힣])(충|합|형|파)(이|은|을|과|으로)|비견|겁재|식신|상관|편재|정재|편관|정관|편인|정인|대운|주도|추진|밀어붙|지키|잃지 않|감정|상상|분위기|얻기|기회를 [좇쫓]|계획|걱정|미리 대비|신뢰|확인하고 믿|탐구|파고|섬세)/;
/** 「합은 좋고 충은 나쁘다」식 단정 · 합 · 충으로 성격을 말함(꼭 지킬 것 — 시기 · 관계 근거로만). */
export const REL_VALUE = /(?<![가-힣])(천간합|육합|삼합|방합|합|천간충|충|형|원진)(이|은|는|가|이라|이니|이라서)[^.?!]{0,16}(좋은 (달|해|일|운)|좋아요|좋습니다|나쁜|나빠|길한|흉|불길|위험|탈이)|(?<![가-힣])(천간합|육합|삼합|방합|충|원진)[^.?!]{0,20}(성격|기질|성향)/;
/** S5-C3 답 2-4: C32에서 뺄 부정문 — 「~나쁜 일이라는 뜻이 아니고」처럼 단정을 부정하는 해명(해명 횟수는 C33이 센다). */
export const REL_NEGATED = /(뜻|말|의미|얘기)(은|는|이|이란)? ?아니|아니(고|라|에요|예요|다)(?![가-힣])/;
/** S5-C3 답 2-4: C22 예외 — 예언이 아닌 흔한 말(v5 정재 달 풀이 「작고 확실한 돈」). */
export const C22_OK = /작고 확실한/g;

// ── S5-C3 답 1장 · 2-2: 책 전체 횟수 상한(C33) · 해 볼 것 근거(C34) ──
/** 문체 틀(책 전체 상한). 궁위 나열 = 궁위 뜻을 한꺼번에 늘어놓음(「일터 · 사회 · 형제」 · 「나와 배우자 자리」). */
export const LIMIT_PATTERNS: readonly { readonly name: string; readonly re: RegExp; readonly max: number }[] = [
  { name: "결이 뚜렷", re: /결이 뚜렷/g, max: 3 },
  { name: "궁위 나열", re: /집안 ?· ?윗사람 ?· ?바깥 평판|일터 ?· ?사회 ?· ?형제|자녀 ?· ?후배 ?· ?앞날|나(와| ?· ?) ?배우자 자리/g, max: 1 },
  { name: "겹침 문장", re: /(10년|대운)[^.?!]{0,12}흐름[^.?!]{0,24}겹(쳐|치|친|칩)/g, max: 1 },
  { name: "해명", re: /(좋|나쁘|나쁜)[^.?!]{0,24}(뜻|말|의미)(은|이|이란)? ?아니/g, max: 1 },
  // P2-D 답 R2(2026-12-03): 갈림 해명 말버릇 — 「갈리는 지점」「모순이 아니라」를 합쳐 책 전체 2번까지(연애 P1 5번).
  { name: "갈리는 지점 · 모순이 아니라", re: /갈리는 지점|모순이 아니/g, max: 2 },
];
/** 원고 본문(소제목 · 근거 표시 뺌)에서 LIMIT_PATTERNS 횟수. */
export function limitCounts(raw: string): Record<string, number> {
  const body = raw.split("\n").filter(l => !/^#{1,3}\s/.test(l.trim())).join("\n").replace(/\[(?:[cj]:[^\]]*|결론)\]/g, "");
  return Object.fromEntries(LIMIT_PATTERNS.map(p => [p.name, body.match(p.re)?.length ?? 0]));
}
/** 그 장 근거로 쓰이는 말(BASIS_WORD 밖): 영역 줄 말 · 궁위 영역 말. */
const AREA_WORD = /돈|일터|윗사람|표현|후배|배움|동료|형제|집안|배우자|자녀|앞날|평판/g;
/**
 * S5-C3 답 0장 · 2-5: 해 볼 것이 그 장 근거에 이어지는지(기계 대조). 해 볼 것 절(「해 볼 것」이 든 ### 소제목 아래, 없으면 마지막 절) 전체를 본다 —
 * 절 안에 근거 말(BASIS_WORD)이 있거나, 같은 장 다른 절에서 근거로 쓴 말(BASIS_WORD · 영역 말)이 절 안에 다시 나오면 이어진 것. 장 원문(## 부터)을 받는다. 절이 없으면 null.
 */
export function tryLinked(chapterRaw: string): boolean | null {
  const clean = chapterRaw.replace(/\[(?:[cj]:[^\]]*|결론)\]/g, "");
  const secs = clean.split(/\n(?=###\s)/).map(s => ({ head: /^###\s(.*)/.exec(s.trim())?.[1] ?? "", body: s.replace(/^###\s.*\n?/, "").replace(/^##\s.*\n?/, "") }));
  const i = secs.findIndex(s => /해 볼 (것|일)/.test(s.head)), at = i >= 0 ? i : secs.length - 1;
  if (at < 0 || !secs[at].body.trim()) return null;
  const tryText = `${secs[at].head} ${secs[at].body}`, rest = secs.filter((_, j) => j !== at).map(s => s.body).join(" ");
  if (BASIS_WORD.test(tryText)) return true;
  const words = new Set([...(rest.match(new RegExp(BASIS_WORD.source, "g")) ?? []), ...(rest.match(AREA_WORD) ?? [])]);
  return [...words].some(w => tryText.includes(w));
}

// ── 작가 입력 검사(부르기 전, run.ts · 판독본) ─────────────
export type InputFlag = { readonly id: "C24" | "C25" | "C6" | "C26" | "C27"; readonly path: string; readonly detail: string };
const CARD_TEXT_KEYS = new Set(["meaning", "image", "good", "overuse", "scenes", "lines"]);
/** 작가에게 가는 재료(JSON) 안 모든 글: C24 간지 조사 · F3 상대 시간 · 시각(C6) · 카드 글 C25(확실한 결 반대 — F2 뒤에는 0이어야 한다). */
export function inputChecks(payload: unknown, fc: readonly FirmContra[]): InputFlag[] {
  const out: InputFlag[] = [];
  const walk = (v: unknown, path: string, cardText: boolean) => {
    if (typeof v === "string") {
      for (const e of ganjiJosaErrors(v)) out.push({ id: "C24", path, detail: e });
      for (const e of adnominalJosaErrors(v)) out.push({ id: "C24", path, detail: `관형형 조사 ${e}` });
      for (const t of timeWordHits(v)) out.push({ id: "C6", path, detail: `F3 ${t}` });
      for (const t of v.match(THIRD_PERSON) ?? []) out.push({ id: "C26", path, detail: `3인칭 「${t}」` });
      { const sw = SCORE_WORD.exec(v); if (sw) out.push({ id: "C27", path, detail: `점수 말 「${sw[0]}」` }); }
      if (cardText) for (const s of v.split(SENTENCE_SPLIT)) { const h = contraHit(s, fc); if (h) out.push({ id: "C25", path, detail: `${h.fc.topic}(${h.fc.firm}) 반대 「${h.word}」: ${s}` }); }
      return;
    }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${path}[${i}]`, cardText)); return; }
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, cardText || CARD_TEXT_KEYS.has(k));
  };
  walk(payload, "", false);
  return out;
}

// ── G1 · C26 3인칭 ───────────────────────────────────
/** 「이 사람(이/은/을/의/에게 …)」 — 낱말 앞이 한글이 아니고(「효율이 사람을」 아님) 「이 사람들」이 아닌 것. */
export const THIRD_PERSON = /(?<![가-힣])이 사람(?!들)(이|은|을|의|에게|에게는|도|만|과|와|으로|이에요|이라)?(?![가-힣])/g;
/** 카드 글의 「이 사람」을 「당신」(또는 궁합 상대 이름)으로 — 조사는 받침이 같아 그대로 둔다(사람 · 당신 · ○○님 모두 받침 있음). */
export const toSecondPerson = (text: string, who: string) => text.replace(THIRD_PERSON, (_m, j: string | undefined) => `${who}${j ?? ""}`);

// ── G2 · C27 점수 말 / G4 · C28 판정 이름 소제목 ─────────
export const SCORE_WORD = /점수(가|는|를|도)? ?기준보다|기준보다 (낮|높|크게|많)/;
/** 소제목에 판정 이름 · 번호(「확실한 결 하나」「갈리는 지점 둘」「~: 」 앞 번호). */
export const JUDGE_HEADING = /확실한 결|(결|지점|곳|갈림|일치|단독)\s*(하나|둘|셋|넷|다섯)|(하나|둘|셋|넷|다섯)\s*[:：]/;

// ── S5-E 답 N1 · C36(후보): 지침 · 노트 원문 되풀이 ─────────
/** 비교 꼴: 한글 · 영문 · 숫자만(띄어쓰기 · 문장부호 무시). */
const norm = (s: string) => s.replace(/[^가-힣A-Za-z0-9]/g, "");
export const ECHO_MIN = 12;
/**
 * 지침 · 노트에서 되풀이를 볼 원문 줄. 「」 안(예시 · 정해 준 말 · 피할 문장)은 원문에서 빼고, 그 말은 allow로 따로 둔다 —
 * 정해 준 말(「두 체계가 같은 곳을 가리키는 해」)은 질문 등에 「」 없이 나와도 되풀이로 세지 않는다.
 * 노트의 사실 문장(「사실:」로 시작 · 숫자가 든 문장)도 뺀다 — 날짜 · 간지 사실은 그대로 쓰는 재료다.
 */
export type GuidanceSources = { readonly sources: readonly string[]; readonly allow: readonly string[] };
export function guidanceSources(system: string, plan: readonly { readonly questions: readonly string[]; readonly notes: readonly string[] }[], directives: readonly string[]): GuidanceSources {
  const all = [system, ...plan.flatMap(p => [...p.questions, ...p.notes]), ...directives];
  const allow = all.flatMap(s => [...s.matchAll(/「([^」]*)」/g)].map(m => m[1]));
  const unquote = (s: string) => s.replace(/「[^」]*」/g, " ");
  const notes = plan.flatMap(p => p.notes).flatMap(n => unquote(n).split(SENTENCE_SPLIT)).filter(x => !/^사실:/.test(x.trim()) && !/\d/.test(x));
  return { sources: [system, ...plan.flatMap(p => p.questions), ...directives].map(unquote).concat(notes), allow };
}
export type EchoIndex = { readonly grams: ReadonlySet<string>; readonly min: number };
export function echoIndex(g: GuidanceSources, min = ECHO_MIN): EchoIndex {
  const gramsOf = (xs: readonly string[]) => { const out = new Set<string>(); for (const s of xs) for (const line of s.split(/\n|(?<=[.!?。])\s+/)) { const t = norm(line); for (let i = 0; i + min <= t.length; i++) out.add(t.slice(i, i + min)); } return out; };
  const allowed = gramsOf(g.allow), grams = new Set([...gramsOf(g.sources)].filter(x => !allowed.has(x)));
  return { grams, min };
}
/** 원고 글에서 지침 · 노트와 min자(비교 꼴) 이상 같은 구절 — 이어진 구간 하나를 원문 그대로 돌려준다. */
export function guidanceEcho(text: string, ix: EchoIndex): string[] {
  const pos: number[] = []; let t = "";
  for (let i = 0; i < text.length; i++) if (/[가-힣A-Za-z0-9]/.test(text[i])) { pos.push(i); t += text[i]; }
  const out: string[] = []; let i = 0;
  while (i + ix.min <= t.length) {
    if (!ix.grams.has(t.slice(i, i + ix.min))) { i++; continue; }
    let j = i + ix.min; while (j < t.length && ix.grams.has(t.slice(j - ix.min + 1, j + 1))) j++;
    out.push(text.slice(pos[i], pos[j - 1] + 1)); i = j;
  }
  return out;
}

// ── S5-E 답 1장 4 · C35(후보): 소제목 없는 달 장 ─────────
/** 달 장(본문 소제목 하나 + 해 볼 것): 「### 해 볼 것」 말고 본문 소제목이 하나도 없으면 true. */
export const monthWithoutBodyHeading = (chapterRaw: string): boolean => !chapterRaw.split("\n").some(l => /^###\s/.test(l.trim()) && !/^###\s*해 볼 것/.test(l.trim()));

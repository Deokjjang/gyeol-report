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

// ── C24 ─────────────────────────────────────────────
const STEMS = "갑을병정무기경신임계", BRANCHES = "자축인묘진사오미신유술해";
export const GANJI_HANGUL: readonly string[] = Array.from({ length: 60 }, (_, i) => STEMS[i % 10] + BRANCHES[i % 12]);
const JOSA_PAIR: Readonly<Record<string, JosaPair>> = { 은: "은/는", 는: "은/는", 이: "이/가", 가: "이/가", 을: "을/를", 를: "을/를", 과: "과/와", 와: "과/와" };
const GANJI_JOSA = new RegExp(`(?<![가-힣])(${GANJI_HANGUL.join("|")})((?:\\([^()]{1,12}\\))?)(은|는|이|가|을|를|과|와)(?![가-힣])`, "g");
const SINGLE_JOSA = new RegExp(`(천간|지지|지지 본기|일간|일지|월지|연지|시지|월간|연간|시간) ([${STEMS}${BRANCHES}])((?:\\([^()]{1,12}\\))?)(은|는|이|가|을|를|과|와)(?![가-힣])`, "g");
/** 틀린 조사 목록(「천간 정는 → 천간 정은」). */
export function ganjiJosaErrors(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(GANJI_JOSA)) { const want = josa(m[1], JOSA_PAIR[m[3]]); if (want !== m[3]) out.push(`${m[0]} → ${m[1]}${m[2]}${want}`); }
  for (const m of text.matchAll(SINGLE_JOSA)) { const want = josa(m[2], JOSA_PAIR[m[4]]); if (want !== m[4]) out.push(`${m[0]} → ${m[1]} ${m[2]}${m[3]}${want}`); }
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
export const METAPHOR_NOUNS: readonly string[] = ["연료", "엔진", "계기판", "충전소", "배터리", "나침반", "브레이크", "액셀", "가속 페달", "조명탑", "불씨", "등대", "닻", "스위치", "레이더", "안테나", "돋보기", "지렛대", "톱니바퀴", "만화경", "모기향", "멀티탭", "설계도", "지휘봉", "방패", "무기", "씨앗", "뿌리", "날개", "급행", "신호등", "온도계", "스펀지", "자석", "소방수", "해결사"];
/** 사전 밖 비유 명사: 「X처럼 · X로 치면 · X와 비슷해요」의 X(흔한 말 · 출처 이름은 뺀다). 「같은」은 「같은 곳」(동일) 뜻이 많아 세지 않는다. */
const MARKER_NOUN = /([가-힣]{2,6})(?:처럼|(?:와|과) 비슷해요|(?:와|과) 비슷합니다|(?:으로|로) 치면)/g;
const NOUN_STOP = new Set(["사람", "친구", "친구들", "마음", "자미두수", "명리", "모두", "그것", "이것", "자리", "모습", "순간", "지금", "처음", "당신", "평소", "언제", "누구", "무엇"]);
const JOSA_TAIL = /(이|가|은|는|을|를|의|에|과|와|도|만)$/;
export const OPENING_FRAME = /(사람|장면|일|순간|때)이 있어요[.!]?$/;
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
export type Repeat = { readonly kind: "장면" | "비유" | "여는 틀"; readonly detail: string; readonly chapters: readonly number[] };
const nospace = (s: string) => s.replace(/[\s"“”'‘’「」.,!?·…]/g, "");
/** C23. 장 1(한 줄 결론)은 뺀다. */
export function repeats(readable: string): Repeat[] {
  const secs = sectionsOf(readable).filter(s => s.chapter > 1 && s.paragraphs.length);
  const out: Repeat[] = [];
  // (가) 같은 대사(따옴표 안, 공백 뺀 4자 이상) · 같은 여는 장면 문구(장 · 절 첫 문단 첫 문장, 공백 뺀 8자 이상 겹침)가 두 장 이상.
  const quotes = new Map<string, Set<number>>();
  for (const s of secs) for (const p of s.paragraphs) for (const q of p.matchAll(/["“]([^"”]{2,40})["”]/g)) { const k = nospace(q[1]); if (k.length >= 4) (quotes.get(k) ?? quotes.set(k, new Set()).get(k)!).add(s.chapter); }
  for (const [k, chs] of quotes) if (chs.size >= 2) out.push({ kind: "장면", detail: `같은 대사 「${k}」`, chapters: [...chs] });
  // 여는 문장의 끝 틀(「~때가 있지 않나요」「~사람이 있어요」)은 (다)에서 세므로 떼고, 숫자 · 출처 이름이 든 조각은 장면이 아니라 근거라 뺀다.
  const openings = secs.map(s => ({ ch: s.chapter, first: nospace((s.paragraphs[0].split(SENTENCE_SPLIT)[0] ?? "").replace(/(는|은|던|할|한)?\s?(때가|일이|사람이|장면이|순간이|때) 있(지 않나요|어요|습니다)[.?!]?$/, "")) }));
  const NOT_SCENE = /\d|%|BTI|MB|명리|자미두수|스스로|친구들|대운|세운/;
  const seenPair = new Set<string>();
  for (let i = 0; i < openings.length; i++) for (let j = i + 1; j < openings.length; j++) {
    const a = openings[i], b = openings[j]; if (a.ch === b.ch) continue;
    for (let x = 0; x + 8 <= a.first.length; x++) { const g = a.first.slice(x, x + 8); if (!NOT_SCENE.test(g) && b.first.includes(g)) { const key = `${a.ch}-${b.ch}`; if (!seenPair.has(key)) { seenPair.add(key); out.push({ kind: "장면", detail: `여는 장면 문구 겹침 「${g}」`, chapters: [a.ch, b.ch] }); } break; } }
  }
  // (나) 같은 비유 명사 — 책 전체 2번 넘게.
  const body = secs.flatMap(s => s.paragraphs.map(p => ({ ch: s.chapter, p })));
  const nouns = new Set(METAPHOR_NOUNS);
  for (const { p } of body) for (const m of p.matchAll(MARKER_NOUN)) { const w = m[1].replace(JOSA_TAIL, ""); if (w.length >= 2 && !NOUN_STOP.has(w)) nouns.add(w); }
  for (const w of nouns) {
    const re = new RegExp(`(?<![가-힣])${w}`, "g"), chs: number[] = [];
    let n = 0;
    for (const { ch, p } of body) { const k = p.match(re)?.length ?? 0; if (k) { n += k; chs.push(ch); } }
    if (n > 2) out.push({ kind: "비유", detail: `「${w}」 ${n}번`, chapters: [...new Set(chs)] });
  }
  // (다) 여는 틀 — 장 · 절 첫 문단의 문장 중 「~이 있어요」로 끝나는 것이 책 전체 3번 넘게.
  const frames = secs.flatMap(s => s.paragraphs[0].split(SENTENCE_SPLIT).filter(x => OPENING_FRAME.test(x.trim())).map(() => s.chapter));
  if (frames.length > 3) out.push({ kind: "여는 틀", detail: `「~사람이/장면이/일이 있어요」로 여는 문장 ${frames.length}번`, chapters: [...new Set(frames)] });
  return out;
}

// ── 작가 입력 검사(부르기 전, run.ts · 판독본) ─────────────
export type InputFlag = { readonly id: "C24" | "C25" | "C6"; readonly path: string; readonly detail: string };
const CARD_TEXT_KEYS = new Set(["meaning", "image", "good", "overuse", "scenes"]);
/** 작가에게 가는 재료(JSON) 안 모든 글: C24 간지 조사 · F3 상대 시간 · 시각(C6) · 카드 글 C25(확실한 결 반대 — F2 뒤에는 0이어야 한다). */
export function inputChecks(payload: unknown, fc: readonly FirmContra[]): InputFlag[] {
  const out: InputFlag[] = [];
  const walk = (v: unknown, path: string, cardText: boolean) => {
    if (typeof v === "string") {
      for (const e of ganjiJosaErrors(v)) out.push({ id: "C24", path, detail: e });
      for (const t of timeWordHits(v)) out.push({ id: "C6", path, detail: `F3 ${t}` });
      if (cardText) for (const s of v.split(SENTENCE_SPLIT)) { const h = contraHit(s, fc); if (h) out.push({ id: "C25", path, detail: `${h.fc.topic}(${h.fc.firm}) 반대 「${h.word}」: ${s}` }); }
      return;
    }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${path}[${i}]`, cardText)); return; }
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, cardText || CARD_TEXT_KEYS.has(k));
  };
  walk(payload, "", false);
  return out;
}

/**
 * 유료 책 v2 글 칸(PAID-REDESIGN-01 2.2 발견 카드 · 2.3 블록). R-1은 시안 글(.cache/paid/v2/<책>-slots.json, 저장소 밖)로 채우고,
 * R-2에서 작가가 같은 꼴을 채운다. 수치 · 표 · 그림 · 확신도 · 근거 칩은 코드가 계산값으로 만든다(view.ts) — 이 칸에는 글만 둔다.
 *  - source "canvas" = 캔버스 글 그대로 · "7c-cut" = 캔버스에 없는 칸을 7c 원고에서 칸 길이에 맞게 자른 글(화면에 「시안 글」 표시)
 *    · "example" = 고객이 넣는 자리(고민 한 줄 등)에 캔버스 예시를 둔 글 — 이 책 주인이 넣은 것이 아니라서 「시안 글」 표시.
 *    7c-cut은 7c 원문의 완결된 문장만 쓴다(새로 짓지 않는다). 앞 문장을 전제하는 문장(「…도 같은 쪽」 · 「거기에」 등)은 그 앞 문장까지 같이 자르거나 칸을 비운다.
 *  - 길이(2.2): 헤드라인 22자 안팎 · 한 줄 요약 30자 안팎 · 장면 1문장 · 풀이 2~3문장 · 해 볼 것 / 피할 것 각 1문장.
 *    「안팎」은 목표의 1.3배까지로 본다. 글자 수는 띄어쓰기를 포함한 글자(코드 포인트) 수다.
 */
import type { Sight } from "./confidence";

export type SlotSource = "canvas" | "7c-cut" | "example";

/** 발견 카드(2.2). 캔버스 카드는 장면을 풀이 첫 문장에 둔다(scene 없음). */
export type DiscoveryCard = {
  readonly id: string;
  readonly source: SlotSource;
  readonly judgement?: string;
  readonly sight?: Sight;
  /** 명리 깊이 카드의 머리 칩(캔버스 글) — 코드 근거 칩이 따로 없는 시선 카드에만. */
  readonly chips?: readonly string[];
  /** 카드 안 그림(코드 값): 오행 막대 · 대운 띠. */
  readonly figure?: "elements" | "dayun";
  readonly headline: string;
  readonly summary: string;
  readonly scene?: string;
  readonly body: string;
  readonly tip?: string;
  readonly avoid?: string;
  /** 근거 보기 — 작가 한 줄(용어의 쉬운 뜻). */
  readonly why?: string;
};

export type HighlightSlot = {
  readonly id: string; readonly source: SlotSource; readonly kind: "top3" | "lenses" | "gap" | "hidden" | "caution" | "month";
  readonly judgement?: string; readonly label: string; readonly headline: string;
  /** 풀이(이번 달 카드는 체크 목록이 대신한다). */ readonly body?: string;
  readonly chipNotes?: Readonly<Partial<Record<Sight, string>>>; readonly scene?: string;
  readonly weeks?: readonly string[]; readonly focusWeek?: number;
  readonly checklist?: readonly { readonly area: string; readonly text: string }[]; readonly foot?: string;
};

export type ConsultSlot = {
  readonly id: string; readonly source: SlotSource; readonly area: string; readonly title: string; readonly sub: string;
  readonly strengths: readonly string[]; readonly cautions: readonly string[]; readonly month: string;
};

export type BookSlots = {
  readonly v: 1; readonly book: string; readonly note?: string;
  readonly cover: { readonly source: SlotSource; readonly header: string; readonly title: string; readonly gyeolName: string; readonly edition: readonly string[]; readonly lead: string; readonly conclusion: readonly string[]; readonly lensLine: string; readonly cue: string };
  readonly highlights: readonly HighlightSlot[];
  readonly sheet: {
    readonly source: SlotSource; readonly kicker: string; readonly title: string; readonly sub: string; readonly measureTitle: string;
    readonly sideNames: Readonly<Record<string, string>>; readonly natalTitle: string; readonly elementsTitle: string; readonly elementWords: Readonly<Record<string, string>>;
    readonly elementsNote: string; readonly shinsalChips: readonly string[]; readonly dayunTitle: string; readonly dayunNowNote: string;
    readonly ziweiTitle: string; readonly ziweiHint: string; readonly ziweiCenterNote: string; readonly ziweiLifeStars: string; readonly ziweiLegend: string;
  };
  readonly core: readonly DiscoveryCard[];
  readonly others: { readonly gapCard: DiscoveryCard; readonly wordsNote: { readonly source: SlotSource; readonly text: string }; readonly cards: readonly DiscoveryCard[] };
  readonly depth: Readonly<Record<Sight, readonly DiscoveryCard[]>>;
  readonly cross: {
    readonly source: SlotSource; readonly kicker: string; readonly title: string;
    readonly rows: readonly { readonly judgement: string; readonly label: string; readonly pole?: "+" | "-" }[];
    readonly legend: string;
    readonly split: { readonly id: string; readonly source: SlotSource; readonly judgement: string; readonly label: string; readonly headline: string; readonly body: string };
    readonly cards: readonly DiscoveryCard[];
  };
  readonly consult: readonly ConsultSlot[];
  readonly flow: readonly DiscoveryCard[];
  readonly fate: { readonly source: SlotSource; readonly kicker: string; readonly name: string; readonly numeral: string; readonly headline: string; readonly body: string; readonly share: string };
  readonly worry: { readonly source: SlotSource; readonly kicker: string; readonly question: string; readonly answer: string };
  readonly back: { readonly source: SlotSource; readonly end: string; readonly title: string; readonly share: string; readonly next: readonly string[]; readonly ai: string; readonly edition: string; readonly contact: string };
  readonly chapters: readonly string[];
};

/** 칸 길이(2.2). max = 「안팎」 상한(목표 × 1.3, 올림). */
export const SLOT_LIMITS = {
  headline: { target: 22, max: 29 },
  summary: { target: 30, max: 39 },
  scene: { sentences: [1, 1] },
  body: { sentences: [2, 3] },
  tip: { sentences: [1, 1] },
  avoid: { sentences: [1, 1] },
} as const;

/** 글자 수(띄어쓰기 포함, 줄바꿈 제외). */
export const charCount = (s: string): number => [...s.replace(/\n/g, "")].length;

/** 문장 수: 따옴표 · 낫표 안은 빼고, 문장 끝 부호(. ? ! …) 뒤가 공백 · 끝인 자리를 센다. 끝 부호 없는 마지막 조각도 한 문장. */
export function sentenceCount(s: string): number {
  const t = s.replace(/"[^"]*"|“[^”]*”|「[^」]*」|'[^']*'/g, "Q").trim();
  if (!t) return 0;
  const ends = t.match(/[.?!…]+(?=\s|$)/g)?.length ?? 0;
  return /[.?!…]$/.test(t) ? ends : ends + 1;
}

export type SlotProblem = { readonly card: string; readonly field: string; readonly why: string };

/** 발견 카드 한 장의 칸 길이 검사. 문제 목록(빈 목록이면 통과). */
export function checkCard(c: DiscoveryCard): SlotProblem[] {
  const out: SlotProblem[] = [];
  const len = (field: "headline" | "summary") => {
    const n = charCount(c[field]);
    if (n === 0) out.push({ card: c.id, field, why: "비어 있음" });
    else if (n > SLOT_LIMITS[field].max) out.push({ card: c.id, field, why: `${n}자 > ${SLOT_LIMITS[field].max}자(목표 ${SLOT_LIMITS[field].target}자 안팎)` });
  };
  len("headline"); len("summary");
  for (const field of ["scene", "body", "tip", "avoid"] as const) {
    const v = c[field];
    if (v === undefined) { if (field === "body") out.push({ card: c.id, field, why: "비어 있음" }); continue; }
    const n = sentenceCount(v), [lo, hi] = SLOT_LIMITS[field].sentences;
    if (n < lo || n > hi) out.push({ card: c.id, field, why: `${n}문장(${lo === hi ? lo : `${lo}~${hi}`}문장)` });
  }
  return out;
}

/** 책 한 권의 발견 카드 전부(장 순서). */
export function discoveryCards(s: BookSlots): DiscoveryCard[] {
  return [...s.core, s.others.gapCard, ...s.others.cards, ...s.depth.measure, ...s.depth.myeongri, ...s.depth.ziwei, ...s.depth.mbti, ...s.cross.cards, ...s.flow];
}

/** 하이라이트 문장(2.3): 헤드라인 1문장 · 풀이 1~2문장(이번 달 카드는 체크 목록 — 항목마다 1문장). */
export function checkHighlight(h: HighlightSlot): SlotProblem[] {
  const out: SlotProblem[] = [];
  const hl = sentenceCount(h.headline.replace(/\n/g, " "));
  if (hl !== 1) out.push({ card: h.id, field: "headline", why: `${hl}문장(1문장)` });
  if (h.kind === "month") {
    if (!h.checklist?.length) out.push({ card: h.id, field: "checklist", why: "비어 있음" });
    for (const [i, x] of (h.checklist ?? []).entries()) if (sentenceCount(x.text) !== 1) out.push({ card: h.id, field: `checklist.${i}`, why: `${sentenceCount(x.text)}문장(1문장)` });
    return out;
  }
  const b = sentenceCount(h.body ?? "");
  if (b < 1 || b > 2) out.push({ card: h.id, field: "body", why: `${b}문장(1~2문장)` });
  return out;
}

/**
 * 시안 설명 말 금지 목록(R-1.1 B): 고객이 읽는 칸에 시안 · 설계를 설명하는 말 · 예시 표시 · 다음 장 예고 · 개발 말을 두지 않는다.
 * 칸 파일 맨 위 note(개발 메모, 화면에 안 나감)는 보지 않는다. 고객 입력 자리의 예시 글은 source "example"로 두고 화면이 「시안 글」을 단다.
 * 「시안」 한 낱말은 원고에도 나오는 보통 말(「그날 밤 시안까지 만들어 오는」)이라 「시안 글 · 시안 설명 · (시안)」 꼴만 막는다.
 */
export const DRAFT_WORDS: readonly RegExp[] = [/예시/, /같은 꼴/, /시안 ?글/, /시안 ?설명/, /\(시안\)/, /캔버스/, /몰라도 읽히게/, /7c/i, /슬롯/, /판정/, /다음 장/, /이어지는 장/, /\bR-\d/, /TODO/, /더미/, /임시 글/];
export function checkDraftWords(s: BookSlots): SlotProblem[] {
  const out: SlotProblem[] = [];
  const walk = (v: unknown, path: string): void => {
    if (typeof v === "string") { for (const re of DRAFT_WORDS) if (re.test(v)) out.push({ card: path.split(".")[0], field: path, why: `시안 설명 말 「${v.match(re)![0]}」` }); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${path}.${i}`)); return; }
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!(path === "" && (k === "note" || k === "book")) && k !== "source") walk(x, path ? `${path}.${k}` : k);
  };
  walk(s, "");
  return out;
}

export function checkSlots(s: BookSlots): SlotProblem[] {
  return [...discoveryCards(s).flatMap(checkCard), ...s.highlights.flatMap(checkHighlight), ...checkDraftWords(s)];
}

/** 「시안 글」 표시를 달 칸(7c-cut · example) 목록 — 보고서 · 화면 표시용. */
export function cutSlots(s: BookSlots): { readonly id: string; readonly where: string }[] {
  const out: { id: string; where: string }[] = [];
  for (const c of discoveryCards(s)) if (c.source === "7c-cut") out.push({ id: c.id, where: c.headline });
  if (s.others.wordsNote.source === "7c-cut") out.push({ id: "words", where: "단어 창 한 줄" });
  for (const k of s.consult) if (k.source === "7c-cut") out.push({ id: k.id, where: k.title });
  for (const h of s.highlights) if (h.source === "7c-cut") out.push({ id: h.id, where: h.label });
  if (s.worry.source === "example") out.push({ id: "worry", where: "고민 한 줄에 대한 답(예시 고민)" });
  return out;
}

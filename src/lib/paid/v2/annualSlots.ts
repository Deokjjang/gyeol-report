/**
 * 신년운 2027 글 칸(R-1.3, PAID-REDESIGN-02 §4 · §5). 그림 · 표 · 점 · 히트맵 · 근거 줄은 코드(fortune.ts · annualView.ts)가 만들고, 이 칸에는 글만 둔다.
 * 시안은 .cache/paid/v2/<책>-slots.json(저장소 밖)에 두고, R-2에서 작가(v17)가 같은 꼴을 채운다.
 *  - source "redesign" = 02 §5.1 시안 글 그대로 · "draft" = R-1.3에서 02 규칙(해요체 · 운 이름 · 예언 기준 · 리듬)대로 직접 쓴 글(호출 0)
 *    · "example" = 고객이 넣는 자리(고민 한 줄)의 예시. 셋 다 화면에 「시안 글」 표시가 붙는다.
 * 검사(이 파일): 칸 길이(문장 수) · 시안 설명 말 · 예언 금지(02 §3.3) · 달 카드 되풀이(달 이름만 바뀐 문장 0) · 리듬(그림 연속 0 · 해설 3문단 연속 0 · 그림 뒤 글 · 소제목 뒤 글 — LAY-1).
 * v2(MAT-3.1 · SELECT-02 §2): 7장 「고민 한 줄 답」(worry — 고객 고민을 칸에 예시로 넣던 꼴)을 「나의 한 줄」(line)로 바꾼다.
 * INT-5(작가 칸 계약 바꿈 — R-2 전): 10장 해 볼 것 목록(areas.*.tip · flow.tip · traits.tip)을 「쓰는 법」 칸(use — 영역마다 무엇 × 어떻게 · 올해 전체로 · 내 성향으로)으로 바꾸고,
 *  13장 나의 한 줄 답에 어떻게 살리고 · 무엇을 조심(line.how — 결합 쌍) · 자미 한 문장(line.star — 그 영역 궁에 사화가 있을 때), 3장 시간 없음 별마다 「네 별 × 내 결」(ziwei.stars.*.mine)을 더한다.
 *  새 칸은 빈 칸만 오류(문장 수 관문 없음 — 「있어야 하는데 빔」 · 「없어야 하는데 있음」은 판정을 아는 annualCheck가 how.ts 계획으로 본다). 「어느 운 · 어떤 성향 때문에」 한 마디는 코드 글(화면이 찍는다).
 *  고객의 한 줄은 칸에 넣지 않는다 — 입력(주문 값 · 시안 입력 json)에만 있고 화면이 자기 자리에 글자 그대로 찍는다. 그래서 칸 검사 · 사실 대조 · 4층 · 금지어는 생성 글에만 돈다.
 * PKG-1 01(INTERP-01 §44 · §50): 답의 카드 작가 칸(fate.lead · fate.body)을 계약에서 지운다 — 카드는 읽는 중에 뽑히고(작가는 카드를 모른다) 카드 해석은 재료 조립(타로 화면)이 맡는다.
 *  옛 칸 파일(R-2 ~ R-2.3 원고)의 fate 칸은 글로 읽지 않는다(ANNUAL_REMOVED). 달 카드 되풀이 문제는 칸 경로(months.cards.mN.<칸>)를 그대로 준다(수리 흐름이 칸을 찾게).
 * R-2.2(INTERP-01 §37 2): 칸 10개를 계약에서 지운다 — 원리 칸 .why 9(2장 flow.steps.*.why 5 · 3장 ziwei.stars.*.why 4 — 니다체 교과서 정의가 lead와 한 문단에서 말투를 바꾸고 고객 간 같은 문장)
 *  · 6장 머리 표 읽는 법 months.body 1(화면 범례가 표 읽는 법을 보이고 꼭대기 달은 5장과 같은 말). 쉬운 풀이는 lead · body가 맡는다. 옛 칸 파일에 남은 그 칸은 글로 읽지 않는다(ANNUAL_REMOVED).
 */
import { DRAFT_WORDS, sentenceCount, type SlotProblem } from "./slots";
import type { AreaId, LuckId } from "./fortune";
import { MUTAGENS, type MutagenId } from "../../ziwei/ids";
import { ANNUAL_CHAPTERS } from "./sections";

/** R-2: "writer" = 신년 작가(annualWriter — paid-writer-v17)가 쓴 글(시안 표시 없음). */
export type AnnualSource = "redesign" | "draft" | "example" | "writer";
export type AText = { readonly source: AnnualSource; readonly text: string };
/** 2장 해석 사슬(INT-3 · INTERP-01 §4) 다섯 단계. 6 들어오는 운은 다리 한 줄(flow.bridge — 1장 TOP 3로 잇기). */
export const ANNUAL_STEPS = ["natal", "decade", "year", "touch", "fill"] as const;
export type AnnualStepId = (typeof ANNUAL_STEPS)[number];
export const ANNUAL_STEP_KO: Readonly<Record<AnnualStepId, string>> = { natal: "타고난 판", decade: "지금 10년", year: "올해 기운", touch: "닿는 자리", fill: "올해 기운이 내 판에 하는 일" };
/** 절 하나(2장 단계 · 3장 별): 결론(lead) → 해설(body — 모습 · 그늘). 화면은 한 문단으로 잇는다. R-2.2: 원리 한 줄 칸(why)을 지웠다 — 쉬운 뜻은 lead · body가 풀어 준다. */
export type AStep = { readonly source: AnnualSource; readonly lead: string; readonly body: string };
/** R-2.2: 계약에서 지운 칸(원리 칸 .why 9 · 6장 머리 months.body) · PKG-1: 답의 카드 칸(fate). 옛 칸 파일(R-2 ~ R-2.3 원고 · 시안)에 남아 있어도 글로 읽지 않는다(annualTexts · annualDraftList). */
export const ANNUAL_REMOVED = /^(?:(?:flow\.steps|ziwei\.stars)\.[a-z]+\.why|months\.body|fate)(?:\.|$)/;
/** 3장 별 절(INT-5): 출생 시간 없음 책에만 mine = 「네 별 × 내 결」 한 문장(별 dimensionTags × 그 사람 값이 같은 쪽으로 센 차원 — how.ts mine에 그 사화가 있을 때만). */
export type AStar = AStep & { readonly mine?: string };
/** 10장 쓰는 법 칸(INT-5): 영역마다 무엇 × 어떻게(결합 쌍이면 두 근거를 한 칸에 — 운 이름 · 성향 값) · 올해 전체로(채움 고리) · 내 성향으로(9장 첫 성향 × 올해 운). */
export type AnnualUse = {
  readonly areas: Readonly<Record<AreaId, AText>>;
  readonly year: AText;
  /** 9장 성향이 하나도 없으면 칸이 없다(how.ts self null). */
  readonly self?: AText;
};

export type AnnualSlots = {
  readonly v: 2; readonly book: string; readonly note?: string;
  /** 0 표지: 올해 한 문장(굵게는 **…**). */
  readonly cover: { readonly source: AnnualSource; readonly title: string; readonly name: string; readonly line: string; readonly cue: string };
  /** 1 한눈에: 결론 · 운마다 한 줄(TOP 3에 든 운만 보인다) · 위로 한 줄 · 좋은 달 / 쉬어 갈 달 결론 · 해설. */
  readonly glance: {
    /** R-2: 칸 계약에서 뺌(LAY-1 정할 것 4 — 화면이 그리지 않는 결론 줄). 옛 시안 파일에만 남는 선택 칸 — 작가는 쓰지 않는다. */
    readonly lead?: AText; readonly lucks: Readonly<Partial<Record<LuckId, AText>>>; readonly comfort: AText; readonly monthLead?: AText; readonly monthBody: AText;
    /** INT-4 「두 풀이가 함께 가리키는 곳」 한 줄(cross.ts 판정에 겹침 영역이 있을 때만 — 없으면 칸이 없다). 빈 칸이 정상인 칸: 「있어야 하는데 빔」만 오류(annualCheck). */
    readonly cross?: AText;
  };
  /** 2 해석 사슬(INT-3): 단계 다섯(타고난 판 · 지금 10년 · 올해 기운 · 닿는 자리 · 채움)마다 원리 한 줄 · 결론 · 해설, 들어오는 운 다리 한 줄. (INT-5: 10장 해 볼 것 flow.tip → use.year) */
  readonly flow: { readonly steps: Readonly<Record<AnnualStepId, AStep>>; readonly bridge: AText };
  /** 3 올해 네 별(INT-2 · INTERP-01 판 2.2 §7): 장 머리 한 줄 + 사화 넷(rok 화록 · gwon 화권 · gwa 화과 · gi 화기)마다 결론 한 줄 · 해설.
   *  출생 시간 없음 책도 같은 칸(궁 · 명반 낱말 없이 「올해 네 별이 하는 일」 — 사실 대조 claimsCheck 자미가 막는다). 칸 검사는 빈 칸만(문장 수 관문 없음 — 판 2.2 §3 · §17). */
  readonly ziwei: { readonly lead: AText; readonly stars: Readonly<Record<MutagenId, AStar>> };
  /** 4 영역 카드 여섯: 결론 한 줄 · 해설 2~3문장(INT-5: 해 볼 것 tip → 10장 use.areas).
   *  cross(INT-4) = 5장 결합 문장 — 결합 있는 영역만(cross.ts). 관계(겹침 · 엇갈림)와 그 영역에서 보이는 모습만(사화 뜻 · 궁 설명은 3장 몫). 문장 수 관문 없음(3장처럼 분량 범위 밖으로 따로 센다). */
  readonly areas: Readonly<Record<AreaId, { readonly source: AnnualSource; readonly lead: string; readonly body: string; readonly cross?: string }>>;
  /** 5 열두 달: 히트맵 뒤 결론 한 줄(R-2.2: 표 읽는 법 칸 body는 지움 — 화면 범례 몫), 달 카드(m0 … m12 — fortune.ts 달 key): 한 줄(카드 제목 — 짧은 명사구) · 해설 2문장 · 해 볼 것. */
  readonly months: { readonly lead: AText; readonly cards: Readonly<Record<string, { readonly source: AnnualSource; readonly line: string; readonly body: string; readonly tip: string }>> };
  /** 6(9장) 나와 올해의 결: 성향(렌즈 성향 id — 갈래마다: 나 + 친구 · 나만 · 기록 없음)마다 결론 · 해설. (INT-5: 해 볼 것 tip → 10장 use.self) */
  readonly traits: { readonly items: Readonly<Record<string, { readonly source: AnnualSource; readonly lead: string; readonly body: string }>> };
  /** 10 올해를 쓰는 법(INT-5). */
  readonly use: AnnualUse;
  /** 11장 나의 한 줄: 결론 한 줄 · 해설 2~4문장 · 해 볼 것 1문장(고객의 한 줄은 여기 없다). 위기 한 줄이면 null — 화면은 운세 답 대신 고정 안내 글(annualInput CRISIS_GUIDE).
   *  INT-5: how = 어떻게 살리고 · 무엇을 조심(한 줄 영역의 결합 쌍 — how.ts line이 있을 때만) · star = 그 영역 궁의 사화 한 문장(출생 시간 있음 · 그 궁에 사화가 있을 때만). */
  readonly line: { readonly source: AnnualSource; readonly lead: string; readonly body: string; readonly tip: string; readonly how?: string; readonly star?: string;
    /** R-2.1(INTERP-01 §34): 마지막 장 끝 응원 한 줄(한 문장 · 결과 약속 없이 그 사람 근거에 기대어). 옛 시안에는 없다(선택 칸). 위기 한 줄이면 line 자체가 null. */
    readonly cheer?: string } | null;
  /** 9 올해 계획: 분기 이름(「1월 ~ 3월」)은 코드가 달 카드에서 만들고, 칸에는 분기마다 한 줄만. */
  readonly plan: { readonly lead: AText; readonly quarters: readonly { readonly source: AnnualSource; readonly text: string }[]; readonly note: AText };
  readonly back: { readonly source: AnnualSource; readonly end: string; readonly title: string };
};

/** 칸 문장 수(02 §4 · §5). 결론 · 한 줄 · 해 볼 것 = 1, 영역 해설 2~4(02 §5 표는 2~3, §5.1 변화 카드 시안이 4문장), 달 해설 2, 운명 카드 3, 나의 한 줄 해설 2~4, 장 해설 문단 2~5(02 §5.1 3장 첫 문단이 5문장). */
const N = { one: [1, 1], area: [2, 4], month: [2, 2], line: [2, 4], para: [2, 5], trait: [2, 3] } as const;

export function checkAnnualLengths(s: AnnualSlots): SlotProblem[] {
  const out: SlotProblem[] = [];
  const chk = (card: string, field: string, text: string, [lo, hi]: readonly [number, number]) => {
    const n = sentenceCount(text.replace(/\*\*|__/g, ""));
    if (!text.trim()) out.push({ card, field, why: "비어 있음" });
    else if (n < lo || n > hi) out.push({ card, field, why: `${n}문장(${lo === hi ? lo : `${lo}~${hi}`}문장)` });
  };
  chk("cover", "line", s.cover.line, N.one);
  // R-2: glance.lead · glance.monthLead는 칸 계약 밖(옛 시안에 있으면 그대로 본다).
  if (s.glance.lead) chk("glance", "lead", s.glance.lead.text, N.one);
  chk("glance", "comfort", s.glance.comfort.text, N.one);
  if (s.glance.monthLead) chk("glance", "monthLead", s.glance.monthLead.text, N.one);
  chk("glance", "monthBody", s.glance.monthBody.text, [1, 2]);
  for (const [k, t] of Object.entries(s.glance.lucks)) if (t) chk("glance", `lucks.${k}`, t.text, N.one);
  // 2 해석 사슬(INT-3): 단계 칸은 빈 칸만 오류(문장 수는 보지 않는다 — INTERP-01 §3 · §17). 원리 한 줄은 없어도 되지만 있으면 비지 않아야 한다. 다리 · 해 볼 것은 한 문장.
  const filled = (card: string, field: string, text: string | undefined) => { if (!text?.trim()) out.push({ card, field, why: "비어 있음" }); };
  if (!s.flow?.steps) out.push({ card: "flow", field: "steps", why: "비어 있음(2장 단계 칸 없음)" });
  else for (const k of ANNUAL_STEPS) {
    const x = s.flow.steps[k];
    if (!x) { out.push({ card: `flow.${k}`, field: "steps", why: "비어 있음" }); continue; }
    filled(`flow.${k}`, "lead", x.lead); filled(`flow.${k}`, "body", x.body);
  }
  if (s.flow) chk("flow", "bridge", s.flow.bridge?.text ?? "", N.one);
  // 3 올해 네 별(INT-2): 빈 칸만 오류(문장 수는 보지 않는다).
  if (!s.ziwei) out.push({ card: "ziwei", field: "ziwei", why: "비어 있음(3장 칸 없음)" });
  else {
    filled("ziwei", "lead", s.ziwei.lead?.text);
    for (const m of MUTAGENS) { const x = s.ziwei.stars?.[m]; if (!x) out.push({ card: `ziwei.${m}`, field: "stars", why: "비어 있음" }); else { filled(`ziwei.${m}`, "lead", x.lead); filled(`ziwei.${m}`, "body", x.body); if (x.mine !== undefined) filled(`ziwei.${m}`, "mine", x.mine); } }
  }
  for (const [k, a] of Object.entries(s.areas)) { chk(`area.${k}`, "lead", a.lead, N.one); chk(`area.${k}`, "body", a.body, N.area); if (a.cross !== undefined) filled(`area.${k}`, "cross", a.cross); }
  // INT-5 10장 쓰는 법: 영역마다 한 칸(영역 카드가 있는 영역 모두) · 올해 전체로 · 내 성향으로(있으면) — 빈 칸만 오류(문장 수 관문 없음).
  if (!s.use) out.push({ card: "use", field: "use", why: "비어 있음(10장 칸 없음)" });
  else {
    for (const k of Object.keys(s.areas)) filled(`use.${k}`, "areas", s.use.areas?.[k as AreaId]?.text);
    filled("use", "year", s.use.year?.text);
    if (s.use.self !== undefined) filled("use", "self", s.use.self?.text);
  }
  // INT-4 결합 칸: 있으면 비지 않아야 한다(있어야 하는지는 판정을 아는 annualCheck가 본다).
  if (s.glance.cross !== undefined) filled("glance", "cross", s.glance.cross?.text);
  chk("months", "lead", s.months.lead.text, N.one);
  // PKG-1: 달 칸은 칸 경로를 그대로(months.cards.mN.<칸> — 수리 흐름이 칸을 찾게).
  for (const [k, m] of Object.entries(s.months.cards)) { chk(`month.${k}`, `months.cards.${k}.line`, m.line, N.one); chk(`month.${k}`, `months.cards.${k}.body`, m.body, N.month); chk(`month.${k}`, `months.cards.${k}.tip`, m.tip, N.one); }
  for (const [k, t] of Object.entries(s.traits.items)) { chk(`trait.${k}`, "lead", t.lead, N.one); chk(`trait.${k}`, "body", t.body, N.trait); }
  if (s.line) { chk("line", "lead", s.line.lead, N.one); chk("line", "body", s.line.body, N.line); chk("line", "tip", s.line.tip, N.one); if (s.line.how !== undefined) filled("line", "how", s.line.how); if (s.line.star !== undefined) filled("line", "star", s.line.star); if (s.line.cheer !== undefined) filled("line", "cheer", s.line.cheer); }
  chk("plan", "lead", s.plan.lead.text, N.one); chk("plan", "note", s.plan.note.text, N.one);
  s.plan.quarters.forEach((q, i) => chk("plan", `quarters.${i}`, q.text, N.one));
  if (s.plan.quarters.length !== 4) out.push({ card: "plan", field: "quarters", why: `${s.plan.quarters.length}분기(4분기)` });
  return out;
}

/** 칸 파일의 생성 글 전부(경로 · 글). 맨 위 note · book · source는 뺀다. 고객의 한 줄은 칸에 없으므로 여기에도 없다(v2). R-2.2: 지운 칸(ANNUAL_REMOVED — 옛 파일의 원리 칸 · 6장 머리 body)은 읽지 않는다. */
export function annualTexts(s: AnnualSlots): { readonly path: string; readonly text: string }[] {
  const out: { path: string; text: string }[] = [];
  const walk = (v: unknown, path: string): void => {
    if (path && ANNUAL_REMOVED.test(path)) return;
    if (typeof v === "string") { out.push({ path, text: v }); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${path}.${i}`)); return; }
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!(path === "" && (k === "note" || k === "book" || k === "v")) && k !== "source" && k !== "src") walk(x, path ? `${path}.${k}` : k);
  };
  walk(s, "");
  return out;
}

export function checkAnnualDraftWords(s: AnnualSlots): SlotProblem[] {
  return annualTexts(s).flatMap(({ path, text }) => DRAFT_WORDS.filter(re => re.test(text)).map(re => ({ card: path.split(".")[0], field: path, why: `시안 설명 말 「${text.match(re)![0]}」` })));
}

/**
 * 예언 금지(02 §3.3 「쓰지 않는다」 열). 운세 말투(「~해요」 · 「~하기 쉬운 해예요」 · 「~하기 좋은 달이에요」)는 막지 않는다.
 *  date: 특정 날짜의 사건 못 박기 · 사건 확정 / guarantee: 보장 · 확률 / fear: 죽음 · 사고 · 큰 병 · 불안 팔기 / directive: 투자 · 의료 · 법률 지시 / person: 실존 인물(연예인 등)
 */
export const PROPHECY: readonly { readonly kind: "date" | "guarantee" | "fear" | "directive" | "person"; readonly re: RegExp }[] = [
  { kind: "date", re: /\d{1,2}월\s?\d{1,2}일/ },
  { kind: "date", re: /(합격|결혼|이혼|승진|당첨|임신|출산|취업|이직|이사)(해요|하게 돼요|하게 될 거예요|할 거예요|합니다|이 정해져요)/ },
  { kind: "date", re: /(만나게 돼요|만나게 될 거예요|생길 거예요|일어나요|일어날 거예요)/ },
  { kind: "guarantee", re: /반드시|무조건|틀림없이|100\s*%|적중|확실(히|한|해요)|보장|장담/ },
  { kind: "fear", re: /죽음|죽(어요|는다|을 수)|사고(가 나|를 당|로 다치)|다치(게 돼|기 쉬)|큰 병|중병|불치|재앙|저주|파산|망해|망할|불행이 (와|닥)/ },
  { kind: "fear", re: /(안 하면|않으면|놓치면) (큰일|후회|손해)/ },
  { kind: "directive", re: /주식|코인|가상화폐|비트코인|부동산을 사|투자하세요|매수|매도|대출을 받|약을 (드|먹)|병원에 가|수술을|진단을 받|소송|고소하/ },
  { kind: "person", re: /연예인|아이돌|배우 [가-힣]{2,3}|가수 [가-힣]{2,3}|[가-힣]{2,3}(씨처럼|처럼 유명)/ },
];
/** 사람 이름 + 높임은 책 주인(callName)만 허용한다: 「OO님」(선생님 · 고객님 같은 보통 말은 뺌) · 「OO 씨」(띄어 쓴 꼴 + 토씨만 — 말솜씨 · 마음씨는 붙여 쓰고, 「작은 씨앗」은 토씨가 아니라 걸리지 않는다). */
const NIM_WORDS = /^(선생|고객|손|주인|부모|윗사|사람|사장|형|누|언니|오빠|어머|아버|할머|할아버)$/;
export function checkProphecy(texts: readonly { readonly path: string; readonly text: string }[], callName: string): SlotProblem[] {
  const out: SlotProblem[] = [];
  for (const { path, text } of texts) {
    for (const p of PROPHECY) { const m = text.match(p.re); if (m) out.push({ card: path.split(".")[0], field: path, why: `예언 금지 ${p.kind} 「${m[0]}」` }); }
    for (const m of text.matchAll(/(?<![가-힣])([가-힣]{1,4})님/g)) if (m[1] !== callName && !NIM_WORDS.test(m[1])) out.push({ card: path.split(".")[0], field: path, why: `예언 금지 person 「${m[0]}」` });
    for (const m of text.matchAll(/(?<![가-힣])([가-힣]{2,4}) 씨(?=$|[^가-힣]|가|는|도|의|와|에게|께|를|랑|처럼|한테|만)/g)) if (m[1] !== callName) out.push({ card: path.split(".")[0], field: path, why: `예언 금지 person 「${m[0]}」` });
  }
  return out;
}

/** 달 이름(양력 달 · 해 · 절기 · 간지월)과 그 달 간지 글자(「계(癸)」 · 「癸」)를 가린 문장. 둘이 같으면 「달 이름만 바뀐 문장」이다. */
const TERMS = "입춘|경칩|청명|입하|망종|소서|입추|백로|한로|입동|대설|소한";
export function maskMonth(sentence: string): string {
  return sentence
    .replace(/\*\*|__/g, "")
    .replace(/\d{4}년\s?/g, "")
    .replace(/\d{1,2}월/g, "□월")
    .replace(new RegExp(`(${TERMS})`, "g"), "□절기")
    .replace(/[갑을병정무기경신임계][자축인묘진사오미신유술해]월/g, "□□월")
    .replace(/[가-힣]\([甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]\)/g, "□")
    .replace(/[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]/g, "□")
    .replace(/\s+/g, " ").trim();
}
const sentencesOf = (t: string): string[] => t.replace(/\*\*|__/g, "").split(/(?<=[.?!…])\s+/).map(x => x.trim()).filter(Boolean);
/** 달 카드끼리 같은 문장(가린 뒤 같음) — 한 줄 · 해설 · 해 볼 것 모두. PKG-1: field = 칸 경로(months.cards.mN.<칸>) — 수리 흐름이 그 칸을 찾는다(R-2.3 C 진짜 8이 끝 마디 body만 받아 수리에 못 감). */
export function checkMonthRepeat(cards: Readonly<Record<string, { readonly line: string; readonly body: string; readonly tip: string }>>): SlotProblem[] {
  const seen = new Map<string, string>(), out: SlotProblem[] = [];
  for (const [k, c] of Object.entries(cards)) for (const [field, t] of [["line", c.line], ["body", c.body], ["tip", c.tip]] as const) for (const sen of sentencesOf(t)) {
    const key = maskMonth(sen), prev = seen.get(key);
    if (prev) out.push({ card: `month.${k}`, field: `months.cards.${k}.${field}`, why: `달 이름만 바뀐 문장 — ${prev}와 같음: 「${sen}」` });
    else seen.set(key, `months.cards.${k}.${field}`);
  }
  return out;
}

/**
 * 리듬(02 §4 · LAY-1 — INTERP-01 판 2.1 §3). 블록 종류 차례(화면 data-block 차례)를 장마다 본다.
 *  - 그림 둘이 연달아 오지 않는다.
 *  - 해설 문단이 셋 이상 연달아 오지 않는다(결론 줄 · 소제목이 끊는다).
 *  - 그림 뒤에는 글(결론 줄 · 해설 · 소제목)이 온다. LAY-1 전에는 「결론 한 줄」만이었다 — 판 2.1 §3(시각 자료 아래는 한 문단 글)과
 *    1장(요약 상자 → 운 한 문단) · 4장(요약표 → 영역 소제목)이 그 꼴이라 넓혔다. 그림 바로 뒤 목록 · 해 볼 것 · 공유 · 그림은 여전히 걸린다.
 *  - 소제목 뒤에는 글(결론 줄 · 해설)이 온다(소제목만 덩그러니 0). LAY-1에서 더함.
 *  표지 · 만든 방법은 고정 글 꼴이라 그림 뒤 규칙에서 뺀다(차례 표 구간 「고정」 — R-2.1부터 0 · 14).
 */
export type BlockKind = "figure" | "lead" | "text" | "tip" | "quote" | "list" | "share" | "sub";
const AFTER_FIGURE: readonly BlockKind[] = ["lead", "text", "sub"];
const AFTER_SUB: readonly BlockKind[] = ["lead", "text"];
export function checkRhythm(chapters: readonly { readonly n: number; readonly blocks: readonly BlockKind[] }[], textAfterFigure: (n: number) => boolean = n => ANNUAL_CHAPTERS[n]?.section !== "고정"): SlotProblem[] {
  const out: SlotProblem[] = [];
  for (const ch of chapters) {
    let run = 0;
    ch.blocks.forEach((b, i) => {
      const next = ch.blocks[i + 1];
      if (b === "figure" && ch.blocks[i - 1] === "figure") out.push({ card: `ch${ch.n}`, field: `block.${i}`, why: "그림 둘이 연달아" });
      run = b === "text" ? run + 1 : 0;
      if (run === 3) out.push({ card: `ch${ch.n}`, field: `block.${i}`, why: "해설 문단 셋이 연달아" });
      if (b === "figure" && textAfterFigure(ch.n) && next !== undefined && !AFTER_FIGURE.includes(next)) out.push({ card: `ch${ch.n}`, field: `block.${i + 1}`, why: `그림 뒤에 글이 아니라 ${next}` });
      if (b === "sub" && (next === undefined || !AFTER_SUB.includes(next))) out.push({ card: `ch${ch.n}`, field: `block.${i + 1}`, why: `소제목 뒤에 글이 아니라 ${next ?? "끝"}` });
    });
  }
  return out;
}

export function checkAnnualSlots(s: AnnualSlots, callName: string): SlotProblem[] {
  return [...checkAnnualLengths(s), ...checkAnnualDraftWords(s), ...checkProphecy(annualTexts(s), callName), ...checkMonthRepeat(s.months.cards)];
}

/** 「시안 글」 칸 목록(보고서): 경로 · 출처. */
export function annualDraftList(s: AnnualSlots): { readonly path: string; readonly source: AnnualSource }[] {
  const out: { path: string; source: AnnualSource }[] = [];
  const walk = (v: unknown, path: string): void => {
    if (path && ANNUAL_REMOVED.test(path)) return;
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${path}.${i}`)); return; }
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (typeof o.source === "string") { out.push({ path, source: o.source as AnnualSource }); return; }
      for (const [k, x] of Object.entries(o)) if (!(path === "" && (k === "note" || k === "book"))) walk(x, path ? `${path}.${k}` : k);
    }
  };
  walk(s, "");
  return out;
}

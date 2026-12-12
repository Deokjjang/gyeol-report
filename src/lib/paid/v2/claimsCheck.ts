import "server-only";
/**
 * 사실 대조(MAT-3 3 · SELECT-01 §5) — 서버 · 시험 전용. 신년운 글 칸 전부를 계산 값(fortune.ts · 영역 기준선 · 타로 배정)과 문장 단위로 대조한다.
 * 원칙: 「오류 없이 계산된 값을 근거로 제시하고 재미있게 풀어 준다」(MATERIALS-03 §0). MAT-2a · MAT-2a.1에서 손으로 찾은 칸 글 어긋남(23건)이 다시 생기지 않게 막는 기계 검사다.
 *
 * 문장의 자리(scope): months.cards.mK.* = 그 달, areas.<영역>.* · use.areas.<영역>.*(INT-5 10장) = 그 영역(올해), line.* = 나의 한 줄의 영역(올해 — lineArea, MAT-3.1), glance.lucks.<운> = 그 운(올해), 나머지 = 올해.
 * PKG-1 01: 「5 운명 카드」 → 「5 타로」 — 작가는 카드를 모른다(카드는 읽는 중에 뽑힌다 · 02). 생성 글 어느 칸이든 타로 카드 이름 꼴이 나오면 문제.
 * 규칙
 *  1 순위 — 「가장 센 · 가장 큰 · 1위 · 가장 자주」가 운 · 영역 이름과 같은 문장에 있으면 그 운 · 영역이 그 자리에서 1위(비김 포함)여야 한다.
 *  2 세기 — 세기 낱말(조용 · 은은 · 보통 · 뚜렷)이나 점(●○)이 운 · 영역 이름과 같은 문장에 있으면 계산 값과 같아야 한다(가장 가까운 앞 이름 → 칸의 이름 → 가장 가까운 뒤 이름에 붙인다).
 *     R-2: 세기 말 표(LEVEL_SAY)의 「크게 움직이지 않」(조용)도 세기 낱말로 본다. R-2.1: 보통은 세기 말을 쓰지 않는다(「고르게」를 표 · 낱말에서 뺌).
 *     R-2.1 맥락 읽기(새 규칙 아님 — INTERP-01 §32 · R-2 §4-2): ① 달이 없는 문장은 앞 문장의 달로도 읽는다(그 달 값과 맞으면 통과)
 *       ② 절기 · 간지 달 이름(「대설 · 임자 달」 · 「입추 무신의 8월」)도 달로 읽는다 ③ 세기 말은 같은 마디의 가장 가까운 이름에 붙이고, 사이에 「나머지 · 다른 영역 · 그 밖」이 있으면 그 이름에 붙이지 않는다
 *       ④ 주어 자리의 영역 이름(「컨디션은」 · 「일과 사람이」)도 영역으로 읽는다 ⑤ 규칙 8: 「채워지」는 보탬 값이 있을 때 보탬 풀이로 본다.
 *     R-2.2 맥락 읽기(R-2.1 정할 것 1 — 헛걸림 고침, 새 규칙 아님): ⑥ 규칙 3: 영역 이름이 없는 마디의 「좋은 달 · 움직임이 큰 달」 목록은 같은 문장 앞 마디의 주어 영역(「돈은 …, 좋은 달로 꼽은 2월 · 3월 · 4월에」)에 붙인다
 *       ⑦ 규칙 8: 기운 낱말 없는 채움 주장(요약 — 「필요한 불은 채워지고」)은 같은 단계(결론 · 해설)의 기운 낱말 있는 주장과 함께 읽는다 — 같은 판정(「채워지」는 보탬 · 더함도)이 값으로 받쳐지면 통과
 *       ⑧ 규칙 6 · 9: 「자미에서 · 자미로는 · 자미 쪽 · 자미 풀이」의 자미는 풀이 이름(자미두수)이지 별이 아니다.
 *  3 달 목록 — 「좋은 달 · 쉬어 갈 달 · 가장 밝은 · 가장 진한 · 움직임이 큰 · 가장 좋은 · 가장 많이 모이는」과 같은 마디의 「N월」은 그 목록(가장 좋은 달 · 쉬어 갈 달 · 영역의 좋은 달 · 「가장 진한 줄」은 여섯 영역 세기 합이 가장 큰 달)에 있어야 한다.
 *     올해 · 영역 자리에서 「가장」으로 달을 말하면 비긴 달을 모두 말해야 한다(MAT-2a.1 「비기면 모두」). 「N월부터 M월까지 내리 진한」은 그 달들이 모두 조용이 아니어야 한다.
 *  4 운 있음 — 운 이름은 그 마디 · 문장의 달(없으면 칸의 달)에 실제로 있는 운이어야 한다. 영역 칸에서 달이 없으면 그 영역에 닿은 올해 신호의 운(조용한 영역 · 운 이름 없는 영역은 세운 십성의 운도), 나머지는 올해 운.
 *  5 운명 카드 — 운명 카드 칸 글의 카드 이름(한국어 · 영어 · 로마 숫자) · 방향은 배정과 같아야 한다. 첫 줄에는 뽑힌 카드 이름이 있어야 한다.
 *  6 자미(INT-2 · INTERP-01 판 2.2 §7) — 자미 값(책에 고정한 AnnualZiwei)이 사실 표에 든다. 마디(쉼표로 나눔)마다 주장 꼴을 읽어 책 값과 대조한다:
 *     사화 → 별(「화록이 붙은 태음」 · 「화록은 태음에 붙어」 · 「태음에 화록이」 · 「화록 태음」) · 별 → 궁(「태음은 관록궁에 앉아 · 있어」 — 주성 14만) ·
 *     사화 → 궁(「화록은 관록궁에 떨어져 · 실려」) · 유년 명궁(「자녀궁이 유년 명궁」 · 「유년 명궁은 자녀궁」) · 대한(「대한은 복덕궁」 · 「복덕궁 대한」).
 *     출생 시간 없음(명반 없음): 궁 이름 · 명반 · 유년 명궁 낱말 자체가 오류(값이 없는 것을 말함). 「궁리 · 궁금 · 궁합 · 궁전 · 궁극」은 궁이 아니다.
 *     코드 글(만든 방법 · 안내 — annualCheck가 fixed로 넘김)도 같은 대조를 받는다.
 *  7 자녀(INT-3) — 자녀가 있다고 읽히는 문장(CHILD_CLAIM). 낱말: 「남두 · 북두」(ZIWEI_CLASS_BAN).
 *  8 채움(INT-3.1 · INTERP-01 §4 판 2.3) — 2장 글(flow.steps.*)의 채움 · 빈칸 채움 · 보탬 · 흘림 · 넘침 · 더함 주장을 책에 고정한 명리 값(AnnualMyeongri 채움 줄 · 고리)과 마디마다 대조한다:
 *     판정 낱말이 있는 마디의 기운(「목(나무)」 · 「나무 기운」 · 「불로」) · 출처(올해 · 세운 · 정미 · 그해 글자 / 대운 · 지금 10년 · 대운 글자)가 그 판정의 줄과 하나도 맞지 않으면 오류.
 *     부정(판정 낱말 바로 뒤 「~지 않 · ~기보다」)인데 값에 그 줄이 있으면 오류. 채움 단계(flow.steps.fill.*)에서 「판의 결이 크게 바뀌지 않는 · 아무 일 없음」 꼴인데 값에 고리가 있으면 오류.
 *     채움 단계 밖 단계는 기운 낱말이 같은 마디에 있을 때만 본다(「바탕에 더해져」 같은 맨 동사는 판정이 아니다). 니다체 문장(규칙 설명)은 보지 않는다(R-2.2: 원리 한 줄 칸은 계약에서 지움).
 *  9 결합(INT-4 · INTERP-01 §18 · §23) — 결합 칸(glance.cross · areas.<영역>.cross)을 결합 판정(cross.ts — 책 값 fortune × 고정 자미)과 대조한다:
 *     판정이 없는 책 · 영역(출생 시간 없음 포함)에 결합 문장 · 1장 한 줄인데 겹침 아님 → 오류. 관계 낱말(겹침: 겹치 · 함께 가리키 / 엇갈림: 엇갈 · 어긋)이 판정과 다르거나 없으면 오류.
 *     사화 · 별 · 궁 이름은 그 결합을 만든 값만 · 영역 이름은 그 영역만(1장 한 줄은 영역 이름이 있어야) · 세기 낱말은 그 영역 세기 · 운 이름은 그 영역 운.
 *     근거 둘의 낱말(자미: 사화 · 별 / 명리: 세기 · 운 이름 · 명리 · 신호)이 모두 있어야 한다.
 *     겹침과 화기가 한 영역에 함께인 결합(mixed — INT-4.1): 5장 문장은 그 화기(사화 · 별 · 궁 이름 허용)도 함께 말해야 한다 — 「화기」 낱말이 없으면 오류. 1장 한 줄은 mixed 영역이 될 수 없다(판정이 뺌).
 * 10 시주 · 가정(ORD-1 · INTERP-01 §23 갈래 A · B · §25 결정 3):
 *     - 시주(時柱)를 있는 것처럼 말함(「시주 없이 · 시주는 없 · 시주(時柱)는 없 · 시주와 … 없이」 꼴은 아님) → 오류 — 출생 시간 없는 책 모두(A 시간 모름 · B 임의 기준 정오 —
 *       myeongri.hasHour = false, 명리 값이 없으면 자미 명반 없음 · assumed로 안다). 시간 없는 책에는 시주가 없다.
 *     - 원국 · 사주 · 대운 · 기둥을 확정처럼 말함(「정확한 원국」 · 「대운이 확실」 꼴) → 오류 — B(assumed)만. 정오는 기둥을 정하는 데만 썼고 대운 · 채움은 그 가정 위의 값이다.
 * 일부러 보지 않는 것(MAT-3 보고 §4): 운을 다 말하지 않은 문장(빠진 운) · 맨 「합 · 충 · 형」 낱말과 그 횟수(엔진 관계 수는 factsCheck가 본다) · 측정 % 값.
 */
import { AREAS, LUCKS, TEN_GOD_LUCK, areaLevelOf, type AreaId, type Fortune, type FortuneUnit, type LuckId } from "./fortune";
import { TAROT } from "./tarot";
import type { AnnualZiwei } from "./ziwei";
import { fillSourceOf, type AnnualMyeongri, type FillKind, type FillSource } from "./myeongri";
import type { FiveElement } from "../../saju/types";
import { MAJOR_STARS, MUTAGEN_NAMES, MUTAGENS, PALACE_NAMES, PALACES, STAR_NAMES, type MajorStarId, type MutagenId, type PalaceId } from "../../ziwei/ids";
import { checkProphecy } from "./annualSlots";
import { annualCrossOf, isCrossPath, type AnnualCross, type CrossRelation } from "./cross";
import type { SlotProblem } from "./slots";
import type { TenGod } from "../../saju/types";

export type ClaimRule = "1 순위" | "2 세기" | "3 달 목록" | "4 운 있음" | "5 타로" | "6 자미" | "7 자녀" | "8 채움" | "9 결합" | "10 가정" | "낱말";
/**
 * 10 시주: 시주를 있는 것처럼 말함. 아닌 꼴 — 바로 뒤(「(時柱)」 · 닫는 괄호 · 토씨 하나를 건너) 「없 · 빼 · 만들지 · 세우지 · 모르 · 정하지」,
 *  또는 「시주와 · 시주나 · 시주과」 뒤 같은 마디(쉼표 · 마침표 전 24자 안)에 「없이 · 없어 · 없고 · 없는 · 빼고 · 모르」(「시주와 자미두수 별 자리 없이」).
 */
export const NOON_HOUR_CLAIM = /(?:시주|時柱)(?!(?:\(時柱\))?\)?[는가이을은도의]?\s*(?:없|빼|만들지|세우지|모르|정하지))(?!(?:\(時柱\))?\)?[와과나]\s*[^.,]{0,24}?(?:없이|없어|없고|없는|빼고|모르))/g;
/** 10 가정: 정오로 정한 원국 · 대운을 확정처럼 말함. */
export const NOON_SURE_CLAIM = /(?:정확한|확실한|틀림없는|분명한|확정된)\s*(?:원국|사주|대운|기둥|명식)|(?:원국|사주|대운|기둥)[이가은는]?\s*(?:확실|분명|틀림없|정확히 정해)/g;
/**
 * 7 자녀(INT-3 · INTERP-01 §20 G2): 신년 책에는 자녀 정보가 없다(주문서는 일 · 연애 상태만) — 자녀가 있다고 읽히는 문장은 오류.
 *  낱말 앞이 한글이 아닐 때(「받아들이」는 아님) 자녀 · 자식 · 아들 · 딸 + 토씨, 「내 · 우리 · 제 아이」, 육아 · 양육 · 출산 · 임신, 「아이를 · 자녀를 키우 · 낳」. 「자녀궁」(궁 이름) · 「딸기」 · 「아이디어 · 아이돌 · 아이콘」은 아니다.
 */
export const CHILD_CLAIM = /(?<![가-힣])(?:자녀(?!궁)|자식|아들|딸(?!기|꾹))(?:가|이|를|을|와|과|의|에게|한테|들|도|는|은|로|으로|\s)|(?:내|우리|제) 아이(?!디어|돌|콘|템)|육아|양육|출산|임신|(?:아이|자녀)를 (?:키우|키워|낳)/g;
/** 자미 분류 낱말(INT-3 · G1): 「남두 · 북두」는 쓰지 않는다(뜻 없이 분류만 말함). */
export const ZIWEI_CLASS_BAN = /남두|북두/g;
export type ClaimProblem = { readonly rule: ClaimRule; readonly path: string; readonly sentence: string; readonly why: string };
/** lineArea: 나의 한 줄의 영역(7장 칸 line.*의 자리). 없으면 line.*은 올해 자리. */
/** assumed(ORD-1): 임의 기준(정오) 책 — 규칙 10(시주 · 확정 말)을 켠다. 시간 모름 책(A)은 myeongri.hasHour(없으면 ziwei.hasChart)로 규칙 10 시주 쪽만 켠다(INT-4.1). */
export type ClaimsInput = { readonly fortune: Fortune; readonly lineArea?: AreaId; readonly ziwei?: AnnualZiwei; readonly myeongri?: AnnualMyeongri; readonly assumed?: boolean;
  /**
   * INT-5.1(선택): 「뚜렷하게」를 성향 세기 말(측정 85 이상 — 「뚜렷하게 ○○」)로 쓰는 칸(howCheck.clearBandPaths). 그 칸에서 같은 마디 앞에 운 · 영역 이름이 없는
   *  「뚜렷하게」는 운 · 영역 세기로 보지 않는다(앞에 운 · 영역 이름이 있으면 그대로 본다 — 「돈 칸이 뚜렷하게 …」).
   */
  readonly bandPaths?: readonly string[] };

const LEVEL_WORD: Readonly<Record<string, number>> = { 조용: 0, 은은: 1, 보통: 2, 뚜렷: 3 };
export const LEVEL_NAME = ["조용", "은은", "보통", "뚜렷"] as const;
/**
 * 운 세기 말(R-2 · R-2.1 — 작가 지시 표 + 규칙 2 낱말): 세기 값마다 본문에 쓰는 말 하나. 조용 = 「크게 움직이지 않는」 · 은은 = 「은은하게」 · 뚜렷 = 「뚜렷하게」.
 *  R-2.1(INTERP-01 §32 1): 보통은 세기를 따로 말하지 않는다 — R-2의 「고르게」가 모든 운 · 달에 세기를 말하게 해 되풀이(C 35 · A 25번)를 낳았다.
 *  작가 지시(annualWriter)가 이 표를 그대로 싣고, 규칙 2가 이 말들도 세기 말로 알아보고 엔진 값과 대조한다.
 */
export const LEVEL_SAY: Readonly<Partial<Record<(typeof LEVEL_NAME)[number], string>>> = { 조용: "크게 움직이지 않는", 은은: "은은하게", 뚜렷: "뚜렷하게" };
/** 규칙 2가 더 알아보는 세기 말(LEVEL_SAY 가운데 세기 이름으로 시작하지 않는 말): 「크게 움직이지 않」 → 조용. */
const LEVEL_ADVERB_RE = /크게 움직이지 않/g;
const LEVEL_ADVERB: Readonly<Record<string, number>> = { "크게 움직이지 않": 0 };
/**
 * 영역 이름(본이름 · 칸 · 영역 꼴). 「돈 · 변화 · 컨디션 · 사람 · 사랑 · 일」은 흔한 낱말이라 「칸 · 영역」이 붙을 때,
 *  또는(R-2.1 ④) 주어 자리일 때(문장 · 마디 첫머리나 「과 · 와」로 이은 이름 — 「일과 사람이」 · 컨디션은 어디서든 「컨디션은 · 이 · 도」)만 영역으로 본다.
 */
const SUBJ = (w: string, j: string) => new RegExp(`(?:^|(?<=,\\s?)|(?<=(?:과|와) ))${w}(?=(?:${j})\\s)`, "g");
const AREA_ALIASES: readonly { readonly id: AreaId; readonly re: RegExp }[] = [
  { id: "work", re: /일·학업|(?<![가-힣])일 (?:칸|영역)/g }, { id: "work", re: SUBJ("일", "과|와|은|도") },
  { id: "money", re: /(?<![가-힣])돈 (?:칸|영역)/g }, { id: "money", re: SUBJ("돈", "과|와|은|이|도") },
  { id: "love", re: /사랑·인연|(?<![가-힣])사랑 (?:칸|영역)/g }, { id: "love", re: SUBJ("사랑", "과|와|은|이|도") },
  { id: "people", re: /사람·관계|(?<![가-힣])사람 (?:칸|영역)/g }, { id: "people", re: SUBJ("사람", "과|와|은|이|도") },
  { id: "condition", re: /컨디션 (?:칸|영역)/g }, { id: "condition", re: /(?<![가-힣])컨디션(?=(?:과|와|은|이|도)\s)/g },
  { id: "change", re: /(?<![가-힣])변화 (?:칸|영역)/g }, { id: "change", re: SUBJ("변화", "과|와|는|가|도") },
];
/** ③ 세기 말과 붙일 이름 사이에 이 말이 있으면 그 이름의 세기가 아니다(「일과 사람이 은은하게 움직일 뿐 나머지는 크게 움직이지 않아서」). */
const OTHERS = /나머지|다른 (?:영역|칸|운|달)|그 밖|그 외/;
/** 운 이름 — 긴 이름부터(「이동운」이 「변화·이동운」 안에서 잡히지 않게). */
const LUCK_NAMES = [...LUCKS].sort((a, b) => b.name.length - a.name.length);

/** PKG-1 01: 운 이름 뒤 「을 바탕으로 · 에 힘입어 · 을 타고 · 덕분에」 — 그 뒤 세기 말은 운이 아니라 주어 영역의 것(규칙 2). */
const LUCK_BASIS = /^[가-힣·]+운(?:과|와)?\s*(?:(?:을|를)\s*(?:바탕으로|토대로|타고|등에 업고)|에\s*힘입어|덕분에|의\s*힘으로)\s*$/;
/** PKG-1 01: 「좋은 달에 쌓은 것은 · 좋은 달에 벌어 둔 건」 — 좋은 달이 때를 말하는 꼴(뒤에 다른 주제말 은/는). 규칙 3 달 목록이 뒤 달을 좋은 달로 붙이지 않는다. */
const GOOD_ADVERB = /좋은 달에 [^,.]*?(?:것|건|일|힘|돈|흐름)(?:은|는) /;
/** PKG-1 01 규칙 5: 타로 이름 꼴 — 「로마 숫자 + 이름」 · 「이름 카드」(「달 카드」는 달 카드 — 뺌) · 영어 이름 · 타로 · 정방향/역방향 · 답의 카드 · 운명 카드 · 올해의 카드. */
const TAROT_PATS: readonly RegExp[] = [
  ...TAROT.flatMap(c => [new RegExp(`(?<![A-Za-z0-9])${c.roman} ${c.ko}`), ...(c.ko === "달" ? [] : [new RegExp(`(?<![가-힣])${c.ko} 카드`)]), new RegExp(`(?<![A-Za-z])${c.en}(?![A-Za-z])`, "i")]),
  /타로/, /정방향|역방향/, /답의 카드|운명 카드|올해의 카드/,
];
export const tarotHits = (S: string): string[] => [...new Set(TAROT_PATS.flatMap(re => { const m = re.exec(S); return m ? [m[0]] : []; }))];

type Ent = { readonly t: "luck"; readonly id: LuckId; readonly at: number } | { readonly t: "area"; readonly id: AreaId; readonly at: number };
type Ctx = { readonly month?: string; readonly area?: AreaId; readonly luck?: LuckId };

/** 「·」 앞뒤 빈칸을 없애 이름 꼴을 하나로(「인연 · 계약운」 = 「인연·계약운」), 굵게 표시는 뺀다. */
export const normalizeClaimText = (s: string): string => s.replace(/\*\*|__/g, "").replace(/\s*·\s*/g, "·");
const sentencesOf = (s: string): string[] => normalizeClaimText(s).split(/(?<=[.?!])\s+/).map(x => x.trim()).filter(Boolean);
/** 마디: 쉼표로 가른다(「8월에 힘을 모으고, 9월에는 쉬어 가요」). */
const clausesOf = (s: string): { readonly text: string; readonly from: number }[] => {
  const out: { text: string; from: number }[] = [];
  let from = 0;
  for (const part of s.split(/,\s*/)) { const i = s.indexOf(part, from); out.push({ text: part, from: i }); from = i + part.length; }
  return out;
};

function ctxOf(path: string, lineArea?: AreaId): Ctx {
  if (lineArea && path.startsWith("line.")) return { area: lineArea };
  const m = /^months\.cards\.(m\d+)\./.exec(path);
  if (m) return { month: m[1] };
  // INT-5: 10장 영역 쓰는 법 칸(use.areas.<영역>)도 그 영역 자리(옛 areas.<영역>.tip 자리와 같다).
  const a = /^(?:use\.)?areas\.(work|money|love|people|condition|change)\./.exec(path);
  if (a) return { area: a[1] as AreaId };
  const l = /^glance\.lucks\.([a-zA-Z]+)\./.exec(path);
  if (l) return { luck: l[1] as LuckId };
  return {};
}

function entitiesOf(s: string): Ent[] {
  const out: Ent[] = [], taken: [number, number][] = [];
  for (const l of LUCK_NAMES) {
    let i = s.indexOf(l.name);
    while (i >= 0) {
      if (!taken.some(([a, b]) => i >= a && i < b)) { out.push({ t: "luck", id: l.id, at: i }); taken.push([i, i + l.name.length]); }
      i = s.indexOf(l.name, i + 1);
    }
  }
  for (const a of AREA_ALIASES) for (const m of s.matchAll(a.re)) if (!taken.some(([x, y]) => m.index! >= x && m.index! < y)) out.push({ t: "area", id: a.id, at: m.index! });
  return out.sort((x, y) => x.at - y.at);
}

export function checkClaims(texts: readonly { readonly path: string; readonly text: string }[], input: ClaimsInput): ClaimProblem[] {
  const F = input.fortune, Y = F.yearUnit, out: ClaimProblem[] = [];
  /** 출생 시간 없는 책(A · B): assumed(B) · 명리 값 hasHour 없음 · 명리 값이 없으면 자미 명반 없음. */
  const noHour = input.assumed === true || (input.myeongri ? !input.myeongri.hasHour : input.ziwei ? !input.ziwei.hasChart : false);
  const unit = (k: string): FortuneUnit => F.months.find(m => m.key === k)!;
  const labelOf = (k: string) => unit(k).label;
  const rowSum = (m: FortuneUnit) => AREAS.reduce((n, a) => n + areaLevelOf(a.id, m.areas[a.id]), 0);
  const rowTop = F.months.filter(m => rowSum(m) === Math.max(...F.months.map(rowSum))).map(m => m.key);
  const area = (id: AreaId) => F.areas.find(a => a.id === id)!;
  const areaName = (id: AreaId) => AREAS.find(a => a.id === id)!.name;
  const luckName = (id: LuckId) => LUCKS.find(l => l.id === id)!.name;
  /**
   * ② 절기 · 간지 달 이름(R-2.1): 「대설·임자」 · 「임자 달」 · 「입추 무신의 8월」 → 그 달. 간지만으로는 「달 · 월」이 바로 뒤에 올 때만(그해 간지와 같은 달 간지가 있다 — 2027 정미년 · 7월 정미 달).
   *  절기 하나가 두 달이면(소한 — 1월 · 2028년 1월) 간지가 함께일 때만.
   */
  const termN = new Map<string, number>(); for (const u of F.months) termN.set(u.term, (termN.get(u.term) ?? 0) + 1);
  const NAMED = F.months.flatMap(u => [
    ...(u.term ? [{ key: u.key, re: new RegExp(`(?<![가-힣])${u.term}\\s*·?\\s*${u.ganjiKo}(?![가-힣])`, "g") }] : []),
    { key: u.key, re: new RegExp(`(?<![가-힣])${u.ganjiKo}\\s*(?:달|월)(?![가-힣])`, "g") },
    ...(u.term && termN.get(u.term) === 1 ? [{ key: u.key, re: new RegExp(`(?<![가-힣])${u.term}(?=[\\s·의]|$)`, "g") }] : []),
  ]);
  /** 「N월」 · 「2028년 1월」 → 달 key(그해 달력 달 · 다음 해 1월). 없는 달이면 null. 같은 달을 가까이서 두 번 부르면(「입추 무신의 8월」) 하나로. */
  const monthsIn = (s: string): { key: string | null; at: number; raw: string }[] => {
    const all = [...s.matchAll(/(?:(\d{4})년\s*)?(\d{1,2})월(?![가-힣]*\d)/g)].map(m => {
      const y = m[1] ? Number(m[1]) : F.year, n = Number(m[2]);
      return { key: F.months.find(u => u.calYear === y && u.calMonth === n)?.key ?? null, at: m.index!, raw: m[0] };
    }).concat(NAMED.flatMap(n => [...s.matchAll(n.re)].map(m => ({ key: n.key as string | null, at: m.index!, raw: m[0] })))).sort((a, b) => a.at - b.at);
    return all.filter((x, i) => !all.some((y, j) => j < i && y.key === x.key && x.at - y.at <= 12));
  };
  /** 영역에 닿은 올해 신호의 운(식상생재는 그 십성의 운). 조용한 영역(0점)은 세운 천간 · 지지 본기 십성의 운(SELECT §2 「조용이면 세운 십성 × 그 영역 장면」).
   *  R-2.1: 운 이름이 없는 은은 · 뚜렷 영역(운 이름 없는 신호만 닿음 — how.ts quietLuck)도 같은 바탕 운을 받는다(howCheck ③이 그 낱말을 요구하므로). */
  const areaLucks = (id: AreaId): LuckId[] => area(id).n === 0 ? [...new Set([TEN_GOD_LUCK[Y.stemGod], TEN_GOD_LUCK[Y.branchGod]])]
    : [...new Set([...Y.signals.filter(s => (s.areas[id] ?? 0) > 0).map(s => s.luck ?? (s.kind === "saeng" ? TEN_GOD_LUCK[s.ref.key as TenGod] : null)).filter((x): x is LuckId => !!x), ...(area(id).lucks.length ? [] : [TEN_GOD_LUCK[Y.stemGod], TEN_GOD_LUCK[Y.branchGod]])])];
  const luckIn = (u: FortuneUnit | null, id: LuckId) => (u ? u.lucks : F.lucks).find(l => l.id === id);
  const top = (ls: readonly { n: number }[]) => Math.max(0, ...ls.map(l => l.n));

  for (const { path, text } of texts) {
    const ctx = ctxOf(path, input.lineArea);
    const bad = (rule: ClaimRule, sentence: string, why: string) => out.push({ rule, path, sentence, why });
    const sents = sentencesOf(text);
    // ① 앞 문장의 달(R-2.1): 달이 없는 문장은 앞 문장의 달로도 읽는다 — 칸 · 올해 값과 어긋나도 그 달 값과 맞으면 통과.
    let prev: string[] = [];
    for (const S of sents) {
      const ents = entitiesOf(S), sMonths = monthsIn(S);
      const carried = sMonths.some(x => x.key) ? [] : prev;
      prev = [...new Set(sMonths.flatMap(x => (x.key ? [x.key] : [])))];
      const implicit: Ent | null = ctx.luck ? { t: "luck", id: ctx.luck, at: -1 } : ctx.area ? { t: "area", id: ctx.area, at: -1 } : null;
      const nearest = (at: number, from: number, to: number, kinds: readonly Ent["t"][] = ["luck", "area"]): Ent | null => {
        const inside = ents.filter(e => kinds.includes(e.t) && e.at >= from && e.at < to);
        const before = inside.filter(e => e.at < at).pop();
        if (before) return before;
        if (implicit && kinds.includes(implicit.t)) return implicit;
        return inside.find(e => e.at > at) ?? null;
      };

      // 낱말
      for (const m of S.matchAll(/조용(히|하|한|해|했)/g)) if (!/^조용한 (?:영역|칸)/.test(S.slice(m.index!))) bad("낱말", S, `「${m[0]}」 — 「조용」은 세기 낱말로만 쓴다`);
      for (const m of S.matchAll(/세기[는가]?\s*(약|중|강)(?![가-힣])|(?<![가-힣])(약|중|강)(?:하게|한)?\s*\([●○]/g)) bad("낱말", S, `옛 세기 낱말 「${m[0]}」(세기는 조용 · 은은 · 보통 · 뚜렷)`);
      for (const m of S.matchAll(ZIWEI_CLASS_BAN)) bad("낱말", S, `「${m[0]}」 — 자미 분류 낱말은 쓰지 않는다(별 뜻으로 말함 · G1)`);
      // 7 자녀
      for (const m of S.matchAll(CHILD_CLAIM)) bad("7 자녀", S, `「${m[0]}」 — 자녀 정보가 없는 책에서 자녀가 있다고 읽히는 말(궁 뜻은 「내가 키우고 돌보는 것」으로)`);
      // 10 시주 · 가정(ORD-1 · INT-4.1): 출생 시간 없는 책(A · B)에는 시주가 없다 · B(임의 기준 정오)는 원국 · 대운이 정오로 정한 가정이다.
      if (noHour) for (const m of S.matchAll(NOON_HOUR_CLAIM)) bad("10 가정", S, input.assumed ? `「${m[0]}」 — 임의 기준(정오) 책에는 시주가 없다(정오는 기둥을 정하는 데만 씀)` : `「${m[0]}」 — 출생 시간 모름 책에는 시주가 없다(6자로 푼다)`);
      if (input.assumed) for (const m of S.matchAll(NOON_SURE_CLAIM)) bad("10 가정", S, `「${m[0]}」 — 정오로 정한 가정의 원국 · 대운을 확정처럼 말함`);

      // 2 세기
      const marks = [...S.matchAll(/[●○]{3}/g)].map(m => ({ at: m.index!, v: [...m[0]].filter(c => c === "●").length, raw: m[0] }))
        .concat([...S.matchAll(/(조용|은은|보통|뚜렷)(?=\s*\(|이에요|예요|이라|해요|하게|한 |이고|으로|,|\.|$)/g)].filter(m => !/^조용한 (?:영역|칸)/.test(S.slice(m.index!))).map(m => ({ at: m.index!, v: LEVEL_WORD[m[1]], raw: m[1] })))
        .concat([...S.matchAll(LEVEL_ADVERB_RE)].map(m => ({ at: m.index!, v: LEVEL_ADVERB[m[0]], raw: m[0] })));
      const bandSlot = !!input.bandPaths?.some(p => path === p || path.startsWith(`${p}.`));
      for (const mk of marks.filter((x, i, a) => !a.some((y, j) => j < i && Math.abs(y.at - x.at) <= 3 && y.v === x.v))) {
        if (bandSlot && S.startsWith("뚜렷하게", mk.at)) {
          const c0 = clausesOf(S).find(c => mk.at >= c.from && mk.at <= c.from + c.text.length)!;
          if (!ents.some(e => e.at >= c0.from && e.at < mk.at)) continue;
        }
        // ③ 같은 마디의 가장 가까운 이름: 앞 이름이 다른 마디에 있고 같은 마디 뒤에 이름이 있으면 뒤 이름. 사이에 「나머지 · 다른 영역」이 있으면 붙이지 않는다.
        const cl = clausesOf(S).find(c => mk.at >= c.from && mk.at <= c.from + c.text.length)!;
        const e1 = nearest(mk.at, 0, S.length), after = ents.find(x => x.at > mk.at && x.at < cl.from + cl.text.length);
        // PKG-1 01(R-2.3 F 검사기 귀속): 「일·학업은 … 공부·도움운을 바탕으로 뚜렷하게」 — 운이 바탕 · 힘을 주는 말 뒤의 세기는 그 운이 아니라 주어 영역의 세기다.
        const e0 = e1 && e1.t === "luck" && e1.at >= 0 && e1.at < mk.at && LUCK_BASIS.test(S.slice(e1.at, mk.at)) ? ents.filter(x => x.t === "area" && x.at < e1.at).pop() ?? (ctx.area ? implicit : null) : e1;
        const e = e0 && e0.at >= 0 && e0.at < cl.from && e0.at < mk.at && after ? after : e0;
        if (!e) continue;
        if (e.at >= 0 && e.at < mk.at && OTHERS.test(S.slice(e.at, mk.at))) continue;
        // 세기가 붙는 달: 같은 마디에서 세기 표시 앞에 나온 달(없으면 같은 문장에서 앞에 나온 달)이 하나면 그 달, 아니면 칸의 달, 없으면 올해.
        const cmc = monthsIn(cl.text).filter(x => x.key && cl.from + x.at < mk.at), cms = sMonths.filter(x => x.key && x.at < mk.at);
        const cm = cmc.length ? cmc : cms;
        const miss = (mkey: string | null): string | null => {
          if (e.t === "luck") { const l = luckIn(mkey ? unit(mkey) : null, e.id); return l && l.level !== mk.v ? `${luckName(e.id)} ${mkey ? labelOf(mkey) : "올해"} ${LEVEL_NAME[l.level]} — 글은 「${mk.raw}」` : null; }
          const lv = mkey ? areaLevelOf(e.id, unit(mkey).areas[e.id]) : area(e.id).level;
          return lv !== mk.v ? `${areaName(e.id)} ${mkey ? labelOf(mkey) : "올해"} ${LEVEL_NAME[lv]} — 글은 「${mk.raw}」` : null;
        };
        // 달이 여럿이면(「1월 · 8월 · 11월에 뚜렷」) 달마다 본다. 달이 없으면 칸의 달 · 올해 — 앞 문장의 달 값과 맞으면 통과(①).
        if (cm.length) for (const mkey of [...new Set(cm.map(x => x.key!))]) { const w = miss(mkey); if (w) bad("2 세기", S, w); }
        else { const w = miss(ctx.month ?? null); if (w && !carried.some(k => miss(k) === null)) bad("2 세기", S, w); }
      }

      // 1 순위 · 3 달 목록
      const resty = (t: string) => /부딪|충|압박|쉬어|쉼|쉬는/.test(t);
      for (const cl of clausesOf(S)) {
        const cMonths = monthsIn(cl.text).filter(x => x.key);
        const end = cl.from + cl.text.length;
        const monthsOrCtx = cMonths.length ? [...new Set(cMonths.map(x => x.key!))] : ctx.month ? [ctx.month] : [];
        const listCheck = (list: readonly string[], what: string, needAll: boolean) => {
          for (const k of monthsOrCtx) if (!list.includes(k)) bad("3 달 목록", S, `${labelOf(k)}은 ${what}(${list.map(labelOf).join(" · ") || "없음"})에 없다`);
          if (needAll && cMonths.length && !ctx.month && list.length > new Set(cMonths.map(x => x.key)).size && cMonths.every(x => list.includes(x.key!)))
            bad("3 달 목록", S, `${what}은 비긴 ${list.length}달(${list.map(labelOf).join(" · ")}) — 글은 ${cMonths.map(x => x.raw).join(" · ")}만`);
        };
        for (const sm of cl.text.matchAll(/가장\s*|제일\s*|1위|으뜸/g)) {
          const at = cl.from + sm.index!, rest = cl.text.slice(sm.index! + sm[0].length);
          // 「가장 진한 줄」 — 달 칸 그림의 한 줄(그 달 여섯 영역 세기의 합)이 가장 큰 달. 비기면 모두.
          if (/^(진한|밝은|짙은)\s*줄/.test(rest)) { listCheck(rowTop, "가장 진한 줄(그 달 영역 세기 합)", true); continue; }
          const cls = sm[0].startsWith("1위") || sm[0].startsWith("으뜸") ? "strength" : /^(세|센|강|크|큰|커|높|두드러)/.test(rest) ? "strength" : /^(밝|진하|진한|진해|짙)/.test(rest) ? "bright" : /^자주/.test(rest) ? "freq" : /^(좋|편안|든든)/.test(rest) ? "good" : /^많/.test(rest) ? "many" : null;
          if (!cls) continue;
          const tgt = cls === "bright" || cls === "freq" ? nearest(at, cl.from, end, ["area"]) ?? nearest(at, 0, S.length, ["area"])
            : cls === "strength" ? nearest(at, cl.from, end) ?? nearest(at, 0, S.length)
            : ents.find(e => e.t === "area" && e.at >= cl.from && e.at < end) ?? (ctx.area ? implicit : null);
          if (monthsOrCtx.length && (cls !== "strength" || !tgt || tgt.t === "area")) {
            // 달을 말하는 마디: 영역이면 그 영역의 좋은 달, 아니면 가장 좋은 달 · 쉬어 갈 달.
            if (tgt?.t === "area") listCheck(area(tgt.id).bestMonths, `${areaName(tgt.id)}의 ${AREAS.find(a => a.id === tgt.id)!.best}`, true);
            else if (resty(cl.text)) listCheck(F.rest, "쉬어 갈 달", true);
            else if (cls === "good" || cls === "many") listCheck(F.best, "가장 좋은 달", true);
            continue;
          }
          if (!tgt) continue;
          const u = ctx.month && !cMonths.length ? unit(ctx.month) : cMonths.length === 1 ? unit(cMonths[0].key!) : null;
          if (tgt.t === "luck") {
            const ls = u ? u.lucks : F.lucks, me = ls.find(l => l.id === tgt.id);
            if (me && me.n < top(ls)) bad("1 순위", S, `${luckName(tgt.id)} ${me.n}점 — ${u ? u.label : "올해"} 1위는 ${ls.filter(l => l.n === top(ls)).map(l => l.name).join(" · ")}(${top(ls)}점)`);
          } else if (cls === "freq") {
            const cnt = (id: AreaId) => F.months.filter(m => areaLevelOf(id, m.areas[id]) > 0).length, mx = Math.max(...AREAS.map(a => cnt(a.id)));
            if (cnt(tgt.id) < mx) bad("1 순위", S, `${areaName(tgt.id)} 조용 아닌 달 ${cnt(tgt.id)} — 가장 잦은 영역은 ${AREAS.filter(a => cnt(a.id) === mx).map(a => a.name).join(" · ")}(${mx}달)`);
          } else if (cls === "strength") {
            const lv = (id: AreaId) => (u ? areaLevelOf(id, u.areas[id]) : area(id).level), mx = Math.max(...AREAS.map(a => lv(a.id)));
            if (lv(tgt.id) < mx) bad("1 순위", S, `${areaName(tgt.id)} ${LEVEL_NAME[lv(tgt.id)]} — ${u ? u.label : "올해"} 가장 센 영역은 ${AREAS.filter(a => lv(a.id) === mx).map(a => a.name).join(" · ")}(${LEVEL_NAME[mx]})`);
          }
        }
        // 「가장」 없이 달 목록을 말하는 마디
        if (cMonths.length && !/가장|제일|1위|으뜸/.test(cl.text)) {
          // ⑥ R-2.2: 마디에 영역 이름이 없으면 같은 문장 앞 마디의 주어 영역(사이에 「나머지 · 다른 영역」이 없을 때) → 칸의 영역.
          const subj = ents.filter(e => e.t === "area" && e.at < cl.from).pop(), subjArea = subj && !OTHERS.test(S.slice(subj.at, cl.from)) ? subj : null;
          const areaHere = ents.find(e => e.t === "area" && e.at >= cl.from && e.at < end) ?? (/좋은 달|움직임이 큰/.test(cl.text) ? subjArea ?? (ctx.area ? implicit : null) : null);
          // PKG-1 01(R-2.3 C 검사기 귀속): 「좋은 달에 쌓은 것은 9월에 …」 — 「좋은 달에」가 때를 말하고 뒤 달은 다른 주제말(은/는) 뒤에 오면 그 달은 좋은 달 목록이 아니다.
          const goodAdv = GOOD_ADVERB.exec(cl.text), afterAdv = !!goodAdv && cMonths.every(x => x.at >= goodAdv.index + goodAdv[0].length);
          if (afterAdv && !/쉬어 갈 달|쉬어 가|한 박자 쉬/.test(cl.text)) { /* 좋은 달 목록 대조 없음 */ }
          else if (/좋은 달|움직임이 큰 달/.test(cl.text) && areaHere?.t === "area") listCheck(area(areaHere.id).bestMonths, `${areaName(areaHere.id)}의 ${AREAS.find(a => a.id === areaHere.id)!.best}`, false);
          else if (/쉬어 갈 달|쉬어 가|한 박자 쉬/.test(cl.text)) listCheck(F.rest, "쉬어 갈 달", false);
          else if (/좋은 달|좋은 신호가[^,]*모이|힘을 모으/.test(cl.text)) listCheck(F.best, "가장 좋은 달", false);
        }
        // 「N월부터 M월까지 내리 진한 · 밝은」
        const rg = /(\d{1,2})월부터\s*(\d{1,2})월까지[^,.]*?(내리|줄곧|계속)[^,.]*?(진|밝)/.exec(cl.text);
        const ra = rg ? nearest(cl.from + rg.index, 0, S.length, ["area"]) : null;
        if (rg && ra?.t === "area") for (let n = Number(rg[1]); n <= Number(rg[2]); n++) {
          const u = F.months.find(m => m.calYear === F.year && m.calMonth === n);
          if (u && areaLevelOf(ra.id, u.areas[ra.id]) === 0) bad("3 달 목록", S, `${areaName(ra.id)} ${u.label}은 조용 — 「${rg[1]}월부터 ${rg[2]}월까지 내리」가 아니다`);
        }
      }

      // 4 운 있음
      for (const e of ents.filter((x): x is Extract<Ent, { t: "luck" }> => x.t === "luck")) {
        const cl = clausesOf(S).find(c => e.at >= c.from && e.at < c.from + c.text.length)!;
        // 운이 붙는 달: 같은 마디의 달 → 같은 문장에서 운보다 앞에 나온 달(R-2.1 ③ — 뒤 마디의 「좋은 달은 6월, 쉬어 갈 달은 8월」은 그 운의 달이 아니다) → 칸의 달.
        const cm = monthsIn(cl.text).filter(x => x.key), sm = sMonths.filter(x => x.key && x.at < e.at);
        const ks = [...new Set(cm.length ? cm.map(x => x.key!) : sm.length ? sm.map(x => x.key!) : ctx.month ? [ctx.month] : [])];
        // ① 달이 없는 문장은 앞 문장의 달에 그 운이 있으면 통과.
        const inCarried = !ks.length && carried.some(k => luckIn(unit(k), e.id));
        if (ks.length) { for (const k of ks) if (!luckIn(unit(k), e.id)) bad("4 운 있음", S, `${luckName(e.id)}은 ${labelOf(k)}에 없다(그달 운: ${unit(k).lucks.map(l => l.name).join(" · ")})`); }
        else if (inCarried) continue;
        else if (ctx.area) { if (!areaLucks(ctx.area).includes(e.id)) bad("4 운 있음", S, `${luckName(e.id)}은 올해 ${areaName(ctx.area)}에 닿은 운이 아니다(닿은 운: ${areaLucks(ctx.area).map(luckName).join(" · ") || "없음"})`); }
        else if (!luckIn(null, e.id)) bad("4 운 있음", S, `${luckName(e.id)}은 올해 운이 아니다(올해 운: ${F.lucks.map(l => l.name).join(" · ")})`);
      }

      // 5 타로(PKG-1 01): 작가 글에 타로 카드 이름 꼴이 나오면 문제 — 카드는 읽는 중에 뽑히고 해석은 재료 조립(02)이 맡는다.
      for (const hit of tarotHits(S)) bad("5 타로", S, `「${hit}」 — 작가는 카드를 모른다(카드는 고르는 순간 뽑힌다)`);
    }
  }
  if (input.ziwei) out.push(...checkZiweiClaims(texts, input.ziwei));
  if (input.myeongri) out.push(...checkFillClaims(texts, input.myeongri));
  if (input.ziwei) out.push(...checkCrossClaims(texts, annualCrossOf(F, input.ziwei)));
  return out;
}

// ---------- 8 채움 ----------
/** 판정 낱말(마디 안). 빈칸 채움을 먼저 본다 — 빈칸 낱말이 있으면 그 마디의 「채우 · 채워」는 빈칸 채움 주장이다. */
const FILL_WORDS: readonly { readonly kind: FillKind; readonly re: RegExp }[] = [
  { kind: "빈칸 채움", re: /빈칸|비어 있던|처음 들여|없던 [가-힣()]+ 기운/ },
  { kind: "채움", re: /채워|채우|채움|채운/ },
  { kind: "보탬", re: /보태|보탬|보탠/ },
  { kind: "흘림", re: /흘려|흘러|흘림|흘리|빠져나가|빠져나와/ },
  { kind: "넘침", re: /넘쳐|넘치|넘침|더 짙(?:게|어|은|고)/ },
  { kind: "더함", re: /더해|더함|더하|더한/ },
];
const EL_WORD: Readonly<Record<string, FiveElement>> = { 목: "WOOD", 나무: "WOOD", 화: "FIRE", 불: "FIRE", 토: "EARTH", 흙: "EARTH", 금: "METAL", 쇠: "METAL", 수: "WATER", 물: "WATER" };
/** 기운 낱말: 「목(나무)」 · 「나무 기운 · 목 기운」 · 「불로 · 물 쪽으로」(흘림의 받는 쪽). 맨 「불꽃 · 나무처럼」 같은 비유는 기운이 아니다. */
const EL_RES: readonly RegExp[] = [/(?<![가-힣])(목|화|토|금|수)\((?:나무|불|흙|쇠|물)\)/g, /(?<![가-힣])(나무|불|흙|쇠|물|목|화|토|금|수) ?기운/g, /(?<![가-힣])(나무|불|흙|쇠|물)(?:로|으로|쪽)(?![가-힣])/g];
const NEGATED = /기보다|않|아니/;
const FILL_DEF = /^(?:빈칸 채움|채움|보탬|흘림|넘침|더함)(?:은|는|이란|이라는 건|이라는 것은) [^.]*(?:셈|뜻|말|일)이에요\.?$/;
const QUIET_CLAIM = /크게 바뀌지 않|결이 (?:한쪽으로 )?쏠리지 않|아무 (?:일|변화)|건드리지 않|채우거나 [^,.]*않|타고난 결 그대로/;
const FILL_KO: Readonly<Record<FiveElement, string>> = { WOOD: "목", FIRE: "화", EARTH: "토", METAL: "금", WATER: "수" };

/** 채움 주장 대조(규칙 8). texts = 생성 글(2장 단계 칸만 본다). */
export function checkFillClaims(texts: readonly { readonly path: string; readonly text: string }[], m: AnnualMyeongri): ClaimProblem[] {
  const out: ClaimProblem[] = [];
  const yp = m.yearPillar, c = m.dayun.cycle, bf = m.dayun.state === "transition" ? m.dayun.before : null;
  const srcOfChar = (ch: string): FillSource[] => [...(ch === yp.stem || ch === yp.branch ? ["세운" as const] : []), ...(c && (ch === c.stem || ch === c.branch) ? ["대운" as const] : []), ...(bf && (ch === bf.stem || ch === bf.branch) ? ["전환 전 대운" as const] : [])];
  const rows = m.fill.map(f => ({ ...f, source: fillSourceOf(f.by) }));
  const has = (k: FillKind, els: ReadonlySet<FiveElement>, srcs: ReadonlySet<FillSource>) => rows.some(r => r.kind === k && (!els.size || els.has(r.element) || (!!r.flow && els.has(r.flow.from))) && (!srcs.size || srcs.has(r.source)));
  /** 마디 하나의 채움 주장(⑦ — 두 번 읽는다: 먼저 단계마다 값으로 받쳐진 기운 낱말 있는 판정을 모으고, 기운 낱말 없는 요약을 그 단계와 함께 본다). */
  type FillClaim = { readonly path: string; readonly S: string; readonly t: string; readonly inFill: boolean; readonly kinds: readonly { readonly k: FillKind; readonly neg: boolean }[]; readonly els: ReadonlySet<FiveElement>; readonly srcs: ReadonlySet<FillSource>; readonly fillAsAdd: boolean };
  const claims: FillClaim[] = [];
  for (const { path, text } of texts) {
    if (!path.startsWith("flow.steps.")) continue;
    const inFill = path.startsWith("flow.steps.fill.");
    for (const S of sentencesOf(text)) {
      if (/니다\.?$/.test(S)) continue;
      // PKG-1 01(R-2.3 C · F 검사기 귀속): 「채움은 … 맞춰 보는 셈이에요」 — 판정 낱말이 주어인 뜻풀이 문장은 판정이 아니다.
      if (FILL_DEF.test(S)) continue;
      if (inFill && QUIET_CLAIM.test(S) && m.plan.rings.length) out.push({ rule: "8 채움", path, sentence: S, why: `「${QUIET_CLAIM.exec(S)![0]}」 꼴인데 책 값에 고리 ${m.plan.rings.length}개(${m.plan.rings.map(r => `${r.source} ${r.char} ${r.kinds.join("·")}`).join(" / ")})` });
      for (const cl of clausesOf(S)) {
        const t = cl.text, kinds: { k: FillKind; neg: boolean }[] = [];
        for (const w of FILL_WORDS) {
          const hit = w.re.exec(t);
          if (!hit || (w.kind === "채움" && kinds.some(x => x.k === "빈칸 채움"))) continue;
          // 부정은 그 판정 낱말 바로 뒤에서 본다(「채우기보다 더하는 쪽」 = 채움 부정 · 더함 긍정, 「더해지지도 않아서」 = 더함 부정).
          kinds.push({ k: w.kind, neg: NEGATED.test(t.slice(hit.index, hit.index + hit[0].length + 10)) });
        }
        if (!kinds.length) continue;
        const els = new Set<FiveElement>(EL_RES.flatMap(re => [...t.matchAll(re)].map(x => EL_WORD[x[1]])));
        if (!inFill && !els.size) continue;
        const srcs = new Set<FillSource>([
          ...(/올해|세운|정미|그해/.test(t) ? ["세운" as const] : []), ...(/대운|지금 10년|십 년/.test(t) ? (m.dayun.state === "transition" && /전환 전/.test(t) ? ["전환 전 대운" as const] : ["대운" as const]) : []),
          ...[...t.matchAll(/\(([甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥])\)/g)].flatMap(x => srcOfChar(x[1])),
        ]);
        // ⑤ R-2.1: 「채워지」(채워지는 · 채워져)는 보탬 값이 있을 때 보탬 풀이로 본다(「모자란 쪽이 채워지는 판」 — 보탬도 적던 기운이 채워지는 것).
        claims.push({ path, S, t, inFill, kinds, els, srcs, fillAsAdd: /채워지|채워져/.test(t) && has("보탬", els, srcs) });
      }
    }
  }
  const stepOf = (path: string) => path.split(".").slice(0, 3).join(".");
  const backed = new Map<string, Set<FillKind>>();
  for (const c of claims) if (c.els.size) for (const { k, neg } of c.kinds) if (!neg && has(k, c.els, c.srcs)) { const b = backed.get(stepOf(c.path)) ?? new Set<FillKind>(); b.add(k); backed.set(stepOf(c.path), b); }
  for (const c of claims) {
    const bad = (why: string) => out.push({ rule: "8 채움", path: c.path, sentence: c.S, why });
    for (const { k, neg } of c.kinds) {
      if (k === "채움" && !neg && c.fillAsAdd) continue;
      const ok = has(k, c.els, c.srcs), elKo = [...c.els].map(e => FILL_KO[e]).join("·") || "기운 낱말 없음", srcKo = [...c.srcs].join("·") || "출처 낱말 없음";
      // ⑦ R-2.2: 기운 낱말 없는 요약은 같은 단계에서 값으로 받쳐진 같은 판정(「채워지」는 보탬 · 더함도)과 함께 읽는다.
      if (!neg && !ok && !c.els.size) { const b = backed.get(stepOf(c.path)); if (b && (b.has(k) || (k === "채움" && /채워지|채워져/.test(c.t) && (b.has("보탬") || b.has("더함"))))) continue; }
      if (!neg && !ok) bad(`${k} 주장(${elKo} · ${srcKo}) — 책 값 채움 줄: ${rows.filter(r => r.kind === k).map(r => `${r.source} ${r.char} ${FILL_KO[r.element]}${r.flow ? `(${FILL_KO[r.flow.from]}→)` : ""}`).join(" / ") || "없음"}`);
      if (neg && ok && c.els.size) bad(`${k}이 없다고 함(${elKo} · ${srcKo}) — 책 값에는 있음`);
    }
  }
  return out;
}

// ---------- 6 자미 ----------
const alt = (xs: readonly string[]) => [...xs].sort((a, b) => b.length - a.length).join("|");
const M_KO = new Map(MUTAGENS.map(m => [MUTAGEN_NAMES[m].ko, m] as const));
/** 주성 14(「자미두수」의 자미는 별이 아니다). */
const S_KO = new Map(MAJOR_STARS.map(x => [STAR_NAMES[x].ko, x] as const));
/** 궁 이름(교우궁 = 엔진 노복궁). 신궁은 칸이 아니라 표시라 대조하지 않고, 시간 없음 낱말 검사에만 든다. */
const P_KO = new Map<string, PalaceId>([...PALACES.map(x => [PALACE_NAMES[x].ko, x] as const), ["교우궁", "nobok"]]);
/** ⑧ R-2.2: 「자미에서 · 자미로는 · 자미 쪽 · 자미 풀이 · 자미두수」의 자미는 풀이 이름이다(「명리에서도 … 자미에서도」). 별 자미는 「자미가 · 자미는 · 화권이 붙은 자미 · 자미에 화권이」. */
const ZIWEI_SYSTEM_AFTER = "두수|에서|에선|로는|로도|로 보|쪽|풀이";
const M_ = `(?<![가-힣])(${alt([...M_KO.keys()])})`, S_ = `(?<![가-힣])(${alt([...S_KO.keys()]).replace(/(^|\|)자미(?=\||$)/, `$1자미(?!${ZIWEI_SYSTEM_AFTER})`)})(?!두수)`, P_ = `(?<![가-힣])(${alt([...P_KO.keys()])})`;
const J = "(?:이|가|은|는|도|의)?";
/** 주장 꼴 — 각 꼴은 (사화 · 별 · 궁 · 유년 · 대한) 가운데 무엇을 잇는지와 잡는 자리. */
const ZW_CLAIMS: readonly { readonly kind: "ms" | "sp" | "mp" | "life" | "dec"; readonly re: RegExp; readonly order: readonly ("m" | "s" | "p")[] }[] = [
  { kind: "ms", re: new RegExp(`${M_}(?:이|가) 붙은 ${S_}`, "g"), order: ["m", "s"] },
  { kind: "ms", re: new RegExp(`${M_}${J} ${S_}(?:에|에게) 붙`, "g"), order: ["m", "s"] },
  { kind: "ms", re: new RegExp(`${S_}(?:에|에게) ${M_}${J} 붙`, "g"), order: ["s", "m"] },
  { kind: "ms", re: new RegExp(`(?<![가-힣])${M_} ${S_}(?![가-힣])`, "g"), order: ["m", "s"] },
  { kind: "ms", re: new RegExp(`${S_} ${M_}(?![가-힣])`, "g"), order: ["s", "m"] },
  { kind: "sp", re: new RegExp(`${S_}${J} ${P_}에 (?:있|앉)`, "g"), order: ["s", "p"] },
  { kind: "mp", re: new RegExp(`${M_}${J} ${P_}에 (?:떨어|실려|실리|붙|있|앉)`, "g"), order: ["m", "p"] },
  { kind: "life", re: new RegExp(`${P_}${J} (?:올해 |그해 )?유년\\s?명궁`, "g"), order: ["p"] },
  { kind: "life", re: new RegExp(`유년\\s?명궁${J} ${P_}`, "g"), order: ["p"] },
  /** 「복덕궁이 대한이라 · 대한이에요」(토씨 뒤) — 「대한민국」 같은 낱말은 아님. */
  { kind: "dec", re: new RegExp(`${P_}${J} (?:지금 )?대한(?=[이은는의에을도]|[\\s,.]|$)`, "g"), order: ["p"] },
  { kind: "dec", re: new RegExp(`(?<![가-힣])대한${J} ${P_}`, "g"), order: ["p"] },
];
/** 시간 없는 책에서 쓰면 안 되는 낱말(값이 없는 것) — 궁 이름 · 맨 「궁」 · 명반 · 유년 명궁. */
const NO_CHART_WORD = new RegExp(`${P_}|신궁|명반|유년\\s?명궁|(?<![가-힣])궁(?=[\\s에이은는을의,.]|$)`);

/** 자미 주장 대조(규칙 6). texts = 생성 글 + (있으면) 코드 글. */
export function checkZiweiClaims(texts: readonly { readonly path: string; readonly text: string }[], z: AnnualZiwei): ClaimProblem[] {
  const out: ClaimProblem[] = [];
  const starOf = (m: MutagenId) => z.mutagens.find(x => x.mutagen === m)?.star ?? null;
  const palaceOfStar = (s: MajorStarId): PalaceId | null => z.chart?.palaces.find(p => p.majors.includes(s))?.id ?? null;
  const ko = { m: (m: MutagenId) => MUTAGEN_NAMES[m].ko, s: (s: string) => STAR_NAMES[s as MajorStarId].ko, p: (p: PalaceId) => PALACE_NAMES[p].ko };
  for (const { path, text } of texts) {
    for (const S of sentencesOf(text)) {
      const bad = (why: string) => out.push({ rule: "6 자미", path, sentence: S, why });
      if (!z.chart) {
        const w = NO_CHART_WORD.exec(S);
        if (w) bad(`출생 시간 없는 책인데 「${w[0]}」 — 명반 · 궁 값이 없다`);
        // 시간 없음이라도 사화 → 별은 본다.
      }
      for (const c of clausesOf(S)) {
        for (const k of ZW_CLAIMS) {
          for (const m of c.text.matchAll(k.re)) {
            const got: { m?: MutagenId; s?: MajorStarId; p?: PalaceId } = {};
            k.order.forEach((t, i) => { const v = m[i + 1]; if (t === "m") got.m = M_KO.get(v); else if (t === "s") got.s = S_KO.get(v); else got.p = P_KO.get(v); });
            if (k.kind === "ms" && got.m && got.s && starOf(got.m) !== got.s) bad(`${ko.m(got.m)} ${ko.s(got.s)} — 책 값은 ${ko.m(got.m)} ${starOf(got.m) ? ko.s(starOf(got.m)!) : "없음"}`);
            if (!z.chart) continue;
            if (k.kind === "sp" && got.s && got.p && palaceOfStar(got.s) !== got.p) bad(`${ko.s(got.s)} → ${ko.p(got.p)} — 책 명반에서 ${ko.s(got.s)}는 ${palaceOfStar(got.s) ? ko.p(palaceOfStar(got.s)!) : "주성 칸 없음"}`);
            if (k.kind === "mp" && got.m && got.p) { const want = z.mutagens.find(x => x.mutagen === got.m)?.palace ?? null; if (want !== got.p) bad(`${ko.m(got.m)} → ${ko.p(got.p)} — 책 값은 ${want ? ko.p(want) : "없음"}`); }
            if (k.kind === "life" && got.p && z.chart.lifePalace !== got.p) bad(`유년 명궁 ${ko.p(got.p)} — 책 값은 ${ko.p(z.chart.lifePalace)}`);
            if (k.kind === "dec" && got.p && z.chart.decadal?.palace !== got.p) bad(`대한 ${ko.p(got.p)} — 책 값은 ${z.chart.decadal ? ko.p(z.chart.decadal.palace) : "없음(첫 대한 전)"}`);
          }
        }
      }
    }
  }
  return out;
}

// ---------- 운명 카드 이름 예외(SELECT §8) ----------
/**
 * 불안 · 예언 검사에서 운명 카드 이름(한국어 · 영어 · 로마 숫자)을 뺀다 — 「XIII 죽음」 같은 카드 이름이 예언 금지(fear)에 걸리지 않게. annualSlots PROPHECY는 그대로 두고 글을 가린 뒤 부른다.
 * 어디서나: 「로마 숫자 + 이름」 · 「이름 카드」 · 영어 이름(PKG-1: 운명 카드 칸은 없다 — 이름 꼴 자체는 규칙 5 타로가 문제로 낸다). 맨 「죽음」은 그대로 걸린다.
 */
export function maskTarotNames(path: string, text: string): string {
  let t = text;
  for (const c of TAROT) {
    t = t.split(`${c.roman} ${c.ko}`).join("□카드").split(`${c.ko} 카드`).join("□카드").split(c.en).join("□카드");
  }
  return t;
}
export function checkProphecyExceptTarot(texts: readonly { readonly path: string; readonly text: string }[], callName: string): SlotProblem[] {
  return checkProphecy(texts.map(t => ({ path: t.path, text: maskTarotNames(t.path, t.text) })), callName);
}

// ---------- 9 결합 ----------
const CROSS_WORD: Readonly<Record<CrossRelation, RegExp>> = { 겹침: /겹치|겹쳐|겹친|겹침|함께 가리키|같은 쪽을 가리키|같은 곳을 가리키/, 엇갈림: /엇갈|어긋/ };
const M_ALL = new RegExp(M_, "g"), S_ALL = new RegExp(S_, "g"), P_ALL = new RegExp(P_, "g");
const LEVEL_ALL = /(?<![가-힣])(조용|은은|보통|뚜렷)/g;

/** 결합 사실 대조(규칙 9). texts = 생성 글(결합 칸만 본다). */
export function checkCrossClaims(texts: readonly { readonly path: string; readonly text: string }[], c: AnnualCross): ClaimProblem[] {
  const out: ClaimProblem[] = [];
  const nameOf = (id: AreaId) => AREAS.find(a => a.id === id)!.name;
  for (const { path, text } of texts) {
    if (!isCrossPath(path)) continue;
    const t = normalizeClaimText(text).trim();
    if (!t) continue;
    const glance = path.startsWith("glance."), area = glance ? c.glance : (/^areas\.([a-z]+)\.cross/.exec(path)?.[1] as AreaId | undefined) ?? null;
    const j = area ? c.areas.find(x => x.area === area) ?? null : null;
    const bad = (why: string, sentence = t) => out.push({ rule: "9 결합", path, sentence, why });
    if (!j || (glance && j.kind !== "overlap")) {
      bad(!c.hasChart ? "출생 시간 없는 책인데 결합 문장 — 궁을 몰라 결합이 없다" : glance ? "1장 한 줄인데 겹침 영역이 없다(억지 공통점 금지)" : `${nameOf(area!)}에 결합이 없는데 결합 문장`);
      continue;
    }
    // 관계 낱말: 판정 관계 낱말(또는 관계 꼴)이 있어야 하고, 다른 관계 낱말은 부정이 아니면 오류.
    const other = CROSS_WORD[j.relation === "겹침" ? "엇갈림" : "겹침"];
    if (!CROSS_WORD[j.relation].test(t) && !t.includes(j.phrase)) bad(`관계 낱말 없음 — 판정은 ${j.relation}(「${j.phrase}」)`);
    for (const S of sentencesOf(t)) for (const cl of clausesOf(S)) {
      const m = other.exec(cl.text);
      if (m && !NEGATED.test(cl.text.slice(m.index, m.index + m[0].length + 10))) bad(`「${m[0]}」 — 판정은 ${j.relation}(${j.phrase})`, S);
    }
    // 사화 · 별 · 궁: 그 결합을 만든 값만(관계를 만들지 않은 사화 · 다른 궁은 3장 몫).
    // mixed(INT-4.1): 같은 영역의 화기도 함께 말한다 — 그 화기의 사화 · 별 · 궁 이름도 허용.
    const said = [...j.stars, ...j.gi];
    const ms = new Set(said.map(x => x.mutagenKo)), ss = new Set(said.map(x => x.starKo));
    const mHit = [...t.matchAll(M_ALL)].map(m => m[1]), sHit = [...t.matchAll(S_ALL)].map(m => m[1]);
    for (const m of new Set(mHit)) if (!ms.has(m)) bad(`사화 「${m}」 — 이 결합의 사화는 ${[...ms].join(" · ")}`);
    for (const x of new Set(sHit)) if (!ss.has(x)) bad(`별 「${x}」 — 이 결합의 별은 ${[...ss].join(" · ")}`);
    for (const m of new Set([...t.matchAll(P_ALL)].map(x => x[1]))) { const id = P_KO.get(m); if (!id || !said.some(x => x.palace === id)) bad(`궁 「${m}」 — 이 결합의 궁은 ${[...new Set(said.map(x => x.palaceKo))].join(" · ")}`); }
    if (j.mixed && !mHit.includes(MUTAGEN_NAMES.gi.ko)) bad(`같은 영역의 ${j.gi.map(x => `${x.mutagenKo} ${x.starKo}(${x.palaceKo})`).join(" · ")}를 함께 말하지 않음 — 겹침과 화기가 함께인 영역은 화기도 말한다`);
    // 영역 · 운 · 세기: 그 영역 값.
    const ents = entitiesOf(t), areasHit = [...new Set(ents.flatMap(e => (e.t === "area" ? [e.id] : [])))];
    for (const a of areasHit) if (a !== j.area) bad(`영역 「${nameOf(a)}」 — 이 결합의 영역은 ${j.name}`);
    if (glance && !areasHit.includes(j.area)) bad(`1장 한 줄에 영역 이름(${j.name})이 없다`);
    const lucks = new Set(j.myeongri.lucks.map(l => normalizeClaimText(l.name)));
    const luckHit = [...new Set(ents.flatMap(e => (e.t === "luck" ? [LUCKS.find(l => l.id === e.id)!.name] : [])))];
    for (const l of luckHit) if (!lucks.has(normalizeClaimText(l))) bad(`운 「${l}」 — ${j.name}에 닿은 운은 ${[...lucks].join(" · ") || "없음(조용)"}`);
    for (const m of new Set([...t.matchAll(LEVEL_ALL)].map(x => x[1]))) if (m !== j.myeongri.levelKo) bad(`세기 「${m}」 — ${j.name} 세기는 ${j.myeongri.levelKo}`);
    // 근거 둘의 낱말(§18).
    if (!mHit.length && !sHit.length) bad("자미 근거 낱말(사화 · 별 이름)이 없다 — 결합 문장은 근거 둘의 낱말을 모두 담는다");
    if (!luckHit.length && !/명리|세기|신호/.test(t) && ![...t.matchAll(LEVEL_ALL)].length) bad("명리 근거 낱말(세기 · 운 이름 · 명리 · 신호)이 없다 — 결합 문장은 근거 둘의 낱말을 모두 담는다");
  }
  return out;
}

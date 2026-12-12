/**
 * 해석 원칙 검사(INT-1 · INTERP-01 판 2 §1 · §2 · §3) — 시험과 신년 검사 도구(annualCheck → tools/paid/v2-mat31-check.ts)가 같은 함수를 쓴다.
 *  구간(sections.ts): 장마다 풀이 · 마무리 · 고정.
 *  ① 처방 문장(풀이 구간): 「~하세요 · ~해 보세요 · ~하면 좋아요 · ~두면 · ~해야 · 채우려면 · 균형을 위해」 꼴 — 패턴 표 PRESCRIPTION(잡을 예 · 오탐 아닌 예 · 알려진 오탐을 같이 둔다).
 *     처방 칸: 풀이 구간의 「해 볼 것」 칸(*.tip)은 칸 자체가 처방이다(INTERP-01 §8 — 11장 분기 계획으로 모은다).
 *     고르기 구간: 재료 종류 「쓰는 법」(타로 「조언」 칸 포함 — annualBrief T1_KIND)은 마무리 구간에서만 고른다(브리프를 받으면).
 *  ② 말투: 문장 끝 니다체 · 해요체 · 그 밖. 문단(칸 글 하나 — INT-3: 2장 단계 · 3장 별 칸은 결론 · 해설이 한 문단, sections paraKeyOf)마다 니다체 2문장까지 · 니다는 문단 앞쪽(해요 뒤에 니다 없음).
 *     R-2.2(INTERP-01 §37 2): 원리 칸(.why)을 지웠다 — 「원리 한 줄 둘」 · 「해설 니다 없음」(원리 칸 문단 전제)을 지우고, 사전 원리 문장(principleLines)과 비슷한(PRINCIPLE_SIMILAR 이상) 문장은
 *       어느 칸이든 「옮겨 적기」 경고(재료 · 사전 글은 무슨 일이 생기는지만 — 문장은 이 사람 장면으로 새로. 결합 칸은 「결합 되풀이」가 본다).
 *     R-2.2: 달 카드 한 줄(months.cards.*.line)은 카드 제목(짧은 명사구)이라 「니다 · 해요 밖」에서 빼고, 문장으로 끝나거나 빈칸 빼고 MONTH_TITLE_MAX자를 넘으면 「달 제목 꼴」 경고.
 *     코드 글: 값 선언 · 만든 방법 · 뒷장 고지 · 「이 책 읽는 법」(LAY-1 — INT-1 결정 2)은 모두 니다(오류). 10장 머리 글(쓰는 법)은 해요(오류).
 *  ③ 강조(emphasis.ts 표기): 풀이 · 마무리 장마다 굵게 2~4곳 · 밑줄 0~2곳. 밑줄은 「당신에게는 · {이름}에게는」으로 시작하는 구절만. 문장 전체 굵게 · 짝 없는 표기 금지.
 *     LAY-1: 굵게 수 = 화면이 그리는 굵게(emphasis.chapterBold — 장마다 처음 나오는 운 이름 + 칸의 「**」, 4곳까지)를 화면과 같은 차례(sections annualReadingOrder)로 센다. 시각 자료(목록) 안 칸은 넣지 않는다.
 *  ④ 보조(경고): 「~일 수도 있어요 · ~기 쉬워요」 장마다 상한 HEDGE_CAP · 「~기 쉬워요 · 쉬운」 칸마다 EASY_SLOT_CAP(INT-5.2) · 풀이 장마다 좋은 면 · 그늘이 둘 다(재료 종류 강점 · 조심 + 신호 꼬리표 good · rest — 브리프를 받으면).
 *     INT-5.3 R-2 전 경고(같은 층 · 관문 아님 — R-2 뒤 승격): 한 문장 「~기보다」 두 번 이상(RATHER_SENTENCE_CAP) · 보통 세기 말(LEVEL_PLAIN_RE — R-2.2: 「보통으로」에 더해 「보통 세기 · 세기는 보통」) · 결과 단정 「끊기지 않아요」 꼴(RESULT_FIX_RE — 경향 말 「덜 ~」로).
 *  ⑤ 글 / 그림 비율(chapterShare): 화면 측정(tools/paid/int1-ratio.ts)이 넘긴 블록 높이로 장마다 「해설 문단 높이 ÷ 장 높이」 — 목표 60~70%(관문 아님).
 *  ⑥ 길이: LENGTH_RANGE(비어 있음 — R-2 길이 시험 뒤 정함). 넘거나 모자라면 경고만.
 *  ⑦ 시각 자료(LAY-1): 장마다 본문 시각 자료 1개까지(화면 측정 · 렌더 시험이 센 수 — visualProblems, 오류) · 생성 글 안 점 기호(●○) = 오류(R-2.1 — 작가 지시가 막고 v17 두 권 0).
 * 장 자리(LAY-1): 칸 경로 → 장은 sections.ts 판 2 표(화면이 그리는 자리와 같음). 그리지 않는 칸(unshown · TOP 3 밖 운 한 줄 같은 order 밖 칸)은 보지 않는다.
 * 등급: 오류 · 경고. INT-1에서는 관문이 아니다 — 기존 관문(사실 · 모순 · 4층 · 깨진 문장 · 되풀이)만 막고, 이 검사는 기준선 파일로 남긴다(INT-4 · R-2 뒤 관문으로 올림).
 */
import { annualBoldPlan, emphasisParts, stripEmphasis } from "./emphasis";
import { ANNUAL_CHAPTERS, LINE_CH, MADE_CH, annualCh, annualChapterOf, annualReadingOrder, annualSlotPlace, paraKeyOf, type AnnualOrder, type ChapterRow, type Section } from "./sections";
import { bigrams, dice } from "./textSim";
import { annualMade, CODE_LINES, NOTICE_LINES, USE_LINES } from "./annualFixed";
import { READING_GUIDES } from "./guide";
import type { AnnualView } from "./annualView";
import type { Fortune } from "./fortune";
import { isCrossPath } from "./cross";

export type Grade = "오류" | "경고";
type T = { readonly path: string; readonly text: string };

// ───────── 문장 ─────────
/** 문장 나누기(표기를 뺀 글). 「.?!…」 뒤 빈칸에서 자른다. */
export const sentencesOf = (t: string): string[] => stripEmphasis(t).split(/(?<=[.?!…])\s+/).map(s => s.trim()).filter(Boolean);
/** 표기를 둔 채 문장 나누기(강조 검사 — 「…해요.**」처럼 표기가 마침표 뒤에 붙어도 자른다). */
const rawSentencesOf = (t: string): string[] => t.split(/(?<=[.?!…](?:\*\*|__)?)\s+/).map(s => s.trim()).filter(Boolean);
const tail = (s: string): string => s.trim().replace(/[\s"'”’」』)\]…~.!?,]+$/u, "");

// ───────── ① 처방 문장 ─────────
export type PrescriptionPattern = {
  readonly id: string; readonly name: string; readonly grade: Grade; readonly re: RegExp;
  /** 잡아야 하는 문장. */ readonly hit: readonly string[];
  /** 잡으면 안 되는 문장(오탐 시험). */ readonly miss: readonly string[];
  /** 이 패턴이 잡지만 처방이 아닌 꼴(알려진 오탐 — 시험이 「잡힌다」로 못 박아 둔다). */ readonly knownFp?: readonly string[];
};
/** 「~세요」 시킴은 줄기에 붙여 쓴다(두세요 · 보세요) — 띄어 쓴 「세요」는 「세다(강하다)」라 뺀다(「가장 세요」 · 민재 시안 오탐).
 *  「이세요」는 이름씨 뒤 높임 「이다」(편이세요 · 분이세요)만 빼고, 「줄이세요 · 붙이세요 · 움직이세요」 같은 시킴은 잡는다(재료 조사에서 놓친 12건). 「계세요」(있다 높임)는 뺀다. */
/** 「~어 봐요」(해 보기 권유)는 앞 낱말이 「-아/-어」 꼴(걸어 · 해 · 써 · 맞춰 · 모아 — 받침 없고 ㅏ ㅐ ㅓ ㅕ ㅘ ㅙ ㅝ로 끝남)일 때만.
 *  「달리 봐요 · 보조로 봐요 · 들어섰다고 봐요 · 다정하게 봐요 · 영화를 봐요」(보다 = 여기다 · 눈으로 보다)는 뺀다 — 재료 「뜻」 7건 오탐에서 고침. 토씨 · 부사 「가 · 와 · 서 · 나 · 다 · 더 · 거 · 저 · 너」도 뺀다. */
const TRY_VOWEL = new Set([0, 1, 4, 6, 9, 10, 14]), TRY_NOT = new Set([..."가와서나다더거저너"]);
const isConnective = (c: string): boolean => { const i = c.charCodeAt(0) - 0xac00; return i >= 0 && i < 11172 && i % 28 === 0 && TRY_VOWEL.has(Math.floor(i / 28) % 21) && !TRY_NOT.has(c); };
export const PRESCRIPTION: readonly PrescriptionPattern[] = [
  { id: "command", name: "~세요 · ~마세요(시킴)", grade: "오류", re: /(?<=[가-힣])(?<!계|(?:편|분|사람|타입|쪽|성격|스타일|때|거|것)이)세요(?![가-힣?])/,
    hit: ["월급날 아침에 저축 몫이 먼저 옮겨지도록 자동이체를 걸어 두세요.", "하루 일과 사이에 아무것도 하지 않는 십 분을 넣어 보세요.", "무리해서 약속을 잡지 마세요.", "여럿이 하는 일에서는 내가 낸 기여를 회의록에 남기세요.", "중간 연락은 꼭 필요할 때로 줄이세요.", "평소 의견을 그대로 말하되 근거 하나를 붙이세요.", "생활비 통장만은 따로 떼어 두고 나머지 안에서 움직이세요."],
    miss: ["유나님은 차분한 편이세요.", "요즘 많이 바쁘세요?", "부모님은 집에 계세요.", "누르면 카드가 뒤집혀요.", "일·학업이 뚜렷(●●●)으로 올해 여섯 영역 중 가장 세요.", "불 기운이 세요."],
    knownFp: ["유나님은 요즘 바쁘세요."] },
  { id: "try", name: "~어 봐요(권유)", grade: "오류", re: /([가-힣])\s봐요(?![가-힣])/,
    hit: ["오늘 저녁엔 한 번 걸어 봐요.", "작은 일부터 맡아 봐요."],
    miss: ["친구들은 나를 다정하게 봐요.", "주말마다 영화를 봐요.", "노트 정리법이나 공부 앱을 자꾸 바꿔 보게 돼요.", "그 비중은 학파마다 달리 봐요.", "학파마다 무게가 달라 보조로 봐요.", "이 단계에 세우면 관대에 들어섰다고 봐요.", "친구가 봐요."],
    knownFp: ["공부 앱을 번갈아 써 봐요."] },
  { id: "good-if", name: "~면 좋아요", grade: "오류", re: /면\s(?:더\s|참\s|훨씬\s)?좋(?:아요|겠어요|습니다|을 거예요)/,
    hit: ["떠오른 장면을 바로 적어 두면 좋아요.", "미리 정해 두면 더 좋아요."],
    miss: ["친구들이 좋아하는 모습이 또렷한 해예요.", "봄이 오면 기분이 좋아지는 사람이에요."] },
  { id: "keep-if", name: "~두면(해 두기 조건)", grade: "오류", re: /(?<![가-힣])두면(?![가-힣])/,
    hit: ["늘어난 벌이와 함께 새로 생긴 지출도 나란히 적어 두면, 이 끌림을 내 쪽으로 쓸 수 있어요.", "일상의 웃긴 장면을 짧은 글로 모아 두면 콘텐츠로 피어나요."],
    miss: ["시험을 앞두면 잠이 얕아지는 편이에요.", "두 사람 사이의 거리가 움직여요."] },
  { id: "must", name: "~해야 해요(의무)", grade: "오류", re: /야\s?(?:해요|돼요|합니다|됩니다)(?![가-힣])|야\s(?:덜|더|비로소)\s/,
    hit: ["새 일은 하루 생각한 뒤 답해야 해요.", "몸부터 챙겨야 덜 흔들려요."],
    miss: ["마감을 지켜야 하는 날이 이어져요.", "끝까지 해내야 직성이 풀리는 사람이에요."] },
  { id: "to-fill", name: "~려면(채우려면 · 쓰려면)", grade: "오류", re: /려면(?![가-힣])/,
    hit: ["비어 있는 물 기운을 채우려면 쉬는 시간을 먼저 잡아요.", "이 운을 잘 쓰려면 기록이 먼저예요."],
    miss: ["끌려가면서도 마음은 앞을 봐요.", "그려 보면 선이 또렷한 사람이에요."],
    knownFp: ["떠나려면 늘 마음이 무거워지는 편이에요."] },
  { id: "remedy", name: "균형을 위해 · 채우기 위해(보완 목적)", grade: "오류", re: /(?:균형|보완|조화)을\s?위(?:해|한)|(?:채우|메우|맞추)기\s?위(?:해|한)/,
    hit: ["균형을 위해 물가를 걷는 시간을 넣어요.", "모자란 기운을 채우기 위해 아침 루틴을 바꿔요."],
    miss: ["물이 불의 균형을 잡아 주는 판이에요.", "조화로운 판이라 한쪽으로 크게 기울지 않아요."] },
  { id: "better", name: "~는 게 · 편이 좋아요 · 덜 ~해요", grade: "오류", re: /(?:는|은|기)\s?(?:게|것이|편이|쪽이)\s(?:더\s)?(?:좋아요|좋습니다|좋겠어요|나아요|낫습니다|안전해요|덜\s[가-힣]+요)/,
    hit: ["쉬어 갈 달에는 새로 벌이기보다 생긴 흐름을 정리하는 편이 덜 흔들려요.", "큰 결정은 하루 미루는 게 좋아요."],
    miss: ["혼자 있는 시간이 좋아지는 해예요.", "정리하는 힘이 큰 편이에요."],
    knownFp: ["유나는 혼자 있는 게 좋아요."] },
  { id: "benefit-if", name: "~면 덜 지쳐요(이득 조건)", grade: "오류", re: /면[^.!?,]{0,18}덜\s(?:지쳐요|흔들려요|부딪혀요|서운해요|후회해요|피곤해요|힘들어요|헤매요)/,
    hit: ["욕심나는 일일수록 드는 시간과 돈을 표로 적어 본 뒤 고르면 덜 흔들려요.", "미리 말해 두면 덜 부딪혀요."],
    miss: ["기운이 모이면 일이 한결 수월해지는 달이에요.", "덜 익은 과일처럼 아직 단단한 판이에요."] },
  { id: "dont", name: "~지 말고 · ~지 마요(말림)", grade: "오류", re: /지\s?(?:말고|마요|말아요|맙시다)(?![가-힣])/,
    hit: ["쉬는 날은 남들 일정에 맞추지 말고, 덜 붐비는 평일 하루를 쉬는 날로 잡아요.", "혼자 버티지 말아요."], miss: ["말이 많지 않고 행동으로 보여 주는 사람이에요."],
    knownFp: ["가지 말고 머물라는 말을 자주 듣는 사람이에요."] },
  { id: "recommend", name: "권해요 · 추천해요", grade: "오류", re: /(?:권해요|권합니다|추천해요|추천합니다|권하고 싶어요)/,
    hit: ["올해는 짧은 여행을 권해요."], miss: ["누가 권하면 거절을 잘 못 하는 편이에요."] },
  { id: "enough", name: "~면 돼요 · 충분해요", grade: "오류", re: /면\s?(?:돼요|됩니다|충분해요|충분합니다)(?![가-힣])/,
    hit: ["분기마다 하나면 충분해요.", "오늘은 한 줄만 적으면 돼요."], miss: ["8월이 되면 돈 칸이 진해져요.", "하나면 하나, 둘이면 둘로 끝까지 가는 사람이에요."] },
  { id: "soft-if", name: "~면 편해요 · 가벼워져요(이득 조건 — 약함)", grade: "경고", re: /면[^.!?,]{0,18}(?:편해요|가벼워져요|수월해져요|오래가요|쉬워져요)(?![가-힣])/,
    hit: ["미리 적어 두고 시작하면 마음이 가벼워져요."], miss: ["몸이 가벼워지는 달이에요."],
    knownFp: ["봄이 오면 몸이 한결 가벼워져요."] },
  { id: "permit", name: "~해도 괜찮아요 · 충분해요(허락 · 권유 — 약함)", grade: "경고", re: /도\s?(?:괜찮아요|충분해요|괜찮습니다|충분합니다)(?![가-힣])/,
    hit: ["돌아가며 나눠 내자고 먼저 제안해도 괜찮아요.", "맞는 것만 골라 들어도 충분해요."], miss: ["괜찮다는 말을 자주 듣는 사람이에요."],
    knownFp: ["흔들려도 괜찮아요."] },
  { id: "easier", name: "~는 게 편해요(권유 — 약함)", grade: "경고", re: /(?:는|은|기)\s?(?:게|편이|쪽이)\s(?:더\s)?편해요(?![가-힣])/,
    hit: ["밥값은 처음 만날 때 가볍게 정해 두는 게 편해요."], miss: ["편한 사람과 있을 때 말이 많아져요."],
    knownFp: ["사람 많은 곳보다 혼자 있는 게 편해요."] },
  { id: "timing", name: "~기 좋아요 · ~기 좋은 달(시기 권유 — 운세 말투)", grade: "경고", re: /기\s좋(?:아요|습니다|고(?![가-힣])|은\s(?:달|때|해|날|시기))/,
    hit: ["첫발은 돈 칸이 뚜렷해지는 7월에 떼기 좋고, 9월에는 정리해요.", "8월은 시작하기 좋은 달이에요."], miss: ["보기 좋게 정리된 책상을 좋아하는 사람이에요."] },
  { id: "nominal", name: "~하기.(이름꼴 시킴)", grade: "경고", re: /(?<!이야|분위|시|용|일|향|열|온|날|얘|인)기$/,
    hit: ["10월엔 서류를 정리하고, 11월엔 몸을 챙기기"], miss: ["올해는 흐름이 바뀌는 시기", "웃음으로 자리를 띄우는 분위기"] },
];
/** 패턴 하나가 문장(표기 뺀 글)에 걸리는가. 「try」는 토씨 뒤 「봐요」를 뺀다. 「nominal」은 문장 끝(마침표 앞)만 본다. */
export function prescriptionMatch(p: PrescriptionPattern, sentence: string): string | null {
  const s = stripEmphasis(sentence);
  if (p.id === "nominal") { const e = tail(s); return p.re.test(e) ? e.slice(-6) : null; }
  if (p.id === "try") { for (const m of s.matchAll(new RegExp(p.re.source, "g"))) if (isConnective(m[1])) return m[0]; return null; }
  const m = s.match(p.re);
  return m ? m[0] : null;
}
export function prescriptionHits(sentence: string): { readonly id: string; readonly grade: Grade; readonly at: string }[] {
  return PRESCRIPTION.flatMap(p => { const at = prescriptionMatch(p, sentence); return at ? [{ id: p.id, grade: p.grade, at }] : []; });
}
/** 처방 칸(해 볼 것): *.tip · INT-5 10장 쓰는 법 칸(use.areas.* · use.year · use.self — 옛 areas.*.tip · flow.tip · traits.tip 자리, 칸 자체가 쓰는 법). */
export const isTipPath = (path: string): boolean => /(^|\.)tip(\.text)?$/.test(path) || /^use\./.test(path);
/** 「해설 니다 없음」 경고에서 빼는 칸(INT-5.1 덕짱 결정 — 10장 쓰는 법 칸 · 13장 결합 쌍 · 자미 한 문장: 「해 볼 것」과 같은 해요체 칸). 다른 칸의 규칙은 그대로. */
export const isUseTonePath = (path: string): boolean => /^use\./.test(path) || /^line\.(how|star)$/.test(path);

// ───────── ② 말투 ─────────
export type Tone = "니다" | "해요" | "그 밖";
/** 받침 ㅂ(합 · 습 · 입 · 됩 …). */
const hasB = (c: string | undefined): boolean => !!c && c >= "가" && c <= "힣" && (c.charCodeAt(0) - 0xac00) % 28 === 17;
/** 문장 끝 말투. 니다체 = 받침 ㅂ 글자 + 니다 · 니까(합니다 · 입니다 · 습니까). 해요체 = 요 · 죠. 그 밖 = 한다체 · 이름꼴 · 낱말 줄. */
export function toneOf(sentence: string): Tone {
  const e = tail(stripEmphasis(sentence));
  if (/니[다까]$/.test(e) && hasB(e.at(-3))) return "니다";
  if (/[요죠]$/.test(e)) return "해요";
  return "그 밖";
}
/** 니다체 상한(문단마다). */
export const NIDA_MAX_PER_PARA = 2;

// ───────── ③ 강조 ─────────
export const BOLD_RANGE = [2, 4] as const;
export const UNDER_MAX = 2;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 밑줄 자리: 「당신에게는 · {이름}에게는 · {이름}님에게는」(+ 「~에게선 · ~에게도 · ~의 판에서는」)으로 시작하는 구절. */
export const underTurn = (callName: string): RegExp => new RegExp(`^(?:당신|${escapeRe(callName)}님?)(?:에게(?:는|선|도)?|의 판(?:에서는|에는|에선))`);

// ───────── ④ 보조 ─────────
/** 말끝 흐림(「맞히려 하지 않는다」 §1.1-5). */
export const HEDGE: readonly { readonly id: string; readonly re: RegExp }[] = [
  { id: "~ㄹ 수도 있어요", re: /수도\s?있(?:어요|습니다|고|는|을|죠|지)/g },
  { id: "~기 쉬워요", re: /기\s?쉬(?:워요|운|워서|워|웠|울|습니다|우니)/g },
  { id: "~지도 몰라요", re: /지도\s?(?:몰라요|모릅니다|모르)/g },
];
/** 장마다 말끝 흐림 상한(INT-1 결정 — 시안 두 권 분포를 보고 정함, 보고서 §4). 넘으면 경고. */
export const HEDGE_CAP = 2;
export const hedgeCount = (t: string): number => HEDGE.reduce((n, h) => n + [...stripEmphasis(t).matchAll(h.re)].length, 0);
/** 「~기 쉬워요 · 쉬운」 칸마다 상한(INT-5.2 · INTERP-01 §28 — 한 칸에 두 번이면 같은 말끝이 붙어 읽힘). 장 상한 HEDGE_CAP은 그대로. 넘으면 경고. */
export const EASY_SLOT_CAP = 1;
const EASY_RE = HEDGE.find(h => h.id === "~기 쉬워요")!.re;
export const easyCount = (t: string): number => [...stripEmphasis(t).matchAll(EASY_RE)].length;
/** INT-5.3 a: 한 문장에 「~기보다」 상한(두 번이면 비교가 겹쳐 읽힘 — 「키우기보다 … 내기보다」). 넘으면 경고. */
export const RATHER_SENTENCE_CAP = 1;
export const ratherCount = (sentence: string): number => [...stripEmphasis(sentence).matchAll(/기보다/g)].length;
/**
 * INT-5.3 b: 운 세기 말 「보통으로」(「보통으로 닿 · 들 · 흐르 · 작용」) — 「보통」은 영역 · 운 세기 이름(fortune LEVEL_KO 조용 · 은은 · 보통 · 뚜렷)이지 본문 부사가 아니다.
 *  R-2.2(INTERP-01 §37 4 · 5 — 세기 말 경고): R-2.1부터 보통은 세기를 말하지 않는다(claimsCheck LEVEL_SAY) — 보통을 세기로 말하는 「보통 세기 · 세기는 보통 · 보통으로」를 모두 잡는다.
 *  「보통 때 · 보통은(대개) · 보통의 하루」는 세기 말이 아니다. 경고.
 */
export const LEVEL_PLAIN_RE = /(?<![가-힣])보통\s?세기|세기(?:가|는|도)?\s?보통(?![\s]?(?:때|날|사람))|(?<![가-힣])보통으로/g;
export const levelPlainCount = (t: string): number => [...stripEmphasis(t).matchAll(LEVEL_PLAIN_RE)].length;
/** PKG-1 01: 보통 세기 말을 허용하는 칸(5장 영역 머리). */
const AREA_LEAD_PATH = /^areas\.[a-z]+\.lead$/;
/** PKG-1 01: 「옮겨 적기」 경고에서 첫 뜻풀이 한 번을 빼는 용어(별 이름은 넣지 않는다 — 별 모습 · 그늘 문장은 경고 그대로). */
const DEF_TERMS = ["간지", "십성", "삼합", "반합", "방합", "육합", "원진", "충", "형", "파", "해", "대운", "세운", "월운", "조후", "일간", "오행", "천간", "지지", "빈칸 채움", "채움", "보탬", "흘림", "넘침", "더함", "신살", "귀인", "사화", "화록", "화권", "화과", "화기", "명궁", "궁", "대한", "유년"];
const TERM_DEF_RE = new RegExp(`^(?:여기서\\s|올해의?\\s|명리에서\\s|자미에서\\s)?(${[...DEF_TERMS].sort((a, b) => b.length - a.length).join("|")})(?:\\([^)]*\\))?(?:은|는|이란|란|이라는 건|이라는 것은|, 곧)\\s`);
/** 문장 머리(또는 「여기서 · 올해(의) · 명리에서 · 자미에서」 뒤)에서 주어로 쓰인 용어. 없으면 null. */
export const termDefOf = (s: string): string | null => TERM_DEF_RE.exec(stripEmphasis(s).trim())?.[1] ?? null;
/** INT-5.3 c: 결과 단정(보장 말 보충) — 「끊기 · 무너지 · 틀어지 · 어긋나 · 흔들리 · 망가지 + 지 않아요 / 않습니다」. 경향 말(「덜 ~」)로. 경고. */
export const RESULT_FIX_RE = /(?:끊기|무너지|틀어지|어긋나|흔들리|망가지)지\s?않(?:아요|습니다)/g;
export const resultFixHits = (t: string): string[] => [...stripEmphasis(t).matchAll(RESULT_FIX_RE)].map(m => m[0]);
/**
 * 세 경고(한 칸 글) — 1,878권 감사 · 시안 표가 같은 셈을 쓴다.
 * R-2(INTERP-01 §30 정할 것 1 (다)): 결과 단정(c)은 작가 글에만 건다 — 재료 원문 문장(material: 브리프 단위 글 · 사전 문장)에는 걸지 않는다(fix 빈 목록).
 *  재료 원문의 「흔들리지 않아요」 꼴은 성격 묘사라 약속 문장이 아니다. 작가가 그 꼴을 글에 옮겨 쓰면 그 글(checkInterpAnnual — 칸 글)에서 걸린다.
 */
export function r2Warnings(t: string, o: { readonly material?: boolean } = {}): { readonly rather: readonly string[]; readonly plain: number; readonly fix: readonly string[] } {
  return { rather: sentencesOf(t).filter(s => ratherCount(s) > RATHER_SENTENCE_CAP), plain: levelPlainCount(t), fix: o.material ? [] : resultFixHits(t) };
}

// ───────── ⑥ 길이 ─────────
type Range = readonly [number, number];
/** 권장 글자 수(INTERP-01 §3 · §13-5). R-2 길이 시험 뒤 정한다 — 지금은 비워 둔다(비어 있으면 보지 않는다). */
export const LENGTH_RANGE: { readonly annual: { readonly book: Range | null; readonly chapters: Readonly<Partial<Record<number, Range>>> } } = { annual: { book: null, chapters: {} } };

// ───────── 코드 글 ─────────
export type FixedRole = "value" | "made" | "back" | "guide" | "use" | "notice" | "label";
export type FixedText = { readonly ch: number; readonly path: string; readonly role: FixedRole; readonly text: string };
/** 코드 글 역할마다 써야 하는 말투(INTERP-01 §2). label · notice는 보지 않는다. */
export const FIXED_TONE: Readonly<Partial<Record<FixedRole, Tone>>> = { value: "니다", made: "니다", back: "니다", guide: "니다", use: "해요" };
/** 신년운 화면의 코드 글(작가가 쓰지 않는 글) — 말투 검사용. 장 번호는 판 2.2 차례(INT-2 — 영역 4 → 5, 3장 자미). label(낱말 줄 · 원국 계산 기준)은 말투를 보지 않는다. */
export function annualFixedTexts(v: Pick<AnnualView, "made" | "year" | "asOf" | "line" | "hasHour" | "ziwei">): FixedText[] {
  const g = READING_GUIDES.annual, m = annualMade(v);
  return [
    ...g.lines.map((l, i) => ({ ch: 1, path: `guide.lines.${i}`, role: "guide" as const, text: l.text })),
    { ch: 2, path: "code.touchLegend", role: "value", text: CODE_LINES.touchLegend },
    { ch: 5, path: "code.noSignal", role: "value", text: CODE_LINES.noSignal },
    ...(v.ziwei.hasChart ? [] : [{ ch: 3, path: "code.noTime", role: "notice" as const, text: NOTICE_LINES.noTime }]),
    { ch: 1, path: "code.tied", role: "value", text: CODE_LINES.tied },
    { ch: annualCh("올해를 쓰는 법"), path: "code.useHead", role: "use", text: USE_LINES.head },
    { ch: LINE_CH, path: "code.noLine", role: "notice", text: NOTICE_LINES.noLine },
    ...[...m.before, ...m.after].map(r => ({ ch: MADE_CH, path: `made.${r.key}`, role: (r.key === "chart" ? "label" : "made") as FixedRole, text: r.text })),
    { ch: MADE_CH, path: "made.back", role: "back", text: m.back },
  ];
}

// ───────── 묶음 ─────────
/** 성향(INT-5): MBTI · 성향 문장의 경향 말(howCheck ⑤ — 경고만). */
export type InterpGroup = "처방 문장" | "처방 칸" | "고르기 구간" | "말투" | "강조" | "보조" | "길이" | "시각 자료" | "성향";
export type InterpProblem = { readonly grade: Grade; readonly group: InterpGroup; readonly rule: string; readonly ch: number; readonly path: string; readonly why: string; readonly sentence?: string };
export type ChapterMetrics = {
  readonly n: number; readonly name: string; readonly section: Section; readonly drawn: boolean;
  /** 생성 글 글자 수(표기 · 고정 칸 뺌) · 문장 수 · 말투. */
  readonly chars: number; readonly sentences: number; readonly nida: number; readonly haeyo: number; readonly other: number;
  /** 처방 문장(오류 패턴 · 경고 패턴) · 처방 칸(해 볼 것). 풀이 밖 장도 센다(구간 판정은 problems). */
  readonly prescription: number; readonly prescriptionSoft: number; readonly tipSlots: number;
  readonly bold: number; readonly under: number; readonly hedge: number;
  /** 브리프 기준(없으면 null): 좋은 면 · 그늘 단위 수 · 고른 쓰는 법 수. */
  readonly light: number | null; readonly shade: number | null; readonly pickedUse: number | null;
  /** 코드 글 말투(니다 · 그 밖) — 말투 검사를 받는 코드 문장만. */
  readonly fixedNida: number; readonly fixedOther: number;
  /** LAY-1: 생성 글 안 점 기호(●○) 수 · 본문 시각 자료 수(화면 측정을 받으면 — 없으면 null). */
  readonly dots: number; readonly visuals: number | null;
};
export type InterpResult = { readonly problems: readonly InterpProblem[]; readonly chapters: readonly ChapterMetrics[] };

/** 브리프 칸(annualBrief) 가운데 이 검사가 읽는 꼴. */
export type BriefLike = { readonly slots: readonly { readonly path: string; readonly units: readonly { readonly id: string; readonly kind: string; readonly why: { readonly signal: string } }[] }[] };

export type InterpInput = {
  readonly texts: readonly T[];
  readonly callName: string;
  /** 고정 칸(표지 제목 · 이름 · 안내 · 뒷장 — bookRules FIXED_TEXT) 판정. 글자 수 · 말투에서 뺀다. */
  readonly isFixedSlot: (path: string) => boolean;
  readonly fixed?: readonly FixedText[];
  readonly brief?: BriefLike;
  readonly fortune?: Fortune;
  readonly range?: (typeof LENGTH_RANGE)["annual"];
  /** LAY-1: 화면이 그리는 차례(TOP 3 · 영역 · 성향 · 달 — sections annualOrderOf). 없으면 칸 파일 차례 · 칸 모두. */
  readonly order?: AnnualOrder;
  /** LAY-1: 화면이 센 장마다 본문 시각 자료 수(int1-ratio DOM · 렌더 시험). 없으면 보지 않는다. */
  readonly visuals?: Readonly<Record<number, number>>;
  /** INT-3: 사전 원리 문장(명리 · 자미 사전의 왜 — 니다) — 절마다 원리 한 줄 수를 센다. 없으면 원리 칸(why)만 센다. */
  readonly principleLines?: readonly string[];
};
/** 결합 칸의 사화 · 궁 정의 꼴(INT-4 — 3장 몫): 「화권은 힘이 붙는 표시예요」 · 「관록궁은 일을 보는 자리예요」. */
export const CROSS_DEFINITION = /(?<![가-힣])(?:화록|화권|화과|화기|[가-힣]{1,2}궁)(?:은|는|이란|란) [^.]*(?:뜻|표시|자리|칸)(?:이에요|예요|입니다|이다)\.?$/;
/** 원리 한 줄 비슷함 기준(사전 왜 문장 ↔ 글 니다 문장). */
export const PRINCIPLE_SIMILAR = 0.6;
/** 절 안 차례(화면 차례 — 결론 → 해설 → 네 별 × 내 결). */
const PARA_PART = (path: string): number => (/\.lead$/.test(path) ? 1 : /\.body$/.test(path) ? 2 : 3);
/** R-2.2: 달 카드 제목(months.cards.*.line — 짧은 명사구). 빈칸 빼고 이 글자 수를 넘거나 문장으로 끝나면 「달 제목 꼴」 경고. */
export const MONTH_TITLE_MAX = 25;
export const isMonthTitlePath = (path: string): boolean => /^months\.cards\.m\d+\.line$/.test(path);
/** 달 제목 꼴 문제(없으면 null): 문장 끝(니다 · 해요 · 마침표) · 길이. */
export function monthTitleProblem(text: string): string | null {
  const t = stripEmphasis(text).trim(), n = [...t.replace(/\s+/g, "")].length, tn = toneOf(t);
  if (tn !== "그 밖" || /[.?!]$/.test(t)) return `달 카드 제목이 문장으로 끝남(${tn === "그 밖" ? "마침표" : `${tn}체`}) — 짧은 명사구(「…달」)로`;
  if (n > MONTH_TITLE_MAX) return `달 카드 제목 ${n}자(빈칸 빼고 ${MONTH_TITLE_MAX}자까지)`;
  return null;
}

/** 칸 경로에 해 볼 것 자리가 따로 있으면(「areas.*.tip」처럼 칸보다 긴 꼴) 그 장, 없으면 null. */
const tipChapterOf = (path: string): ChapterRow | null => {
  const a = annualSlotPlace(path), t = annualSlotPlace(`${path}.tip`);
  return a && t && t.len > a.len ? t.row : null;
};

export function checkInterpAnnual(x: InterpInput): InterpResult {
  const out: InterpProblem[] = [];
  const add = (grade: Grade, group: InterpGroup, rule: string, ch: number, path: string, why: string, sentence?: string) => out.push({ grade, group, rule, ch, path, why, ...(sentence ? { sentence } : {}) });
  const turn = underTurn(x.callName);
  const by = new Map<number, { chars: number; sentences: number; nida: number; haeyo: number; other: number; rx: number; rxSoft: number; tips: number; bold: number; under: number; hedge: number; fNida: number; fOther: number; paras: number; nidaParas: number; gen: number; dots: number }>();
  const m = (n: number) => { let r = by.get(n); if (!r) by.set(n, (r = { chars: 0, sentences: 0, nida: 0, haeyo: 0, other: 0, rx: 0, rxSoft: 0, tips: 0, bold: 0, under: 0, hedge: 0, fNida: 0, fOther: 0, paras: 0, nidaParas: 0, gen: 0, dots: 0 })); return r; };
  // 화면이 그리는 칸만 · 화면 차례로(LAY-1 — sections 표 한 곳).
  const placed = annualReadingOrder(x.texts, x.order).filter(t => t.shown);
  // 굵게 = 화면이 그리는 굵게(emphasis.annualBoldPlan — 화면과 같은 함수 · 같은 칸 · 같은 차례).
  for (const b of annualBoldPlan(x.texts, x.order).values()) m(b.ch).bold += b.parts.filter(p => p.k === "bold").length;

  const paras = new Map<string, { ch: ChapterRow; parts: { path: string; sents: string[]; tones: Tone[] }[] }>();
  const plGrams = (x.principleLines ?? []).map(bigrams), termDefined = new Set<string>();
  for (const t of placed) {
    const ch = t.ch;
    const r = m(ch.n), fixedSlot = x.isFixedSlot(t.path), body = !fixedSlot;
    // 강조(표기는 모든 칸에서 본다 — 짝 없는 표기 · 문장 전체 굵게).
    const parts = emphasisParts(t.text), plainLeft = parts.filter(p => p.k === "plain").map(p => p.s).join("");
    if (/\*\*|__/.test(plainLeft)) add("오류", "강조", "짝 없는 표기", ch.n, t.path, "「**」 · 「__」 짝이 맞지 않는다");
    for (const p of parts) {
      if (p.k === "under") { r.under++; if (!turn.test(p.s.trim())) add("오류", "강조", "밑줄 자리", ch.n, t.path, `밑줄 「${p.s}」 — 「당신에게는 · ${x.callName}에게는」으로 시작하는 구절에만`); }
    }
    for (const raw of rawSentencesOf(t.text)) {
      const whole = tail(stripEmphasis(raw));
      for (const p of emphasisParts(raw)) if (p.k === "bold" && whole && tail(p.s) === whole) add("오류", "강조", "문장 전체 굵게", ch.n, t.path, "문장 전체가 굵게", stripEmphasis(raw));
    }
    if (!body) continue;
    r.gen++;
    // 글자 수 · 말투 · 처방 · 말끝 흐림(생성 글만).
    const sents = sentencesOf(t.text);
    r.chars += [...stripEmphasis(t.text)].length; r.sentences += sents.length; r.hedge += hedgeCount(t.text);
    const easy = easyCount(t.text);
    if (easy > EASY_SLOT_CAP) add("경고", "보조", "~기 쉬워요 칸 상한", ch.n, t.path, `「~기 쉬워요 · 쉬운」 한 칸에 ${easy}번(칸마다 ${EASY_SLOT_CAP}번까지)`);
    // INT-5.3 R-2 전 경고 셋(관문 아님).
    for (const s of sents) {
      const rc = ratherCount(s);
      if (rc > RATHER_SENTENCE_CAP) add("경고", "보조", "~기보다 문장 상한", ch.n, t.path, `한 문장에 「~기보다」 ${rc}번(문장마다 ${RATHER_SENTENCE_CAP}번까지)`, s);
      // PKG-1 01: 5장 영역 머리(areas.*.lead)는 세기 낱말 「보통」을 쓰는 자리 — 거기서만 허용, 다른 칸은 경고 그대로.
      if (levelPlainCount(s) && !AREA_LEAD_PATH.test(t.path)) add("경고", "보조", "보통 세기 말", ch.n, t.path, "보통을 세기로 말함(「보통 세기 · 세기는 보통 · 보통으로」 — R-2.1부터 보통은 세기를 말하지 않는다)", s);
      const fx = resultFixHits(s);
      if (fx.length) add("경고", "보조", "결과 단정", ch.n, t.path, `결과 단정 ${fx.map(f => `「${f}」`).join(" ")} — 경향 말(「덜 ~」)로`, s);
    }
    const tones = sents.map(toneOf);
    for (const tn of tones) { if (tn === "니다") r.nida++; else if (tn === "해요") r.haeyo++; else r.other++; }
    // 문단 말투(니다 상한 · 니다는 앞쪽 · 해설 니다 없음)는 문단 단위로 — 아래 paras에서(2장 단계 · 3장 별은 원리 한 줄 + 결론 + 해설이 한 문단).
    const pk = paraKeyOf(t.path), pg = paras.get(pk) ?? { ch, parts: [] };
    pg.parts.push({ path: t.path, sents, tones }); paras.set(pk, pg);
    // R-2.2: 달 카드 한 줄은 카드 제목(명사구 허용) — 니다 · 해요 밖에서 빼고 제목 꼴만 본다.
    if (isMonthTitlePath(t.path)) { const w = monthTitleProblem(t.text); if (w) add("경고", "말투", "달 제목 꼴", ch.n, t.path, w, stripEmphasis(t.text).trim()); }
    else if (ch.section !== "고정") tones.forEach((tn, i) => { if (tn === "그 밖" && !isTipPath(t.path) && !t.path.startsWith("plan.quarters")) add("경고", "말투", "니다 · 해요 밖", ch.n, t.path, `문장 끝이 니다 · 해요가 아님 「…${tail(sents[i]).slice(-8)}」`, sents[i]); });
    // R-2.2 옮겨 적기: 사전 원리 문장과 비슷한 문장(어느 칸이든 — 결합 칸은 아래 「결합 되풀이」가 본다).
    // PKG-1 01: 1 · 2 · 3장에서 용어(간지 · 십성 · 관계 · 채움 · 사화 · 궁 …)를 처음 풀어 주는 문장(「채움은 …」 · 「화록이란 …」 — 용어가 주어)은 그 용어마다 한 번 뺀다. 별 이름 문장(별 모습 · 그늘)은 그대로 경고.
    if (!isCrossPath(t.path)) for (const s0 of sents) if (plGrams.some(g => dice(g, bigrams(s0)) >= PRINCIPLE_SIMILAR)) {
      const term = ch.n <= 3 ? termDefOf(s0) : null;
      if (term && !termDefined.has(term)) { termDefined.add(term); continue; }
      add("경고", "보조", "옮겨 적기", ch.n, t.path, "사전 원리 문장과 비슷함 — 사전 · 재료 글은 무슨 일이 생기는지만, 문장은 이 사람 장면으로 새로", s0);
    }
    for (const s of sents) {
      const hs = prescriptionHits(s), hard = hs.filter(h => h.grade === "오류"), soft = hs.filter(h => h.grade === "경고");
      if (hard.length) r.rx++; else if (soft.length) r.rxSoft++;
      if (ch.section === "풀이" && hs.length) add(hard.length ? "오류" : "경고", "처방 문장", hs.map(h => h.id).join(" · "), ch.n, t.path, `풀이 구간 처방 꼴 ${hs.map(h => `「${h.at}」`).join(" ")}`, s);
    }
    if (isTipPath(t.path)) { r.tips++; if (ch.section === "풀이") add("오류", "처방 칸", "풀이 해 볼 것", ch.n, t.path, "풀이 구간의 「해 볼 것」 칸(마무리 구간 분기 계획으로 모은다 — INTERP-01 §8)"); }
    // 점 기호(●○)는 장 머리 시각 자료 안에만 — 글에서는 세기 말로(INTERP-01 §3). R-2.1: 오류(작가 지시가 막는다 — R-2 두 권 0).
    const dots = [...stripEmphasis(t.text).matchAll(/[●○]+/g)].length;
    if (dots) { r.dots += dots; if (ch.section !== "고정") add("오류", "보조", "글 안 점 기호", ch.n, t.path, `점 기호 ${dots}곳(●○는 시각 자료 안에만 — 글에서는 말로)`); }
  }

  // 문단 말투(문단 = paraKeyOf 묶음 · 화면 차례 결론 → 해설).
  for (const [pk, pg] of paras) {
    const ch = pg.ch, r = m(ch.n), parts = [...pg.parts].sort((a, b) => PARA_PART(a.path) - PARA_PART(b.path));
    const sents = parts.flatMap(p => p.sents), tones = parts.flatMap(p => p.tones);
    const nida = tones.filter(tn => tn === "니다").length;
    if (nida > NIDA_MAX_PER_PARA) add("오류", "말투", "니다 상한", ch.n, pk, `한 문단에 니다체 ${nida}문장(${NIDA_MAX_PER_PARA}문장까지)`);
    const firstHaeyo = tones.indexOf("해요");
    tones.forEach((tn, i) => { if (tn === "니다" && firstHaeyo >= 0 && i > firstHaeyo) add("오류", "말투", "니다는 앞쪽", ch.n, pk, "해요체 문장 뒤에 니다체(값 · 원리 니다는 문단 앞쪽)", sents[i]); });
    // R-2.2: 「해설 니다 없음」 · 「원리 한 줄 둘」은 원리 칸(.why) 전제라 지웠다(전부 해요체 — 사전 원리 문장 옮겨 적기는 칸마다 「옮겨 적기」).
    if (sents.length >= 2 && ch.section !== "고정") { r.paras++; if (nida) r.nidaParas++; }
  }

  // 결합 되풀이(INT-4 · INTERP-01 §23 — 경고): 결합 칸(1장 한 줄 · 5장 결합 문장)은 관계와 그 영역에서 보이는 모습만. 3장 칸 문장 · 사전 원리 문장과 비슷하거나(0.6 이상)
  //  사화 · 궁 정의 꼴(「화권은 … 표시예요」 · 「관록궁은 … 자리예요」)이면 사화 뜻 · 궁 설명을 3장에서 되풀이한 것이다.
  const zwSents = placed.filter(t => t.path.startsWith("ziwei.")).flatMap(t => sentencesOf(t.text)).map(s0 => ({ s: s0, g: bigrams(s0) }));
  for (const t of placed) if (isCrossPath(t.path)) for (const s0 of sentencesOf(t.text)) {
    const g = bigrams(s0), z = zwSents.find(q => dice(q.g, g) >= PRINCIPLE_SIMILAR), pl = plGrams.some(q => dice(q, g) >= PRINCIPLE_SIMILAR);
    if (z || pl || CROSS_DEFINITION.test(s0)) add("경고", "보조", "결합 되풀이", t.ch.n, t.path, z ? `3장 칸 문장과 비슷함(「${z.s.slice(0, 24)}…」 — 사화 뜻 · 궁 설명은 3장 몫)` : pl ? "사전 원리 문장과 비슷함(사화 뜻 · 궁 설명은 3장 몫)" : "사화 · 궁 정의 꼴(3장 몫)", s0);
  }

  // 코드 글 말투(역할마다 FIXED_TONE).
  for (const f of x.fixed ?? []) {
    const want = FIXED_TONE[f.role];
    if (!want) continue;
    const r = m(f.ch);
    for (const s of sentencesOf(f.text)) {
      const tn = toneOf(s);
      if (tn === "니다") r.fNida++; else r.fOther++;
      if (tn === want) continue;
      const who = f.role === "guide" ? "이 책 읽는 법(고정 글)" : f.role === "value" ? "코드 값 선언 · 원리" : f.role === "use" ? "마무리 머리 글" : "만든 방법 · 고지";
      add("오류", "말투", want === "니다" ? "코드 글 니다" : "코드 글 해요", f.ch, f.path, `${who} 문장이 ${tn}체(${want}체)`, s);
    }
  }

  // 장마다: 강조 개수 · 말끝 흐림 상한 · 시각 자료 수.
  for (const p of visualProblems(Object.entries(x.visuals ?? {}).map(([n, v]) => ({ n: Number(n), visuals: v })))) out.push(p);
  for (const ch of ANNUAL_CHAPTERS) {
    const r = by.get(ch.n);
    if (!r || !r.gen || ch.section === "고정" || !ch.drawn) continue;
    if (r.bold < BOLD_RANGE[0] || r.bold > BOLD_RANGE[1]) add("오류", "강조", "굵게 수", ch.n, `ch${ch.n}`, `굵게 ${r.bold}곳(${BOLD_RANGE[0]}~${BOLD_RANGE[1]}곳)`);
    if (r.under > UNDER_MAX) add("오류", "강조", "밑줄 수", ch.n, `ch${ch.n}`, `밑줄 ${r.under}곳(0~${UNDER_MAX}곳)`);
    if (r.hedge > HEDGE_CAP) add("경고", "보조", "말끝 흐림 상한", ch.n, `ch${ch.n}`, `「~일 수도 · ~기 쉬워요」 ${r.hedge}번(장마다 ${HEDGE_CAP}번까지)`);
  }

  // 브리프: 고르기 구간 · 좋은 면 / 그늘.
  const pick = new Map<number, { use: number; light: number; shade: number }>();
  if (x.brief) {
    const tag = new Map<string, { good: boolean; rest: boolean }>();
    if (x.fortune) for (const u of [x.fortune.yearUnit, ...x.fortune.months]) for (const s of u.signals) { const o = tag.get(s.text); tag.set(s.text, { good: (o?.good ?? false) || s.good, rest: (o?.rest ?? false) || s.rest }); }
    for (const sl of x.brief.slots) {
      const at = annualChapterOf(sl.path);
      if (!at) continue;
      // LAY-1: 카드 칸(영역 · 달)의 「쓰는 법」 단위는 그 칸의 해 볼 것 재료다(annualBrief — tip = 칸의 쓰는 법 단위). 해 볼 것 자리가 따로 있는 칸이면
      //  그 단위는 해 볼 것이 그려지는 장(10 · 11장 — 마무리)에서 본다. 해 볼 것 자리가 없는 칸(성향 · 큰 흐름 신호 …)은 칸의 장 그대로.
      const useAt = tipChapterOf(sl.path) ?? at;
      for (const u of sl.units) {
        const ch = u.kind === "쓰는 법" ? useAt : at;
        const p = pick.get(ch.n) ?? { use: 0, light: 0, shade: 0 };
        if (u.kind === "쓰는 법") { p.use++; if (ch.section !== "마무리") add("오류", "고르기 구간", "쓰는 법 · 조언은 마무리", ch.n, sl.path, `${u.id}(쓰는 법) — ${ch.section} 구간에서 골랐다`); }
        const g = tag.get(u.why.signal);
        if (u.kind === "강점" || g?.good) p.light++;
        if (u.kind === "조심" || g?.rest) p.shade++;
        pick.set(ch.n, p);
      }
    }
    for (const ch of ANNUAL_CHAPTERS) {
      const p = pick.get(ch.n);
      if (ch.section !== "풀이" || !p) continue;
      if (!p.light || !p.shade) add("경고", "보조", "좋은 면 · 그늘", ch.n, `ch${ch.n}`, !p.light && !p.shade ? "좋은 면 · 그늘 꼬리표가 둘 다 없다(재료 종류 · 신호 꼬리표 밖)" : !p.light ? "그늘만 있다(좋은 면 없음)" : "좋은 면만 있다(그늘 없음)");
    }
  }

  // 길이(경고 — 범위가 비어 있으면 보지 않는다).
  const range = x.range ?? LENGTH_RANGE.annual;
  const total = [...by.values()].reduce((n, r) => n + r.chars, 0);
  if (range.book && (total < range.book[0] || total > range.book[1])) add("경고", "길이", "책 글자 수", -1, "(책)", `${total}자 — 권장 ${range.book[0]}~${range.book[1]}자`);
  for (const [n, rg] of Object.entries(range.chapters)) { const c = by.get(Number(n))?.chars ?? 0; if (rg && (c < rg[0] || c > rg[1])) add("경고", "길이", "장 글자 수", Number(n), `ch${n}`, `${c}자 — 권장 ${rg[0]}~${rg[1]}자`); }

  const chapters: ChapterMetrics[] = ANNUAL_CHAPTERS.map((ch: ChapterRow) => {
    const r = by.get(ch.n), p = pick.get(ch.n);
    return {
      n: ch.n, name: ch.name, section: ch.section, drawn: ch.drawn,
      chars: r?.chars ?? 0, sentences: r?.sentences ?? 0, nida: r?.nida ?? 0, haeyo: r?.haeyo ?? 0, other: r?.other ?? 0,
      prescription: r?.rx ?? 0, prescriptionSoft: r?.rxSoft ?? 0, tipSlots: r?.tips ?? 0, bold: r?.bold ?? 0, under: r?.under ?? 0, hedge: r?.hedge ?? 0,
      light: x.brief ? p?.light ?? 0 : null, shade: x.brief ? p?.shade ?? 0 : null, pickedUse: x.brief ? p?.use ?? 0 : null,
      fixedNida: r?.fNida ?? 0, fixedOther: r?.fOther ?? 0, dots: r?.dots ?? 0, visuals: x.visuals ? x.visuals[ch.n] ?? 0 : null,
    };
  });
  return { problems: out, chapters };
}

// ───────── ⑤ 글 / 그림 비율 ─────────
export type ShareKind = "글" | "그림 안 글" | "해 볼 것" | "그림" | "목록" | "인용" | "공유" | "소제목" | "근거 접기" | "머리" | "표시";
export type ShareBlock = { readonly kind: ShareKind; readonly h: number };
export type ShareChapter = { readonly n: number; readonly section: Section; readonly h: number; readonly blocks: readonly ShareBlock[] };
export const TEXT_SHARE_TARGET = [0.6, 0.7] as const;
/** 화면 data-block → 비율 종류. lead · text = 해설 · 해석 문단(글). sub = 소제목(LAY-1 — 내용 분모에는 넣고 글 분자에는 넣지 않는다). */
export const SHARE_KIND: Readonly<Record<string, ShareKind>> = { lead: "글", text: "글", tip: "해 볼 것", figure: "그림", list: "목록", quote: "인용", share: "공유", sub: "소제목" };
export type ShareResult = {
  readonly n: number; readonly section: Section; readonly h: number; readonly by: Readonly<Record<ShareKind | "빈틈", number>>;
  /** 글 ÷ 장 높이(장 기준 — 참고 값) · 그림 안 해석 글까지 · 해 볼 것까지 · 그림 ÷ 장 높이 · 글 ÷ (글 + 그림 · 표 · 목록 · 인용 · 공유 · 해 볼 것 · 소제목)(내용 기준 — 빈틈 · 머리 · 접기 뺌, INT-1 결정 3: 관문으로 올릴 때 이 값). */
  readonly text: number; readonly textInner: number; readonly textTip: number; readonly figure: number; readonly ofContent: number;
  readonly inTarget: boolean | null;
};
/** 장마다 「해설 문단 높이 ÷ 장 높이」(text) 외 참고 비율. 빈틈 = 장 높이 − 블록 높이 합(블록 사이 간격 · 카드 여백 · 칩 줄). inTarget은 풀이 · 마무리 장만(고정 장은 null). */
export function chapterShare(c: ShareChapter): ShareResult {
  const by = { 글: 0, "그림 안 글": 0, "해 볼 것": 0, 그림: 0, 목록: 0, 인용: 0, 공유: 0, 소제목: 0, "근거 접기": 0, 머리: 0, 표시: 0, 빈틈: 0 } as Record<ShareKind | "빈틈", number>;
  for (const b of c.blocks) by[b.kind] += Math.max(0, b.h);
  const sum = c.blocks.reduce((n, b) => n + Math.max(0, b.h), 0);
  by["빈틈"] = Math.max(0, c.h - sum);
  const f = (v: number) => (c.h > 0 ? Math.round((v / c.h) * 1000) / 1000 : 0);
  const text = f(by["글"]), content = by["글"] + by["그림 안 글"] + by["해 볼 것"] + by["그림"] + by["목록"] + by["인용"] + by["공유"] + by["소제목"];
  return {
    n: c.n, section: c.section, h: Math.round(c.h), by, text, textInner: f(by["글"] + by["그림 안 글"]), textTip: f(by["글"] + by["해 볼 것"]), figure: f(by["그림"]),
    ofContent: content > 0 ? Math.round((by["글"] / content) * 1000) / 1000 : 0,
    inTarget: c.section === "고정" ? null : text >= TEXT_SHARE_TARGET[0] && text <= TEXT_SHARE_TARGET[1],
  };
}

// ───────── ⑦ 시각 자료 수(LAY-1 · INTERP-01 판 2.1 §3 「장마다 본문 시각 자료 1개까지」) ─────────
/** 본문 시각 자료로 세는 화면 블록 — 그림 · 표 · 차트 · 요약 상자(figure)와 목록(list). 표지(0장) · 타로 카드(data-tarot · 애시드 카드)는 빼고, 근거 접기(details)는 블록이 아니다. */
export const VISUAL_BLOCKS = ["figure", "list"] as const;
export const VISUAL_MAX = 1;
/** 화면 측정(int1-ratio DOM) · 렌더 시험이 센 장마다 본문 시각 자료 수 → 1개 넘는 장 = 오류. 표지(0장)는 보지 않는다. */
export function visualProblems(rows: readonly { readonly n: number; readonly visuals: number }[]): InterpProblem[] {
  return rows.filter(r => r.n !== 0 && r.visuals > VISUAL_MAX).map(r => ({ grade: "오류" as const, group: "시각 자료" as const, rule: "장마다 시각 자료 수", ch: r.n, path: `ch${r.n}`, why: `본문 시각 자료 ${r.visuals}개(${VISUAL_MAX}개까지 — 표지 · 타로 카드 뺌)` }));
}

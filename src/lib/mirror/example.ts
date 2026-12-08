/**
 * 예시 기록(REDESIGN-01 24.2): 가상 인물 「지우」의 완성된 결과지. 실제 사용자 자료는 쓰지 않는다 — 지어낸 답을 같은 결과지 계산(buildResultSheet)에 넣는다.
 *  - 내 답: 면마다 정한 값(EXAMPLE_SELF, 0~100)에 가깝게 4칸 답을 고른다(문항마다 씨앗으로 조금씩 흔든다). 85 + 15 모두.
 *  - 친구 6명(관계 가까움 3 · 보통 2 · 조금 1) × 2번(34문항, 실제 친구 화면과 같은 pickRound) = 친구 답 204개 → 85를 넘어 결과지 전부가 열린다.
 *    친구 눈은 내 값에서 면마다 조금 옮긴 값(EXAMPLE_SHIFT) + 친구마다 흔들림 — 「크게 갈린 면」 · 「같게 본 면」이 둘 다 보이게.
 *  - 단어: 나 3개 · 친구마다 3개(같이 고른 · 친구들만 · 나만 고른 칸이 모두 찬다).
 * 값은 늘 같다(씨앗 고정 · 서버가 한 번 만들어 둔다). 주인 전용(다음 단계 사다리 · 반영 대기)은 뺀 읽기 전용 결과지다.
 */
import { QUESTIONS, type FacetId } from "../../data/mirror/questions";
import { hash32 } from "./hash";
import { answerCounts, pickRound, type Answer, type Closeness, type FriendSession, type Level, type Mbti } from "./measure";
import { buildResultSheet, type ResultSheet } from "./report";

export const EXAMPLE_NAME = "지우";
const SEED = "example:jiu:v1";
const MBTI: Mbti = "ENFP";
/** 지우가 본 지우(면 값 0~100). */
export const EXAMPLE_SELF: Readonly<Record<FacetId, number>> = {
  soc: 72, lead: 38, emp: 84, trust: 62, plan: 66, drive: 60, imag: 80, inq: 56, emo: 34, worry: 64,
  check: 36, dist: 44, mood: 76, cope: 70, tease: 28, selfdp: 64, adapt: 52, gain: 70, guard: 44, sense: 82,
};
/** 친구들이 본 지우: 내 값에서 옮기는 양(없으면 같게 봄). */
const EXAMPLE_SHIFT: Partial<Record<FacetId, number>> = { lead: 26, emo: 24, tease: 22, worry: -18, check: -10, plan: 8 };
const FRIENDS: readonly { closeness: Closeness; words: number[] }[] = [
  { closeness: 1, words: [2, 15, 22] }, { closeness: 1, words: [2, 9, 13] }, { closeness: 1, words: [0, 2, 34] },
  { closeness: 2, words: [15, 22, 18] }, { closeness: 2, words: [2, 13, 6] }, { closeness: 3, words: [33, 15, 2] },
];
/** 지우가 고른 말: 다정한 · 호기심 많은 · 꼼꼼한(WORDS 번호). */
const SELF_WORDS = [2, 22, 7];

/** 면 값 → 4칸 답(0 · 33 · 67 · 100 중 가까운 쪽, 문항마다 ±0.6칸 흔들림). */
const levelFor = (target: number, key: string): Level => {
  const jitter = ((hash32(key) % 1000) / 1000 - 0.5) * 1.2;
  return Math.max(0, Math.min(3, Math.round(target / 33.34 + jitter))) as Level;
};
const clamp = (v: number) => Math.max(0, Math.min(100, v));

let memo: ResultSheet | null = null;
export function exampleSheet(): ResultSheet {
  if (memo) return memo;
  const self = new Map<string, Answer>(QUESTIONS.map(q => [q.id, { questionId: q.id, version: q.version, level: levelFor(EXAMPLE_SELF[q.facet], `${SEED}:self:${q.id}`) }]));
  const sessions: (FriendSession & { words: number[] })[] = [];
  FRIENDS.forEach((f, i) => {
    const id = `${SEED}:friend:${i}`, asked = new Set<string>(), answers: Answer[] = [];
    const wobble = ((hash32(`${id}:wobble`) % 21) - 10);
    for (let round = 0; round < 2; round++) {
      for (const q of pickRound({ asked, counts: answerCounts(sessions), seed: id })) {
        asked.add(q.id);
        answers.push({ questionId: q.id, version: q.version, level: levelFor(clamp(EXAMPLE_SELF[q.facet] + (EXAMPLE_SHIFT[q.facet] ?? 0) + wobble), `${id}:${q.id}`) });
      }
    }
    sessions.push({ id, closeness: f.closeness, answers, words: [...f.words] });
  });
  const sheet = buildResultSheet({ seed: SEED, name: EXAMPLE_NAME, attempt: 1, date: "2026-12-08T00:00:00.000Z", mbti: MBTI, pending: 0, self, selfWords: SELF_WORDS, sessions });
  const out: ResultSheet = { ...sheet, head: { ...sheet.head, pending: 0 } };
  delete out.next;
  return (memo = out);
}

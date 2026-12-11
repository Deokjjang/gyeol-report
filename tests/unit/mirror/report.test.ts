// 결 리포트 결과지(REDESIGN-03 v3): 1장 표기 · 2.1 칩 · 2.2 지도 경계 · 4장 단계별 노출 · 5장 분포 3명 · 반영 규칙 · 자동 점검 · 공유 카드 · 링크 미리보기.
// MEASURE-01: 테스트 넷(① 56 · ② 48 · ③ 25 · ④ 25) — 테스트 하나 보기(scope) · 끝낸 테스트(tests) · ① ② 둘 다(pair) · 성향마다 친구 답 6개 열림 · 성향 단위 친구 묶음.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JOHARI_CAP, RecordSheet } from "../../../src/components/mirror/record/Record";
import { BASE_FACETS, FACETS, FACET_TEST, FRIEND_TEST_IDS, HUMOR_FACETS, QUESTION_BY_ID, QUESTIONS, testOf, testQuestions, type FacetId, type TestId } from "../../../src/data/mirror/questions";
import { BALANCED_NAME, NAME_DICT, WORD_LIST, WORD_TEST, wordsOfTest } from "../../../src/data/mirror/names";
import { BANNED, C, NAME_ADDON, NAME_LINE, NAME_LINE_AVOID } from "../../../src/data/mirror/reportBank";
import { hash32, seededRandom } from "../../../src/lib/mirror/hash";
import BANK_C from "../../../src/data/mirror/reportBankC.json";
import {
  answerCounts, ATTACHMENT_LABEL, attachment, FACET_OPEN_ANSWERS, facetAnswerCounts, FOCUS_LABEL, focusType, humorLabel, mapTypeLabel, mbtiFromFacets, nameOf, overallAgreement, pickRound, selfScores,
  type Answer, type Closeness, type FriendSession, type Level,
} from "../../../src/lib/mirror/measure";
import { cardFace, sceneText, type CardState } from "../../../src/lib/mirror/card";
import {
  buildResultSheet, cardState, COMING_SOON, COVER_OTHERS, coverAnswer, evidenceRows, finishedFriends, headLine, heldText, HIDDEN_LOCKED, ISSUE_MARK, ITEM_MIN_PEOPLE, leanLabel, MBTI_NOTE, nameLine, nextLeftText, NOT_YET_LINE, PAIR_LINE, PENDING_LINE, rawPercent, recordDue, reflectedSessions, reflectFriends,
  sheetProblems, sheetToText, stageProblems, stepText, SYNC_LOCKED, typeChip, type ReflectedFriend, type ResultSheet, type StoredSheet,
} from "../../../src/lib/mirror/report";

type P = Partial<Record<FacetId, number>>;
type Sess = FriendSession & { words: number[] };
const lvl = (t: number, r: () => number): Level => Math.max(0, Math.min(3, Math.round((t / 100) * 3 + (r() - 0.5) * 1.1))) as Level;
const selfOf = (p: P, seed: string, hidden = true) => { const r = seededRandom(hash32(seed)); return new Map(QUESTIONS.filter(q => hidden || q.friend).map(q => [q.id, { questionId: q.id, version: q.version, level: lvl(p[q.facet] ?? 50, r) } as Answer])); };
/** 문항 id → 테스트. */
const testOfId = (id: string): TestId => FACET_TEST[QUESTION_BY_ID.get(id)!.facet];
/**
 * 친구 n명(MEASURE-01 6): 테스트마다(기본 ① ② ③) 묶음 rounds개까지(그 테스트 묶음 수 — ① ② 2 · ③ 1 — 를 넘지 않음) 성향 단위로 답하고,
 * 묶음을 하나라도 한 테스트마다 그 테스트 단어 묶음에서 3개(저장 꼴 그대로 — 테스트마다 3개씩 이어 붙임).
 */
function friends(n: number, rounds: number, truth: P, seed: string, closeness: Closeness = 2, prior: Sess[] = [], tests: readonly TestId[] = FRIEND_TEST_IDS) {
  const out = [...prior];
  for (let i = 0; i < n; i++) {
    const r = seededRandom(hash32(`${seed}:${i}`)), id = `${seed}-${i}`, asked = new Set<string>(), answers: Answer[] = [], words: number[] = [];
    for (const t of tests) {
      const k = Math.min(rounds, testOf(t).rounds.length);
      for (let j = 0; j < k; j++) for (const q of pickRound({ test: t, asked, counts: answerCounts([...out, { id, closeness, answers }]), seed: id })) { asked.add(q.id); answers.push({ questionId: q.id, version: q.version, level: lvl(truth[q.facet] ?? 50, r) }); }
      if (k > 0) { const pool = wordsOfTest(t as 1 | 2 | 3); words.push(pool[i % pool.length], pool[(i + 7) % pool.length], pool[(i + 13) % pool.length]); }
    }
    out.push({ id, closeness, answers, words });
  }
  return out;
}
const base: P = { soc: 41, lead: 35, emp: 80, trust: 62, plan: 58, drive: 40, imag: 92, inq: 10, emo: 35, worry: 55, check: 48, dist: 52, mood: 40, cope: 60, tease: 25, selfdp: 75, adapt: 72, gain: 55, guard: 70, sense: 81 };
const seen: P = { ...base, soc: 88, plan: 15, emo: 72 };
const D = "2026-12-02T03:00:00Z";
/** 내 단어(MEASURE-01 5): 테스트마다 그 묶음에서 3개 — ① 감성적인 · 다정한 · 섬세한 / ② 대담한 · 똑똑한 · 열정적인 / ③ 밝은 · 엉뚱한 · 재치 있는. */
const W1 = [26, 2, 5], W2 = [6, 11, 13], W3 = [0, 4, 9], SELF_WORDS = [...W1, ...W2, ...W3];
const make = (sessions: (FriendSession & { words: number[] | null })[], extra: Partial<Parameters<typeof buildResultSheet>[0]> = {}): ResultSheet =>
  buildResultSheet({ seed: "u", name: "민지", date: D, mbti: "INFP", self: selfOf(base, "s"), selfWords: SELF_WORDS, sessions, ...extra });
/** 그 테스트들 문항만 답한 내 답. */
const selfIn = (tests: readonly TestId[]) => new Map([...selfOf(base, "s")].filter(([id]) => tests.includes(testOfId(id))));
/** MBTI 표 글(「■ MBTI 비교」부터 다음 「■」 전까지). */
const mbtiPart = (s: ResultSheet) => sheetToText(s).split("■ MBTI 비교")[1]?.split("■")[0] ?? null;

describe("1장 표기 · 2.1 유형 칩 · MBTI 글자", () => {
  it("기운 쪽 + %: 50 이상 높은 쪽 v% · 50 미만 낮은 쪽 (100−v)% · 기운 쪽 % 50~59 「균형」(v4) · 반올림 값으로", () => {
    expect(leanLabel("soc", 74)).toBe("사람 속에서 충전 74%");
    expect(leanLabel("soc", 26)).toBe("혼자서 충전 74%");
    expect(leanLabel("soc", 53)).toBe("균형 · 사람 속에서 충전 53%");
    expect(leanLabel("soc", 49.6)).toBe("균형 · 사람 속에서 충전 50%");
    expect(leanLabel("soc", 40)).toBe("혼자서 충전 60%");
    expect(leanLabel("soc", 41)).toBe("균형 · 혼자서 충전 59%");
    expect(leanLabel("soc", 39)).toBe("혼자서 충전 61%");
    expect(leanLabel("soc", 59.4)).toBe("균형 · 사람 속에서 충전 59%");
    expect(leanLabel("soc", 60)).toBe("사람 속에서 충전 60%");
  });
  it("원점수 % 검사: 「사교 26%」는 잡고 1장 표기 · 싱크로율은 통과", () => {
    expect(rawPercent("사교 26%")).toHaveLength(1);
    expect(rawPercent("사람 속에서 충전 74% · 싱크로율 68%")).toHaveLength(0);
  });
  it("유형 칩(v4 구간 함수): 60 이상 높은 쪽 · 40 이하 낮은 쪽 · 41~59 균형 · 이름 없는 면(확인 · 거리 · 유머 · 얻기 · 지키기)은 없음", () => {
    expect([typeChip("soc", 60), typeChip("soc", 39), typeChip("soc", 59), typeChip("soc", 40), typeChip("soc", 41), typeChip("adapt", 80), typeChip("sense", 10)]).toEqual(["사교형", "혼자 충전형", "균형", "혼자 충전형", "균형", "카멜레온형", "무던형"]);
    for (const f of ["check", "dist", "mood", "gain", "guard"] as const) expect(typeChip(f, 80)).toBeNull();
  });
  it("mbtiFromFacets: 사교 → E/I · 상상 → N/S · 공감 → F/T · 계획 → J/P, 50 이상 높은 쪽 · 하나라도 없으면 없음", () => {
    expect(mbtiFromFacets({ soc: 60, imag: 40, emp: 50, plan: 49.4 })).toBe("ESFP");
    expect(mbtiFromFacets({ soc: 10, imag: 90, emp: 10, plan: 90 })).toBe("INTJ");
    expect(mbtiFromFacets({ soc: 60, imag: 40, emp: 50 })).toBeNull();
  });
});

describe("2.2 지도 유형(v4: L = 40 이하 · M은 H가 아닌 것으로 센다 · 유료 K6) · R7 22.1 하나만 균형이면 「두 칸 사이」", () => {
  const A = (x: number, y: number) => mapTypeLabel(attachment(x, y), ATTACHMENT_LABEL), F = (x: number, y: number) => mapTypeLabel(focusType(x, y), FOCUS_LABEL);
  it("22.1 표: 확인 균형 · 거리 높음 → 회피형 · 불안-회피형 사이 · 확인 균형 · 거리 낮음 → 안정형 · 불안형 사이 · 얻기 높음 · 지키기 균형 → 공격형 · 전천후 사이 · 둘 다 균형 → 균형 · 둘 다 아님 → 칸 이름", () => {
    expect(A(50, 75)).toBe("회피형 · 불안-회피형 사이");
    expect(A(50, 25)).toBe("안정형 · 불안형 사이");
    expect(F(75, 50)).toBe("공격형 · 전천후 사이");
    expect([A(50, 50), F(50, 50)]).toEqual(["균형", "균형"]);
    expect([A(25, 75), F(75, 25)]).toEqual(["회피형", "공격형"]);
  });
  it("22.1 아홉 경우(두 면 × 낮음 25 · 균형 50 · 높음 75) — 가까운 관계 · 나만 아는 나", () => {
    const lv = [25, 50, 75] as const;
    const got = lv.flatMap(x => lv.map(y => [A(x, y), F(x, y)]));
    expect(got).toEqual([
      ["안정형", "유유자적"], ["안정형 · 회피형 사이", "유유자적 · 수비형 사이"], ["회피형", "수비형"],
      ["안정형 · 불안형 사이", "유유자적 · 공격형 사이"], ["균형", "균형"], ["회피형 · 불안-회피형 사이", "수비형 · 전천후 사이"],
      ["불안형", "공격형"], ["불안형 · 불안-회피형 사이", "공격형 · 전천후 사이"], ["불안-회피형", "전천후"],
    ]);
  });
  it("22.1 덕짱 캡처 두 경우: 확인이 균형 띠 안 가운데보다 조금 오른쪽(55) · 거리 높음(72) → 회피형 · 불안-회피형 사이(예전 「회피형에 가까움」) · 얻기 높음(72) · 지키기 균형 띠 안 조금 위(55) → 공격형 · 전천후 사이(예전 「공격형에 가까움」)", () => {
    expect(A(55, 72)).toBe("회피형 · 불안-회피형 사이");
    expect(F(72, 55)).toBe("공격형 · 전천후 사이");
    expect(attachment(55, 72).type).toBe("avoidant"); // type 값은 그대로(보고서 글은 이 값으로 고른다)
    expect(focusType(72, 55).type).toBe("attack");
  });
  it("설계본 예(v4 → R7): 확인 33 · 거리 47 → 안정형 · 회피형 사이 · 확인 33 · 거리 40 → 안정형 · 얻기 30 · 지키기 50 → 유유자적 · 수비형 사이 · 얻기 53 · 지키기 80 → 수비형 · 전천후 사이 · 확인 70 · 거리 55 → 불안형 · 불안-회피형 사이", () => {
    expect(A(33, 47)).toBe("안정형 · 회피형 사이"); expect(A(33, 40)).toBe("안정형");
    expect(F(30, 50)).toBe("유유자적 · 수비형 사이"); expect(F(53, 80)).toBe("수비형 · 전천후 사이"); expect(A(70, 55)).toBe("불안형 · 불안-회피형 사이");
  });
  it("경계 40 · 41 · 59 · 60 · 20 · 21 · 79 · 80", () => {
    expect([A(40, 40), A(60, 40), A(40, 60), A(60, 60)]).toEqual(["안정형", "불안형", "회피형", "불안-회피형"]);
    expect([A(20, 21), A(80, 21), A(21, 80), A(79, 79)]).toEqual(["안정형", "불안형", "회피형", "불안-회피형"]);
    expect([A(41, 41), A(41, 59), A(59, 41), A(59, 59)]).toEqual(["균형", "균형", "균형", "균형"]);
    expect([A(40, 41), A(40, 59), A(41, 40), A(59, 40)]).toEqual(["안정형 · 회피형 사이", "안정형 · 회피형 사이", "안정형 · 불안형 사이", "안정형 · 불안형 사이"]);
    expect([A(60, 41), A(60, 59), A(41, 60), A(59, 60)]).toEqual(["불안형 · 불안-회피형 사이", "불안형 · 불안-회피형 사이", "회피형 · 불안-회피형 사이", "회피형 · 불안-회피형 사이"]);
    expect([F(60, 40), F(40, 60), F(60, 60), F(40, 40)]).toEqual(["공격형", "수비형", "전천후", "유유자적"]);
    expect([F(60, 41), F(59, 40), F(41, 60), F(40, 59)]).toEqual(["공격형 · 전천후 사이", "유유자적 · 공격형 사이", "수비형 · 전천후 사이", "유유자적 · 수비형 사이"]);
    expect(A(59.4, 60.4)).toBe("회피형 · 불안-회피형 사이");
  });
  it("「가운데」 → 「균형」(R6 21.13): 측정값 41~59를 「가운데」로 쓰는 곳 0 — 뱅크 문장(비유 「무대 한가운데」 · 「반가운데」만 남음) · 결과지 글", () => {
    const left: string[] = [];
    const walk = (o: unknown): void => {
      if (Array.isArray(o)) o.forEach(walk);
      else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) { if (k === "text" && typeof v === "string") { if (/가운데/.test(v)) left.push(v); } else walk(v); }
    };
    walk(BANK_C);
    expect(left.length).toBeGreaterThan(0);
    expect(left.filter(t => !/반가운데|무대 한가운데/.test(t))).toEqual([]);
    const mid: P = Object.fromEntries(Object.keys(base).map(f => [f, 50]));
    for (const [seed, mbti] of [["m1", "INFP"], ["m2", "ESTJ"], ["m3", null]] as const) {
      const s = buildResultSheet({ seed, name: "민지", date: D, mbti, self: selfOf(mid, seed), selfWords: [0, 4, 26], sessions: friends(5, 5, mid, seed) });
      expect(sheetToText(s).replace(/무대 한가운데|반가운데/g, "")).not.toMatch(/가운데/);
    }
  });
  it("거울(0~100): H/L 구간이 거울이라, 두 값을 100에서 뺀 유형은 칸이 거울(안정 ↔ 불안-회피, 불안 ↔ 회피) · 둘 다 M이면 둘 다 균형 · 하나만 M이면 「사이」 두 칸이 거울(R7 22.1 — 예전 「~에 가까움」은 거울이 아니었다)", () => {
    const flip: Record<string, string> = { 안정형: "불안-회피형", "불안-회피형": "안정형", 불안형: "회피형", 회피형: "불안형", 균형: "균형" };
    const cells = (t: string) => t.replace(/ 사이$/, "").split(" · ").sort();
    for (let x = 0; x <= 100; x += 1) for (const y of [0, 20, 21, 40, 41, 50, 59, 60, 79, 80, 100]) {
      const a = A(x, y), b = A(100 - x, 100 - y);
      expect(cells(b)).toEqual(cells(a).map(c => flip[c]).sort());
    }
  });
  it("유머: 가장 높은 면 · 가장 높은 값이 59 이하면 「골고루」 · 면이 비면 없음", () => {
    expect(humorLabel({ mood: 60, cope: 59, tease: 10, selfdp: 0 })).toBe("분위기형");
    expect(humorLabel({ mood: 59, cope: 59, tease: 59, selfdp: 59 })).toBe("골고루");
    expect(humorLabel({ mood: 10, cope: 10, tease: 10, selfdp: 61 })).toBe("자학형");
    expect(humorLabel({ mood: 10, cope: 10, tease: 10 })).toBeNull();
  });
});

describe("R7 22.2b 이름 아래 한 줄: 명사 첫 문장 + 구절 쪽 덧붙임(360가지) · 어색한 짝은 명사 둘째 문장 · 균형가 그대로", () => {
  const SIDES = ["high", "low"] as const;
  const firstOf = (t: string) => /^(.+?[.!?])\s/.exec(t)?.[1] ?? t;
  const lineFor = (nf: FacetId, ns: "high" | "low", pf: FacetId, ps: "high" | "low") =>
    nameLine({ text: "", noun: { facet: nf, side: ns }, phrase: { facet: pf, side: ps, pick: 0 } })!;
  it("덧붙임 20문장: 10면 × 높은 쪽 · 낮은 쪽, 해요체 한 문장, 공백 빼고 10~20자, 금지 표현 0, 서로 다름, 그 끝의 두 구절과 같은 말(2글자 이상 어절) 되풀이 0", () => {
    const all = BASE_FACETS.flatMap(f => SIDES.map(side => ({ f, side, t: NAME_ADDON[f]![side] })));
    expect(all).toHaveLength(20);
    expect(new Set(all.map(x => x.t)).size).toBe(20);
    for (const { f, side, t } of all) {
      expect(t).toMatch(/요\.$/);
      expect(t.match(/[.!?]/g)).toHaveLength(1);
      const n = t.replace(/\s/g, "").length;
      expect(n, t).toBeGreaterThanOrEqual(10); expect(n, t).toBeLessThanOrEqual(20);
      for (const re of BANNED) expect(re.test(t), `${t} ${re}`).toBe(false);
      const words = new Set(NAME_DICT[f]![side].phrases.join(" ").replace(/["\d%]/g, "").split(/\s+/).filter(w => w.length >= 2));
      for (const w of t.replace(/[.]/g, "").split(/\s+/)) expect(words.has(w), `${t} ↔ ${w}`).toBe(false);
    }
  });
  it("360가지 모두 두 문장 · 서로 다름(어색한 짝 4개는 명사 문장 그대로) · 첫 문장은 명사 문장의 첫 문장", () => {
    const lines = new Map<string, string>();
    for (const nf of BASE_FACETS) for (const ns of SIDES) for (const pf of BASE_FACETS) {
      if (pf === nf) continue;
      for (const ps of SIDES) {
        const t = lineFor(nf, ns, pf, ps), whole = NAME_LINE[NAME_DICT[nf]![ns].noun]!;
        expect(t.match(/[.!?](\s|$)/g), t).toHaveLength(2);
        expect(t.startsWith(firstOf(whole) + " "), t).toBe(true);
        const avoid = NAME_LINE_AVOID.some(a => a.addon[0] === pf && a.addon[1] === ps && a.noun[0] === nf && a.noun[1] === ns);
        expect(t).toBe(avoid ? whole : `${firstOf(whole)} ${NAME_ADDON[pf]![ps]}`);
        lines.set(`${pf}.${ps}>${nf}.${ns}`, t);
      }
    }
    expect(lines.size).toBe(360);
    // 덧붙임 줄 356(360 − 어색한 짝 4)은 모두 다르고, 어색한 짝은 명사 문장 3개(관찰자 둘 · 분위기메이커 하나 · 즉흥가 하나 — R8 23.4)로 간다 → 서로 다른 줄 359.
    const isAvoid = (k: string) => NAME_LINE_AVOID.some(a => k === `${a.addon[0]}.${a.addon[1]}>${a.noun[0]}.${a.noun[1]}`);
    expect(new Set([...lines].filter(([k]) => !isAvoid(k)).map(([, t]) => t)).size).toBe(360 - NAME_LINE_AVOID.length);
    expect(new Set(lines.values()).size).toBe(359);
    // 어색한 짝의 명사는 둘째 문장이 있어야 돌릴 수 있다.
    for (const a of NAME_LINE_AVOID) expect(NAME_LINE[NAME_DICT[a.noun[0]]![a.noun[1]].noun]).not.toBe(firstOf(NAME_LINE[NAME_DICT[a.noun[0]]![a.noun[1]].noun]!));
    expect(lines.get("lead.high>soc.low")).toBe(NAME_LINE["관찰자"]);
    expect(lines.get("lead.low>plan.low")).toBe(NAME_LINE["즉흥가"]);
    expect(lines.get("emo.high>soc.low")).toBe(`말보다 보는 게 먼저인 사람이에요. ${NAME_ADDON.emo!.high}`);
  });
  it("덧붙임 소재(R8 23.4): 같은 면 · 같은 쪽 이름 구절 두 개와 같은 장면 · 같은 소재(메뉴 · 약속 · 단톡 · 여행 · 조별 과제 등)를 쓰지 않는다 — R7 9문장은 걸리고 지금 20문장은 0", () => {
    // 소재 하나 = 그 소재를 가리키는 말들(「"아무거나"」는 메뉴 고르는 장면, 「역할표」는 조별 과제 장면처럼 말에 숨은 장면도 함께 적는다).
    const MATERIAL: Readonly<Record<string, readonly string[]>> = {
      메뉴: ["메뉴", "아무거나", "3초 컷", "맛집", "배달"], "약속 · 모임": ["약속", "모임", "만남"], 단톡: ["단톡", "톡", "문자", "메시지"], 여행: ["여행", "엑셀", "숙소"],
      "조별 과제": ["조별", "과제", "조장", "역할표", "역할"], "서운함 · 괜찮냐": ["서운", "괜찮냐", "속상"], 고민: ["고민"], "즉흥 나들이": ["가서 정", "갑자기 생긴"],
      "머릿속 상상": ["딴생각", "세계관", "상상", "공상", "영화 찍"], "이야기 현실성": ["뜬구름", "개연성"], "설명 · 이론": ["설명", "이론", "매뉴얼"], "해 보기": ["눌러", "요령", "해 보"],
      "기쁜 일": ["좋은 일", "신나", "기쁜"], 칭찬: ["칭찬"], 후기: ["후기", "별점", "리뷰"], 선물: ["선물"], 마감: ["마감"], "우산 · 대비": ["우산", "플랜 B"], 잠: ["푹 자", "잠을"],
      게임: ["한 판", "게임"], 계획: ["계획"], 실수: ["실수"], 눈물: ["우는", "눈물"], 표정: ["표정"],
    };
    const of = (t: string) => new Set(Object.entries(MATERIAL).filter(([, forms]) => forms.some(w => t.includes(w))).map(([m]) => m));
    const clash = (f: FacetId, side: "high" | "low", addon: string) => [...of(addon)].filter(m => NAME_DICT[f]![side].phrases.some(p => of(p).has(m)));
    for (const f of BASE_FACETS) for (const side of SIDES) expect(clash(f, side, NAME_ADDON[f]![side]), `${f}.${side} ${NAME_ADDON[f]![side]}`).toEqual([]);
    // R7 덧붙임(R8에서 바꾼 9문장)은 이 목록에 걸린다 — 규칙이 살아 있는지.
    const R7: readonly [FacetId, "high" | "low", string][] = [
      ["soc", "low", "넓은 모임보다 친한 몇 명이 좋아요."], ["lead", "high", "조별 과제에선 어느새 조장이에요."], ["lead", "low", "메뉴 투표는 다수결을 따라요."],
      ["emp", "high", "누가 서운한지 말 안 해도 알아요."], ["plan", "low", "갑자기 생긴 약속도 반갑게 가요."], ["imag", "high", "가끔 혼자 딴생각에 빠져 웃어요."],
      ["imag", "low", "뜬구름 잡는 얘기엔 금방 지루해져요."], ["inq", "low", "이론보다 요령을 빨리 익혀요."], ["emo", "high", "좋은 일은 숨기지 못하고 바로 말해요."],
    ];
    for (const [f, side, t] of R7) expect(clash(f, side, t).length, `${f}.${side} ${t}`).toBeGreaterThan(0);
    // R8에서 바꾼 9문장은 다른 면 · 쪽의 구절 · 덧붙임과도 소재가 겹치지 않는다(나 · 친구 이름 두 줄이 한 화면에 함께 나옴).
    const ends = BASE_FACETS.flatMap(f => SIDES.map(side => [f, side] as const));
    for (const [f, side] of R7) {
      const mine = of(NAME_ADDON[f]![side]);
      const other = ends.filter(([g, s2]) => g !== f || s2 !== side).flatMap(([g, s2]) => [...NAME_DICT[g]![s2].phrases, NAME_ADDON[g]![s2]].filter(t => [...of(t)].some(m => mine.has(m))).map(t => `${g}.${s2} ${t}`));
      expect(other, `${f}.${side} ${NAME_ADDON[f]![side]}`).toEqual([]);
    }
  });
  it("균형가는 지금 한 줄 그대로 · 이름 없음은 null · 결과지 이름 아래 줄은 nameLine(nameOf)와 같다 · 글 출력에도 나온다", () => {
    const b: P = Object.fromEntries(BASE_FACETS.map(f => [f, 50]));
    expect(nameOf(b, "x")!.text).toBe(BALANCED_NAME);
    expect(nameLine(nameOf(b, "x"))).toBe(NAME_LINE["균형가"]);
    expect(nameLine(null)).toBeNull();
    const s = make(friends(5, 5, seen, "nl"));
    expect(s.summary.names.selfLine).toBe(nameLine(nameOf(selfScores(selfOf(base, "s")), "u")));
    expect(s.summary.names.othersLine).not.toBeNull();
    expect(sheetToText(s)).toContain(`    ${s.summary.names.selfLine}`);
    const solo = make([]);
    expect(solo.summary.names.othersLine).toBeNull();
  });
});

describe("결과지 단계별 노출(4장 표) · 자동 점검(7장)", () => {
  const cases: [string, (FriendSession & { words: number[] })[], ResultSheet["stage"], TestId | undefined][] = [
    // MEASURE-01 6: 싱크로율 = 그 테스트 친구 첫 묶음(① 32 · ② 24 · ③ 25) · 성향별 비교 = 그 성향 친구 답 6개 · 전체 = 열린 성향이 모두 6개.
    // ③은 성향마다 5문항이라 친구 한 명 첫 묶음(25)은 싱크로율만, ① ②는 성향마다 8문항이라 첫 묶음이 그 성향들을 바로 연다.
    ["혼자", [], "solo", undefined], ["③ 첫 묶음 한 명", friends(1, 1, seen, "s17", 2, [], [3]), "words", undefined], ["① 첫 묶음 한 명", friends(1, 1, seen, "s51", 2, [], [1]), "domains", undefined],
    ["두 명이 묶음 다", friends(2, 5, seen, "s85"), "full", undefined], ["40명", friends(40, 2, seen, "s40"), "full", undefined],
    // 테스트 하나 보기(기록 화면): 그 테스트 친구 답으로 단계를 센다.
    ["① 보기 · 혼자", [], "solo", 1], ["① 보기 · 첫 묶음", friends(1, 1, seen, "s51", 2, [], [1]), "domains", 1], ["① 보기 · 두 묶음", friends(1, 2, seen, "s56", 2, [], [1]), "full", 1],
    ["② 보기 · 첫 묶음", friends(1, 1, seen, "s24", 2, [], [2]), "domains", 2], ["③ 보기 · 한 명", friends(1, 1, seen, "s17", 2, [], [3]), "words", 3], ["③ 보기 · 두 명", friends(2, 1, seen, "s50", 2, [], [3]), "full", 3],
    ["③ 보기 · ① 친구만", friends(3, 2, seen, "s0", 2, [], [1]), "solo", 3],
  ];
  it.each(cases)("%s: 단계 · 노출이 4장 표와 같고 점검 0건", (_, sessions, stage, scope) => {
    const s = make(sessions, scope ? { scope } : {});
    expect(s.stage).toBe(stage);
    expect(stageProblems(s)).toEqual([]);
    expect(sheetProblems(s)).toEqual([]);
  });
  it("혼자: 싱크로율 자리는 안내 · 다음에 열리는 것이 맨 위(13.4) · 친구 말 · 조하리 없음 / 첫 묶음부터 맨 아래(MEASURE-01 6)", () => {
    const solo = make([]), w = make(friends(1, 1, seen, "a", 2, [], [3]));
    // 다음 사다리 = [싱크로율(첫 묶음 크기 — 전체 결과지는 친구 테스트 중 가장 작은 ② 24), 성향별 비교(열린 18성향 × 6 = 108)].
    expect(solo.head.agreement).toBeNull(); expect(solo.next).toMatchObject({ top: true, left: 24 });
    expect(solo.next!.steps.map(x => [x.at, x.label, x.open])).toEqual([[24, "싱크로율", false], [108, "성향별 비교", false]]);
    expect(sheetToText(solo)).toContain(`[싱크로율 ${SYNC_LOCKED}]`);
    // ③ 친구 한 명(25): 싱크로율은 열리고, 남은 개수 = 성향마다 6개까지 모자란 답(① 7 × 6 + ② 6 × 6 + ③ 5 × 1 = 83).
    expect(w.next).toMatchObject({ top: false, left: 83 }); expect(w.next!.steps.map(x => x.open)).toEqual([true, false]);
    expect(solo.summary.words).toBeNull(); expect(solo.johari).toBeUndefined();
    expect(w.head.agreement).not.toBeNull(); expect(w.next?.top).toBe(false); expect(w.summary.words?.length).toBeGreaterThan(0); expect(w.johari).toBeDefined();
  });
  it("다음 사다리(MEASURE-01 6): 테스트 하나 보기는 그 테스트 첫 묶음 · 성향 수 × 6 — ① [32, 42] · ② [24, 36] · ③ [25, 30] · 첫 묶음 뒤 남은 개수 = 성향마다 6개까지", () => {
    const at = (t: TestId, sessions: Sess[] = []) => make(sessions, { scope: t }).next!;
    expect(([1, 2, 3] as const).map(t => [at(t).steps.map(x => x.at), at(t).left])).toEqual([[[32, 42], 32], [[24, 36], 24], [[25, 30], 25]]);
    for (const t of [1, 2, 3] as const) expect(at(t).steps.map(x => x.label)).toEqual(["싱크로율", "성향별 비교"]);
    // ① 첫 묶음(4성향 32): 싱크로율 · 성향별 비교가 함께 켜지고, 남은 3성향 × 6 = 18.
    const one = at(1, friends(1, 1, seen, "n1", 2, [], [1]));
    expect(one).toMatchObject({ top: false, left: 18 }); expect(one.steps.map(x => x.open)).toEqual([true, true]);
    // ③ 한 명(25 — 성향마다 5): 싱크로율만 켜지고 남은 5성향 × 1 = 5.
    const three = at(3, friends(1, 1, seen, "n3", 2, [], [3]));
    expect(three).toMatchObject({ top: false, left: 5 }); expect(three.steps.map(x => x.open)).toEqual([true, false]);
    // ④는 친구에게 묻지 않아 사다리 자체가 없다.
    expect(make([], { scope: 4 }).next).toBeUndefined();
  });
  it("사다리 사람 수(MAIN-05 [7] — 조건은 그대로 답 수, 말만 사람 수): 칸 = 「친구 n명」(싱크로율 1명 · 성향별 비교 = 성향마다 ⌈6 ÷ 문항 수⌉명 — ① ② 1 · ③ 2) · 아래 줄 = 다음 칸까지 친구 n명", () => {
    const at = (sessions: Sess[] = [], scope?: TestId) => make(sessions, scope ? { scope } : {}).next!;
    const people = (n: ReturnType<typeof at>) => n.steps.map(x => x.people);
    // 혼자: ① ② 성향은 8문항(한 명이 끝까지 답하면 6개 넘음) · ③ 성향은 5문항(두 명) — 전체 결과지는 셋 중 가장 많은 2명.
    expect([people(at([], 1)), people(at([], 2)), people(at([], 3)), people(at([]))]).toEqual([[1, 1], [1, 1], [1, 2], [1, 2]]);
    for (const n of [at([], 1), at([], 3), at([])]) {
      expect(n.leftPeople).toBe(1);
      expect(nextLeftText(n)).toBe("친구 1명이 답하면 다음 칸이 열려요");
    }
    expect(at([], 3).steps.map(stepText)).toEqual(["친구 1명", "친구 2명"]);
    // ① 첫 묶음 한 명(4성향 32): 두 칸 다 켜짐 · 남은 3성향은 6개 모자람 → ⌈6 ÷ 8⌉ = 1명 더 → 「다 열려요」.
    const one = at(friends(1, 1, seen, "n1", 2, [], [1]), 1);
    expect([one.leftPeople, nextLeftText(one)]).toEqual([1, "친구 1명이 더 답하면 다 열려요"]);
    // ③ 한 명(성향마다 5): 싱크로율만 켜짐 · 성향마다 1개 모자람 → ⌈1 ÷ 5⌉ = 1명 더.
    const three = at(friends(1, 1, seen, "n3", 2, [], [3]), 3);
    expect([three.leftPeople, nextLeftText(three)]).toEqual([1, "친구 1명이 더 답하면 다음 칸이 열려요"]);
    // ③ 두 명이면 성향마다 10개 → 전체 열림(사다리 없음) — 「③은 2명」과 같은 조건.
    expect(make(friends(2, 1, seen, "n3b", 2, [], [3]), { scope: 3 }).next).toBeUndefined();
    // 사람 수 = 지금 조건(답 수)에서 나온 값: 칸마다 people × 성향 문항 수 ≥ 6.
    for (const t of [1, 2, 3] as const) expect(at([], t).steps[1].people * testOf(t).per).toBeGreaterThanOrEqual(FACET_OPEN_ANSWERS);
    // 화면 · 글 어디에도 답 수 조건 말(「친구 답 n개」 칸 · 「성향마다 친구 답 6개」 · 「다음 칸까지 친구 답」) · 사다리 「공유하기」가 없다.
    expect(SYNC_LOCKED).toBe("친구 1명이 답하면 열려요");
    for (const s of [make([]), make([], { scope: 1 }), make(friends(1, 1, seen, "n3", 2, [], [3]), { scope: 3 })]) {
      const text = sheetToText(s);
      expect(text).toMatch(/[○●] 친구 1명 → 싱크로율/);
      expect(text).not.toMatch(/\[공유하기\]|성향마다 친구 답|다음 칸까지 친구 답|○ \d+ →|● \d+ →/);
      const html = renderToStaticMarkup(createElement(RecordSheet, { sheet: s, onShare: () => undefined }));
      expect(html).toContain("<b>친구 1명</b><span>싱크로율</span>");
      expect(html).toContain(`data-next-left="true">${nextLeftText(s.next!)}<`);
      expect(html).not.toMatch(/data-sheet-share|>공유하기<|친구 답 \d+개<\/b>/);
    }
  });
  it("결과지 끝 순서(MAIN-05 [5]): 큰 단추(action) → 2027 배너 → 작은 푸터 — 푸터가 맨 아래", () => {
    const html = renderToStaticMarkup(createElement(RecordSheet, { sheet: make([]), onShare: () => undefined, action: createElement("div", { "data-ask-slot": "" }) }));
    const at = (k: string) => html.indexOf(k);
    expect(at("data-ask-slot")).toBeGreaterThan(-1);
    expect(at("data-ask-slot")).toBeLessThan(at("data-rec-annual"));
    expect(at("data-rec-annual")).toBeLessThan(at("data-mirror-footer"));
    expect(html.slice(html.indexOf("</footer>") + "</footer>".length)).toBe("</div>");
  });
  it("단어 칸(21.6): 같이 고른 단어 · 친구들만 고른 단어 · 나만 고른 단어 셋 — 아무도 안 고른 단어(아직 모르는 나) 칸 없음", () => {
    const w = make(friends(3, 1, seen, "j"));
    expect(Object.keys(w.johari!)).toEqual(["open", "blind", "hidden"]);
    const t = sheetToText(w);
    for (const k of ["같이 고른 단어", "친구들만 고른 단어", "나만 고른 단어"]) expect(t).toContain(k);
    for (const k of ["아직 모르는 나", "열린 나", "나만 모르는 나"]) expect(t).not.toContain(k);
  });
  it("MAIN-04 1: 기록 낱말 칸 — 친구들만 고른 단어가 6개를 넘으면 많이 고른 순 6개 + 「더 보기」, 칸 안에 싱크로율 숫자 없음(머리에만)", () => {
    const many = make(friends(8, 1, seen, "jm"));
    expect(JOHARI_CAP).toBe(6);
    expect(many.johari!.blind.length).toBeGreaterThan(JOHARI_CAP);
    const html = renderToStaticMarkup(createElement(RecordSheet, { sheet: many }));
    const part = html.slice(html.indexOf("data-sheet-johari"), html.indexOf("</section>", html.indexOf("data-sheet-johari")));
    const cell = (title: string) => { const a = part.indexOf(`data-johari="${title}"`), b = part.indexOf("data-johari=", a + 12); return part.slice(a, b < 0 ? undefined : b); };
    const blind = cell("친구들만 고른 단어");
    const chips = [...blind.matchAll(/<span class="[^"]*chip[^"]*">([^<]+)<\/span>/g)].map(m => m[1]);
    expect(chips).toHaveLength(JOHARI_CAP);
    expect(chips[0]).toContain(many.johari!.blind[0].label); // 많이 고른 순 앞에서부터
    expect(part).toContain(`data-johari-more="${many.johari!.blind.length - JOHARI_CAP}"`); expect(part).toContain(">더 보기</button>");
    expect(part.match(/data-johari-more/g)).toHaveLength(1); // 같이 고른 · 나만 고른 칸은 다 보인다
    expect(part).not.toMatch(/싱크로율|data-agreement|%/);
    expect(html.match(/싱크로율/g)).toHaveLength(1); // 머리 숫자 하나만
    const few = make(friends(1, 1, seen, "jf", 2, [], [3])); // 친구 한 명 · 한 테스트 = 단어 3개
    expect(few.johari!.blind.length).toBeLessThanOrEqual(JOHARI_CAP);
    expect(renderToStaticMarkup(createElement(RecordSheet, { sheet: few }))).not.toContain("data-johari-more");
  });
  it("A 머리 작은 글자: 「내 답 154문항 · 친구 n명 반영」(테스트 하나 보기면 그 테스트 문항 수 56 · 48 · 25, ④는 「친구에게 묻지 않는 테스트」) · 날짜 · 호 · 발행일 없음(4.1)", () => {
    const s = make(friends(3, 1, seen, "h"));
    expect(headLine(s)).toBe("내 답 154문항 · 친구 3명 반영");
    expect(([1, 2, 3] as const).map(t => headLine(make(friends(3, 1, seen, "h"), { scope: t })))).toEqual(["내 답 56문항 · 친구 3명 반영", "내 답 48문항 · 친구 3명 반영", "내 답 25문항 · 친구 3명 반영"]);
    expect(headLine(make(friends(3, 1, seen, "h"), { scope: 4 }))).toBe("내 답 25문항 · 친구에게 묻지 않는 테스트");
    expect(sheetToText(s)).not.toMatch(ISSUE_MARK);
    expect(ISSUE_MARK.test("결 보고서 3호 · No. 7KQ4P · 2026.12.07")).toBe(true);
  });
  it("문항별 친구 분포는 그 문항에 3명 이상 답했을 때만(1명짜리 칸이 있어도 보임) · 칸 합 = 답한 수", () => {
    const s = make(friends(4, 1, seen, "d"));
    const items = s.indicators.flatMap(x => x.friends ?? []);
    expect(items.some(i => i.dist)).toBe(true);
    expect(items.some(i => !i.dist && i.answered > 0)).toBe(true);
    for (const i of items) {
      if (i.answered < ITEM_MIN_PEOPLE) expect(i.dist).toBeNull(); else expect(i.dist).not.toBeNull();
      if (i.dist) expect(i.dist.reduce((a, b) => a + b, 0)).toBe(i.answered);
    }
    expect(items.some(i => i.dist && i.dist.includes(1))).toBe(true);
  });
  it("근거 한 칸(19.9): 문항마다 하나 · 내 칸 = 내 답(확실히 A · 조금 A · 조금 B · 확실히 B) · 칸 숫자는 그 문항에 3명 이상일 때만 · 3명 미만이면 「친구 n명 답함 · 3명부터 보여요」", () => {
    const self = selfOf(base, "s"), Q = new Map(QUESTIONS.map(q => [q.id, q]));
    const cellOf = (id: string) => { const q = Q.get(id)!, l = self.get(id)!.level!, side = l >= 2 ? q.key : q.key === "a" ? "b" : "a", strong = l === 0 || l === 3; return side === "a" ? (strong ? 0 : 1) : strong ? 3 : 2; };
    const solo = make([]);
    for (const x of solo.indicators) {
      const rows = evidenceRows(x);
      expect(rows.map(e => e.id)).toEqual(x.mine.map(m => m.id));
      for (const e of rows) { expect(e.friends).toBeNull(); expect(heldText(e)).toBeNull(); expect(e.mine).toBe(cellOf(e.id)); }
    }
    const full = make(friends(4, 1, seen, "d"));
    const open = full.indicators.filter(x => x.friends), shut = full.indicators.filter(x => !x.friends);
    expect(open.length).toBeGreaterThan(0); expect(shut.length).toBeGreaterThan(0); // 나만 아는 면은 친구 줄 없음
    for (const x of shut) for (const e of evidenceRows(x)) expect(e.friends).toBeNull();
    const rows = open.flatMap(x => evidenceRows(x));
    for (const e of rows) {
      expect(e.mine).toBe(cellOf(e.id));
      if (e.friends!.answered >= ITEM_MIN_PEOPLE) { expect(e.friends!.dist).not.toBeNull(); expect(heldText(e)).toBeNull(); }
      else { expect(e.friends!.dist).toBeNull(); expect(heldText(e)).toBe(e.friends!.answered ? `친구 ${e.friends!.answered}명 답함 · 3명부터 보여요` : "아직 답한 친구가 없어요"); }
    }
    expect(rows.some(e => e.friends!.dist)).toBe(true); expect(rows.some(e => !e.friends!.dist && e.friends!.answered > 0)).toBe(true);
    // 글 출력도 같은 칸: [ ] = 내 칸 · 따로 된 「내 답:」 · 「친구 답:」 줄은 없다.
    const text = sheetToText(full), one = rows.find(e => e.friends!.dist)!;
    const label = ["확실히 A", "조금 A", "조금 B", "확실히 B"][one.mine!];
    expect(text).toContain(`[${label} ${one.friends!.dist![one.mine!]}]`);
    expect(text).toContain("근거 보기 ([ ] = 내 답)");
    expect(text).not.toMatch(/내 답: "|친구 답: "/);
  });
  it("성향별 비교 단계(MEASURE-01 6): 친구 답 6개가 안 모인 성향은 내 칸만(친구 줄 · 숫자 없음 — 지금 안 보이는 것은 그대로) · 열린 성향 = ① 첫 묶음 4성향", () => {
    const s = make(friends(1, 1, seen, "s51", 2, [], [1]));
    expect(s.stage).toBe("domains");
    const fc = facetAnswerCounts(friends(1, 1, seen, "s51", 2, [], [1]));
    expect(s.open).toHaveLength(testOf(1).rounds[0]);
    expect([...s.open].sort()).toEqual(FACETS.filter(f => fc[f.id] >= FACET_OPEN_ANSWERS).map(f => f.id).sort());
    const shut = s.indicators.filter(x => !s.open.includes(x.facet) && x.mine.length);
    expect(shut.length).toBeGreaterThan(0);
    for (const x of shut) { expect(x.friends).toBeNull(); for (const e of evidenceRows(x)) { expect(e.friends).toBeNull(); expect(heldText(e)).toBeNull(); } }
  });
  it("리포트 배너(19.10 · R6 21.7): 다리 카드(상품 화면 링크)는 없고, 맨 아래 COMING SOON 한 장 — 이 결과까지 묶는다는 말과 여러 권이 곧 나온다는 말", () => {
    for (const s of [make([]), make(friends(5, 2, seen, "b"))]) {
      expect("bridge" in s).toBe(false);
      const text = sheetToText(s);
      expect(text).not.toMatch(/\/products|리포트 보기|이 결과를 풀어서/);
      expect(text.split("\n").slice(-3)).toEqual([`■ COMING SOON — ${COMING_SOON.title}`, "  지금 본 결과(내가 본 나 · 남이 본 나)에 사주 · 자미두수 · MBTI를 더해 한 권으로 읽는 책", "  여러 권이 곧 나와요"]);
    }
  });
  it("친구 사실 줄도 3명 규칙(5장 v4): 그 면에 답한 친구가 1~2명이면 막대만(사실 줄 없음) · 3명부터 사실 줄 · 어기면 점검이 잡는다", () => {
    for (const n of [1, 2]) {
      const s = make(friends(n, 5, seen, `fact${n}`));
      // ③은 성향마다 5문항이라 친구 한 명으로는 6개가 안 돼 전체가 아니다(① ② 13성향만 열림) · 두 명이면 전체.
      expect(s.stage).toBe(n === 1 ? "domains" : "full");
      const open = s.indicators.filter(x => x.others !== null);
      expect(open.length).toBeGreaterThan(0);
      for (const x of open) { expect(x.friendPeople).toBe(n); expect(x.friendFact).toBeNull(); expect(x.othersLabel).not.toBeNull(); }
      expect(sheetToText(s)).not.toMatch(/사실: 친구 답/);
      expect(sheetProblems(s)).toEqual([]);
    }
    const s3 = make(friends(3, 5, seen, "fact3"));
    for (const x of s3.indicators.filter(i => i.others !== null)) { expect(x.friendPeople).toBe(3); expect(x.friendFact).toMatch(/^친구 답 \d+개 중 \d+개가 '.+' 쪽$/); }
    const s1 = make(friends(1, 5, seen, "fact1x")), bad = { ...s1, indicators: s1.indicators.map(x => (x.others !== null ? { ...x, friendFact: "친구 답 5개 중 5개가 '사람 속' 쪽" } : x)) };
    expect(sheetProblems(bad).some(p => p.startsWith("3명 미만 친구 사실 줄"))).toBe(true);
  });
  it("해설 칸(scene · interpret · strength · direct · tip) 0 · 한 줄 뜻은 결론 칸만 · 지표당 최대 2줄", () => {
    for (const s of [make([]), make(friends(5, 5, seen, "c"))]) for (const x of s.indicators) {
      for (const p of x.picks) expect(p).toMatch(/^facet:[a-z]+:(band\.[^.]+|gap\.[^.]+\.[^.]+)\.conclusion#\d+$/);
      expect(x.lines.length).toBeLessThanOrEqual(2);
    }
  });
  it("MBTI: 주석 한 줄은 늘 · 입력 없으면 빈 칸(FREE-01 §5 — 「—」 · 「-」를 넣지 않는다) · 친구 열은 사교 · 상상 · 공감 · 계획이 열리면", () => {
    const a = make([]), b = make([], { mbti: null }), c = make(friends(5, 2, seen, "m"));
    for (const s of [a, b, c]) { expect(s.mbti.note).toBe(MBTI_NOTE); expect(sheetToText(s)).toContain(MBTI_NOTE); }
    expect(a.mbti.input).toBe("INFP"); expect(b.mbti.input).toBeNull();
    const t = mbtiPart(b)!;
    expect(t).not.toMatch(/—|\| - \||\|\s-\s*$/m);
    expect(t).toContain("| E/I |  | I "); expect(t).not.toMatch(/^ {2}입력 /m); expect(t).toContain(`\n  내 답 ${b.mbti.self}\n`);
    expect(a.mbti.friendsOpen).toBe(false); expect(c.mbti.friendsOpen).toBe(true); expect(c.mbti.others).toMatch(/^[EI][NS][FT][JP]$/);
  });
  it("결과지 유형 글자 = 2.2 규칙 함수(요약 칩 · 지도)", () => {
    const s = make(friends(5, 2, seen, "t")), v = (f: FacetId) => s.indicators.find(x => x.facet === f)!.self!;
    expect(s.summary.types.find(x => x.label === "가까운 관계")!.value).toBe(mapTypeLabel(attachment(v("check"), v("dist")), ATTACHMENT_LABEL));
    expect(s.summary.types.find(x => x.label === "나만 아는 나")!.value).toBe(mapTypeLabel(focusType(v("gain"), v("guard")), FOCUS_LABEL));
  });
});

describe("반영 규칙(5장 v3 — 실시간이 익명을 깨지 않게)", () => {
  // 묶음 끝 답 수(MEASURE-01 6): ① 첫 묶음 32 · 두 묶음 56(예전 20 · 40 대신 — 값은 반영 규칙과 상관없다).
  const roundEnd = (k: number) => testOf(1).rounds.slice(0, k).reduce((n, x) => n + x * testOf(1).per, 0);
  const fr = (id: string, rounds = 1, w: number[] = [1, 2, 3]): ReflectedFriend => ({ id, closeness: 2, words: w, a: Array.from({ length: roundEnd(rounds) }, (_, i) => [`q${i}`, 1, (i % 4) as Level]) });
  it("친구 1명 → 바로 · 2번째 친구 → 그대로(대기 1) · 3번째 → 함께 반영 · 친구가 2명 이상일 때 한 명의 새 회차 → 대기", () => {
    const A = fr("A"), B = fr("B"), C = fr("C");
    const r1 = reflectFriends([], [A]); expect(r1).toMatchObject({ reflected: true, pending: 0 }); expect(r1.friends.map(f => f.id)).toEqual(["A"]);
    const A2 = fr("A", 2); expect(reflectFriends([A], [A2])).toMatchObject({ reflected: true, pending: 0 });
    const r2 = reflectFriends([A], [A, B]); expect(r2).toMatchObject({ reflected: false, pending: 1 }); expect(r2.friends.map(f => f.id)).toEqual(["A"]);
    const r3 = reflectFriends([A], [A, B, C]); expect(r3).toMatchObject({ reflected: true, pending: 0 }); expect(r3.friends.map(f => f.id)).toEqual(["A", "B", "C"]);
    const r4 = reflectFriends([A, B, C], [A2, B, C]); expect(r4).toMatchObject({ reflected: false, pending: 1 }); expect(r4.friends[0]).toBe(A);
    expect(reflectFriends([A, B, C], [A2, fr("B", 2), C])).toMatchObject({ reflected: true, pending: 0 });
    expect(reflectFriends([A, B, C], [A, B, C])).toMatchObject({ reflected: false, pending: 0 });
  });
  it("시간이 지나도 1명의 대기 답은 혼자 반영하지 않는다 · 다시 하기(답이 지워짐)도 한 명의 변화 · 반영본이 없으면(R4 전 기록) 지금 값을 그대로", () => {
    const A = fr("A"), B = fr("B");
    for (let i = 0; i < 5; i++) expect(reflectFriends([A], [A, B]).reflected).toBe(false);
    expect(reflectFriends([A, B], [B])).toMatchObject({ reflected: false, pending: 1 });
    expect(reflectFriends(null, [A, B])).toMatchObject({ reflected: true }); expect(reflectFriends(null, [A])).toMatchObject({ reflected: true });
  });
  it("반영 후보는 끝낸 묶음만(19.5 · MEASURE-01 6): 끝낸 묶음이 있으면 저장된 답 전부(답은 묶음을 끝낼 때 한꺼번에 저장 — 묶음 크기가 테스트마다 달라 앞에서 자르지 않는다) · 단어가 없어도 센다 · 끝낸 묶음도 단어도 없는 세션 · 주인 기기는 뺀다", () => {
    const ans = (n: number) => Array.from({ length: n }, (_, i) => ({ questionId: `q${i}`, version: 1, level: 1 as Level }));
    const got = finishedFriends([
      { id: "a", closeness: 2, words: [1, 2, 3], rounds: 1, answers: ans(32) }, { id: "b", closeness: 2, words: null, rounds: 0, answers: ans(9) },
      { id: "c", closeness: 2, words: [1, 2, 3], rounds: 2, answers: ans(56), ownerDevice: true },
      { id: "d", closeness: 2, words: null, rounds: 1, answers: ans(24) }, { id: "e", closeness: 2, words: [], rounds: 2, answers: ans(56) },
      { id: "f", closeness: 2, words: null, rounds: 5, answers: ans(129) }, { id: "g", closeness: 2, words: [6, 7, 11], rounds: 0, answers: ans(4) },
    ]);
    // g: 끝낸 묶음이 없으면 답은 0개(단어만 센다).
    expect(got.map(f => [f.id, f.a.length, f.words])).toEqual([["a", 32, [1, 2, 3]], ["d", 24, null], ["e", 56, null], ["f", 129, null], ["g", 0, [6, 7, 11]]]);
    expect(reflectedSessions(got)[0].answers[31]).toEqual({ questionId: "q31", version: 1, level: 1 });
    // 단어 없이 센 친구도 결과지 숫자 칸 · 단계에 들어간다(친구 말은 단어를 준 친구만 — 여기서는 0개). ③ 첫 묶음 25 = 싱크로율 단계.
    const noWords = friends(1, 1, seen, "nw", 2, [], [3]).map(x => ({ ...x, words: null, rounds: 1 })), s = make(reflectedSessions(finishedFriends(noWords)));
    expect(s.head).toMatchObject({ friends: 1, answers: 25 }); expect(s.stage).toBe("words"); expect(s.summary.words).toEqual([]);
  });
  it("대기 줄은 숫자 칸 아래(글 출력도) · 숫자 칸 · 단계는 반영된 답으로 센다", () => {
    const sessions = friends(1, 1, seen, "p", 2, [], [3]), s = make(sessions, { pending: 1 });
    expect(s.head).toMatchObject({ friends: 1, answers: 25, pending: 1 });
    expect(sheetToText(s)).toContain(PENDING_LINE);
    expect(sheetToText(make(sessions))).not.toContain(PENDING_LINE);
  });
  it("새 내부 기록: 기록 · 반영본이 없을 때 · 친구 반영 · 다시 하기 · 내 답 수(테스트를 더 끝냄 — MEASURE-01) · MBTI 입력이 바뀔 때만", () => {
    const s = make([]), last: StoredSheet = { ...s, reflection: { v: 1, friends: [] } };
    expect(recordDue(null, s, false)).toBe(true);
    expect(recordDue({ ...s }, s, false)).toBe(true);
    expect(recordDue(last, s, false)).toBe(false);
    expect(recordDue(last, s, true)).toBe(true);
    expect(recordDue(last, { ...s, attempt: 2 }, false)).toBe(true);
    expect(recordDue(last, { ...s, head: { ...s.head, selfAnswers: s.head.selfAnswers - testQuestions(4).length } }, false)).toBe(true); // ④를 하기 전(154 − 25)
    expect(recordDue(last, make([], { mbti: null }), false)).toBe(true);
  });
});

describe("공유 카드(D6)", () => {
  const face = (state: CardState, extra: Partial<Parameters<typeof cardFace>[0]> = {}) => cardFace({ handle: "minji.k", state, showCount: false, line: null, ...extra });
  it("단계별 큰 글씨 / 작은 글씨: 친구 답 전 이름 / 「내가 본 나」 · 68% / 「싱크로율」 · 비교 분석 뒤 이름 두 줄 / 「68% 싱크로율」(REDESIGN-01 5.6)", () => {
    expect(face({ selfName: "설명은 세 줄까지만 듣는 몽상가", othersName: null, agreement: null, friends: 0 })).toMatchObject({ big: ["설명은 세 줄까지만 듣는 몽상가"], labels: null, small: "내가 본 나", count: null });
    expect(face({ selfName: "A", othersName: null, agreement: 68, friends: 2 })).toMatchObject({ big: ["68%"], small: "싱크로율" });
    expect(face({ selfName: "A", othersName: "B", agreement: 68, friends: 6 })).toMatchObject({ big: ["A", "B"], labels: ["내가 본 나", "남이 본 나"], small: "68% 싱크로율" });
    const all = JSON.stringify([face({ selfName: "A", othersName: null, agreement: null, friends: 0 }), face({ selfName: "A", othersName: "B", agreement: 68, friends: 6 })]);
    for (const gone of ["?%", "일치", "×", "별 하나", "단계"]) expect(all).not.toContain(gone);
  });
  it("한마디 기본 「나는 어떤 사람이야?」 · 친구 수는 스위치를 켜고 친구가 있을 때만 · 주소는 gyeolreport.com/@아이디", () => {
    const st: CardState = { selfName: "A", othersName: null, agreement: 70, friends: 3 };
    expect(face(st)).toMatchObject({ line: "나는 어떤 사람이야?", count: null, link: "gyeolreport.com/@minji.k", handle: "@minji.k" });
    expect(face(st, { showCount: true, line: "  나 이런   사람? " })).toMatchObject({ line: "나 이런 사람?", count: "친구 3명이 답해 줬어요" });
    expect(face({ ...st, friends: 0 }, { showCount: true }).count).toBeNull();
  });
  it("카드 숫자 · 이름 = 결과지 머리(같은 함수)", () => {
    for (const sessions of [[], friends(1, 1, seen, "c1"), friends(3, 1, seen, "c3"), friends(5, 1, seen, "c5")]) {
      const r = make(sessions), c = cardState(selfOf(base, "s"), sessions, "u");
      expect(c).toEqual({ selfName: r.summary.names.self, othersName: r.summary.names.others, agreement: r.head.agreement, friends: r.head.friends });
    }
  });
  it("장면 공유 글: 친구 쪽 선택이 2명 이상일 때만 · 친구에게 보인 문장 그대로(주어 = 이름) · 나만 아는 문항은 없음", () => {
    expect(sceneText({ q: "soc-2", side: "b", n: 1, k: 1 }, "민지")).toBeNull();
    expect(sceneText({ q: "gain-1", side: "a", n: 3, k: 2 }, "민지")).toBeNull();
    expect(sceneText({ q: "soc-2", side: "a", n: 3, k: 2 }, "민지")).toEqual({ count: "친구 3명 중 2명", text: "민지는 모임이 끝날 때쯤 \"벌써 가? 더 놀자\" 한다" }); // R7 22.8-1 친구 문장
  });
});

describe("MEASURE-01: 테스트 넷 — 끝낸 테스트 · 테스트 하나 보기 · ① ② 둘 다", () => {
  const sheetOf = (self: ReturnType<typeof selfOf>, selfWords: number[] | null, sessions: Sess[] = [], extra: Partial<Parameters<typeof buildResultSheet>[0]> = {}) =>
    buildResultSheet({ seed: "u", name: "민지", date: D, mbti: "INFP", self, selfWords, sessions, ...extra });
  const ko = (a: string, b: string) => a.localeCompare(b, "ko");

  it("끝낸 테스트(MEASURE-01 8): 그 테스트 문항 다 + (① ② ③) 그 묶음 단어 3개 · ④는 문항만 — 단어가 모자라거나 다른 묶음 단어면 안 끝남 · pair = ① ② 둘 다", () => {
    const all = selfOf(base, "s");
    expect(sheetOf(all, SELF_WORDS)).toMatchObject({ tests: [1, 2, 3, 4], pair: true });
    expect(sheetOf(all, W1)).toMatchObject({ tests: [1, 4], pair: false });
    expect(sheetOf(all, [...W1, ...W2])).toMatchObject({ tests: [1, 2, 4], pair: true });
    expect(sheetOf(all, [...W1.slice(0, 2), ...W2])).toMatchObject({ tests: [2, 4], pair: false }); // ① 단어 2개
    expect(sheetOf(all, [0, 4, 26])).toMatchObject({ tests: [4], pair: false }); // 예전 단어 3개는 ③ 2개 · ① 1개로 갈려 어느 테스트도 못 끝낸다
    expect(sheetOf(all, null)).toMatchObject({ tests: [4], pair: false });
    expect(sheetOf(selfIn([1, 2]), SELF_WORDS)).toMatchObject({ tests: [1, 2], pair: true }); // ③ ④ 문항을 안 함
    expect(sheetOf(all, SELF_WORDS, [], { tests: [1] })).toMatchObject({ tests: [1], pair: false }); // 서버가 준 끝낸 테스트(mergeDone)가 먼저
    for (const w of SELF_WORDS) expect(WORD_TEST[w], WORD_LIST[w]).toBe(W1.includes(w) ? 1 : W2.includes(w) ? 2 : 3);
  });

  it("테스트 하나 보기(MEASURE-01 8): 지표 · 유형 · 지도 · 유머 · 싱크로율 · 친구 답 수 · 단어가 그 테스트 것만 · 점검 0건", () => {
    const sessions = friends(3, 2, seen, "sc");
    const want: Record<TestId, { n: number; types: string[]; attach: boolean; focus: boolean; humor: readonly FacetId[] }> = {
      1: { n: 7, types: ["가까운 관계"], attach: true, focus: false, humor: [] }, 2: { n: 6, types: [], attach: false, focus: false, humor: [] },
      3: { n: 5, types: ["유머"], attach: false, focus: false, humor: HUMOR_FACETS }, 4: { n: 5, types: ["나만 아는 나"], attach: false, focus: true, humor: [] },
    };
    for (const t of [1, 2, 3, 4] as const) {
      const s = make(sessions, { scope: t }), w = want[t];
      expect(s.scope).toBe(t);
      expect(s.indicators.map(x => x.facet).sort()).toEqual([...testOf(t).facets].sort());
      expect(s.indicators).toHaveLength(w.n);
      expect(s.summary.types.map(x => x.label), `${t}`).toEqual(w.types);
      expect([!!s.maps.attach, !!s.maps.focus], `${t}`).toEqual([w.attach, w.focus]);
      expect(s.humor.bars.map(b => b.facet)).toEqual([...w.humor]);
      for (const f of s.open) expect(FACET_TEST[f]).toBe(t);
      for (const c of s.summary.top) expect(s.indicators.some(x => x.chip === c.label) || c.label === "균형", c.label).toBe(true);
      expect(s.head.selfAnswers).toBe(testQuestions(t).length);
      // 싱크로율 · 친구 답 수 = 그 테스트 친구 답으로.
      const inT = sessions.map(x => ({ ...x, answers: x.answers.filter(a => testOfId(a.questionId) === t) }));
      expect(s.head.answers).toBe(inT.reduce((n, x) => n + x.answers.length, 0));
      expect(s.head.agreement).toBe(t === 4 ? null : Math.round(overallAgreement(selfOf(base, "s"), inT)!));
      // 단어: 그 테스트 묶음만(친구 · 나) — 내 단어 칸(같이 고른 · 나만 고른) = 그 테스트의 내 단어 3개.
      if (t === 4) { expect(s.summary.words).toBeNull(); expect(s.johari).toBeUndefined(); continue; }
      const pool = new Set(wordsOfTest(t).map(i => WORD_LIST[i])), j = s.johari!;
      const labels = [...s.summary.words!, ...j.open, ...j.blind, ...j.hidden].map(c => c.label);
      expect(labels.length).toBeGreaterThan(0);
      for (const l of labels) expect(pool.has(l), `${t} ${l}`).toBe(true);
      expect([...j.open, ...j.hidden].map(c => c.label).sort(ko)).toEqual([W1, W2, W3][t - 1].map(i => WORD_LIST[i]).sort(ko));
      expect(stageProblems(s), `${t}`).toEqual([]); expect(sheetProblems(s), `${t}`).toEqual([]);
    }
    // 저장용 전체 결과지는 그대로 23성향 · 지도 둘 · 유머.
    const whole = make(sessions);
    expect(whole.scope).toBeUndefined(); expect(whole.indicators).toHaveLength(FACETS.length);
    expect(whole.summary.types.map(x => x.label)).toEqual(["가까운 관계", "나만 아는 나", "유머"]);
  });

  it("결 이름 · MBTI 비교(FREE-01 §1 · MEASURE-01 8): ① ② 둘 다 끝냈을 때 ① · ② 보기에만 — ③ · ④ 보기 · ①만 끝냈을 때는 없음(저장용 전체 결과지의 MBTI 표는 늘)", () => {
    const sessions = friends(2, 5, seen, "nm"), self = selfOf(base, "s");
    for (const t of [1, 2] as const) {
      const s = make(sessions, { scope: t }), text = sheetToText(s);
      expect(s.summary.names.self).toBe(nameOf(selfScores(self), "u")!.text); expect(s.summary.names.selfLine).not.toBeNull();
      expect(s.summary.names.others).toBe(cardState(self, sessions, "u").othersName); expect(s.summary.names.others).not.toBeNull();
      expect(s.mbti.shown).toBe(true);
      // 친구 칸은 ① · ② 넷 면을 함께 본다(테스트 하나 보기에서도 전체 친구 답의 열린 면 — 그 테스트 면만 쓰면 친구 유형이 끝내 안 나온다).
      expect(s.mbti.rows.map(r => r.others)).toEqual(make(sessions).mbti.rows.map(r => r.others));
      expect(s.mbti.others).toMatch(/^[EI][NS][FT][JP]$/);
      expect(text).toContain("■ MBTI 비교"); expect(text).toContain(`  내가 본 나 — ${s.summary.names.self}`); expect(text).toContain(`  남이 본 나 — ${s.summary.names.others}`);
    }
    for (const t of [3, 4] as const) {
      const s = make(sessions, { scope: t }), text = sheetToText(s);
      expect(s.summary.names).toEqual({ self: null, others: null, selfLine: null, othersLine: null });
      expect(s.mbti.shown).toBe(false);
      expect(text).not.toContain("■ MBTI 비교"); expect(text).not.toMatch(/내가 본 나 —|남이 본 나 —/);
    }
    // ①만 끝낸 주인: ① 보기에도 결 이름 · MBTI 비교가 없다. 저장용 전체 결과지의 MBTI 표는 그대로(빈 칸은 빈 대로).
    const one = sheetOf(selfIn([1]), W1, friends(2, 5, seen, "nm", 2, [], [1]), { scope: 1 });
    expect(one).toMatchObject({ pair: false, tests: [1] }); expect(one.mbti.shown).toBe(false);
    expect(one.summary.names).toEqual({ self: null, others: null, selfLine: null, othersLine: null });
    expect(sheetToText(one)).not.toContain("■ MBTI 비교");
    expect(stageProblems(one)).toEqual([]);
    const whole = sheetOf(selfIn([1]), W1);
    expect(whole.mbti.shown).toBe(true); expect(whole.summary.names.self).toBeNull(); expect(sheetToText(whole)).toContain("■ MBTI 비교");
  });

  it("PAIR_LINE(FREE-01 §13): ①을 끝내고 ②를 안 했으면 ① 보기 · 전체 글의 머리 줄 아래 한 줄 — ②를 끝내면 사라짐 · ② · ③ 보기에는 없음", () => {
    const sheet = (tests: TestId[], scope?: TestId) => sheetOf(selfOf(base, "s"), SELF_WORDS, [], { tests, ...(scope ? { scope } : {}) });
    expect(PAIR_LINE).toBe("「나 리더형이야?」까지 하면 결 이름 · MBTI 비교가 열려요"); // MAIN-05 [7]: 기호 대신 ② 테스트 이름
    expect(PAIR_LINE.startsWith(`「${testOf(2).title}」`)).toBe(true);
    for (const [tests, scope] of [[[1], 1], [[1], undefined], [[1, 3], 1], [[1, 3, 4], undefined]] as const) {
      const s = sheet([...tests], scope), lines = sheetToText(s).split("\n");
      expect(lines, `${tests} ${scope}`).toContain(PAIR_LINE);
      expect(lines.indexOf(PAIR_LINE)).toBe(lines.indexOf(headLine(s)) + 2); // 머리 줄 · 빈 줄 다음
    }
    for (const [tests, scope] of [[[1, 2], 1], [[1, 2], undefined], [[1, 3], 3], [[2], 2], [[3], 3], [[4], 4]] as const) expect(sheetToText(sheet([...tests], scope)), `${tests} ${scope}`).not.toContain(PAIR_LINE);
  });

  it("글 출력 — 테스트 하나 보기(MEASURE-01 8): 제목에 테스트 이름 · 지표 수 · 그 테스트의 지도 · 유머만(① 가까운 관계 · ③ 유머 · ④ 나만 아는 나)", () => {
    const sessions = friends(3, 2, seen, "tx");
    for (const t of [1, 2, 3, 4] as const) {
      const text = sheetToText(make(sessions, { scope: t }));
      expect(text.split("\n")[0]).toBe(`민지의 결 리포트 · ${testOf(t).title}`);
      expect(text).toContain(`■ 지표 ${testOf(t).facets.length}개`);
      expect([text.includes("가까운 관계 지도"), text.includes("나만 아는 나 지도"), text.includes("  유머 — 대표 스타일")], `${t}`).toEqual([t === 1, t === 4, t === 3]);
    }
    const whole = sheetToText(make(sessions));
    expect(whole.split("\n")[0]).toBe("민지의 결 리포트");
    for (const k of ["가까운 관계 지도", "나만 아는 나 지도", "  유머 — 대표 스타일", `■ 지표 ${FACETS.length}개`]) expect(whole).toContain(k);
  });

  it("④ 보기(FREE-01 §1 — 친구에게 묻지 않는 테스트): 친구 부분 없음 · 머리 한 줄 「친구에게 묻지 않는 테스트」 · 다음 사다리 없음 · 점검 0건(④만 끝낸 주인의 전체 결과지도)", () => {
    const s = make(friends(3, 2, seen, "h4"), { scope: 4 });
    expect(s.stage).toBe("solo");
    expect(s.head).toMatchObject({ agreement: null, friends: 0, answers: 0 });
    expect(s.next).toBeUndefined(); expect(s.johari).toBeUndefined(); expect(s.summary.words).toBeNull(); expect(s.summary.topOthers).toBeNull();
    for (const x of s.indicators) { expect(x.others, x.name).toBeNull(); expect(x.friends, x.name).toBeNull(); expect(x.friendFact, x.name).toBeNull(); }
    expect(s.maps.focus!.others).toBeNull();
    expect(headLine(s)).toBe("내 답 25문항 · 친구에게 묻지 않는 테스트");
    // 친구에게 묻지 않으니 「다음에 열리는 것」이 없는 게 맞다 — 점검이 그것을 문제로 잡으면 안 된다.
    expect(stageProblems(s)).toEqual([]);
    expect(sheetProblems(s)).toEqual([]);
    const only4 = sheetOf(selfIn([4]), null);
    expect(only4).toMatchObject({ tests: [4], stage: "solo" }); expect(only4.next).toBeUndefined();
    expect(stageProblems(only4)).toEqual([]);
  });

  it("④ 보기 글 출력: 싱크로율 · 친구 수 · 친구 답 칸 줄이 없다(화면 RecordSheet처럼 머리 한 줄만 — 「친구가 첫 묶음을 답하면 열려요」를 쓰지 않는다)", () => {
    const text = sheetToText(make([], { scope: 4 }));
    expect(text).toContain("내 답 25문항 · 친구에게 묻지 않는 테스트");
    expect(text).not.toContain("싱크로율");
    expect(text).not.toMatch(/\[친구 \d+명\]|\[친구 답 \d+개\]/);
    expect(text).not.toContain(SYNC_LOCKED);
  });

  it("MBTI 표 빈 칸(FREE-01 §5): 나온 칸만 채우고 빈 칸은 빈 대로 — 「—」 · 「-」 없음(입력 없음 · 내 값 없음 · 친구 값 없음)", () => {
    // ①만 끝냄: 공감(T/F)만 내 값이 있고 사교 · 상상 · 계획은 비어 있다.
    const one = sheetOf(selfIn([1]), W1), t = mbtiPart(one)!;
    expect(t).not.toMatch(/—|\| -|- \|/);
    expect(t).toContain("  | E/I | I |  |"); expect(t).toMatch(/\| T\/F \| F \| F \d+%/);
    expect(t.split("\n")[t.split("\n").findIndex(l => l.includes("| J/P |")) + 1]).toBe("  입력 INFP");
    // 입력 없음 · 친구 열(친구 값이 열린 줄만 채움).
    const none = sheetOf(selfOf(base, "s"), SELF_WORDS, friends(1, 2, seen, "mb", 2, [], [1]), { mbti: null }), u = mbtiPart(none)!; // ① 친구만 — 공감(T/F)만 친구 값
    expect(none.mbti.friendsOpen).toBe(true); expect(none.mbti.rows.some(r => r.others === null)).toBe(true);
    expect(u).not.toMatch(/—|\| -|- \|/);
    expect(u).toContain("| | 입력 | 내 답 | 친구 답 |");
    for (const r of none.mbti.rows) if (!r.others) expect(u).toMatch(new RegExp(`\\| ${r.axis.replace("/", "\\/")} \\|  \\| [A-Z] \\d+%[^|]*\\|  \\|`));
  });

  it("성향 열림 = 그 성향 친구 답 6개(FACET_OPEN_ANSWERS · MEASURE-01 6): 5개면 닫힘 · 6개면 그 성향만 열림 — 테스트 묶음이 아니라 성향마다", () => {
    expect(FACET_OPEN_ANSWERS).toBe(6);
    const r = seededRandom(hash32("o6"));
    const A: Sess = { id: "A", closeness: 2, words: [W3[0], 15, 24], answers: testQuestions(3).map(q => ({ questionId: q.id, version: q.version, level: lvl(seen[q.facet] ?? 50, r) })) };
    const mood1 = QUESTION_BY_ID.get("mood-1")!, B: Sess = { id: "B", closeness: 2, words: [], answers: [{ questionId: mood1.id, version: mood1.version, level: 2 }] };
    const five = make([A], { scope: 3 }), six = make([A, B], { scope: 3 });
    expect(five.stage).toBe("words"); expect(five.open).toEqual([]);
    expect(six.stage).toBe("domains"); expect(six.open).toEqual(["mood"]);
    expect(six.indicators.filter(x => x.others !== null).map(x => x.facet)).toEqual(["mood"]);
    expect(six.humor.bars.filter(b => b.others !== null).map(b => b.facet)).toEqual(["mood"]);
    expect(six.humor.othersStyle).toBeNull(); // 유머 4성향이 다 열리기 전
    for (const s of [five, six]) { expect(stageProblems(s)).toEqual([]); expect(sheetProblems(s)).toEqual([]); }
  });

  it("점검(바뀐 기준 — MEASURE-01 6): 가까운 관계 지도 친구 값은 확인 · 거리가 열렸을 때, 유머 친구 스타일은 유머 4성향이 다 열렸을 때 — 전체 열림 전에도 된다(예전 「전체 열림에만」) · 그 성향이 안 열렸으면 잡는다", () => {
    const a = make(friends(1, 2, seen, "ck", 2, [], [1]));
    expect(a.stage).toBe("domains"); expect(a.open).toEqual(expect.arrayContaining(["check", "dist"])); expect(a.maps.attach!.others).not.toBeNull();
    expect(stageProblems(a)).toEqual([]);
    expect(stageProblems({ ...a, open: a.open.filter(f => f !== "dist") })).toContain("domains 단계에 가까운 관계 친구 값(확인 · 거리가 열리기 전)");
    expect(stageProblems({ ...a, open: a.open.filter(f => f !== "check") })).toContain("domains 단계에 가까운 관계 친구 값(확인 · 거리가 열리기 전)");
    const h = make(friends(2, 1, seen, "hm", 2, [], [3]));
    expect(h.stage).toBe("domains"); expect(h.open).toEqual(expect.arrayContaining([...HUMOR_FACETS])); expect(h.humor.othersStyle).not.toBeNull();
    expect(stageProblems(h)).toEqual([]);
    for (const f of HUMOR_FACETS) expect(stageProblems({ ...h, open: h.open.filter(x => x !== f) }), f).toContain("domains 단계에 유머 친구 값(유머 4성향이 열리기 전)");
  });

  it("점검(MEASURE-01 8): 테스트 하나 보기에 다른 테스트 성향 · 결 이름 · MBTI 비교(① ② 둘 다 끝내기 전 · ③ · ④ 보기)가 섞이면 잡는다", () => {
    const sessions = friends(2, 5, seen, "mx"), s3 = make(sessions, { scope: 3 }), s1 = make(sessions, { scope: 1 });
    const soc = make([], { scope: 2 }).indicators.find(x => x.facet === "soc")!;
    expect(stageProblems(s3)).toEqual([]); expect(stageProblems(s1)).toEqual([]);
    expect(stageProblems({ ...s3, indicators: [...s3.indicators, soc] })).toContain("다른 테스트 성향: 사교");
    expect(stageProblems({ ...s3, summary: { ...s3.summary, names: s1.summary.names } })).toContain("결 이름(① · ② 둘 다 끝내기 전 · ③ · ④ 보기)");
    expect(stageProblems({ ...s3, mbti: { ...s3.mbti, shown: true } })).toContain("MBTI 비교(① · ② 둘 다 끝내기 전 · ③ · ④ 보기)");
    expect(stageProblems({ ...s1, pair: false })).toEqual(expect.arrayContaining(["결 이름(① · ② 둘 다 끝내기 전 · ③ · ④ 보기)", "MBTI 비교(① · ② 둘 다 끝내기 전 · ③ · ④ 보기)"]));
  });

  it("새 성향(갈등 · 기준 · 시선 — MEASURE-01 2): 뱅크 결론 칸이 없어도 결과지가 깨지지 않는다 — 표기 · 근거 · 사실 줄은 그대로, 없는 뱅크 칸의 한 줄 뜻은 빈 채로 · 깨진 값 0", () => {
    const s = make(friends(3, 2, { ...seen, clash: 98 }, "nf")); // 친구는 갈등을 높게 — 차이 결론 자리(20점 이상)도 지나간다
    const NEW = ["clash", "strict", "gaze"] as const;
    for (const f of NEW) {
      const x = s.indicators.find(i => i.facet === f)!;
      expect(x.self, f).not.toBeNull(); expect(x.selfLabel).toBe(leanLabel(f, x.self!));
      expect(x.mine).toHaveLength(QUESTIONS.filter(q => q.facet === f).length); expect(x.mineFact).not.toBeNull();
      if (!(f in C.facets)) { expect(x.lines, f).toEqual([]); expect(x.picks, f).toEqual([]); } else expect(x.lines.length).toBeLessThanOrEqual(2);
    }
    const clash = s.indicators.find(i => i.facet === "clash")!;
    expect(clash.others).not.toBeNull(); expect(Math.abs(clash.others! - clash.self!)).toBeGreaterThanOrEqual(20);
    expect(sheetProblems(s)).toEqual([]);
    expect(sheetToText(s)).toContain("  갈등  (부딪힘을 피함 ↔ 바로 꺼내 풀기)  ○ 나 ");
    expect(sheetProblems(make(friends(3, 2, { ...seen, clash: 98 }, "nf"), { scope: 1 }))).toEqual([]);
    // ④ 보기(기준 · 시선): 깨진 값 0(④ 보기의 점검은 따로 — 위 「④ 보기」 시험).
    const four = make([], { scope: 4 });
    for (const f of ["strict", "gaze"] as const) expect(four.indicators.find(i => i.facet === f)!.self, f).not.toBeNull();
    expect(sheetToText(four).split("\n").filter(l => /undefined|NaN|null|\{[^}]*\}/.test(l))).toEqual([]);
  });

  it("①만 끝낸 주인(저장용 전체 결과지): 안 한 테스트 성향은 「아직」 한 줄 · ④ 성향은 「「나만 아는 나」를 하면 열려요」 · 유머 스타일 · 결 이름 없음 · ①은 그대로 — 같은 줄이 여러 번이어도 반복 검사에 걸리지 않는다", () => {
    const s = sheetOf(selfIn([1]), W1);
    expect(s).toMatchObject({ tests: [1], pair: false });
    for (const t of [2, 3] as const) for (const f of testOf(t).facets) { const x = s.indicators.find(i => i.facet === f)!; expect(x.self, f).toBeNull(); expect(x.lines, f).toEqual([NOT_YET_LINE]); }
    for (const f of testOf(4).facets) expect(s.indicators.find(i => i.facet === f)!.lines, f).toEqual([HIDDEN_LOCKED]);
    for (const f of testOf(1).facets) expect(s.indicators.find(i => i.facet === f)!.self, f).not.toBeNull();
    expect(s.humor.style).toBeNull(); expect(s.maps.attach?.selfType).toBeTruthy(); expect(s.maps.focus).toBeNull();
    expect(s.summary.names).toEqual({ self: null, others: null, selfLine: null, othersLine: null });
    expect(sheetToText(s)).toContain(`  나만 아는 나 지도 — ${HIDDEN_LOCKED}`);
    expect(sheetProblems(s).filter(x => x.startsWith("반복"))).toEqual([]);
    expect(stageProblems(s)).toEqual([]);
  });

  it("①만 끝낸 주인: 친구가 ① 두 묶음(56)을 다 답하면 전체 열림 — 다음에 열리는 것 없음 · 점검 0건 · ② ③ 친구 값 없음 · 남이 본 나 이름은 ① ② 둘 다 끝내야(카드 이름도 없음) / 그 전(① 첫 묶음)에는 다음 사다리 [32, 42]", () => {
    const self = selfIn([1]), done = friends(1, 2, seen, "c56", 2, [], [1]), s = sheetOf(self, W1, done);
    expect(s.stage).toBe("full"); expect(s.next).toBeUndefined(); expect(s.summary.names.others).toBeNull();
    for (const f of [...testOf(2).facets, ...testOf(3).facets]) expect(s.indicators.find(i => i.facet === f)!.others, f).toBeNull();
    expect(stageProblems(s)).toEqual([]); expect(sheetProblems(s)).toEqual([]);
    expect(cardState(self, done, "u")).toMatchObject({ selfName: null, othersName: null });
    expect(sheetOf(self, W1, done, { scope: 1 }).stage).toBe("full");
    const before = sheetOf(self, W1, friends(1, 1, seen, "c32", 2, [], [1]));
    expect(before.stage).toBe("domains");
    expect(before.next!.steps.map(x => [x.at, x.people, x.label])).toEqual([[32, 1, "싱크로율"], [42, 1, "성향별 비교"]]);
    expect(before.next!.left).toBe(18);
  });
});

describe("MAIN-05 [7] 표지 질문의 답 · [6] 맞춤법", () => {
  it("결과지 맨 위 답(coverAnswer — 이미 있는 값만): ① 가까운 관계 유형 · ② 주도 칩 · ③ 유머 방식 · ④ 나만 아는 나 유형 · 친구 값은 열렸을 때만 · 전체 결과지는 없음", () => {
    const solo = (t: TestId) => make([], { scope: t });
    const lead = (s: ResultSheet) => s.indicators.find(x => x.facet === "lead")!;
    expect(coverAnswer(solo(1))).toEqual({ self: solo(1).maps.attach!.selfType, others: null });
    expect(coverAnswer(solo(2))).toEqual({ self: lead(solo(2)).chip, others: null });
    expect(["리더형", "조력형", "균형"]).toContain(coverAnswer(solo(2))!.self);
    expect(coverAnswer(solo(3))).toEqual({ self: solo(3).humor.style, others: null });
    expect(coverAnswer(solo(4))).toEqual({ self: solo(4).maps.focus!.selfType, others: null });
    expect(coverAnswer(make([]))).toBeNull(); // 테스트 하나 보기가 아님
    // 친구 값: 그 값이 결과지에 열린 때만(① 두 묶음 한 명 = 확인 · 거리 열림).
    const open1 = make(friends(1, 2, seen, "ca1", 2, [], [1]), { scope: 1 });
    expect(coverAnswer(open1)).toEqual({ self: open1.maps.attach!.selfType, others: open1.maps.attach!.othersType });
    expect(coverAnswer(open1)!.others).toBeTruthy();
    // 글 출력: 제목 다음 줄 「나 회피형이야? → ○○ (친구들이 본 나 — ○○)」.
    const lines = sheetToText(open1).split("\n");
    expect(lines[1]).toBe(`${testOf(1).title} → ${open1.maps.attach!.selfType} (${COVER_OTHERS} — ${open1.maps.attach!.othersType})`);
    expect(sheetToText(solo(4)).split("\n")[1]).toBe(`${testOf(4).title} → ${solo(4).maps.focus!.selfType}`);
    // 화면: 테스트 이름(kicker) 바로 아래 · 「○○의 결 리포트」 제목 위 — 크게(40px · --accent, 없으면 연두).
    for (const t of [1, 2, 3, 4] as const) {
      const html = renderToStaticMarkup(createElement(RecordSheet, { sheet: solo(t), onShare: () => undefined }));
      const at = html.indexOf(`data-sheet-answer="${t}"`);
      expect(at, `${t}`).toBeGreaterThan(html.indexOf(`data-record-test="${t}"`));
      expect(at, `${t}`).toBeLessThan(html.indexOf("data-record-title"));
      expect(html).toContain(`<b>${coverAnswer(solo(t))!.self}</b>`);
      expect(html).not.toContain("data-sheet-answer-others");
    }
    const withOthers = renderToStaticMarkup(createElement(RecordSheet, { sheet: open1, onShare: () => undefined }));
    expect(withOthers).toContain(`data-sheet-answer-others="true">${COVER_OTHERS} — ${open1.maps.attach!.othersType}</small>`);
    // 값이 없으면 그리지 않는다.
    const empty = { ...solo(3), humor: { ...solo(3).humor, style: null } };
    expect(coverAnswer(empty)).toBeNull();
    expect(renderToStaticMarkup(createElement(RecordSheet, { sheet: empty, onShare: () => undefined }))).not.toContain("data-sheet-answer");
    const css = readFileSync("src/components/mirror/record/record.module.css", "utf8");
    expect(css).toMatch(/\.answer b \{[^}]*font-size: 40px;[^}]*color: var\(--accent\)/);
  });
  it("얻기 「더 나아질 기회를 좇음」 — 뱅크(reportBankC.json)를 직접 고친 3곳 · 「쫓길 수 있어요」(쫓기다)만 남는다", () => {
    const raw = JSON.stringify(BANK_C);
    expect((BANK_C as { facets: Record<string, { high: string }> }).facets.gain.high).toBe("더 나아질 기회를 좇음");
    expect(C.facets.gain.bands["80-100"].conclusion.map(v => v.text)).toContain("더 나아질 기회를 좇는 마음이 확실히 엔진처럼 돌고 있어요.");
    expect(raw).toContain("기회를 좇기보다 고르는 쪽에 가까워요.");
    expect(raw.match(/쫓[^"]*/g)).toEqual(["쫓길 수 있어요."]);
  });
});

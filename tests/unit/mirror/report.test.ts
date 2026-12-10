// 결 리포트 결과지(REDESIGN-03 v3): 1장 표기 · 2.1 칩 · 2.2 지도 경계 · 4장 단계별 노출 · 5장 분포 3명 · 반영 규칙 · 자동 점검 · 공유 카드 · 링크 미리보기.
import { describe, expect, it } from "vitest";
import { BASE_FACETS, CORE_QUESTIONS, EXTRA_FACETS, QUESTIONS, type FacetId } from "../../../src/data/mirror/questions";
import { BALANCED_NAME, NAME_DICT } from "../../../src/data/mirror/names";
import { BANNED, NAME_ADDON, NAME_LINE, NAME_LINE_AVOID } from "../../../src/data/mirror/reportBank";
import { hash32, seededRandom } from "../../../src/lib/mirror/hash";
import BANK_C from "../../../src/data/mirror/reportBankC.json";
import {
  answerCounts, ATTACHMENT_LABEL, attachment, FOCUS_LABEL, focusType, humorLabel, mapTypeLabel, mbtiFromFacets, nameOf, pickRound, ROUND_SIZE, selfScores,
  type Answer, type Closeness, type FriendSession, type Level,
} from "../../../src/lib/mirror/measure";
import { cardFace, previewPath, previewVersion, sceneText, type CardState } from "../../../src/lib/mirror/card";
import { galaxySvg } from "../../../src/lib/mirror/galaxy";
import { skySvg } from "../../../src/lib/mirror/ogSky";
import { skyLayout } from "../../../src/lib/mirror/render/layout";
import {
  buildResultSheet, cardState, COMING_SOON, evidenceRows, finishedFriends, headLine, heldText, ISSUE_MARK, ITEM_MIN_PEOPLE, leanLabel, MBTI_NOTE, nameLine, NOT_YET_LINE, PENDING_LINE, rawPercent, recordDue, reflectedSessions, reflectFriends,
  sheetProblems, sheetToText, stageProblems, typeChip, type ReflectedFriend, type ResultSheet, type StoredSheet,
} from "../../../src/lib/mirror/report";

type P = Partial<Record<FacetId, number>>;
const lvl = (t: number, r: () => number): Level => Math.max(0, Math.min(3, Math.round((t / 100) * 3 + (r() - 0.5) * 1.1))) as Level;
const selfOf = (p: P, seed: string, hidden = true) => { const r = seededRandom(hash32(seed)); return new Map(QUESTIONS.filter(q => hidden || q.friend).map(q => [q.id, { questionId: q.id, version: q.version, level: lvl(p[q.facet] ?? 50, r) } as Answer])); };
function friends(n: number, rounds: number, truth: P, seed: string, closeness: Closeness = 2, prior: (FriendSession & { words: number[] })[] = []) {
  const out = [...prior];
  for (let i = 0; i < n; i++) {
    const r = seededRandom(hash32(`${seed}:${i}`)), id = `${seed}-${i}`, asked = new Set<string>(), answers: Answer[] = [];
    for (let k = 0; k < rounds; k++) for (const q of pickRound({ asked, counts: answerCounts([...out, { id, closeness, answers }]), seed: id })) { asked.add(q.id); answers.push({ questionId: q.id, version: q.version, level: lvl(truth[q.facet] ?? 50, r) }); }
    out.push({ id, closeness, answers, words: [i % 40, (i + 7) % 40, (i + 13) % 40] });
  }
  return out;
}
const base: P = { soc: 41, lead: 35, emp: 80, trust: 62, plan: 58, drive: 40, imag: 92, inq: 10, emo: 35, worry: 55, check: 48, dist: 52, mood: 40, cope: 60, tease: 25, selfdp: 75, adapt: 72, gain: 55, guard: 70, sense: 81 };
const seen: P = { ...base, soc: 88, plan: 15, emo: 72 };
const D = "2026-12-02T03:00:00Z";
const make = (sessions: (FriendSession & { words: number[] | null })[], extra: Partial<Parameters<typeof buildResultSheet>[0]> = {}): ResultSheet =>
  buildResultSheet({ seed: "u", name: "민지", date: D, mbti: "INFP", self: selfOf(base, "s"), selfWords: [0, 4, 26], sessions, ...extra });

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
  const cases: [string, (FriendSession & { words: number[] })[], ResultSheet["stage"]][] = [
    ["혼자", [], "solo"], ["17", friends(1, 1, seen, "s17"), "words"], ["51", friends(3, 1, seen, "s51"), "domains"], ["85", friends(5, 2, seen, "s85"), "full"], ["40명", friends(40, 1, seen, "s40"), "full"],
  ];
  it.each(cases)("%s: 단계 · 노출이 4장 표와 같고 점검 0건", (_, sessions, stage) => {
    const s = make(sessions);
    expect(s.stage).toBe(stage);
    expect(stageProblems(s)).toEqual([]);
    expect(sheetProblems(s)).toEqual([]);
  });
  it("혼자: 싱크로율 자리는 안내 · 다음에 열리는 것이 맨 위(13.4) · 친구 말 · 조하리 없음 / 17부터 맨 아래", () => {
    const solo = make([]), w = make(friends(1, 1, seen, "a"));
    expect(solo.head.agreement).toBeNull(); expect(solo.next).toMatchObject({ top: true, left: 17 }); expect(solo.summary.words).toBeNull(); expect(solo.johari).toBeUndefined();
    expect(w.head.agreement).not.toBeNull(); expect(w.next?.top).toBe(false); expect(w.summary.words?.length).toBeGreaterThan(0); expect(w.johari).toBeDefined();
  });
  it("단어 칸(21.6): 같이 고른 단어 · 친구들만 고른 단어 · 나만 고른 단어 셋 — 아무도 안 고른 단어(아직 모르는 나) 칸 없음", () => {
    const w = make(friends(3, 1, seen, "j"));
    expect(Object.keys(w.johari!)).toEqual(["open", "blind", "hidden"]);
    const t = sheetToText(w);
    for (const k of ["같이 고른 단어", "친구들만 고른 단어", "나만 고른 단어"]) expect(t).toContain(k);
    for (const k of ["아직 모르는 나", "열린 나", "나만 모르는 나"]) expect(t).not.toContain(k);
  });
  it("A 머리 작은 글자: 「내 답 100문항 · 친구 n명 반영」 · 날짜 · 호 · 발행일 없음(4.1)", () => {
    const s = make(friends(3, 1, seen, "h"));
    expect(headLine(s)).toBe("내 답 100문항 · 친구 3명 반영");
    expect(sheetToText(s)).not.toMatch(ISSUE_MARK);
    expect(ISSUE_MARK.test("결 보고서 3호 · No. 7KQ4P · 2026.12.07")).toBe(true);
  });
  it("문항별 친구 분포는 그 문항에 3명 이상 답했을 때만(1명짜리 칸이 있어도 보임) · 칸 합 = 답한 수", () => {
    const s = make(friends(6, 2, seen, "d"));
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
    const full = make(friends(6, 2, seen, "d"));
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
  it("51 단계: 친구 값이 아직 안 열린 면은 내 칸만(친구 줄 · 숫자 없음 — 지금 안 보이는 것은 그대로)", () => {
    const s = make(friends(3, 1, seen, "s51"));
    expect(s.stage).toBe("domains");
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
      expect(s.stage).toBe("full");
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
  it("MBTI: 주석 한 줄은 늘 · 입력 없으면 「—」 · 친구 열은 51 단계부터", () => {
    const a = make([]), b = make([], { mbti: null }), c = make(friends(5, 2, seen, "m"));
    for (const s of [a, b, c]) { expect(s.mbti.note).toBe(MBTI_NOTE); expect(sheetToText(s)).toContain(MBTI_NOTE); }
    expect(a.mbti.input).toBe("INFP"); expect(b.mbti.input).toBeNull(); expect(sheetToText(b)).toContain("—");
    expect(a.mbti.friendsOpen).toBe(false); expect(c.mbti.friendsOpen).toBe(true); expect(c.mbti.others).toMatch(/^[EI][NS][FT][JP]$/);
  });
  it("결과지 유형 글자 = 2.2 규칙 함수(요약 칩 · 지도)", () => {
    const s = make(friends(5, 2, seen, "t")), v = (f: FacetId) => s.indicators.find(x => x.facet === f)!.self!;
    expect(s.summary.types.find(x => x.label === "가까운 관계")!.value).toBe(mapTypeLabel(attachment(v("check"), v("dist")), ATTACHMENT_LABEL));
    expect(s.summary.types.find(x => x.label === "나만 아는 나")!.value).toBe(mapTypeLabel(focusType(v("gain"), v("guard")), FOCUS_LABEL));
  });
});

describe("반영 규칙(5장 v3 — 실시간이 익명을 깨지 않게)", () => {
  const fr = (id: string, rounds = 1, w: number[] = [1, 2, 3]): ReflectedFriend => ({ id, closeness: 2, words: w, a: Array.from({ length: rounds * ROUND_SIZE }, (_, i) => [`q${i}`, 1, (i % 4) as Level]) });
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
  it("반영 후보는 끝낸 회차만(19.5): 17개를 마친 회차는 단어가 없어도 센다 · 끝낸 회차가 없는 세션 · 주인 기기는 빼고, 진행 중 회차 답은 자른다", () => {
    const ans = (n: number) => Array.from({ length: n }, (_, i) => ({ questionId: `q${i}`, version: 1, level: 1 as Level }));
    const got = finishedFriends([
      { id: "a", closeness: 2, words: [1, 2, 3], rounds: 1, answers: ans(22) }, { id: "b", closeness: 2, words: null, rounds: 0, answers: ans(9) },
      { id: "c", closeness: 2, words: [1, 2, 3], rounds: 2, answers: ans(34), ownerDevice: true },
      { id: "d", closeness: 2, words: null, rounds: 1, answers: ans(20) }, { id: "e", closeness: 2, words: [], rounds: 2, answers: ans(34) },
    ]);
    expect(got.map(f => [f.id, f.a.length, f.words])).toEqual([["a", 17, [1, 2, 3]], ["d", 17, null], ["e", 34, null]]);
    expect(reflectedSessions(got)[0].answers[16]).toEqual({ questionId: "q16", version: 1, level: 1 });
    // 단어 없이 센 친구도 결과지 숫자 칸 · 단계에 들어간다(친구 말은 단어를 준 친구만 — 여기서는 0개).
    const noWords = friends(1, 1, seen, "nw").map(x => ({ ...x, words: null, rounds: 1 })), s = make(reflectedSessions(finishedFriends(noWords)));
    expect(s.head).toMatchObject({ friends: 1, answers: 17 }); expect(s.stage).toBe("words"); expect(s.summary.words).toEqual([]);
  });
  it("대기 줄은 숫자 칸 아래(글 출력도) · 숫자 칸 · 단계는 반영된 답으로 센다", () => {
    const sessions = friends(1, 1, seen, "p"), s = make(sessions, { pending: 1 });
    expect(s.head).toMatchObject({ friends: 1, answers: 17, pending: 1 });
    expect(sheetToText(s)).toContain(PENDING_LINE);
    expect(sheetToText(make(sessions))).not.toContain(PENDING_LINE);
  });
  it("새 내부 기록: 기록 · 반영본이 없을 때 · 친구 반영 · 다시 하기 · 15문항 · MBTI 입력이 바뀔 때만", () => {
    const s = make([]), last: StoredSheet = { ...s, reflection: { v: 1, friends: [] } };
    expect(recordDue(null, s, false)).toBe(true);
    expect(recordDue({ ...s }, s, false)).toBe(true);
    expect(recordDue(last, s, false)).toBe(false);
    expect(recordDue(last, s, true)).toBe(true);
    expect(recordDue(last, { ...s, attempt: 2 }, false)).toBe(true);
    expect(recordDue(last, { ...s, head: { ...s.head, selfAnswers: 85 } }, false)).toBe(true);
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
  it("미리보기 주소 꼬리(덕짱 3 답): 이름 · % · 한마디 · 친구 수 스위치가 바뀌면 바뀌고, 답 받기를 끄면 값과 상관없이 하나", () => {
    const st: CardState = { selfName: "A", othersName: null, agreement: 70, friends: 3 }, base = { state: st, line: null, showCount: false, receiving: true };
    const v = previewVersion(base);
    expect(previewVersion({ ...base })).toBe(v);
    for (const x of [{ state: { ...st, agreement: 71 } }, { state: { ...st, selfName: "B" } }, { state: { ...st, othersName: "C" } }, { line: "나 어때?" }, { showCount: true }, { receiving: false }]) expect(previewVersion({ ...base, ...x }), JSON.stringify(x)).not.toBe(v);
    // 미리보기 그림(4판)은 친구 은하를 모두 그리므로 친구 수가 바뀌면 스위치와 상관없이 주소도 바뀐다 · 한마디는 정리한 값으로.
    expect(previewVersion({ ...base, state: { ...st, friends: 9 } })).not.toBe(v);
    expect(previewVersion({ ...base, line: "  나 어때? " })).toBe(previewVersion({ ...base, line: "나 어때?" }));
    expect(previewVersion({ ...base, receiving: false })).toBe(previewVersion({ ...base, state: { ...st, agreement: 10 }, line: "x", receiving: false }));
    expect(previewPath("minji.k", v)).toBe(`/api/mirror/og/minji.k?v=${v}`);
  });
  it("링크 미리보기 은하: 같은 시드면 같은 그림 · 별 수만큼 원(네모 없음)", () => {
    const a = galaxySvg(123, 560, { count: 400 }), b = galaxySvg(123, 560, { count: 400 });
    expect(a).toBe(b);
    expect(a).not.toBe(galaxySvg(124, 560, { count: 400 }));
    expect(a.match(/<circle /g)!.length).toBeGreaterThanOrEqual(400);
    expect(a).not.toContain("<rect ");
  });
});

describe("링크 미리보기 「내 하늘」 그림(REDESIGN-01 3장)", () => {
  const sky = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `f${i}`, seed: 1000 + i * 7919, stage: 1 + (i % 5), group: i % 3, agree: i % 4 ? 40 + (i * 7) % 55 : null, answered: 17 * (1 + (i % 3)) }));
  it("요소 6,000개 이하 · 별은 원(네모는 바탕 하나뿐) · 그라데이션은 색마다 하나 · 같은 값이면 같은 그림", () => {
    for (const n of [0, 5, 40, 120]) {
      const { svg, elements } = skySvg({ galaxySeed: 4242, friends: sky(n) });
      expect(elements).toBeLessThanOrEqual(6000);
      expect((svg.match(/<(circle|ellipse|rect) /g) ?? []).length).toBeLessThanOrEqual(6001);
      expect(svg.match(/<rect /g)).toHaveLength(1);
      expect(svg.match(/<circle /g)!.length).toBeGreaterThan(900);
      const grads = svg.match(/<radialGradient id="c\d+"/g)!.length;
      expect(grads).toBe(new Set(svg.match(/url\(#c\d+\)/g)).size);
      expect(svg).toContain('width="1200" height="630"');
      expect(skySvg({ galaxySeed: 4242, friends: sky(n) }).svg).toBe(svg);
    }
  });
  it("친구 은하는 하늘과 같은 배치(skyLayout) — 앞 친구 값이 바뀌어도 다른 친구 자리는 그대로(그림은 같은 배치를 배율 · 이동만 맞춤)", () => {
    // 11.0 겹침 규칙으로 이웃끼리 크기가 서로 묶여(커진 은하 옆은 덜 커짐) 그림 상자 맞춤 배율이 1px 안팎 달라질 수 있다 — 세계 자리(x · y)는 그대로여야 하고,
    // 그림 속 자리는 그 세계 자리를 한 배율 · 한 이동으로 옮긴 것이어야 한다(다른 친구가 움직이지 않음).
    const base = sky(12), next = base.map((f, i) => (i === 0 ? { ...f, answered: 85, agree: 99 } : f));
    const la = skyLayout(9, base), lb = skyLayout(9, next);
    expect(lb.friends.map(f => [f.x, f.y])).toEqual(la.friends.map(f => [f.x, f.y]));
    const pos = (svg: string) => [...svg.matchAll(/<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="[\d.]+" ry="[\d.]+" fill="url\(#c\d+\)" opacity="0\.(?:72|82)"/g)].map(m => [+m[1], +m[2]]).sort((p, q) => p[0] - q[0]);
    for (const [friends, L] of [[base, la], [next, lb]] as const) {
      const pic = pos(skySvg({ galaxySeed: 9, friends }).svg), world = L.friends.filter((_, i) => friends[i].stage >= 4).map(f => [f.x, f.y]).sort((p, q) => p[0] - q[0]);
      expect(pic.length).toBe(world.length);
      expect(pic.length).toBeGreaterThan(2);
      const [p0, p1] = [pic[0], pic[pic.length - 1]], [w0, w1] = [world[0], world[world.length - 1]], s = (p1[0] - p0[0]) / (w1[0] - w0[0]);
      for (let i = 0; i < pic.length; i++) {
        expect(Math.abs(pic[i][0] - (p0[0] + (world[i][0] - w0[0]) * s))).toBeLessThan(0.3);
        expect(Math.abs(pic[i][1] - (p0[1] - (world[i][1] - w0[1]) * s))).toBeLessThan(0.3);
      }
    }
  });
});

describe("MAIN-02: 필수 60으로 끝낸 기록", () => {
  it("유머 · 맞춤 5면을 아직 안 했으면 그 지표는 「아직」 줄 하나 · 유머 스타일 없음 · 필수 12면은 그대로 열림 — 같은 줄이 여러 번이어도 반복 검사에 걸리지 않는다", () => {
    const core = new Set(CORE_QUESTIONS.map(q => q.id));
    const self = new Map([...selfOf(base, "s")].filter(([id]) => core.has(id)));
    const s = buildResultSheet({ seed: "u", name: "민지", date: D, mbti: "INFP", self, selfWords: [0, 4, 26], sessions: [] });
    for (const f of EXTRA_FACETS) {
      const x = s.indicators.find(i => i.facet === f)!;
      expect(x.self, f).toBeNull(); expect(x.lines, f).toEqual([NOT_YET_LINE]);
    }
    for (const q of CORE_QUESTIONS) expect(s.indicators.find(i => i.facet === q.facet)!.self, q.facet).not.toBeNull();
    expect(s.humor.style).toBeNull();
    expect(s.maps.attach?.selfType).toBeTruthy();
    expect(sheetProblems(s).filter(x => x.startsWith("반복"))).toEqual([]);
  });
});

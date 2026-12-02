// 결 보고서 v2: 열림 단계별 꼭지 · 문장 원칙 자동 점검 · 호 발행 규칙 · 지난 호 접기 · 친밀도 3명 미만 숨김.
import { describe, expect, it } from "vitest";
import { QUESTIONS, type FacetId } from "../../../src/data/mirror/questions";
import { C, C_DROPPED, C_FIX, C_UNREVIEWED, type Variant } from "../../../src/data/mirror/reportBank";
import { hash32, seededRandom } from "../../../src/lib/mirror/hash";
import { answerCounts, pickRound, type Answer, type Closeness, type FriendSession, type Level } from "../../../src/lib/mirror/measure";
import { cardFace, previewPath, previewVersion, sceneText, type CardState } from "../../../src/lib/mirror/card";
import { galaxySvg } from "../../../src/lib/mirror/galaxy";
import { skySvg } from "../../../src/lib/mirror/ogSky";
import { skyLayout } from "../../../src/lib/mirror/render/layout";
import { buildReport, cardState, fixQuoteJosa, overlap, relOf, issueDue, issueHead, reportLines, reportProblems, reportToText, slotPath, STALE_LINE, type Report } from "../../../src/lib/mirror/report";

type P = Partial<Record<FacetId, number>>;
const lvl = (t: number, r: () => number): Level => Math.max(0, Math.min(3, Math.round((t / 100) * 3 + (r() - 0.5) * 1.1))) as Level;
const selfOf = (p: P, seed: string, hidden = true) => { const r = seededRandom(hash32(seed)); return new Map(QUESTIONS.filter(q => hidden || q.friend).map(q => [q.id, { questionId: q.id, version: 1, level: lvl(p[q.facet] ?? 50, r) } as Answer])); };
function friends(n: number, rounds: number, truth: P, seed: string, closeness: Closeness = 2, prior: (FriendSession & { words: number[] })[] = []) {
  const out = [...prior];
  for (let i = 0; i < n; i++) {
    const r = seededRandom(hash32(`${seed}:${i}`)), id = `${seed}-${i}`, asked = new Set<string>(), answers: Answer[] = [];
    for (let k = 0; k < rounds; k++) for (const q of pickRound({ asked, counts: answerCounts([...out, { id, closeness, answers }]), seed: id })) { asked.add(q.id); answers.push({ questionId: q.id, version: 1, level: lvl(truth[q.facet] ?? 50, r) }); }
    out.push({ id, closeness, answers, words: [i % 40, (i + 7) % 40, (i + 13) % 40] });
  }
  return out;
}
const base: P = { soc: 41, lead: 35, emp: 80, trust: 62, plan: 58, drive: 40, imag: 92, inq: 10, emo: 35, worry: 55, check: 48, dist: 52, mood: 40, cope: 60, tease: 25, selfdp: 75, adapt: 72, gain: 55, guard: 70, sense: 81 };
const seen: P = { ...base, soc: 88, plan: 15, emo: 72 };
const D = "2026-11-30T03:00:00Z";
const make = (sessions: (FriendSession & { words: number[] })[], extra: Partial<Parameters<typeof buildReport>[0]> = {}) =>
  buildReport({ seed: "u", issueNo: 1, code: "7KQ4P", date: D, mbti: "INFP", self: selfOf(base, "s"), selfWords: [0, 4, 26], sessions, ...extra });

describe("결 보고서 열림 단계", () => {
  it("혼자: 1호 — 이름 · MBTI · 5영역 · 가까운 관계 · 유머 · 조하리(나만 아는 나), 남이 본 나 없음", () => {
    const r = make([]);
    expect(r.stage).toBe("solo");
    expect(r.sections.map(s => s.key)).toEqual(["summary", "mbti", "energy", "relation", "work", "think", "mind", "attach", "humor", "johari"]);
    expect(r.names.others).toBeNull();
    expect(r.sections.every(s => (s.bars ?? []).every(b => b.others === null))).toBe(true);
    expect(r.sections.find(s => s.key === "johari")!.lists!.map(l => l.label)).toContain("나만 아는 나");
    expect(reportToText(r)).toContain("남이 본 나 — 친구 답이 85개 모이면 열려요.");
  });
  it("MBTI 없음이면 MBTI 꼭지 없음 · 15문항 안 했으면 나만 아는 나 없음", () => {
    const r = make([], { mbti: null, self: selfOf(base, "s", false) });
    expect(r.sections.map(s => s.key)).not.toContain("mbti");
    expect(r.sections.find(s => s.key === "johari")!.lists!.map(l => l.label)).not.toContain("나만 아는 나");
  });
  it("17: 일치 · 친구 단어 · 51: 영역별 남이 본 나 · 85: 남이 본 나 이름 · MBTI 남 칸 · 가까운 관계 비교", () => {
    const r17 = make(friends(1, 1, seen, "a"));
    expect(r17.stage).toBe("words");
    expect(r17.agreement).not.toBeNull();
    expect(r17.words.friends).toHaveLength(3);
    const r51 = make(friends(3, 1, seen, "b"));
    expect(r51.stage).toBe("domains");
    expect(r51.sections.find(s => s.key === "energy")!.bars!.some(b => b.others !== null)).toBe(true);
    expect(r51.names.others).toBeNull();
    const r85 = make(friends(5, 1, seen, "c"));
    expect(r85.stage).toBe("full");
    expect(r85.names.others).toBeTruthy();
    expect(r85.sections.find(s => s.key === "mbti")!.rows![0].cells).toContain("남이 본 나");
    expect(r85.sections.find(s => s.key === "attach")!.map).toHaveLength(2);
  });
  it("가장 크게 갈린 영역 하나에만 표시 · 장면은 「친구 n명 중 m명」(답 2개 이상) · 1개면 「친구 중에는 …」 · 「친구 1명」은 없다(감사 F1)", () => {
    const r = make(friends(5, 1, seen, "d"));
    expect(r.sections.filter(s => s.label === "가장 크게 갈린 곳")).toHaveLength(1);
    const scenes = r.sections.flatMap(s => s.scenes ?? []);
    expect(scenes.some(x => /친구 중에는 「[^」]+」(을|를) 고른 사람도 있었어요\.|친구 중에도 「[^」]+」(을|를) 고른 사람이 있었어요\./.test(x))).toBe(true);
    expect(scenes.some(x => /친구 1명/.test(x))).toBe(false);
    const two = make(friends(5, 2, seen, "d2")).sections.flatMap(s => s.scenes ?? []);
    expect(two.some(x => /친구 [2-9]명 중 \d명(은|이) 「/.test(x))).toBe(true);
  });
  it("장면의 친구 쪽 선택은 그 영역에 답한 친구가 3명 이상일 때만 · 일치 칸 「n명 중 m명」은 n이 2 이상일 때만(감사 F1)", () => {
    for (const n of [1, 2]) {
      const r = make(friends(n, 3, seen, `few${n}`));
      for (const s of r.sections) for (const x of s.scenes ?? []) expect(x, `${n}명 ${s.key}`).not.toMatch(/→ 나는 「|친구 \d명|친구 중에는/);
      expect(reportLines(r).map(l => l.text).join("\n")).not.toMatch(/1명 중|친구 1명/);
    }
    const three = make(friends(3, 3, seen, "few3"));
    expect(three.sections.flatMap(s => s.scenes ?? []).some(x => /친구 \d명|친구 중에는/.test(x))).toBe(true);
  });
  it("문항 버전이 바뀌어 내 점수가 없는 면: 꼭지는 「바뀐 질문에 다시 답하면 열려요」 한 줄 · 깨진 값 없음(감사 F3)", () => {
    const self = selfOf(base, "s");
    for (const id of ["soc-1", "check-2", "mood-3", "adapt-4", "gain-5"]) self.set(id, { ...self.get(id)!, version: 0 });
    for (const sessions of [[], friends(5, 5, seen, "v")]) {
      const r = make(sessions, { self });
      const by = (k: string) => r.sections.find(s => s.key === k)!;
      expect(by("energy").head).toBe(STALE_LINE);
      expect(by("attach").head).toBe(STALE_LINE);
      expect(by("humor").head).toBe(STALE_LINE);
      expect(by("relation").head).not.toBe(STALE_LINE);
      expect(by("mbti").rows!.find(row => row.cells[0] === "I")!.cells[1]).toBe("사교 -");
      expect(by("johari").lists!.map(l => l.label)).not.toContain("나만 아는 나");
      expect(by("johari").lists!.map(l => l.label)).not.toContain("맞춤");
      expect(reportToText(r)).not.toMatch(/undefined|NaN/);
      expect(reportProblems(r), JSON.stringify(reportProblems(r))).toEqual([]);
    }
  });
  it("친밀도 묶음은 3명 이상일 때만 숫자가 나온다 · 「가까울수록 보이는 나」는 아는 사이 · 가까운 사이 둘 다 3명일 때", () => {
    expect(make(friends(2, 1, seen, "e", 1)).evidence.byCloseness).toEqual([]);
    const both = make([...friends(3, 1, { ...seen, emo: 10 }, "f", 1), ...friends(3, 1, { ...seen, emo: 95 }, "g", 3)]);
    expect(both.evidence.byCloseness.map(c => c.label)).toEqual(["아는 사이", "가까운 사이"]);
    expect(both.sections.find(s => s.key === "johari")!.lists!.map(l => l.label)).toContain("가까울수록 보이는 나");
  });
});

describe("문장 원칙 자동 점검", () => {
  const cases = [make([]), make([], { mbti: null }), make(friends(1, 1, seen, "h")), make(friends(3, 1, seen, "i")), make(friends(9, 1, seen, "j")), make(friends(5, 2, Object.fromEntries(Object.entries(base).map(([k, v]) => [k, 100 - v!])), "k"))];
  it("금지 표현 · 같은 보고서 안 반복 · 꼭지당 추측 2번 이상 = 0", () => {
    for (const r of cases) expect(reportProblems(r)).toEqual([]);
  });
  it("내부 코드 · 계산식 · 자리표가 본문에 없다", () => {
    for (const r of cases) for (const l of reportLines(r)) expect(l.text).not.toMatch(/\b(soc|lead|emp|imag|selfdp)\b|n\/\(n\+1\)|\{이름|undefined|null|NaN/);
  });
  it("C 뱅크: 20면 × 5구간 · 차이 17면 · ⚠ 3칸은 쓰지 않는다", () => {
    expect(Object.keys(C.facets)).toHaveLength(20);
    for (const f of Object.values(C.facets)) expect(Object.keys(f.bands)).toEqual(["0-19", "20-39", "40-59", "60-79", "80-100"]);
    expect(Object.values(C.facets).filter(f => f.gap)).toHaveLength(17);
    expect(C_DROPPED.size).toBe(3);
  });
  it("뱅크 v2: 변형마다 text · flags(작업 6 뒤 「미정비」 0칸) · 덮어쓰기 표 · 고르기 칸 이름이 뱅크 경로로 풀린다", () => {
    expect(C_UNREVIEWED).toHaveLength(0);
    const at = (path: string[]) => path.reduce<unknown>((x, k) => (x as Record<string, unknown>)?.[k], C) as Variant[];
    const all: Variant[] = [];
    const walk = (x: unknown): void => { if (Array.isArray(x)) x.forEach(v => (v && typeof v === "object" && "text" in v ? all.push(v as Variant) : walk(v))); else if (x && typeof x === "object") Object.entries(x).forEach(([k, v]) => k !== "meta" && walk(v)); };
    walk(C);
    expect(all.length).toBeGreaterThan(2000);
    expect(all.filter(v => v.flags === null)).toHaveLength(0);
    for (const f of C_FIX) {
      const v = at(f.path.split("."))[f.n - 1];
      expect(v.text, f.path).toContain(f.to);
      expect(v.text, f.path).not.toContain(f.from);
    }
    expect(at(["facets", "tease", "agree", "high"])[1].text).toBe("놀리는 쪽이라는 걸 본인도 친구들도 똑같이 알아요. 콕 찌르는 농담을 들어 본 친구들까지 인정한 셈이에요.");
    expect(JSON.stringify(C)).not.toContain("박제당했을 수 있는");
    expect(at(["facets", "soc", "bands", "40-59", "conclusion"])[0].flags).toEqual({ opp: false, friends: false, dup: [3] });
    expect(slotPath("facet:soc:gap.higher.g40.interpret")).toEqual(["facets", "soc", "gap", "higher", "40+", "interpret"]);
    expect(slotPath("mbti:EI:slight.self")).toEqual(["mbti", "EI", "slight", "self"]);
    expect(slotPath("focus-near")).toBeNull();
    for (const r of cases) for (const p of r.sections.flatMap(s => s.picks ?? [])) {
      const slot = p.replace(/#.*$/, "");
      if (slotPath(slot)) expect(Array.isArray(at(slotPath(slot)!)), slot).toBe(true);
    }
  });
  it("뱅크 v2 규칙: 혼자 단계는 친구 답을 전제한 문장(FRIEND_REF)을 거른다(friends 표시는 안 씀) · 한쪽이 가운데인 차이는 반대 전제(opp)를 안 쓴다 · 겹침(dup) 변형은 한 사람에게 함께 안 나온다", () => {
    const flagOf = (pick: string) => { const m = /^(.*)#(\d+)/.exec(pick)!, path = slotPath(m[1]); const list = path ? path.reduce<unknown>((x, k) => (x as Record<string, unknown>)?.[k], C) as Variant[] : null; return list?.[Number(m[2]) - 1]?.flags ?? null; };
    for (let k = 0; k < 12; k++) {
      const solo = make([], { seed: `solo${k}`, self: selfOf(base, `ss${k}`) });
      for (const l of reportLines(solo)) if (!l.text.startsWith('"')) expect(l.text, l.section).not.toMatch(/친구들|친구 (한 명의 )?눈|친구 답|친구가 본/);
      expect(reportProblems(solo)).toEqual([]);
    }
    // 내가 가운데(사교 50 근처)인데 친구들은 아주 높게 → 차이 칸에서 opp 변형 없음
    const midSelf = selfOf({ ...base, soc: 50, lead: 50 }, "mid", true, 0.1);
    const gapMid = make(friends(5, 3, { ...seen, soc: 100, lead: 100 }, "gm"), { self: midSelf });
    const gapPicks = gapMid.sections.flatMap(s => s.picks ?? []).filter(p => /^facet:(soc|lead):gap\./.test(p));
    expect(gapPicks.length).toBeGreaterThan(0);
    for (const p of gapPicks) expect(flagOf(p)?.opp, p).toBe(false);
    // 1호 → 2호(같은 사람, 판정이 바뀐 꼭지): 같은 칸에서 dup로 묶인 변형이 이어서 나오지 않는다.
    let dupChecked = 0;
    for (let k = 0; k < 8; k++) {
      const self = selfOf(base, `d${k}`), first: Report = make(friends(3, 1, seen, `dd${k}`), { seed: `dp${k}`, self });
      const second = make(friends(5, 2, seen, `dd${k}`), { seed: `dp${k}`, self, prev: first, issueNo: 2 });
      dupChecked += second.sections.flatMap(s => s.picks ?? []).length;
      expect(reportProblems(second, first).filter(x => x.startsWith("겹침 변형"))).toEqual([]);
    }
    expect(dupChecked).toBeGreaterThan(0);
  });
  it("숫자는 막대 · 근거 표에만(본문 · 이름 옆 없음) · 「이 사람」 없음 · 낫표 겹침 없음", () => {
    for (const r of cases) {
      for (const l of reportLines(r)) { if (!l.text.startsWith('"')) expect(l.text).not.toMatch(/\d+%|\d+점|이 사람|「「/); }
      expect(reportToText(r)).not.toMatch(/내가 본 나 — .*\(/);
    }
  });
  it("가까운 관계: 둘 다 40~59면 유형 이름 없이 한 줄 · 하나만이면 「~에 가까워요」만", () => {
    const both = make([], { self: selfOf({ ...base, check: 50, dist: 50 }, "mid", true) });
    const a = both.sections.find(s => s.key === "attach")!;
    if (a.bars!.every(b => b.self! >= 40 && b.self! <= 59)) { expect(a.head).toMatch(/어느 쪽으로도/); expect((a.slots ?? []).some(k => k.startsWith("attach:"))).toBe(false); }
    for (const r of cases) { const x = r.sections.find(s => s.key === "attach")!; const mid = x.bars!.filter(b => b.self! >= 40 && b.self! <= 59).length; if (mid === 1) { expect(x.head).toMatch(/에 가까워요/); expect((x.slots ?? []).some(k => k.endsWith(":self") || k.endsWith(":differ"))).toBe(false); } }
  });
  it("잠긴 단계의 남 수치는 근거 표에도 없다(17 단계)", () => {
    const r = make(friends(1, 1, seen, "lock"));
    expect(r.stage).toBe("words");
    expect(r.evidence.rows.every(x => x.others === null)).toBe(true);
  });
  it("낫표 뒤 조사 · 친구 1명은 「친구」", () => {
    expect(fixQuoteJosa("「재치 있는」는 좋아요.")).toBe("「재치 있는」은 좋아요."); expect(fixQuoteJosa("「아이」은 좋아요.")).toBe("「아이」는 좋아요.");
    expect(fixQuoteJosa("「밝은」는 좋아요.")).toBe("「밝은」은 좋아요.");
    const one = make(friends(1, 1, seen, "one"));
    expect(reportLines(one).some(l => /친구들/.test(l.text))).toBe(false);
  });
});

describe("호 발행", () => {
  const at = (d: number) => new Date(Date.parse(D) + d * 86_400_000);
  it("1호 즉시 · 단계를 넘으면 바로 · 같은 단계는 새 답이 있을 때 7일마다 · 다시 하기 뒤 새 호", () => {
    expect(issueDue(null, { stage: "solo", answers: 0 }, at(0))).toBe(true);
    const last = { stage: "solo" as const, answers: 0, issuedAt: D, attempt: 1 };
    expect(issueDue(last, { stage: "words", answers: 17 }, at(0))).toBe(true);
    expect(issueDue({ ...last, stage: "words", answers: 17 }, { stage: "words", answers: 30 }, at(3))).toBe(false);
    expect(issueDue({ ...last, stage: "words", answers: 17 }, { stage: "words", answers: 30 }, at(7))).toBe(true);
    expect(issueDue({ ...last, stage: "words", answers: 30 }, { stage: "words", answers: 30 }, at(30))).toBe(false);
    expect(issueDue(last, { stage: "solo", answers: 0, attempt: 2 }, at(0))).toBe(true);
  });
  it("호 머리: 「결 보고서 3호 · No. 7KQ4P · 2026.12.07」(한국 날짜)", () => {
    expect(issueHead({ issueNo: 3, code: "7KQ4P", date: "2026-12-06T16:30:00Z" })).toBe("결 보고서 3호 · No. 7KQ4P · 2026.12.07");
  });
  it("두 값의 관계: 서로 다른 쪽 차이 · 같은 극 · 일치 · 가까움(화면 정수)", () => {
    expect(relOf(67, 87)).toBe("samePole");
    expect(relOf(100, 80)).toBe("samePole");
    expect(relOf(50, 75)).toBe("gap");
    expect(relOf(33, 74)).toBe("gap");
    expect(relOf(70, 62)).toBe("agree");
    expect(relOf(47, 44)).toBe("near");
    expect(relOf(62, 55)).toBe("near");
  });
  it("강점 · 직설 핵심어 겹침", () => {
    expect(overlap("들뜬 대화가 길어지면 현실 쪽으로 방향을 잡아 줘요.", "'만약에' 얘기가 길어지면 현실 질문으로 돌아와요.")).toEqual(expect.arrayContaining(["길어지면", "현실"]));
  });
  it("판정 열쇠가 같은 꼭지는 통째로 접고, 다시 실으면 점검이 잡는다", () => {
    const first = make([]);
    const second = make(friends(1, 1, seen, "m"), { issueNo: 2, prev: first });
    expect(second.held).toContain("에너지");
    expect(reportProblems(second, first)).toEqual([]);
    const forced = { ...second, sections: [...second.sections, first.sections.find(s => s.key === "energy")!] };
    expect(reportProblems(forced, first).some(x => x.startsWith("열쇠 같은데 다시 실림"))).toBe(true);
  });
  it("2호는 지난 호와 같은 글을 다시 싣지 않고 「지난 호와 같음」으로 접는다", () => {
    const first = make([]);
    const second = make(friends(1, 1, seen, "m"), { issueNo: 2, prev: first });
    expect(reportProblems(second, first)).toEqual([]);
    expect(second.held.length).toBeGreaterThan(0);
    expect(second.sections[0].key).toBe("summary");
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
  it("카드 숫자 · 이름 = 보고서 머리(같은 함수)", () => {
    for (const sessions of [[], friends(1, 1, seen, "c1"), friends(3, 1, seen, "c3"), friends(5, 1, seen, "c5")]) {
      const r = make(sessions), c = cardState(selfOf(base, "s"), sessions, "u");
      expect(c).toEqual({ selfName: r.names.self, othersName: r.names.others, agreement: r.agreement, friends: r.people });
    }
  });
  it("장면 공유: 친구 쪽 선택이 2명 이상 답한 문항만 · 문장은 친구에게 보인 문장 그대로(주어 = 이름) · 보고서 장면과 같은 n · k", () => {
    const r = make(friends(6, 5, seen, "sc"));
    const shared = r.sections.filter(s => s.share);
    expect(shared.length).toBeGreaterThan(0);
    for (const s of shared) {
      const x = s.share!, t = sceneText(x, "민지")!;
      expect(x.n).toBeGreaterThanOrEqual(2);
      expect(s.scenes!.join(" ")).toContain(`친구 ${x.n}명 중 ${x.k}명`);
      expect(t.count).toBe(`친구 ${x.n}명 중 ${x.k}명`);
      expect(t.text.startsWith("민지")).toBe(true);
      expect(t.text).not.toMatch(/\{|undefined/);
    }
    expect(sceneText({ q: "soc-2", side: "b", n: 1, k: 1 }, "민지")).toBeNull();
    expect(sceneText({ q: "gain-1", side: "a", n: 3, k: 2 }, "민지")).toBeNull();
    expect(sceneText({ q: "soc-2", side: "a", n: 3, k: 2 }, "민지")!.text).toBe("민지는 모임이 끝나고 나면 아직 텐션이 남아 있다");
    // 그 영역에 답한 친구가 3명 미만이면 장면도 공유도 없다(3명 원칙).
    expect(make(friends(2, 3, seen, "sc2")).sections.filter(s => s.share)).toHaveLength(0);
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
    const pos = (svg: string) => [...svg.matchAll(/<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="[\d.]+" ry="[\d.]+" fill="url\(#c\d+\)" opacity="0.75"/g)].map(m => [+m[1], +m[2]]).sort((p, q) => p[0] - q[0]);
    for (const [friends, L] of [[base, la], [next, lb]] as const) {
      const pic = pos(skySvg({ galaxySeed: 9, friends }).svg), world = L.friends.filter((_, i) => friends[i].stage >= 3).map(f => [f.x, f.y]).sort((p, q) => p[0] - q[0]);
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

/** paid v1 S4-r4 답(2026-12-02): 차단 K1~K6 · 다듬기 D1~D7 — 재료 · 지침 · 검사(호출 0). */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson, elementFacts, fixElementCard, genderScenes } from "@/lib/paid/assemble";
import { checkBook, elementClaims, SOURCE_COUNT } from "@/lib/paid/check";
import { planComprehensive } from "@/lib/paid/edit";
import { againstBaseline } from "@/lib/paid/mbtiBaseline";
import { buildWriterInput, PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { dayunOf, resultSheet } from "@/lib/paid/sheet";
import { writerKnowledge } from "@/lib/writer/publish";
import GENDER_LOVE from "@/data/paid/gender-love.json";
import { mockManuscript } from "../../../tools/paid/run";

const v = writerKnowledge().version, k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const AS_OF = "2026-12-02";
const mats = STANDARD_PEOPLE.map(p => assemblePerson(p, AS_OF, v));
const plans = mats.map(m => planComprehensive(m, dims));
const [P1, P2, , P4] = mats;

describe("K1 오행 주장 = 결과지 수", () => {
  it("P4: 드러난 화 3 · 토 3(같다), 세기는 토 > 화 — 화 카드 근거 줄에 그대로, 「가장 강하고」 · 「과다」 없음", () => {
    const f = elementFacts(P4.saju);
    expect(f.countLine).toBe("드러난 여덟 글자: 목 2 · 화 3 · 토 3 · 금 0 · 수 0");
    expect(f.tieLine).toContain("화와 토가 셋씩");
    expect(f.maxWeighted).toBe("토");
    const fire = k.features.get("element:FIRE:STRONG")!;
    const c = fixElementCard({ lens: "myeongri", key: fire.id, name: "화 많음", where: "원국 전체의 화 많음", basis: {}, tags: {}, strength: "medium", salience: 1, meaning: fire.meaning, image: null, good: [], overuse: [], scenes: {}, source: { db: "t", version: "t" } }, P4.saju);
    expect(fire.meaning).toMatch(/가장 강하고/);
    expect(c.where).toContain("목 2 · 화 3 · 토 3");
    expect(c.where).toContain("토 4.6 > 화 4.2");
    expect(c.meaning).not.toMatch(/가장 강하고|과다/);
    // 세기 1위면 「가장 강하고」는 남긴다(P1 목: 드러난 목 3 · 토 3 같음, 세기는 목이 1위).
    const wood = k.features.get("element:WOOD:STRONG")!;
    expect(fixElementCard({ ...c, key: wood.id, meaning: wood.meaning }, P1.saju).meaning).toMatch(/가장 강하고/);
    expect(plans[3].find(ch => ch.id === "myeongri")!.notes.join(" ")).toContain("화와 토가 셋씩");
  });
  it("C14: 「화가 가장 많아요」(P4)는 후보, 「화와 토가 셋씩」은 아님", () => {
    expect(elementClaims("원국 전체를 보면 화가 가장 많아요.", P4.saju).length).toBe(1);
    expect(elementClaims("화와 토가 셋씩으로 가장 많아요.", P4.saju)).toEqual([]);
    expect(elementClaims("금이 없어요.", P4.saju)).toEqual([]);
    expect(elementClaims("목이 없어요.", P4.saju).length).toBe(1);
  });
});

describe("K2 출처 수", () => {
  it("C15: 「세 방향에서 같은 곳에 도착」 · 「앱 네 개를 켰는데 같은 지도」", () => {
    expect(SOURCE_COUNT.test("서로 다른 세 방향에서 같은 곳에 도착했어요.")).toBe(true);
    expect(SOURCE_COUNT.test("서로 다른 앱 네 개를 켰는데 같은 지도가 나온 셈이에요.")).toBe(true);
    expect(SOURCE_COUNT.test("세 번째 만남에서 마음을 정해요.")).toBe(false);
  });
  it("지침: 출처 수를 숫자로 말하지 않는다", () => expect(PAID_WRITER_SYSTEM).toContain("출처가 몇 개 겹쳤는지 숫자로 말하지 않는다"));
});

describe("K3 배우자 별은 성별로", () => {
  it("목록 13건: 관성을 상대로 읽는 글은 여성만, 재성은 남성만", () => {
    const items = (GENDER_LOVE as { items: { gender: string; group: string; text: string }[] }).items;
    expect(items.length).toBe(13);
    for (const x of items) expect(x.gender).toBe(x.group === "관성" ? "FEMALE" : "MALE");
  });
  it("P2(남, 편관 대운): 「강하고 결단력 있는 사람에게 끌리는」 장면이 작가에게 가지 않는다", () => {
    const c = P2.cards.find(x => x.key.startsWith("dayun:"))!;
    expect(c.basis.tenGod).toBe("偏官");
    expect(JSON.stringify(c.scenes)).not.toContain("강하고 결단력 있는 사람에게 끌리는");
    expect(JSON.stringify(buildWriterInput(P2, plans[1], { useDraft: false }).payload)).not.toContain("끌리는 경향");
  });
  it("같은 장면이 여성에게는 남는다", () => {
    const scene = { text: "강하고 결단력 있는 사람에게 끌리는 경향이 있습니다. 밀어붙이는 만남은 짜릿하지만 서로 지치기도 쉬워요." };
    const c = { ...P2.cards[0], scenes: { love: [scene] } };
    expect(genderScenes(c, "FEMALE").scenes.love).toEqual([scene]);
    expect(genderScenes(c, "MALE").scenes.love).toBeUndefined();
  });
  it("C21: 남성 · 관성(대운) 끌림 문장은 후보", () => {
    const raw = mockManuscript(plans[1]).replace("가짜 문단 1이에요.", "명리로 보면 지금 대운은 강하고 결단력 있는 사람에게 끌릴 수 있어요.");
    expect(checkBook(raw, P2, plans[1]).byId.C21).toBe(1);
  });
});

describe("K4 MBTI 기본 결", () => {
  it("ENTJ 감정 표현 +는 기본 결과 반대 — P4 감정 판정에 MBTI가 없다", () => {
    expect(againstBaseline("ENTJ", "emotionalExpression", 1)).toBe(true);
    const j = P4.judgements.find(x => x.axis === "emo");
    expect(j?.lenses.some(l => l.lens === "mbti") ?? false).toBe(false);
  });
});

describe("K5 대운 전환", () => {
  it("P4: 기미 대운은 2027-05-10 12:10(엔진 — LA 출생이라 그 순간의 서울 시각 입력)에 끝난다 — 2026-12-02 기준 12개월 안이라 다음 대운 경신 카드도 같은 무게", () => {
    const dy = dayunOf(P4, AS_OF);
    expect(dy.ok && dy.current?.ganji).toBe("己未");
    expect(dy.ok && dy.transition?.at).toBe("2027-05-10T12:10:00+09:00");
    const cur = P4.cards.find(c => c.key === "dayun:己未")!, next = P4.cards.find(c => c.key === "dayun:next:庚申")!;
    expect(next.salience).toBe(cur.salience);
    expect(plans[3].find(ch => ch.id === "myeongri")!.questions.join(" ")).toContain("두 대운에 비슷한 분량");
    // F3(S5-B 답): 작가 notes에는 날짜만(시 · 분 · 상대 시간 없음) — 시각은 결과지 표에만.
    expect(plans[3].find(ch => ch.id === "myeongri")!.notes.join(" ")).toContain("2027년 5월 10일에 끝나고");
    expect(plans[3].find(ch => ch.id === "myeongri")!.notes.join(" ")).not.toMatch(/12:10|기준일|약 \d+개월/);
    expect(resultSheet(P4).markdown.join("\n")).toContain("2027-05-10 12:10(엔진 계산 시각)");
  });
  it("지금 대운은 해가 아니라 전환 시각으로 — P1 경오는 2026-08-16부터", () => {
    expect(dayunOf(P1, "2026-08-15").ok && (dayunOf(P1, "2026-08-15") as { current: { ganji: string } }).current.ganji).toBe("己巳");
    expect((dayunOf(P1, "2026-08-17") as { current: { ganji: string } }).current.ganji).toBe("庚午");
  });
  it("전환이 멀면 다음 대운 카드 없음(P2 병신 → 2030)", () => expect(P2.cards.some(c => c.key.startsWith("dayun:next:"))).toBe(false));
});

describe("D1 · D2 · D3 · D4 · D5 · D7 지침 · 검사", () => {
  it("D1: 컨설팅 장 판정에는 숫자 · 시선 이름이 없다", () => {
    const w = buildWriterInput(P4, plans[3], { useDraft: false }).payload as { chapters: { n: number; judgements: Record<string, unknown>[] }[] };
    const consult = plans[3].filter(c => c.id.startsWith("consult-")).map(c => c.n);
    for (const ch of w.chapters.filter(c => consult.includes(c.n))) for (const j of ch.judgements) { expect(j.sides && Array.isArray(j.sides) ? (j.sides as unknown[]).every(x => typeof x === "string") : true).toBe(true); expect(JSON.stringify(j)).not.toMatch(/\d+%|"from"/); }
  });
  it("지침에 D2 · D3 · D4 · D5 · D6 · D7 규칙", () => {
    for (const s of ["절(### 소제목) 하나에는 판정 하나만", "꺼내지 않았다는 말도 쓰지 않는다", "비유(「~로 치면」「~와 비슷해요」「~같아요」)는 장마다 2개까지", "「{callName}님」", "12번까지", "「~형이에요」"]) expect(PAID_WRITER_SYSTEM).toContain(s);
  });
  it("검사: C17 한 절 두 판정 · C18 비유 · C19 호칭 · C20 사실 문장 수 있어요 · C6 과정 말", () => {
    const plan = plans[3], ch = plan.find(c => c.id.startsWith("consult-") && c.judgements.length >= 2)!;
    const base = mockManuscript(plan);
    const two = base.replace(`## ${ch.n}. ${ch.title}\n\n### 가짜 소제목`, `## ${ch.n}. ${ch.title}\n\n### 가짜 소제목\n여기서 결이 갈려요. ${P4.judgements.find(j => j.id === ch.judgements[0])!.axisName}은 이렇고 ${P4.judgements.find(j => j.id === ch.judgements[1])!.axisName}도 그래요. [c:${ch.parts[0].ref}]`);
    expect(checkBook(two, P4, plan).byId.C17).toBeGreaterThanOrEqual(1);
    const meta = base.replace("가짜 문단 1이에요.", "명리는 이 주제에서 말이 없어요. 태오, 이건 버스로 치면 급행 같아요. 지하철과 비슷해요. 택시 같아요. 친구들이 고른 단어는 카리스마일 수 있어요.");
    const r = checkBook(meta, P4, plan);
    expect(r.byId.C6).toBeGreaterThanOrEqual(1);
    expect(r.byId.C18).toBe(1);
    expect(r.byId.C19).toBe(1);
    expect(r.byId.C20).toBe(1);
  });
});

describe("K6 · D6 지도", () => {
  it("P2 얻기 53 · 지키기 80 → 수비형 쪽(전천후 아님), 가까운 관계 이름은 뱅크 이름(S5-A 답 D6 바로잡음 — 안정형 · 불안형 · 회피형 · 불안-회피형)", () => {
    expect(P2.cards.find(c => c.key === "map:focus")!.name).toBe("나만 아는 나 지도: 수비형에 가까움");
    expect(P2.cards.find(c => c.key === "map:attachment")!.name).toBe("가까운 관계 지도: 회피형");
  });
  it("지도 카드 글에 유형 이름만 선 문장이 없다", () => { for (const m of mats) for (const c of m.cards.filter(x => x.key.startsWith("map:"))) expect(c.meaning).not.toMatch(/형(이에요|예요|에 가까워요)/); });
});

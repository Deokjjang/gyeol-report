// MAT-2a 3 재료 검사기(src/lib/paid/v2/materialsCheck.ts) — 규칙마다 걸리는 예 · 통과하는 예, 스키마 값 키가 엔진 상수와 같은지.
import { describe, expect, it } from "vitest";
import { checkMaterialFile, checkTarotFile, forbidden, knowledgeIndex, nearestKnowledge, notHaeyo, openingOf } from "../../../../src/lib/paid/v2/materialsCheck";
import { ANY, PAID_V2_MATERIALS_VERSION, PAID_V2_TAROT_VERSION, SHINSAL_DOMAINS, V2_SHINSAL, V2_STAGES, V2_RELATIONS, requiresOf, situationOf, type V2Unit } from "../../../../src/data/paid/v2/schema";
import { STAGE_KO, SHINSAL_AREAS, SHINSAL_KO } from "../../../../src/lib/paid/v2/fortune";
import { shinsalRulesFor } from "../../../../src/lib/saju/shinsalConstants";
import { SAJU_CALENDAR_VERSION } from "../../../../src/lib/saju/calendarVersion";

const unit = (o: Partial<V2Unit>): V2Unit => ({ id: "p1.偏財.money.1", lens: "명리·기간", key: "偏財", period: "세운·월운", domain: "money", requires: ANY, kind: "장면", text: "주말에 하던 일이 작은 외주 제안으로 이어지는 달이 있어요. 들고 나는 돈을 한 장에 적어 두면 남는 몫이 보여요.", source: ["foundation:ten_god:pian_cai", "현대 해석"], confidence: "통용", ...o });
const file = (row: string, units: V2Unit[]) => ({ version: PAID_V2_MATERIALS_VERSION, row, note: "검사기 시험용 파일이에요.", units });
const checks = (row: string, units: V2Unit[]) => checkMaterialFile("t.json", file(row, units)).map(p => p.check);

describe("검사기 — 통과하는 예", () => {
  it("P1 편재 돈 장면 하나는 문제 0", () => {
    expect(checkMaterialFile("t.json", file("P1", [unit({})]))).toEqual([]);
  });
  it("한 글자 키(12운성 衰 · 病 …)도 통과 — key 최소 1자", () => {
    expect(checkMaterialFile("t.json", file("P4", [unit({ id: "p4.病.condition.1", key: "病", domain: "condition", text: "몸이 보내는 쉬어 가라는 신호에 귀가 열리기 쉬운 때예요. 잠을 먼저 챙기면 회복이 빨라지기 쉬워요.", source: ["foundation:twelve_stage:bing", "현대 해석"] })]))).toEqual([]);
  });
});

describe("검사기 — 규칙마다 걸리는 예", () => {
  it("① 스키마 · 길이: 장면 20자 미만 · 모르는 영역 · id 꼴", () => {
    expect(checks("P1", [unit({ text: "외주가 와요." })])).toContain("스키마 · 길이");
    expect(checks("P1", [unit({ id: "x.1" })])).toContain("스키마 · 길이");
  });
  it("① 행 꼴: P1 영역 change · P2 자리 없음 · P2 연주 장면이 일 영역 · P3 역마 장면이 연애 영역 · P1s 조건 다름", () => {
    expect(checks("P1", [unit({ domain: "change" })])).toContain("행 꼴");
    expect(checks("P2", [unit({ id: "p2.CHUNG.year.1", key: "CHUNG", domain: "relationships", text: "오래 나가던 모임에서 자리를 옮기고 싶은 마음이 들 때가 있어요." })])).toContain("행 꼴");
    expect(checks("P2", [unit({ id: "p2.CHUNG.year.1", key: "CHUNG", seat: "year", domain: "work", text: "오래 나가던 모임에서 자리를 옮기고 싶은 마음이 들 때가 있어요." })])).toContain("행 꼴");
    expect(checks("P3", [unit({ id: "p3.YEOKMASAL.1", key: "YEOKMASAL", domain: "love", text: "출장이나 여행처럼 밖으로 다니는 일이 늘기 쉬운 때예요." })])).toContain("행 꼴");
    expect(checks("P1s", [unit({ id: "p1s.WEALTH@status:student.1", key: "WEALTH@status:student", domain: "study", requires: requiresOf("status:employee"), text: "과제 사이사이 작은 외주 기회가 들어오기 쉬운 학기예요." })])).toContain("행 꼴");
  });
  it("② 금지어: 예언(날짜 · 보장 · 공포 · 지시) · 시안 설명 말 · 상표 · 성별 단정 · 실존 인물", () => {
    expect(forbidden("3월 15일에 합격해요.")[0]).toMatch(/예언 금지 date/);
    expect(forbidden("반드시 돈이 들어와요.")[0]).toMatch(/guarantee/);
    expect(forbidden("큰 병이 올 수 있어요.")[0]).toMatch(/fear/);
    expect(forbidden("이 주식을 사 두면 좋아요.")[0]).toMatch(/directive/);
    expect(forbidden("예시처럼 써 봐요.")[0]).toMatch(/시안 설명 말/);
    expect(forbidden("카톡 답장이 늦어지기 쉬워요.")[0]).toMatch(/상표/);
    expect(forbidden("남편과 말이 길어지기 쉬워요.")[0]).toMatch(/성별 단정/);
    expect(forbidden("여자는 이런 달에 예민해지기 쉬워요.")[0]).toMatch(/성별 단정/);
    expect(forbidden("민지님처럼 꾸준히 모아 봐요.")[0]).toMatch(/실존 인물/);
    expect(forbidden("팀장님께 먼저 물어보면 좋아요.")).toEqual([]);
    expect(forbidden("배우자와 함께 쓰는 돈을 한 번 정리해 봐요.")).toEqual([]);
  });
  it("③ 해요체 · 경향 표현", () => {
    expect(notHaeyo("돈이 들어오는 달입니다.")).toMatch(/요/);
    expect(notHaeyo("돈이 들어와요. 하지만 나가기도 한다.")).toMatch(/요/);
    expect(notHaeyo("기회가 오기 쉬워요. 그때 잡아 봐요!")).toBeNull();
    expect(checks("P1", [unit({ text: "외주 제안을 받아들이고 들고 나는 돈을 표로 정리해요." })])).toContain("경향 표현");
  });
  it("④ 첫머리 되풀이 · 장면 겹침(같은 키)", () => {
    expect(openingOf("주말에 하던 일이 이어져요.")).toBe("주말에 하던");
    const a = unit({}), b = unit({ id: "p1.偏財.money.2", text: "주말에 하던 취미가 생각지 못한 부수입 기회로 번지기 쉬운 때예요." });
    expect(checks("P1", [a, b])).toContain("첫머리 되풀이");
    const c = unit({ id: "p1.偏財.money.3", text: "주말마다 하던 일이 작은 외주 제안으로 이어지는 달이 있어요. 들고 나는 돈을 한 장에 적으면 남는 몫이 보여요." });
    expect(checks("P1", [a, c])).toContain("장면 겹침");
  });
  it("⑤ 기존 knowledge-v5와 거의 같은 글은 걸린다", () => {
    const idx = knowledgeIndex(), copy = idx.texts.find(t => t.length > 30 && t.length < 130 && /요\.$/.test(t))!;
    expect(nearestKnowledge(copy, idx).score).toBeGreaterThanOrEqual(0.99);
    expect(checks("P1", [unit({ text: copy })])).toContain("기존 재료 유사");
  });
  it("⑥ 값 · 뜻 일치: 편재 장면에 편재 표지가 없으면 · 뜻에 값 이름이 없으면", () => {
    expect(checks("P1", [unit({ text: "아침에 일어나 창문을 열면 기분이 가벼워지는 날이 있어요." })])).toContain("값 · 뜻 일치");
    expect(checks("P3", [unit({ id: "p3.DOHWASAL.mean", key: "DOHWASAL", kind: "뜻", domain: "common", text: "사람들 눈에 띄고 첫인상이 오래 남는 기운이에요. 해나 달에 들어오면 주목받는 일이 늘기 쉬워요.", source: ["foundation:shinsal_gwiin:dohwa"] })])).toContain("값 · 뜻 일치");
  });
  it("⑦ 출처: source-index에 없는 foundation id · 뜻에 고전 근거 없음", () => {
    expect(checks("P1", [unit({ source: ["foundation:ten_god:pian_zai"] })])).toContain("출처");
    expect(checks("P3", [unit({ id: "p3.DOHWASAL.mean", key: "DOHWASAL", kind: "뜻", domain: "common", text: "도화는 사람들 눈에 띄고 첫인상이 오래 남는 기운이에요. 해나 달에 들어오면 주목받는 일이 늘기 쉬워요.", source: ["현대 해석"] })])).toContain("스키마 · 길이");
  });
  it("타로: 이름 · 번호가 tarot-major.json과 다르면 · 카드 이름 칸은 불안 검사에서 뺀다", () => {
    const side = { meaning: "끝난 것을 정리하고 새 장으로 넘어가는 흐름을 뜻해요. 한 장의 끝이 새 출발의 문이 돼요.", symbols: "말 탄 기사와 떠오르는 해가 그려져 있어요. 지는 것과 뜨는 것이 한 그림에 같이 있어요.", year: "올해는 오래 붙들던 일 하나를 마무리하고 다음 판을 여는 해가 되기 쉬워요.", work: "일에서는 끝난 프로젝트를 깔끔하게 닫을수록 새 일이 들어올 자리가 생겨요.", love: "연애에서는 지난 패턴을 정리할수록 지금 사람에게 마음을 쓰기 쉬워요.", relationships: "관계에서는 멀어진 인연을 억지로 붙잡지 않을 때 마음이 가벼워져요.", advice: "끝낼 것 하나를 골라 이번 달 안에 정리해 봐요." };
    const cards = Array.from({ length: 22 }, (_, n) => ({ n, ko: n === 0 ? "바보 아님" : "죽음", en: "DEATH", roman: "XIII", nameLine: "끝나야 새로 시작되는 카드", upright: side, reversed: side, source: ["전통 뜻(라이더-웨이트)"], confidence: "통용" as const }));
    const ps = checkTarotFile("tarot.json", { version: PAID_V2_TAROT_VERSION, note: "시험용 타로 파일이에요.", cards });
    expect(ps.filter(p => p.id === "t1.13" && p.check === "이름 · 번호")).toEqual([]);
    expect(ps.some(p => p.id === "t1.0" && p.check === "이름 · 번호")).toBe(true);
    expect(ps.some(p => p.id === "t1.13" && p.check === "금지어")).toBe(false);
    const fear = checkTarotFile("tarot.json", { version: PAID_V2_TAROT_VERSION, note: "시험용 타로 파일이에요.", cards: cards.map(c => (c.n === 13 ? { ...c, upright: { ...side, meaning: "죽음을 뜻하는 카드라서 끝을 정리하고 새 출발로 넘어가는 흐름을 말해요." } } : c)) });
    expect(fear.some(p => p.id === "t1.13" && p.check === "금지어" && /fear/.test(p.why))).toBe(true);
  });
});

describe("스키마 값 키 = 엔진 상수", () => {
  it("12운성 12 · 기간 신살 6 · 신살 영역 = fortune.ts 표(재료 영역으로 옮김)", () => {
    expect([...V2_STAGES].sort()).toEqual(Object.keys(STAGE_KO).sort());
    const codes = new Set(shinsalRulesFor(SAJU_CALENDAR_VERSION).map(r => r.code));
    for (const s of V2_SHINSAL) { expect(codes.has(s)).toBe(true); expect(SHINSAL_KO[s]).toBeTruthy(); }
    const toMat: Record<string, string> = { love: "love", people: "relationships", work: "work", condition: "condition", change: "change", money: "money" };
    for (const s of V2_SHINSAL) expect(SHINSAL_DOMAINS[s].map(String)).toEqual(SHINSAL_AREAS[s]!.map(a => toMat[a]));
  });
  it("관계 9 = 엔진 RelationKind(STEM_CHUNG 빼고)", async () => {
    const src = (await import("node:fs")).readFileSync("src/lib/saju/detections/types.ts", "utf8");
    for (const r of V2_RELATIONS) expect(src).toContain(`"${r}"`);
  });
  it("상황 9 ↔ 조건", () => {
    expect(situationOf(requiresOf("status:freelancer"))).toBe("status:freelancer");
    expect(situationOf(requiresOf("love:married"))).toBe("love:married");
    expect(situationOf(ANY)).toBe("공통");
    expect(situationOf({ ...ANY, relationship: "unmarried" })).toBeNull();
  });
});

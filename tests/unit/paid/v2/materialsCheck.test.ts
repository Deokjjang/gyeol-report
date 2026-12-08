// MAT-2a 3 → MAT-2a.1 → MAT-3.1 재료 검사기(src/lib/paid/v2/materialsCheck.ts) — 규칙마다 걸리는 예 · 통과하는 예(MATERIALS-03 §1 · §2 · §7), 오탐 사례, 스키마 값 키가 엔진 상수와 같은지, MAT-3.1 두 꼴 · R1 · 타로 돈 · 컨디션 칸.
import { describe, expect, it } from "vitest";
import {
  checkMaterialFile, checkTarotFile, cueForms, forbidden, forbiddenHits, hasCue, knowledgeIndex, layer4Hits, nearestKnowledge, notHaeyo, openingOf, periodWord, repeatProblems, shapeOf,
} from "../../../../src/lib/paid/v2/materialsCheck";
import { readFileSync } from "node:fs";
import { ANY, PAID_V2_MATERIALS_VERSION, PAID_V2_TAROT_VERSION, SHINSAL_DOMAINS, V2_SHINSAL, V2_STAGES, V2_RELATIONS, requiresOf, situationOf, type V2Unit } from "../../../../src/data/paid/v2/schema";
import { STAGE_KO, SHINSAL_AREAS, SHINSAL_KO } from "../../../../src/lib/paid/v2/fortune";
import { shinsalRulesFor } from "../../../../src/lib/saju/shinsalConstants";
import { SAJU_CALENDAR_VERSION } from "../../../../src/lib/saju/calendarVersion";

const unit = (o: Partial<V2Unit>): V2Unit => ({ id: "p1.偏財.money.1", lens: "명리·기간", key: "偏財", period: "세운·월운", domain: "money", requires: ANY, kind: "장면", text: "주말에 하던 일이 작은 외주 제안으로 이어지는 때예요. 들고 나는 돈의 길이 하나 더 생겨요.", source: ["foundation:ten_god:pian_cai", "현대 해석"], confidence: "통용", ...o });
const file = (row: string, units: V2Unit[]) => ({ version: PAID_V2_MATERIALS_VERSION, row, note: "검사기 시험용 파일이에요.", units });
const checks = (row: string, units: V2Unit[]) => checkMaterialFile("t.json", file(row, units)).map(p => p.check);

describe("검사기 — 통과하는 예", () => {
  it("P1 편재 돈 장면 하나는 문제 0", () => {
    expect(checkMaterialFile("t.json", file("P1", [unit({})]))).toEqual([]);
  });
  it("한 글자 키(12운성 衰 · 病 …)도 통과 — key 최소 1자", () => {
    expect(checkMaterialFile("t.json", file("P4", [unit({ id: "p4.病.condition.1", key: "病", domain: "condition", text: "몸이 쉬어 가라는 신호를 또렷하게 보내는 때예요. 오후만 되면 눈꺼풀이 무거워지는 식으로 와요.", source: ["foundation:twelve_stage:bing", "현대 해석"] })]))).toEqual([]);
  });
  it("장면 + 짝 쓰는 법(id = 장면 id + .use, 같은 키 · 영역 · 조건 · 출처 · 확신도)은 통과", () => {
    const use = unit({ id: "p1.偏財.money.1.use", kind: "쓰는 법", text: "들고 나는 돈을 한 장에 적어 두면 남는 몫이 보여요." });
    expect(checkMaterialFile("t.json", file("P1", [unit({}), use]))).toEqual([]);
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
  it("① 쓰는 법 짝: 짝 장면이 없거나 칸이 다르면 · M6 기간은 「세운」", () => {
    expect(checks("P1", [unit({ id: "p1.偏財.money.9.use", kind: "쓰는 법", text: "들고 나는 돈을 한 장에 적어 두면 남는 몫이 보여요." })])).toContain("쓰는 법 짝");
    expect(checks("P1", [unit({}), unit({ id: "p1.偏財.money.1.use", kind: "쓰는 법", domain: "work", text: "들고 나는 돈을 한 장에 적어 두면 남는 몫이 보여요." })])).toContain("쓰는 법 짝");
    const m6 = { id: "m6.plan:high@WEALTH", lens: "측정×기간" as const, key: "plan:high@WEALTH", domain: "common" as const, kind: "쓰는 법" as const, text: "계획을 미리 세우는 결이라 올해 들어오는 수입도 표로 정리해 두면 흐름이 보여요.", source: ["현대 해석"] };
    expect(checks("M6", [unit({ ...m6, period: "세운·월운" })])).toContain("행 꼴");
    expect(checks("M6", [unit({ ...m6, period: "세운" })])).toEqual([]);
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
  it("② 낱말 경계 — 오탐 사례 9(MAT-2a issue 4 · 7 · 8): 거래처가 · 사람인지 · 깎아내리거나 · 불확실한 · 희망해 · 토스트 · 주말 · 이끄는 · 기댈", () => {
    for (const t of ["거래처가 늘어나는 때예요.", "그 사람인지 아닌지 헷갈려요.", "남을 깎아내리거나 하지 않아요.", "불확실한 일이 정리돼요.", "새 일을 희망해 봐요.", "아침에 토스트를 먹어요."]) expect(forbiddenHits(t), t).toEqual([]);
    expect(forbidden("아내가 먼저 말을 꺼내요.")[0]).toMatch(/성별 단정/);
    expect(forbidden("토스로 돈을 보내요.")[0]).toMatch(/상표/);
    expect(forbidden("사람인에 이력서를 올려요.")[0]).toMatch(/상표/);
    expect(forbiddenHits("확실히 돈이 들어와요.").map(h => h.rule)).toContain("4층 보장 말");
    expect(hasCue("주말에 쉬어요.", "말")).toBe(false);
    expect(hasCue("말이 앞서요.", "말")).toBe(true);
    expect(hasCue("팀을 이끄는 자리에 서요.", "이끌")).toBe(true);
    expect(hasCue("기댈 사람이 생겨요.", "기대")).toBe(true);
    expect(cueForms("이끌")).toEqual(["이끌", "이끄", "이끈"]);
    expect(cueForms("기대")).toEqual(["기대", "기댄", "기댈"]);
  });
  it("③ 4층 — 결과 확정 · 날짜 + 결과 · 보장 말 · 지금 상황 짐작 · 다른 사람 마음(「불확실」 · 조건문 · 경향은 통과)", () => {
    const rules = (t: string, r?: { relationship: string }) => layer4Hits(t, r).map(h => h.rule);
    expect(rules("올해 안에 결혼해요.")).toContain("4층 결과 확정");
    expect(rules("계약이 성사돼요.")).toContain("4층 결과 확정");
    expect(rules("500만 원이 들어와요.")).toContain("4층 결과 확정");
    expect(rules("8월에 승진이 정해져요.")).toContain("4층 날짜 + 결과");
    expect(rules("8월은 돈이 움직이는 때예요.")).toEqual([]);
    expect(rules("무조건 잘 풀려요.")).toContain("4층 보장 말");
    expect(rules("불확실한 일이 줄어요.")).toEqual([]);
    expect(rules("요즘 이직을 고민하고 있죠?")).toContain("4층 지금 상황 짐작");
    expect(rules("결혼 준비를 하며 업체를 보러 다니는 때예요.", { relationship: "dating" })).toContain("4층 지금 상황 짐작");
    expect(rules("결혼 이야기가 나오는 사이라면 예식 규모보다 둘의 방식이 먼저 보여요.", { relationship: "dating" })).toEqual([]);
    expect(rules("상대는 당신을 좋아해요.")).toContain("4층 다른 사람 마음");
    expect(rules("상대가 먼저 연락을 해 오는 모습으로 와요.")).toEqual([]);
  });
  it("④ 해요체", () => {
    expect(notHaeyo("돈이 들어오는 달입니다.")).toMatch(/요/);
    expect(notHaeyo("돈이 들어와요. 하지만 나가기도 한다.")).toMatch(/요/);
    expect(notHaeyo("기회가 와요. 잡아 봐요!")).toBeNull();
  });
  it("⑤ 재료 꼴 — 장면 안 조언 꼴 · 홀로 서기 · 기간 말(「올해나 이달」은 됨) · 경향 말투 검사는 없음", () => {
    expect(checks("P1", [unit({ text: "주말에 하던 일이 작은 외주 제안으로 이어지는 때예요. 들고 나는 돈을 적어 두면 좋아요." })])).toContain("장면 조언 꼴");
    expect(checks("P1", [unit({ text: "주말에 하던 일이 작은 외주 제안으로 이어지는 때예요. 들고 나는 돈을 표로 정리해 보세요." })])).toContain("장면 조언 꼴");
    expect(checks("P1", [unit({ text: "그때는 주말에 하던 일이 작은 외주 제안으로 이어지는 때예요." })])).toContain("홀로 서기");
    expect(checks("P1", [unit({ text: "이 시기에는 주말에 하던 일이 외주 제안으로 이어져요." })])).toContain("홀로 서기");
    expect(checks("P1", [unit({ text: "주말에 하던 일이 작은 외주 제안으로 이어지기 쉬운 해예요." })])).toContain("기간 말");
    expect(checks("P1", [unit({ text: "올해는 주말에 하던 일이 작은 외주 제안으로 이어져요." })])).toContain("기간 말");
    expect(periodWord("올해나 이달의 지지가 일지와 충을 이루면 생활 자리가 흔들려요.")).toBeNull();
    expect(periodWord("한 달에 한 번 통장을 정리하는 때예요.")).toBeNull();
    expect(checks("P1", [unit({ text: "외주 제안을 받아들이고 들고 나는 돈을 표로 정리해요." })])).not.toContain("경향 표현");
  });
  it("⑥ 되풀이 상한 — 첫 문장 끝 어절 · 마지막 문장 끝 어절 ≤ 25% · 첫 두 어절 ≤ 5 · (M6) 첫 쉼표 앞 어절", () => {
    expect(shapeOf("주말에 하던 일이 이어지는 때예요. 돈의 길이 생겨요.")).toEqual({ firstEnd: "때예요", lastEnd: "생겨요", opening: "주말에 하던", clause: null });
    const items = (ts: string[]) => ts.map((text, i) => ({ id: `x.${i}`, text }));
    expect(repeatProblems(items(["가가 와요.", "나나 와요.", "다다 돼요.", "라라 생겨요."]), "P1 장면", "t.json").map(p => p.why)).toEqual(["P1 장면 첫 문장 끝 어절 「와요」 2/4(상한 1)", "P1 장면 마지막 문장 끝 어절 「와요」 2/4(상한 1)"]);
    expect(repeatProblems(items(Array.from({ length: 24 }, (_, i) => `같은 첫머리로 ${i}번째 글이 이어져요${"가나다라마바사아자차카타파하거너더러머버서어저처"[i]}.`)), "P2 장면", "t.json").some(p => /첫 두 어절/.test(p.why))).toBe(true);
    expect(repeatProblems(items(["차분한 결이라, 올해 맞아요.", "느긋한 결이라, 올해 편해요.", "급한 편이라, 올해 바빠요.", "빠른 쪽이라, 올해 앞서요."]), "M6 쓰는 법", "t.json", { clause: true }).map(p => p.why)).toEqual(["M6 쓰는 법 첫 쉼표 앞 어절 「결이라」 2/4(상한 1)"]);
  });
  it("④ 첫머리 되풀이 · 장면 겹침(같은 키)", () => {
    expect(openingOf("주말에 하던 일이 이어져요.")).toBe("주말에 하던");
    const a = unit({}), b = unit({ id: "p1.偏財.money.2", text: "주말에 하던 취미가 생각지 못한 부수입 기회로 번지기 쉬운 때예요." });
    expect(checks("P1", [a, b])).toContain("첫머리 되풀이");
    const c = unit({ id: "p1.偏財.money.3", text: "주말마다 하던 일이 작은 외주 제안으로 이어지는 때예요. 들고 나는 돈의 길이 하나 더 생겨요." });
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
    const side = { meaning: "끝난 것을 정리하고 새 장으로 넘어가는 흐름을 뜻해요. 한 장의 끝이 새 출발의 문이 돼요.", symbols: "말 탄 기사와 떠오르는 해가 그려져 있어요. 지는 것과 뜨는 것이 한 그림에 같이 있어요.", year: "올해는 오래 붙들던 일 하나를 마무리하고 다음 판을 여는 흐름이에요.", work: "일에서는 끝난 프로젝트를 깔끔하게 닫을수록 새 일이 들어올 자리가 생겨요.", love: "만나는 사람이 있다면 지난 패턴을 내려놓는 쪽으로, 혼자라면 지난 인연을 정리하는 쪽으로 마음이 움직여요.", relationships: "관계에서는 멀어진 인연을 억지로 붙잡지 않을 때 마음이 가벼워져요.", money: "돈에서는 끝난 지출을 정리한 자리에 새 계획이 들어서는 흐름이에요.", condition: "몸과 마음은 묵은 피로를 털어 내고 새 리듬으로 갈아타는 쪽이에요.", advice: "끝낼 것 하나를 골라 이번 달 안에 정리해 봐요." };
    const cards = Array.from({ length: 22 }, (_, n) => ({ n, ko: n === 0 ? "바보 아님" : "죽음", en: "DEATH", roman: "XIII", nameLine: "끝나야 새로 시작되는 카드", upright: side, reversed: side, source: ["전통 뜻(라이더-웨이트)"], confidence: "통용" as const }));
    const ps = checkTarotFile("tarot.json", { version: PAID_V2_TAROT_VERSION, note: "시험용 타로 파일이에요.", cards });
    expect(ps.filter(p => p.id === "t1.13" && p.check === "이름 · 번호")).toEqual([]);
    expect(ps.some(p => p.id === "t1.0" && p.check === "이름 · 번호")).toBe(true);
    expect(ps.some(p => p.id === "t1.13" && p.check === "금지어")).toBe(false);
    const fear = checkTarotFile("tarot.json", { version: PAID_V2_TAROT_VERSION, note: "시험용 타로 파일이에요.", cards: cards.map(c => (c.n === 13 ? { ...c, upright: { ...side, meaning: "죽음을 뜻하는 카드라서 끝을 정리하고 새 출발로 넘어가는 흐름을 말해요." } } : c)) });
    expect(fear.some(p => p.id === "t1.13" && p.check === "금지어 · 공포" && /fear/.test(p.why))).toBe(true);
  });
  it("타로 세 규칙(issue 10): 칸마다 3문장 이하 · 이름 한 줄 뜻에 카드 이름 없음 · 연애 칸 두 상황", () => {
    const side = { meaning: "끝난 것을 정리하고 새 장으로 넘어가는 흐름을 뜻해요. 한 장의 끝이 새 출발의 문이 돼요.", symbols: "말 탄 기사와 떠오르는 해가 그려져 있어요. 지는 것과 뜨는 것이 한 그림에 같이 있어요.", year: "오래 붙들던 일 하나를 마무리하고 다음 판을 여는 흐름이에요.", work: "일에서는 끝난 프로젝트를 깔끔하게 닫을수록 새 일이 들어올 자리가 생겨요.", love: "만나는 사람이 있다면 지난 패턴을 내려놓고, 혼자라면 지난 인연을 정리하는 쪽으로 마음이 가요.", relationships: "관계에서는 멀어진 인연을 억지로 붙잡지 않을 때 마음이 가벼워져요.", money: "돈에서는 끝난 지출을 정리한 자리에 새 계획이 들어서는 흐름이에요.", condition: "몸과 마음은 묵은 피로를 털어 내고 새 리듬으로 갈아타는 쪽이에요.", advice: "끝낼 것 하나를 골라 이번 주 안에 정리해 봐요." };
    const major = JSON.parse(readFileSync("src/data/paid/tarot-major.json", "utf8")).cards as { n: number; ko: string; en: string; roman: string }[];
    const card = (o: Record<string, unknown>) => ({ ...major[13], nameLine: "끝나야 새로 시작되는 카드", upright: side, reversed: side, source: ["전통 뜻(라이더-웨이트)"], confidence: "통용" as const, ...o });
    const run = (c: Record<string, unknown>) => checkTarotFile("tarot.json", { version: PAID_V2_TAROT_VERSION, note: "시험용 타로 파일이에요.", cards: [c] }).map(p => p.check);
    const TAROT3 = ["타로 3문장", "타로 이름 되풀이", "타로 연애 두 상황"];
    expect(run(card({})).filter(c => TAROT3.includes(c))).toEqual([]);
    expect(run(card({ upright: { ...side, work: "일이 끝나요. 새 일이 와요. 자리가 생겨요. 마음이 가벼워요." } }))).toContain("타로 3문장");
    expect(run(card({ nameLine: "죽음은 끝과 새 시작의 카드" }))).toContain("타로 이름 되풀이");
    expect(run(card({ reversed: { ...side, love: "지난 패턴을 정리할수록 지금 사람에게 마음을 쓰게 돼요." } }))).toContain("타로 연애 두 상황");
  });
  it("타로 돈 · 컨디션 칸(MAT-3.1 · SELECT-02 §3): 두 칸이 있어야 하고 · 돈 칸 투자 지시 · 컨디션 칸 의료 지시 · 두 칸 시기 말은 걸린다", () => {
    const major = JSON.parse(readFileSync("src/data/paid/tarot-major.json", "utf8")).cards as { n: number; ko: string; en: string; roman: string }[];
    const side = { meaning: "끝난 것을 정리하고 새 장으로 넘어가는 흐름을 뜻해요. 한 장의 끝이 새 출발의 문이 돼요.", symbols: "말 탄 기사와 떠오르는 해가 그려져 있어요. 지는 것과 뜨는 것이 한 그림에 같이 있어요.", year: "오래 붙들던 일 하나를 마무리하고 다음 판을 여는 흐름이에요.", work: "일에서는 끝난 프로젝트를 깔끔하게 닫을수록 새 일이 들어올 자리가 생겨요.", love: "만나는 사람이 있다면 지난 패턴을 내려놓고, 혼자라면 지난 인연을 정리하는 쪽으로 마음이 가요.", relationships: "관계에서는 멀어진 인연을 억지로 붙잡지 않을 때 마음이 가벼워져요.", money: "돈에서는 끝난 지출을 정리한 자리에 새 계획이 들어서는 흐름이에요.", condition: "몸과 마음은 묵은 피로를 털어 내고 새 리듬으로 갈아타는 쪽이에요.", advice: "끝낼 것 하나를 골라 이번 주 안에 정리해 봐요." };
    const card = (o: Record<string, unknown>) => ({ ...major[13], nameLine: "끝나야 새로 시작되는 카드", upright: side, reversed: side, source: ["전통 뜻(라이더-웨이트)"], confidence: "통용" as const, ...o });
    const run = (c: Record<string, unknown>) => checkTarotFile("tarot.json", { version: PAID_V2_TAROT_VERSION, note: "시험용 타로 파일이에요.", cards: [c] }).map(p => p.check);
    const NEW = ["타로 돈 칸 · 투자 지시", "타로 컨디션 칸 · 의료 지시", "타로 시기 말", "재료 꼴 · 조용 낱말"];
    expect(run(card({})).filter(c => NEW.includes(c) || c === "스키마 · 길이")).toEqual([]);
    const noMoney = Object.fromEntries(Object.entries(side).filter(([k]) => k !== "money"));
    expect(run(card({ upright: noMoney }))).toContain("스키마 · 길이");
    expect(run(card({ upright: { ...side, money: "돈에서는 남는 돈을 주식에 나눠 넣어 두는 흐름이 잘 맞아요." } }))).toContain("타로 돈 칸 · 투자 지시");
    expect(run(card({ upright: { ...side, money: "돈에서는 펀드처럼 오래 묶어 두는 방식에 마음이 가는 카드예요." } }))).toContain("타로 돈 칸 · 투자 지시");
    expect(run(card({ upright: { ...side, condition: "몸과 마음은 지칠 때 병원에 들러 몸을 살피는 쪽이 잘 맞아요." } }))).toContain("타로 컨디션 칸 · 의료 지시");
    expect(run(card({ upright: { ...side, condition: "몸과 마음은 영양제를 챙겨 먹을 때 기운이 오르는 쪽이에요." } }))).toContain("타로 컨디션 칸 · 의료 지시");
    expect(run(card({ upright: { ...side, money: "올해는 돈에서 끝난 지출을 정리한 자리에 새 계획이 들어서요." } }))).toContain("타로 시기 말");
    expect(run(card({ reversed: { ...side, condition: "몸과 마음은 8월에 묵은 피로를 털어 내고 새 리듬으로 갈아타는 쪽이에요." } }))).toContain("타로 시기 말");
    expect(run(card({ upright: { ...side, condition: "몸과 마음은 조용히 쉬어 갈 때 새 리듬이 생기는 쪽이에요." } }))).toContain("재료 꼴 · 조용 낱말");
    expect(run(card({ upright: { ...side, year: "올해는 오래 붙들던 일 하나를 마무리하는 흐름이에요." } })).filter(c => c === "타로 시기 말")).toEqual([]);
  });
});

describe("MAT-3.1 재료 꼴 두 가지 · R1(위로 한 줄)", () => {
  it("「혼자 사는」 전제 · 「조용히 · 조용한 · 조용함」은 걸리고, 「혼자라면 · 고요히 · 차분한」은 통과", () => {
    expect(checks("P1", [unit({ id: "p1.偏財.money.1", text: "혼자 사는 집으로 들어오는 돈의 길이 하나 더 생기는 때예요." })])).toContain("재료 꼴 · 혼자 사는 전제");
    expect(checks("P1", [unit({ id: "p1.偏財.money.1", text: "혼자 살 집을 알아보며 들고 나는 돈을 헤아리게 되는 때예요." })])).toContain("재료 꼴 · 혼자 사는 전제");
    expect(checks("P1", [unit({ text: "주말에 하던 일이 조용히 작은 외주 제안으로 이어지는 때예요." })])).toContain("재료 꼴 · 조용 낱말");
    expect(checks("P1", [unit({ text: "주말에 하던 일이 조용한 부수입으로 이어지는 때예요." })])).toContain("재료 꼴 · 조용 낱말");
    const ok = checks("P1", [unit({ text: "주말에 하던 일이 차분한 부수입 기회로 이어지는 때예요. 혼자라면 들고 나는 돈을 헤아리게 돼요." })]);
    expect(ok.filter(c => c.startsWith("재료 꼴"))).toEqual([]);
  });
  const r1 = (o: Partial<V2Unit>) => unit({ id: "r1.CHUNG.1", key: "CHUNG", kind: "강점", domain: "common", text: "충은 막힌 자리를 비워 새 흐름이 들어올 틈을 내는 힘이에요. 흔들림이 큰 만큼 묵은 것을 정리하기 쉬운 때예요.", source: ["foundation:relation:chung", "classic:sm2:論衝擊"], ...o });
  it("R1 한 단위는 통과 · 키(쉬어 갈 신호 8 밖) · 종류(강점 아님) · 영역 · 조건 · 표지 낱말이 어긋나면 걸린다", () => {
    expect(checks("R1", [r1({})])).toEqual([]);
    expect(checks("R1", [r1({ id: "r1.SAMHAP.1", key: "SAMHAP" })])).toContain("행 꼴");
    expect(checks("R1", [r1({ kind: "장면" })])).toContain("행 꼴");
    expect(checks("R1", [r1({ domain: "money" })])).toContain("행 꼴");
    expect(checks("R1", [r1({ requires: requiresOf("love:single") })])).toContain("행 꼴");
    expect(checks("R1", [r1({ text: "충은 새 계절이 오기 전 창문을 여는 것처럼 바람이 드는 힘이에요." })])).toContain("값 · 뜻 일치");
    expect(checks("R1", [r1({ text: "충은 막힌 자리를 비워 새 흐름이 들어올 틈을 내는 힘이에요. 올해는 묵은 것을 정리하기 쉬워요." })])).toContain("기간 말");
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

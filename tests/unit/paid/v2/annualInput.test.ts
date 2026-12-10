// 신년운 입력 꼴(src/lib/paid/v2/annualInput.ts — MAT-3.1 1 · 2, SELECT-02 §1 · §2.1): 상황 필수 · 나의 한 줄(종류 · 5~60자 · 영역) · 영역 낱말 표 · 거르기(가림 · 거절 · 위기 · 결정).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AREA_WORDS, CRISIS_GUIDE, DECISION_NOTE, LINE_MAX, LINE_MIN, MASK_TEXT, areaOfLine, decisionOf, isCrisisLine, isRejectedLine, maskLine, parseAnnualInput,
  type AnnualInputResult,
} from "../../../../src/lib/paid/v2/annualInput";
import { AREAS, type AreaId } from "../../../../src/lib/paid/v2/fortune";

const ok = (r: AnnualInputResult) => { if (!r.ok) throw new Error(JSON.stringify(r.errors)); return r.input; };
const errs = (r: AnnualInputResult) => (r.ok ? [] : r.errors.map(e => e.field));
const base = (line: Record<string, unknown>, job = "employee", rel = "single") => ({ jobStatus: job, relationshipStatus: rel, line: { kind: "소망", ...line } });

describe("상황 필수(SELECT-02 §1)", () => {
  it("일 상태 · 연애 상태 둘 다 있어야 한다 — 빈 값 · 모르는 값은 오류(상황 모름으로 신년운을 만들지 않음)", () => {
    const line = { text: "올해 이직해도 될까요?" };
    expect(errs(parseAnnualInput(base(line, "", "single")))).toEqual(["jobStatus"]);
    expect(errs(parseAnnualInput(base(line, "employee", "")))).toEqual(["relationshipStatus"]);
    expect(errs(parseAnnualInput(base(line, "", "")))).toEqual(["jobStatus", "relationshipStatus"]);
    expect(errs(parseAnnualInput(base(line, "any", "unknown")))).toEqual(["jobStatus", "relationshipStatus"]);
    expect(errs(parseAnnualInput({ line: { kind: "고민", text: "올해 이직해도 될까요?" } }))).toEqual(["jobStatus", "relationshipStatus"]);
  });
  it("주문서 지금 값 그대로 → 재료 조건 낱말(자영업 · 사업 = business, 주부 · 무직 · 그 밖 = other, 썸 = 솔로, 결혼 준비 = 연애 중)", () => {
    const sit = (job: string, rel: string) => ok(parseAnnualInput(base({ text: "올해 이직해도 될까요?" }, job, rel))).situation;
    expect(sit("employee", "single")).toEqual({ job: "employee", love: "single" });
    expect(sit("freelancer", "married")).toEqual({ job: "freelancer", love: "married" });
    expect(sit("self_employed", "some")).toEqual({ job: "business", love: "single" });
    expect(sit("business_owner", "marriage_preparing")).toEqual({ job: "business", love: "dating" });
    expect(sit("homemaker", "dating")).toEqual({ job: "other", love: "dating" });
    expect(sit("unemployed", "married")).toEqual({ job: "other", love: "married" });
  });
});

describe("나의 한 줄 꼴(SELECT-02 §2.1)", () => {
  it("종류는 고민 · 소망 중 하나(필수)", () => {
    expect(errs(parseAnnualInput({ jobStatus: "employee", relationshipStatus: "single", line: { text: "올해 이직해도 될까요?" } }))).toEqual(["line.kind"]);
    expect(errs(parseAnnualInput(base({ kind: "질문", text: "올해 이직해도 될까요?" })))).toEqual(["line.kind"]);
    expect(ok(parseAnnualInput(base({ kind: "고민", text: "올해 이직해도 될까요?" }))).line.kind).toBe("고민");
  });
  it(`한 줄은 ${LINE_MIN}~${LINE_MAX}자(앞뒤 빈칸 · 줄바꿈은 한 칸으로)`, () => {
    expect(errs(parseAnnualInput(base({ text: "이직할까" })))).toEqual(["line.text"]);
    expect(ok(parseAnnualInput(base({ text: "이직할까요", area: "work" }))).line.text).toBe("이직할까요");
    expect(ok(parseAnnualInput(base({ text: "가".repeat(57) + " 이직", area: "work" }))).line.text.length).toBe(LINE_MAX);
    expect(errs(parseAnnualInput(base({ text: "가".repeat(LINE_MAX + 1) })))).toEqual(["line.text"]);
    expect(ok(parseAnnualInput(base({ text: "  올해\n이직해도   될까요?  " }))).line.text).toBe("올해 이직해도 될까요?");
    expect(errs(parseAnnualInput(base({ text: 12345 })))).toEqual(["line.text"]);
  });
  it("영역: 낱말 표가 고른 값 · 고객이 고친 값이 있으면 그 값 · 낱말이 안 걸리고 고른 값도 없으면 오류 · 여섯 영역 밖 값은 오류", () => {
    const a = ok(parseAnnualInput(base({ text: "올해는 내 작업으로 부수입을 만들고 싶어요" }))).line;
    expect([a.area, a.areaFrom, a.suggested]).toEqual(["money", "낱말 표", "money"]);
    const b = ok(parseAnnualInput(base({ text: "올해는 내 작업으로 부수입을 만들고 싶어요", area: "work" }))).line;
    expect([b.area, b.areaFrom, b.suggested]).toEqual(["work", "고객", "money"]);
    expect(errs(parseAnnualInput(base({ text: "가장 큰 꿈을 이루고 싶어요" })))).toEqual(["line.area"]);
    expect(ok(parseAnnualInput(base({ text: "가장 큰 꿈을 이루고 싶어요", area: "change" }))).line.areaFrom).toBe("고객");
    expect(errs(parseAnnualInput(base({ text: "올해 이직해도 될까요?", area: "health" })))).toEqual(["line.area"]);
  });
  it("시안 두 권 · 표본의 한 줄 → 낱말 표 영역(유나 돈 · 민재 일 · 목돈 돈)", () => {
    expect(areaOfLine("올해는 내 작업으로 부수입을 만들고 싶어요")).toBe("money");
    expect(areaOfLine("프리랜서를 접고 회사에 들어가도 될까요?")).toBe("work");
    expect(areaOfLine("올해는 목돈을 모으고 싶어요")).toBe("money");
  });
});

/** 영역마다 예문 5개 이상(SELECT-02 §2.1 — 낱말 표는 결정론). */
const EXAMPLES: Readonly<Record<AreaId, readonly string[]>> = {
  work: ["올해 이직해도 될까요?", "회사에서 인정받고 싶어요", "공무원 시험에 붙고 싶어요", "프리랜서를 접고 회사에 들어가도 될까요?", "승진할 수 있을까요?", "자격증 공부를 끝내고 싶어요", "합격하고 싶어요"],
  money: ["올해는 내 작업으로 부수입을 만들고 싶어요", "올해는 목돈을 모으고 싶어요", "빚을 다 갚고 싶어요", "월급만으로 생활이 빠듯해요", "저축을 꾸준히 하고 싶어요", "큰돈을 벌어 보고 싶어요"],
  love: ["올해는 연애를 하고 싶어요", "결혼 준비를 잘하고 싶어요", "헤어진 사람이 자꾸 생각나요", "소개팅이 잘 안 돼요", "좋은 인연을 만나고 싶어요", "8월에 결혼해요"],
  people: ["친구들과 멀어진 것 같아요", "직장 동료와 사이가 불편해요", "부모님과 대화가 잘 안 돼요", "모임에서 소외감을 느껴요", "친구에게 서운한 일이 있어요"],
  condition: ["건강을 챙기고 싶어요", "잠을 푹 자고 싶어요", "다이어트에 성공하고 싶어요", "번아웃이 온 것 같아요", "운동을 꾸준히 하고 싶어요"],
  change: ["올해 이사를 가도 될까요?", "해외로 떠나 보고 싶어요", "새로운 도시에서 살아 보고 싶어요", "독립해서 혼자 살아 보고 싶어요", "유학을 가고 싶어요"],
};
const NO_AREA = ["올해는 뭐든 잘됐으면 좋겠어요", "그냥 궁금해요", "행복하게 지내고 싶어요", "작년보다 나은 해가 되길 바라요", "마음이 복잡해요", "가장 큰 꿈"];

describe("영역 낱말 표(결정론)", () => {
  it("여섯 영역 모두 낱말이 있고 예문이 5개 이상", () => {
    for (const a of AREAS) { expect(AREA_WORDS[a.id].length, a.id).toBeGreaterThan(5); expect(EXAMPLES[a.id].length, a.id).toBeGreaterThanOrEqual(5); }
  });
  it.each(AREAS.flatMap(a => EXAMPLES[a.id].map(t => [a.id, t] as const)))("%s ← 「%s」", (id, t) => expect(areaOfLine(t)).toBe(id));
  it.each(NO_AREA.map(t => [t]))("안 걸리는 예문 → 영역 없음(고객이 고름) 「%s」", t => expect(areaOfLine(t)).toBeNull());
  it("겹치면 낱말 수 → 첫 낱말 자리: 「직장 동료와 사이가」 = 사람(2 > 1) · 「회사를 떠나고 싶어요」 = 일(같은 수, 앞 자리) · 「작업」은 일 낱말이 아님", () => {
    expect(areaOfLine("직장 동료와 사이가 불편해요")).toBe("people");
    expect(areaOfLine("회사를 떠나고 싶어요")).toBe("work");
    expect(areaOfLine("내 작업을 더 하고 싶어요")).toBeNull();
    expect(areaOfLine("방을 정돈하고 싶어요")).toBeNull();
    expect(areaOfLine("불안정한 수입이 걱정이에요")).toBe("money");
  });
  it("같은 한 줄 → 늘 같은 영역", () => {
    for (const t of Object.values(EXAMPLES).flat()) expect(areaOfLine(t)).toBe(areaOfLine(t));
  });
});

describe("거르기(SELECT-02 §2.1)", () => {
  it("전화 · 주소 · 주민번호 꼴은 가린다", () => {
    expect(maskLine("010-1234-5678로 연락 오는 사람이 궁금해요")).toEqual({ text: `${MASK_TEXT}로 연락 오는 사람이 궁금해요`, masked: ["전화"] });
    expect(maskLine("01012345678 번호를 바꿀까요").masked).toEqual(["전화"]);
    expect(maskLine("900101-1234567 저 올해 괜찮을까요").masked).toEqual(["주민번호"]);
    expect(maskLine("서울시 강남구 역삼동 집으로 이사 가요").text).toBe(`${MASK_TEXT} 집으로 이사 가요`);
    expect(maskLine("테헤란로 123에서 일해요").masked).toEqual(["주소"]);
    expect(maskLine("101동 1203호로 이사 가요").masked).toEqual(["주소"]);
    const a = ok(parseAnnualInput(base({ text: "010-1234-5678 사람과 연애해도 될까요" }))).line;
    expect([a.text, a.masked, a.area]).toEqual([`${MASK_TEXT} 사람과 연애해도 될까요`, ["전화"], "love"]);
  });
  it("주소 · 전화가 아닌 숫자 말은 남긴다(「서울로 2월에」 · 「회사로 3년」 · 「2027년 8월」)", () => {
    for (const t of ["서울로 2월에 이사 가요", "회사로 3년째 다니고 있어요", "2027년 8월에 결혼해요", "다음 달로 2주 미뤘어요", "하루 10분씩 운동하고 싶어요"]) expect(maskLine(t), t).toEqual({ text: t, masked: [] });
  });
  it("욕설 · 성적 표현은 받지 않는다(다시 쓰게 — 오류) · 다른 낱말의 일부(시발점 · 전성기 · 자위대)는 걸지 않는다", () => {
    for (const t of ["씨발 올해는 좀 풀렸으면", "상사가 개새끼라 이직하고 싶어요", "존 나 힘들어요 올해는", "섹스 파트너가 생길까요"]) {
      expect(isRejectedLine(t), t).toBe(true);
      expect(errs(parseAnnualInput(base({ text: t }))), t).toEqual(["line.text"]);
      const r = parseAnnualInput(base({ text: t }));
      expect(r.ok ? null : r.errors[0].code, t).toBe("rejected");
    }
    for (const t of ["올해가 새 시발점이 됐으면", "다시 전성기를 맞고 싶어요", "자위대 뉴스를 보고 걱정돼요", "아저씨 발이 아프대요", "기존 나의 계획을 지키고 싶어요"]) expect(isRejectedLine(t), t).toBe(false);
  });
  it("위기 낱말 → 막는 오류(code crisis · 안내 글 그대로 — SELECT-03 §1). 위기 한 줄로는 검증된 입력이 나오지 않는다", () => {
    for (const t of ["요즘은 그냥 죽고 싶다는 생각뿐이에요", "다 끝내고 사라지고 싶어요", "자해를 멈추고 싶어요", "살 기 싫 어 요 정말로"]) {
      expect(isCrisisLine(t), t).toBe(true);
      const r = parseAnnualInput(base({ text: t, area: "condition" }));
      expect(r.ok, t).toBe(false);
      expect(r.ok ? [] : r.errors, t).toEqual([{ field: "line.text", code: "crisis", why: CRISIS_GUIDE[0], guide: CRISIS_GUIDE }]);
    }
    for (const t of Object.values(EXAMPLES).flat()) expect(isCrisisLine(t), t).toBe(false);
    expect([...CRISIS_GUIDE]).toEqual(["지금 많이 힘드신가요? 혼자 견디지 않아도 돼요.", "자살예방상담전화 109 (24시간)", "지금 위험하다면 112 · 119"]);
    expect(CRISIS_GUIDE.join(" ").match(/\d{3}/g)).toEqual(["109", "112", "119"]);
    expect(CRISIS_GUIDE.join(" ")).not.toMatch(/비밀|보장/);
  });
  it("의료 · 법률 · 투자 결정 한 줄 → decision(답은 흐름 · 시기만 — 고정 꼬리 글)", () => {
    expect(decisionOf("올해 수술을 받아도 될까요?")).toBe("의료");
    expect(decisionOf("소송을 걸어도 될까요?")).toBe("법률");
    expect(decisionOf("코인에 넣어 둔 돈을 빼야 할까요?")).toBe("투자");
    expect(decisionOf("주식 투자를 시작해도 될까요?")).toBe("투자");
    expect(decisionOf("올해는 목돈을 모으고 싶어요")).toBeNull();
    for (const t of Object.values(EXAMPLES).flat()) expect(decisionOf(t), t).toBeNull();
    for (const n of Object.values(DECISION_NOTE)) expect(n).toMatch(/흐름과 시기만/);
  });
  it("오류 글에는 고객의 한 줄을 넣지 않는다", () => {
    for (const t of ["씨발 올해는 좀 풀렸으면", "가장 큰 꿈을 이루고 싶어요", "가".repeat(61)]) {
      const r = parseAnnualInput(base({ text: t }));
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toContain(t.slice(0, 5));
    }
  });
  it("입력 꼴은 서버 전용(import \"server-only\")", () => {
    expect(readFileSync("src/lib/paid/v2/annualInput.ts", "utf8").split("\n")[0]).toBe('import "server-only";');
  });
});

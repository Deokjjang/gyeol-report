/** S5-E 답(2026-12-03) 1장 2~5 · 2장 N1~N5 — 호출 0. 엔진 값은 그대로, 구간 함수 · 작가 입력 · 지침 · 검사만 본다. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { SETTINGS } from "@/lib/paid/book";
import { palaceEasy } from "@/lib/paid/cards/build";
import { strongSelf } from "@/lib/paid/edit";
import { leanBand, leanPct, poleOf } from "@/lib/paid/measure/read";
import { CASE_PEOPLE, findPerson } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { PAID_WRITER_PROMPT_VERSION, PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { LINE_BOUNDARY_DAY_HOUR, LINE_BOUNDARY_HOUR } from "@/lib/paid/time/resolve";
import { adnominalJosaErrors, echoIndex, guidanceEcho, guidanceSources, monthWithoutBodyHeading, THIRD_PERSON } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";

const kv = writerKnowledge().version, AS_OF = "2026-12-02", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const B = (s: string) => buildProductBook(parseProductSpec(s), AS_OF, kv, dims);
const SPECS = ["comprehensive:P1", "comprehensive:P2", "comprehensive:P3", "comprehensive:P4", "career:P1", "love:P2", "love:P4", "compat-love:P1:P2:A", "annual:P2:2027", "major:P4"];
const books = SPECS.map(B);
const payloadText = (b: ReturnType<typeof B>) => JSON.stringify(b.input.payload);
const guidanceText = (b: ReturnType<typeof B>) => [b.input.system, ...b.plan.flatMap(p => [...p.questions, ...p.notes])].join("\n");

describe("N5 구간 함수 하나(REDESIGN-03 v4 1장) — 50~59 균형 · 60~79 조금 · 80~100 뚜렷, 유료 극은 60 이상 + · 40 이하 −", () => {
  it("0~100 거울: 기운 쪽 % · 구간 · 극이 50을 사이에 두고 같다", () => {
    for (let v = 0; v <= 100; v++) {
      expect(leanPct(v), `${v}`).toBe(leanPct(100 - v));
      expect(leanBand(v), `${v}`).toBe(leanBand(100 - v));
      const p = poleOf(v), q = poleOf(100 - v);
      expect(p === "mid" ? q === "mid" : q === (p === "+" ? "-" : "+"), `${v}`).toBe(true);
    }
  });
  it("경계값 20 · 21 · 40 · 41 · 59 · 60 · 79 · 80", () => {
    expect([20, 21, 40, 41, 59, 60, 79, 80].map(leanBand)).toEqual(["clear", "slight", "slight", "balance", "balance", "slight", "slight", "clear"]);
    expect([20, 21, 40, 41, 59, 60, 79, 80].map(poleOf)).toEqual(["-", "-", "-", "mid", "mid", "+", "+", "+"]);
    expect([39.6, 40.4, 40.6, 59.4, 59.6].map(poleOf)).toEqual(["-", "-", "mid", "mid", "+"]);
  });
  it("strongSelf는 뚜렷(80 이상 · 20 이하)만", () => {
    const j = (value: number) => ({ kind: "solo", lenses: [{ lens: "measureSelf", value }] }) as unknown as Parameters<typeof strongSelf>[0];
    expect([19, 20, 21, 79, 80, 93].map(v => strongSelf(j(v)))).toEqual([true, true, false, false, true, true]);
  });
  it("P4: 공감 · 감정 · 걱정 · 확인(40)이 극이 된다 — 공감은 측정 + MBTI 일치, 감정은 갈림에 측정 렌즈가 붙는다", () => {
    const m = B("comprehensive:P4").m;
    const emp = m.judgements.find(j => j.axisName === "공감")!;
    expect(emp.kind).toBe("agree");
    expect(emp.lenses.map(l => l.lens)).toContain("measureSelf");
    expect(m.judgements.find(j => j.axisName === "감정")!.lenses.some(l => l.lens === "measureSelf" && Math.round(l.value) === 40)).toBe(true);
  });
});

describe("N2 단어 목록 「」 · C24 관형형 뒤 조사", () => {
  it("측정 단어 카드 · 친구 단어는 「」로 감싸서 넘기고, 지침에 「」 그대로 쓰라고 한다", () => {
    const pl = payloadText(B("comprehensive:P4"));
    expect(pl).toContain("스스로 고른 단어: 「당당한」 · 「열정적인」 · 「카리스마 있는」"); // P2-D 답 1장 1: 「내가 고른 단어」 → 「스스로 고른 단어」
    expect(pl).not.toMatch(/고른 단어: [^「]/);
    expect(PAID_WRITER_SYSTEM).toContain("단어 카드(「」로 감싼 낱말)는 낱말을 「」 그대로 쓰고");
  });
  it("관형형으로 끝난 말 바로 뒤 「이에요 · 이 두 번 · 과 · 이」(+ 은 · 을 · 도 · 만)를 잡는다", () => {
    expect(adnominalJosaErrors("당당한, 열정적인, 카리스마 있는이에요.")).toHaveLength(1);
    expect(adnominalJosaErrors("카리스마 있는이 두 번 나와요.")).toHaveLength(1);
    expect(adnominalJosaErrors("배려 깊은은 친구들이 고른 말이에요.")).toHaveLength(1);
    expect(adnominalJosaErrors("카리스마 있는을 골랐어요.")).toHaveLength(1);
  });
  it("「」로 감싼 낱말 · 보통 명사 + 이는 잡지 않는다", () => {
    expect(adnominalJosaErrors("「솔직한」과 「카리스마 있는」이 두 번 나와요.")).toEqual([]);
    expect(adnominalJosaErrors("본인이 확인이 필요하다고 느낄 때")).toEqual([]);
  });
});

describe("N3 숨은 글자 줄에 실제 십성", () => {
  it("P4 관성 · 재성 없음 카드: 「진 속 계(정관)」 · 「사 속 경(편재)」", () => {
    const pl = payloadText(B("comprehensive:P4"));
    expect(pl).toContain("진 속 계(정관)");
    expect(pl).toContain("사 속 경(편재)");
  });
  it("모든 책: 지장간 괄호 안 「X 속 Y」 뒤에는 늘 십성 괄호", () => {
    let n = 0;
    for (const b of books) for (const m of payloadText(b).matchAll(/지장간\(((?:[^()]|\([^()]*\))*)\)/g)) for (const part of m[1].split(" · ")) { n++; expect(part, b.title).toMatch(/^[가-힣] 속 [가-힣]\((비견|겁재|식신|상관|편재|정재|편관|정관|편인|정인)\)$/); }
    expect(n).toBeGreaterThan(0);
  });
});

describe("N4 결과지 · 사실 줄의 대운 기간은 실제 전환 연 · 월", () => {
  it("P4 결과지 표: 己未 2017.05~2027.05(지금)", () => {
    for (const s of ["comprehensive:P4", "major:P4"]) {
      const sheet = JSON.stringify(B(s).sheet);
      expect(sheet).toContain("己未 2017.05~2027.05(지금)");
      expect(sheet).not.toMatch(/己未 2017~2026/);
    }
  });
  it("대운 장 사실 줄 · 카드도 연 · 월(엔진 값 그대로)", () => {
    const b = B("major:P4");
    expect(JSON.stringify(b.facts)).toContain("기미 2017.05~2027.05");
    expect(payloadText(B("comprehensive:P4"))).toContain("2017년 5월~2027년 5월 대운 기미(2027년 5월 10일에 끝남)");
  });
});

describe("1장 2 · 3 · N1 — 작가 입력의 「이 사람」 · 「형제」 · 고객 문장 꼴 지침", () => {
  it("v11 · effort high(6종 같은 C4 설정)", () => {
    expect(PAID_WRITER_PROMPT_VERSION).toBe("paid-writer-v13"); // P2-C2 답 Q2(v11 → v12) · P2-D 답 R2 · R3 · 1장 1 지침 줄(v12 → v13)
    expect(SETTINGS.C4.effort).toBe("high");
  });
  it("G1 변환 뒤 작가 입력(카드 · 뱅크 글)에 「이 사람」 0 — 지침의 금지 예시 줄은 둘", () => {
    for (const b of books) expect(payloadText(b).match(THIRD_PERSON), b.title).toBeNull();
    expect(PAID_WRITER_SYSTEM.match(THIRD_PERSON)?.length).toBe(2);
  });
  it("형제는 자미 궁 이름(형제궁)만 — 비겁 · 월주 · 형제궁 쉬운 뜻에서 뺀다", () => {
    for (const b of books) {
      expect(payloadText(b).replace(/형제궁/g, ""), b.title).not.toContain("형제");
      expect(guidanceText(b), b.title).not.toContain("형제");
    }
    expect(palaceEasy("hyeongje", "형제와 곁의 동료")).toBe("곁의 동료");
    expect(palaceEasy("bumo", "부모와 윗사람")).toBe("부모와 윗사람");
  });
  it("지침에 「같은 무게로」 · 「같은 쪽을 가리킨다까지만」 같은 고객 문장 꼴이 없다 — 「비슷한 분량」 지시형", () => {
    for (const b of books) expect(guidanceText(b), b.title).not.toMatch(/같은 무게|가리킨다까지만|그림으로 받아 두세요/);
    expect(guidanceText(B("major:P4"))).toContain("두 대운에 비슷한 분량");
  });
});

describe("1장 4 · C35(후보) 소제목 없는 달 장 · N1 C36(후보) 지침 되풀이", () => {
  it("세운 지침: 달마다 본문 소제목 하나 + 해 볼 것(대운의 해 장에는 없음)", () => {
    expect(B("annual:P2:2027").input.system).toMatch(/달 장은 소제목 둘로 쓴다: 본문 소제목 하나[^\n]*해 볼 것/);
    expect(B("major:P4").input.system).not.toContain("달 장은 소제목 둘로");
  });
  it("C35: 「### 해 볼 것」 말고 본문 소제목이 없으면 잡는다", () => {
    expect(monthWithoutBodyHeading("## 1월\n\n본문.\n\n### 해 볼 것\n- 하나")).toBe(true);
    expect(monthWithoutBodyHeading("## 1월\n\n### 동료와 맞추는 달\n본문.\n\n### 해 볼 것\n- 하나")).toBe(false);
  });
  it("C36: 지침 원문과 12자 이상 같은 구절은 잡고, 「」로 정해 준 말 · 노트 사실 문장은 잡지 않는다", () => {
    const g = guidanceSources("- 대운이 곧 바뀌면 지금 대운의 끝과 다음 대운에 비슷한 분량을 쓴다.\n- 장 이름은 「두 체계가 같은 곳을 가리키는 해」로 쓴다.",
      [{ questions: ["두 체계가 같은 곳을 가리키는 해는?"], notes: ["사실: 지금 대운은 2027년 5월 10일에 끝난다."] }], []);
    const ix = echoIndex(g);
    expect(guidanceEcho("올해는 지금 대운의 끝과 다음 대운에 비슷한 분량을 쓴다고 보면 돼요.", ix)).toHaveLength(1);
    expect(guidanceEcho("두 체계가 같은 곳을 가리키는 해예요.", ix)).toEqual([]);
    expect(guidanceEcho("지금 대운은 2027년 5월 10일에 끝난다.", ix)).toEqual([]);
  });
});

describe("P-2 경우 인물(가상 변형)", () => {
  it("변형 인물로 상품 명세를 읽는다", () => {
    for (const p of CASE_PEOPLE) expect(findPerson(p.id)?.id).toBe(p.id);
    expect(parseProductSpec("comprehensive:P1u")).toEqual({ kind: "comprehensive", person: "P1u" });
    expect(parseProductSpec("love:P1nm")).toEqual({ kind: "love", person: "P1nm" });
    expect(parseProductSpec("compat-parentChild:K1:P1:B")).toMatchObject({ kind: "compat", person: "K1", partner: "P1", receiver: "B", category: "parentChild" });
    expect(() => parseProductSpec("comprehensive:P9")).toThrow();
  });
});

describe("P2-A 판독본에서 고친 것 · 경우 인물", () => {
  const ROMANCE = /애정|데이트|연애|연인|설렘|스킨십|기념일|사랑|고백|커플|애인/g;
  const areas = (s: string) => [...new Set((B(s).input.payload as { chapters: { cards: { area?: string }[] }[] }).chapters.flatMap(ch => ch.cards.map(c => c.area)).filter(Boolean))];
  it("궁합 장면 카드: 연인은 area 「사랑」 그대로, 연인 밖 6유형은 area 없음 · 재료에 애정 · 데이트 말 0(친구 생일 장면 DB의 「기념일」 둘만)", () => {
    expect(areas("compat-love:P1:P2:A")).toEqual(["사랑"]);
    for (const s of ["compat-marriage:P1:P2:A", "compat-parentChild:K1:P1:B", "compat-coworker:P1:P2:A", "compat-managerReport:P4:P2:B", "compat-businessPartner:P2:P4:A"]) {
      expect(areas(s), s).toEqual([]);
      expect(JSON.stringify(B(s).input.payload).match(ROMANCE), s).toBeNull();
    }
    expect(areas("compat-friendship:P1:P2:A")).toEqual([]);
    expect(JSON.stringify(B("compat-friendship:P1:P2:A").input.payload).match(ROMANCE)).toEqual(["기념일", "기념일"]);
  });
  it("시진 경계: P1b(09:05)는 시주 줄 · P2b(23:20)는 일주 · 시주 줄이 결과지 원국 아래에, P2(23:40 — 모든 방식이 자시)는 없음", () => {
    const sheet = (s: string) => B(s).sheet.join("\n");
    expect(sheet("comprehensive:P1b")).toContain(LINE_BOUNDARY_HOUR);
    expect(sheet("comprehensive:P2b")).toContain(LINE_BOUNDARY_DAY_HOUR);
    for (const s of ["comprehensive:P1", "comprehensive:P2"]) expect(sheet(s), s).not.toMatch(/경계와 가까워/);
    expect(B("comprehensive:P1b").m.saju.pillars).toEqual(B("comprehensive:P1").m.saju.pillars);
  });
});

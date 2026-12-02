/** S5-C 답(2026-12-02) G1~G7 · 검사 정리(C1 절 단위 · C6 범위 · C23 넓힘 · C26 · C27 · C28) — 호출 0. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { checkBook } from "@/lib/paid/check";
import { OPENERS, TIME_OPENERS } from "@/lib/paid/edit";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { TOPIC_COUNT } from "@/lib/paid/products/compat";
import { PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { TAG_FIXES } from "@/lib/paid/review";
import { contraHit, firmContra, inputChecks, JUDGE_HEADING, repeats, SCORE_WORD, THIRD_PERSON, toSecondPerson } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const kv = writerKnowledge().version, AS_OF = "2026-12-02", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const B = (s: string) => buildProductBook(parseProductSpec(s), AS_OF, kv, dims);
const all = ["comprehensive:P1", "comprehensive:P2", "comprehensive:P3", "comprehensive:P4", "career:P1", "love:P2", "compat-love:P1:P2:A", "compat-love:P1:P2:B", "annual:P2:2027", "major:P4"].map(B);
const career = all[4], love = all[5], compatA = all[6], compatB = all[7];
const inject = (b: ReturnType<typeof B>, text: string) => mockManuscript(b.plan).replace("가짜 문단 1이에요.", text);
void STANDARD_PEOPLE;

describe("G1 3인칭 → 2인칭(C26)", () => {
  it("「이 사람」만 바꾼다 — 「효율이 사람을」 · 「이 사람들」은 그대로, 상대 카드는 이름", () => {
    expect(toSecondPerson("서운해서 꺼낸 말에 이 사람이 너무 차분하면, 이 사람에게 그만큼", "당신")).toBe("서운해서 꺼낸 말에 당신이 너무 차분하면, 당신에게 그만큼");
    expect(toSecondPerson("효율이 사람을 앞설 때 · 이 사람들", "당신")).toBe("효율이 사람을 앞설 때 · 이 사람들");
    expect(toSecondPerson("이 사람을 거쳐 간 일", "민재님")).toBe("민재님을 거쳐 간 일");
  });
  it("작가 입력: 커리어 「당신을 거쳐 간 일은」 · 연애 「당신이 너무 차분하면」, 열 권 모두 「이 사람」 0", () => {
    expect(career.input.user).toContain("당신을 거쳐 간 일은");
    expect(love.input.user).toContain("당신이 너무 차분하면");
    for (const b of all) expect(inputChecks(b.input.payload, firmContra(b.m)).filter(f => f.id === "C26"), b.slug).toEqual([]);
  });
  it("원고 C26: 따옴표 밖 「이 사람이」", () => {
    expect(checkBook(inject(love, "서운한 말에 이 사람이 너무 차분하면 상대가 재 봐요."), love.m, love.plan).byId.C26).toBe(1);
    expect(checkBook(inject(love, "효율이 사람을 앞설 때가 있어요."), love.m, love.plan).byId.C26 ?? 0).toBe(0);
    expect("이 사람이".match(THIRD_PERSON)).toBeTruthy();
  });
});

describe("G2 점수 말(C27)", () => {
  it("십성 묶음 세기 카드 뜻 첫 줄을 드러난 자리 수로 — 커리어 P1 관성 · 식상 · 재성", () => {
    const g = (key: string) => career.m.cards.find(c => c.key === key)!.meaning;
    expect(g("tenGodBalance:OFFICER:WEAK")).toMatch(/^관성은 있지만 드러난 자리가 한 곳뿐이라, 나를 묶는 규칙과 책임의 틀이 얇은 구성입니다\./);
    expect(g("tenGodBalance:OUTPUT:WEAK")).toMatch(/^식상은 있지만 드러난 자리가 한 곳뿐이라/);
    expect(g("tenGodBalance:WEALTH:STRONG")).toContain("재성이 드러난 자리에 세 곳이나 있어, 돈과 성과, 현실의 일이 쉬지 않고 몰려오는 구성입니다.");
    for (const b of all) { expect(b.input.user, b.slug).not.toMatch(SCORE_WORD); expect(inputChecks(b.input.payload, firmContra(b.m)).filter(f => f.id === "C27"), b.slug).toEqual([]); }
  });
  it("원고 C27", () => expect(checkBook(inject(career, "다만 관성의 점수는 기준보다 낮아요."), career.m, career.plan).byId.C27).toBe(1));
});

describe("G3 말버릇 · 여는 꼴", () => {
  it("지침 · 질문에 「아픈 지적」 예시가 없다", () => {
    expect(PAID_WRITER_SYSTEM).not.toContain("아픈");
    for (const b of all) expect(JSON.stringify(b.plan), b.slug).not.toContain("아픈");
  });
  it("장마다 여는 꼴(네 가지) — 이웃한 장은 다르고, 숫자부터는 컨설팅 장에 없다", () => {
    for (const b of all) {
      const op = b.plan.map(c => c.notes.find(n => n.startsWith("여는 꼴: "))?.slice(6).split(" — ")[0] ?? null);
      b.plan.forEach((c, i) => {
        if (c.id === "summary") { expect(op[i], `${b.slug} ${c.id}`).toBeNull(); return; }
        // S5-C2 답 H3: 달 · 해 장은 TIME_OPENERS(다섯 가지) — s5c2Fixes에서 본다.
        if (/^(month|year)-/.test(c.id)) { expect(Object.keys(TIME_OPENERS)).toContain(op[i]); return; }
        expect(Object.keys(OPENERS)).toContain(op[i]);
        if (c.id.startsWith("consult-")) expect(op[i]).not.toBe("숫자부터");
        if (i > 0 && op[i - 1]) expect(op[i], `${b.slug} ${c.id}`).not.toBe(op[i - 1]);
      });
    }
  });
  it("C23 넓힘: 「~상황이/순간이 있어요」로 여는 문단 3번 넘게 · 「아픈 ~ 하나」 2번 넘게 · 「한쪽은/다른 쪽은」 4번 넘게", () => {
    const md = ["## 1. 한 줄", "", "결론.", "## 2. 가", "", "회의에서 말이 막히는 상황이 있어요.", "", "버스에서 먼저 일어나는 순간이 있어요.", "## 3. 나", "", "혼자 걷는 장면이 있어요. 아픈 얘기를 하나 하면 이래요.", "", "같이 먹는 사람이 있어요. 아픈 지적을 하나 하면 이래요. 아픈 곳을 하나 짚으면 이래요.", "## 4. 다", "", "한쪽은 가고 다른 쪽은 남아요. 한쪽은 웃고 다른 쪽은 울어요. 한쪽은 서요."].join("\n");
    const r = repeats(md);
    expect(r.find(x => x.kind === "여는 틀")?.detail).toContain("4번");
    expect(r.find(x => x.kind === "말버릇")?.detail).toContain("3번");
    expect(r.find(x => x.kind === "누구 쪽")?.detail).toContain("5번");
  });
});

describe("G4 판정 이름 소제목(C28)", () => {
  it("지침 · 교차 장 질문", () => {
    expect(PAID_WRITER_SYSTEM).toContain("소제목은 내용으로 쓴다");
    for (const b of all) expect(JSON.stringify(b.plan.find(c => c.id === "cross")?.questions ?? []), b.slug).not.toContain("확실한 결");
  });
  it("C28: 「확실한 결 하나: …」「갈리는 지점 둘: …」 · 내용 소제목은 아님", () => {
    expect(JUDGE_HEADING.test("### 확실한 결 하나: 사람 속에서 힘이 나요")).toBe(true);
    expect(JUDGE_HEADING.test("### 갈리는 지점 둘: 말수")).toBe(true);
    expect(JUDGE_HEADING.test("### 사람 속에서 힘이 나요")).toBe(false);
    const raw = mockManuscript(career.plan).replace("### 가짜 소제목", "### 확실한 결 하나: 사람 속에서 힘이 나요");
    expect(checkBook(raw, career.m, career.plan).byId.C28).toBe(1);
  });
});

describe("G5 커리어 정리 장면(태그 · C25 계획 축 말)", () => {
  it("을축 카드에 계획 태그(유료 층) → E1이 컨설팅에서 뺀다: 7장 parts에 m1.work 없음", () => {
    expect(TAG_FIXES.map(t => t.key)).toContain("dayPillar:乙丑");
    const m1 = career.m.cards.find(c => c.key === "dayPillar:乙丑")!;
    expect(m1.tags.planning).toBe(0.5);
    expect(career.plan.find(c => c.id === "consult-work")!.parts.map(p => p.ref)).not.toContain(`${m1.id}.work`);
    expect(career.input.user).not.toContain("아무도 안 하려는 엑셀 정리를 석 달 동안");
  });
  it("C25가 커리어 7장 문장을 잡는다(확실한 결 계획: 흐름 따라)", () => {
    const h = contraHit("그중에 아무도 손대기 싫어하는 정리 일이 있다면, 당신은 조용히 가져가 석 달이 걸려도 끝내 놓는 쪽이에요.", firmContra(career.m));
    expect(h?.fc.topic).toBe("계획");
  });
});

describe("G6 · G7 궁합 주제 · 누가 어느 쪽", () => {
  it("연인: 주제 4개, 「연락과 기다림」이 첫 주제 · 축이 겹치는 주제는 하나만 — 두 방향 같은 주제", () => {
    for (const b of [compatA, compatB]) {
      const consult = b.plan.filter(c => c.id.startsWith("consult-"));
      expect(consult.length).toBe(TOPIC_COUNT);
      expect(consult[0].id).toBe("consult-contact");
      expect(consult[0].title.startsWith("연락과 기다림")).toBe(true);
    }
    expect(compatA.plan.filter(c => c.id.startsWith("consult-")).map(c => c.id)).toEqual(compatB.plan.filter(c => c.id.startsWith("consult-")).map(c => c.id));
  });
  it("주제마다 「누가 어느 쪽」 줄 — P2 받음은 「당신 = 민재」", () => {
    const c = compatB.plan.find(x => x.id === "consult-contact")!;
    expect(c.notes).toContain("누가 어느 쪽 — 확인: 당신 33%(믿고 기다림) · 유나님 87%(자주 확인하고 싶음)");
    expect(c.notes).toContain("누가 어느 쪽 — 가까운 관계 지도: 당신 회피형(확인 33% · 거리 74%) · 유나님 불안형(확인 87% · 거리 26%)");
    expect(compatB.input.system).toContain("「한쪽은 · 다른 쪽은」이 아니라 「당신」「유나님」으로 쓴다");
    expect(compatB.input.system).toContain("「당신」은 민재님이다");
  });
});

describe("검사 정리(S5-C 답 3 · 4 · 5)", () => {
  it("C6: 「(가정)」 장 자녀 문장 · 연인 궁합 「연인이」는 빼고, 그 밖은 그대로", () => {
    const child = love.plan.find(c => c.id === "consult-child")!;
    const raw = mockManuscript(love.plan).replace(new RegExp(`(## ${child.n}\\. [^\\n]+\\n\\n### 가짜 소제목\\n)가짜 문단 1이에요\\.`), "$1기대가 높은 만큼 아이의 속도보다 앞서 달리기 쉬워요.");
    expect(checkBook(raw, love.m, love.plan).flags.filter(f => f.id === "C6" && f.chapter === child.n)).toEqual([]);
    expect(checkBook(inject(love, "기대가 높은 만큼 아이의 속도보다 앞서 달리기 쉬워요."), love.m, love.plan).byId.C6 ?? 0).toBeGreaterThan(0);
    expect(checkBook(inject(compatA, "연인이 낯선 곳에 가 보자고 하면 한쪽은 신나서 따라가요."), compatA.m, compatA.plan).byId.C6 ?? 0).toBe(0);
  });
  it("C1은 절 단위: 근거 표시가 절 끝에 한 번이면 0, 절에 하나도 없으면 1", () => {
    const once = "## 1. 한 줄\n\n[결론] 결론이에요. [c:x]\n\n## 2. 가\n\n### 절\n첫 문단이에요.\n\n둘째 문단이에요. [c:s1]\n\n### 빈 절\n근거 없는 문단이에요.";
    const r = checkBook(once, career.m, career.plan.slice(0, 2));
    expect(r.flags.filter(f => f.id === "C1").length).toBe(1);
  });
  it("C23 비유 명사는 정한 목록만 — 「시간」은 세지 않고, 「관계 지도」는 비유 「지도」가 아니다", () => {
    const md = ["## 1. 한 줄", "", "결론.", "## 2. 가", "", "혼자 있는 시간이 좋아요. 시간이 필요해요. 시간을 내요.", "## 3. 나", "", "가까운 관계 지도는 가운데예요. 가까운 관계 지도. 가까운 관계 지도."].join("\n");
    expect(repeats(md).filter(x => x.kind === "비유")).toEqual([]);
  });
});

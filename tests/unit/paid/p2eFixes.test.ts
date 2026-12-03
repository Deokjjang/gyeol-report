/** P2-D 답(2026-12-03) 반영 = P2-E, 호출 0. 1장 1 1인칭 → 2인칭 · C37 · 1장 2 C6 따옴표 별명 · 1장 3 「~면 ~면」 · R1 거리 축 · R2 C33 · R3 측정 숫자 근거. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { checkBook } from "@/lib/paid/check";
import { HELD, MEASURE_AXES } from "@/lib/paid/crosswalk";
import { PAID_WRITER_PROMPT_VERSION, PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { fixText, TEXT_FIXES } from "@/lib/paid/review";
import { firstPersonHits, firstToSecond, limitCounts } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";
import COMPAT_SCENES from "@/data/paid/compat-scenes.json";

const kv = writerKnowledge().version, AS_OF = "2026-12-03", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const book = (spec: string) => buildProductBook(parseProductSpec(spec), AS_OF, kv, dims);
const strings = (v: unknown, path = "", acc: [string, string][] = []): [string, string][] => {
  if (typeof v === "string") acc.push([path, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, acc));
  else if (v && typeof v === "object") for (const [kk, x] of Object.entries(v)) strings(x, path ? `${path}.${kk}` : kk, acc);
  return acc;
};

describe("1장 1 — 1인칭 → 2인칭(firstToSecond)", () => {
  it("따옴표 밖 1인칭을 「당신」 · 상대 호칭으로 바꾼다", () => {
    expect(firstToSecond("내 아이디어를 받아 줄 사람을 찾아요.")).toBe("당신의 아이디어를 받아 줄 사람을 찾아요.");
    expect(firstToSecond("규칙과 사랑을 같이 건네고, 내가 길러 내는 사람과 일을 키워요.")).toBe("규칙과 사랑을 같이 건네고, 당신이 길러 내는 사람과 일을 키워요.");
    expect(firstToSecond("동료 고민을 들어 주고 내 보고서는 밤 11시에 엽니다.")).toBe("동료 고민을 들어 주고 당신의 보고서는 밤 11시에 엽니다.");
    expect(firstToSecond("홍염살은 일간(나)을 기준으로 봅니다.")).toBe("홍염살은 일간(당신)을 기준으로 봅니다.");
    expect(firstToSecond("나를 지켜 주는 사람에게 마음이 가요.", "민재님")).toBe("민재님을 지켜 주는 사람에게 마음이 가요.");
  });
  it("「나다 · 내다」 꼴 · 따옴표 안 대사 · 이름표는 그대로", () => {
    for (const s of ["화가 나도 참는 편이에요.", "시간을 내 보세요.", "밝은 데 나와 있을 때 편해요.", '"내가 할게"라고 먼저 말해요.', "「내가 그랬어」 하고 먼저 내밉니다.", "내가 본 나(측정)", "나를 낮춰 웃김", "나와 남 차이"])
      expect(firstToSecond(s), s).toBe(s);
  });
  it("장 notes는 「」 안도 바꾼다(작가가 본 카드 글과 같은 꼴)", () => {
    expect(firstToSecond("피할 문장: 「나를 바르게 다스리는 힘이 들어오는 해입니다.」", "당신", false)).toBe("피할 문장: 「당신을 바르게 다스리는 힘이 들어오는 해입니다.」");
  });
  it("작가 입력(카드 · 이름 · 판정 규칙 글 · 장 질문 · notes)에 따옴표 밖 「내 · 내가 · 나를 · 나에게」가 없다 — 이름표 · 장 제목만 남는다", () => {
    for (const spec of ["comprehensive:P1", "love:P1", "comprehensive:P4", "annual:P2:2027", "major:P4", "compat-parentChild:K1:P1:B"]) {
      const b = book(spec), titles = b.plan.map(c => c.title);
      const bad = strings(b.input.payload).filter(([p, t]) => !/^chapters\[\d+\]\.title$/.test(p) && firstPersonHits(t, titles).length);
      expect(bad, spec).toEqual([]);
    }
    // 자미 자녀궁 쉬운 이름 「내가 기르는 것」(사화 카드 이름)은 카드 이름에서도 바뀐다.
    expect(JSON.stringify(book("comprehensive:P4").input.payload)).toContain("당신이 기르는 것");
  }, 240_000);
  it("남긴 1인칭 줄(「나와 쉬다」 헷갈림 · 명궁 「나 칸」)은 TEXT_FIXES로", () => {
    expect(fixText("꾸밈에 드는 돈과 시간이 늘어납니다. 보여 주는 나와 쉬는 나 사이에 숨 돌릴 틈을 남겨 두세요.")).toBe("꾸밈에 드는 돈과 시간이 늘어납니다. 보여 주는 모습과 쉬는 모습 사이에 숨 돌릴 틈을 남겨 두세요.");
    expect(TEXT_FIXES.filter(f => /나 칸/.test(f.from)).length).toBe(3);
  });
});

describe("C37 · C6 · C33 — 검사(후보)", () => {
  const b = book("love:P1"), t = b.plan.map(c => c.title);
  const raw = (body: string[]) => [`## 1. ${t[0]}`, "", "[결론] 유나님.", "", `## 2. ${t[1]}`, "", ...body].join("\n");
  it("C37: 원고 지문의 「내 아이디어를」 · 「내가 길러 내는」을 잡는다", () => {
    const c = checkBook(raw([
      '내 아이디어를 "그게 되겠어?"로 받아서 크게 상처받은 날에는 얼굴에 그대로 드러나요.',
      "규칙과 사랑을 같이 건네고, 내가 길러 내는 사람과 일을 강하게 키우려 해요.",
    ]), b.m, b.plan);
    expect(c.flags.filter(f => f.id === "C37").map(f => f.detail.match(/「(.+?)」/)![1])).toEqual(["내", "내가"]);
  }, 120_000);
  it("C37: 따옴표 · 「」 안 대사, 장 제목, 「나다」 꼴은 잡지 않는다", () => {
    const c = checkBook(raw([
      '친구가 "내가 할게"라고 먼저 말해요.',
      "「이번엔 내가 준비할게」 하고 부탁해 보세요.",
      `「${t.find(x => x.includes("나")) ?? t[2]}」 장에서 본 결이에요.`,
      "화가 나도 오래 담아 두지 않아요. 시간을 내 보세요.",
    ]), b.m, b.plan);
    expect(c.flags.filter(f => f.id === "C37")).toEqual([]);
  }, 120_000);
  it("C6: 따옴표 안 별명(「'등산 모임 언니'」)은 가족 말 후보가 아니다 — 따옴표 밖은 그대로 잡는다", () => {
    const q = checkBook(raw(["연락처에 '등산 모임 언니' 같은 이름이 늘어나요."]), b.m, b.plan).flags.filter(f => f.id === "C6");
    expect(q).toEqual([]);
    const plain = checkBook(raw(["연락처에 등산 모임 언니 같은 이름이 늘어나요."]), b.m, b.plan).flags.filter(f => f.id === "C6");
    expect(plain.some(f => f.detail.startsWith("family_member"))).toBe(true);
  }, 120_000);
  it("C33(R2): 「갈리는 지점 · 모순이 아니라」 합쳐 책 전체 2번까지", () => {
    const two = ["두 결이 갈리는 지점이에요.", "모순이 아니라 장면이 달라요."], three = [...two, "여기도 갈리는 지점이에요."];
    expect(limitCounts(three.join(" "))["갈리는 지점 · 모순이 아니라"]).toBe(3);
    expect(checkBook(raw(two), b.m, b.plan).flags.some(f => f.id === "C33" && f.detail.includes("갈리는 지점"))).toBe(false);
    expect(checkBook(raw(three), b.m, b.plan).flags.some(f => f.id === "C33" && f.detail.includes("갈리는 지점 · 모순이 아니라」 책 전체 3번"))).toBe(true);
  }, 120_000);
});

describe("R1 · R2 · R3 · 1장 3", () => {
  it("R1: 거리 ↔ 독립성을 올렸다 — P1은 측정 + 자미가 한쪽(함께), 명리(비견)만 다른 쪽", () => {
    expect(MEASURE_AXES.find(a => a.id === "dist")).toMatchObject({ facet: "dist", dim: "independence", dimSign: 1 });
    expect(HELD).not.toContain("dist~independence");
    const j = book("comprehensive:P1").m.judgements.find(x => x.axis === "dist")!;
    expect(j.kind).toBe("split");
    const pole = (lens: string) => j.lenses.find(l => l.lens === lens)?.pole;
    expect([pole("measureSelf"), pole("measureOthers"), pole("ziwei"), pole("myeongri")]).toEqual(["-", "-", "-", "+"]);
    expect(book("comprehensive:P1").m.judgements.some(x => x.axis === "dim:independence")).toBe(false);
  }, 120_000);
  it("R2 · R3 · 1인칭 지침이 작가 지침에 있다(v13)", () => {
    expect(PAID_WRITER_PROMPT_VERSION).toBe("paid-writer-v13");
    expect(PAID_WRITER_SYSTEM).toContain("「갈리는 지점」「모순이 아니라」 같은 해명 말은 책 전체에서 2번까지만 쓴다");
    expect(PAID_WRITER_SYSTEM).toContain("측정 숫자(%)에는 그 면의 문항 · 답 근거만 붙인다");
    expect(PAID_WRITER_SYSTEM).toContain("「내 아이디어를」이 아니라 「당신은 계획부터 세워요」 · 「당신의 아이디어를」");
  });
  it("1장 3: 「~면 ~면」 어색한 5줄만 고쳤다(궁합 장면 3 · 자미 2)", () => {
    const fx = (COMPAT_SCENES as { fixes: { why: string; from: string; to: string }[] }).fixes.filter(f => f.why.startsWith("P2-D 답 1장 3"));
    expect(fx.length).toBe(3);
    const zw = TEXT_FIXES.filter(f => /stars-helper-a5|stars-major-a3/.test(f.where));
    expect(zw.length).toBe(2);
    for (const f of [...fx, ...zw]) { expect(fixText(f.from)).toBe(f.to); expect((f.to.match(/면 /g) ?? []).length, f.to).toBeLessThanOrEqual(1); }
  });
});

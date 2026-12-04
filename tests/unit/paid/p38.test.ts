// P3-8(P3-7c 답 2장 a~e, 2026-12-04, 호출 0): 운영 기본 지침 v15 · 교차 장 단독 규칙(MBTI 렌즈 카드 빼기 · 시선 장 카드 비교) ·
// 궁 지지 꼴(「술궁」, 子 · 未 · 申은 「지지 ○」) · 카드 글 고침표(장성살 비교표) · C38 후보 · 생각 표시 기본 없음. c · d는 v15 길에만(덕짱 12-04).
// P-4a(P3-8 답 2장, 덕짱 12-04 「7c 그대로로 되돌림」): v15는 7c 기록으로 되돌리고, 위 규칙 · 고침은 v16(운영 기본)으로 옮겼다 — 이 시험의 「v15」 자리를 v16으로.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { SETTINGS } from "@/lib/paid/book";
import { BLOCKING_IDS, checkBook } from "@/lib/paid/check";
import { dedupeSolos, LENS_CHAPTERS } from "@/lib/paid/edit";
import type { Judgement } from "@/lib/paid/judge";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { BRANCH_PALACE, fixInputText, INPUT_FIXES, inputFixV16, legacyGuide, PAID_DEFAULT_GUIDE, PAID_GUIDES, palaceBranchKo } from "@/lib/paid/prompt";
import { BRANCH_SEAT, firmContra, inputChecks } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";
import { writerRequest } from "../../../tools/paid/run";

const { k, version: kv } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const AS_OF = "2026-12-04";
const book = (spec: string, guide?: "v13" | "v14" | "v15" | "v16") => buildProductBook(parseProductSpec(spec), AS_OF, kv, dims, undefined, guide);
const crossOf = (b: ReturnType<typeof book>) => b.plan.find(c => c.id === "cross");
const PALACE_HANJA = /궁\([子丑寅卯辰巳午未申酉戌亥]\)/;
const PERSON_SPECS = ["P1", "P2", "P3", "P4"].flatMap(p => [`comprehensive:${p}`, `career:${p}`, `love:${p}`]);

describe("a · 운영 기본 지침(P3-8 v15 → P-4a v16)", () => {
  it("PAID_DEFAULT_GUIDE = v16, 상품 입구 기본값 = v16 · v13 · v14 · v15는 기록용 판", () => {
    expect(PAID_DEFAULT_GUIDE).toBe("v16");
    expect([legacyGuide("v13"), legacyGuide("v14"), legacyGuide("v15"), legacyGuide("v16")]).toEqual([true, true, true, false]);
    for (const spec of ["comprehensive:P1", "career:P2", "annual:P2:2027", "major:P4", "compat-love:P1:P2:A"]) {
      const d = book(spec), v16 = book(spec, "v16");
      expect(d.input.version).toBe(PAID_GUIDES.v16.version);
      expect(d.input.hash).toBe(v16.input.hash);
    }
  }, 120_000);
});

describe("b · 교차 장 단독 규칙(P3-7c 답 1장 3)", () => {
  const J = (id: string, kind: Judgement["kind"], lenses: [string, string[]][]): Judgement => ({ id, kind, lenses: lenses.map(([lens, cards]) => ({ lens, pole: "+", value: 1, cards })) }) as unknown as Judgement;
  it("① MBTI 렌즈 카드는 비교에서 뺀다 — 유형 카드만 가진 MBTI 단독은 카드 없는 단독이라 남는다", () => {
    const others = [J("a", "agree", [["mbti", ["b1"]], ["myeongri", ["m5"]]])];
    const r = dedupeSolos(others, [J("s1", "solo", [["mbti", ["b1"]]]), J("s2", "solo", [["myeongri", ["m5"]]])], new Set(["b1"]));
    expect(r.kept.map(j => j.id)).toEqual(["s1"]);
    expect(r.dropped.map(j => j.id)).toEqual(["s2"]);
  });
  it("② 시선 장 계획 카드뿐인 단독은 뺀다 · 하나라도 새 카드면 남긴다 · 비교 대상이 없으면 7c 규칙 그대로", () => {
    const plan = new Set(["m4", "s2"]);
    const r = dedupeSolos([], [J("s1", "solo", [["myeongri", ["m4"]]]), J("s2", "solo", [["myeongri", ["m4", "m9"]]]), J("s3", "solo", [["measureSelf", ["s2"]]])], plan);
    expect(r.dropped.map(j => j.id)).toEqual(["s1", "s3"]);
    expect(r.kept.map(j => j.id)).toEqual(["s2"]);
    expect(dedupeSolos([], [J("s1", "solo", [["myeongri", ["m4"]]])]).kept.map(j => j.id)).toEqual(["s1"]);
    expect([...LENS_CHAPTERS]).toEqual(["measure", "myeongri", "ziwei", "mbti"]);
  });
  it("계획: 종합 P1은 단독 0(j14 천문성 = 3장 카드) · 연애 P3 MBTI 단독 j7 남음 · 카드 없는 단독(커리어 P1 j14 · 연애 P4 j12) 남음", () => {
    const p1 = crossOf(book("comprehensive:P1", "v16"))!;
    expect(p1.judgements).toEqual(["j1", "j2", "j5", "j3", "j6", "j7", "j10"]);
    expect(p1.questions.some(q => q.includes("한 렌즈만"))).toBe(false);
    const l3 = book("love:P3", "v16");
    expect(crossOf(l3)!.judgements).toEqual(["j1", "j2", "j7"]);
    expect(crossOf(l3)!.questions.some(q => q.includes("한 렌즈만"))).toBe(true);
    expect(l3.m.judgements.find(j => j.id === "j7")!.lenses.map(l => l.lens)).toEqual(["mbti"]);
    expect(crossOf(book("career:P1", "v16"))!.judgements).toContain("j14");
    expect(crossOf(book("love:P4", "v16"))!.judgements).toContain("j12");
  }, 120_000);
  it("남은 v16 단독은 모두 MBTI뿐이거나 카드가 없거나 새 카드가 있다(12권)", () => {
    for (const spec of PERSON_SPECS) {
      const b = book(spec, "v16"), cross = crossOf(b)!, js = cross.judgements.map(id => b.m.judgements.find(j => j.id === id)!);
      const lensCards = new Set(b.plan.filter(c => LENS_CHAPTERS.has(c.id)).flatMap(c => c.parts.map(p => p.card)));
      const own = (j: Judgement) => j.lenses.filter(l => l.lens !== "mbti").flatMap(l => l.cards);
      js.filter(j => j.kind === "solo").forEach((s, i, solos) => {
        const seen = new Set([...lensCards, ...js.filter(j => j.kind !== "solo").flatMap(own), ...solos.slice(0, i).flatMap(own)]);
        expect(own(s).length === 0 || own(s).some(id => !seen.has(id)), `${spec} ${s.id}`).toBe(true);
      });
    }
  }, 120_000);
});

describe("c · 궁 지지 꼴(v16 길에만 — P-4a)", () => {
  it("「명궁(戌)」 → 「명궁(술궁)」, 子 · 未 · 申은 「지지 자 · 미 · 신」 — 궁이 아닌 「형(辰)」은 그대로", () => {
    expect(palaceBranchKo("명궁(戌)의 천동")).toBe("명궁(술궁)의 천동");
    expect(palaceBranchKo("복덕궁(子) 주성 없음 · 자녀궁(未) · 부처궁(申) · 관록궁(寅)")).toBe("복덕궁(지지 자) 주성 없음 · 자녀궁(지지 미) · 부처궁(지지 신) · 관록궁(인궁)");
    expect(palaceBranchKo("자형(辰) · 명궁의 천동")).toBe("자형(辰) · 명궁의 천동");
    expect(Object.values(BRANCH_PALACE).filter(v => ["자궁", "미궁", "신궁"].includes(v))).toEqual([]);
    expect(Object.keys(BRANCH_PALACE)).toHaveLength(12);
  });
  it("v16 입력에는 궁 지지 한자가 없고, v13 · v14 · v15 입력은 그대로(「명궁(戌)」)", () => {
    const v16 = book("comprehensive:P1", "v16");
    expect(v16.input.user).toContain("명궁(술궁)의 천동");
    expect(v16.input.user).not.toMatch(PALACE_HANJA);
    for (const g of ["v13", "v14", "v15"] as const) expect(book("comprehensive:P1", g).input.user).toContain("명궁(戌)의 천동");
    for (const spec of ["comprehensive:P4", "love:P2", "annual:P2:2027", "major:P4", "compat-love:P1:P2:A"]) expect(book(spec, "v16").input.user, spec).not.toMatch(PALACE_HANJA);
  }, 120_000);
  it("inputFixV16은 글만 바꾸고 꼴(키 · 배열 · 숫자)은 그대로", () => {
    const x = { a: "명궁(亥)", b: ["재백궁(午)", 3, null], c: { d: true } };
    expect(inputFixV16(x)).toEqual({ a: "명궁(해궁)", b: ["재백궁(오궁)", 3, null], c: { d: true } });
  });
});

describe("d · 카드 글 고침표(src/data/paid/input-fixes.json, v16 길에만 — P-4a)", () => {
  it("고칠 글은 그 지식 파일에 정확히 한 번 있고, 고친 글과 다르다", () => {
    expect(INPUT_FIXES.length).toBeGreaterThan(0);
    for (const f of INPUT_FIXES) {
      const file = f.where.split(" ")[0], src = readFileSync(file, "utf8");
      expect(src.split(f.from).length - 1, f.where).toBe(1);
      expect(f.to).not.toBe(f.from);
      expect(fixInputText(f.from)).toBe(f.to);
    }
  });
  it("종합 P1: v14 · v15 입력에는 장성살 비교표 장면, v16 입력에는 고친 글 — 확실한 결 반대(C25) 0", () => {
    const [f] = INPUT_FIXES, v14 = book("comprehensive:P1", "v14"), v15 = book("comprehensive:P1", "v15"), v16 = book("comprehensive:P1", "v16");
    expect(v14.input.user).toContain(f.from);
    expect(v15.input.user).toContain(f.from);
    expect(v16.input.user).not.toContain(f.from);
    expect(v16.input.user).toContain(f.to);
    expect(inputChecks(v16.input.payload, firmContra(v16.m)).filter(x => x.id === "C25")).toEqual([]);
  }, 120_000);
});

describe("C38 · 지지 한 글자 + 「자리」(후보)", () => {
  const hits = (t: string) => t.match(BRANCH_SEAT) ?? [];
  it("띄어 쓴 「술 자리」만 — 붙여 쓴 술자리 · 한글 뒤 「회사 자리」 · 「옆 자리」는 아니다", () => {
    expect(hits("상황이라면, 술 자리 명궁의 천동이 잘 맞아요.")).toEqual(["술 자리"]);
    expect(hits("묘 자리와 해 자리")).toEqual(["묘 자리", "해 자리"]);
    for (const t of ["회식 술자리에서", "회사 자리", "옆 자리", "자기 자리", "제 자리"]) expect(hits(t), t).toEqual([]);
  });
  it("checkBook 후보 C38(차단 갈래 아님) · 따옴표 안 대사는 뺀다", () => {
    const b = book("comprehensive:P1", "v16");
    const text = (s: string) => b.plan.map(ch => `## ${ch.n}. ${ch.title}\n\n### 소제목\n${ch.n === 4 ? s : "문단이에요."} [c:${ch.parts[0]?.ref ?? "x"}]`).join("\n\n");
    expect(checkBook(text("술 자리 명궁의 천동이 잘 맞는 결이에요."), b.m, b.plan).byId.C38).toBe(1);
    expect(checkBook(text("친구가 '오늘 술 자리 있어?' 하고 물어요."), b.m, b.plan).byId.C38).toBeUndefined();
    expect(BLOCKING_IDS).not.toContain("C38");
  }, 120_000);
});

describe("e · 생각 표시 기본 「표시 없음」(P3-7c 답 1장 2)", () => {
  it("개발 도구 run.ts writerRequest: --thinking-display 없이는 display를 보내지 않는다", () => {
    const input = book("comprehensive:P1", "v16").input;
    const req = writerRequest(SETTINGS.C4, input);
    expect(req.thinking).toEqual({ type: "adaptive", effort: SETTINGS.C4.effort });
    expect(req.thinking).not.toHaveProperty("display");
  }, 120_000);
});

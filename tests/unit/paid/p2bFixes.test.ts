/** P2-A 답(2026-12-03) 2 · 3 · 4 · 5 · 8번 — 호출 0. 엔진 값(원국 · 대운 · 궁합 점수 산식)은 그대로, 편집 · 카드 · 결과지 표기만 본다. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { buildBook, SETTINGS } from "@/lib/paid/book";
import { checkBook } from "@/lib/paid/check";
import { dropEmptyChapters, SCENE_PLACES } from "@/lib/paid/edit";
import { bookMbti, COMPUTED_MBTI_NOTE, computedMbti } from "@/lib/paid/measure/mbti";
import { findPerson, inputMbti, STANDARD_PEOPLE } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { COMPAT_PLACES } from "@/lib/paid/products/compat";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const kv = writerKnowledge().version, AS_OF = "2026-12-02", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const cache = new Map<string, ReturnType<typeof buildProductBook>>();
const B = (s: string) => { let b = cache.get(s); if (!b) { b = buildProductBook(parseProductSpec(s), AS_OF, kv, dims); cache.set(s, b); } return b; };
type Payload = { person: { mbti: string | null }; chapters: { n: number; title: string; notes?: string[]; cards: { id: string; name: string; where: string; meaning?: string; good?: string[]; scenes?: string[] }[]; judgements: unknown[] }[] };
const P = (b: ReturnType<typeof B>) => b.input.payload as Payload;
const SIX = (p: string) => [`comprehensive:${p}`, `career:${p}`, `love:${p}`, `annual:${p}:2027`, `major:${p}`];
const COMPAT = ["compat-love:P1:P2:A", "compat-marriage:P1:P2:A", "compat-parentChild:K1:P1:B", "compat-parentChild:K1nm:P1:B", "compat-coworker:P1:P2:A", "compat-managerReport:P4:P2:B", "compat-businessPartner:P2:P4:A", "compat-friendship:P1:P2:A", "compat-love:P1:P2nm:A"];

describe("답 2 — 카드도 판정도 없는 장은 뺀다(6종 공통), 장 번호는 다시 매긴다", () => {
  // P-4b(P-4a 답 1장 2): 운영 기본(v16)은 얇은 컨설팅 장의 카드 한도를 풀어 이 장(카드 0)을 채운다 — 빈 장을 빼는 규칙은 풀기 없는 판(v15 · 7c 기록)으로 본다.
  it("연애 P3: 「나를 지키는 사랑」(카드 0 · 판정 0)이 빠지고 장이 1부터 빈틈없이 이어진다(v15 — v16은 카드 한도를 풀어 채운다)", () => {
    const b = buildProductBook(parseProductSpec("love:P3"), AS_OF, kv, dims, undefined, "v15");
    expect(b.plan.map(c => c.id)).not.toContain("consult-mind");
    expect(B("love:P3").plan.find(c => c.id === "consult-mind")?.cardMax).toBe(3);
    expect(b.plan.map(c => c.n)).toEqual(b.plan.map((_, i) => i + 1));
    expect(P(b).chapters.map(c => c.n)).toEqual(b.plan.map(c => c.n));
  });
  it("6종 × P1~P4 · 경우 인물 · 궁합 7유형: 1장 밖에 빈 장이 없다", () => {
    const specs = [...STANDARD_PEOPLE.flatMap(p => SIX(p.id)), "comprehensive:P1nm", "comprehensive:P1few", "comprehensive:P1f0", ...COMPAT];
    for (const s of specs) {
      const b = B(s);
      expect(b.plan.filter(c => c.id !== "summary" && !c.parts.length && !c.judgements.length).map(c => `${s} ${c.id}`)).toEqual([]);
      expect(b.plan.map(c => c.n), s).toEqual(b.plan.map((_, i) => i + 1));
    }
  }, 60_000);
  it("dropEmptyChapters: 1장은 비어도 남기고, 나머지 빈 장만 빼서 번호를 다시 매긴다", () => {
    const ch = (id: string, parts = 0, js = 0) => ({ n: 0, id, title: id, questions: [], parts: Array.from({ length: parts }, (_, i) => ({ ref: `c${i}`, card: `c${i}`, part: "core" as const })), judgements: Array.from({ length: js }, (_, i) => `j${i}`), notes: [] });
    expect(dropEmptyChapters([ch("summary"), ch("a", 1), ch("b"), ch("c", 0, 1)]).map(c => [c.n, c.id])).toEqual([[1, "summary"], [2, "a"], [3, "c"]]);
  });
  it("paid-book-v1: 장 수가 바뀐 계획도 그대로 저장 · 열람된다(가짜 원고 검사 0 · 원본 plan = 원고 장 수 · 읽기본에 결과지)", () => {
    for (const s of ["love:P3", "love:P1", "compat-love:P1:P2nm:A", "comprehensive:P1nm"]) {
      const b = B(s), raw = mockManuscript(b.plan), check = checkBook(raw, b.m, b.plan);
      expect({ s, flags: check.flags }).toEqual({ s, flags: [] });
      const run = { text: raw, finish: "end_turn", usage: { inputTokens: 1, cachedInputTokens: 0, outputTokens: 1 }, costUsd: 0, ms: 1, firstTextMs: null, requestId: null };
      const { json, md } = buildBook({ bookId: `test-${b.slug}`, round: "test", m: b.m, plan: b.plan, input: b.input, setting: SETTINGS.C4, run, check, codeSha: "test", useDraft: false, product: b.product, title: b.title, facts: b.facts });
      expect(json.format).toBe("paid-book-v1");
      expect(json.plan.length).toBe(b.plan.length);
      expect((raw.match(/^## \d+\./gm) ?? []).length).toBe(b.plan.length);
      expect(md).toContain("## 1. 요약 결과지 (코드 표)");
      expect(md).toContain(`## ${b.plan.length}. ${b.plan[b.plan.length - 1].title}`);
    }
  });
});

describe("답 3 — 연인 · 부부 밖 궁합: 「속마음 자리」 · 유형에 맞는 장면 장소", () => {
  const NON_COUPLE = COMPAT.filter(s => !/compat-(love|marriage):/.test(s));
  it("일주 카드 뜻의 「속마음과 배우자 자리」는 「속마음 자리」로, 재료에 배우자 · 남편 · 아내 말이 없다", () => {
    for (const s of NON_COUPLE) {
      const t = JSON.stringify(P(B(s)));
      expect(t, s).not.toMatch(/(?<![가-힣])(배우자|남편|아내)/);
      expect(t, s).toContain("속마음 자리에");
    }
  });
  it("연인 · 부부는 그대로(「속마음과 배우자 자리」)", () => {
    for (const s of ["compat-love:P1:P2:A", "compat-marriage:P1:P2:A"]) expect(JSON.stringify(P(B(s)))).toContain("속마음과 배우자 자리");
  });
  it("첫 장면 장소는 유형 목록 안에서만(같은 장소 2장까지 · 이웃한 장 다름은 그대로)", () => {
    for (const s of COMPAT) {
      const cat = parseProductSpec(s).category!, allowed = COMPAT_PLACES[cat];
      const places = B(s).plan.map(c => c.notes.find(n => n.startsWith("첫 장면 장소: "))?.replace(/^첫 장면 장소: (\S+).*$/, "$1") ?? null);
      for (const p of places) if (p) expect(allowed, `${s} ${p}`).toContain(p);
      for (const p of new Set(places.filter(Boolean))) expect(places.filter(x => x === p).length).toBeLessThanOrEqual(2);
      places.forEach((p, i) => { if (p && i > 0) expect(places[i - 1]).not.toBe(p); });
    }
    expect(COMPAT_PLACES.parentChild).toEqual(["집", "가족", "이동"]);
    expect(COMPAT_PLACES.coworker).toEqual(["일터", "모임", "온라인"]);
    expect(COMPAT_PLACES.friendship).toEqual(["모임", "이동", "온라인"]);
    expect(COMPAT_PLACES.love).toEqual(SCENE_PLACES);
  });
  it("장소가 다 찬 장은 「장면부터」로 열지 않는다(「첫 장면 없이」와 한 장에 같이 붙지 않음) — 6종 · 궁합 모두", () => {
    for (const s of [...STANDARD_PEOPLE.flatMap(p => SIX(p.id)), ...COMPAT, "compat-friendship:P3:P1:A"]) {
      const clash = B(s).plan.filter(c => c.notes.some(n => n.startsWith("여는 꼴: 장면부터")) && c.notes.some(n => n.startsWith("첫 장면 없이"))).map(c => `${s} ${c.id}`);
      expect(clash).toEqual([]);
    }
    // 장소 3곳 유형은 장소가 다 차는 장이 실제로 있다(이 시험이 빈 시험이 아님).
    expect(B("compat-parentChild:K1nm:P1:B").plan.filter(c => c.notes.includes("첫 장면 없이 시작한다(장소가 다 찼다).")).length).toBeGreaterThan(0);
  }, 60_000);
});

describe("답 4 — 상대 측정 없음: MBTI 칸(구매자 입력) · 근거 있는 주제부터 · 「누가 어느 쪽」은 MBTI 글자 축만", () => {
  it("P2nm · K1nm: 측정 없음, MBTI는 구매자 입력(inputMbti)", () => {
    expect(findPerson("P2nm")!.snapshot).toBeNull();
    expect(inputMbti(findPerson("P2nm")!)).toBe("ISTJ");
    expect(inputMbti(findPerson("K1nm")!)).toBe("ESFJ");
    for (const p of STANDARD_PEOPLE) expect(p.mbti).toBeUndefined();
  });
  it("연인 P1 × P2nm: MBTI 장이 생기고 점수에 MBTI 항목이 들어간다(엔진 산식 그대로 — 입력만 넣음)", () => {
    const b = B("compat-love:P1:P2nm:A");
    expect(b.plan.map(c => c.id)).toContain("mbti");
    expect(b.facts.join("\n")).toMatch(/\| MBTI \| \d+ \| 15 \|/);
    expect(JSON.stringify(P(b))).toContain("ENFP × ISTJ");
  });
  it("측정 없는 쪽의 「누가 어느 쪽」 줄은 사교 · 상상 · 공감 · 계획(MBTI 글자 축)에서만, 입력 MBTI 글자로", () => {
    for (const s of ["compat-love:P1:P2nm:A", "compat-parentChild:K1nm:P1:B"]) {
      const who = B(s).plan.flatMap(c => c.notes.filter(n => n.startsWith("누가 어느 쪽")));
      expect(who.length, s).toBeGreaterThan(0);
      for (const w of who) { expect(w).toMatch(/^누가 어느 쪽 — (사교|상상|공감|계획): /); expect(w).toMatch(/[EINSTFJP]\(.+ — 입력 MBTI 글자\)$/); }
    }
  });
  it("주제는 근거 점수(다른 글자 축 + 이어진 원국 관계) 높은 순 — 근거 칸이 카드 근거 줄에 보인다", () => {
    for (const s of ["compat-love:P1:P2nm:A", "compat-parentChild:K1nm:P1:B"]) {
      const topics = B(s).m.cards.filter(c => c.basis.family === "compatTopic");
      expect(topics.length).toBe(4);
      const gaps = topics.map(c => Number(c.basis.gap));
      expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
      expect(gaps[0]).toBeGreaterThan(0);
      for (const c of topics.filter(x => (x.basis.relations as string[] | undefined)?.length)) expect(c.where).toContain("이어진 두 원국 관계: ");
    }
  });
  it("두 사람 다 측정이 있으면 전처럼 측정 차이로 고른다(연인 · 부부 표준 책 주제 그대로)", () => {
    expect(B("compat-love:P1:P2:A").plan.filter(c => c.id.startsWith("consult-")).map(c => c.id)).toEqual(["consult-contact", "consult-datePlan", "consult-friendMeet", "consult-anniversary"]);
    expect(B("compat-marriage:P1:P2:A").plan.filter(c => c.id.startsWith("consult-")).map(c => c.id)).toEqual(["consult-aloneTime", "consult-weekend", "consult-housing", "consult-sickDay"]);
  });
});

describe("답 5 — MBTI 없음: 「내 답으로 계산한 유형」은 MBTI 장 글감에만, 판정 렌즈로 세지 않는다", () => {
  it("계산 규칙은 무료 원본과 같다(사교 · 상상 · 공감 · 계획, 반올림 50 이상 = 높은 쪽)", () => {
    expect(computedMbti(findPerson("P1nm")!.snapshot)).toBe("ENFP");
    const snap = (self: Record<string, number>) => ({ id: "x", data: { self } }) as never;
    expect(computedMbti(snap({ soc: 49.5, imag: 49.4, emp: 50, plan: 0 }))).toBe("ESFP");
    expect(computedMbti(snap({ soc: 50 }))).toBeNull();
    expect(bookMbti(findPerson("P1")!)).toEqual({ type: "ENFP", computed: false });
    expect(bookMbti(findPerson("P1nm")!)).toEqual({ type: "ENFP", computed: true });
    expect(bookMbti(findPerson("P2nm")!)).toEqual({ type: "ISTJ", computed: false });
  });
  it("종합 P1nm: MBTI 장이 돌아오고 밝히는 줄이 있다 · 판정에 MBTI 렌즈 0 · 판정 수는 MBTI 없음과 같다(11)", () => {
    const b = B("comprehensive:P1nm"), ch = b.plan.find(c => c.id === "mbti")!;
    expect(ch).toBeTruthy();
    expect(ch.notes.join("\n")).toContain("계산한 유형");
    expect(ch.notes.join("\n")).toContain(COMPUTED_MBTI_NOTE);
    expect(b.m.judgements.flatMap(j => j.lenses.map(l => l.lens))).not.toContain("mbti");
    expect(b.m.judgements.length).toBe(11);
    expect(P(b).person.mbti).toBeNull();
  });
  it("계산한 유형 카드는 장면이 없어 MBTI 장 밖(컨설팅)으로 가지 않는다", () => {
    for (const s of ["comprehensive:P1nm", "career:P1nm", "love:P1nm"]) {
      const b = B(s), ids = new Set(b.m.cards.filter(c => c.lens === "mbti").map(c => c.id));
      expect(b.m.cards.filter(c => c.lens === "mbti").every(c => c.basis.computed === true && !Object.keys(c.scenes).length)).toBe(true);
      expect(b.plan.filter(c => c.id !== "mbti").flatMap(c => c.parts.filter(p => ids.has(p.card)).map(p => `${s} ${c.id} ${p.ref}`))).toEqual([]);
    }
  });
  it("결과지: MBTI 칸에 「입력 없음 · 내 답으로 계산한 유형 ENFP」, 글자 표 아래 공식 검사가 아니라는 줄", () => {
    const md = B("comprehensive:P1nm").sheet.join("\n");
    expect(md).toContain("| MBTI | 입력 없음 · 내 답으로 계산한 유형 ENFP |");
    expect(md).toContain("### MBTI (내 답으로 계산한 유형)");
    expect(md).toContain(COMPUTED_MBTI_NOTE);
    expect(B("comprehensive:P1").sheet.join("\n")).toContain("| MBTI | ENFP |");
  });
  it("검사: 계산한 유형을 MBTI 장에 쓴 원고는 「MBTI 없음」 · 다른 MBTI로 걸리지 않는다", () => {
    const b = B("comprehensive:P1nm"), ch = b.plan.find(c => c.id === "mbti")!, head = `## ${ch.n}. ${ch.title}`;
    const raw = mockManuscript(b.plan).replace(`${head}\n\n### 가짜 소제목\n가짜 문단 1이에요.`, `${head}\n\n### 가짜 소제목\n가짜 문단 1이에요. 당신의 답으로 계산한 유형은 ENFP예요.`);
    expect(raw).toContain("계산한 유형은 ENFP예요");
    expect(checkBook(raw, b.m, b.plan).flags).toEqual([]);
    // 시선 장 밖(측정 장)에서 유형을 말하면 전처럼 C3(다른 시선 말)로 잡힌다.
    const bad = mockManuscript(b.plan).replace("가짜 문단 1이에요.", "가짜 문단 1이에요. 당신의 답으로 계산한 유형은 ENFP예요.");
    expect(checkBook(bad, b.m, b.plan).byId.C3).toBe(1);
  });
  it("궁합에서 구매자 MBTI가 없으면(P1nm × P2): MBTI 장에서만 밝히고, 맞는 곳 장 · 점수 · 작가 입력 사람 칸에는 쓰지 않는다", () => {
    const b = B("compat-love:P1nm:P2:A"), byId = new Map(b.m.cards.map(c => [c.id, c]));
    const mb = b.plan.find(c => c.id === "mbti")!, cross = b.plan.find(c => c.id === "cross")!;
    expect(mb.notes[0]).toContain("MBTI를 입력하지 않아 ENFP은 측정 답으로 계산한 유형이다");
    expect(mb.parts.map(p => byId.get(p.card)!.where).join(" / ")).toContain("유나님 ENFP(스스로 한 답으로 계산한 유형) · 민재님 ISTJ");
    expect(cross.parts.map(p => byId.get(p.card)!.key).filter(x => x.startsWith("compat:mbti:"))).toEqual([]);
    expect(b.facts.join("\n")).toContain("MBTI를 다 알지 못해 MBTI 항목은 빼고");
    expect(P(b).person.mbti).toBeNull();
    expect(b.sheet.join("\n")).toContain("| MBTI | 입력 없음 · 내 답으로 계산한 유형 ENFP |");
  });
});

describe("답 8 — 작은 표기 둘", () => {
  it("① 친구가 1명이면 「친구 1명이 고른 단어」(낱말마다 「1명」 없음), 여러 명이면 그대로", () => {
    const few = B("comprehensive:P1few").m.cards.find(c => c.key === "words:friends")!;
    expect(few.name).toMatch(/^친구 1명이 고른 단어: 「[^」]+」( · 「[^」]+」)*$/);
    expect(B("comprehensive:P1").m.cards.find(c => c.key === "words:friends")!.name).toMatch(/^친구들이 고른 단어: 「[^」]+」 \d명/);
  });
  it("② 시간 모름: 결과지 대운은 연도만 + 표 아래 한 줄, 작가 입력은 연 · 달 범위(날짜 범위 없음)", () => {
    for (const s of ["comprehensive:P3", "major:P3", "annual:P3:2027", "love:P3"]) {
      const b = B(s), md = [...b.sheet, ...b.facts].join("\n");
      expect(b.sheet.join("\n"), s).toContain("壬辰 2023~2033(지금)");
      expect(md, s).toContain("태어난 시간을 몰라 대운이 바뀌는 달은 3~7월 사이로만 알 수 있어요.");
      expect(md, s).not.toMatch(/\d{4}\.\d{2}–\d{2}/);
      expect(b.input.user, s).not.toMatch(/\d+월 \d+일~\d+월 \d+일/);
    }
    expect(B("major:P3").facts.join("\n")).toContain("임진 2023~2033");
    expect(B("major:P3").input.user).toContain("2033년 3~7월 사이");
    expect(B("comprehensive:P1").sheet.join("\n")).not.toContain("태어난 시간을 몰라");
  });
});

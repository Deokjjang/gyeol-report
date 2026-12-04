// P-4b(P-4a 답 1장 1 · 2 · 2장 a~f · P4-design 3절 ①~⑤, 2026-12-04, 호출 0): 얇은 마음 장 카드 한도 · C39 소제목 · 열람 「균형」 · 상품 소개 ·
// 입력 칸(출생지 · 양음력 · 시진 · 측정 확인 · MBTI 없음) → json.paid → normalizePaidV1Input 맞물림 · v5 길 그대로.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const gate = vi.hoisted(() => ({ open: false, user: true as boolean, rows: [] as Record<string, unknown>[] }));
vi.mock("@/lib/paid/flags", async orig => ({ ...(await orig<typeof import("@/lib/paid/flags")>()), paidRoutesEnabled: () => gate.open }));
vi.mock("@/lib/account/supabase", async () => {
  const m = (await import("../../helpers/opsStoreStub")).memberAccountModule;
  return { createAccountPort: (r: unknown) => ({ ...m.createAccountPort(), currentUser: async () => (gate.user ? (await import("../../helpers/opsStoreStub")).TEST_MEMBER : null), r }) };
});
vi.mock("@/lib/ops/store", () => ({ createOpsStores: () => ({ db: fakeDb(gate.rows) }), OPS_RPC_TIMEOUT_MS: 10_000 }));
import { BLOCKING_IDS, checkBook } from "@/lib/paid/check";
import { CARD_CONSULT_MAX, CARD_CONSULT_MAX_THIN, cardConsultLimit, COMPREHENSIVE_SPEC, planPersonBook, type ChapterPlan } from "@/lib/paid/edit";
import { MID_TO_BALANCE as PROMPT_MAP, midToBalance as promptMid } from "@/lib/paid/prompt";
import { MID_TO_BALANCE, midToBalance } from "@/lib/paid/balance";
import { paidReaderDraft, paidReaderText } from "@/lib/paid/reader";
import { createPaidV1Snapshot, PAID_V1_DRAFT_VERSION, type PaidV1Draft } from "@/lib/paid/snapshot";
import { PAID_BOOK_FORMAT } from "@/lib/paid/book";
import { paidV1StoredDraft } from "@/lib/book/storedReport";
import TOC from "@/data/paid/intro-toc.json";
import { INTRO_LINES, INTRO_RELATION_LINE, introTocNote, PAID_INTRO_TIME_LINE, paidIntroView } from "@/lib/paid/intro";
import { INTRO_FACTORS } from "@/lib/paid/products/introToc";
import { buildProductBook, parseProductSpec, planOptionsOf } from "@/lib/paid/products/books";
import { CAREER_SPEC, LOVE_SPEC } from "@/lib/paid/products/person";
import { findPerson } from "@/lib/paid/people";
import { normalizePaidV1Input, paidPeopleOf, PAID_INPUT_MESSAGES } from "@/lib/paid/order/input";
import { preparePaidV1 } from "@/lib/paid/order/prepare";
import { decodePlace, encodePlace, KR_SIDOS, krPlacesOf, measureStateOf, paidClaimOf, paidMbtiNote, paidMeasureHref, paidPersonErrors, paidSlotChoices, paidSolarDate, PAID_ERRORS, PAID_SCREEN_COPY, type PlaceChoice } from "@/lib/paid/order/screen";
import { paidSlotOptions as slotsFromResolve, resolvePaidBirthTime } from "@/lib/paid/time/resolve";
import { paidSlotOptions } from "@/lib/paid/time/slots";
import { koreanLunarToSolar } from "@/lib/ziwei/lunar";
import { computedMbti } from "@/lib/paid/measure/mbti";
import { bookCheckoutSnapshot, bookInputPayload, emptyBookForm, restoreBookForm, type BookFormState } from "@/lib/book/form";
import { BOOKS, bookForProduct } from "@/lib/book/product";
import { createReportPersonInputPayload } from "@/lib/report-generation/reportInputPresentation";
import { runDevTossCheckout } from "@/components/payment/DevTossCheckoutLauncher";
import { Fields, MbtiInput } from "@/components/book/BookInput";
import { PaidIntro } from "@/components/book/PaidIntro";
import { PaidMeasureGate, PaidPersonFields } from "@/components/book/PaidFields";
import { GET as measureStatus } from "@/app/api/paid/measure-status/route";
import { GET as places } from "@/app/api/paid/places/route";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";
import { TEST_MEMBER } from "../../helpers/opsStoreStub";

const { version: kv, k } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const AS_OF = "2026-12-04", NOW = "2026-12-04T03:00:00.000Z", AT = new Date(NOW);
const cache = new Map<string, ReturnType<typeof buildProductBook>>();
const book = (spec: string) => { let b = cache.get(spec); if (!b) { b = buildProductBook(parseProductSpec(spec), AS_OF, kv, dims); cache.set(spec, b); } return b; };
const PEOPLE = ["P1", "P2", "P3", "P4", "P1nm", "P1u", "P1b", "P2b"];

/** mirror_snapshots 대역(측정 상태 조회 · 결제 준비가 읽는 두 꼴만). */
function fakeDb(rows: readonly Record<string, unknown>[]) {
  const q = (filters: [string, unknown][] = []) => {
    const hit = () => rows.filter(r => filters.every(([c, v]) => r[c] === v));
    const chain = { eq: (c: string, v: unknown) => q([...filters, [c, v]]), order: () => chain, limit: async (n: number) => ({ data: hit().slice(0, n), error: null }), maybeSingle: async () => ({ data: hit()[0] ?? null, error: null }) };
    return chain;
  };
  return { from: () => ({ select: () => q() }), rpc: async () => ({ data: null, error: null }) };
}
const SNAP_ID = "11111111-2222-4333-8444-555555555555";
const p1Snap = () => { const s = findPerson("P1")!.snapshot!; return { id: SNAP_ID, data: s.data }; };
const snapRow = (userId: string) => ({ id: SNAP_ID, user_id: userId, schema_version: p1Snap().data.schema, data: p1Snap().data });

describe("1 · 얇은 마음 장: 카드 한도 3곳(P-4a 답 1장 2)", () => {
  it("v16만 켠다 · 상수 · 셈 하나(cardConsultLimit)", () => {
    expect(planOptionsOf("v16")).toEqual({ soloDedupe: "lens", g1Relax: true, cardRelax: true });
    expect(planOptionsOf("v15")).toEqual({ soloDedupe: "7c" });
    expect([CARD_CONSULT_MAX, CARD_CONSULT_MAX_THIN]).toEqual([2, 3]);
    expect(cardConsultLimit([])).toBe(2);
    expect(cardConsultLimit([{}, { cardMax: 3 }])).toBe(3);
  });
  it("41권 중 G1만 푼 계획과 다른 장 = 종합 5권 마음 장 + 연애 P3 마음 장(빠졌던 장이 돌아옴) — 모두 cardMax 3 · 카드 2장 이상", () => {
    const SPECS: [string, typeof COMPREHENSIVE_SPEC][] = [["comprehensive", COMPREHENSIVE_SPEC], ["career", CAREER_SPEC], ["love", LOVE_SPEC]];
    const changed: string[] = [];
    for (const [kind, spec] of SPECS) for (const p of PEOPLE) {
      const b = book(`${kind}:${p}`), g1 = planPersonBook(b.m, dims, spec, { soloDedupe: "lens", g1Relax: true });
      const key = (c: ChapterPlan) => JSON.stringify({ ...c, n: 0, cardMax: undefined, notes: [] });
      const before = new Map(g1.map(c => [c.id, key(c)]));
      for (const c of b.plan) if (before.get(c.id) !== key(c)) changed.push(`${kind}:${p} ${c.id}`);
      for (const c of b.plan.filter(x => x.cardMax)) { expect(c.cardMax).toBe(3); expect(c.parts.length).toBeGreaterThanOrEqual(2); expect((g1.find(x => x.id === c.id)?.parts.length ?? 0) < 2).toBe(true); }
    }
    expect(changed.sort()).toEqual(["comprehensive:P1 consult-mind", "comprehensive:P1b consult-mind", "comprehensive:P1nm consult-mind", "comprehensive:P1u consult-mind", "comprehensive:P3 consult-mind", "love:P3 consult-mind"]);
    // P-4c(P-4b 답 1장 2): 푼 장은 2장까지만(앞 단계 s1 + 더한 카드 하나) — 자세한 표는 p4c 시험.
    expect(book("comprehensive:P1").plan.find(c => c.id === "consult-mind")!.parts.map(p => p.ref)).toEqual(["s1.mind", "m4.mind"]);
    // 궁합 · 세운 · 대운 계획은 카드 한도 풀기를 쓰지 않는다(planPersonBook 밖).
    for (const s of ["compat-love:P1:P2:A", "compat-parentChild:K1nm:P1:B", "annual:P2:2027", "major:P4"]) expect(book(s).plan.some(c => c.cardMax)).toBe(false);
  }, 600_000);
  it("카드 하나가 놓인 컨설팅 장 수 ≤ cardConsultLimit(그 장들) — 41권 사람 책 전부", () => {
    for (const kind of ["comprehensive", "career", "love"]) for (const p of PEOPLE) {
      const plan = book(`${kind}:${p}`).plan, consult = plan.filter(c => c.id.startsWith("consult-"));
      const at = new Map<string, ChapterPlan[]>();
      for (const c of consult) for (const part of c.parts) at.set(part.card, [...(at.get(part.card) ?? []), c]);
      for (const [card, chs] of at) expect(chs.length, `${kind}:${p} ${card}`).toBeLessThanOrEqual(cardConsultLimit(chs));
    }
  }, 600_000);
  it("계획과 검사가 같은 셈: 푼 장(cardMax)을 지나는 카드만 컨설팅 3곳 · 책 4곳까지(C11)", () => {
    const b = book("comprehensive:P1"), raw = mockManuscript(b.plan);
    const cardC11 = (plan: readonly ChapterPlan[]) => checkBook(raw, b.m, plan).flags.filter(f => f.id === "C11" && /^카드 /.test(f.detail ?? "")).map(f => f.detail);
    expect(cardC11(b.plan)).toEqual([]);
    const strict = b.plan.map(c => ({ ...c, cardMax: undefined }));
    const flagged = cardC11(strict);
    expect(flagged.length).toBeGreaterThan(0);
    expect(flagged.every(d => /^카드 [a-z0-9]+ (컨설팅 3곳|책 4곳)$/.test(d ?? ""))).toBe(true);
  }, 120_000);
});

describe("2 · C39 소제목(P-4a 답 2장 a)", () => {
  it("소제목의 측정 「가운데」는 후보 · 여럿 중 뜻은 아님 · 차단 아님", () => {
    const b = book("career:P1"), raw0 = mockManuscript(b.plan);
    const raw = raw0.replace("## 2. ", "## 2. ").replace(/(## 2\. [^\n]*\n\n)### 가짜 소제목/, "$1### 사교 53% 가운데에 선 당신").replace(/(## 3\. [^\n]*\n\n)### 가짜 소제목/, "$1### 셋 가운데 하나만 고른다면");
    const c39 = checkBook(raw, b.m, b.plan).flags.filter(f => f.id === "C39");
    expect(c39.map(f => [f.chapter, f.detail])).toEqual([[2, expect.stringContaining("소제목 측정 「가운데」")]]);
    expect(BLOCKING_IDS).not.toContain("C39");
  }, 120_000);
});

describe("3 · 열람 경계 「균형」(P-4a 답 2장 b)", () => {
  const draft: PaidV1Draft = { version: PAID_V1_DRAFT_VERSION, productType: "saju_mbti_full", productVersion: "paid-v1", title: "나라는 사람", callName: "유나",
    sheet: ["사교 53%(가운데)", "지도: 가운데"], facts: ["공감 (둘 다 가운데)", "측정 가운데 — 41~59"], chapters: [{ n: 1, id: "summary", title: "한눈에 보는 나", text: "셋 가운데(친구 · 가족 · 동료) 하나를 고르면 돼요." }] };
  const snap = () => createPaidV1Snapshot({ reportId: "report_p4btest000000001", createdAtIso: NOW, draft, evidence: { format: PAID_BOOK_FORMAT, productType: "saju_mbti_full", reportId: "report_p4btest000000001", generatedAt: NOW } });
  it("결과지 · 사실 줄은 「균형」, 장 본문(작가 글)은 그대로, 저장본은 안 바뀐다", () => {
    const s = snap(), before = JSON.stringify(s), read = paidV1StoredDraft(s)!;
    expect(read.sheet).toEqual(["사교 53%(균형)", "지도: 균형"]);
    expect(read.facts).toEqual(["공감 (둘 다 균형)", "측정 균형 — 41~59"]);
    expect(read.chapters[0].text).toBe(draft.chapters[0].text);
    expect(JSON.stringify(s)).toBe(before);
    expect(paidReaderDraft(draft)).toEqual(read);
    expect(paidReaderText("53%(가운데)")).toBe("53%(균형)");
  });
  it("고침표는 한 곳(balance.ts) — 작가 입력(prompt.ts)과 열람이 같은 표 · 같은 함수", () => {
    expect(PROMPT_MAP).toBe(MID_TO_BALANCE);
    expect(promptMid).toBe(midToBalance);
    expect(readFileSync("src/lib/paid/balance.ts", "utf8")).not.toMatch(/^import /m);
  });
});

describe("4 · 상품 소개(P-4a 답 1장 1 · 2장 c · d · e)", () => {
  it("한 줄 6개 · 시간 줄 = 설계 · 검수 창 글 그대로", () => {
    expect(INTRO_LINES).toEqual({
      saju_mbti_full: "여러 시선이 같이 가리키는 나와 다르게 보는 나를 읽고, 일 · 돈 · 사랑 · 관계 · 마음에서 쓰는 법까지 담았어요.",
      career_money_study: "나에게 맞는 일 · 역할 · 돈 버는 방식을 여러 시선으로 읽고, 일터에서 바로 쓰는 법까지 담았어요.",
      love_marriage_child: "내가 끌리는 사람과 사랑하는 방식을 읽고, 끌림부터 함께 살기 · 아이까지 이어서 담았어요.",
      saju_mbti_compatibility: "두 사람이 어디서 잘 맞고 어디서 부딪히는지 읽고, 그 관계의 장면마다 맞추는 법을 담았어요.",
      major_fortune: "지금 10년과 다음 10년의 큰 흐름, 그 사이 해마다의 변화를 읽고 10년 계획으로 정리했어요.",
      annual_fortune: "{year}년 한 해를 달마다 나눠 읽고, 달마다 해 볼 일 하나씩 담았어요.",
    });
    expect(PAID_INTRO_TIME_LINE).toBe("책은 보통 8~11분 걸려요 · 30분 안에 못 드리면 결제는 자동으로 취소돼요");
    expect(paidIntroView("annual_fortune", 2027)!.line).toBe("2027년 한 해를 달마다 나눠 읽고, 달마다 해 볼 일 하나씩 담았어요.");
  });
  it("목차 안내 줄 = 계획에서 뽑은 까닭만(intro-toc.json varies — p4a 시험이 paidIntroToc와 맞댄다)", () => {
    const varies = Object.fromEntries(Object.entries(TOC.products).map(([p, v]) => [p, v.varies]));
    expect(varies).toEqual({ saju_mbti_full: ["time"], career_money_study: ["time"], love_marriage_child: ["time"], saju_mbti_compatibility: ["time", "relation", "partnerMeasure", "pair"], annual_fortune: [], major_fortune: ["time"] });
    for (const v of Object.values(varies)) for (const f of v) expect(INTRO_FACTORS).toContain(f);
    expect(paidIntroView("saju_mbti_full", 2027)).toMatchObject({ tocLabel: "대표 목차", tocNote: "대표 목차예요. 태어난 시간에 따라 장이 조금 달라져요.", relationLine: null });
    expect(paidIntroView("major_fortune", 2027)!.tocNote).toBe("대표 목차예요. 태어난 시간에 따라 장이 조금 달라져요.");
    expect(paidIntroView("saju_mbti_compatibility", 2027)).toMatchObject({ tocLabel: "대표 목차(연인 예)", relationLine: INTRO_RELATION_LINE, tocNote: "대표 목차예요. 태어난 시간, 상대도 측정했는지, 두 사람 결과에 따라 장이 조금 달라져요." }); // P-4c(P-4b 답 1장 7)
    expect(INTRO_RELATION_LINE).toBe("관계를 고르면 그 관계의 장면으로 바뀌어요.");
    // 세운: 시간 · 친구 답 · MBTI · 사람이 달라도 장이 같다 → 머리 「목차」, 안내 줄 없음.
    expect(paidIntroView("annual_fortune", 2027)).toMatchObject({ tocLabel: "목차", tocNote: null, relationLine: null });
    expect(introTocNote([])).toBeNull();
    expect(introTocNote(["relation"])).toBeNull();
  });
  it("세운은 정말 시간 모름에도 장이 같다 · 종합은 자미 장이 빠진다(계획으로 맞댐)", () => {
    const t0 = (id: string) => ({ ...findPerson(id)!, id: `${id}t0`, birth: { ...findPerson(id)!.birth, time: null } });
    const find = (id: string) => (id.endsWith("t0") ? t0(id.slice(0, -2)) : findPerson(id));
    const titles = (s: string) => buildProductBook(parseProductSpec(s, find), AS_OF, kv, dims, find).plan.map(c => c.title);
    expect(titles("annual:P2t0:2027")).toEqual(titles("annual:P2:2027"));
    expect(titles("comprehensive:P1t0")).toEqual(titles("comprehensive:P1").filter(t => t !== "자미두수로 본 나"));
  }, 300_000);
  it("화면 위계: 소개의 큰 제목은 상품 이름(h1), 「이 책의 주인공」은 입력 칸 바로 위(h2) · 쪽 수는 그대로", () => {
    const html = renderToStaticMarkup(createElement(PaidIntro, { productKey: "saju_mbti_compatibility", title: "우리라는 사이", year: 2027 }));
    expect(html).toMatch(/^<section[^>]*data-paid-intro="saju_mbti_compatibility"[^>]*><h1[^>]*>우리라는 사이<\/h1>/);
    expect(html).toContain("대표 목차(연인 예)</h2>");
    expect(html).toContain(INTRO_RELATION_LINE);
    expect(html).toContain("30분 안에 못 드리면 결제는 자동으로 취소돼요");
    const annual = renderToStaticMarkup(createElement(PaidIntro, { productKey: "annual_fortune", title: "나의 2027", year: 2027 }));
    expect(annual).toContain(">목차</h2>");
    expect(annual).not.toContain("data-paid-intro-note");
    const src = readFileSync("src/components/book/BookInput.tsx", "utf8");
    expect(src).toContain("{paidBook && step === 0 ? <PaidIntro");
    // P-4c(P-4b 답 1장 6): 궁합은 관계 고르기 뒤, 사람 칸 바로 위.
    expect(src).toContain("{step === 0 ? <>{pair ? <label>관계 유형");
    expect(src).toContain("</label> : null}{paidBook ? <PaidSubjectHeading /> : null}{paidBook ? <PaidPersonFields");
    expect(src).toContain('<p className={s.eyebrow}>{title} / {String(step + 1).padStart(2, "0")}</p>{paidBook && step === 0');
    expect(readFileSync("src/components/book/PaidIntro.tsx", "utf8")).toContain('<h2 className={p.subject}>이 책의 주인공</h2>');
  });
});

// ── 5 · 입력 → json.paid → normalizePaidV1Input ─────────────────────────
const TOKYO: PlaceChoice = { kind: "abroad", id: 1850147, lon: 139.6917, zone: "Asia/Tokyo", country: "JP", name: "도쿄" };
const PLACES: readonly (readonly [string, PlaceChoice])[] = [["국내(서울)", { kind: "kr", code: "11" }], ["해외(도쿄)", TOKYO], ["모름", { kind: "unknown" }]];
const TIMES = [["정확", { paidBirthTimeMode: "exact", birthTime: "08:20", timeBranch: "", birthTimeUnknown: false }], ["대략(진시)", { paidBirthTimeMode: "approximate", birthTime: "", timeBranch: "JINSI", birthTimeUnknown: false }], ["모름", { paidBirthTimeMode: "unknown", birthTime: "", timeBranch: "", birthTimeUnknown: true }]] as const;
const CALS = [["양력", "solar"], ["음력", "lunar"], ["윤달", "leap"]] as const;
const MBTIS = [["있음", "INFP"], ["없음", ""]] as const;
// 1990년 음력 5월은 윤달이 있다(윤5월) — 세 달력 모두 있는 날짜. 만 36세.
const DATE = "1990-05-10";
const FULL = BOOKS.find(b => b.productKey === "saju_mbti_full")!, COMPAT = BOOKS.find(b => b.productKey === "saju_mbti_compatibility")!;
const CONFIRM = { inputAccuracy: true, digitalReportStart: true, refundRestriction: true, policyAgreement: true, age14OrOlder: true, minorLegalRepresentative: false };
async function sent(state: BookFormState, bk: (typeof BOOKS)[number], paid: unknown): Promise<Record<string, unknown>> {
  let body: Record<string, unknown> = {};
  const payload = bookInputPayload(bk, state);
  const r = await runDevTossCheckout(bookCheckoutSnapshot(payload), CONFIRM, {
    fetch: async (_path, init) => { body = JSON.parse(String(init.body)); return { ok: false, json: async () => ({ ok: false }) }; },
    loadTossPayments: async () => { throw new Error("토스를 부르면 안 된다"); }, launchTossCheckout: async () => { throw new Error("토스를 부르면 안 된다"); },
  }, { productType: bk.productKey as never, easyPay: "TOSSPAY", ...(paid ? { paid } : {}) });
  expect(r.ok).toBe(false);
  return body;
}
const personState = (place: PlaceChoice, time: (typeof TIMES)[number][1], cal: string, mbti: string): BookFormState => {
  const f = emptyBookForm(2027);
  return { ...f, person: { ...f.person, name: "유나", birthDate: DATE, gender: "FEMALE", mbtiType: mbti, birthPlace: encodePlace(place), calendar: cal, ...time } };
};

describe("5 · 입력 → json.paid → normalizePaidV1Input(P4-design 3절 · 맞물림 시험)", () => {
  it("국내 · 해외 · 모름 × 정확 · 대략 · 모름 × 양력 · 음력 · 윤달 × MBTI 있음 · 없음(54) — 보낸 값 그대로 받는다", async () => {
    const rows: string[] = [];
    for (const [pl, place] of PLACES) for (const [tl, time] of TIMES) for (const [cl, cal] of CALS) for (const [ml, mbti] of MBTIS) {
      const label = `${pl} · ${tl} · ${cl} · MBTI ${ml}`, state = personState(place, time, cal, mbti);
      expect(paidPersonErrors(state.person, NOW), label).toEqual({});
      const claim = paidClaimOf(state, false, { adult19: true })!;
      const body = await sent(state, FULL, claim);
      expect(body.paid, label).toEqual(claim);
      const payload = (body.inputSnapshot as { reportInputPayload: Parameters<typeof normalizePaidV1Input>[0]["payload"] }).reportInputPayload;
      const r = await normalizePaidV1Input({ claim: body.paid, payload, buyerId: TEST_MEMBER.id, measure: { snapshotId: SNAP_ID, schema: 2 }, at: AT });
      if (!r.ok) throw new Error(`${label}: ${r.code}`);
      const v = r.value;
      expect(v.places.A.kind, label).toBe(place.kind);
      if (place.kind === "kr") expect(v.places.A).toMatchObject({ code: "11", name: "서울특별시" });
      if (place.kind === "abroad") expect(v.places.A).toMatchObject({ id: 1850147, zone: "Asia/Tokyo" });
      expect(v.calendars.A, label).toEqual(cal === "solar" ? { calendar: "solar" } : { calendar: "lunar", leapMonth: cal === "leap" });
      expect(v.mbtiSource, label).toBe(mbti ? "input" : "computed");
      expect(v.receiver).toBe("A");
      // 워커가 읽는 사람(paidPeopleOf) → 엔진(resolvePaidBirthTime)까지.
      const person = paidPeopleOf(payload, v, { self: p1Snap() as never }).people[0];
      expect(person.birth, label).toMatchObject({ date: DATE, calendar: cal === "solar" ? "solar" : "lunar", time: time.paidBirthTimeMode === "exact" ? "08:20" : null });
      if (cal !== "solar") expect(person.birth.leapMonth).toBe(cal === "leap");
      if (time.paidBirthTimeMode === "approximate") expect(person.birth.slot).toBe("JINSI");
      expect(person.mbti ?? null).toBe(mbti || null);
      const t = resolvePaidBirthTime(person.birth);
      expect(t.solarDate, label).toBe(paidSolarDate(DATE, cal));
      expect(t.precision).toBe(time.paidBirthTimeMode);
      rows.push(label);
    }
    expect(rows).toHaveLength(54);
  }, 300_000);
  it("궁합: A · B 출생지 · 달력이 따로 간다 · 받는 사람 A(관계 화면 P-4f 전)", async () => {
    const f = emptyBookForm(2027), A = personState({ kind: "kr", code: "21" }, TIMES[0][1], "solar", "ENTJ").person;
    const state: BookFormState = { ...f, category: "friendship", person: A, personB: { ...f.personB, name: "민재", birthDate: "1992-11-02", gender: "MALE", mbtiType: "", birthPlace: encodePlace({ kind: "unknown" }), calendar: "lunar", ...TIMES[1][1] } };
    expect(paidPersonErrors(state.personB, NOW)).toEqual({});
    const claim = paidClaimOf(state, true, { adult19: true })!;
    expect(claim).toEqual({ places: { A: { kind: "kr", code: "21" }, B: { kind: "unknown" } }, calendars: { A: { calendar: "solar" }, B: { calendar: "lunar", leapMonth: false } }, receiver: "A", adult19: true });
    const body = await sent(state, COMPAT, claim);
    const r = await normalizePaidV1Input({ claim: body.paid, payload: (body.inputSnapshot as never as { reportInputPayload: never }).reportInputPayload, buyerId: TEST_MEMBER.id, measure: { snapshotId: SNAP_ID, schema: 2 }, at: AT });
    expect(r.ok && r.value.places).toMatchObject({ A: { kind: "kr", code: "21", name: "부산광역시" }, B: { kind: "unknown" } });
    expect(r.ok && r.value.calendars).toEqual({ A: { calendar: "solar" }, B: { calendar: "lunar", leapMonth: false } });
  });
  it("주문서 「만 19세 이상입니다」 칸을 체크하지 않으면(adult19:false) 서버가 확인 칸을 요구한다(P-4c부터 칸 값을 싣는다)", async () => {
    const state = personState(PLACES[0][1], TIMES[0][1], "solar", "INFP"), claim = paidClaimOf(state, false, { adult19: false })!;
    const body = await sent(state, FULL, claim);
    const r = await normalizePaidV1Input({ claim: body.paid, payload: (body.inputSnapshot as never as { reportInputPayload: never }).reportInputPayload, buyerId: TEST_MEMBER.id, measure: { snapshotId: SNAP_ID, schema: 2 }, at: AT });
    expect(r).toMatchObject({ ok: false, code: "PAID_ADULT_CONFIRM_REQUIRED" });
    expect(readFileSync("src/components/book/BookCheckout.tsx", "utf8")).toContain("paid: { ...paid.claim, adult19 }");
  });
  it("화면 검사 = 서버 기준: 출생지 없음 · 연도 1930~2050 밖 · 없는 음력(윤달) · 성별 없음", () => {
    const ok = personState(PLACES[0][1], TIMES[0][1], "solar", "").person;
    expect(paidPersonErrors({ ...ok, birthPlace: "" }, NOW)).toEqual({ birthPlace: PAID_ERRORS.birthPlace });
    expect(paidPersonErrors({ ...ok, birthDate: "1929-12-31" }, NOW)).toEqual({ birthDate: PAID_ERRORS.year });
    expect(paidPersonErrors({ ...ok, birthDate: "1991-05-10", calendar: "leap" }, NOW)).toEqual({ birthDate: PAID_ERRORS.lunar }); // P-4c: 생년월일 칸 아래
    expect(paidPersonErrors({ ...ok, gender: "" }, NOW)).toEqual({ gender: PAID_ERRORS.gender });
    expect(PAID_ERRORS.year).toBe(PAID_INPUT_MESSAGES.PAID_YEAR_OUT_OF_RANGE);
    // 같은 날짜 · 같은 라이브러리(KASI 한국 음력) — 엔진의 변환과 같다.
    for (const [d, leap] of [["1990-05-10", false], ["1990-05-10", true], ["2001-04-20", true], ["1964-12-30", false]] as const) expect(paidSolarDate(d, leap ? "leap" : "lunar")).toBe(koreanLunarToSolar({ year: Number(d.slice(0, 4)), month: Number(d.slice(5, 7)), day: Number(d.slice(8)), leap }));
  });
  it("출생지 칸 값 ↔ 고름(국내 167곳 · 해외 · 모름), 시 · 도는 표 차례", () => {
    for (const c of [...PLACES.map(x => x[1]), { kind: "kr", code: "31190" } as PlaceChoice]) expect(decodePlace(encodePlace(c))).toEqual(c);
    expect(decodePlace("kr|99")).toBeNull();
    expect(decodePlace("abroad|x|1|Z|C|n")).toBeNull();
    expect(KR_SIDOS.slice(0, 2)).toEqual(["서울", "부산"]);
    expect(KR_SIDOS.reduce((a, s) => a + krPlacesOf(s).length, 0)).toBe(167);
  });
});

describe("6 · 시진 12칸: 출생지마다 표시가 다르다(P4-design 3절 ③)", () => {
  it("서울 · 부산 · 해외(도쿄 · 엘에이) · 모름 — 값은 같은 12시진, 시각 표시만 다르다", () => {
    const at = (place: PlaceChoice | "") => paidSlotChoices({ birthDate: DATE, calendar: "solar", birthPlace: place ? encodePlace(place) : "" }, NOW);
    const seoul = at({ kind: "kr", code: "11" }), busan = at({ kind: "kr", code: "21" }), tokyo = at(TOKYO), unknown = at({ kind: "unknown" }), none = at("");
    const la = at({ kind: "abroad", id: 5368361, lon: -118.2437, zone: "America/Los_Angeles", country: "US", name: "엘에이" });
    for (const xs of [seoul, busan, tokyo, la, unknown]) { expect(xs).toHaveLength(12); expect(xs.map(x => x.value)).toEqual(seoul.map(x => x.value)); }
    const labels = [seoul, busan, tokyo, la, unknown].map(xs => xs.map(x => x.labelKo).join(" | "));
    expect(new Set(labels).size).toBe(5);
    expect(none).toEqual(unknown);
    expect(seoul[0].labelKo).toBe("자시 전날 23:33~당일 01:32");
    expect(busan[0].labelKo).toBe("자시 전날 23:24~당일 01:23");
    expect([tokyo[0].labelKo, la[0].labelKo, unknown[0].labelKo]).toEqual(["자시 전날 22:42~당일 00:41", "자시 전날 23:53~당일 01:52", "자시 전날 23:30~당일 01:29"]);
    // 음력이면 양력으로 바꾼 날로 센다.
    expect(paidSlotChoices({ birthDate: DATE, calendar: "lunar", birthPlace: "kr|11" }, NOW)).toEqual(paidSlotOptions(paidSolarDate(DATE, "lunar")!, { kind: "kr", code: "11", sido: "서울", name: "서울특별시", lon: 126.9784, lat: 37.566 }).map(o => ({ value: o.slot, labelKo: o.labelKo })));
    expect(slotsFromResolve).toBe(paidSlotOptions);
  });
  it("입력 칸: paid면 양음력 · 태어난 곳 칸, 대략 시각 12칸은 출생지 표시 · v5는 그대로", () => {
    const p = { ...personState({ kind: "kr", code: "21" }, TIMES[1][1], "solar", "").person };
    // P-4c: paid 칸은 PaidPersonFields(v5 Fields는 master 그대로).
    const paid = renderToStaticMarkup(createElement(PaidPersonFields, { person: p, change: () => undefined, prefix: "a", role: "나", self: true, errors: {}, now: NOW }));
    expect(paid).toContain("data-paid-calendar");
    expect(paid).toContain('data-paid-place="kr"');
    expect(paid).toContain("음력 윤달");
    expect(paid).toContain("자시 전날 23:24~당일 01:23");
    expect(paid).toContain(PAID_SCREEN_COPY.slotHint);
    const v5 = renderToStaticMarkup(createElement(Fields, { person: p, change: () => undefined, prefix: "a", role: "주인공", errors: {}, now: NOW, requiredGender: false }));
    expect(v5).not.toMatch(/data-paid-|양력|태어난 곳/);
    const unknown = renderToStaticMarkup(createElement(PaidPersonFields, { person: { ...p, birthPlace: "unknown" }, change: () => undefined, prefix: "a", role: "나", errors: {}, now: NOW }));
    expect(unknown).toContain(PAID_SCREEN_COPY.placeUnknown);
  });
});

describe("7 · 측정 확인 · MBTI 없음 줄(P4-design 3절 ① · ⑤)", () => {
  beforeEach(() => { gate.open = false; gate.user = true; gate.rows = []; });
  it("측정 없음은 결제 전에 막힌다: 화면(안내 카드) · 입력 검사 · 결제 준비", async () => {
    expect(measureStateOf({ ok: true, login: true, measured: false })).toEqual({ state: "none" });
    const src = readFileSync("src/components/book/BookInput.tsx", "utf8");
    expect(src).toContain('measureGate = paidBook && measure.state === "none"');
    expect(src).toContain("measureGate || (paidBook && measure.state === \"loading\") ? <>");
    expect(src.indexOf("measureGate || (paidBook")).toBeLessThan(src.indexOf(": receipt ? <BookCheckout"));
    const html = renderToStaticMarkup(createElement(PaidMeasureGate, { productSlug: "saju-mbti-full" }));
    expect(html).toContain(PAID_SCREEN_COPY.measureBody);
    expect(html).toContain('href="/start?next=%2Freport%2Fnew%3Fproduct%3Dsaju-mbti-full"');
    const state = personState(PLACES[0][1], TIMES[0][1], "solar", "INFP"), claim = paidClaimOf(state, false, { adult19: true });
    expect(await normalizePaidV1Input({ claim, payload: bookInputPayload(FULL, state), buyerId: TEST_MEMBER.id, measure: null, at: AT })).toMatchObject({ ok: false, code: "PAID_MEASURE_REQUIRED" });
    expect(await preparePaidV1({ claim, payload: bookInputPayload(FULL, state), buyerId: TEST_MEMBER.id, at: AT, db: fakeDb([]) as never })).toMatchObject({ ok: false, code: "PAID_MEASURE_REQUIRED", status: 400 });
  });
  it("측정 다녀오기: next 칸(무료 R6 — 여기서는 대역)이 이 상품 입력으로 돌려보낸다", () => {
    // 무료 쪽 next 대역: 같은 사이트의 /report/new?product=<상품> 만 받는다(그 밖은 무료 시작 화면에 남는다).
    const freeNext = (href: string): string | null => { const n = new URL(href, "https://gyeol.test").searchParams.get("next"); return n && /^\/report\/new\?product=[a-z-]+$/.test(n) ? n : null; };
    for (const b of BOOKS) {
      const back = freeNext(paidMeasureHref(b.slug));
      expect(back).toBe(`/report/new?product=${b.slug}`);
      expect(bookForProduct(new URL(back!, "https://gyeol.test").searchParams.get("product")!)?.productKey).toBe(b.productKey);
    }
    expect(paidMeasureHref("compatibility", "/")).toBe("/?next=%2Freport%2Fnew%3Fproduct%3Dcompatibility");
    expect(freeNext("/start?next=https%3A%2F%2Fevil.test")).toBeNull();
  });
  it("측정 상태 조회: 닫히면 404 · 비로그인 · 측정 없음 · 있음(schema · 계산 유형)", async () => {
    const get = async () => { const r = await measureStatus(new Request("https://gyeol.test/api/paid/measure-status")); return { status: r.status, body: await r.json() }; };
    expect(await get()).toMatchObject({ status: 404 });
    gate.open = true; gate.user = false;
    expect(await get()).toEqual({ status: 200, body: { ok: true, login: false } });
    gate.user = true;
    expect(await get()).toEqual({ status: 200, body: { ok: true, login: true, measured: false } });
    gate.rows = [snapRow(TEST_MEMBER.id)];
    const mbti = computedMbti(p1Snap() as never);
    expect(mbti).toMatch(/^[EI][NS][TF][JP]$/);
    expect(await get()).toEqual({ status: 200, body: { ok: true, login: true, measured: true, schema: p1Snap().data.schema, mbti } });
    gate.rows = [snapRow("someone-else")];
    expect((await get()).body).toEqual({ ok: true, login: true, measured: false });
  });
  it("해외 도시 찾기: 닫히면 404 · 한글 · 영문 · 최대 10곳 · id · 경도 · 시간대만", async () => {
    const get = async (q: string) => { const r = await places(new Request(`https://gyeol.test/api/paid/places?q=${encodeURIComponent(q)}`)); return { status: r.status, body: await r.json() }; };
    expect((await get("도쿄")).status).toBe(404);
    gate.open = true;
    expect((await get("도쿄")).body.places[0]).toEqual({ id: 1850147, name: "도쿄", country: "JP", lon: 139.6917, zone: "Asia/Tokyo" });
    expect((await get("Los Angeles")).body.places[0].id).toBe(5368361);
    expect((await get("상")).body.places.length).toBeLessThanOrEqual(10);
    expect((await get("")).body).toEqual({ ok: true, places: [] });
  });
  it("MBTI 「모름」 아래 한 줄: 계산 유형을 넣는다 · 받는 사람(A)만", () => {
    expect(paidMbtiNote("INFP")).toBe("모르면 내 답으로 계산한 유형(INFP)을 쓰고, 책에 그렇게 적어요.");
    expect(paidMbtiNote(null)).toBe("모르면 내 답으로 계산한 유형을 쓰고, 책에 그렇게 적어요.");
    const p = personState(PLACES[0][1], TIMES[0][1], "solar", "").person;
    const html = renderToStaticMarkup(createElement(MbtiInput, { person: p, change: () => undefined, role: "", note: paidMbtiNote("ENFJ") }));
    expect(html).toContain("data-paid-mbti-note");
    expect(html).toContain("(ENFJ)");
    expect(renderToStaticMarkup(createElement(MbtiInput, { person: p, change: () => undefined, role: "" }))).not.toContain("data-paid-mbti-note");
    const src = readFileSync("src/components/book/BookInput.tsx", "utf8");
    expect(src).toContain('note={paidBook && !state.person.mbtiType ? paidMbtiNote(measure.state === "ready" ? measure.mbti : null) : null}');
    expect(src).toContain('<MbtiInput person={state.personB} change={p => update({ ...state, personB: p })} role={paidBook ? "상대" : roles.personB} />'); // P-4c: 궁합 B는 「상대」
  });
});

describe("8 · v5 입력 · 결제 길은 그대로", () => {
  it("paid를 넘기지 않으면 결제 준비 몸통에 paid 칸이 없다(지금과 같은 열쇠)", async () => {
    const f = emptyBookForm(2027), state: BookFormState = { ...f, person: { ...f.person, name: "유나", birthDate: DATE, gender: "FEMALE", birthTime: "08:20" } };
    const body = await sent(state, FULL, undefined);
    expect(Object.keys(body).sort()).toEqual(["consent", "inputSnapshot", "productType", "provider"]);
  });
  it("v5 입력 묶음은 출생지 · 달력 칸을 싣지 않는다 · 초안 복원은 새 칸을 받되 옛 초안도 그대로 읽는다", () => {
    const f = emptyBookForm(2027);
    expect(f.person).toMatchObject({ birthPlace: "", calendar: "solar" });
    const state: BookFormState = { ...f, person: { ...f.person, name: "유나", birthDate: DATE, gender: "FEMALE", birthTime: "08:20", birthPlace: "kr|11", calendar: "lunar" } };
    const payload = bookInputPayload(FULL, state) as { person: Record<string, unknown> };
    expect(Object.keys(payload.person).sort()).toEqual(Object.keys(createReportPersonInputPayload(f.person)).sort());
    expect(JSON.stringify(payload)).not.toMatch(/birthPlace|"calendar"/);
    expect(restoreBookForm({ version: 1, state }, 2027)!.person).toMatchObject({ birthPlace: "kr|11", calendar: "lunar" });
    const old = { version: 1, state: { person: { name: "유나", birthDate: DATE }, personB: {}, category: "love" } };
    expect(restoreBookForm(old, 2027)!.person).toMatchObject({ name: "유나", birthPlace: "", calendar: "solar" });
  });
  it("운영 경로는 paid 칸을 켜지 않는다(PAID_V1_PRODUCTS 빈 배열 → paidBook false)", () => {
    const src = readFileSync("src/components/book/BookInput.tsx", "utf8");
    expect(src).toContain("paidBook={paidProducts.includes(book.productKey)}");
    expect(src).toContain('prefix="a" role={pair ? roles.personA : "주인공"} errors={errors} now={now} requiredGender={requiredGender} />'); // P-4c: v5 Fields 부름은 master 그대로
    expect(src).toContain("usePaidMeasure(paidBook && ready, internal)");
    expect(src).toContain("{...(paidBook ? { paid: paidCheckoutOf(state, pair, now) ?? undefined } : {})}");
  });
});

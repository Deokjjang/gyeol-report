// P3-2: 주문 입력(normalizePaidV1Input · readPaidV1Input · paidPeopleOf) · 측정 읽기(loadMeasureSnapshot · latestMeasureSnapshot) · 만 19세. 호출 0.
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { loadKnowledge } from "@/lib/brief/knowledge";
import { writerKnowledge } from "@/lib/writer/publish";
import { isPaidV1Product, PAID_V1_PRODUCTS } from "@/lib/paid/flags";
import { latestMeasureSnapshot, loadMeasureSnapshot } from "@/lib/paid/measure/store";
import { normalizePaidV1Input, paidPeopleOf, readPaidV1Input, type PaidV1Input } from "@/lib/paid/order/input";
import { findPerson } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import type { ReportInputPayload } from "@/lib/report-generation/reportInputTypes";

const AT = new Date("2026-12-04T03:00:00.000Z"), ASOF = "2026-12-04";
const kv = writerKnowledge().version, k = loadKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const P1 = findPerson("P1")!, K1nm = findPerson("K1nm")!;
const yuna = { name: "유나", birthDate: "1999-03-14", birthTime: "08:20", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ENFP" } as const;
const mikyung = { name: "미경", birthDate: "1972-06-18", birthTime: "10:30", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ESFJ" } as const;
const ctx = { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] };
const single = (person: object = yuna, productKey = "saju_mbti_full", productSlug = "saju-mbti-full", productOptions: object = {}) => ({ productKey, productSlug, person, userContext: ctx, productOptions }) as unknown as ReportInputPayload;
const compat = (A: object, B: object, relationshipType = "parentChild") => ({ productKey: "saju_mbti_compatibility", productSlug: "compatibility", relationshipType, personA: A, personB: B }) as unknown as ReportInputPayload;
const SEOUL = { kind: "kr", code: "11" }, claim = (x: object = {}) => ({ places: { A: SEOUL }, calendars: { A: { calendar: "solar" } }, adult19: true, ...x });
const measure = { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 2 };
const norm = (payload: ReportInputPayload, c: unknown = claim(), extra: Partial<Parameters<typeof normalizePaidV1Input>[0]> = {}) => normalizePaidV1Input({ claim: c, payload, buyerId: "u1", measure, at: AT, ...extra });

describe("P3-2 판매 스위치", () => {
  it("PAID_V1_PRODUCTS는 빈 배열(코드 상수) — 어떤 상품도 paid 주문이 아니다", () => {
    expect(PAID_V1_PRODUCTS).toEqual([]);
    for (const p of ["saju_mbti_full", "career_money_study", "love_marriage_child", "saju_mbti_compatibility", "major_fortune", "annual_fortune"]) expect(isPaidV1Product(p)).toBe(false);
    expect(isPaidV1Product("saju_mbti_full", ["saju_mbti_full"])).toBe(true);
  });
});

describe("P3-2 normalizePaidV1Input", () => {
  it("정상: 출생지는 표 값(좌표 · 시간대 서버가 채움) · MBTI 출처 · 만 19세 기록", async () => {
    const r = await norm(single());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toMatchObject({ v: 1, buyerId: "u1", measure, receiver: "A", places: { A: { kind: "kr", code: "11", name: "서울특별시", lat: 37.566, lon: 126.9784 } }, calendars: { A: { calendar: "solar" } }, mbtiSource: "input", adult19: { version: "paid-adult19-v1", at: AT.toISOString() } });
    expect(r.value.partner).toBeUndefined();
    const la = await norm(single(), claim({ places: { A: { kind: "abroad", id: 5368361, lat: 1, lon: 2 } } }));
    expect(la.ok && la.value.places.A).toEqual({ kind: "abroad", id: 5368361, country: "US", name: "엘에이", lat: 34.0522, lon: -118.2437, zone: "America/Los_Angeles" });
    // P-4c: 윤달은 그해에 있어야 한다(1998 윤5월 있음 · 1999 윤3월 없음 → 화면과 같은 말로 거절).
    const unk = await norm(single({ ...yuna, birthDate: "1998-05-14", mbtiType: "" }), claim({ places: { A: { kind: "unknown" } }, calendars: { A: { calendar: "lunar", leapMonth: true } } }));
    expect(unk.ok && [unk.value.places.A, unk.value.calendars.A, unk.value.mbtiSource]).toEqual([{ kind: "unknown" }, { calendar: "lunar", leapMonth: true }, "computed"]);
    const noLeap = await norm(single({ ...yuna, mbtiType: "" }), claim({ places: { A: { kind: "unknown" } }, calendars: { A: { calendar: "lunar", leapMonth: true } } }));
    expect(noLeap).toMatchObject({ ok: false, code: "PAID_LUNAR_DATE_INVALID" });
  });
  it("거절: 손님 · 측정 없음 · 표 밖 출생지 · 1930~2050 밖 · 표에 없는 시진 · 성별 없음 · 형식(대략 시각은 P3 답 2 · 1장 3부터 받는다)", async () => {
    const code = async (p: Promise<{ ok: boolean; code?: string }>) => { const r = await p; return r.ok ? "ok" : r.code; };
    expect(await code(norm(single(), claim(), { buyerId: null }))).toBe("PAID_LOGIN_REQUIRED");
    expect(await code(norm(single(), claim(), { measure: null }))).toBe("PAID_MEASURE_REQUIRED");
    for (const A of [{ kind: "kr", code: "99" }, { kind: "abroad", id: 1 }, { kind: "kr", name: "서울", lat: 37, lon: 127 }, null]) expect(await code(norm(single(), claim({ places: { A } })))).toBe("PAID_PLACE_INVALID");
    expect(await code(norm(single({ ...yuna, birthDate: "1929-12-31" })))).toBe("PAID_YEAR_OUT_OF_RANGE");
    expect(await code(norm(single({ ...yuna, birthDate: "2051-01-01" })))).toBe("PAID_YEAR_OUT_OF_RANGE");
    expect(await code(norm(single({ ...yuna, birthTime: "", birthTimePrecision: "approximate", approximateBirthTimeSlot: "jin" })))).toBe("PAID_INPUT_INVALID");
    expect(await code(norm(single({ ...yuna, birthTime: "", birthTimePrecision: "approximate", approximateBirthTimeSlot: "JINSI" })))).toBe("ok");
    expect(await code(norm(single({ ...yuna, birthTime: "", birthTimeUnknown: true })))).toBe("ok");
    expect(await code(norm(single({ ...yuna, gender: "" })))).toBe("PAID_GENDER_REQUIRED");
    expect(await code(norm(single(), { places: {}, calendars: { A: { calendar: "solar" } }, adult19: true }))).toBe("PAID_PLACE_INVALID");
    expect(await code(norm(single(), "x"))).toBe("PAID_INPUT_INVALID");
    expect(await code(norm(single(), claim({ calendars: { A: { calendar: "julian" } } })))).toBe("PAID_INPUT_INVALID");
  });
  it("만 19세(P-4b 답 2장 a — P3 답 6 고침): 결제하는 사람(A) 기준으로 서버가 다시 센다 — 생일 전날 18세 거절 · 생일 당일 통과 · 화면 확인 없으면 거절", async () => {
    const code = async (p: Promise<{ ok: boolean; code?: string }>) => { const r = await p; return r.ok ? "ok" : r.code; };
    expect(await code(norm(single({ ...yuna, birthDate: "2007-12-05" })))).toBe("PAID_ADULT_ONLY"); // KST 12-04 기준 18세
    expect(await code(norm(single({ ...yuna, birthDate: "2007-12-04" })))).toBe("ok");
    expect(await code(norm(single(), claim({ adult19: false })))).toBe("PAID_ADULT_CONFIRM_REQUIRED");
    // 궁합: A(결제하는 사람)만 센다 — A 성인 + 미성년 B는 받는 사람이 누구든 통과, A 미성년이면 B를 받는 사람으로 골라도 거절.
    const kid = { ...yuna, birthDate: "2010-01-01" }, c2 = (receiver: string) => claim({ places: { A: SEOUL, B: SEOUL }, calendars: { A: { calendar: "solar" }, B: { calendar: "solar" } }, receiver });
    expect(await code(norm(compat(mikyung, kid), c2("B")))).toBe("ok");
    expect(await code(norm(compat(mikyung, kid), c2("A")))).toBe("ok");
    expect(await code(norm(compat(kid, mikyung), c2("B")))).toBe("PAID_ADULT_ONLY");
    expect(await code(norm(compat(mikyung, kid), c2("C")))).toBe("PAID_RECEIVER_INVALID");
    expect(await code(norm(compat(mikyung, yuna), claim({ receiver: "A", calendars: { A: { calendar: "solar" }, B: { calendar: "solar" } } })))).toBe("PAID_PLACE_INVALID");
  });
  it("궁합: 허락된 초대만 partner로 붙는다 · 저장값을 다시 읽는다(readPaidV1Input)", async () => {
    const c2 = claim({ places: { A: SEOUL, B: { kind: "kr", code: "21" } }, calendars: { A: { calendar: "solar" }, B: { calendar: "solar" } }, receiver: "B" });
    const partner = { inviteId: "7c0e7d34-25a5-4b1e-8e71-0a0b0c0d0e0f", snapshotId: "1a2b3c4d-1a2b-4c3d-8e9f-0a1b2c3d4e5f", schema: 2 };
    const r = await norm(compat(mikyung, yuna), c2, { partner });
    expect(r.ok && r.value).toMatchObject({ receiver: "B", partner, places: { B: { code: "21", lon: 129.03 } } });
    expect(readPaidV1Input(JSON.parse(JSON.stringify(r.ok ? r.value : null)))).toEqual(r.ok ? r.value : null);
    const s = await norm(single(), claim({ receiver: "B" }), { partner });
    expect(s.ok && [s.value.receiver, s.value.partner]).toEqual(["A", undefined]); // 사람 책은 받는 사람 A · 초대 없음
    for (const bad of [null, {}, { ...(r.ok ? r.value : {}), v: 2 }, { ...(r.ok ? r.value : {}), receiver: "C" }, { ...(r.ok ? r.value : {}), partner: { inviteId: 1 } }]) expect(readPaidV1Input(bad)).toBeNull();
  });
});

describe("P3-2 paidPeopleOf — 주문 → 사람 · 명세(표준 인물과 같은 작가 입력)", () => {
  it("종합: 유나 주문 = 표준 P1 — 작가 입력 해시가 같다", async () => {
    const r = await norm(single());
    if (!r.ok) throw new Error(r.code);
    const o = paidPeopleOf(single(), r.value, { self: P1.snapshot! });
    expect(o.spec).toEqual({ kind: "comprehensive", person: "A" });
    expect(o.people[0]).toMatchObject({ id: "A", callName: "유나", gender: "FEMALE", birth: { date: "1999-03-14", calendar: "solar", time: "08:20", place: { kind: "kr", code: "11" } }, mbti: "ENFP" });
    const mine = buildProductBook(o.spec, ASOF, kv, dims, o.find), std = buildProductBook(parseProductSpec("comprehensive:P1"), ASOF, kv, dims);
    expect(mine.input.hash).toBe(std.input.hash);
    expect(mine.plan.map(c => c.title)).toEqual(std.plan.map(c => c.title));
  }, 120_000);
  it("궁합 부모-자녀: 미경(측정 없음 · ESFJ 입력) × 유나(받는 사람 B · 측정) = 표준 compat-parentChild:K1nm:P1:B", async () => {
    const payload = compat(mikyung, yuna);
    const r = await norm(payload, claim({ places: { A: SEOUL, B: SEOUL }, calendars: { A: { calendar: "solar" }, B: { calendar: "solar" } }, receiver: "B" }));
    if (!r.ok) throw new Error(r.code);
    const o = paidPeopleOf(payload, r.value, { self: P1.snapshot!, partner: null });
    expect(o.spec).toEqual({ kind: "compat", person: "A", partner: "B", receiver: "B", category: "parentChild" });
    expect([o.people[0].snapshot, o.people[0].mbti, o.people[1].snapshot?.id]).toEqual([null, K1nm.mbti, P1.snapshot!.id]);
    expect(buildProductBook(o.spec, ASOF, kv, dims, o.find).input.hash).toBe(buildProductBook(parseProductSpec("compat-parentChild:K1nm:P1:B"), ASOF, kv, dims).input.hash);
  }, 120_000);
  it("세운 · 대운 · 커리어 · 연애 명세, MBTI 「모름」이면 측정 때 값도 쓰지 않음(작업 사본만)", async () => {
    const r = await norm(single(), claim());
    if (!r.ok) throw new Error(r.code);
    const specOf = (p: ReportInputPayload) => paidPeopleOf(p, r.value, { self: P1.snapshot! }).spec;
    expect(specOf(single(yuna, "annual_fortune", "annual-fortune", { selectedYear: "2027" }))).toEqual({ kind: "annual", person: "A", year: 2027 });
    expect(specOf(single(yuna, "major_fortune", "major-fortune"))).toEqual({ kind: "major", person: "A" });
    expect(specOf(single(yuna, "career_money_study", "career-money-study"))).toEqual({ kind: "career", person: "A" });
    expect(specOf(single(yuna, "love_marriage_child", "love-marriage-child"))).toEqual({ kind: "love", person: "A" });
    const nm = paidPeopleOf(single({ ...yuna, mbtiType: "" }), { ...r.value, mbtiSource: "computed" }, { self: P1.snapshot! }).people[0];
    expect([nm.mbti, nm.snapshot?.data.mbti, P1.snapshot!.data.mbti]).toEqual([undefined, null, "ENFP"]);
    expect(() => paidPeopleOf(single({ ...yuna, birthTime: "", birthTimePrecision: "approximate", approximateBirthTimeSlot: "jin" }), r.value as PaidV1Input, { self: P1.snapshot! })).toThrow("PAID_INPUT_INVALID");
    expect(paidPeopleOf(single({ ...yuna, birthTime: "", birthTimePrecision: "approximate", approximateBirthTimeSlot: "JINSI" }), r.value as PaidV1Input, { self: P1.snapshot! }).people[0].birth).toMatchObject({ time: null, slot: "JINSI" });
  });
});

describe("P3-2 측정 읽기(서비스 롤 DB 모양)", () => {
  type Row = Record<string, unknown> | null;
  const fakeDb = (row: Row | "error", list: Row[] = []) => ({ from: () => {
    const q = { select: () => q, eq: () => q, order: () => q, limit: async () => (row === "error" ? { data: null, error: { message: "x" } } : { data: list, error: null }),
      maybeSingle: async () => (row === "error" ? { data: null, error: { message: "x" } } : { data: row, error: null }) };
    return q;
  } }) as never;
  const id = measure.snapshotId, data = JSON.parse(JSON.stringify(P1.snapshot!.data));
  it("주인 · schema가 맞으면 SnapshotRecord, 아니면 생성하지 않는 코드", async () => {
    expect(data.schema).toBe(1); // 표준 인물 가짜 스냅샷은 schema 1
    expect(await loadMeasureSnapshot(fakeDb({ id, user_id: "u1", schema_version: 1, data }), { snapshotId: id, userId: "u1" })).toEqual({ ok: true, record: { id, data } });
    expect(await loadMeasureSnapshot(fakeDb({ id, user_id: "u1", schema_version: 2, data }), { snapshotId: id, userId: "u1" })).toEqual({ ok: false, code: "MEASURE_SCHEMA" }); // 칸과 본문 schema가 다름
    expect(await loadMeasureSnapshot(fakeDb(null), { snapshotId: id, userId: "u1" })).toEqual({ ok: false, code: "MEASURE_MISSING" });
    expect(await loadMeasureSnapshot(fakeDb({ id, user_id: "u2", schema_version: 1, data }), { snapshotId: id, userId: "u1" })).toEqual({ ok: false, code: "MEASURE_OWNER" });
    expect(await loadMeasureSnapshot(fakeDb({ id, user_id: "u1", schema_version: 3, data: { ...data, schema: 3 } }), { snapshotId: id, userId: "u1" })).toEqual({ ok: false, code: "MEASURE_SCHEMA" });
    expect(await loadMeasureSnapshot(fakeDb({ id, user_id: "u1", schema_version: 2, data: { ...data, schema: 2 } }), { snapshotId: id, userId: "u1" })).toEqual({ ok: false, code: "MEASURE_SCHEMA" });
    expect(await loadMeasureSnapshot(fakeDb("error"), { snapshotId: id, userId: "u1" })).toEqual({ ok: false, code: "MEASURE_UNAVAILABLE" });
    expect(await loadMeasureSnapshot(fakeDb(null), { snapshotId: "fixture:P1", userId: "u1" })).toEqual({ ok: false, code: "MEASURE_MISSING" });
  });
  it("가장 최근 측정: 없으면 null · 읽기 실패는 예외(결제를 열지 않는다)", async () => {
    expect(await latestMeasureSnapshot(fakeDb({}, [{ id, schema_version: 2 }]), "u1")).toEqual({ snapshotId: id, schema: 2 });
    expect(await latestMeasureSnapshot(fakeDb({}, []), "u1")).toBeNull();
    await expect(latestMeasureSnapshot(fakeDb("error"), "u1")).rejects.toThrow("MEASURE_UNAVAILABLE");
  });
});

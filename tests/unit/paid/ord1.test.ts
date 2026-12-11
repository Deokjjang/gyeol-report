/**
 * ORD-1(INTERP-01 §23 「출생 시간 확인」): 갈래 판정 · 결제 전 동의 검사 · 동의 기록 · 갈래 B 임의(정오) 책 · 시간 있는 길은 그대로. 호출 0 · 엔진은 부르기만.
 * 합성 사람: 1990-02-04(입춘 11:14 KST — 서울 출생지 경도로 사시 안에서 절기가 바뀜) = 절기 날 · 1990-05-10 = 보통 날.
 */
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { POST as validateInput } from "@/app/api/reports/validate-input/route";
import { normalizeReportInputPayload } from "@/lib/report-generation/reportInputAdapter";
import { DAYUN_UNCERTAIN_MESSAGE } from "@/lib/saju/customerDayun";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { noonBirthTime, paidBirthTimeOf } from "@/lib/paid/noonBasis";
import { findPerson, type PaidPerson } from "@/lib/paid/people";
import { dayunCivilOf, NOON_DAYUN_LINE, resultSheet } from "@/lib/paid/sheet";
import { resolvePaidBirthTime } from "@/lib/paid/time/resolve";
import { gateBirthTime, isPaidBirthTimeRecord, judgeBirthPerson, judgeBirthTimes, noonValidationPayload, birthTimeViewOf } from "@/lib/paid/order/birthTime";
import { BIRTH_TIME_COPY, BIRTH_TIME_COPY_VERSION, BIRTH_TIME_VIEW_VERSION, isBirthTimeView, isNoonSheet, NOON_LINES } from "@/lib/paid/order/birthTimeCopy";
import { normalizePaidV1Input, paidPeopleOf, readPaidV1Input } from "@/lib/paid/order/input";
import { writerKnowledge } from "@/lib/writer/knowledge";
import { natalOf } from "@/lib/paid/v2/annualView";
import { sheetDayunRows } from "@/lib/paid/v2/myeongri";
import { annualZiweiOf } from "@/lib/paid/v2/ziwei";
import type { BirthPlace } from "@/lib/paid/time/policy";

const SEOUL = { kind: "kr", code: "11", sido: "서울특별시", name: "서울특별시", lon: 126.978, lat: 37.5665 } as unknown as BirthPlace;
const TERM_DAY = "1990-02-04", PLAIN_DAY = "1990-05-10";
const unknown = (birthDate: string) => ({ birthDate, birthTime: "", birthTimeUnknown: true, approximateBirthTimeSlot: "" });
const approx = (birthDate: string, slot: string) => ({ birthDate, birthTime: "", birthTimeUnknown: false, approximateBirthTimeSlot: slot });
const exact = (birthDate: string, birthTime: string) => ({ birthDate, birthTime, birthTimeUnknown: false, approximateBirthTimeSlot: "" });
const claim = (cal: Record<string, unknown> = { calendar: "solar" }) => ({ places: { A: { kind: "kr", code: "11" } }, calendars: { A: cal }, adult19: true });
const annual = (p: Record<string, unknown>) => ({ productKey: "annual_fortune", productSlug: "annual-fortune", person: { name: "테스트", gender: "FEMALE", mbtiType: "INFP", ...p },
  userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "", focusAreas: [] }, productOptions: { contentVersion: "v3", selectedYear: "2027" } });
const AT = new Date("2026-12-11T03:00:00.000Z");
const A_OK = { branch: "A", copy: BIRTH_TIME_COPY_VERSION, choice: "proceed" }, B_NOON = { branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "noon" };

describe("1 · 갈래 판정(엔진만 부름)", () => {
  it("절기 날 + 시간 모름 = B(INT-4.1 — 창 한 번: 시진 칸 없음) · 보통 날 = A · 정확한 시각 = known", () => {
    const b = judgeBirthPerson("A", unknown(TERM_DAY), TERM_DAY, SEOUL);
    expect(b.view).toEqual({ id: "A", branch: "B" });
    expect(b.dayDecided).toBe(false);
    expect(judgeBirthPerson("A", unknown(PLAIN_DAY), PLAIN_DAY, SEOUL).view).toEqual({ id: "A", branch: "A" });
    expect(judgeBirthPerson("A", exact(TERM_DAY, "10:00"), TERM_DAY, SEOUL).view).toEqual({ id: "A", branch: "known" });
  });
  it("대략 시진 = 시간이 있는 주문 → known(창 없음 — INT-4.1): 정하는 시진 · 절기가 바뀌는 시진 모두(못 정하는 시진은 v5 앞쪽 검사가 시간을 다시 묻는다)", () => {
    expect(judgeBirthPerson("A", approx(TERM_DAY, "JINSI"), TERM_DAY, SEOUL).view).toEqual({ id: "A", branch: "known" });
    // 서울 경도(126.98°) 태양시 = KST − 32분: 입춘 11:14 KST = 태양시 10:42 → 사시(09~11 태양시)는 원국을 못 정한다.
    expect(judgeBirthPerson("A", approx(TERM_DAY, "SASI"), TERM_DAY, SEOUL).view).toEqual({ id: "A", branch: "known" });
    expect(normalizeReportInputPayload(annual(approx(TERM_DAY, "SASI")))).toMatchObject({ ok: false, error: "BIRTH_TIME_UNCERTAIN" });
    expect(normalizeReportInputPayload(annual(approx(TERM_DAY, "JINSI")))).toMatchObject({ ok: true });
  });
  it("판정 = 발행 엔진과 같은 답: B ⇔ resolvePaidBirthTime이 원국을 못 정함(던짐) · A는 6자로 정해짐", () => {
    const birth = (date: string) => ({ date, calendar: "solar" as const, time: null, place: SEOUL });
    expect(() => resolvePaidBirthTime(birth(TERM_DAY))).toThrow(/절기 경계/);
    expect(resolvePaidBirthTime(birth(PLAIN_DAY)).pillars.hour).toBeUndefined();
  });
  it("주문 입력 묶음 + json.paid(출생지 · 달력)로 판정: 음력은 양력으로 바꾼 날(음력 1990-01-09 = 양력 1990-02-04) · 출생지를 못 읽으면 판정 없음(null)", async () => {
    const lunar = await judgeBirthTimes(annual(unknown("1990-01-09")), claim({ calendar: "lunar", leapMonth: false }));
    expect(lunar?.map(j => j.view.branch)).toEqual(["B"]);
    expect((await judgeBirthTimes(annual(unknown(TERM_DAY)), claim()))?.map(j => j.view.branch)).toEqual(["B"]);
    expect(await judgeBirthTimes(annual(unknown(TERM_DAY)), { places: { A: { kind: "kr", code: "99" } }, calendars: { A: { calendar: "solar" } } })).toBeNull();
    const view = birthTimeViewOf((await judgeBirthTimes(annual(unknown(PLAIN_DAY)), claim()))!);
    expect(isBirthTimeView(view)).toBe(true);
    expect(view).toEqual({ version: BIRTH_TIME_VIEW_VERSION, people: [{ id: "A", branch: "A" }] });
  });
});

describe("4 · 결제 준비 동의 검사(gateBirthTime)", () => {
  const judged = async (p: Record<string, unknown>) => (await judgeBirthTimes(annual(p), claim()))!;
  it("A: 동의 없음 · 모르는 문구 판 · 다른 갈래 답 = 거절(판정 돌려줌) · 「진행」 = 통과 + 기록(서버 시각)", async () => {
    const j = await judged(unknown(PLAIN_DAY));
    for (const c of [undefined, {}, { A: { ...A_OK, copy: "old" } }, { A: B_NOON }]) expect(gateBirthTime(j, c, AT)).toEqual({ ok: false, view: birthTimeViewOf(j) });
    expect(gateBirthTime(j, { A: { ...A_OK, at: "1999-01-01" } }, AT)).toEqual({ ok: true, record: { v: 1, A: { branch: "A", copy: BIRTH_TIME_COPY_VERSION, choice: "proceed", at: AT.toISOString() } }, noon: [], swap: [] });
  });
  it("B(시간 모름): 「진행」(noon)만 통과 → 그 사람은 임의 기준(정오) · v5 앞쪽 검사는 정오 사본", async () => {
    const j = await judged(unknown(TERM_DAY));
    for (const c of [undefined, { A: A_OK }, { A: { ...B_NOON, choice: "slot", slot: "JINSI" } }, { A: { ...B_NOON, copy: "old" } }]) expect(gateBirthTime(j, c, AT).ok).toBe(false);
    expect(gateBirthTime(j, { A: B_NOON }, AT)).toEqual({ ok: true, record: { v: 1, A: { branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "noon", at: AT.toISOString() } }, noon: ["A"], swap: ["A"] });
  });
  it("대략 시진(INT-4.1 — 창 없음): 동의 없이 지나고 기록 · 정오 사본도 없다 — 못 정하는 시진은 v5 앞쪽 검사가 막는다 · 옛 slot 답은 무시", async () => {
    for (const slot of ["SASI", "JINSI"]) {
      const j = await judged(approx(TERM_DAY, slot));
      for (const c of [undefined, { A: B_NOON }, { A: { ...B_NOON, choice: "slot", slot } }]) expect(gateBirthTime(j, c, AT)).toEqual({ ok: true, record: null, noon: [], swap: [] });
    }
  });
  it("정확한 시각(known): 동의가 필요 없고 기록도 없다(보낸 답은 무시)", async () => {
    expect(gateBirthTime(await judged(exact(TERM_DAY, "10:00")), { A: A_OK }, AT)).toEqual({ ok: true, record: null, noon: [], swap: [] });
  });
  it("정오 사본: 그 사람만 12:00 정확 · 시진 칸 뺌 → v5 검사 통과(원본은 BIRTH_TIME_UNCERTAIN)", () => {
    const p = annual(approx(TERM_DAY, "SASI")), swapped = noonValidationPayload(p, ["A"]) as { person: Record<string, unknown> };
    expect(swapped.person).toMatchObject({ birthTime: "12:00", birthTimeUnknown: false, birthTimePrecision: "exact" });
    expect(swapped.person).not.toHaveProperty("approximateBirthTimeSlot");
    expect(normalizeReportInputPayload(annual(unknown(TERM_DAY)))).toMatchObject({ ok: false, error: "BIRTH_TIME_UNCERTAIN" });
    expect(normalizeReportInputPayload(noonValidationPayload(annual(unknown(TERM_DAY)), ["A"]))).toMatchObject({ ok: true });
    expect(noonValidationPayload(p, [])).toBe(p);
  });
});

describe("1 · validate-input: paid 신년운은 판정을 돌려준다(막지 않음) · paid가 아니면 지금 그대로", () => {
  const call = async (body: unknown) => { const r = await validateInput(new Request("http://localhost/api/reports/validate-input", { method: "POST", body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };
  it("B · A · known 판정이 답에 실린다", async () => {
    const b = await call({ ...annual(unknown(TERM_DAY)), paid: claim() });
    expect(b.status).toBe(200);
    expect(b.body.ok).toBe(true);
    expect(b.body.birthTime.people[0]).toMatchObject({ id: "A", branch: "B" });
    expect((await call({ ...annual(unknown(PLAIN_DAY)), paid: claim() })).body).toEqual({ ok: true, birthTime: { version: BIRTH_TIME_VIEW_VERSION, people: [{ id: "A", branch: "A" }] } });
    expect((await call({ ...annual(exact(TERM_DAY, "10:00")), paid: claim() })).body).toEqual({ ok: true, birthTime: { version: BIRTH_TIME_VIEW_VERSION, people: [{ id: "A", branch: "known" }] } });
  });
  it("paid 없이(v5) · 출생지 없이 보내면 지금과 같다: 절기 날 시간 모름은 결제 전에 막힘(대운 문구)", async () => {
    expect(await call(annual(unknown(TERM_DAY)))).toEqual({ status: 400, body: { ok: false, message: DAYUN_UNCERTAIN_MESSAGE } });
    expect(await call({ ...annual(unknown(TERM_DAY)), paid: { calendars: { A: { calendar: "solar" } } } })).toEqual({ status: 400, body: { ok: false, message: DAYUN_UNCERTAIN_MESSAGE } });
    expect(await call(annual(unknown(PLAIN_DAY)))).toEqual({ status: 200, body: { ok: true } });
  });
});

describe("3 · 동의 기록(주문 inputSnapshot.paidV1.birthTime — 열 추가 없음)", () => {
  const record = { v: 1 as const, A: { branch: "B" as const, copy: BIRTH_TIME_COPY_VERSION, choice: "noon" as const, at: AT.toISOString() } };
  it("normalizePaidV1Input이 동의 기록을 그대로 싣고, 워커 읽기(readPaidV1Input)가 꼴을 본다", async () => {
    const r = await normalizePaidV1Input({ claim: claim(), payload: annual(unknown(TERM_DAY)) as never, buyerId: "00000000-0000-4000-8000-0000000000b1", measure: { snapshotId: "s", schema: 2 }, at: AT, birthTime: record });
    expect(r.ok && r.value.birthTime).toEqual(record);
    expect(readPaidV1Input(r.ok ? r.value : null)).not.toBeNull();
    const none = await normalizePaidV1Input({ claim: claim(), payload: annual(exact(TERM_DAY, "10:00")) as never, buyerId: "b", measure: { snapshotId: "s", schema: 2 }, at: AT });
    expect(none.ok && "birthTime" in none.value).toBe(false);
    for (const bad of [{ v: 2 }, { v: 1, A: { branch: "C", copy: "x", choice: "noon", at: "t" } }, { v: 1, A: { branch: "B", copy: "x", choice: "noon" } }, { v: 1, A: { branch: "B", copy: "x", choice: "slot", slot: "XX", at: "t" } }]) {
      expect(isPaidBirthTimeRecord(bad)).toBe(false);
      expect(readPaidV1Input(r.ok ? { ...r.value, birthTime: bad } : null)).toBeNull();
    }
  });
  it("paidPeopleOf: noon 동의 + 시간 모름일 때만 birthBasis noon(다른 길은 그대로)", async () => {
    const self = findPerson("P1")!.snapshot!;
    const r = await normalizePaidV1Input({ claim: claim(), payload: annual(unknown(TERM_DAY)) as never, buyerId: "b", measure: { snapshotId: self.id, schema: self.data.schema }, at: AT, birthTime: record });
    if (!r.ok) throw new Error(r.code);
    expect(paidPeopleOf(annual(unknown(TERM_DAY)) as never, r.value, { self }).people[0].birthBasis).toBe("noon");
    expect(paidPeopleOf(annual(unknown(TERM_DAY)) as never, { ...r.value, birthTime: undefined }, { self }).people[0].birthBasis).toBeUndefined();
    expect(paidPeopleOf(annual(exact(TERM_DAY, "10:00")) as never, r.value, { self }).people[0].birthBasis).toBeUndefined();
  });
});

describe("5 · 갈래 B 임의(정오) 책 — 기둥만 정오 · 시주 없음 · 자미 별 자리 없음 · 대운 · 채움 가정", () => {
  const P1 = findPerson("P1")!;
  const noonPerson: PaidPerson = { ...P1, id: "P1noon", birth: { date: TERM_DAY, calendar: "solar", time: null, place: SEOUL }, birthBasis: "noon" };
  const asOf = "2026-12-11", { version } = writerKnowledge();
  let m: PersonMaterial;
  it("정오 시간 문맥: 6자(시주 없음) · 시간 모름 · 결과지 줄 = 정오 기준 · 정오 순간(서울 1990 = KST 12:00)", () => {
    const t = noonBirthTime(noonPerson.birth);
    expect(t.pillars).toEqual({ year: "庚午", month: "戊寅", day: expect.any(String) });
    expect(t.pillars).not.toHaveProperty("hour");
    expect(t).toMatchObject({ precision: "unknown", clock: null, chartLines: [NOON_LINES.chart, NOON_LINES.note], assumed: { basis: "noon", clock: { date: TERM_DAY, time: "12:00" }, instantKst: "1990-02-04T12:00:00+09:00" } });
    expect(t.context.confirmed.hour).toBeUndefined();
    expect(t.context.stable.hour).toBe(false);
    expect(dayunCivilOf(t)).toEqual({ date: TERM_DAY, time: "12:00" });
    expect(() => noonBirthTime({ ...noonPerson.birth, time: "10:00" })).toThrow();
  });
  it("결과지: 만세력 시주 칸 「—」 · 원국 아래 정오 기준 두 줄 · 대운 줄 아래 가정 줄(대운 표 읽기에 걸리지 않음) · 자미 명반 없음", () => {
    m = assemblePerson(noonPerson, asOf, version);
    const sheet = resultSheet(m).markdown as readonly string[];
    expect(natalOf(sheet).hour).toBeNull();
    expect(sheet).toContain(`> ${NOON_LINES.chart}`);
    expect(sheet).toContain(`> ${NOON_LINES.note}`);
    expect(isNoonSheet(sheet)).toBe(true);
    const dy = sheet.findIndex(l => l.startsWith("- 대운: "));
    expect(sheet.slice(dy, dy + 4)).toContain(NOON_DAYUN_LINE);
    expect(sheetDayunRows(sheet)?.length).toBeGreaterThan(0);
    expect(m.ziwei).toBeNull();
    expect(sheet.join("\n")).toContain("태어난 시간을 몰라 비움");
    expect(annualZiweiOf(m.ziwei, 2027, "test").hasChart).toBe(false);
  });
  it("발행 증거(evidencePacket time)에 정오 가정이 남는다(book.ts · publish.ts 같은 칸)", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["src/lib/paid/book.ts", "src/lib/paid/publish.ts"]) expect(readFileSync(f, "utf8")).toContain("...(m.time.assumed ? { assumed: m.time.assumed } : {})");
    expect(m.time.assumed?.basis).toBe("noon");
  });
});

describe("6 · 시간 있는 길은 그대로", () => {
  const P1 = findPerson("P1")!;
  it("birthBasis 없는 사람 = resolvePaidBirthTime 그대로(정확 · 대략 · 시간 모름) · 대운 입력 = 옛 셈과 같다", () => {
    for (const birth of [P1.birth, { ...P1.birth, time: null, slot: "JINSI" as const }, { ...P1.birth, time: null }]) {
      const t = paidBirthTimeOf({ birth });
      expect(t).toEqual(resolvePaidBirthTime(birth));
      expect(t.assumed).toBeUndefined();
      const old = t.clock === null ? { date: t.solarDate, time: null } : { date: t.clock.date, time: t.clock.time };
      if (t.input.place.kind !== "abroad") expect(dayunCivilOf(t)).toEqual(old);
    }
  });
  it("결과지에 정오 줄 · 가정 줄이 없다", () => {
    const sheet = resultSheet(assemblePerson(P1, "2026-12-11", writerKnowledge().version)).markdown as readonly string[];
    for (const l of [NOON_LINES.chart, NOON_LINES.note, NOON_DAYUN_LINE]) expect(sheet.join("\n")).not.toContain(l);
    expect(isNoonSheet(sheet)).toBe(false);
  });
  it("확인 창 글은 덕짱 문구 그대로(INT-4.1 · INTERP-01 §25 12-12)", () => {
    expect(BIRTH_TIME_COPY.a).toBe("출생 시간이 없어 시주와 자미두수 별 자리 없이 풀어요. 진행할까요?");
    expect(BIRTH_TIME_COPY.bNoon.join("")).toBe("출생 시간이 없어 원국을 임의 기준(그날 정오)으로 계산해요. 실제와 다를 수 있어요. 진행할까요?");
    expect(BIRTH_TIME_COPY.bNoon[1]).toBe("임의");
    expect([BIRTH_TIME_COPY.enterTime, BIRTH_TIME_COPY.proceed]).toEqual(["시간 넣기", "진행"]);
    expect(BIRTH_TIME_COPY).not.toHaveProperty("bSlot");
    expect(NOON_LINES.made).toBe("출생 시간이 없어 그날 정오를 기준으로 원국을 정했습니다. 이날은 절기가 바뀌는 날이라 실제와 다를 수 있습니다.");
  });
});

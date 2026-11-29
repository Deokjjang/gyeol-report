/** paid v1 출생지 태양시 모듈(docs/paid/SPEC.md §3, S1 · S2 결정). 값은 P1 대조표(오라클 48/48)와 같다. */
import { describe, expect, it } from "vitest";
import { PLACE_BUSAN, PLACE_GWANGJU, PLACE_LA, PLACE_SEOUL, STANDARD_PEOPLE } from "@/lib/paid/people";
import { PaidBirthYearError, type BirthPlace } from "@/lib/paid/time/policy";
import { existingBookNote, LINE_BOUNDARY_DAY_HOUR, LINE_BOUNDARY_HOUR, NOTE_TIME_UNKNOWN_ZIWEI, resolvePaidBirthTime } from "@/lib/paid/time/resolve";

const four = (p: { year: string; month: string; day: string; hour?: string }) => `${p.year} ${p.month} ${p.day} ${p.hour ?? "-"}`;
const at = (date: string, time: string | null, place: BirthPlace) => resolvePaidBirthTime({ date, calendar: "solar", time, place });
const MOKPO: BirthPlace = { kind: "kr", code: "36010", sido: "전남", name: "목포시", lat: 34.81226, lon: 126.39179 };
const GANGNEUNG: BirthPlace = { kind: "kr", code: "32030", sido: "강원", name: "강릉시", lat: 37.7519, lon: 128.87825 };
const NEW_YORK: BirthPlace = { kind: "abroad", id: 5128581, country: "US", name: "뉴욕", lat: 40.71427, lon: -74.00597, zone: "America/New_York" };

describe("표준 인물", () => {
  it("P1 서울: 원국 · 계산 기준 줄, 경계 줄 없음", () => {
    const r = resolvePaidBirthTime(STANDARD_PEOPLE[0].birth);
    expect(four(r.pillars)).toBe("己卯 丁卯 乙丑 庚辰");
    expect(r.chartLines).toEqual(["계산 기준: 태어난 곳의 태양 시각 07:47 (시계 08:20)"]);
  });
  it("P2 부산 23:40: 통자시라 다음 날 일주, 태양시 23:16", () => {
    const r = at("2001-11-02", "23:40", PLACE_BUSAN);
    expect(four(r.pillars)).toBe("辛巳 戊戌 庚午 丙子");
    expect(r.methods!.place.solarTime).toBe("23:16");
  });
  it("P3 시간 모름: 시주 없음, 설명 줄 없음, 자미 안내", () => {
    const r = at("1996-07-27", null, PLACE_GWANGJU);
    expect(four(r.pillars)).toBe("丙子 乙未 乙丑 -");
    expect(r.chartLines).toEqual([]);
    expect(r.notes).toEqual([NOTE_TIME_UNKNOWN_ZIWEI]);
  });
  it("P4 로스앤젤레스(서머타임 UTC−7): 그 나라 시간대 + 경도", () => {
    const r = at("1998-05-09", "14:10", PLACE_LA);
    expect(four(r.pillars)).toBe("戊寅 丁巳 丙辰 乙未");
    expect(r.methods!.place.solarTime).toBe("13:17");
    expect(r.timeVaries).toBe(false);
  });
});

describe("과거 시간대 · 서머타임 · 경계", () => {
  it("1958-08-15 06:50 서울(UTC+9:30): 甲子일 丁卯시", () => expect(four(at("1958-08-15", "06:50", PLACE_SEOUL).pillars)).toBe("戊戌 庚申 甲子 丁卯"));
  it("1987-07-01 00:20 서울(UTC+10): 전날 庚戌일 丁亥시", () => expect(four(at("1987-07-01", "00:20", PLACE_SEOUL).pillars)).toBe("丁卯 丙午 庚戌 丁亥"));
  it("균시차로 시가 바뀌는 사람: 시주 경계 줄", () => expect(at("2000-11-03", "09:20", PLACE_SEOUL).chartLines[1]).toBe(LINE_BOUNDARY_HOUR));
  it("균시차로 날이 바뀌는 사람: 일주와 시주 경계 줄", () => expect(at("1985-11-01", "23:25", MOKPO).chartLines[1]).toBe(LINE_BOUNDARY_DAY_HOUR));
  it("해외: 옛 엔진(한국 시각으로 읽음) 값은 경계 판단에서 뺀다", () => {
    const r = at("1975-12-25", "07:10", NEW_YORK);
    expect(r.methods!.existing.hour).not.toBe(r.methods!.place.hour);
    expect(r.timeVaries).toBe(false);
  });
});

describe("입력 규칙", () => {
  it("1930~2050년만", () => {
    expect(() => at("1929-12-31", "12:00", PLACE_SEOUL)).toThrow(PaidBirthYearError);
    expect(() => at("2051-01-01", "12:00", PLACE_SEOUL)).toThrow(PaidBirthYearError);
    expect(() => at("1930-01-01", "12:00", PLACE_SEOUL)).not.toThrow();
  });
  it("음력은 KASI 한국 음력으로 양력 변환(음 1999-01-27 = P1)", () => {
    const r = resolvePaidBirthTime({ date: "1999-01-27", calendar: "lunar", time: "08:20", place: PLACE_SEOUL });
    expect(r.solarDate).toBe("1999-03-14");
    expect(four(r.pillars)).toBe("己卯 丁卯 乙丑 庚辰");
  });
  it("출생지 모름: 기본 정책(127.5°) · 한국 기준 경도 줄", () => {
    const r = at("1999-03-14", "08:20", { kind: "unknown" });
    expect(r.methods!.place.solarTime).toBe("07:50");
    expect(r.chartLines[0]).toBe("계산 기준: 한국 기준 경도의 태양 시각 07:50 (시계 08:20)");
  });
});

describe("기존 책 비교(S1 결정 4)", () => {
  it("기둥이 다르면 이유 한 줄, 같으면 null", () => {
    const r = at("1990-05-14", "07:27", GANGNEUNG);
    expect(existingBookNote({ day: r.methods!.existing.day, hour: r.methods!.existing.hour }, r)).toBe("이번에는 태어난 곳(강릉시)의 실제 태양 시각으로 계산했어요.");
    const p1 = at("1999-03-14", "08:20", PLACE_SEOUL);
    expect(existingBookNote({ day: "乙丑", hour: "庚辰" }, p1)).toBeNull();
    expect(existingBookNote(null, p1)).toBeNull();
    expect(existingBookNote({ day: "乙丑", hour: "辛巳" }, at("1999-03-14", "08:20", PLACE_BUSAN))).toBe("이번에는 태어난 곳(부산)의 실제 태양 시각으로 계산했어요.");
  });
});

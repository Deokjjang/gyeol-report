/** paid v1 출생지 표(S2 결정 8): 국내 167곳 · 옛 이름 · 해외 지연 로드 · 출처 표기. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import KR from "@/data/paid/places-kr.json";
import { findAbroadPlaces, findKrPlaces, krPlaceCount } from "@/lib/paid/places";

const lonOf = (q: string) => { const p = findKrPlaces(q)[0]; return p && p.kind === "kr" ? p.lon : NaN; };

describe("국내 출생지", () => {
  it("167곳, 경도는 국내 범위", () => {
    expect(krPlaceCount()).toBe(167);
    for (const p of (KR as { places: { lon: number }[] }).places) { expect(p.lon).toBeGreaterThan(124); expect(p.lon).toBeLessThan(132); }
  });
  it("이름 · 줄기 · 옛 이름으로 찾는다", () => {
    expect(lonOf("서울")).toBeCloseTo(126.9784, 3);
    expect(findKrPlaces("부산광역시")[0]).toMatchObject({ name: "부산광역시" });
    expect(findKrPlaces("마산")[0]).toMatchObject({ name: "창원시" });
    expect(findKrPlaces("화성군")[0]).toMatchObject({ name: "화성시" });
    expect(findKrPlaces("대구 군위군")[0]).toMatchObject({ name: "군위군" });
    expect(findKrPlaces("광주").map(p => (p.kind === "kr" ? p.name : "")).sort()).toEqual(["광주광역시", "광주시"]);
  });
  it("출처 · 가공 표시가 자료에 있다", () => expect((KR as { _source: { source: string; modified: string } })._source.source).toContain("CC BY 4.0"));
});

describe("해외 출생지", () => {
  it("한글 · 다른 한글 · 영문으로 찾고 IANA 시간대를 준다", async () => {
    expect((await findAbroadPlaces("로스앤젤레스"))[0]).toMatchObject({ kind: "abroad", zone: "America/Los_Angeles" });
    expect((await findAbroadPlaces("엘에이"))[0]).toMatchObject({ zone: "America/Los_Angeles" });
    expect((await findAbroadPlaces("sydney"))[0]).toMatchObject({ zone: "Australia/Sydney" });
  });
  it("해외 표는 정적 import하지 않는다(첫 화면 번들 밖)", () => {
    const src = readFileSync("src/lib/paid/places.ts", "utf8");
    expect(src).not.toMatch(/^import .*places-abroad/m);
    expect(src).toMatch(/await import\("@\/data\/paid\/places-abroad\.json"\)/);
  });
});

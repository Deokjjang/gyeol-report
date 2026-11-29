/** paid v1(S1 결정 9): 대한 사화 · 유년 사화를 계산 라이브러리의 운한 계산(horoscope)과 맞댄다. 무작위 120명 × 대한 3 · 유년 3. */
import { describe, expect, it } from "vitest";
import { computeZiweiChart, libraryChart } from "@/lib/ziwei/chart";
import { annualFlow, decadalMutagens, yearGanzhi } from "@/lib/ziwei/horoscope";
import { ZH_BRANCH, ZH_STAR } from "@/lib/ziwei/ids";

let seed = 20261130;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pad = (n: number) => String(n).padStart(2, "0");

describe("대한 · 유년 사화", () => {
  it("그해 간지(1984 = 甲子, 2026 = 丙午)", () => {
    expect(yearGanzhi(1984)).toEqual({ stem: "甲", branch: "子" });
    expect(yearGanzhi(2026)).toEqual({ stem: "丙", branch: "午" });
  });
  it("무작위 120명: 라이브러리 운한과 천간 · 사화 별 · 유년 명궁이 같다", () => {
    let checked = 0;
    for (let i = 0; i < 120; i++) {
      const y = 1935 + Math.floor(rnd() * 80), m = 1 + Math.floor(rnd() * 12), d = 1 + Math.floor(rnd() * 28);
      const time = `${pad(Math.floor(rnd() * 24))}:${pad(Math.floor(rnd() * 60))}`;
      const gender = rnd() < 0.5 ? "MALE" : "FEMALE";
      const chart = computeZiweiChart({ birthDate: `${y}-${pad(m)}-${pad(d)}`, birthTime: time, birthTimeUnknown: false, gender }, "2026-11-30");
      const { chart: lib } = libraryChart(chart.birth.lunar.year, chart.birth.month, chart.birth.day, chart.birth.hourIndex, gender);
      const shift = lib.rawDates.lunarDate.lunarYear - chart.birth.lunar.year; // 운반 해(±60년)면 라이브러리 날짜를 같은 만큼 옮긴다
      for (const k of [1, 3, 5]) {
        const dec = chart.decadals[k];
        const mid = Math.floor((dec.startYear + dec.endYear) / 2);
        const h = lib.horoscope(`${mid + shift}-07-01`);
        expect(h.decadal.heavenlyStem, `대한 ${k}`).toBe(dec.stem);
        expect(decadalMutagens(chart, dec).map(x => x.star)).toEqual(h.decadal.mutagen.map(n => ZH_STAR[n]));
        const year = chart.decadals[0].startYear + 3 + k * 7;
        const a = annualFlow(chart, year), hy = lib.horoscope(`${year + shift}-07-01`);
        expect(hy.yearly.heavenlyStem).toBe(a.stem);
        expect(a.mutagens.map(x => x.star)).toEqual(hy.yearly.mutagen.map(n => ZH_STAR[n]));
        expect(ZH_BRANCH[lib.palaces[hy.yearly.index].earthlyBranch]).toBe(chart.palaces.find(p => p.id === a.lifePalace)!.branch);
        checked++;
      }
    }
    expect(checked).toBe(360);
  }, 180_000);
});

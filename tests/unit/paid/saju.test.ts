/** paid 원국 = 운영 calculateSaju(출생지 모름 = 기본 정책일 때 같아야 한다). 무작위 300명 + 시간 모름 50명. */
import { describe, expect, it } from "vitest";
import { calculateSaju } from "@/lib/saju/calculateSaju";
import { paidSaju } from "@/lib/paid/saju";
import { resolvePaidBirthTime } from "@/lib/paid/time/resolve";

let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pad = (n: number) => String(n).padStart(2, "0");
const strip = (r: ReturnType<typeof calculateSaju>) => ({ pillars: r.pillars, tenGods: r.tenGods, elements: r.elements, yinYang: r.yinYang, relations: r.relations, shinsal: r.shinsal, structure: r.structureAnalysis, notices: r.notices });

describe("paid 원국 = 운영 원국(기본 정책)", () => {
  it("무작위 350명", () => {
    let n = 0;
    for (let i = 0; i < 350; i++) {
      const date = `${1931 + Math.floor(rnd() * 90)}-${pad(1 + Math.floor(rnd() * 12))}-${pad(1 + Math.floor(rnd() * 28))}`;
      const unknown = i >= 300, time = unknown ? null : `${pad(Math.floor(rnd() * 24))}:${pad(Math.floor(rnd() * 60))}`;
      const gender = rnd() < 0.5 ? "MALE" as const : "FEMALE" as const;
      let ops;
      try { ops = calculateSaju({ birthDate: date, ...(time ? { birthTime: time } : {}), birthTimeUnknown: unknown, calendarType: "SOLAR", gender, timezone: "Asia/Seoul" } as never); } catch { continue; }
      const paid = paidSaju(resolvePaidBirthTime({ date, calendar: "solar", time, place: { kind: "unknown" } }), gender);
      expect(strip(paid)).toEqual(strip(ops));
      n++;
    }
    expect(n).toBeGreaterThan(330);
  }, 120_000);
});

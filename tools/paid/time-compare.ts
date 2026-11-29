/**
 * paid v1 P1-8 시간 모듈 대조표(API 0). 실행:
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/time-compare.ts <국내 시·군 표 json> <출력 폴더>
 * - 엔진: src/lib/paid/time(운영 하위 함수 + 출생지 정책). 방식 넷: 시계 그대로 · 기존 책(127.5°) · 출생지 경도 · 출생지 경도 + 균시차(NOAA 식).
 * - 오라클(엔진과 독립): 법정 시각 → UTC는 Intl(IANA)을 직접 읽고, 평균태양시 = UTC + 경도/15시간,
 *   진태양시 = astronomy-engine 태양 시간각 + 12시간. 기둥은 tests/oracle/oracle.ts(율리우스일 · 태양 황경).
 * - 무작위 표본: 국내 1930~2025년 3,000명(시·군 고르게) — 안내 줄이 붙는 비율, 기존 책과 기둥이 달라지는 비율.
 */
import * as Astronomy from "astronomy-engine";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dayHourPillars, yearMonthPillars } from "../../tests/oracle/oracle";
import { equationOfTimeMinutes } from "@/lib/saju/solarTime";
import type { BirthPlace } from "@/lib/paid/time/policy";
import { METHOD_LABEL, resolvePaidBirthTime, type MethodId, type PaidBirthInput } from "@/lib/paid/time/resolve";

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const [tablePath, outDir] = process.argv.slice(2);
if (!tablePath || !outDir) throw new Error("usage: time-compare.ts <kr-table.json> <outDir>");

// ── 오라클: 임의 시간대 법정 시각 → UTC(엔진 solarTime.ts를 쓰지 않는다) ─────────────
const fmts = new Map<string, Intl.DateTimeFormat>();
function wallOf(utcMs: number, zone: string): number {
  let f = fmts.get(zone);
  if (!f) { f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }); fmts.set(zone, f); }
  const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map(x => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
function oracleUtc(date: string, time: string, zone: string): { utcMs: number; offset: number } {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const offs = [...new Set([-2 * DAY, 0, 2 * DAY].map(s => wallOf(wall + s, zone) - (wall + s)))];
  const hits = offs.map(o => wall - o).filter(u => wallOf(u, zone) === wall).sort((a, b) => a - b);
  const utcMs = hits.length ? hits[0] : wall - offs[0];
  return { utcMs, offset: (wallOf(utcMs, zone) - utcMs) / MIN };
}
function apparentEotMinutes(utcMs: number, lat: number, lon: number): number {
  const ha = Astronomy.HourAngle(Astronomy.Body.Sun, new Date(utcMs), new Astronomy.Observer(lat, lon, 0));
  const apparent = (ha + 12) % 24;
  const mean = (((utcMs / HOUR + lon / 15) % 24) + 24) % 24;
  let d = (apparent - mean) * 60;
  if (d > 720) d -= 1440; if (d < -720) d += 1440;
  return d;
}
const hm = (ms: number) => new Date(ms).toISOString().slice(11, 16);
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

type Case = { id: string; label: string; date: string; time: string | null; place: BirthPlace; expect?: string };
const kr = (code: string, sido: string, name: string, lat: number, lon: number): BirthPlace => ({ kind: "kr", code, sido, name, lat, lon });
const abroad = (id: number, country: string, name: string, lat: number, lon: number, zone: string): BirthPlace => ({ kind: "abroad", id, country, name, lat, lon, zone });
// 좌표: GeoNames(CC BY 4.0) — 특별·광역시는 도시 점(PPLC/PPLA), 시·군은 ADM2 점, 해외는 cities15000.
const SEOUL = kr("11", "서울", "서울특별시", 37.566, 126.9784);
const BUSAN = kr("21", "부산", "부산광역시", 35.10168, 129.03004);
const GWANGJU = kr("24", "광주", "광주광역시", 35.15472, 126.91556);
const CASES: readonly Case[] = [
  { id: "P1", label: "표준 인물 P1", date: "1999-03-14", time: "08:20", place: SEOUL },
  { id: "P2", label: "표준 인물 P2(자시 경계)", date: "2001-11-02", time: "23:40", place: BUSAN },
  { id: "P3", label: "표준 인물 P3(시간 모름)", date: "1996-07-27", time: null, place: GWANGJU },
  { id: "P4", label: "표준 인물 P4(해외)", date: "1998-05-09", time: "14:10", place: abroad(5368361, "US", "로스앤젤레스", 34.05223, -118.24368, "America/Los_Angeles") },
  { id: "T1", label: "시간 시험(UTC+8:30 + 서머타임)", date: "1958-08-15", time: "06:50", place: SEOUL, expect: "S1 추론: 甲子일 丁卯시" },
  { id: "T2", label: "시간 시험(서머타임 UTC+10)", date: "1987-07-01", time: "00:20", place: SEOUL, expect: "S1 추론: 庚戌일 丁亥시" },
  { id: "E1", label: "균시차 +16분(11월)", date: "2000-11-03", time: "09:20", place: SEOUL },
  { id: "E2", label: "경도 +6분(부산, 2월 균시차 −14분)", date: "2010-02-11", time: "11:29", place: BUSAN },
  { id: "E3", label: "균시차로 날이 바뀜(목포 23시대)", date: "1985-11-01", time: "23:25", place: kr("36010", "전남", "목포시", 34.81226, 126.39179) },
  { id: "E4", label: "경도로 시진이 바뀜(강릉)", date: "1990-05-14", time: "07:27", place: kr("32030", "강원", "강릉시", 37.7519, 128.87825) },
  { id: "E5", label: "바뀌지 않는 대조군(제주)", date: "2023-03-21", time: "05:00", place: kr("39010", "제주", "제주시", 33.44223, 126.52926) },
  { id: "O1", label: "해외 뉴욕(겨울)", date: "1975-12-25", time: "07:10", place: abroad(5128581, "US", "뉴욕", 40.71427, -74.00597, "America/New_York") },
  { id: "O2", label: "해외 시드니(남반구 겨울)", date: "2002-06-30", time: "22:50", place: abroad(2147714, "AU", "시드니", -33.86785, 151.20732, "Australia/Sydney") },
];

type Row = Record<string, unknown>;
const rows: Row[] = [];
let oracleMismatch = 0, oracleChecks = 0;
for (const c of CASES) {
  const input: PaidBirthInput = { date: c.date, calendar: "solar", time: c.time, place: c.place };
  const r = resolvePaidBirthTime(input);
  const row: Row = { id: c.id, label: c.label, input: `${c.date} ${c.time ?? "시간 모름"} ${c.place.kind === "unknown" ? "출생지 모름" : c.place.name}`, pillars: r.pillars, notes: [...r.chartLines, ...r.notes], expect: c.expect };
  if (r.methods && c.time && c.place.kind !== "unknown") {
    const zone = c.place.kind === "kr" ? "Asia/Seoul" : c.place.zone;
    const o = oracleUtc(c.date, c.time, zone);
    const meanWall = o.utcMs + Math.round(c.place.lon * 240) * 1000;
    const eotO = apparentEotMinutes(o.utcMs, c.place.lat, c.place.lon);
    const appWall = meanWall + Math.round(eotO * 60) * 1000;
    const om = dayHourPillars(meanWall, "unified"), oa = dayHourPillars(appWall, "unified"), oy = yearMonthPillars(o.utcMs);
    const oSeoul = oracleUtc(c.date, c.time, "Asia/Seoul"), oe = dayHourPillars(oSeoul.utcMs + 127.5 * 240_000, "unified");
    const checks: [string, string, string][] = [
      ["place", `${r.methods.place.day}${r.methods.place.hour}`, `${om.day}${om.hour}`],
      ["placeEot", `${r.methods.placeEot.day}${r.methods.placeEot.hour}`, `${oa.day}${oa.hour}`],
      ["existing", `${r.methods.existing.day}${r.methods.existing.hour}`, `${oe.day}${oe.hour}`],
      ["year·month", `${r.pillars.year}${r.pillars.month}`, `${oy.year}${oy.month}`],
    ];
    for (const [, a, b] of checks) { oracleChecks++; if (a !== b) oracleMismatch++; }
    Object.assign(row, {
      utcOffset: o.offset, eotEngine: Math.round(equationOfTimeMinutes(o.utcMs) * 10) / 10, eotOracle: Math.round(eotO * 10) / 10,
      methods: r.methods, oracle: { mean: `${ymd(meanWall)} ${hm(meanWall)} ${om.day}일 ${om.hour}시`, apparent: `${ymd(appWall)} ${hm(appWall)} ${oa.day}일 ${oa.hour}시`, yearMonth: `${oy.year} ${oy.month}` },
      oracleChecks: checks.map(([k, a, b]) => ({ k, engine: a, oracle: b, same: a === b })), timeVaries: r.timeVaries,
    });
  }
  rows.push(row);
}

// ── 무작위 표본(국내) ─────────────────────────────────────────────
type KrRow = { sido: string; name: string; kind: string; lon: number; lat: number; code: string };
const table = (JSON.parse(readFileSync(tablePath, "utf8")) as KrRow[]).filter(x => x.kind === "시" || x.kind === "군");
let seed = 20261130;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const N = 3000;
const stat = { n: 0, timeVaries: 0, timeVariesNoClock: 0, existingDiff: 0, existingDiffDay: 0, eotFlip: 0, clockDiff: 0, seoulN: 0, seoulExistingDiff: 0 };
const from = Date.UTC(1930, 0, 1), to = Date.UTC(2025, 11, 31);
for (let i = 0; i < N; i++) {
  const day = ymd(from + Math.floor(rnd() * ((to - from) / DAY)) * DAY);
  const t = `${String(Math.floor(rnd() * 24)).padStart(2, "0")}:${String(Math.floor(rnd() * 60)).padStart(2, "0")}`;
  const p = table[Math.floor(rnd() * table.length)];
  const seoul = i % 5 === 0;
  const place = seoul ? SEOUL : kr(p.code, p.sido, p.name, p.lat, p.lon);
  let r;
  try { r = resolvePaidBirthTime({ date: day, calendar: "solar", time: t, place }); } catch { continue; }
  const m = r.methods!;
  stat.n++;
  if (r.timeVaries) stat.timeVaries++;
  if (new Set([m.existing, m.place, m.placeEot].map(x => `${x.day}|${x.hour}`)).size > 1) stat.timeVariesNoClock++;
  if (m.place.day !== m.existing.day || m.place.hour !== m.existing.hour) { stat.existingDiff++; if (seoul) stat.seoulExistingDiff++; }
  if (m.place.day !== m.existing.day) stat.existingDiffDay++;
  if (m.place.day !== m.placeEot.day || m.place.hour !== m.placeEot.hour) stat.eotFlip++;
  if (m.place.day !== m.clock.day || m.place.hour !== m.clock.hour) stat.clockDiff++;
  if (seoul) stat.seoulN++;
}

// ── 출력 ─────────────────────────────────────────────────────────
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "time-compare.json"), JSON.stringify({ generatedBy: "tools/paid/time-compare.ts", oracleChecks, oracleMismatch, cases: rows, sample: stat }, null, 2));
const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(1)}% (${a}/${b})`;
const cell = (m: { solarDate: string; solarTime: string; day: string; hour: string }) => `${m.solarDate.slice(5)} ${m.solarTime} · ${m.day}일 ${m.hour}시`;
const lines: string[] = [
  "# 시간 모듈 대조표 (P1-8, API 0)", "",
  `생성: tools/paid/time-compare.ts. 엔진 = src/lib/paid/time(운영 하위 함수 + 출생지 정책). 오라클 = 엔진과 독립(Intl 시간대 · astronomy-engine 태양 시간각 · 율리우스일). 오라클 대조 ${oracleChecks}칸 중 다름 ${oracleMismatch}.`, "",
  "| 사례 | 입력 | 법정 UTC± | 기존 책(127.5°) | 시계 그대로 | **출생지 경도(채택)** | 출생지 + 균시차 | 균시차 엔진/오라클(분) | 오라클 같음 | 4기둥(채택) | 안내 |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
];
for (const r of rows) {
  const m = r.methods as Record<MethodId, { solarDate: string; solarTime: string; day: string; hour: string }> | undefined;
  const p = r.pillars as { year: string; month: string; day: string; hour?: string };
  const four = `${p.year} ${p.month} ${p.day} ${p.hour ?? "—"}`;
  const oc = r.oracleChecks as { k: string; same: boolean }[] | undefined;
  const ok = oc ? (oc.every(x => x.same) ? `${oc.length}/${oc.length}` : `다름: ${oc.filter(x => !x.same).map(x => x.k).join(",")}`) : "—";
  const note = (r.notes as string[]).join(" ") || "—";
  if (!m) { lines.push(`| ${r.id} ${r.label} | ${r.input} | — | — | — | — | — | — | — | ${four} | ${note} |`); continue; }
  const off = r.utcOffset as number;
  lines.push(`| ${r.id} ${r.label} | ${r.input} | ${off >= 0 ? "+" : ""}${Math.trunc(off / 60)}:${String(Math.abs(off % 60)).padStart(2, "0")} | ${cell(m.existing)} | ${cell(m.clock)} | **${cell(m.place)}** | ${cell(m.placeEot)} | ${r.eotEngine} / ${r.eotOracle} | ${ok} | ${four} | ${note}${r.expect ? ` (${r.expect})` : ""} |`);
}
lines.push("", `## 무작위 표본 (국내 ${stat.n}명, 1930~2025년, 시·군 ${table.length}곳 고르게 + 5명 중 1명 서울)`, "",
  "| 지표 | 비율 |", "| --- | --- |",
  `| 안내 줄이 붙음 — 안 A: 네 방식(시계 그대로 포함) 중 일주·시주가 갈림 | ${pct(stat.timeVaries, stat.n)} |`,
  `| 안내 줄이 붙음 — 안 B: 세 방식(기존 책 · 출생지 · 출생지+균시차)만 | ${pct(stat.timeVariesNoClock, stat.n)} |`,
  `| 기존 책(127.5°)과 일주·시주가 달라짐 → 이유 한 줄 | ${pct(stat.existingDiff, stat.n)} (그중 일주 ${stat.existingDiffDay}) |`,
  `| 서울 출생만: 기존 책과 달라짐 | ${pct(stat.seoulExistingDiff, stat.seoulN)} |`,
  `| 균시차를 켜면 바뀜 | ${pct(stat.eotFlip, stat.n)} |`,
  `| 시계 그대로 읽은 앱과 다름 | ${pct(stat.clockDiff, stat.n)} |`, "",
  `방식 이름: ${Object.entries(METHOD_LABEL).map(([k, v]) => `${k} = ${v}`).join(" · ")}.`);
writeFileSync(join(outDir, "time-compare.md"), lines.join("\n") + "\n");
console.log(`oracle ${oracleChecks - oracleMismatch}/${oracleChecks} same; sample`, stat);

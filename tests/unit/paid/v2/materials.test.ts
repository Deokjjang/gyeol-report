// MAT-2a 3 · 4 → MAT-2a.1 → MAT-3.1 v2 재료 — 불러오기(서버 전용) · 행별 목표 수(MATERIALS-02 §1.1 — 장면만 센다, 쓰는 법은 장면 짝으로 따로 · R1 위로 한 줄 16 · T1 돈 · 컨디션 88) · 검사기(checkFolder) 문제 0 · 화면 묶음에 안 실림.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MATERIAL_FILES, TAROT_FILES, materials, tarotCardV2, unitsOf } from "../../../../src/lib/paid/v2/materials";
import { ALONE_HOME, NOT_ROW_FILES, QUIET_WORD, R1_KEYS, checkFolder, knowledgeIndex } from "../../../../src/lib/paid/v2/materialsCheck";
import { PAID_V2_TAROT_VERSION, SEAT_DOMAINS, SHINSAL_DOMAINS, SITUATIONS, TAROT_FIELDS, V2_FACETS, V2_GROUPS, V2_RELATIONS, V2_SEATS, V2_SHINSAL, V2_STAGES, V2_TEN_GODS, situationOf } from "../../../../src/data/paid/v2/schema";

const DIR = "src/data/paid/v2";
/** PKG-1: 씨앗(seeds.json)은 재료 행 파일이 아니다 — 행 파일 목록에서 뺀다(꼴은 pkg1.test). */
const jsonFiles = readdirSync(DIR).filter(f => f.endsWith(".json") && !NOT_ROW_FILES.has(f)).sort();

describe("불러오기 — 서버 전용", () => {
  it("materials.ts는 import \"server-only\"로 시작하고, 폴더의 json 16개를 모두 싣는다(MAT-3.1 r1-rest-face · MAT-3.2 p1-period · p1s-money 더함)", () => {
    expect(readFileSync("src/lib/paid/v2/materials.ts", "utf8").startsWith('import "server-only";')).toBe(true);
    expect([...Object.keys(MATERIAL_FILES), ...Object.keys(TAROT_FILES)].map(n => `${n}.json`).sort()).toEqual(jsonFiles);
    expect(jsonFiles).toHaveLength(16);
  });
  it("재료 json을 import하는 곳은 materials.ts 하나 · 재료 불러오기를 import하는 클라이언트 부품 0", () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : []; });
    const src = walk("src"), importsJson = src.filter(p => /data\/paid\/v2\/[\w-]+\.json/.test(readFileSync(p, "utf8")));
    expect(importsJson).toEqual(["src/lib/paid/v2/materials.ts"]);
    const clientUsers = src.filter(p => { const t = readFileSync(p, "utf8"); return /^["']use client["']/m.test(t) && /paid\/v2\/materials["']|data\/paid\/v2/.test(t); });
    expect(clientUsers).toEqual([]);
  });
});

describe("행별 목표 수(MATERIALS-02 §1.1 신년운 열 — 장면 수 · 쓰는 법은 짝)", () => {
  const m = materials(), count = (row: keyof typeof m.byRow, f: (u: (typeof m.units)[number]) => boolean = () => true) => m.byRow[row].filter(f).length;
  const scene = (u: (typeof m.units)[number]) => u.kind === "장면";
  it("P1 장면 202 = 십성 10 × (일 · 돈 · 공부 · 연애 · 관계 · 혼자 1 + 결혼 6 + 컨디션 6 + 해 · 달 2) + 식상생재 돈 2(MAT-3.2 SELECT-03 §3)", () => {
    expect(count("P1", scene)).toBe(202);
    const money2 = new Set(["食神", "傷官"]);
    for (const t of V2_TEN_GODS) {
      expect(count("P1", u => scene(u) && u.key === t && u.domain === "marriage")).toBe(6); expect(count("P1", u => scene(u) && u.key === t && u.domain === "condition")).toBe(6);
      for (const d of ["work", "money", "study", "love", "relationships", "alone"]) expect(count("P1", u => scene(u) && u.key === t && u.domain === d)).toBe(d === "money" && money2.has(t) ? 2 : 1);
      // 해 · 달 장면(MAT-3.2): 영역 없는 common · 조건 없음 · 쓰는 법 짝 없음 — 옛 장면(knowledge-v5) 자리를 v2로.
      const per = m.byRow.P1.filter(u => u.key === t && u.domain === "common");
      expect(per.map(u => u.id).sort()).toEqual([`p1.${t}.period.1`, `p1.${t}.period.2`]);
      expect(per.every(u => u.kind === "장면" && Object.values(u.requires).every(v => v === "any"))).toBe(true);
    }
  });
  it("쓰는 법(MAT-2a.1 장면 나누기): P행에서 장면 하나에 많아야 하나, id = 장면 id + .use · 같은 칸", () => {
    for (const row of ["P1", "P2", "P3", "P4", "P1s"] as const) {
      const ids = new Map(m.byRow[row].map(u => [u.id, u] as const));
      for (const u of m.byRow[row].filter(x => x.kind === "쓰는 법")) {
        const sc = ids.get(u.id.replace(/\.use$/, ""));
        expect(u.id.endsWith(".use") && sc?.kind === "장면", u.id).toBe(true);
        expect([u.key, u.seat, u.domain, JSON.stringify(u.requires)]).toEqual([sc!.key, sc!.seat, sc!.domain, JSON.stringify(sc!.requires)]);
      }
    }
  });
  it("P2 144 = 관계 9 × 자리 4 × (뜻 1 + 그 자리 영역 장면 3)", () => {
    expect(count("P2", u => u.kind !== "쓰는 법")).toBe(144);
    for (const r of V2_RELATIONS) for (const s of V2_SEATS) {
      expect(unitsOf("P2", r, { seat: s, kind: "뜻" })).toHaveLength(1);
      const sc = unitsOf("P2", r, { seat: s, kind: "장면" }); expect(sc).toHaveLength(3);
      for (const u of sc) expect(SEAT_DOMAINS[s]).toContain(u.domain);
    }
  });
  it("P3 54 = 신살 6 × (뜻 1 + 닿는 영역 2 × 장면 4)", () => {
    expect(count("P3", u => u.kind !== "쓰는 법")).toBe(54);
    for (const k of V2_SHINSAL) { expect(unitsOf("P3", k, { kind: "뜻" })).toHaveLength(1); for (const d of SHINSAL_DOMAINS[k]) expect(unitsOf("P3", k, { kind: "장면", domain: d })).toHaveLength(4); }
  });
  it("P4 60 = 12운성 × (뜻 1 + 컨디션 장면 2 + 일 장면 2)", () => {
    expect(count("P4", u => u.kind !== "쓰는 법")).toBe(60);
    for (const k of V2_STAGES) { expect(unitsOf("P4", k, { kind: "뜻" })).toHaveLength(1); expect(unitsOf("P4", k, { domain: "condition", kind: "장면" })).toHaveLength(2); expect(unitsOf("P4", k, { domain: "work", kind: "장면" })).toHaveLength(2); }
  });
  it("P1s 120 = 묶음 5 × 상황 9 × 장면 2 + 묶음 5 × 일 상태 6 × 돈 장면 1(MAT-3.2 SELECT-03 §3)", () => {
    expect(count("P1s", scene)).toBe(120);
    for (const g of V2_GROUPS) for (const s of SITUATIONS) {
      const us = unitsOf("P1s", `${g}@${s}`, { kind: "장면" });
      expect(us.filter(u => u.domain !== "money")).toHaveLength(2);
      expect(us.filter(u => u.domain === "money")).toHaveLength(s.startsWith("status:") ? 1 : 0);
    }
  });
  it("M6 200 = 면 20 × 극 2 × 묶음 5 × 쓰는 법 1 · 기간 「세운」(MATERIALS-03 §2)", () => {
    expect(count("M6")).toBe(200);
    expect(m.byRow.M6.every(u => u.period === "세운")).toBe(true);
    for (const f of V2_FACETS) for (const p of ["high", "low"]) for (const g of V2_GROUPS) expect(unitsOf("M6", `${f}:${p}@${g}`)).toHaveLength(1);
  });
  it("C1 신년운 개념 37 × (공통 1 + 맞는 상황 4 이상 — 일 상태 1 · 연애 상태 1 이상)", () => {
    for (const k of [...V2_TEN_GODS, ...V2_RELATIONS, ...V2_SHINSAL, ...V2_STAGES]) {
      const sits = unitsOf("C1", k).map(u => situationOf(u.requires));
      expect(sits.filter(s => s === "공통")).toHaveLength(1);
      const own = new Set(sits.filter(s => s && s !== "공통"));
      expect(own.size).toBeGreaterThanOrEqual(4);
      expect([...own].some(s => String(s).startsWith("status:"))).toBe(true);
      expect([...own].some(s => String(s).startsWith("love:"))).toBe(true);
    }
  });
  it("R1 16 = 쉬어 갈 신호 8(충 · 형 · 겁재 · 편관 · 병 · 사 · 묘 · 절) × 2 · 강점 · 출처 칸(MAT-3.1 · SELECT-02 §4)", () => {
    expect(count("R1")).toBe(16);
    for (const k of R1_KEYS) expect(unitsOf("R1", k, { kind: "강점" }), k).toHaveLength(2);
    expect(m.byRow.R1.every(u => u.source.some(s => s.startsWith("foundation:")))).toBe(true);
  });
  it("T1 418 = 22장(0~21 한 번씩) × 정/역 9칸(돈 · 컨디션 더함 — 88) + 이름 한 줄 뜻 — 이름은 tarot-major.json 그대로 · 판 paid-v2-tarot-2", () => {
    expect(m.tarot.map(c => c.n)).toEqual([...Array(22).keys()]);
    expect(TAROT_FIELDS).toHaveLength(9);
    const texts = m.tarot.flatMap(c => [c.nameLine, ...(["upright", "reversed"] as const).flatMap(side => TAROT_FIELDS.map(f => c[side][f]))]);
    expect(texts.filter(t => t.length > 0)).toHaveLength(418);
    expect(m.tarot.flatMap(c => [c.upright.money, c.upright.condition, c.reversed.money, c.reversed.condition]).filter(t => t.length >= 30)).toHaveLength(88);
    expect(PAID_V2_TAROT_VERSION).toBe("paid-v2-tarot-2");
    for (const f of ["t1-tarot-1", "t1-tarot-2", "t1-tarot-3"]) expect((TAROT_FILES[f] as { version: string }).version).toBe(PAID_V2_TAROT_VERSION);
    const major = JSON.parse(readFileSync("src/data/paid/tarot-major.json", "utf8")).cards as { n: number; ko: string; en: string }[];
    for (const c of m.tarot) expect([c.ko, c.en]).toEqual([major[c.n].ko, major[c.n].en]);
    expect(tarotCardV2(15).ko).toBe("악마");
  });
});

describe("검사기 — 폴더 전부 문제 0(MAT-2a.1 새 검사기: 4층 · 경계 · 재료 꼴 · 되풀이 상한 · 행 모양 · 타로 세 규칙 + MAT-3.1 두 꼴 · R1 · 돈 · 컨디션 칸)", () => {
  it("MAT-3.1 두 꼴(「혼자 사는」 전제 · 「조용」 낱말)은 재료 전부(타로 포함)에서 0", () => {
    const m = materials();
    const texts = [...m.units.map(u => [u.id, u.text] as const), ...m.tarot.flatMap(c => [[`t1.${c.n}.nameLine`, c.nameLine] as const, ...(["upright", "reversed"] as const).flatMap(side => TAROT_FIELDS.map(f => [`t1.${c.n}.${side}.${f}`, c[side][f]] as const))])];
    expect(texts.filter(([, t]) => ALONE_HOME.test(t)).map(([id]) => id)).toEqual([]);
    expect(texts.filter(([, t]) => QUIET_WORD.test(t)).map(([id]) => id)).toEqual([]);
  });
  it("행 파일 11 · 타로 파일 3", () => {
    const problems = checkFolder(DIR, { index: knowledgeIndex() });
    expect(problems.map(p => `${p.file} ${p.id} [${p.check}] ${p.why}`)).toEqual([]);
  }, 120_000);
  it("id는 폴더 전체에서 한 번씩", () => {
    const ids = materials().units.map(u => u.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// MAT-2a 3 · 4 → MAT-2a.1 v2 재료 — 불러오기(서버 전용) · 행별 목표 수(MATERIALS-02 §1.1 — 장면만 센다, 쓰는 법은 장면 짝으로 따로) · 검사기(checkFolder) 문제 0 · 화면 묶음에 안 실림.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MATERIAL_FILES, TAROT_FILES, materials, tarotCardV2, unitsOf } from "../../../../src/lib/paid/v2/materials";
import { checkFolder, knowledgeIndex } from "../../../../src/lib/paid/v2/materialsCheck";
import { SEAT_DOMAINS, SHINSAL_DOMAINS, SITUATIONS, V2_FACETS, V2_GROUPS, V2_RELATIONS, V2_SEATS, V2_SHINSAL, V2_STAGES, V2_TEN_GODS, situationOf } from "../../../../src/data/paid/v2/schema";

const DIR = "src/data/paid/v2";
const jsonFiles = readdirSync(DIR).filter(f => f.endsWith(".json")).sort();

describe("불러오기 — 서버 전용", () => {
  it("materials.ts는 import \"server-only\"로 시작하고, 폴더의 json 13개를 모두 싣는다", () => {
    expect(readFileSync("src/lib/paid/v2/materials.ts", "utf8").startsWith('import "server-only";')).toBe(true);
    expect([...Object.keys(MATERIAL_FILES), ...Object.keys(TAROT_FILES)].map(n => `${n}.json`).sort()).toEqual(jsonFiles);
    expect(jsonFiles).toHaveLength(13);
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
  it("P1 장면 180 = 십성 10 × (일 · 돈 · 공부 · 연애 · 관계 · 혼자 1 + 결혼 6 + 컨디션 6)", () => {
    expect(count("P1", scene)).toBe(180);
    for (const t of V2_TEN_GODS) { expect(count("P1", u => scene(u) && u.key === t && u.domain === "marriage")).toBe(6); expect(count("P1", u => scene(u) && u.key === t && u.domain === "condition")).toBe(6); for (const d of ["work", "money", "study", "love", "relationships", "alone"]) expect(count("P1", u => scene(u) && u.key === t && u.domain === d)).toBe(1); }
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
  it("P1s 90 = 묶음 5 × 상황 9 × 장면 2", () => {
    expect(count("P1s", scene)).toBe(90);
    for (const g of V2_GROUPS) for (const s of SITUATIONS) expect(unitsOf("P1s", `${g}@${s}`, { kind: "장면" })).toHaveLength(2);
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
  it("T1 330 = 22장(0~21 한 번씩) × 정/역 7칸 + 이름 한 줄 뜻 — 이름은 tarot-major.json 그대로", () => {
    expect(m.tarot.map(c => c.n)).toEqual([...Array(22).keys()]);
    const major = JSON.parse(readFileSync("src/data/paid/tarot-major.json", "utf8")).cards as { n: number; ko: string; en: string }[];
    for (const c of m.tarot) expect([c.ko, c.en]).toEqual([major[c.n].ko, major[c.n].en]);
    expect(tarotCardV2(15).ko).toBe("악마");
  });
});

describe("검사기 — 폴더 전부 문제 0(MAT-2a.1 새 검사기: 4층 · 경계 · 재료 꼴 · 되풀이 상한 · 행 모양 · 타로 세 규칙)", () => {
  it("행 파일 10 · 타로 파일 3", () => {
    const problems = checkFolder(DIR, { index: knowledgeIndex() });
    expect(problems.map(p => `${p.file} ${p.id} [${p.check}] ${p.why}`)).toEqual([]);
  }, 120_000);
  it("id는 폴더 전체에서 한 번씩", () => {
    const ids = materials().units.map(u => u.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

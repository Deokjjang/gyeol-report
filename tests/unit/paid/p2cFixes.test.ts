/** P2-B 답(2026-12-03) 0장 · 1장 · 2장 2번 — 호출 0. 측정 글감 구간 함수 · 「~에 가까움」 글 · 검수 키 · MBTI 강점 해요체 · 필수 주제. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson } from "@/lib/paid/assemble";
import { mapDrafts } from "@/lib/paid/cards/build";
import { leanBand } from "@/lib/paid/measure/read";
import { findPerson } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { fixText, REVIEWED_KEYS, TEXT_FIXES } from "@/lib/paid/review";
import { writerKnowledge } from "@/lib/writer/publish";
import MEASURE_LINES from "@/data/paid/measure-lines.json";
import MAP_NEAR from "@/data/paid/map-near.json";
import STRENGTHS from "@/data/paid/knowledge/mbti-strengths.json";
import type { MeasureReading } from "@/lib/paid/measure/read";
import { FACET_IDS } from "@/lib/paid/measure/snapshot";

const kv = writerKnowledge().version, AS_OF = "2026-12-03", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
type Mild = { facet: string; pole: string; band: string; meaning: string; good: string; overuse: string; scene: string | null; from: string[] };
const MILD = (MEASURE_LINES as unknown as { mild: Mild[] }).mild;

describe("0장 — 측정 글감은 v4 구간 함수로: 뚜렷(80 이상)은 양 끝 글감, 조금(60~79)은 mild", () => {
  it("mild 40줄: 낮음 20-39 · 높음 60-79 구간에서만, dist 20-39 과사용은 direct[0]이 아니다", () => {
    expect(MILD.length).toBe(40);
    for (const x of MILD) {
      expect(x.band).toBe(x.pole === "low" ? "20-39" : "60-79");
      for (const f of x.from) expect(f.startsWith(`facets.${x.facet}.bands.${x.band}.`), f).toBe(true);
    }
    const dist = MILD.find(x => x.facet === "dist" && x.pole === "low")!;
    expect(dist.from).not.toContain("facets.dist.bands.20-39.direct[0]");
    expect(dist.overuse).not.toContain("반쯤 정리하고 오는데");
  });
  it("연애 P1: 거리 26%(기운 쪽 74) · 회복 74%는 mild 글, 분위기 80%는 양 끝 글", () => {
    const m = buildProductBook(parseProductSpec("love:P1"), AS_OF, kv, dims).m;
    const card = (f: string) => m.cards.find(c => c.lens === "measureSelf" && c.key === `facet:${f}`)!;
    expect(leanBand(26)).toBe("slight");
    expect(card("dist").review).toEqual(["measure-lines:dist:low:mild"]);
    expect(card("dist").meaning).toBe(MILD.find(x => x.facet === "dist" && x.pole === "low")!.meaning);
    expect(card("cope").review).toEqual(["measure-lines:cope:high:mild"]);
    expect(card("cope").meaning).not.toContain("웃음이 회복 그 자체");
    expect(card("mood").review).toEqual(["measure-lines:mood:high"]);
    for (const f of ["dist", "cope", "mood"]) expect(Boolean(card(f).draft), f).toBe(false);
  }, 60_000);
  it("P1 공감 74%는 mild 키 — P2-C 답 1장으로 통과(글감까지 간다)", () => {
    const m = assemblePerson(findPerson("P1")!, AS_OF, kv);
    const emp = m.cards.find(c => c.lens === "measureSelf" && c.key === "facet:emp")!;
    expect(emp.review).toEqual(["measure-lines:emp:high:mild"]);
    expect(REVIEWED_KEYS.has("measure-lines:emp:high:mild")).toBe(true);
    expect(emp.draft).toBeFalsy();
    expect(emp.meaning).toBe(MILD.find(x => x.facet === "emp" && x.pole === "high")!.meaning);
  });
});

describe("1장 — 「~에 가까움」은 가운데 면 문장을 뺀 글(어느 면이 가운데인지에 따라)", () => {
  const reading = (v: Record<string, number>): MeasureReading => ({ facets: Object.fromEntries(FACET_IDS.map(f => [f, { self: f in v ? { pct: v[f], pole: "+" } : null, others: null, gap: null }])) } as unknown as MeasureReading);
  const card = (v: Record<string, number>, key: string) => mapDrafts(reading(v), { db: "t", version: "t" }).self.find(c => c.key === key)!;
  it("안정형 · 거리 가운데(P4 확인 40 · 거리 53) = 설계 · 검수 창 글(통과)", () => {
    const c = card({ check: 40, dist: 53 }, "map:attachment");
    expect(c.name).toBe("가까운 관계 지도: 안정형에 가까움");
    expect(c.meaning).toBe("답장이 늦어도 바쁜가 보다 하고 넘기는 편이에요. 그래서 곁에 있으면 숨 쉬기 편해요. 다만 상대가 불안해할 때 그 마음을 놓칠 수 있어요.");
    expect(c.review).toEqual(["paid:map-near:attach.secure.dist-mid"]);
    expect(REVIEWED_KEYS.has("paid:map-near:attach.secure.dist-mid")).toBe(true);
    expect(c.meaning).not.toContain("망설임 없이 기대요");
  });
  it("안정형 · 확인 가운데는 따로(확인 문장 없음 — P2-B 답 초안 → P2-C 답 1장 통과)", () => {
    const c = card({ check: 50, dist: 30 }, "map:attachment");
    expect(c.review).toEqual(["paid:map-near:attach.secure.check-mid"]);
    expect(c.meaning).not.toContain("답장이 늦어도");
    expect(REVIEWED_KEYS.has(c.review![0])).toBe(true);
  });
  it("「가까움」이 생기는 칸은 8(안정형 2 · 불안형 · 회피형 · 공격형 · 수비형 · 유유자적 2), 다 글이 있다 — 불안-회피형 · 전천후는 생기지 않는다", () => {
    const seen = new Set<string>();
    for (const a of [20, 30, 40, 50, 60, 70, 80]) for (const b of [20, 30, 40, 50, 60, 70, 80]) {
      for (const [key, v] of [["map:attachment", { check: a, dist: b }], ["map:focus", { gain: a, guard: b }]] as const) {
        const c = card(v, key);
        if (!c.name.includes("에 가까움")) continue;
        seen.add(c.review![0]);
        expect(c.meaning.length, c.review![0]).toBeGreaterThan(0);
      }
    }
    const near = MAP_NEAR as unknown as Record<"attach" | "focus" | "attachOthers", Record<string, Record<string, unknown>>>;
    const all = (["attach", "focus"] as const).flatMap(sec => Object.entries(near[sec]).flatMap(([t, x]) => Object.keys(x).map(m => `paid:map-near:${sec}.${t}.${m}`)));
    expect([...seen].sort()).toEqual(all.sort());
    expect(all.length).toBe(8);
  });
  it("안정형(가까움 아님)은 뱅크 안정형 문장 그대로 — 통과", () => {
    const c = card({ check: 30, dist: 30 }, "map:attachment");
    expect(c.review).toEqual(["bank:attach.secure.self[0]"]);
    expect(REVIEWED_KEYS.has("bank:attach.secure.self[0]")).toBe(true);
  });
});

describe("1장 — 검수 키 · MBTI 강점 해요체", () => {
  it("P2-B 답 1장의 통과 키가 reviewed.json에 있다", () => {
    for (const key of ["measure-lines:mood:high", "measure-lines:dist:low", "measure-lines:cope:high", "measure-lines:check:low", "measure-lines:cope:low", "measure-lines:dist:high", "measure-lines:guard:high", "measure-lines:guard:low", "measure-lines:lead:low", "measure-lines:mood:low", "measure-lines:worry:high", "measure-lines:worry:low",
      "measure-lines:dist:low:mild", "measure-lines:cope:high:mild"]) expect(REVIEWED_KEYS.has(key), key).toBe(true);
    for (const t of (STRENGTHS as { items: { type: string }[] }).items) expect(REVIEWED_KEYS.has(`paid:mbti-strengths:${t.type}`), t.type).toBe(true);
  });
  it("16유형 강점 64칸이 모두 해요체(「니다」로 끝나는 문장 0), 뜻은 그대로(문장 수 같음)", () => {
    const items = (STRENGTHS as { items: { type: string; strengths: string[] }[] }).items;
    expect(items.length).toBe(16);
    let n = 0;
    for (const it of items) for (const s of it.strengths) {
      const t = fixText(s); n++;
      expect(t, `${it.type}`).not.toMatch(/니다[.!?]?(\s|$)/);
      expect(t.split(/(?<=[.!?])\s+/).length).toBe(s.split(/(?<=[.!?])\s+/).length);
    }
    expect(n).toBe(64);
    expect(TEXT_FIXES.filter(f => f.where.startsWith("paid/knowledge/mbti-strengths")).length).toBe(64);
  });
  it("K1nm × P1 B의 ESFJ 카드 좋은 면은 해요체", () => {
    const b = buildProductBook(parseProductSpec("compat-parentChild:K1nm:P1:B"), AS_OF, kv, dims);
    const esfj = b.m.cards.filter(c => c.lens === "mbti" && c.key === "ESFJ");
    expect(esfj.length).toBeGreaterThan(0);
    for (const c of esfj) { expect(c.good.join(" ")).not.toMatch(/니다\./); expect(c.draft).toBeFalsy(); }
  }, 60_000);
});

describe("2장 2 (가) — 유형 필수 주제는 건너뛰지 않는다", () => {
  it("연인 P1 × P2nm: 「연락과 기다림」이 상담 주제에 든다", () => {
    const b = buildProductBook(parseProductSpec("compat-love:P1:P2nm:A"), AS_OF, kv, dims);
    expect(b.plan.map(c => c.id)).toContain("consult-contact");
    expect(b.topicRank?.find(x => x.key === "contact")?.picked).toBe(true);
  }, 60_000);
});

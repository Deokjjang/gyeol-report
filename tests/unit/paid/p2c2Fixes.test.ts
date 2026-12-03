/** P2-C 답(2026-12-03) 1장 · 2장 4 — 호출 0. mild 40줄 · 가까움 7칸 통과(고침 · 1인칭 정리는 TEXT_FIXES), 친구 쪽 지도 「가까움」은 가운데 면 문장을 뺀 초안. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { mapDrafts } from "@/lib/paid/cards/build";
import type { MeasureReading } from "@/lib/paid/measure/read";
import { FACET_IDS } from "@/lib/paid/measure/snapshot";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { fixText, REVIEWED_KEYS, TEXT_FIXES } from "@/lib/paid/review";
import { writerKnowledge } from "@/lib/writer/publish";
import MEASURE_LINES from "@/data/paid/measure-lines.json";
import MAP_NEAR from "@/data/paid/map-near.json";
import MEASURE_FIXES from "@/data/paid/measure-fixes.json";

const kv = writerKnowledge().version, AS_OF = "2026-12-03", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
type Mild = { facet: string; pole: string; meaning: string; good: string; overuse: string; scene: string | null };
const MILD = (MEASURE_LINES as unknown as { mild: Mild[] }).mild;
/** P2-C 답의 16칸만(P2-C2 답 1장 2의 mild 밖 1인칭 81칸 — kind 「1인칭(P2-C2)」 — 은 p2dFixes에서 본다). */
const FIXES = (MEASURE_FIXES as { items: { where: string; kind: string; from: string; to: string }[] }).items.filter(f => f.kind !== "1인칭(P2-C2)");
const NEAR = MAP_NEAR as unknown as Record<"attach" | "focus" | "attachOthers", Record<string, Record<string, { text: string }>>>;
const mildText = (x: Mild) => [x.meaning, x.good, x.overuse, x.scene ?? ""].map(fixText);
/** 1인칭(「나 · 내 · 나를 · 나에게 …」) — 남이 하는 말을 옮긴 따옴표 안은 뺀다. 「나도 · 나는」은 「화가 나도」처럼 「나다」와 겹쳐 넣지 않는다. */
const FIRST = /(^|[\s,.(「])(나|내|나를|나에게|나한테|내가|내게|나의)(?=[\s,.!?」)]|$)/;

describe("P2-C 답 1장 — 측정 mild 40줄 · 가까움 7칸 통과", () => {
  it("mild 40키 · 나 쪽 가까움 8칸이 모두 reviewed.json에 있다", () => {
    expect(MILD.length).toBe(40);
    for (const x of MILD) expect(REVIEWED_KEYS.has(`measure-lines:${x.facet}:${x.pole}:mild`), `${x.facet}:${x.pole}`).toBe(true);
    for (const sec of ["attach", "focus"] as const) for (const [t, v] of Object.entries(NEAR[sec])) for (const m of Object.keys(v)) expect(REVIEWED_KEYS.has(`paid:map-near:${sec}.${t}.${m}`), `${sec}.${t}.${m}`).toBe(true);
    expect(REVIEWED_KEYS.size).toBe(130); // P3 답 1장 1: R1 남 카드 2키를 더해 128 → 130
  });
  it("고침 16칸: from은 그 칸의 글 전체이고, TEXT_FIXES에 그대로 들어 있다", () => {
    expect(FIXES.length).toBe(16);
    expect(FIXES.filter(f => f.kind === "검수 고침").length).toBe(6);
    expect(FIXES.filter(f => f.kind === "1인칭").length).toBe(10);
    for (const f of FIXES) {
      const mm = f.where.match(/^paid\/measure-lines mild (\w+):(low|high) (meaning|good|overuse|scene)$/), nn = f.where.match(/^paid\/map-near attach\.(\w+)\.(\w+-mid)$/);
      const text = mm ? MILD.find(x => x.facet === mm[1] && x.pole === mm[2])![mm[3] as "meaning"] : nn ? NEAR.attach[nn[1]][nn[2]].text : null;
      expect(text, f.where).toBe(f.from);
      expect(TEXT_FIXES.some(t => t.from === f.from && t.to === f.to), f.where).toBe(true);
    }
  });
  it("설계 · 검수 창 표의 고침이 카드 글에 들어간다", () => {
    const g = (fp: string) => MILD.find(x => `${x.facet}:${x.pole}` === fp)!;
    expect(fixText(g("guard:high").good)).toBe("중요한 자료는 따로 챙겨 두는 편이라, 급할 때 먼저 찾게 되는 사람이 되기 쉬워요.");
    expect(fixText(g("guard:low").overuse)).toBe("백업은 해야지 하다가 미룰 때가 있어요. 파일이 날아간 뒤에야 떠오르기 쉬워요.");
    expect(fixText(g("emo:high").meaning)).toBe("기분이 얼굴로 먼저 출근하는 편이에요.");
    expect(fixText(g("imag:high").overuse)).toContain("어디까지가 실제인지 헷갈려할 때가 있어요.");
    expect(fixText(g("sense:low").good)).toMatch(/^시끌벅적한 모임에서도/);
    expect(fixText(NEAR.attach.anxious["dist-mid"].text)).toContain("상대의 바쁜 하루가 마음을 오래 붙잡기도 해요.");
  });
  it("1인칭 정리: 고친 뒤 mild 40줄에 「나 · 내 …」가 없다(남의 말 「\"내가 할게\"」만 남는다)", () => {
    const left = MILD.flatMap(x => mildText(x).map(t => t.replace(/"[^"]*"/g, "")).filter(t => FIRST.test(t)).map(t => `${x.facet}:${x.pole} ${t}`));
    expect(left).toEqual([]);
    expect(mildText(MILD.find(x => x.facet === "trust" && x.pole === "high")!)[1]).toContain("\"내가 할게\"");
    expect(fixText(NEAR.attach.anxious["dist-mid"].text)).not.toMatch(FIRST);
  });
  it("두 권(K1nm × P1 B · 연애 P1)의 장 계획 카드는 모두 검수 통과(draft 0)", () => {
    for (const spec of ["compat-parentChild:K1nm:P1:B", "love:P1"]) {
      const b = buildProductBook(parseProductSpec(spec), AS_OF, kv, dims), byId = new Map(b.m.cards.map(c => [c.id, c]));
      const used = [...new Set(b.plan.flatMap(ch => ch.parts.map(p => p.card)))].map(id => byId.get(id)!);
      // P2-D 답 R1: 연애 P1은 거리 일치 판정의 친구 쪽 거리 카드(bank:facets.dist.agree.low[0], 검수 전)만 draft — 다음 답에서 검수.
      const R1_NEW = new Set(["bank:facets.dist.agree.low[0]"]);
      expect(used.filter(c => c.draft && !(c.review ?? []).every(k => R1_NEW.has(k))).map(c => c.id), spec).toEqual([]);
      for (const c of used) for (const key of c.review ?? []) expect(REVIEWED_KEYS.has(key) || R1_NEW.has(key), `${spec} ${c.id} ${key}`).toBe(true);
    }
  }, 120_000);
});

describe("P2-C 답 2장 4 · AskUserQuestion (가) — 친구 쪽 지도 「가까움」", () => {
  const reading = (self: Record<string, number>, others: Record<string, number>): MeasureReading => ({
    facets: Object.fromEntries(FACET_IDS.map(f => [f, { self: f in self ? { pct: self[f], pole: "+" } : null, others: f in others ? { pct: others[f], pole: "+" } : null, gap: null }])),
  } as unknown as MeasureReading);
  const friend = (self: Record<string, number>, others: Record<string, number>) => mapDrafts(reading(self, others), { db: "t", version: "t" }).others.find(c => c.key === "map:attachment:others")!;
  it("친구가 「안정형에 가까움」(확인 가운데)이면 내 유형과 상관없이 친구 글 초안 — 확인 문장 없음, 이름 · 근거 줄만", () => {
    for (const self of [{ check: 87, dist: 26 }, { check: 30, dist: 30 }, { check: 30, dist: 80 }]) {
      const c = friend(self, { check: 50, dist: 30 });
      expect(c.name).toBe("가까운 관계 지도(친구들): 안정형에 가까움");
      expect(c.review).toEqual(["paid:map-near:attachOthers.secure.check-mid"]);
      expect(c.meaning).not.toMatch(/연락이 뜸해도|재촉|기다려/);
      expect(REVIEWED_KEYS.has(c.review![0])).toBe(false);
    }
  });
  it("친구 쪽 「가까움」 칸은 4(안정형 2 · 불안형 · 회피형), 다 글이 있다", () => {
    const seen = new Set<string>();
    for (const a of [20, 30, 40, 50, 60, 70, 80]) for (const b of [20, 30, 40, 50, 60, 70, 80]) {
      const c = friend({ check: 87, dist: 26 }, { check: a, dist: b });
      if (!c.name.includes("에 가까움")) continue;
      seen.add(c.review![0]);
      expect(c.meaning.length).toBeGreaterThan(0);
    }
    const all = Object.entries(NEAR.attachOthers).flatMap(([t, x]) => Object.keys(x).map(m => `paid:map-near:attachOthers.${t}.${m}`));
    expect([...seen].sort()).toEqual(all.sort());
    expect(all.length).toBe(4);
  });
  it("「둘이 다름」은 두 지도가 다 뚜렷하고 유형이 다를 때만 — 내가 가까움이면 친구 문장(통과 글)", () => {
    expect(friend({ check: 87, dist: 26 }, { check: 30, dist: 30 }).review).toEqual(["bank:attach.anxious.differ[0]"]);
    expect(friend({ check: 87, dist: 50 }, { check: 30, dist: 30 }).review).toEqual(["bank:attach.secure.others[0]"]);
    expect(friend({ check: 87, dist: 26 }, { check: 78, dist: 28 }).review).toEqual(["bank:attach.anxious.others[0]"]);
  });
});

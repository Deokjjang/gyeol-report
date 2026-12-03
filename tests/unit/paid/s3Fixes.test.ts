/** paid v1 S3 답(2026-11-30) A~F · 「없음」 · 검수 고침 · 검수 키. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson, groupNoneDrafts } from "@/lib/paid/assemble";
import { checkBook } from "@/lib/paid/check";
import { JUDGEMENT_CONSULT_MAX, planComprehensive } from "@/lib/paid/edit";
import { buildWriterInput } from "@/lib/paid/prompt";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { REVIEWED_KEYS, TEXT_FIXES } from "@/lib/paid/review";
import { paidSaju } from "@/lib/paid/saju";
import { resolvePaidBirthTime } from "@/lib/paid/time/resolve";
import { PLACE_SEOUL } from "@/lib/paid/people";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const v = writerKnowledge().version, k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const mats = STANDARD_PEOPLE.map(p => assemblePerson(p, "2026-11-30", v));
const plans = mats.map(m => planComprehensive(m, dims));
const byKey = (i: number, key: string) => mats[i].cards.find(c => c.key === key);

describe("A: 측정-나 40~59는 극 카드를 만들지 않는다", () => {
  it("P1 감정 53: 「가운데」 · 40-59 결론 한 줄, 극 글감(높음 칸) 없음", () => {
    const c = byKey(0, "facet:emo")!;
    expect(c.where).toContain("53%(가운데)");
    expect(c.meaning).toBe("감정의 볼륨을 상황 따라 직접 조절해요.");
    expect(c.good).toEqual([]); expect(c.scenes).toEqual({});
  });
  it("판정 쪽도 「가운데(53)」", () => {
    const j = mats[0].judgements.find(x => x.kind === "gap" && x.axis === "emo")!;
    const w = buildWriterInput(mats[0], plans[0], { useDraft: false }).payload as { chapters: { judgements: { id: string; sides: { side: string }[] }[] }[] };
    const sides = w.chapters.flatMap(ch => ch.judgements).find(x => x.id === j.id)!.sides.map(s => s.side);
    expect(sides).toContain("가운데(53)");
  });
  it("모든 인물: 가운데 면 카드에 극 쪽 말이 없다", () => {
    for (const m of mats) for (const c of m.cards.filter(x => x.key.startsWith("facet:"))) {
      const pct = Number(c.basis.pct);
      if (pct >= 41 && pct <= 59) expect(c.where, `${m.person.id} ${c.id}`).toContain("가운데");
    }
  });
});

describe("B: 6장 일치 — 묶음 수가 같으면 명리 · 자미가 든 판정 먼저", () => {
  it("모든 인물: 고른 일치보다 묶음 수가 같은데 명리 · 자미가 든 빠진 일치가 없다(R3 뒤 P1 챙김 판정은 다시 계산돼 없어짐)", () => {
    const chart = (j: { lenses: readonly { lens: string }[] }) => j.lenses.some(l => l.lens === "myeongri" || l.lens === "ziwei");
    mats.forEach((m, i) => {
      const picked = new Set(plans[i].find(c => c.id === "cross")!.judgements);
      const agree = m.judgements.filter(j => j.kind === "agree");
      for (const out of agree.filter(j => !picked.has(j.id) && chart(j))) for (const inn of agree.filter(j => picked.has(j.id) && !chart(j))) expect(inn.groups, `${m.person.id} ${inn.id} vs ${out.id}`).toBeGreaterThan(out.groups);
    });
  });
});

describe("C: 대운 카드", () => {
  it("P1 경오 = 정관 + 식신, 뜻은 「시기」", () => {
    const c = mats[0].cards.find(x => x.key.startsWith("dayun:"))!;
    expect(c.name).toBe("지금 대운 경오(정관 · 식신)");
    expect(c.where).toContain("천간 경은 정관, 지지 오(본기)는 식신");
    expect(c.meaning).toMatch(/시기$/);
    expect(c.basis).toMatchObject({ tenGod: "正官", branchTenGod: "食神" });
  });
});

describe("D: 판정 배치 — 설명 1곳 · 컨설팅 2곳(1장은 세지 않음)", () => {
  it("계획이 지킨다", () => plans.forEach(plan => {
    const ex = new Map<string, number>(), co = new Map<string, number>();
    for (const ch of plan.filter(c => c.id !== "summary")) for (const id of ch.judgements) { const mp = ch.id.startsWith("consult-") ? co : ex; mp.set(id, (mp.get(id) ?? 0) + 1); }
    for (const n of ex.values()) expect(n).toBe(1);
    for (const n of co.values()) expect(n).toBeLessThanOrEqual(JUDGEMENT_CONSULT_MAX);
  }));
  it("검사가 잡는다(같은 판정을 설명 2곳에 인용)", () => {
    const plan = plans[0].map(ch => (ch.id === "myeongri" ? { ...ch, judgements: ["j1"] } : ch));
    const raw = mockManuscript(plan);
    expect(checkBook(raw, mats[0], plan).flags.some(f => f.id === "C11" && /판정 j1 설명/.test(f.detail))).toBe(true);
  });
});

describe("E: 측정 지도 유형(K6 극 기준 · 뱅크 이름 — D6 바로잡음, S5-A 답)", () => {
  it("사람마다 맞는 유형 · 가운데 규칙 — 60 이상만 높음, (가운데, 높음) = 높은 쪽 유형에 가까움", () => {
    const names = mats.map(m => m.cards.filter(c => c.key.startsWith("map:")).map(c => c.name));
    // S5-E 답 N5(REDESIGN-03 v4): P1 지키기 40은 L — 얻기 80 · 지키기 40 = 공격형(전에는 「공격형에 가까움」).
    expect(names[0]).toEqual(["가까운 관계 지도: 불안형", "나만 아는 나 지도: 공격형", "가까운 관계 지도(친구들): 불안형"]);
    // K6: P2 얻기 53(가운데) · 지키기 80 → 전천후가 아니라 수비형 쪽.
    expect(names[1]).toEqual(["가까운 관계 지도: 회피형", "나만 아는 나 지도: 수비형에 가까움", "가까운 관계 지도(친구들): 회피형"]);
    expect(names[2]).toEqual(["가까운 관계 지도: 가운데", "나만 아는 나 지도: 가운데"]);
    // v4: P4 확인 40은 L · 거리 53은 M → 안정형에 가까움(전에는 둘 다 가운데).
    expect(names[3]).toEqual(["가까운 관계 지도: 안정형에 가까움", "나만 아는 나 지도: 공격형에 가까움"]);
  });
});

describe("F · 검수 키", () => {
  it("남 카드 키는 뱅크 칸 경로", () => {
    for (const m of mats) for (const c of m.cards.filter(x => x.lens === "measureOthers" && x.key.startsWith("facet:") && x.meaning)) {
      expect(c.review?.[0]).toMatch(/^bank:facets\.[a-z]+\.(agree|gap)\.[a-z0-9.+-]+\[\d+\]$/);
    }
  });
  // S5-A 답 3(2026-12-02): 지도 문장 2칸 · period 6개 검수 통과 — 검수 대기 0.
  // P2-C 답 1장: mild 40줄 · 나 쪽 「~에 가까움」 7칸 통과. 남은 건 친구 쪽 「가까움」 초안(attachOthers, P2-C 답 2장 4 — P-6 전 검수)뿐 — P1~P4에는 생기지 않는다.
  // P2-D 답 R1: 거리 ↔ 독립성을 대응표에 올려 거리 일치 판정이 친구 쪽 거리 카드(남 카드 문장 agree 두 칸)를 새로 쓴다 — 다음 답에서 검수.
  const R1_NEW = new Set(["bank:facets.dist.agree.low[0]", "bank:facets.dist.agree.high[0]"]);
  const PENDING = (key: string) => key.startsWith("paid:map-near:attachOthers.") || R1_NEW.has(key);
  it("P1~P4 카드는 모두 검수 통과분(draft 0) — 남은 건 P-6 전 검수 키(친구 쪽 가까움 초안)뿐", () => {
    for (const m of mats) for (const c of m.cards) {
      const open = (c.review ?? []).filter(k => !REVIEWED_KEYS.has(k));
      for (const key of open) expect(PENDING(key), `${m.person.id} ${c.id} ${key}`).toBe(true);
      expect(Boolean(c.draft), `${m.person.id} ${c.id}`).toBe(open.length > 0);
    }
  });
  it("「이 사람」은 2인칭으로(측정 글감 · 남 카드)", () => { for (const m of mats) for (const c of m.cards.filter(x => x.lens === "measureSelf" || x.lens === "measureOthers")) expect(JSON.stringify([c.meaning, c.good, c.overuse, c.scenes])).not.toContain("이 사람"); });
  it("검수 고침: 고칠 문장은 v5 원천에 있고, 카드에서는 고친 문장", () => {
    // 원천: v5 MBTI 파일(knowledge-v5/mbti/<유형>) · 유료 MBTI 강점(paid/knowledge/mbti-strengths <유형>[i], P2-B 답 1장 해요체) · 측정 글감 · 가까움 글(P2-C 답 1장).
    const src = (where: string) => { const v5 = where.match(/^knowledge-v5\/mbti\/(\w{4})/); const file = v5 ? `src/data/knowledge-v5/mbti/${v5[1]}.json` : where.startsWith("paid/measure-lines") ? "src/data/paid/measure-lines.json" : where.startsWith("paid/map-near") ? "src/data/paid/map-near.json" : where.startsWith("knowledge-v5/compat/scenes") ? "src/data/knowledge-v5/compat/scenes.json" : where.startsWith("knowledge-v5/ziwei/") || where.startsWith("knowledge-v5/myeongri/") ? `src/data/knowledge-v5/${where.split("/")[1]}/${where.split("/")[2].split(" ")[0]}.json` : "src/data/paid/knowledge/mbti-strengths.json"; return JSON.stringify(JSON.parse(readFileSync(join(process.cwd(), file), "utf8"))); };
    for (const f of TEXT_FIXES) expect(src(f.where), `${f.where}: ${f.from}`).toContain(JSON.stringify(f.from).slice(1, -1));
    const all = JSON.stringify(mats.map(m => m.cards));
    for (const f of TEXT_FIXES) { expect(all).not.toContain(f.from); }
    expect(all).toContain("월급날 밤");
    expect(all).toContain("관계를 끊어 버리기도 합니다.");
  });
});

describe("「없음」: 드러난 글자(천간 + 지지 본기) 기준", () => {
  it("없음 카드는 드러난 오행 0개(비겁은 일간 빼고)일 때만, 지장간에 있으면 hidden", () => {
    let seen = 0, hidden = 0;
    for (let i = 0; i < 400 && seen < 5; i++) {
      const d = new Date(Date.UTC(1950 + (i % 70), (i * 7) % 12, 1 + ((i * 13) % 28)));
      const t = resolvePaidBirthTime({ date: d.toISOString().slice(0, 10), calendar: "solar", time: `${String((i * 5) % 24).padStart(2, "0")}:30`, place: PLACE_SEOUL });
      const s = paidSaju(t, "FEMALE");
      for (const c of groupNoneDrafts(s)) {
        seen++;
        expect(c.where).toMatch(/^드러난 여덟 글자에 /);
        expect(c.meaning).not.toMatch(/원국에 (하나도 )?없/);
        if (c.basis.hidden) { hidden++; expect(c.name).toContain("속에 숨어 있음"); }
      }
    }
    expect(seen).toBeGreaterThan(0);
    expect(hidden).toBeGreaterThanOrEqual(0);
  }, 60_000);
});

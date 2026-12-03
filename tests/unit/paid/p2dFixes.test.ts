/** P2-C2 답(2026-12-03) 1장 2 · 2장 Q1~Q4 — 호출 0. mild 밖 1인칭 · 부모-자녀 나이 태그 · 역할 이름 · 장면 DB 「~면 ~면」 · C24 좁힘. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import type { CompatCategory } from "@/lib/compat/score";
import { checkBook } from "@/lib/paid/check";
import { findPerson } from "@/lib/paid/people";
import { AGE_TAGS, ageOn, childBand, compatBook, nameRoles, ROLE_ROWS, ROLE_WORDS, sceneLine } from "@/lib/paid/products/compat";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { fixText, REVIEWED_KEYS, TEXT_FIXES } from "@/lib/paid/review";
import { ganjiJosaErrors, hasFirstPerson, ONE_SIDE, repeats } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";
import MEASURE_LINES from "@/data/paid/measure-lines.json";
import MAP_NEAR from "@/data/paid/map-near.json";
import MEASURE_FIXES from "@/data/paid/measure-fixes.json";
import SCENES from "@/data/knowledge-v5/compat/scenes.json";

const kv = writerKnowledge().version, AS_OF = "2026-12-03", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
type Scene = { text: string; broad?: string };
const DB = (SCENES as unknown as { types: { type: string; topics: { key: string; label: string; scenes: Scene[] }[] }[] }).types;
const topicsOf = (t: string) => DB.find(x => x.type === t)!.topics;
const L = MEASURE_LINES as unknown as {
  lines: Record<string, string>[]; mild: Record<string, string>[]; others: { from: string; text: string }[]; mids: { from: string; text: string }[];
  maps: { attach: Record<string, Record<string, { text: string; from: string } | null>>; focus: Record<string, { text: { text: string; from: string } | null }> };
};
const FIX = (MEASURE_FIXES as { items: { where: string; kind: string; from: string; to: string }[] }).items;
const NEW = FIX.filter(f => f.kind === "1인칭(P2-C2)");
const book = (spec: string) => buildProductBook(parseProductSpec(spec), AS_OF, kv, dims);
const topicScenes = (b: ReturnType<typeof book>) => b.m.cards.filter(c => c.key.startsWith("compat:topic:")).flatMap(c => (c.scenes.love ?? []).map(s => ({ topic: c.key.split(":")[2], line: s.broad ?? s.text })));

describe("Q4 · C24 좁힘 — 「~간」 뒤는 천간, 「~지」 뒤는 지지만", () => {
  it("「두 사람의 일간 사이」는 걸리지 않는다(사 = 지지 글자)", () => {
    expect(ganjiJosaErrors("두 사람의 일간 사이 방향이 이 그림과 닮았어요.")).toEqual([]);
  });
  it("틀린 조사는 그대로 잡는다(천간 · 일간 · 지지 본기 → 천간 글자, 일지 · 지지 → 지지 글자)", () => {
    expect(ganjiJosaErrors("일간 정는 촛불이에요.")).toEqual(["일간 정는 → 일간 정은"]);
    expect(ganjiJosaErrors("지지 본기 기는 흙이에요.")).toEqual([]);
    expect(ganjiJosaErrors("지지 본기 갑는 나무예요.")).toEqual(["지지 본기 갑는 → 지지 본기 갑은"]);
    expect(ganjiJosaErrors("일지 축가 있어요.")).toEqual(["일지 축가 → 일지 축이"]);
    expect(ganjiJosaErrors("천간 축이 있어요.")).toEqual([]); // 천간 뒤 지지 글자는 보지 않는다
    expect(ganjiJosaErrors("일지 경는 쇠예요.")).toEqual([]); // 일지 뒤 천간 글자는 보지 않는다
  });
});

describe("1장 2 — mild 밖 1인칭(뚜렷 5 · 남 카드 74 · 가운데 1 · 뚜렷 불안형 지도)", () => {
  it("새 고침 81칸: from은 원천 칸 글 전체이고 TEXT_FIXES에 있다", () => {
    expect(NEW.length).toBe(81);
    const cell = (where: string): string | undefined => {
      let m = where.match(/^paid\/measure-lines lines (\w+):(low|high) (meaning|good|overuse|scene)$/);
      if (m) return L.lines.find(x => x.facet === m![1] && x.pole === m![2])?.[m[3]];
      m = where.match(/^paid\/measure-lines (others|mids) (.+)$/);
      if (m) return L[m[1] as "others" | "mids"].find(x => x.from === m![2])?.text;
      m = where.match(/^paid\/measure-lines maps attach\.(\w+)\.(self|others|differ)$/);
      return m ? L.maps.attach[m[1]][m[2]]?.text : undefined;
    };
    for (const f of NEW) { expect(cell(f.where), f.where).toBe(f.from); expect(TEXT_FIXES.some(t => t.from === f.from && t.to === f.to), f.where).toBe(true); }
    const by = (re: RegExp) => NEW.filter(f => re.test(f.where)).length;
    expect([by(/ lines /), by(/ others /), by(/ mids /), by(/ maps /)]).toEqual([5, 74, 1, 1]);
  });
  it("답의 예: 「나도 친구들도」 → 「당신도 친구들도」, 「내 마음」 → 「마음」, 자학 면은 「자기」", () => {
    expect(fixText("사람 속에서 힘이 난다는 건 나도 친구들도 똑같이 알아요. 숨길 생각도, 숨길 필요도 없는 매력이에요.")).toMatch(/^사람 속에서 힘이 난다는 건 당신도 친구들도/);
    expect(fixText(L.maps.attach.anxious.self!.text)).toContain("상대의 바쁜 하루가 마음을 오래 붙잡기도 해요.");
    expect(fixText(L.lines.find(x => x.facet === "emp" && x.pole === "high")!.meaning)).toBe("누가 아프면 마음이 먼저 아파요.");
    expect(fixText(L.mids.find(x => x.from.startsWith("facets.selfdp."))!.text)).toBe("자기를 놀려 웃길 때와 담백하게 넘길 때를 골라 써요.");
  });
  it("고친 뒤 측정 글감 전체(뚜렷 · mild · 남 카드 · 가운데 · 지도 · 가까움)에 1인칭 0", () => {
    const all: [string, string][] = [
      ...[...L.lines, ...L.mild].flatMap(x => ["meaning", "good", "overuse", "scene"].filter(f => x[f]).map((f): [string, string] => [`${x.facet}:${x.pole} ${f}`, x[f]])),
      ...[...L.others, ...L.mids].map((x): [string, string] => [x.from, x.text]),
      ...Object.entries(L.maps.attach).flatMap(([t, v]) => Object.entries(v).filter(([s, x]) => s !== "name" && x).map(([s, x]): [string, string] => [`attach.${t}.${s}`, x!.text])),
      ...Object.entries(L.maps.focus).filter(([, v]) => v.text).map(([t, v]): [string, string] => [`focus.${t}`, v.text!.text]),
      ...Object.entries(MAP_NEAR as unknown as Record<string, unknown>).filter(([sec]) => ["attach", "focus", "attachOthers"].includes(sec)).flatMap(([sec, o]) => Object.entries(o as Record<string, Record<string, { text: string }>>).flatMap(([t, v]) => Object.entries(v).map(([m, x]): [string, string] => [`${sec}.${t}.${m}`, x.text]))),
    ];
    expect(all.length).toBeGreaterThan(200);
    expect(all.filter(([, t]) => hasFirstPerson(fixText(t))).map(([w, t]) => `${w}: ${fixText(t)}`)).toEqual([]);
  });
  it("연애 P1 작가 입력: 측정 카드 글에 1인칭 0(전에는 지도 「내 마음을」 · 친구 쪽 「나도 친구들도」 2곳)", () => {
    const b = book("love:P1"), byId = new Map(b.m.cards.map(c => [c.id, c]));
    const hits: string[] = [];
    for (const ch of (b.input.payload as { chapters: { n: number; cards: Record<string, unknown>[] }[] }).chapters) for (const c of ch.cards) {
      const lens = byId.get(String(c.id).split(".")[0])?.lens;
      if (lens !== "measureSelf" && lens !== "measureOthers") continue;
      for (const f of ["meaning", "good", "overuse", "scenes", "image"]) for (const t of ([] as unknown[]).concat(c[f] ?? [])) if (typeof t === "string" && hasFirstPerson(t)) hits.push(`${ch.n}장 ${String(c.id)} ${f}: ${t}`);
    }
    expect(hits).toEqual([]);
  }, 120_000);
  it("검수 키는 그대로(통과 128 — 고친 글은 P-6 전 검수 목록에)", () => {
    expect(REVIEWED_KEYS.size).toBe(130); // P3 답 1장 1: R1 남 카드 2키를 더해 128 → 130
  });
});

describe("Q1 — 부모-자녀 자녀 나이 태그(주제 + 장면, AskUserQuestion 답)", () => {
  it("DB 11주제 모두 태그가 있고 장면 수가 맞다", () => {
    const pc = topicsOf("parentChild");
    expect(pc.length).toBe(11);
    for (const t of pc) { expect(AGE_TAGS[t.key], t.key).toBeDefined(); expect(AGE_TAGS[t.key].scenes.length, t.key).toBe(t.scenes.length); }
  });
  it("만 나이 · 구간: 18세 이하 minor, 19세 이상 adult", () => {
    expect(ageOn("1999-03-14", AS_OF)).toBe(27);
    expect(ageOn("2007-12-04", AS_OF)).toBe(18);
    expect(ageOn("2007-12-03", AS_OF)).toBe(19);
    expect([childBand(18), childBand(19)]).toEqual(["minor", "adult"]);
  });
  it("K1nm × P1 B(유나 27세): 19세 이상 주제 · 장면만 — 용돈 · 집 규칙 · 학원 · 숙제 장면 없음", () => {
    const b = book("compat-parentChild:K1nm:P1:B"), topics = b.m.cards.filter(c => c.key.startsWith("compat:topic:")).map(c => c.key.split(":")[2]);
    for (const t of topics) expect(["all", "adult"], t).toContain(AGE_TAGS[t].band);
    expect(topics).not.toContain("houseRule");
    const lines = topicScenes(b).map(x => x.line).join("\n");
    expect(lines).not.toMatch(/학원|숙제|용돈 기입장|운동화|세배/);
    expect(b.topicRank).toBeDefined();
    expect(b.topicRank!.map(x => x.key)).not.toContain("houseRule");
  }, 120_000);
  it("자녀가 18세 이하면 18세 이하 · 모두 주제만, 진로 · 용돈은 「공부와 진로」 · 「용돈」", () => {
    const P1 = findPerson("P1")!, K1 = findPerson("K1")!, kid = { ...P1, id: "Kid", birth: { ...P1.birth, date: "2012-05-01" } };
    const c = compatBook(K1, kid, "B", "parentChild", AS_OF, kv);
    const keys = c.topicRank.map(x => x.key);
    for (const kk of keys) expect(["all", "minor"], kk).toContain(AGE_TAGS[kk].band);
    expect(keys).toContain("houseRule");
    expect(keys).not.toContain("moveOut");
    expect(c.topicRank.find(x => x.key === "career")?.label).toBe("공부와 진로");
    expect(c.topicRank.find(x => x.key === "allowance")?.label).toBe("용돈");
    const adult = compatBook(K1, P1, "B", "parentChild", AS_OF, kv);
    expect(adult.topicRank.find(x => x.key === "career")?.label).toBe("일과 진로");
    expect(adult.topicRank.find(x => x.key === "allowance")?.label).toBe("생활비와 돈");
  }, 120_000);
});

describe("Q2 — 역할이 정해진 유형은 이름으로(장면별 역할 표)", () => {
  it("역할 표의 from은 DB 장면 글 그대로이고, to에는 「한쪽 · 다른 쪽」이 없다", () => {
    for (const cat of ["parentChild", "managerReport"] as const) for (const [topic, rows] of Object.entries(ROLE_ROWS[cat]!)) for (const r of rows) {
      const sc = topicsOf(cat).find(t => t.key === topic)!.scenes[r.i];
      expect(fixText(sc.broad ?? sc.text), `${cat}.${topic}[${r.i}]`).toBe(r.from);
      expect(r.to, `${cat}.${topic}[${r.i}]`).not.toMatch(/한쪽|다른 쪽|쪽과|쪽이 /);
    }
  });
  it("두 유형의 모든 장면 줄이 이름으로 넘어간다 — 「한쪽 · 다른 쪽」 0, 역할 말 0", () => {
    const names = { A: "미경님", B: "당신" };
    for (const cat of ["parentChild", "managerReport"] as CompatCategory[]) for (const t of topicsOf(cat)) t.scenes.forEach((sc, i) => {
      const line = sceneLine(cat, t.key, i, sc, names);
      expect(line, `${cat}.${t.key}[${i}]`).not.toMatch(/한쪽|다른 쪽/);
      expect(line, `${cat}.${t.key}[${i}]`).not.toMatch(/(?<![가-힣])(부모|자녀|상사|팀원)(?![가-힣]*님)/);
      expect(line, `${cat}.${t.key}[${i}]`).toMatch(/미경님|당신/);
    });
  });
  it("이름과 조사: 받는 사람이 A면 A가 「당신」", () => {
    const w = ROLE_WORDS.managerReport!;
    expect(nameRoles("상사는 결론부터 듣고 팀원은 배경부터", w, { A: "태오님", B: "당신" })).toBe("태오님은 결론부터 듣고 당신은 배경부터");
    expect(nameRoles("팀원이 묻고 상사가 답하며 팀원과 상사의 일", w, { A: "당신", B: "민재님" })).toBe("민재님이 묻고 당신이 답하며 민재님과 당신의 일");
  });
  it("판독본 두 권: K1nm × P1 B는 미경님 · 당신, 상사-팀원 P4 × P2 B는 태오님 · 당신 — 장면 줄에 「한쪽 · 다른 쪽」 0", () => {
    for (const [spec, other] of [["compat-parentChild:K1nm:P1:B", "미경님"], ["compat-managerReport:P4:P2:B", "태오님"]] as const) {
      const b = book(spec), lines = topicScenes(b);
      expect(lines.length, spec).toBe(12);
      expect(lines.filter(x => /한쪽|다른 쪽/.test(x.line)), spec).toEqual([]);
      expect(lines.every(x => x.line.includes(other) || x.line.includes("당신")), spec).toBe(true);
      expect(b.input.system, spec).toContain("역할이 정해진 유형에서는 「한쪽 · 다른 쪽」을 쓰지 않는다");
    }
    expect(book("compat-love:P1:P2:A").input.system).not.toContain("역할이 정해진 유형");
  }, 120_000);
  it("검사: 역할이 정해진 유형은 「한쪽은 / 다른 쪽은」 2번까지(후보), 다른 유형은 4번까지", () => {
    const raw = ["## 1. 한 줄", "", "[결론] 두 사람.", "", "## 2. 장", "", "한쪽은 먼저 묻고 다른 쪽은 기다려요. 한쪽은 웃어요."].join("\n");
    expect(repeats(raw.replace(/^## 1[^]*?## 2/, "## 2"), { oneSideMax: 2 }).some(r => r.kind === "누구 쪽")).toBe(true);
    expect(repeats(raw).some(r => r.kind === "누구 쪽")).toBe(false);
    const b = book("compat-parentChild:K1nm:P1:B");
    const c = checkBook(raw, b.m, b.plan);
    expect(c.flags.some(f => f.id === "C23" && f.detail.includes("역할이 정해진 유형"))).toBe(true);
    expect([..."한쪽은 다른 쪽은".matchAll(ONE_SIDE)].length).toBe(2);
  }, 120_000);
});

describe("Q3 — 장면 DB 「~면 ~면」 겹침 문장", () => {
  it("TEXT_FIXES로 고치고, 궁합 장면 글도 TEXT_FIXES를 지난다", () => {
    const sc = topicsOf("parentChild").find(t => t.key === "allowance")!.scenes[2];
    expect(sc.broad).toBe("자녀가 갖고 싶은 것을 위해 돈을 모으면 부모는 절반을 모으면 나머지를 보태겠다고 제안하는 편");
    expect(fixText(sc.broad!)).toBe("자녀가 갖고 싶은 것을 위해 돈을 모을 때, 부모는 절반을 모으면 나머지를 보태 주겠다고 제안하는 편");
    expect(sceneLine("parentChild", "allowance", 2, sc, { A: "미경님", B: "당신" })).toBe("당신이 갖고 싶은 것을 위해 돈을 모을 때, 미경님은 절반을 모으면 나머지를 보태 주겠다고 제안하는 편");
  });
});

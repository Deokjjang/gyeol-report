// INT-4 시험(INTERP-01 §7 · §10 · §18 · §22 · §23): INT-3.1 후속(같은 길 고리 · 사전 권유 꼴 「~야」 좁힘 · 막혔던 조후 장면 9줄 · 보탬 · 흘림 규칙 모습 3줄) ·
//  명리 × 자미 결합 판정(영역 단위) · 1장 「두 풀이가 함께 가리키는 곳」 · 5장 결합 문장 · 결합 사실 대조 · 브리프 결합 칸 · 조합 감사 도구.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ANNUAL_MYEONGRI_V2, fillPlanOf, myeongriUpgradeDiff, type FillRow } from "../../../../src/lib/paid/v2/myeongri";
import { myeongriDict, myeongriSupplement } from "../../../../src/lib/paid/v2/myeongriDict";
import { adviceHits, isDirective, sentencesOf } from "../../../../src/lib/paid/v2/principle";
import { toneOf } from "../../../../src/lib/paid/v2/interpRules";
import { briefMarkdown, briefOfFixture, lensOfFixture, MAT31_BOOKS, readAnnualInput, readMyeongri, readZiwei } from "../../../../tools/paid/v2-brief";
import { v2PathOf } from "../../../../tools/paid/v2-myeongri-fix";
import { MAT31_MAX_CHARS, mat31Book } from "../../../../tools/paid/v2-mat31-check";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { annualCrossOf, crossAreaPath, crossSlotGaps, crossSummary, isCrossPath, CROSS_GLANCE_PATH, CROSS_PHRASE, type AnnualCross } from "../../../../src/lib/paid/v2/cross";
import { checkCrossClaims } from "../../../../src/lib/paid/v2/claimsCheck";
import { annualFixedTexts, checkInterpAnnual, CROSS_DEFINITION, type InterpInput } from "../../../../src/lib/paid/v2/interpRules";
import { briefProblems, CROSS_RULE, NEED, type AnnualBrief } from "../../../../src/lib/paid/v2/annualBrief";
import { checkAnnualBook } from "../../../../src/lib/paid/v2/annualCheck";
import { annualTexts, type AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { computeFortune, fortuneInputOf, type AreaId, type Fortune, type Level } from "../../../../src/lib/paid/v2/fortune";
import { buildAnnualView, natalOf, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import { annualOrderOf } from "../../../../src/lib/paid/v2/sections";
import { crossMadeText } from "../../../../src/lib/paid/v2/annualFixed";
import type { AnnualZiwei } from "../../../../src/lib/paid/v2/ziwei";
import type { TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import type { MutagenId, PalaceId } from "../../../../src/lib/ziwei/ids";
import { conflictsOf, measureCombo, reportCombo, summaryOf } from "../../../../tools/paid/combo-audit";

const books = ["P1", "P2", "P1t0"] as const;
const have = books.every(p => existsSync(MAT31_BOOKS[p].myeongri) && existsSync(MAT31_BOOKS[p].slots));

describe("0-① 같은 길 고리(fillPlanOf 판 3)", () => {
  const row = (kind: FillRow["kind"], by: FillRow["by"], char: string, element: FillRow["element"]): FillRow => ({ kind, element, by, char, basis: "t" }) as FillRow;
  const show = (rows: FillRow[]) => { const p = fillPlanOf(rows); return { rings: p.rings.map(r => `${r.char}:${r.body}`), body: p.body.map(i => p.rings[i].char), echo: p.echo.map(i => p.rings[i].char) }; };
  it("첫 고리와 첫 판정 · 기운이 같은 고리 = 같은 길(echo) · 둘째 자리는 판정 · 기운이 다른 고리(유나: 丁 흘림 화 · 庚 보탬 금 · 午 같은 길)", () => {
    const yuna = [row("보탬", "세운 천간", "丁", "FIRE"), row("흘림", "세운 천간", "丁", "FIRE"), row("보탬", "대운 천간", "庚", "METAL"), row("보탬", "대운 지지", "午", "FIRE"), row("흘림", "대운 지지", "午", "FIRE")];
    expect(show(yuna)).toEqual({ rings: ["丁:good", "庚:good", "午:echo"], body: ["丁", "庚"], echo: ["午"] });
  });
  it("다른 고리가 없으면 둘째 자리는 비우고 같은 길만 남긴다", () => {
    expect(show([row("흘림", "세운 천간", "丁", "FIRE"), row("흘림", "대운 지지", "午", "FIRE")])).toEqual({ rings: ["丁:good", "午:echo"], body: ["丁"], echo: ["午"] });
  });
  it("판정이 다르거나 기운이 다르면 같은 길이 아니다 · 둘 다 다른 고리를 하나만 다른 고리보다 먼저 둘째 자리에", () => {
    expect(show([row("채움", "세운 천간", "丙", "FIRE"), row("흘림", "대운 지지", "午", "FIRE")]).echo).toEqual([]);
    expect(show([row("흘림", "세운 천간", "丁", "FIRE"), row("흘림", "대운 천간", "庚", "METAL")]).echo).toEqual([]);
    // 丁 흘림 화가 첫 고리 · 丙 보탬 화(판정만 다름) · 庚 더함 금(판정 · 기운 둘 다 다름) → 둘째 = 庚.
    const p = show([row("흘림", "세운 천간", "丁", "FIRE"), row("보탬", "대운 천간", "丙", "FIRE"), row("더함", "대운 지지", "申", "METAL")]);
    expect(p.body).toEqual(["丁", "申"]);
    expect(p.rings).toContain("丙:null");
  });
  it("민재처럼 같은 길이 없으면 판 2와 본문 고리가 같다(申 흘림 · 丁 더함 · 未 넘침)", () => {
    const p = fillPlanOf([row("더함", "세운 천간", "丁", "FIRE"), row("넘침", "세운 지지", "未", "EARTH"), row("더함", "세운 지지", "未", "FIRE"), row("흘림", "대운 지지", "申", "METAL")]);
    expect(p.body.map(i => p.rings[i].char)).toEqual(["申", "丁", "未"]);
    expect(p.echo).toEqual([]);
  });
});

describe.skipIf(!have)("0-① 시안 세 권 값 판 2 → 판 3", () => {
  it("판 2 파일이 남아 있고 채움 줄 · 고리 묶음이 같다(바뀐 것은 본문 자리뿐)", () => {
    for (const p of books) {
      const v2 = v2PathOf(MAT31_BOOKS[p].myeongri);
      expect(existsSync(v2), v2).toBe(true);
      const old = JSON.parse(readFileSync(v2, "utf8")) as { version: string };
      expect(old.version).toBe(ANNUAL_MYEONGRI_V2);
      expect(myeongriUpgradeDiff(old, readMyeongri(MAT31_BOOKS[p].myeongri)), p).toEqual([]);
    }
  });
  it("같은 길: 유나 · 유나 − 시간 대운 午 · 민재 없음", () => {
    const echo = (p: (typeof books)[number]) => { const m = readMyeongri(MAT31_BOOKS[p].myeongri); return m.plan.echo.map(i => `${m.plan.rings[i].source} ${m.plan.rings[i].char}`); };
    expect(echo("P1")).toEqual(["대운 午"]);
    expect(echo("P1t0")).toEqual(["대운 午"]);
    expect(echo("P2")).toEqual([]);
  });
});

describe("0-② 사전 권유 꼴 「~야 → 결과」 — 때 꼴은 모습", () => {
  it("때를 뜻하는 「나서야 · 그제야 · 고서야 · 이제야」는 걸리지 않는다", () => {
    for (const t of ["누가 응원 한마디를 건네면 그제야 첫 줄을 실행하는 편이에요.", "산책을 한 바퀴 하고 나서야 부드러운 말로 다시 쓰는 편이에요.", "햇볕이 드는 창가 자리에 앉고서야 하루를 시작하는 편이에요.", "몇 해가 지나 이제야 그 말을 이해해요.", "두 해 뒤 표를 끊고 나서야 주변이 알게 돼요."]) {
      expect(adviceHits(t), t).toEqual([]);
      expect(isDirective(t), t).toBe(false);
    }
  });
  it("「~해야 → 결과」는 그대로 잡는다(본동사 「나서다」 포함) · 시키는 꼴은 처방 패턴이 따로 잡는다", () => {
    for (const t of ["골라야 실력이 따라와요.", "앞에 나서야 일이 풀려요.", "한 번 더 봐야 정확해요."]) expect(adviceHits(t), t).toContain("~야 → 결과(꼭 해야 함)");
    expect(isDirective("꽂힌 일에 기운을 다 쓰고 나서야 지친 줄 아니, 일의 중간마다 끊어 쉬는 종을 울려 두세요.")).toBe(true);
  });
});

describe("0-② 되살린 조후 장면 9줄 · 0-③ 보탬 · 흘림 규칙 모습 3줄", () => {
  const d = myeongriDict(), supp = myeongriSupplement();
  const KEYS = ["甲:winter", "乙:autumn", "乙:winter", "丙:summer", "丁:winter", "戊:summer", "戊:winter", "己:winter", "庚:winter"];
  it("9줄 = int4 id · from 원문 life.0 · 원문과 마지막 어절만 다름 · 해요체 · 처방 0 · 사전 모습에 든다", () => {
    for (const k of KEYS) {
      const id = `climate:${k}`, e = d.get("climate", k)!;
      const l = e.looks.find(x => x.src.startsWith(`int4:mr:${id}#looks.`));
      expect(l, id).toBeDefined();
      expect(l!.from).toBe(`${id}#life.0`);
      const o = e.left.find(x => x.src === l!.from)!;
      expect(toneOf(o.text)).toBe("니다");
      expect(toneOf(l!.text)).toBe("해요");
      expect(isDirective(l!.text), l!.text).toBe(false);
      const head = (s: string) => s.replace(/\s*\S+$/, "");
      expect(head(l!.text)).toBe(head(o.text));
      expect(sentencesOf(l!.text).length).toBe(1);
    }
    const n = Object.values(supp.entries).flatMap(v => v.looks ?? []).filter(l => l.id.startsWith("int4:")).length;
    expect(n).toBe(9);
  });
  it("규칙마다 모습 3줄 · 해요체 · 처방 0 · 보탬은 「그 기운이 맡은 쪽」이 살아나는 꼴(「그쪽 결이」 없음)", () => {
    for (const k of ["fill-add", "fill-flow"]) {
      const r = d.rules.get(k)!;
      expect(r.looks.length, k).toBe(3);
      expect(r.looks.map(l => l.src)).toEqual([0, 1, 2].map(i => `int31:mr:rule:${k}#looks.${i}`));
      for (const l of r.looks) { expect(toneOf(l.text), l.text).toBe("해요"); expect(isDirective(l.text), l.text).toBe(false); }
    }
    for (const l of d.rules.get("fill-add")!.looks) { expect(l.text).toContain("그 기운이 맡은 쪽"); expect(l.text).not.toContain("그쪽 결이"); }
  });
});

// ---------- 1~5 결합 판정 · 칸 · 사실 대조 · 브리프 · 시안 ----------
const readJson = <X>(p: string): X => JSON.parse(readFileSync(p, "utf8")) as X;
const haveAll = books.every(p => Object.values(MAT31_BOOKS[p]).every(f => existsSync(f)));
const fx = (p: (typeof books)[number]) => {
  const f = MAT31_BOOKS[p], book = readJson<AnnualBookLike>(f.book);
  return { f, book, F: computeFortune(fortuneInputOf(natalOf(book.draft.sheet), 2027)), Z: readZiwei(f.ziwei), M: readMyeongri(f.myeongri), slots: readJson<AnnualSlots>(f.slots) };
};
const crossOfBook = (p: (typeof books)[number]) => { const x = fx(p); return annualCrossOf(x.F, x.Z); };

describe.skipIf(!haveAll)("1 결합 판정(cross.ts — 영역 단위)", () => {
  // 합성: 민재 책의 운 · 자미 값에서 영역 세기와 사화가 앉은 궁만 바꾼다(지정하지 않은 사화는 영역이 없는 궁 — 명 · 복덕 · 전택 · 부모).
  const NO_AREA: readonly PalaceId[] = ["myeong", "bokdeok", "jeontaek", "bumo"];
  const syn = (lv: Partial<Record<AreaId, Level>>, at: readonly (readonly [MutagenId, PalaceId])[]) => {
    const x = fx("P2"), pal = new Map(at);
    const F: Fortune = { ...x.F, areas: x.F.areas.map(a => ({ ...a, level: lv[a.id] ?? a.level })) };
    const Z: AnnualZiwei = { ...x.Z, mutagens: x.Z.mutagens.map((m, i) => ({ ...m, palace: pal.get(m.mutagen) ?? NO_AREA[i] })) };
    return annualCrossOf(F, Z);
  };
  const kinds = (c: AnnualCross) => c.areas.map(a => `${a.area}:${a.kind}:${a.relation}`);
  it("겹침 = 명리 보통 · 뚜렷 + 그 영역 궁의 화록 · 화권 · 화과 → 1장 한 줄 영역", () => {
    for (const lv of [2, 3] as const) for (const m of ["rok", "gwon", "gwa"] as const) {
      const c = syn({ work: lv }, [[m, "gwanrok"]]);
      expect(kinds(c), `${lv} ${m}`).toEqual(["work:overlap:겹침"]);
      expect(c.glance).toBe("work");
      expect(c.areas[0].phrase).toBe(CROSS_PHRASE.overlap);
    }
  });
  it("엇갈림 = 뚜렷 + 화기(마음이 오래 머묾) · 조용 · 은은 + 화록(세기 낱말은 그 영역 값) — 1장 한 줄은 없다", () => {
    const big = syn({ work: 3 }, [["gi", "gwanrok"]]);
    expect(kinds(big)).toEqual(["work:bigMind:엇갈림"]);
    expect(big.areas[0].phrase).toBe("신호는 큰데 마음이 오래 쓰이는 곳");
    expect(big.glance).toBeNull();
    const q0 = syn({ money: 0 }, [["rok", "jaebaek"]]), q1 = syn({ money: 1 }, [["rok", "jaebaek"]]);
    expect(kinds(q0)).toEqual(["money:quietEase:엇갈림"]);
    expect(q0.areas[0].phrase).toBe("운 신호가 조용한 영역인데 힘을 덜 들여도 풀리는 곳");
    expect(q1.areas[0].phrase).toBe("운 신호가 은은한 영역인데 힘을 덜 들여도 풀리는 곳");
    expect([q0.glance, q1.glance]).toEqual([null, null]);
  });
  it("그 밖은 결합 없음(억지 공통점 금지): 은은 + 화과 · 보통 + 화기 · 조용 + 화권 · 은은 + 화기 · 보통 · 뚜렷만 있고 사화 없음", () => {
    for (const [lv, m] of [[1, "gwa"], [2, "gi"], [0, "gwon"], [1, "gi"], [0, "gi"], [1, "gwon"], [0, "gwa"]] as const) expect(syn({ love: lv }, [[m, "bucheo"]]).areas, `${lv} ${m}`).toEqual([]);
    expect(syn({ work: 3, money: 3 }, []).areas).toEqual([]);
  });
  it("한 영역에 겹침과 화기가 함께면 겹침 · mixed · 화기는 gi(5장이 함께 말함 — INT-4.1) · 1장 한 줄에서 뺌 · 관계를 만들지 않은 사화는 others", () => {
    const c = syn({ work: 3 }, [["gwon", "gwanrok"], ["gi", "gwanrok"]]);
    expect(c.areas[0]).toMatchObject({ area: "work", kind: "overlap", relation: "겹침", mixed: true, lead: "gwon" });
    expect(c.areas[0].stars.map(s => s.mutagen)).toEqual(["gwon"]);
    expect(c.areas[0].gi.map(s => s.mutagen)).toEqual(["gi"]);
    expect(c.areas[0].others).toEqual([]);
    expect(c.glance).toBeNull();
    expect(crossSummary(c.areas[0])).toContain(`같은 영역에 화기 ${c.areas[0].gi[0].starKo}(관록궁)도 — 마음이 오래 머묾`);
    const y = syn({ work: 1 }, [["rok", "gwanrok"], ["gwa", "gwanrok"]]);
    expect(y.areas[0]).toMatchObject({ kind: "quietEase", mixed: false, lead: "rok" });
    expect(y.areas[0].others.map(s => s.mutagen)).toEqual(["gwa"]);
  });
  it("사람 = 노복궁 · 형제궁 → 한 영역으로 묶는다(사화 차례 = 화록 · 화권 · 화과 · 화기)", () => {
    const c = syn({ people: 2 }, [["gwa", "nobok"], ["rok", "hyeongje"]]);
    expect(kinds(c)).toEqual(["people:overlap:겹침"]);
    expect(c.areas[0].stars.map(s => `${s.mutagen}:${s.palace}`)).toEqual(["rok:hyeongje", "gwa:nobok"]);
  });
  it("1장 한 줄 = 가장 센 겹침 하나: 명리 세기 높은 쪽 → 화록 > 화권 > 화과 · 엇갈림만 있으면 없음", () => {
    expect(syn({ work: 2, money: 3 }, [["rok", "gwanrok"], ["gwa", "jaebaek"]]).glance).toBe("money");
    expect(syn({ work: 2, money: 2 }, [["gwa", "gwanrok"], ["rok", "jaebaek"]]).glance).toBe("money");
    expect(syn({ work: 2, money: 2 }, [["gwon", "gwanrok"], ["gwa", "jaebaek"]]).glance).toBe("work");
    const only = syn({ work: 3, money: 0 }, [["gi", "gwanrok"], ["rok", "jaebaek"]]);
    expect(kinds(only)).toEqual(["work:bigMind:엇갈림", "money:quietEase:엇갈림"]);
    expect(only.glance).toBeNull();
  });
  it("시안 세 권: 유나 일·학업 엇갈림(은은 + 화록 태음 · 화과 천기는 others) · 민재 일·학업 겹침(뚜렷 + 화권 천동 = 1장) · 유나 − 시간 결합 없음", () => {
    const p1 = crossOfBook("P1"), p2 = crossOfBook("P2"), t0 = crossOfBook("P1t0");
    expect(p1.areas.map(crossSummary)).toEqual(["일·학업 — 명리 은은 × 화록 태음(관록궁) · 엇갈림(운 신호가 은은한 영역인데 힘을 덜 들여도 풀리는 곳)"]);
    expect(p1.areas[0].others.map(s => `${s.mutagenKo} ${s.starKo}`)).toEqual(["화과 천기"]);
    expect(p1.glance).toBeNull();
    expect(p2.areas.map(crossSummary)).toEqual(["일·학업 — 명리 뚜렷 × 화권 천동(관록궁) · 겹침(두 풀이가 함께 가리키는 곳)"]);
    expect(p2.glance).toBe("work");
    expect(t0).toEqual({ hasChart: false, areas: [], glance: null });
  });
});

describe.skipIf(!haveAll)("2 · 3 결합 칸 · 결합 사실 대조", () => {
  it("칸 검사: 「있어야 하는데 빔」만 오류(빈 칸이 정상인 칸) · 시안 세 권 0", () => {
    const p1 = crossOfBook("P1"), p2 = crossOfBook("P2"), t0 = crossOfBook("P1t0"), empty = { glance: {}, areas: {} };
    expect(crossSlotGaps(empty, p2).map(x => x.path)).toEqual([CROSS_GLANCE_PATH, crossAreaPath("work")]);
    expect(crossSlotGaps(empty, p1).map(x => x.path)).toEqual([crossAreaPath("work")]);
    expect(crossSlotGaps(empty, t0)).toEqual([]);
    expect(crossSlotGaps({ glance: { cross: { text: " " } }, areas: { work: { cross: "" } } }, p2)).toHaveLength(2);
    for (const p of books) expect(crossSlotGaps(fx(p).slots, crossOfBook(p)), p).toEqual([]);
  });
  it("경로: 1장 glance.cross · 5장 areas.<영역>.cross만 결합 칸", () => {
    for (const p of ["glance.cross", "glance.cross.text", "areas.work.cross", "areas.people.cross"]) expect(isCrossPath(p), p).toBe(true);
    for (const p of ["glance.crossing", "areas.work.lead", "areas.work.tip", "ziwei.stars.gwon.body", "glance.lucks.a"]) expect(isCrossPath(p), p).toBe(false);
  });
  const P2_GLANCE = "올해 일·학업은 명리 신호가 뚜렷하고 화권 천동도 이 영역에 힘을 실어, 두 풀이가 함께 가리키는 곳이에요.";
  const why = (c: AnnualCross, path: string, text: string) => checkCrossClaims([{ path, text }], c).map(x => x.why);
  it("시안 결합 문장은 규칙 9 통과", () => {
    for (const p of books) {
      const s = fx(p).slots, texts = annualTexts(s).filter(t => isCrossPath(t.path));
      expect(texts.length, p).toBe({ P1: 1, P2: 2, P1t0: 0 }[p]);
      expect(checkCrossClaims(texts, crossOfBook(p)), p).toEqual([]);
    }
    expect(why(crossOfBook("P2"), "glance.cross.text", P2_GLANCE)).toEqual([]);
  });
  it("결합 없는 책 · 영역 · 1장 한 줄 자리에 결합 문장 → 오류", () => {
    expect(why(crossOfBook("P1t0"), "areas.work.cross", "은은한 명리 신호에 화록 태음이 실려 두 풀이가 엇갈리는 곳이에요.")).toEqual(["출생 시간 없는 책인데 결합 문장 — 궁을 몰라 결합이 없다"]);
    expect(why(crossOfBook("P1"), "glance.cross.text", "올해 일·학업은 은은한 명리 신호에 화록 태음이 실려 두 풀이가 함께 가리키는 곳이에요.")).toEqual(["1장 한 줄인데 겹침 영역이 없다(억지 공통점 금지)"]);
    expect(why(crossOfBook("P2"), "areas.money.cross", "뚜렷한 명리 신호와 화권 천동이 겹쳐요.")).toEqual(["돈에 결합이 없는데 결합 문장"]);
  });
  it("관계 · 사화 · 별 · 영역 · 세기가 판정과 다르면 오류 · 부정한 반대 관계 낱말은 통과", () => {
    const p2 = crossOfBook("P2"), w = "areas.work.cross";
    const e1 = why(p2, w, "뚜렷한 명리 신호와 화권 천동이 엇갈리는 영역이에요.");
    expect(e1.some(x => x.startsWith("관계 낱말 없음 — 판정은 겹침")), e1.join(" / ")).toBe(true);
    expect(e1.some(x => x.startsWith("「엇갈」")), e1.join(" / ")).toBe(true);
    expect(why(p2, w, "뚜렷한 명리 신호와 화권 천동이 엇갈리지 않고 겹치는 영역이에요.")).toEqual([]);
    expect(why(p2, w, "뚜렷한 명리 신호와 화록 태음이 겹쳐요.")).toEqual(["사화 「화록」 — 이 결합의 사화는 화권", "별 「태음」 — 이 결합의 별은 천동"]);
    expect(why(p2, w, "뚜렷한 명리 신호와 화권 천동이 겹쳐 사랑·인연까지 번져요.")).toEqual(["영역 「사랑·인연」 — 이 결합의 영역은 일·학업"]);
    expect(why(p2, w, "은은한 명리 신호와 화권 천동이 겹쳐요.")).toEqual(["세기 「은은」 — 일·학업 세기는 뚜렷"]);
    expect(why(p2, w, "뚜렷한 명리 신호와 화권 천동이 재백궁에서 겹쳐요.")).toEqual(["궁 「재백궁」 — 이 결합의 궁은 관록궁"]);
    // 관계를 만들지 않은 사화(유나 일·학업의 화과 천기)는 문장에 쓰지 않는다(3장 몫).
    expect(why(crossOfBook("P1"), w, "은은한 명리 신호에 화록 태음과 화과 천기가 실려 두 풀이가 엇갈리는 곳이에요.")).toEqual(["사화 「화과」 — 이 결합의 사화는 화록", "별 「천기」 — 이 결합의 별은 태음"]);
  });
  it("근거 둘의 낱말(명리 · 자미)이 다 있어야 하고 1장 한 줄은 영역 이름을 담는다", () => {
    const p2 = crossOfBook("P2");
    expect(why(p2, "areas.work.cross", "뚜렷한 명리 신호가 겹치는 곳이에요.")).toEqual(["자미 근거 낱말(사화 · 별 이름)이 없다 — 결합 문장은 근거 둘의 낱말을 모두 담는다"]);
    expect(why(p2, "areas.work.cross", "화권 천동이 겹치는 곳이에요.")).toEqual(["명리 근거 낱말(세기 · 운 이름 · 명리 · 신호)이 없다 — 결합 문장은 근거 둘의 낱말을 모두 담는다"]);
    expect(why(p2, "glance.cross.text", "명리 신호가 뚜렷하고 화권 천동도 힘을 실어 두 풀이가 함께 가리키는 곳이에요.")).toEqual(["1장 한 줄에 영역 이름(일·학업)이 없다"]);
  });
  it("검사에 이어짐: 칸을 빼면 칸 검사 · 결합 없는 자리에 넣으면 사실 대조(규칙 9)", () => {
    const run = (p: (typeof books)[number], edit: (s: AnnualSlots) => AnnualSlots) => {
      const x = fx(p), input = readAnnualInput(x.f.input), tarot = readJson<TarotDraw>(x.f.tarot), slots = edit(x.slots);
      const lens = lensOfFixture(p, x.book), view = buildAnnualView(x.book, slots, tarot, input.line, x.Z, x.M, lens);
      return checkAnnualBook({ slots, fortune: x.F, tarot, callName: x.book.draft.callName, input, ziwei: x.Z, myeongri: x.M, brief: briefOfFixture(p, input), fixed: annualFixedTexts(view), order: annualOrderOf(view), how: { plan: view.how.plan, lens } }).problems;
    };
    for (const p of books) expect(run(p, s => s), p).toEqual([]);
    const noGlance = run("P2", s => ({ ...s, glance: { ...s.glance, cross: undefined } }));
    expect(noGlance.map(x => `${x.group} ${x.path}`)).toEqual([`칸 검사 ${CROSS_GLANCE_PATH}`]);
    const p1Glance = run("P1", s => ({ ...s, glance: { ...s.glance, cross: { source: "draft", text: "올해 일·학업은 은은한 명리 신호에 화록 태음이 실려 두 풀이가 함께 가리키는 곳이에요." } } }));
    expect(p1Glance.some(x => x.group === "사실 대조" && x.path.startsWith(CROSS_GLANCE_PATH) && x.why.includes("겹침 영역이 없다")), JSON.stringify(p1Glance)).toBe(true);
    const t0Area = run("P1t0", s => ({ ...s, areas: { ...s.areas, work: { ...s.areas.work, cross: "은은한 명리 신호에 화록 태음이 실려 두 풀이가 엇갈리는 곳이에요." } } }));
    expect(t0Area.some(x => x.group === "사실 대조" && x.path === crossAreaPath("work") && x.why.includes("출생 시간 없는")), JSON.stringify(t0Area)).toBe(true);
  });
  it("결합 되풀이(경고 · 보조): 3장 칸 문장과 비슷하거나 사화 · 궁 정의 꼴이면 잡고 시안 결합 문장은 0", () => {
    const zw = "화권은 그 궁에 힘과 주도권이 실리는 표시예요.";
    const r = (texts: InterpInput["texts"]) => checkInterpAnnual({ texts, callName: "민재", isFixedSlot: () => false }).problems.filter(x => x.rule === "결합 되풀이").map(x => [x.grade, x.group, x.path]);
    expect(r([{ path: "ziwei.stars.gwon.body", text: zw }, { path: "areas.work.cross", text: zw }])).toEqual([["경고", "보조", "areas.work.cross"]]);
    expect(r([{ path: "areas.work.cross", text: "관록궁은 일과 학업을 보는 자리예요." }])).toEqual([["경고", "보조", "areas.work.cross"]]);
    expect(CROSS_DEFINITION.test("화권은 힘이 실리는 표시예요.")).toBe(true);
    for (const p of books) {
      const s = fx(p).slots, texts = annualTexts(s);
      expect(checkInterpAnnual({ texts, callName: "유나", isFixedSlot: () => false }).problems.filter(x => x.rule === "결합 되풀이"), p).toEqual([]);
    }
  });
});

describe.skipIf(!haveAll)("4 브리프 결합 칸 · 13장 맞춰 보기 줄", () => {
  it("칸 = 판정(1장 한 줄은 겹침이 있을 때만 · 5장은 결합 쌍마다) · 1장은 계산 값만 · 5장은 명리 · 자미 모습 하나씩까지 · 검사 0", () => {
    for (const p of books) {
      const br = briefOfFixture(p), c = crossOfBook(p);
      expect(br.version).toBe("annual-brief-10");
      const slots = br.slots.filter(s => isCrossPath(s.path));
      expect(slots.map(s => s.path), p).toEqual([...(c.glance ? [CROSS_GLANCE_PATH] : []), ...c.areas.map(a => crossAreaPath(a.area))]);
      expect(br.calc.cross.hasChart).toBe(c.hasChart);
      expect(br.calc.cross.glance).toBe(c.glance);
      expect(br.calc.cross.pairs.map(x => `${x.area}:${x.relation}:${x.ziwei.map(z => z.mutagenKo).join("·")}`)).toEqual(c.areas.map(a => `${a.area}:${a.relation}:${a.stars.map(z => z.mutagenKo).join("·")}`));
      for (const x of br.calc.cross.pairs) { expect(x.myeongri.level).toBeTruthy(); expect(x.ziwei.length).toBeGreaterThan(0); }
      expect(briefProblems(br).filter(x => x.kind === "결합 칸"), p).toEqual([]);
      for (const s of slots) {
        expect(s.need, s.path).toContain(CROSS_RULE);
        if (s.path === CROSS_GLANCE_PATH) { expect(s.units).toEqual([]); expect(s.need.startsWith(NEED.calc)).toBe(true); expect(s.need).toContain(CROSS_PHRASE.overlap); continue; }
        expect(s.units.filter(u => u.row === "MR").length).toBeLessThanOrEqual(1);
        expect(s.units.filter(u => u.row === "ZW").length).toBeLessThanOrEqual(1);
        expect(s.units.filter(u => u.row !== "MR" && u.row !== "ZW")).toEqual([]);
        for (const u of s.units) expect(isDirective(u.text), u.text).toBe(false);
      }
    }
    expect(briefMarkdown(briefOfFixture("P2"))).toContain("## 명리 × 자미 결합");
  });
  it("칸과 판정이 다르면 결합 칸 오류: 칸 없음 · 판정에 없는 칸 · 1장 한 줄에 재료", () => {
    const p2 = briefOfFixture("P2"), p1 = briefOfFixture("P1");
    const k = (b: AnnualBrief) => briefProblems(b).filter(x => x.kind === "결합 칸").map(x => `${x.path} ${x.detail}`);
    expect(k({ ...p2, slots: p2.slots.filter(s => s.path !== CROSS_GLANCE_PATH) })).toEqual([`${CROSS_GLANCE_PATH} 판정에 있는데 칸 없음`]);
    const extra = { ...p1.slots.find(s => s.path === crossAreaPath("work"))!, path: crossAreaPath("money") };
    expect(k({ ...p1, slots: [...p1.slots, extra] })).toEqual([`${crossAreaPath("money")} 판정에 없는 결합 칸`]);
    const unit = p2.slots.find(s => s.path === crossAreaPath("work"))!.units[0] ?? p2.slots.flatMap(s => s.units).find(u => u.row === "ZW")!;
    expect(k({ ...p2, slots: p2.slots.map(s => (s.path === CROSS_GLANCE_PATH ? { ...s, units: [unit] } : s)) })).toContain(`${CROSS_GLANCE_PATH} 1장 한 줄은 계산 값만`);
  });
  it("13장 맞춰 보기 줄(니다체): 시간 있음 = 판정 규칙 · 시간 없음 = 맞춰 보지 않았다는 말만(궁 · 명반 낱말 없음)", () => {
    expect(crossMadeText(true)).toContain("두 풀이가 함께 가리키는 곳으로 적습니다");
    expect(crossMadeText(true)).toContain("두 풀이가 엇갈리는 곳으로 적습니다");
    expect(crossMadeText(false)).toBe("출생 시간이 없어 명리와 자미를 영역마다 맞춰 보지 않았습니다.");
    expect(crossMadeText(false)).not.toMatch(/궁|명반|사화/);
    for (const t of sentencesOf(crossMadeText(true))) expect(toneOf(t), t).toBe("니다");
  });
});

describe.skipIf(!haveAll)("2 · 5 화면 · 시안: 1장 한 줄 · 5장 결합 문장", () => {
  const draw = (p: (typeof books)[number]) => {
    const x = fx(p), input = readAnnualInput(x.f.input), v = buildAnnualView(x.book, x.slots, readJson<TarotDraw>(x.f.tarot), input.line, x.Z, x.M);
    const html = renderToStaticMarkup(createElement(AnnualV2, { v }));
    const ch = (n: number) => { const a = html.indexOf(`id="ch${n}"`); if (a < 0) return ""; const b = html.indexOf(`id="ch`, a + 1); return html.slice(a, b < 0 ? undefined : b); };
    return { v, x, html, ch };
  };
  const plain = (t: string) => t.replace(/\*\*|__/g, "");
  it("민재: 1장에 「두 풀이가 함께 가리키는 곳」 한 줄(일·학업 · 화권 천동) · 5장 일·학업에 결합 문장과 관계 꼴", () => {
    const d = draw("P2");
    expect(d.v.cross).toEqual(crossOfBook("P2"));
    expect(d.x.slots.glance.cross?.source).toBe("draft");
    const c1 = d.ch(1);
    expect(c1).toContain('data-cross="work"');
    expect(c1).toContain(CROSS_PHRASE.overlap);
    expect(c1).toContain(plain(d.x.slots.glance.cross!.text));
    expect(c1).toContain("일·학업 · 명리 뚜렷 × 화권 천동");
    const c5 = d.ch(5);
    expect(c5).toContain(plain(d.x.slots.areas.work.cross!));
    expect(c5).toContain(`두 풀이: ${crossSummary(d.v.cross.areas[0])}`);
  });
  it("유나: 1장 한 줄 없음(겹침 없음) · 5장 일·학업에 엇갈림 문장과 「운 신호가 은은한 영역인데 …」 · 유나 − 시간: 결합 칸 · 관계 꼴 0", () => {
    const y = draw("P1");
    expect(y.x.slots.glance.cross).toBeUndefined();
    expect(y.ch(1)).not.toContain("data-cross");
    expect(y.ch(5)).toContain(plain(y.x.slots.areas.work.cross!));
    expect(y.ch(5)).toContain("운 신호가 은은한 영역인데 힘을 덜 들여도 풀리는 곳");
    const t = draw("P1t0");
    expect(Object.values(t.x.slots.areas).filter(a => a.cross !== undefined)).toEqual([]);
    expect(t.html).not.toContain("data-cross");
    for (const k of Object.keys(CROSS_PHRASE) as (keyof typeof CROSS_PHRASE)[]) expect(t.ch(5)).not.toContain(CROSS_PHRASE[k]);
    expect(t.ch(5)).not.toContain("두 풀이:");
    expect(t.html).toContain(crossMadeText(false));
  });
  it("결합 칸 글자는 분량 상한 밖에 따로 센다(상한 6,000 그대로 — INT-5: 10장 쓰는 법 · 12장 결합 쌍 칸도 따로)", () => {
    for (const p of books) {
      const r = mat31Book(p);
      expect(r.crossChars, p).toBe(p === "P1t0" ? 0 : [...annualTexts(r.slots).filter(t => isCrossPath(t.path)).map(t => plain(t.text)).join("")].length);
      expect(r.charsV21 + r.zwChars + r.chainChars + r.crossChars + r.howChars).toBe(r.chars);
    }
    expect(MAT31_MAX_CHARS).toBe(6000);
  });
});

describe("6 조합 감사 도구(tools/paid/combo-audit.ts — 명리 × 자미)", () => {
  const { rows, refused } = measureCombo(40, 20261211);
  it("작은 표본: 충돌 0 · 시간 모름 책은 결합 0 · 브리프 결합 칸 = 판정 · 결합 칸마다 사전 모습을 찾은 곳 기록", () => {
    expect(rows.length + refused).toBe(40);
    for (const r of rows) expect(conflictsOf(r), `C${r.i + 1}`).toEqual([]);
    for (const r of rows.filter(x => !x.time)) { expect(r.cross.areas).toEqual([]); expect(r.brief.calc.cross.pairs).toEqual([]); }
    const timed = rows.filter(r => r.time);
    expect(timed.some(r => r.cross.areas.length)).toBe(true);
    for (const r of timed) for (const p of r.brief.calc.cross.pairs) {
      expect(["고름", "조용", "빈칸", "다 쓰임"]).toContain(p.looks.mr.why);
      expect(p.looks.zw.tried.map(t => t.id.split(":")[0])).toEqual(["cell", "palace", "star", "mutagen"]);
      if (p.looks.mr.why === "조용") expect(p.looks.mr.tried).toEqual([]);
    }
    const md = reportCombo(rows, 40, 20261211, refused);
    expect(md).toContain("충돌 있는 책: 0 / ");
    expect(summaryOf(rows).conflicts).toBe(0);
  });
  it("충돌 대조가 실제로 잡는다(1장 영역이 엇갈림 · 시간 없음 책에 결합)", () => {
    const r = rows.find(x => x.time && x.cross.areas.some(a => a.relation === "엇갈림"));
    if (r) {
      const a = r.cross.areas.find(x => x.relation === "엇갈림")!;
      expect(conflictsOf({ ...r, cross: { ...r.cross, glance: a.area } }).some(x => x.includes("↔ 5장 엇갈림"))).toBe(true);
    }
    const t = rows.find(x => !x.time)!, other = rows.find(x => x.time && x.cross.areas.length)!;
    expect(conflictsOf({ ...t, cross: { ...other.cross, hasChart: false } })).toContain("시간 없음 책에 결합");
  });
});

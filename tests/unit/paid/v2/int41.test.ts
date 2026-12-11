/**
 * INT-4.1(INTERP-01 §24 결정 1~4 · §25 결정 3 · 4 · 12-12 바로잡음): 명리 사전 모습 보충 · 자미 별 × 궁 새 글 · 3장 칸 모습 1 · 겹침 + 화기(mixed) ·
 *  「운 신호가 조용한 영역인데」 · 규칙 9 mixed · 규칙 10 시주(A 책) · 결제 준비 뜻 판(문구 판은 기록만). 호출 0 · 엔진 바꿈 0.
 */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { myeongriDict, myeongriSupplement } from "../../../../src/lib/paid/v2/myeongriDict";
import { ziweiDict, ziweiSupplement } from "../../../../src/lib/paid/v2/ziweiDict";
import { isDirective, sentencesOf } from "../../../../src/lib/paid/v2/principle";
import { toneOf } from "../../../../src/lib/paid/v2/interpRules";
import { CHILD_CLAIM, ZIWEI_CLASS_BAN, checkClaims, checkCrossClaims, NOON_HOUR_CLAIM } from "../../../../src/lib/paid/v2/claimsCheck";
import { annualCrossOf, crossGiNote, crossPhraseOf, crossSummary, CROSS_PHRASE } from "../../../../src/lib/paid/v2/cross";
import { buildAnnualBrief, CROSS_MIXED_RULE, type AnnualBrief } from "../../../../src/lib/paid/v2/annualBrief";
import { crossMadeText } from "../../../../src/lib/paid/v2/annualFixed";
import { computeFortune, fortuneInputOf, type AreaId, type Fortune, type Level } from "../../../../src/lib/paid/v2/fortune";
import { measureOf, natalOf, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import { PALACE_AREA, type AnnualZiwei } from "../../../../src/lib/paid/v2/ziwei";
import type { AnnualMyeongri } from "../../../../src/lib/paid/v2/myeongri";
import type { TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import { MUTAGEN_NAMES, PALACE_NAMES, STAR_NAMES, type MutagenId, type PalaceId, type StarId } from "../../../../src/lib/ziwei/ids";
import { MAT31_BOOKS, briefOfFixture, readAnnualInput, readMyeongri, readZiwei } from "../../../../tools/paid/v2-brief";
import { gateBirthTime, judgeBirthTimes } from "../../../../src/lib/paid/order/birthTime";
import { BIRTH_TIME_COPY_MEANING, BIRTH_TIME_COPY_VERSION, sameBirthCopyMeaning } from "../../../../src/lib/paid/order/birthTimeCopy";

const books = ["P1", "P2", "P1t0"] as const;
const haveAll = books.every(p => Object.values(MAT31_BOOKS[p]).every(f => existsSync(f)));
const readJson = <X>(p: string): X => JSON.parse(readFileSync(p, "utf8")) as X;
const head = (s: string) => s.replace(/\s*\S+$/, "");

// ---------- 1 명리 사전 모습 보충(INT-4 결정 1) ----------
describe("1 명리 사전 모습 보충 — 원문 니다체 모습 줄을 끝 어절만 해요체로 · 항목마다 모습 4줄까지", () => {
  const d = myeongriDict(), supp = myeongriSupplement();
  /** 사전 항목(보충 파일 열쇠 = 원문 재료 id — 사전 갈래와 다를 수 있음: gwiin:* → 신살). */
  const entryOf = (id: string) => [...d.entries.values()].flatMap(m => [...m.values()]).find(e => e.id === id) ?? null;
  const ours = Object.entries(supp.entries).flatMap(([id, v]) => (v.looks ?? []).filter(l => l.id.startsWith("int41:")).map(l => ({ id, l })));
  /** 고르지 않는 줄(직업 · 관계 · 자녀 · 건강 · 성별 전제) — 낱말로 보는 바깥 울타리. */
  const PREMISE = /(?<![가-힣])(?:직업|직장|회사|상사|부하|남편|아내|배우자|애인|연인|결혼|이혼|자녀|자식|아이를|건강|질병|병원|여성|남성|여자|남자)/;
  it("64줄 · id = int41:mr:<항목>#looks.<자리> · from = 같은 항목의 원문 자리", () => {
    expect(ours).toHaveLength(64);
    expect(supp.version).toBe("int41-myeongri-principle-4");
    for (const { id, l } of ours) {
      expect(l.id, l.id).toMatch(new RegExp(`^int41:mr:${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}#looks\\.\\d+$`));
      expect(l.from.startsWith(`${id}#`), l.id).toBe(true);
    }
  });
  it("줄마다: 원문(사전 left — 니다체)이 있고 · 끝 어절만 다름 · 해요체 한 문장 · 처방 0 · 「조용 · 남두 · 북두」 · 자녀 · 전제 낱말 0", () => {
    for (const { id, l } of ours) {
      const e = entryOf(id)!;
      expect(e, id).toBeTruthy();
      const mine = e.looks.find(x => x.src === l.id);
      expect(mine, l.id).toBeDefined();
      const o = e.left.find(x => x.src === l.from);
      expect(o, `${l.id} ← ${l.from}`).toBeDefined();
      expect(toneOf(o!.text), l.from).toBe("니다");
      expect(toneOf(l.text), l.text).toBe("해요");
      expect(head(l.text), l.id).toBe(head(o!.text));
      expect(sentencesOf(l.text).length, l.text).toBe(1);
      expect(isDirective(l.text), l.text).toBe(false);
      expect(l.text, l.text).not.toMatch(/조용|남두|북두/);
      expect(l.text.match(CHILD_CLAIM), l.text).toBeNull();
      expect(l.text, l.text).not.toMatch(PREMISE);
    }
  });
  it("항목마다 모습 4줄까지(보충한 항목 20곳 — 방합은 원문에 쓸 줄이 3줄뿐)", () => {
    const ids = [...new Set(ours.map(x => x.id))];
    expect(ids).toHaveLength(20);
    for (const id of ids) {
      const n = entryOf(id)!.looks.length;
      expect(n, id).toBeLessThanOrEqual(4);
      expect(n, id).toBe(id === "relation:BANGHAP" ? 3 : 4);
    }
  });
});

// ---------- 2 자미 별 × 궁 새 글(INT-4 결정 2) ----------
describe("2 자미 별 × 궁 새 글 — 2027 사화 별 넷 × 영역 궁에서 모습 없던 14칸 · 칸마다 2줄", () => {
  const z = ziweiDict(), supp = ziweiSupplement();
  const STARS: readonly StarId[] = ["taeeum", "cheondong", "cheongi", "geomun"];
  const AREA_PALACES = (Object.entries(PALACE_AREA) as [PalaceId, AreaId | null][]).filter(([, a]) => !!a).map(([p]) => p);
  const NAMES = new RegExp([...Object.values(STAR_NAMES).map(s => s.ko), ...Object.values(PALACE_NAMES).map(p => p.ko), ...Object.values(MUTAGEN_NAMES).map(m => m.ko), "명반", "궁(?![리금])"].join("|"));
  const NEW = Object.entries(supp.cells).filter(([, c]) => (c.looks ?? []).some(l => l.id.startsWith("int41:")));
  it("14칸 × 2줄 · id = int41:zw:cell:<별>@<궁>#<자리> · from = 별 id + 궁 id", () => {
    expect(supp.version).toBe("int41-ziwei-principle-3");
    expect(NEW.map(([k]) => k).sort()).toEqual(["cheondong@jaebaek", "cheondong@jilaek", "cheondong@nobok", "cheongi@hyeongje", "cheongi@jilaek", "cheongi@nobok", "geomun@hyeongje", "geomun@jaebaek", "geomun@jilaek", "geomun@nobok", "taeeum@cheoni", "taeeum@hyeongje", "taeeum@jilaek", "taeeum@nobok"]);
    for (const [k, c] of NEW) {
      const [star, palace] = k.split("@");
      expect(c.looks!.map(l => l.id), k).toEqual([0, 1].map(i => `int41:zw:cell:${k}#${i}`));
      for (const l of c.looks!) expect(l.from, l.id).toBe(`zw:star:${star} + zw:palace:${palace}(새 글 — 원문 칸 모습 없음)`);
    }
  });
  it("줄마다 해요체 한 문장 · 처방 0 · 별 · 궁 · 사화 이름 · 「남두 · 북두」 · 자녀 0 · 사전 칸(cell)에 든다", () => {
    for (const [k, c] of NEW) {
      const [star, palace] = k.split("@") as [StarId, PalaceId];
      const cell = z.cell(star, palace)!;
      for (const l of c.looks!) {
        expect(toneOf(l.text), l.text).toBe("해요");
        expect(sentencesOf(l.text).length, l.text).toBe(1);
        expect(isDirective(l.text), l.text).toBe(false);
        expect(l.text, l.text).not.toMatch(NAMES);
        expect(l.text.match(ZIWEI_CLASS_BAN), l.text).toBeNull();
        expect(l.text.match(CHILD_CLAIM), l.text).toBeNull();
        expect(cell.looks.map(x => x.src), k).toContain(l.id);
      }
    }
  });
  it("2027 사화 별 넷 × 영역 궁 28칸에 모습 없는 칸 0", () => {
    for (const s of STARS) for (const p of AREA_PALACES) expect(z.cell(s, p)?.looks.length ?? 0, `${s}@${p}`).toBeGreaterThan(0);
  });
});

// ---------- 3 3장 칸 모습 1 · 결합 칸 자미 모습 ----------
describe.skipIf(!haveAll)("3장은 별 × 궁 칸 모습 1줄만(남은 줄은 결합 칸 재료)", () => {
  it("시안 두 권(시간 있음): 사화마다 칸 모습 단위 ≤ 1", () => {
    for (const p of ["P1", "P2"] as const) {
      const br = briefOfFixture(p);
      for (const s of br.slots.filter(x => x.path.startsWith("ziwei.stars."))) expect(s.units.filter(u => /:zw:cell:/.test(u.id)).length, `${p} ${s.path}`).toBeLessThanOrEqual(1);
    }
  });
});

// ---------- 4 겹침 + 화기(mixed) · 낱말 ----------
describe.skipIf(!haveAll)("4 겹침 + 화기 = mixed: 1장 한 줄에서 뺌 · 5장은 겹침 그대로 화기도 함께", () => {
  const fx = (p: (typeof books)[number]) => {
    const f = MAT31_BOOKS[p], book = readJson<AnnualBookLike>(f.book);
    return { f, book, F: computeFortune(fortuneInputOf(natalOf(book.draft.sheet), 2027)), Z: readZiwei(f.ziwei), M: readMyeongri(f.myeongri) };
  };
  const NO_AREA: readonly PalaceId[] = ["myeong", "bokdeok", "jeontaek", "bumo"];
  const synZ = (at: readonly (readonly [MutagenId, PalaceId])[]): AnnualZiwei => { const x = fx("P2"), pal = new Map(at); return { ...x.Z, mutagens: x.Z.mutagens.map((m, i) => ({ ...m, palace: pal.get(m.mutagen) ?? NO_AREA[i] })) }; };
  const synF = (lv: Partial<Record<AreaId, Level>>): Fortune => { const x = fx("P2"); return { ...x.F, areas: x.F.areas.map(a => ({ ...a, level: lv[a.id] ?? a.level })) }; };
  const syn = (lv: Partial<Record<AreaId, Level>>, at: readonly (readonly [MutagenId, PalaceId])[]) => annualCrossOf(synF(lv), synZ(at));
  it("보통 · 뚜렷 겹침 + 같은 영역 궁 화기 = mixed(gi) · 1장 한 줄 없음 · others에 화기 없음", () => {
    for (const lv of [2, 3] as const) {
      const c = syn({ work: lv }, [["gwa", "gwanrok"], ["gi", "gwanrok"]]);
      expect(c.areas[0], `${lv}`).toMatchObject({ area: "work", kind: "overlap", relation: "겹침", mixed: true, lead: "gwa" });
      expect(c.areas[0].gi.map(s => s.mutagen)).toEqual(["gi"]);
      expect(c.areas[0].others).toEqual([]);
      expect(c.glance).toBeNull();
    }
    // 사람 영역(노복 · 형제): 다른 궁의 화기도 같은 영역이면 mixed.
    const people = syn({ people: 2 }, [["rok", "nobok"], ["gi", "hyeongje"]]);
    expect(people.areas[0]).toMatchObject({ area: "people", mixed: true });
    expect(people.glance).toBeNull();
  });
  it("화기가 다른 영역이면 mixed 아님 · 1장 한 줄은 mixed 아닌 겹침에서 고른다", () => {
    const c = syn({ work: 3, money: 2 }, [["gwon", "gwanrok"], ["gi", "jaebaek"], ["rok", "bucheo"]]);
    expect(c.areas.find(a => a.area === "work")).toMatchObject({ mixed: false, gi: [] });
    const two = syn({ work: 3, money: 2 }, [["gwon", "gwanrok"], ["gi", "gwanrok"], ["gwa", "jaebaek"]]);
    expect(two.areas.map(a => `${a.area}:${a.mixed}`)).toEqual(["work:true", "money:false"]);
    expect(two.glance).toBe("money");
  });
  it("요약 · 브리프 5장 칸 need에 화기 함께 · 1장 칸 없음 · 규칙 9: 화기 없는 5장 문장 = 오류 · 화기 이름 허용", () => {
    const F = synF({ work: 3 }), Z = synZ([["gwon", "gwanrok"], ["gi", "gwanrok"]]), c = annualCrossOf(F, Z), a = c.areas[0];
    const gi = a.gi[0], giWord = `${gi.mutagenKo} ${gi.starKo}(${gi.palaceKo})`;
    expect(crossGiNote(a)).toBe(`같은 영역에 ${giWord}도 — 마음이 오래 머묾`);
    expect(crossSummary(a)).toBe(`일·학업 — 명리 뚜렷 × 화권 천동(관록궁) · 겹침(두 풀이가 함께 가리키는 곳) · 같은 영역에 ${giWord}도 — 마음이 오래 머묾`);
    const x = fx("P2"), input = readAnnualInput(x.f.input), tarot = readJson<TarotDraw>(x.f.tarot);
    const br: AnnualBrief = buildAnnualBrief({ key: "annual:P2mixed:2027", callName: x.book.draft.callName, fortune: F, situation: input.situation, measure: measureOf(x.book.draft.sheet), tarot, line: input.line, ziwei: Z, myeongri: x.M as AnnualMyeongri });
    expect(br.slots.some(s => s.path === "glance.cross")).toBe(false);
    const slot = br.slots.find(s => s.path === "areas.work.cross")!;
    expect(slot.need).toContain(CROSS_MIXED_RULE);
    expect(slot.need).toContain(`함께 말할 화기: ${gi.mutagenKo}(마음이 오래 머묾) ${gi.starKo} · ${gi.palaceKo}`);
    expect(br.calc.cross.pairs[0]).toMatchObject({ mixed: true, gi: [{ mutagenKo: "화기", starKo: gi.starKo, palaceKo: gi.palaceKo }] });
    const w = (t: string) => checkCrossClaims([{ path: "areas.work.cross", text: t }], c).map(p => p.why);
    expect(w("뚜렷한 명리 신호와 화권 천동이 겹쳐 일에 힘이 붙어요.")).toEqual([`같은 영역의 ${giWord}를 함께 말하지 않음 — 겹침과 화기가 함께인 영역은 화기도 말한다`]);
    expect(w(`뚜렷한 명리 신호와 화권 천동이 겹치고, 같은 자리의 화기 ${gi.starKo}는 마음이 오래 머무는 일을 하나 남겨요.`)).toEqual([]);
    expect(w("뚜렷한 명리 신호와 화권 천동이 겹치고 화과도 붙어요.").some(x => x.startsWith("사화 「화과」"))).toBe(true);
    // 1장 한 줄 자리에 mixed 영역 문장 = 오류(판정이 1장 한 줄을 내지 않음).
    expect(checkCrossClaims([{ path: "glance.cross.text", text: "올해 일·학업은 명리 신호가 뚜렷하고 화권 천동이 겹쳐요." }], c).map(p => p.why)).toEqual(["1장 한 줄인데 겹침 영역이 없다(억지 공통점 금지)"]);
  });
  it("「운 신호가 조용한 영역인데 …」 꼴(사전 · 브리프 · 13장) — 낱말 규칙에 걸리지 않음", () => {
    expect(CROSS_PHRASE.quietEase).toBe("운 신호가 조용한 영역인데 힘을 덜 들여도 풀리는 곳");
    expect(crossPhraseOf("quietEase", 1)).toBe("운 신호가 은은한 영역인데 힘을 덜 들여도 풀리는 곳");
    expect(crossMadeText(true)).toContain("명리 세기가 조용 · 은은한 영역인데 화록이 있으면");
    expect(crossMadeText(true)).toContain("함께 가리키는 영역에 화기도 있으면 그 화기도 함께 적고, 1장의 한 줄로는 고르지 않습니다.");
    for (const t of [crossMadeText(true), crossMadeText(false)]) expect(t).not.toMatch(/조용한데|은은한데/);
    const x = fx("P1"), tarot = readJson<TarotDraw>(x.f.tarot);
    const words = (t: string) => checkClaims([{ path: "areas.work.cross", text: t }], { fortune: x.F, tarot }).filter(p => p.rule === "낱말").map(p => p.why);
    expect(words(`일·학업은 ${CROSS_PHRASE.quietEase}이에요.`)).toEqual([]);
    expect(words("일·학업은 운 신호는 조용한데 힘을 덜 들여도 풀려요.")).toHaveLength(1);
  });
});

// ---------- 5 규칙 10 시주(A 책에도 — §25 결정 3) ----------
describe.skipIf(!haveAll)("5 규칙 10 시주 쪽 = 출생 시간 없는 책 모두(A · B) · 확정 말 쪽 = B(정오)만", () => {
  const ctx = (p: (typeof books)[number]) => { const f = MAT31_BOOKS[p], book = readJson<AnnualBookLike>(f.book); return { fortune: computeFortune(fortuneInputOf(natalOf(book.draft.sheet), 2027)), tarot: readJson<TarotDraw>(f.tarot), ziwei: readZiwei(f.ziwei), myeongri: readMyeongri(f.myeongri) }; };
  const run = (p: (typeof books)[number], text: string, extra: { assumed?: boolean } = {}) => checkClaims([{ path: "flow.steps.natal.body", text }], { ...ctx(p), ...extra }).filter(x => x.rule === "10 가정").map(x => x.why);
  it("A(유나 − 시간 · hasHour 없음): 시주를 있는 것처럼 = 오류(시간 모름 문구) · 정오 확정 말은 B만", () => {
    expect(ctx("P1t0").myeongri.hasHour).toBe(false);
    expect(run("P1t0", "당신의 시주가 단단한 바탕이 돼요.")).toEqual(["「시주」 — 출생 시간 모름 책에는 시주가 없다(6자로 푼다)"]);
    expect(run("P1t0", "時柱의 경금이 받쳐 줘요.")).toHaveLength(1);
    expect(run("P1t0", "정확한 원국으로 보면 올해는 밝아요.")).toEqual([]);
    expect(run("P1t0", "정확한 원국으로 보면 올해는 밝아요.", { assumed: true })).toHaveLength(1);
  });
  it("안 걸림: 「시주 없이 · 시주는 없 · 시주(時柱)는 없 · 시주와 … 없이」 · 시간 있는 책(유나 · 민재)", () => {
    for (const t of ["이 책은 시주 없이 여섯 글자로 읽어요.", "시주는 없지만 바탕은 또렷해요.", "시주(時柱)는 없어서 여섯 글자로 읽어요.", "출생 시간이 없어 시주와 자미두수 별 자리 없이 풀어요."]) {
      expect(run("P1t0", t), t).toEqual([]);
      expect([...t.matchAll(NOON_HOUR_CLAIM)], t).toEqual([]);
    }
    expect(run("P1", "당신의 시주가 단단한 바탕이 돼요.")).toEqual([]);
    expect(run("P2", "당신의 시주가 단단한 바탕이 돼요.")).toEqual([]);
  });
  it("명리 값이 없으면 자미 명반 없음으로 안다(없으면 assumed만)", () => {
    const c = ctx("P1t0"), t = [{ path: "flow.steps.natal.body", text: "당신의 시주가 단단한 바탕이 돼요." }];
    expect(checkClaims(t, { fortune: c.fortune, tarot: c.tarot, ziwei: c.ziwei }).filter(x => x.rule === "10 가정")).toHaveLength(1);
    expect(checkClaims(t, { fortune: c.fortune, tarot: c.tarot }).filter(x => x.rule === "10 가정")).toEqual([]);
  });
});

// ---------- 6 결제 준비: 갈래만 맞으면 통과 · 문구 판은 기록만 · 뜻 판(§25 결정 4) ----------
describe("6 결제 준비 동의: 갈래 · 선택 + 뜻 판이 같으면 통과 — 문구 판은 동의 기록에 그대로", () => {
  const AT = new Date("2026-12-12T03:00:00.000Z");
  const annual = (p: Record<string, unknown>) => ({ productKey: "annual_fortune", productSlug: "annual-fortune", person: { name: "테스트", gender: "FEMALE", mbtiType: "INFP", ...p },
    userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "", focusAreas: [] }, productOptions: { contentVersion: "v3", selectedYear: "2027" } });
  const claim = { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true };
  const unknown = (birthDate: string) => ({ birthDate, birthTime: "", birthTimeUnknown: true, approximateBirthTimeSlot: "" });
  it("옛 판(ord1-2026-12-11)으로 받은 동의 = 뜻이 같아 통과(배포 순간 409 고리 없음) · 기록은 받은 판 그대로", async () => {
    const a = (await judgeBirthTimes(annual(unknown("1990-05-10")), claim))!, b = (await judgeBirthTimes(annual(unknown("1990-02-04")), claim))!;
    expect(gateBirthTime(a, { A: { branch: "A", copy: "ord1-2026-12-11", choice: "proceed" } }, AT)).toEqual({ ok: true, record: { v: 1, A: { branch: "A", copy: "ord1-2026-12-11", choice: "proceed", at: AT.toISOString() } }, noon: [], swap: [] });
    expect(gateBirthTime(b, { A: { branch: "B", copy: "ord1-2026-12-11", choice: "noon" } }, AT)).toMatchObject({ ok: true, noon: ["A"], record: { A: { copy: "ord1-2026-12-11" } } });
    expect(gateBirthTime(a, { A: { branch: "A", copy: BIRTH_TIME_COPY_VERSION, choice: "proceed" } }, AT)).toMatchObject({ ok: true, record: { A: { copy: BIRTH_TIME_COPY_VERSION } } });
  });
  it("모르는 판 · 빈 판 · 물려받은 이름(toString) = 거절 · 뜻이 바뀐 판이면 그 갈래만 다시 묻는다", async () => {
    for (const copy of ["ord1-old", "", undefined, "toString", "__proto__"]) { expect(sameBirthCopyMeaning(copy, "A"), String(copy)).toBe(false); expect(sameBirthCopyMeaning(copy, "B"), String(copy)).toBe(false); }
    const table = BIRTH_TIME_COPY_MEANING as Record<string, Record<"A" | "B", number>>;
    const cur = table[BIRTH_TIME_COPY_VERSION];
    table["test-future"] = { A: cur.A, B: cur.B + 1 };
    try {
      expect(sameBirthCopyMeaning("test-future", "A")).toBe(true);
      expect(sameBirthCopyMeaning("test-future", "B")).toBe(false);
      const b = (await judgeBirthTimes(annual(unknown("1990-02-04")), claim))!;
      expect(gateBirthTime(b, { A: { branch: "B", copy: "test-future", choice: "noon" } }, AT).ok).toBe(false);
    } finally { delete table["test-future"]; }
  });
});

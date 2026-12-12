// R-2 준비(호출 0 — INTERP-01 §13-7 · §30 · §31): a 모습 줄 11 · b 결과 단정 경고는 작가 글에만 · c 운 세기 말 · d 무료 기록 계약 맞춤(23면 · tests 칸 · 친구 답 6) · e 신년 작가(칸 계약 · 지시 · 잘림 · 경고로 내린 상한).
//  종합(paid-v1) 결과지 · 작가 입력은 이번 준비 전(c8a01506)과 같다(고정 해시).
//  · R-2 C 고정 자료(.cache 책)가 없으면 그 묶음은 건너뛴다.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { writerKnowledge } from "@/lib/writer/publish";
import { classifyCall } from "@/lib/writer/runner";
import { OTHERS_MIN_ANSWERS } from "@/lib/paid/measure/read";
import { FACET_IDS, NEW_FACET_IDS, RECORD_FACET_IDS, type SnapshotRecord } from "@/lib/paid/measure/snapshot";
import { annualLensOfRecord, ANNUAL_FRIEND_MIN_ANSWERS, ANNUAL_LENS_VERSION, FUTURE_FACETS, isAnnualLens, LENS_FACETS, lensMbtiOf, lensMismatch } from "@/lib/paid/v2/lens";
import { FACET_DIM } from "@/lib/paid/v2/how";
import { checkClaims, LEVEL_NAME, LEVEL_SAY } from "@/lib/paid/v2/claimsCheck";
import { r2Warnings } from "@/lib/paid/v2/interpRules";
import { computeFortune, fortuneInputOf, type NatalPillars } from "@/lib/paid/v2/fortune";
import { TAROT_DRAW_VERSION, type TarotDraw } from "@/lib/paid/v2/tarot";
import { checkAnnualLengths } from "@/lib/paid/v2/annualSlots";
import { checkAnnualBook } from "@/lib/paid/v2/annualCheck";
import { annualCallClass, annualFieldsOf, annualWriterGaps, annualWriterSystem, annualWriterUser, ANNUAL_WRITER_HEAD, ANNUAL_WRITER_VERSION, assembleAnnualSlots, levelSayLine, parseAnnualWriter } from "@/lib/paid/v2/annualWriter";
import { ANNUAL_BRIEF_VERSION } from "@/lib/paid/v2/annualBrief";
import { PAID_WRITER_HEAD } from "../../../../tools/llm/budget";
import { R2C_RECORD } from "../../../../tools/paid/v2-annual-fixtures";
import { briefOfFixture, LENS_FILES, MAT31_BOOKS, readLens, readMyeongri, readZiwei } from "../../../../tools/paid/v2-brief";
import { mat31Book } from "../../../../tools/paid/v2-mat31-check";

const sha = (x: unknown) => createHash("sha256").update(typeof x === "string" ? x : JSON.stringify(x)).digest("hex").slice(0, 16);
const haveC = existsSync(MAT31_BOOKS.R2C.book) && existsSync(LENS_FILES.R2C);
const haveP1 = Object.values(MAT31_BOOKS.P1).every(f => existsSync(f));

describe("a 9장 모습 줄 11(looks-verdict 「고침」)", () => {
  const items = (JSON.parse(readFileSync("src/data/paid/v2/how/looks.json", "utf8")) as { items: { id: string; text: string; tag: unknown }[] }).items;
  const FIX: Readonly<Record<string, string>> = {
    "look.dm.壬.detailFocus.m": "일을 시작할 때 자잘한 부분보다 이 일이 어디로 가는지 큰 그림부터 그리는 편이에요.",
    "look.dm.己.planning.p": "생일이나 예약 날짜를 미리 달력에 적어 두고 하루 전에 한 번 더 챙기는 때가 많아요.",
    "look.dm.甲.planning.p": "여행을 갈 때는 목적지와 동선부터 정해 두고 움직이는 편이에요.",
    "look.dm.戊.intimacyPace.m": "낯선 사람에게는 한동안 반응을 아끼다가, 믿음이 생긴 뒤에야 마음을 여는 쪽이에요.",
    "look.zm.geomun.intimacyPace.m": "가까워지는 사이라도 말의 앞뒤가 맞는지 몇 번 확인한 뒤에야 속을 터놓는 쪽이에요.",
    "look.dm.丙.socialEnergy.p": "사람들과 함께 움직이는 날에는 손이 빨라지고 목소리에도 힘이 붙는 쪽이에요.",
    "look.mb.ESFJ.socialEnergy.p": "사람들과 밥을 먹으며 안부를 주고받은 날은 몸은 바빠도 마음이 가득 차는 쪽이에요.",
    "look.zm.tamrang.attentionSeeking.p": "노래든 장기든 보여 줄 기회가 오면 빼지 않고 먼저 나서는 편이에요.",
    "look.mb.INFJ.emotionalExpression.m": "모두가 들뜬 자리에서도 내 기분은 표정에 잘 드러내지 않는 쪽이에요.",
    "look.mb.ENFP.socialEnergy.p": "새 사람을 만나 이야기가 통하는 날에는 피곤했던 것도 잊고 눈이 반짝이는 편이에요.",
    "look.mb.INFJ.planning.p": "해 보고 싶은 일이 생기면 그 일까지 가는 순서를 마음속에 차례로 그려 두는 편이에요.",
  };
  it("고친 11줄 = 제안 글 · 줄 수 84 그대로", () => {
    expect(items.length).toBe(84);
    for (const [id, text] of Object.entries(FIX)) expect(items.find(x => x.id === id)?.text, id).toBe(text);
  });
});

describe("b 결과 단정 경고(c)는 작가 글에만 — 재료 문장에는 걸지 않는다", () => {
  it("같은 문장: 작가 글이면 걸리고 · 재료(material)면 0", () => {
    const s = "그렇게 하면 흐름이 끊기지 않아요.";
    expect(r2Warnings(s).fix.length).toBeGreaterThan(0);
    expect(r2Warnings(s, { material: true }).fix).toEqual([]);
  });
});

describe("c 운 세기 말(LEVEL_SAY) — 작가 지시 표 · claimsCheck 규칙 2가 엔진 값과 대조", () => {
  const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
  const F = computeFortune(fortuneInputOf(YUNA, 2027));
  const DEVIL: TarotDraw = { version: TAROT_DRAW_VERSION, n: 15, reversed: false, drawnAt: "2026-12-08T13:58:00.000Z", by: "crypto.randomInt" };
  const rules = (path: string, text: string) => [...new Set(checkClaims([{ path, text }], { fortune: F, tarot: DEVIL }).map(p => p.rule))];
  it("표: 조용 크게 움직이지 않는 · 은은 은은하게 · 뚜렷 뚜렷하게 — 보통은 세기 말 없음(R-2.1) · 지시에 그대로 실린다", () => {
    expect(LEVEL_NAME.map(l => LEVEL_SAY[l])).toEqual(["크게 움직이지 않는", "은은하게", undefined, "뚜렷하게"]);
    expect(annualWriterSystem()).toContain(levelSayLine());
    expect(annualWriterSystem()).not.toContain("고르게");
  });
  it("「크게 움직이지 않」 = 조용: 칸 영역 세기와 다르면 2 세기 · 「고르게」는 세기 말이 아니다(R-2.1)", () => {
    const lv = (id: string) => F.areas.find(a => a.id === id)!.level;
    const at = (v: number) => F.areas.find(a => a.level === v)?.id;
    expect(lv("work")).toBe(1);
    expect(rules("areas.work.body", "일·학업은 올해 고르게 흘러가요.")).toEqual([]);
    expect(rules("areas.work.body", "일·학업은 올해 크게 움직이지 않는 영역이에요.")).toEqual(["2 세기"]);
    expect(rules("areas.work.body", "일·학업은 올해 은은하게 흘러가요.")).toEqual([]);
    const mid = at(2);
    if (mid) expect(rules(`areas.${mid}.body`, "올해는 고르게 흘러가는 영역이에요.")).toEqual([]);
  });
});

describe("d 무료 기록 계약 맞춤(record-contract — 23면 · tests 칸 · 친구 답 6)", () => {
  it("새 성향 셋 = 무료 실제 키(clash · strict · gaze) · 렌즈 23 · 대응표 열쇠도 같은 이름 · 옛 이름 없음", () => {
    expect([...NEW_FACET_IDS]).toEqual(["clash", "strict", "gaze"]);
    expect([...FUTURE_FACETS].sort()).toEqual(["clash", "gaze", "strict"]);
    expect([...LENS_FACETS].sort()).toEqual([...RECORD_FACET_IDS].sort());
    expect(FACET_IDS.length).toBe(20);
    expect(FACET_DIM.clash.dim).toBe("conflictApproach");
    expect(FACET_DIM.strict.dim).toBe("detailFocus");
    expect(Object.keys(FACET_DIM).some(k => k === "conflict" || k === "standard")).toBe(false);
    expect(ANNUAL_LENS_VERSION).toBe("annual-lens-2");
  });
  it("친구 값 기준: 신년 렌즈 6(무료 FACET_OPEN_ANSWERS) · 공용 read.ts(종합)는 5 그대로", () => {
    expect(ANNUAL_FRIEND_MIN_ANSWERS).toBe(6);
    expect(OTHERS_MIN_ANSWERS).toBe(5);
  });
  it("기록 렌즈(annualLensOfRecord): 끝낸 테스트(tests.done) · ③ 안 함 = 기록 없음 · 친구 답 6개부터 · 갈림 · 나만 답하는 성향 · 새 셋", () => {
    const l = annualLensOfRecord(R2C_RECORD, { type: "ENFP", computed: null }, "test", () => new Date(0));
    expect(isAnnualLens(l)).toBe(true);
    expect(l.source).toBe("테스트별 기록");
    expect(l.tests).toEqual({ t1: true, t2: true, t3: false, t4: true });
    const by = (b: string) => LENS_FACETS.filter(f => l.traits[f].branch === b).sort();
    expect(by("friends")).toEqual(["check", "clash", "emo", "emp", "trust"]);
    expect(by("none")).toEqual(["adapt", "cope", "mood", "selfdp", "tease"]);
    expect([l.traits.dist.friendNote, l.traits.worry.friendNote, l.traits.soc.friendNote, l.traits.strict.friendNote]).toEqual(["답 부족", "친구들 사이에서도 갈림", "답 부족", "나만 답하는 성향"]);
    expect([l.traits.clash.me, l.traits.clash.friend, l.traits.strict.me, l.traits.gaze.me]).toEqual([34, 41, 72, 78]);
    // 친구 답 5개(공용 기준이면 열림)는 신년 렌즈에서 「답 부족」 — 6개면 열린다.
    const six = { ...R2C_RECORD, data: { ...R2C_RECORD.data, answersByFacet: { ...R2C_RECORD.data.answersByFacet, dist: 6 } } } as SnapshotRecord;
    expect(annualLensOfRecord(six, l.mbti, "test").traits.dist.branch).toBe("friends");
    // tests 칸이 없는 옛 행: 내 값이 있는 테스트를 끝낸 것으로 본다.
    const old: Record<string, unknown> = { ...(R2C_RECORD.data as unknown as Record<string, unknown>) };
    delete old.tests;
    expect(annualLensOfRecord({ ...R2C_RECORD, data: old } as unknown as SnapshotRecord, l.mbti, "test").tests).toEqual({ t1: true, t2: true, t3: false, t4: true });
  });
  it.skipIf(!haveC)("C 책: 저장된 기록 렌즈 = 그 책 결과지와 어긋남 0(결과지 5개 기준 「남」 칸이 있어도 렌즈 「답 부족」이면 맞음)", () => {
    const book = JSON.parse(readFileSync(MAT31_BOOKS.R2C.book, "utf8")) as { draft: { sheet: string[] } };
    const l = readLens(LENS_FILES.R2C);
    expect(lensMismatch(l, book.draft.sheet)).toEqual([]);
    expect(l.mbti.type).toBe(lensMbtiOf(book.draft.sheet).type);
    // 렌즈 친구 값을 지어내면(답 부족 성향에 값) 결과지와 어긋난다.
    expect(lensMismatch({ ...l, traits: { ...l.traits, dist: { ...l.traits.dist, branch: "friends", friend: 99, friendNote: null } } }, book.draft.sheet).length).toBe(1);
  });
  it("종합(paid-v1) 결과지 · 사실 줄 · 작가 입력 = 준비 전(c8a01506)과 같다", () => {
    const { k, version } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
    const BEFORE: Readonly<Record<string, readonly [string, string, string]>> = {
      P1: ["95c0ccadd12ee0cc8221e71858cb5a70", "3b440c4a1a8ef4b4", "4f53cda18c2baa0c"],
      P2: ["cbc453cc57d43925d52cd89f31cebd70", "c71799d0f98afd37", "4f53cda18c2baa0c"],
      P3: ["d5d48ea602e26e8b0bfa100870a36645", "e5f212e37d7a78f0", "4f53cda18c2baa0c"],
      P4: ["01df52bbb09c335c548ba8da0b87c82f", "38d2c6c1d8d50c82", "4f53cda18c2baa0c"],
    };
    for (const [p, want] of Object.entries(BEFORE)) {
      const b = buildProductBook(parseProductSpec(`comprehensive:${p}`), "2026-12-08", version, dims);
      expect([b.input.hash, sha(b.sheet), sha(b.facts)], p).toEqual([...want]);
    }
  }, 120_000);
});

describe("e 신년 작가(paid-writer-v19) — 칸 계약 · 지시 · 잘림 · 경고로 내린 상한", () => {
  it("잘림: 신년 작가 판정(annualCallClass)은 length = truncated · runner 기본 판정(classifyCall — 세운 · 대운 · 종합)은 지금과 같다(본문이 있으면 성공)", () => {
    const r = { text: "{\"cover.line\": \"…\"", finishReason: "length" as const, error: undefined, observed: undefined };
    expect(classifyCall(r)).toBeUndefined();
    expect(annualCallClass(r)).toBe("truncated");
    expect(annualCallClass({ ...r, finishReason: "complete" as const })).toBeUndefined();
    expect(annualCallClass({ ...r, text: "" })).toBe("thinking_exhausted");
    // R-2.1: 0자로 끊긴 연결(connection)은 empty_cut — 신년 작가만 한 번 다시 부른다(공용 runner 판정은 그대로).
    const cut = { text: "", finishReason: "error" as const, error: { code: "stream_interrupted", message: "끊김" }, observed: undefined };
    expect(classifyCall(cut)).toBe("connection");
    expect(annualCallClass(cut)).toBe("empty_cut");
  });
  it("지시: 유료 작가 머리(원장 종류 paid) · 분량 숫자 없음 · 세기는 말로 · 점 기호 금지 · 1장 운 이름 시작 · 칸 하나 한 문단", () => {
    const s = annualWriterSystem();
    expect(s.startsWith(PAID_WRITER_HEAD)).toBe(true);
    expect(ANNUAL_WRITER_HEAD).toBe(PAID_WRITER_HEAD);
    expect(s).toContain(ANNUAL_WRITER_VERSION);
    expect(s).not.toMatch(/\d[\d,]*\s?(?:자|문장|토큰|단어|줄)(?![가-힣])/);
    expect(s).toContain("점 기호(● ○)는 쓰지 않는다");
    expect(s).toContain("칸 하나는 한 문단");
    // R-2.1: 1장 「운 이름으로 시작」은 칸 목록(칸 역할)에만 남고, 손 시안용 문장 틀(「적어도 장면 둘」 · 「○○님에게는…」으로 시작)은 지시에서 뺐다.
    expect(s).not.toContain("적어도 장면 둘");
    expect(s).not.toMatch(/으로 시작(?:한다|해)/);
  });
  it.skipIf(!haveP1)("칸 목록 = 브리프 칸(glance.lead · glance.monthLead 없음) · 파싱(코드 울타리 걷음) · 모으기 → 빈 칸만 칸 검사 · 표지 · 뒤표지는 코드 글", () => {
    const br = briefOfFixture("P1"), fields = annualFieldsOf(br), paths = fields.map(f => f.path);
    expect(br.version).toBe(ANNUAL_BRIEF_VERSION);
    expect(br.slots.map(s => s.path)).not.toContain("glance.lead");
    expect(br.slots.map(s => s.path)).not.toContain("glance.monthLead");
    expect(paths.filter(p => p.startsWith("glance."))).toEqual(["glance.lucks.talent", "glance.lucks.chanceMoney", "glance.lucks.bond", "glance.comfort", "glance.monthBody"]);
    expect(paths).toContain("areas.work.cross");
    expect(paths).toContain("line.how");
    expect(fields.filter(f => f.path.startsWith("glance.lucks.")).every(f => f.role.includes("이 운 이름으로 시작"))).toBe(true);
    // R-2.2: 원리 칸 .why 9 · 6장 머리 months.body는 칸 목록에서 지움.
    expect(paths.filter(p => p.endsWith(".why") || p === "months.body")).toEqual([]);
    const user = annualWriterUser("브리프", fields);
    for (const p of paths) expect(user).toContain(`- ${p}`);
    const got = Object.fromEntries(fields.map(f => [f.path, "올해는 글이에요."]));
    const parsed = parseAnnualWriter(`\`\`\`json\n${JSON.stringify(got)}\n\`\`\``);
    expect(annualWriterGaps(fields, parsed)).toEqual({ missing: [], extra: [] });
    const S = assembleAnnualSlots(br, fields, parsed, "test");
    expect(S.glance.lead).toBeUndefined();
    expect(S.glance.monthLead).toBeUndefined();
    expect(S.cover.title).toBe("2027 신년운");
    expect(S.flow.steps.natal).toEqual({ source: "writer", lead: "올해는 글이에요.", body: "올해는 글이에요." });
    expect(Object.keys(S.months)).toEqual(["lead", "cards"]);
    expect(annualWriterGaps(fields, { ...parsed, "flow.steps.natal.why": "x", "flow.steps.natal.why.src": ["x#1"] }).extra).toEqual(["flow.steps.natal.why", "flow.steps.natal.why.src"]);
    expect(S.plan.quarters).toHaveLength(4);
    expect(checkAnnualLengths(S).filter(p => p.why.startsWith("비어"))).toEqual([]);
    const half = assembleAnnualSlots(br, fields, { ...parsed, "areas.work.body": "" }, "test");
    expect(checkAnnualLengths(half)).toContainEqual({ card: "area.work", field: "body", why: "비어 있음" });
    expect(annualWriterGaps(fields, { ...parsed, "glance.lead": "x" }).extra).toEqual(["glance.lead"]);
  });
  it.skipIf(!haveP1)("칸 문장 수 경고는 지웠다(R-2.1) · 빈 칸은 칸 검사 오류 · 6,000자 상한은 경고 목록", () => {
    const r = mat31Book("P1");
    expect(r.problems.filter(p => p.group === "칸 검사")).toEqual([]);
    const two = { ...r.slots, cover: { ...r.slots.cover, line: "올해는 돈의 해예요. 재주가 돈으로 흘러요." } };
    const x = checkAnnualBook({ slots: two, fortune: computeFortune(fortuneInputOf({ year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } }, 2027)), tarot: JSON.parse(readFileSync(MAT31_BOOKS.P1.tarot, "utf8")) as TarotDraw, callName: r.view.callName, input: r.input, ziwei: readZiwei(MAT31_BOOKS.P1.ziwei), myeongri: readMyeongri(MAT31_BOOKS.P1.myeongri) });
    expect(x.problems.filter(p => p.group === "칸 검사")).toEqual([]);
    expect(x.interp.problems.filter(p => p.group === "길이")).toEqual([]);
    expect(Array.isArray(r.lengthWarnings)).toBe(true);
  });
});

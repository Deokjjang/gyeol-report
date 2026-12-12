// PKG-1 02 타로(읽는 중 두 번 뽑기): 저장 · 같은 자리 두 번 · 한 책에 같은 카드 없음 · 남의 책 거절 · 분포(10만 번) · 해석 조립(① 132 · ② 264) · 그림 설명 파일 · 뒷면 대칭 · migration(PGlite).
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

const access = vi.hoisted(() => ({ owner: true, calls: 0 }));
const fakeDb = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("../../../../src/lib/book/ownerAccess", () => ({ canReadPurchasedBook: async () => { access.calls++; return access.owner; } }));
vi.mock("../../../../src/lib/ops/store", () => ({ createOpsStores: () => ({ db: fakeDb.current }) }));

import { TAROT } from "../../../../src/lib/paid/v2/tarot";
import {
  AREA_SIDE_FIELD, CARD_BACK, DECK_SIZE, LUCK_CARD_WORDS, SLOT_FRAME, SPOT_SLOTS, TAROT_MADE_LINE, answerBridge, cardImage, isTarotPick, nextSlot, readingOf, remainingCards, yearBridge, yearLink,
  type ReadingCtx, type ShownPick, type TarotPick,
} from "../../../../src/lib/paid/v2/tarotSpread";
import { cryptoInt, drawCard, drawSlot, memoryTarotStore, supabaseTarotStore, type RandInt, type TarotStore } from "../../../../src/lib/paid/v2/tarotStore";
import { ART_LENGTH, TarotArtFileSchema, cardSide, tarotArt } from "../../../../src/lib/paid/v2/tarotText";
import { drawShown, listShown } from "../../../../src/lib/paid/v2/tarotServer";
import { AREA_CARD_FIELD } from "../../../../src/lib/paid/v2/annualBrief";
import { AREAS, LUCKS } from "../../../../src/lib/paid/v2/fortune";
import { ART_FILES } from "../../../../src/lib/paid/v2/materials";
import { TarotSpread } from "../../../../src/components/paid/v2/TarotSpread";
import { TarotProvider } from "../../../../src/components/paid/v2/tarotContext";
import { GET, POST } from "../../../../src/app/api/reports/[reportId]/tarot/route";
import { devTarotDraw, devTarotList } from "../../../../src/app/dev/book-v2/tarotAction";

const BOOK = "report_abcdefghijklm0", OTHER = "report_zyxwvutsrqpon9";
const chiSquare = (counts: readonly number[]) => { const total = counts.reduce((a, b) => a + b, 0), e = total / counts.length; return counts.reduce((a, c) => a + (c - e) ** 2 / e, 0); };

describe("정직한 뽑기 — 저장 · 같은 자리 · 같은 카드 없음", () => {
  it("같은 자리 · 칸을 두 번 뽑으면 같은 값(두 번째는 fresh false) · 하나만 저장", async () => {
    const store = memoryTarotStore();
    const a = await drawSlot(store, BOOK, "year", 0), b = await drawSlot(store, BOOK, "year", 0);
    expect(b.pick).toEqual(a.pick);
    expect([a.fresh, b.fresh]).toEqual([true, false]);
    expect(await store.list(BOOK)).toHaveLength(1);
  });
  it("동시에 두 번 눌러도 하나만 저장 · 둘 다 같은 값", async () => {
    const store = memoryTarotStore();
    const [a, b] = await Promise.all([drawSlot(store, BOOK, "answer", 0), drawSlot(store, BOOK, "answer", 0)]);
    expect(a.pick).toEqual(b.pick);
    expect(await store.list(BOOK)).toHaveLength(1);
  });
  it("한 책에 같은 카드 없음: 네 자리(① 3 · ② 1) 1,000권 — 카드가 늘 서로 다르다 · 다른 책과는 상관없다", async () => {
    for (let i = 0; i < 1000; i++) {
      const store = memoryTarotStore(), id = `report_book${String(i).padStart(9, "0")}`;
      for (const [spot, slot] of [["year", 0], ["year", 1], ["year", 2], ["answer", 0]] as const) await drawSlot(store, id, spot, slot);
      const cards = (await store.list(id)).map(p => p.card);
      expect(new Set(cards).size).toBe(4);
    }
  });
  it("남은 카드 = 이미 뽑힌 카드를 뺀 전부(처음 22 · ① 뒤의 ②는 19) · 다음 칸은 여는 → 고비 → 남는", () => {
    const p = (card: number, slot: number): TarotPick => ({ spot: "year", slot, card, reversed: false, drawnAt: "x" });
    expect(remainingCards([])).toHaveLength(22);
    expect(remainingCards([p(3, 0), p(7, 1), p(15, 2)])).toEqual(TAROT.map(c => c.n).filter(n => ![3, 7, 15].includes(n)));
    expect(remainingCards([p(3, 0), p(7, 1), p(15, 2)])).toHaveLength(19);
    expect([nextSlot([], "year"), nextSlot([p(1, 0)], "year"), nextSlot([p(1, 0), p(2, 1), p(3, 2)], "year"), nextSlot([], "answer")]).toEqual([0, 1, null, 0]);
  });
  it("저장 직전 다른 요청이 같은 카드를 먼저 저장했으면(card_taken) 남은 카드에서 다시 고른다", async () => {
    const inner = memoryTarotStore();
    let raced = false;
    const store: TarotStore = {
      list: id => inner.list(id),
      async insert(id, pick) {
        if (!raced) { raced = true; await inner.insert(id, { spot: "answer", slot: 0, card: pick.card, reversed: false, drawnAt: "x" }); return "card_taken"; }
        return inner.insert(id, pick);
      },
    };
    const r = await drawSlot(store, BOOK, "year", 0, max => max - 1);
    const rows = await inner.list(BOOK);
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map(x => x.card)).size).toBe(2);
    expect(r.pick.card).not.toBe(rows.find(x => x.spot === "answer")!.card);
  });
  it("자리 · 칸이 아니면 거절(② 칸 1 · ① 칸 3 · 다른 자리)", async () => {
    const store = memoryTarotStore();
    for (const [spot, slot] of [["answer", 1], ["year", 3], ["month", 0], ["year", -1], ["year", 0.5]] as const) expect(await drawShown(store, BOOK, spot, slot)).toEqual({ ok: false, code: "BAD_SLOT" });
    expect(await store.list(BOOK)).toEqual([]);
  });
  it("뽑기는 서버 난수(node:crypto randomInt) · 사람 데이터 · 책 id · 고른 부채 자리로 정하지 않는다", () => {
    const src = readFileSync("src/lib/paid/v2/tarotStore.ts", "utf8");
    expect(src).toMatch(/import \{ randomInt \} from "node:crypto"/);
    expect(src.startsWith('import "server-only";')).toBe(true);
    const code = src.replace(/\/\*\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/hash|seed|birth|Math\.random/i);
    expect(drawCard.length).toBeLessThanOrEqual(2);
    // 화면이 서버에 보내는 것은 자리 · 칸뿐(부채의 몇 번째 카드인지는 보내지 않는다).
    expect(readFileSync("src/components/paid/v2/TarotSpread.tsx", "utf8")).toMatch(/draw\(spot, slot\)/);
    expect(readFileSync("src/app/api/reports/[reportId]/tarot/route.ts", "utf8")).toMatch(/drawShown\(s, g\.reportId, body\?\.spot, body\?\.slot\)/);
  });
});

describe("분포(crypto · 10만 번)", () => {
  it("빈 책에서 10만 번: 22장 × 정/역 44칸 카이제곱 < 100(자유도 43 · 거짓 실패 약 백만분의 1) · 정/역 0.5 ± 0.01 · 카드마다 기대 ± 10%", () => {
    const counts = Array(44).fill(0) as number[];
    let rev = 0;
    for (let i = 0; i < 100_000; i++) { const d = drawCard([], cryptoInt); counts[d.card * 2 + (d.reversed ? 1 : 0)]++; if (d.reversed) rev++; }
    expect(chiSquare(counts)).toBeLessThan(100);
    expect(Math.abs(rev / 100_000 - 0.5)).toBeLessThan(0.01);
    for (let c = 0; c < 22; c++) expect(Math.abs(counts[c * 2] + counts[c * 2 + 1] - 100_000 / 22), `card ${c}`).toBeLessThan(100_000 / 22 * 0.1);
  });
  it("세 장 뽑힌 뒤(② 자리): 남은 19장에만 고르게 — 뽑힌 카드는 0번", () => {
    const used: TarotPick[] = [3, 7, 15].map((card, slot) => ({ spot: "year", slot, card, reversed: false, drawnAt: "x" }));
    const counts = new Map<number, number>();
    for (let i = 0; i < 38_000; i++) { const d = drawCard(used, cryptoInt); counts.set(d.card, (counts.get(d.card) ?? 0) + 1); }
    expect([...counts.keys()].sort((a, b) => a - b)).toEqual(remainingCards(used));
    expect(chiSquare([...counts.values()])).toBeLessThan(60); // 자유도 18
  });
  it("시험용 난수를 끼우면 그 값 그대로(남은 카드 차례 · 방향) · 범위 밖이면 던진다", () => {
    const calls: number[] = [];
    const fixed: RandInt = max => { calls.push(max); return max === 2 ? 1 : 4; };
    expect(drawCard([], fixed)).toEqual({ card: 4, reversed: true });
    expect(calls).toEqual([22, 2]);
    expect(() => drawCard([], () => 22)).toThrow();
    expect(() => drawCard([], max => (max === 2 ? 2 : 0))).toThrow();
  });
});

describe("운영 API — 책 열람과 같은 확인 · 남의 책 거절", () => {
  const ctx = (id: string) => ({ params: Promise.resolve({ reportId: id }) });
  const post = (body: unknown, type = "application/json") => new Request("https://x.test/api/reports/x/tarot", { method: "POST", headers: { "content-type": type }, body: typeof body === "string" ? body : JSON.stringify(body) });
  let rows: Map<string, TarotPick[]>;
  beforeEach(() => {
    access.owner = true; access.calls = 0; rows = new Map();
    // supabase-js 꼴만 흉내 내는 가짜(메모리) — 유일 제약 위반은 23505 + 제약 이름.
    fakeDb.current = {
      from: () => ({
        select: () => ({ eq: async (_c: string, id: string) => ({ data: (rows.get(id) ?? []).map(p => ({ spot: p.spot, slot: p.slot, card: p.card, reversed: p.reversed, drawn_at: p.drawnAt })), error: null }) }),
        insert: async (r: { report_id: string; spot: "year" | "answer"; slot: number; card: number; reversed: boolean; drawn_at: string }) => {
          const cur = rows.get(r.report_id) ?? [];
          if (cur.some(p => p.spot === r.spot && p.slot === r.slot)) return { error: { code: "23505", message: 'duplicate key value violates unique constraint "paid_book_tarot_draws_pkey"' } };
          if (cur.some(p => p.card === r.card)) return { error: { code: "23505", message: 'duplicate key value violates unique constraint "paid_book_tarot_draws_card_key"' } };
          rows.set(r.report_id, [...cur, { spot: r.spot, slot: r.slot, card: r.card, reversed: r.reversed, drawnAt: r.drawn_at }]);
          return { error: null };
        },
      }),
    };
  });
  it("남의 책(열람 확인 false): GET · POST 모두 403 · 저장소를 건드리지 않는다", async () => {
    access.owner = false;
    const g = await GET(new Request("https://x.test"), ctx(OTHER)), p = await POST(post({ spot: "year", slot: 0 }), ctx(OTHER));
    expect([g.status, p.status]).toEqual([403, 403]);
    expect(await p.json()).toEqual({ ok: false, code: "FORBIDDEN" });
    expect(rows.size).toBe(0);
    expect(access.calls).toBe(2);
  });
  it("주인: POST 두 번 → 같은 값 · 하나만 저장 · GET은 그 값 + 그 방향 본문 · no-store", async () => {
    const a = await (await POST(post({ spot: "year", slot: 0 }), ctx(BOOK))).json(), b = await (await POST(post({ spot: "year", slot: 0 }), ctx(BOOK))).json();
    expect(a.ok && b.ok).toBe(true);
    expect(b.pick).toEqual(a.pick);
    expect([a.fresh, b.fresh]).toEqual([true, false]);
    expect(rows.get(BOOK)).toHaveLength(1);
    const g = await GET(new Request("https://x.test"), ctx(BOOK));
    expect(g.headers.get("cache-control")).toBe("no-store");
    const j = await g.json() as { ok: boolean; picks: ShownPick[] };
    expect(j.picks.map(x => x.pick)).toEqual([a.pick]);
    expect(j.picks[0].side).toEqual(cardSide(a.pick.card, a.pick.reversed));
  });
  it("주소 꼴 · JSON 아님 · 자리 틀림 · 큰 몸은 거절(400 · 415 · 400 · 413), 저장소 없음은 503(값을 지어내지 않음)", async () => {
    expect((await GET(new Request("https://x.test"), ctx("report_X"))).status).toBe(400);
    expect((await POST(post("spot=year&slot=0", "application/x-www-form-urlencoded"), ctx(BOOK))).status).toBe(415);
    expect((await POST(post({ spot: "answer", slot: 1 }), ctx(BOOK))).status).toBe(400);
    expect((await POST(post("{" + " ".repeat(600) + "}"), ctx(BOOK))).status).toBe(413);
    fakeDb.current = null;
    expect((await POST(post({ spot: "year", slot: 0 }), ctx(BOOK))).status).toBe(503);
  });
  it("권한은 새 규칙 없이 책 열람 확인(canReadPurchasedBook) 그대로", () => {
    const src = readFileSync("src/app/api/reports/[reportId]/tarot/route.ts", "utf8");
    expect(src).toMatch(/canReadPurchasedBook\(reportId\)/);
    expect(src).not.toMatch(/user_id|auth\.uid|createAccountPort/);
  });
});

describe("개발 미리보기 — 같은 인터페이스의 메모리 저장소", () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  it("열리는 때(개발 모드)만 뽑는다 · 그 밖은 FORBIDDEN · 열쇠 꼴이 틀리면 FORBIDDEN", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(await devTarotDraw("dev:P1:t1", "year", 0)).toEqual({ ok: false, code: "FORBIDDEN" });
    vi.stubEnv("NODE_ENV", "development");
    expect(await devTarotDraw("report_abcdefghijklm0", "year", 0)).toEqual({ ok: false, code: "FORBIDDEN" });
    const a = await devTarotDraw("dev:P1:t1", "year", 0), b = await devTarotDraw("dev:P1:t1", "year", 0);
    expect(a.ok && b.ok && a.pick.card === b.pick.card).toBe(true);
    expect((await devTarotList("dev:P1:t1")).map(x => x.pick)).toEqual(a.ok ? [a.pick] : []);
  });
});

describe("해석 조립(작가 없음) — 빈칸 없음", () => {
  const top = LUCKS.slice(0, 3).map(l => ({ id: l.id, name: l.name }));
  const areaCtx = (id: (typeof AREAS)[number]["id"]): ReadingCtx => { const a = AREAS.find(x => x.id === id)!; return { spot: "answer", area: { id, name: a.name, best: a.best, months: ["3월", "9월"] } }; };
  it("① 22장 × 정/역 × 세 자리 = 132 · ② 22장 × 정/역 × 영역 6 = 264 — 모든 칸이 차 있고 해요체", () => {
    let n1 = 0, n2 = 0;
    for (const c of TAROT) for (const reversed of [false, true]) {
      const side = cardSide(c.n, reversed);
      for (let slot = 0; slot < SPOT_SLOTS.year; slot++) {
        const r = readingOf({ spot: "year", slot, card: c.n, reversed, drawnAt: "x" }, side, { spot: "year", top });
        for (const k of ["frame", "meaning", "field", "art"] as const) expect(r[k].trim().length, `${c.n} ${reversed} ${slot} ${k}`).toBeGreaterThan(9);
        for (const k of ["frame", "meaning", "field", "art"] as const) expect(r[k], `${c.n} ${k}`).toMatch(/요\.$/);
        expect(r.advice).toBeNull();
        expect([r.ko, r.en, r.roman]).toEqual([c.ko, c.en, c.roman]);
        n1++;
      }
      for (const a of AREAS) {
        const r = readingOf({ spot: "answer", slot: 0, card: c.n, reversed, drawnAt: "x" }, side, areaCtx(a.id));
        for (const k of ["frame", "meaning", "field", "art", "bridge", "advice"] as const) expect((r[k] ?? "").trim().length, `${c.n} ${reversed} ${a.id} ${k}`).toBeGreaterThan(9);
        expect(r.field).toBe(side[AREA_SIDE_FIELD[a.id]]);
        n2++;
      }
    }
    expect([n1, n2]).toEqual([132, 264]);
  });
  it("영역 → 카드 칸 표는 브리프 표(AREA_CARD_FIELD)와 같다 · ①은 「올해」 칸", () => {
    expect(AREA_SIDE_FIELD).toEqual(AREA_CARD_FIELD);
    const side = cardSide(15, false);
    expect(readingOf({ spot: "year", slot: 1, card: 15, reversed: false, drawnAt: "x" }, side, { spot: "year", top }).field).toBe(side.year);
  });
  it("계산 다리: ①은 TOP 운과 열쇠말이 맞닿을 때만(없으면 줄 없음) · ②는 그 영역의 좋은 달", () => {
    for (const l of LUCKS) for (const w of LUCK_CARD_WORDS[l.id]) expect(TAROT.some(c => c.upright.includes(w) || c.reversed.includes(w)), `${l.id} ${w}`).toBe(true);
    let hit = 0, miss = 0;
    for (const c of TAROT) for (const rev of [false, true]) { const b = yearBridge(c, rev, top); if (b) { hit++; expect(b).toMatch(/^올해 들어오는 .+ 이 카드의 열쇠말 「.+」[이가] 맞닿아요\.$/); } else miss++; }
    expect(hit).toBeGreaterThan(0);
    expect(miss).toBeGreaterThan(0);
    expect(answerBridge({ name: "돈", best: "좋은 달", months: ["3월", "9월"] })).toBe("돈의 좋은 달은 3월 · 9월이에요.");
    expect(answerBridge({ name: "변화", best: "움직임이 큰 달", months: [] })).toBe("변화는 올해 따로 꼽은 움직임이 큰 달이 없어요.");
  });
  it("①은 세 장을 잇는 한 문단(여는 → 고비 → 남는) — 세 장이 다 있을 때만", () => {
    const picks: TarotPick[] = [[0, false], [16, true], [21, false]].map(([card, reversed], slot) => ({ spot: "year", slot, card: card as number, reversed: reversed as boolean, drawnAt: "x" }));
    expect(yearLink(picks.slice(0, 2))).toBeNull();
    const t = yearLink(picks)!;
    expect(t).toMatch(/^올해는 여는 카드 바보의 「.+」(으로|로) 문을 열고, 고비 카드 탑\(역방향\)의 「.+」[을를] 지나, 남는 카드 세계의 「.+」[이가] 남는 흐름이에요\.$/);
    expect(SLOT_FRAME.year).toHaveLength(3);
  });
  it("12장 만든 방법 한 줄(니다체 고정 글)", () => {
    expect(TAROT_MADE_LINE).toBe("카드는 고르는 순간 남은 카드에서 무작위로 정해 저장합니다. 다시 열어도 같습니다.");
  });
});

describe("그림 설명 파일(tarot-art.json — 우리 그림 22장)", () => {
  it("꼴: 22장 차례 · 정/역 각 한 문단 · 30~200자 · 해요체 · 영문 · 한자 없음 · 서로 다름", () => {
    const f = TarotArtFileSchema.parse(ART_FILES["tarot-art"]);
    expect(f.cards.map(c => c.n)).toEqual([...Array(22).keys()]);
    const all = f.cards.flatMap(c => [c.upright, c.reversed]);
    expect(new Set(all).size).toBe(44);
    for (const t of all) expect(t.length).toBeGreaterThanOrEqual(ART_LENGTH[0]);
    expect(tarotArt()).toBe(tarotArt());
  });
  it("라이더-웨이트 그림 설명(t1-tarot symbols 칸)은 화면 값에 없다 — 그림 칸은 우리 그림 설명", () => {
    const side = cardSide(15, false);
    expect(side.art).toBe(tarotArt().cards[15].upright);
    expect(Object.keys(side)).not.toContain("symbols");
  });
});

describe("그림 — 앞면 22장 · 뒷면 대칭", () => {
  const req = createRequire(createRequire(import.meta.url).resolve("next/package.json"));
  const sharp = req("sharp") as (input: string) => { raw(): { toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number; channels: number } }> }; metadata(): Promise<{ width?: number; height?: number }> };
  it("뒷면: 1000×1714 · 180° 돌린 그림과 픽셀 차이 0", async () => {
    const { data, info } = await sharp(`public${CARD_BACK}`).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([1000, 1714]);
    const px = info.width * info.height, ch = info.channels;
    let diff = 0;
    for (let i = 0; i < px && diff === 0; i++) for (let k = 0; k < ch; k++) if (data[i * ch + k] !== data[(px - 1 - i) * ch + k]) { diff++; break; }
    expect(diff).toBe(0);
  });
  it("앞면 22장: 1000×1714 · 주소는 번호 두 자리", async () => {
    for (const c of TAROT) {
      expect(cardImage(c.n)).toBe(`/paid/tarot/${String(c.n).padStart(2, "0")}.webp`);
      const m = await sharp(`public${cardImage(c.n)}`).metadata();
      expect([m.width, m.height], c.ko).toEqual([1000, 1714]);
    }
  });
  const SRC = join(homedir(), "Desktop/gyeol-review/paid-01/tarot-final/card");
  it.skipIf(!existsSync(SRC))("앞면은 받은 그림 그대로(바이트 같음 — 화질 그대로)", () => {
    const h = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
    for (const c of TAROT) expect(h(`public${cardImage(c.n)}`), c.ko).toBe(h(join(SRC, `${String(c.n).padStart(2, "0")}.webp`)));
  });
});

describe("화면(정적 그림) — 놓인 그대로 · 뽑힌 카드만 불러온다", () => {
  const side = (n: number, r: boolean) => cardSide(n, r);
  const shown = (spot: "year" | "answer", slot: number, card: number, reversed: boolean): ShownPick => ({ pick: { spot, slot, card, reversed, drawnAt: "2026-12-13T00:00:00.000Z" }, side: side(card, reversed) });
  const top = LUCKS.slice(0, 3).map(l => ({ id: l.id, name: l.name }));
  it("처음: 자리 셋은 비어 있고 앞면 그림 0 · 뒷면만(지연 불러오기)", () => {
    const h = renderToStaticMarkup(createElement(TarotProvider, { initial: [] }, createElement(TarotSpread, { spot: "year", ctx: { spot: "year", top } })));
    expect(h).toContain('data-tarot="year"');
    expect(h).not.toMatch(/\/paid\/tarot\/\d\d\.webp/);
    expect(h).toMatch(/src="\/paid\/tarot\/back\.webp"[^>]*loading="lazy"/);
    expect(h.match(/data-slot="/g)).toHaveLength(3);
  });
  it("다시 열기: 저장된 세 장이 연출 없이 놓이고(역방향은 180°) · 이름 → 풀이 · 세 장 잇는 문단 · 그 카드 그림만", () => {
    const picks = [shown("year", 0, 0, false), shown("year", 1, 16, true), shown("year", 2, 21, false)];
    const h = renderToStaticMarkup(createElement(TarotProvider, { initial: picks }, createElement(TarotSpread, { spot: "year", ctx: { spot: "year", top } })));
    expect([...h.matchAll(/\/paid\/tarot\/(\d\d)\.webp/g)].map(m => m[1])).toEqual(["00", "16", "21"]); // 앞면도 지연 불러오기(미리 불러오기 링크 없음)
    expect(h).not.toMatch(/rel="preload"/);
    expect(h).toContain('data-stage="done"');
    expect(h).not.toMatch(/data-fresh|data-i="/); // 연출 · 부채 없음
    expect(h.match(/data-rev=""/g)?.length).toBe(2); // 놓인 카드 1 + 풀이 1(역방향 표시)
    expect(h).toContain(">역방향<");
    expect(h).toContain("THE TOWER");
    expect(h).toContain("data-tarot-link");
    for (const p of picks) expect(h).toContain(p.side.art);
    expect(h).not.toMatch(/브리프|재료|씨앗|단위/);
  });
  it("② 답의 카드: 한 장 · 남은 카드 수는 ① 뒤면 19", () => {
    const picks = [shown("year", 0, 0, false), shown("year", 1, 16, true), shown("year", 2, 21, false)];
    const h = renderToStaticMarkup(createElement(TarotProvider, { initial: picks, draw: async () => ({ ok: false, code: "STORAGE" }) as const }, createElement(TarotSpread, { spot: "answer", ctx: { spot: "answer", area: { id: "money", name: "돈", best: "좋은 달", months: ["3월"] } } })));
    expect(h.match(/data-slot="/g)).toHaveLength(1);
    expect(h).toContain(`남은 카드 ${DECK_SIZE - 3}장`);
    expect(h).not.toMatch(/\/paid\/tarot\/\d\d\.webp/);
  });
  it("섞기 → 펼침: 섞기 끝은 마운트 동안만 본다(stage가 바뀌어 효과가 정리돼도 펼친다 — WebKit 캡처에서 섞기에 멈춘 회귀)", () => {
    const src = readFileSync("src/components/paid/v2/TarotSpread.tsx", "utf8");
    expect(src).toMatch(/shuffle\(el\)\.then\(\(\) => \{ if \(alive\.current\) \{ setEnter\(true\); setStage\("fan"\); \} \}\)/);
    expect(src).not.toMatch(/shuffle\(el\)\.then\(\(\) => \{ if \(!dead\)/);
  });
  it("뒤집기 전 앞면은 꺼져 있고(놓인 카드만 data-shown) 뒤집기 절반에서 켠다 — 뒷면 가림이 안 먹는 WebKit에서 날아오는 동안 앞면이 비친 회귀", () => {
    const css = readFileSync("src/components/paid/v2/tarot.module.css", "utf8"), src = readFileSync("src/components/paid/v2/TarotSpread.tsx", "utf8");
    expect(css).toMatch(/\.flip:not\(\[data-shown\]\) \.front \{ opacity: 0; \}/);
    expect(src).toMatch(/\{ opacity: 0, offset: 0\.5 \}, \{ opacity: 1, offset: 0\.5 \}/);
    expect(src).toMatch(/<span className=\{t\.flip\} data-shown="">/);
  });
  it("저장 꼴 확인(isTarotPick)", () => {
    expect(isTarotPick(shown("year", 0, 0, false).pick)).toBe(true);
    expect(isTarotPick({ spot: "answer", slot: 1, card: 0, reversed: false, drawnAt: "x" })).toBe(false);
    expect(isTarotPick({ spot: "year", slot: 0, card: 22, reversed: false, drawnAt: "x" })).toBe(false);
  });
});

describe("migration 파일(PGlite — 적용은 운영 승인 뒤)", () => {
  const FILE = "supabase/migrations/20261213100000_paid_book_tarot_draws.sql";
  async function db() {
    const d = new PGlite();
    await d.exec("create role anon; create role authenticated; create role service_role; create table public.paid_report_snapshots(report_id text primary key);");
    await d.exec(readFileSync(FILE, "utf8"));
    await d.exec(`insert into public.paid_report_snapshots values ('${BOOK}'), ('${OTHER}');`);
    return d;
  }
  const ins = (d: PGlite, id: string, spot: string, slot: number, card: number) => d.query("insert into public.paid_book_tarot_draws(report_id,spot,slot,card,reversed) values($1,$2,$3,$4,false)", [id, spot, slot, card]);
  it("파일 이름은 mirror/02 마지막(20261212140000) 뒤 · 칸 · 기본키 · 카드 유일 · 책 지우면 함께 지움", async () => {
    expect("20261213100000" > "20261212140000").toBe(true);
    const d = await db();
    await ins(d, BOOK, "year", 0, 5);
    await expect(ins(d, BOOK, "year", 0, 6)).rejects.toThrow(/paid_book_tarot_draws_pkey/);
    await expect(ins(d, BOOK, "answer", 0, 5)).rejects.toThrow(/paid_book_tarot_draws_card_key/);
    await ins(d, OTHER, "year", 0, 5); // 다른 책은 같은 카드 가능
    await expect(ins(d, BOOK, "answer", 1, 7)).rejects.toThrow(/check/i);
    await expect(ins(d, BOOK, "month", 0, 7)).rejects.toThrow(/check/i);
    await expect(ins(d, BOOK, "year", 3, 7)).rejects.toThrow(/check/i);
    await expect(ins(d, BOOK, "year", 1, 22)).rejects.toThrow(/check/i);
    await expect(ins(d, "report_none000000000", "year", 1, 7)).rejects.toThrow(/foreign key/i);
    await d.exec(`delete from public.paid_report_snapshots where report_id='${BOOK}'`);
    expect((await d.query<{ n: number }>("select count(*)::int n from public.paid_book_tarot_draws where report_id=$1", [BOOK])).rows[0].n).toBe(0);
  });
  it("RLS 켬 · 정책 없음 · anon · authenticated는 못 읽고 못 쓴다 · service_role은 읽기 · 추가만(고치기 없음)", async () => {
    const d = await db();
    const rls = await d.query<{ r: boolean; n: number }>("select c.relrowsecurity r, (select count(*)::int from pg_policies p where p.tablename='paid_book_tarot_draws') n from pg_class c where c.relname='paid_book_tarot_draws'");
    expect(rls.rows[0]).toEqual({ r: true, n: 0 });
    for (const role of ["anon", "authenticated"]) {
      await d.exec(`set role ${role}`);
      await expect(d.query("select * from public.paid_book_tarot_draws")).rejects.toThrow(/permission denied/);
      await expect(ins(d, BOOK, "year", 0, 1)).rejects.toThrow(/permission denied/);
      await d.exec("reset role");
    }
    const priv = await d.query<{ p: string }>("select string_agg(privilege_type, ',' order by privilege_type) p from information_schema.role_table_grants where table_name='paid_book_tarot_draws' and grantee='service_role'");
    expect(priv.rows[0].p).toBe("INSERT,SELECT");
  });
  it("운영 저장소(supabaseTarotStore)의 23505 갈래: 제약 이름으로 자리 · 카드를 가른다(책 id에 card 글자가 있어도)", async () => {
    const d = await db();
    const id = "report_cardcardcard00";
    await d.exec(`insert into public.paid_report_snapshots values ('${id}')`);
    const client = { from: () => ({
      select: () => ({ eq: async (_c: string, v: string) => { const r = await d.query("select spot,slot,card,reversed,drawn_at::text drawn_at from public.paid_book_tarot_draws where report_id=$1", [v]); return { data: r.rows, error: null }; } }),
      insert: async (row: Record<string, unknown>) => {
        try { await d.query("insert into public.paid_book_tarot_draws(report_id,spot,slot,card,reversed,drawn_at) values($1,$2,$3,$4,$5,$6)", [row.report_id, row.spot, row.slot, row.card, row.reversed, row.drawn_at]); return { error: null }; }
        catch (e) { const x = e as { code?: string; message: string; detail?: string }; return { error: { code: x.code, message: x.message, details: x.detail } }; }
      },
    }) };
    const store = supabaseTarotStore(client);
    const pick = (slot: number, card: number, spot: "year" | "answer" = "year"): TarotPick => ({ spot, slot, card, reversed: false, drawnAt: "2026-12-13T00:00:00.000Z" });
    expect(await store.insert(id, pick(0, 3))).toBe("ok");
    expect(await store.insert(id, pick(0, 4))).toBe("slot_taken");
    expect(await store.insert(id, pick(1, 3))).toBe("card_taken");
    const r = await drawSlot(store, id, "answer", 0);
    expect(r.pick.card).not.toBe(3);
    expect((await store.list(id)).map(p => [p.spot, p.slot])).toEqual([["year", 0], ["answer", 0]]);
    expect((await listShown(store, id)).map(x => x.pick.spot)).toEqual(["year", "answer"]);
  });
});

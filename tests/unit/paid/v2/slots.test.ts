// 칸 길이(2.2): 헤드라인 22자 안팎(상한 29) · 요약 30자 안팎(상한 39) · 장면 1문장 · 풀이 2~3문장 · 해 볼 것 / 피할 것 1문장. 하이라이트는 2.3.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { charCount, checkCard, checkDraftWords, checkHighlight, checkSlots, cutSlots, DRAFT_WORDS, SLOT_LIMITS, sentenceCount, type BookSlots, type DiscoveryCard } from "../../../../src/lib/paid/v2/slots";

const card = (o: Partial<DiscoveryCard> = {}): DiscoveryCard => ({
  id: "c", source: "canvas", headline: "사람 속에서 충전되는 사람", summary: "모르는 자리에서도 금방 말이 트여요.",
  body: "첫 만남에서 먼저 말을 걸어요. 그 덕에 판이 빨리 풀려요.", ...o,
} as DiscoveryCard);

describe("세기", () => {
  it("글자 수는 띄어쓰기 포함 · 줄바꿈 제외", () => {
    expect(charCount("가 나\n다")).toBe(4);
  });
  it("문장 수: 끝 부호 뒤 공백 · 끝, 따옴표 · 낫표 안은 한 덩어리, 부호 없는 끝 조각도 한 문장", () => {
    expect(sentenceCount("하나예요. 둘이에요!")).toBe(2);
    expect(sentenceCount("\"일단 이렇게 가죠. 반론 주세요.\"를 먼저 꺼내요.")).toBe(1);
    expect(sentenceCount("「여기까지. 끝.」 선을 적어 보세요")).toBe(1);
    expect(sentenceCount("3.5배 빨라요.")).toBe(1);
    expect(sentenceCount("")).toBe(0);
  });
});

describe("발견 카드", () => {
  it("설계 예시 길이는 통과", () => expect(checkCard(card())).toEqual([]));
  it("헤드라인 · 요약 상한을 넘으면 걸린다", () => {
    expect(checkCard(card({ headline: "가".repeat(SLOT_LIMITS.headline.max + 1) }))[0]).toMatchObject({ field: "headline" });
    expect(checkCard(card({ summary: "가".repeat(SLOT_LIMITS.summary.max + 1) }))[0]).toMatchObject({ field: "summary" });
    expect(checkCard(card({ headline: "가".repeat(SLOT_LIMITS.headline.max) }))).toEqual([]);
  });
  it("장면 1 · 풀이 2~3 · 해 볼 것 1 · 피할 것 1문장", () => {
    expect(checkCard(card({ body: "한 문장뿐이에요." }))[0]).toMatchObject({ field: "body" });
    expect(checkCard(card({ body: "하나. 둘. 셋. 넷." }))[0]).toMatchObject({ field: "body" });
    expect(checkCard(card({ scene: "하나. 둘." }))[0]).toMatchObject({ field: "scene" });
    expect(checkCard(card({ tip: "해 보세요. 또 해 보세요." }))[0]).toMatchObject({ field: "tip" });
    expect(checkCard(card({ avoid: "피하세요." }))).toEqual([]);
  });
});

describe("하이라이트", () => {
  it("헤드라인 1문장(줄바꿈은 한 문장 안) · 풀이 1~2문장 · 이번 달은 항목마다 1문장", () => {
    expect(checkHighlight({ id: "h1", kind: "plain", source: "canvas", label: "01", headline: "사람 속에서 충전되고,\n이야기로 세상을 봐요", body: "한 문장." } as never)).toEqual([]);
    expect(checkHighlight({ id: "h2", kind: "plain", source: "canvas", label: "02", headline: "하나. 둘.", body: "한 문장." } as never)[0]).toMatchObject({ field: "headline" });
    expect(checkHighlight({ id: "h6", kind: "month", source: "canvas", label: "06", headline: "이번 달", checklist: [{ text: "하나. 둘." }] } as never)[0]).toMatchObject({ field: "checklist.0" });
  });
});

describe("시안 설명 말 금지(R-1.1 B)", () => {
  // 칸 파일 꼴만 맞춘 작은 책(검사는 모든 문자열 칸을 돈다).
  const mini = (o: Record<string, unknown> = {}) => ({ v: 1, book: "x 예시 책", note: "시안 글 · 7c-cut 메모(화면에 안 나감)", sheet: { source: "canvas", sub: "숫자는 그림으로" }, core: [card()], ...o }) as unknown as BookSlots;
  it("R-1에서 고친 말은 모두 걸린다", () => {
    for (const bad of ["몰라도 읽히게, 숫자는 그림으로", "컨설팅 1 / 5 · 돈 · 사랑 · 관계 · 마음이 같은 꼴로 이어져요", "고민 한 줄에 대한 답 · 예시", "이 칸은 시안 글이에요", "판정 14개", "다음 장에서 이어져요", "캔버스 그대로", "7c 원고에서", "R-2에서 채움", "TODO", "더미 글", "슬롯"]) {
      expect(checkDraftWords(mini({ sheet: { source: "canvas", sub: bad } })).length, bad).toBeGreaterThan(0);
    }
  });
  it("원고의 보통 말 「시안까지 만들어 오는」은 걸리지 않는다 · 개발 메모(note · book) · source 칸은 보지 않는다", () => {
    expect(checkDraftWords(mini({ core: [card({ body: "기획 회의에서 아이디어를 열 개 쏟아 놓고, 그중 하나가 채택되면 그날 밤 시안까지 만들어 오는 속도가 있어요. 거기에 맡은 일은 끝까지 가져가는 결이 붙어 있어요." })] }))).toEqual([]);
    expect(checkDraftWords(mini({ worry: { source: "example", kicker: "고민 한 줄에 대한 답", question: "q", answer: "a" } }))).toEqual([]);
  });
  it("걸린 자리를 칸 경로로 알려 준다", () => {
    expect(checkDraftWords(mini({ core: [card({ tip: "다음 장에서 더 봐요." })] }))[0]).toMatchObject({ field: "core.0.tip" });
  });
  it("금지 목록은 비어 있지 않다", () => expect(DRAFT_WORDS.length).toBeGreaterThan(10));
});

const SLOTS = ".cache/paid/v2/p37c-slots.json", BOOK7C = ".cache/paid/reader/p37c.json";
describe.skipIf(!existsSync(SLOTS))("유나 p37c 칸 파일(로컬 .cache)", () => {
  const s = JSON.parse(existsSync(SLOTS) ? readFileSync(SLOTS, "utf8") : "{}") as BookSlots;
  it("모든 칸이 길이 규칙을 지킨다 · 시안 설명 말 0", () => expect(checkSlots(s)).toEqual([]));
  it("고민 한 줄은 예시 자리(example) — 화면에 「시안 글」", () => expect(cutSlots(s).find(c => c.id === "worry")).toBeDefined());
  it("캔버스에 없는 칸은 7c-cut으로 표시된다(시안 글)", () => {
    const cut = cutSlots(s);
    expect(cut.length).toBeGreaterThan(0);
    expect(new Set(cut.map(c => c.id)).size).toBe(cut.length);
  });
  it("운명 카드는 「다리」 고정", () => expect(s.fate.name).toBe("다리"));
  // R-1.2 D: 가리키는 말(그래서 · 그만큼 · 이 결 · 그 자리 …)로 시작하는 칸은, 7c 원문에서 그 바로 앞 문장이 같은 카드의 펼침 밖 · 바로 위 칸 끝에 보여야 한다.
  describe.skipIf(!existsSync(BOOK7C))("R-1.2 D: 가리키는 말의 앞 문장이 바로 위에 보인다(7c 원문 대조)", () => {
    const d7 = JSON.parse(existsSync(BOOK7C) ? readFileSync(BOOK7C, "utf8") : '{"draft":{"chapters":[]}}') as { draft: { chapters: { text: string }[] } };
    const sentsOf = (t: string) => t.trim().split(/(?<=[.?!…])\s+/).filter(Boolean);
    const all7c = d7.draft.chapters.flatMap(c => c.text.split("\n").flatMap(sentsOf)).map(x => x.replace(/[ \t]+/g, " ").trim());
    const bare = (x: string) => x.replace(/[\s.,?!…"'「」]/g, "");
    const POINT = /^(그래서|그러니|그런데|그만큼|그 덕에|그 자리|그런 날|이 결|이 칸|이 힘|반면|다만|거기에|게다가)/;
    const cards = [...s.core, s.others.gapCard, ...s.others.cards, ...Object.values(s.depth).flat(), ...s.cross.cards, ...s.flow] as DiscoveryCard[];
    /** 7c 바로 앞 문장이 가리키는 대상이 아닌 곳(사람이 읽고 정함, 보고서 R-1.2.md D): 가리키는 문장 → 바로 위에 있어야 할 문장의 첫머리.
     *  x3 풀이 「그래서」 = 앞 두 문장(Ne · 음 구성 — 명령이 짚은 앞 문장), 7c 바로 앞 「쏟으려는 입과 …」은 그 둘을 다시 말한 문장으로 요약 칸에.
     *  x3 해 볼 것 「그런 날」 = 「어떤 날은 듣기만 하다 끝나요」. dz3 「이 칸」 = 「화기가 놓인 칸」. */
    const REVIEWED: Record<string, string> = { "x3.body:그래서 어떤 날은": "반면 명리로 보면", "x3.tip:그런 날은": "그래서 어떤 날은", "dz3.body:이 칸의 일은": "화기가 놓인 칸은" };
    it("x3 풀이는 「그래서」로 시작하지 않고, 앞 문장 둘(Ne · 음 구성)이 풀이 안 바로 앞에 있다 · 근거 칸에 설명 문장 없음", () => {
      const x3 = cards.find(c => c.id === "x3")!;
      expect(x3.body.startsWith("그래서")).toBe(false);
      const b = sentsOf(x3.body);
      expect(b[b.length - 1].startsWith("그래서")).toBe(true);
      expect(b.slice(0, -1).join(" ")).toMatch(/Ne.*음이 많은 구성/);
      expect(x3.why ?? "").not.toMatch(/음이 많은 구성/);
    });
    it("발견 카드 전부: 보이는 칸(요약 → 장면 → 풀이 → 해 볼 것 → 피할 것)에서 가리키는 말로 시작하는 문장의 7c 앞 문장이 바로 위에 있다", () => {
      const bad: string[] = [];
      for (const c of cards) {
        const seen = (["summary", "scene", "body", "tip", "avoid"] as const).flatMap(f => (c[f] ? sentsOf(String(c[f])).map(t => ({ f, t })) : []));
        seen.forEach(({ f, t }, i) => {
          if (!POINT.test(t)) return;
          const at = all7c.findIndex(x => bare(x) === bare(t));
          if (at <= 0) return; // 7c와 글자가 다른 문장(요약 다듬기 등)은 길이 규칙 · 보고서 D 목록에서 본다
          const prev = bare(all7c[at - 1]), above = i > 0 ? bare(seen[i - 1].t) : "";
          const rev = Object.entries(REVIEWED).find(([k]) => k === `${c.id}.${f}:${t.slice(0, k.length - c.id.length - f.length - 2)}`);
          if (rev && i > 0 && seen[i - 1].t.startsWith(rev[1])) return;
          if (!above || !(prev.includes(above) || above.includes(prev))) bad.push(`${c.id}.${f}: 「${t.slice(0, 18)}…」 앞 문장 「${all7c[at - 1].slice(0, 18)}…」이 바로 위에 없음`);
        });
      }
      expect(bad).toEqual([]);
    });
    it("x2 풀이: 「그래서」의 7c 앞 문장(Ne · 안장의 무게)이 바로 위에 있다 — 칸 셋이 7c에 같은 차례로 붙어 있다", () => {
      const x2 = cards.find(c => c.id === "x2")!, b = sentsOf(x2.body);
      expect(b[b.length - 1].startsWith("그래서")).toBe(true);
      const at = all7c.findIndex(x => bare(x) === bare(b[0]));
      expect(at).toBeGreaterThan(0);
      expect(b.map(bare)).toEqual(all7c.slice(at, at + b.length).map(bare));
    });
  });
});

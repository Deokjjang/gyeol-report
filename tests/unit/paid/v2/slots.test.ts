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

const SLOTS = ".cache/paid/v2/p37c-slots.json";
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
});

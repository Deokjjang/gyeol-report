// 칸 길이(2.2): 헤드라인 22자 안팎(상한 29) · 요약 30자 안팎(상한 39) · 장면 1문장 · 풀이 2~3문장 · 해 볼 것 / 피할 것 1문장. 하이라이트는 2.3.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { charCount, checkCard, checkHighlight, checkSlots, cutSlots, SLOT_LIMITS, sentenceCount, type BookSlots, type DiscoveryCard } from "../../../../src/lib/paid/v2/slots";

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

const SLOTS = ".cache/paid/v2/p37c-slots.json";
describe.skipIf(!existsSync(SLOTS))("유나 p37c 칸 파일(로컬 .cache)", () => {
  const s = JSON.parse(existsSync(SLOTS) ? readFileSync(SLOTS, "utf8") : "{}") as BookSlots;
  it("모든 칸이 길이 규칙을 지킨다", () => expect(checkSlots(s)).toEqual([]));
  it("캔버스에 없는 칸은 7c-cut으로 표시된다(시안 글)", () => {
    const cut = cutSlots(s);
    expect(cut.length).toBeGreaterThan(0);
    expect(new Set(cut.map(c => c.id)).size).toBe(cut.length);
  });
  it("운명 카드는 「다리」 고정", () => expect(s.fate.name).toBe("다리"));
});

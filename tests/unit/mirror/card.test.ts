// 공유 카드 글: 카드 글자 블록(REDESIGN-01 2장 — render.test에서 옮김) · 카카오 피드 · 친구 수는 숫자만 · 사진 카드 테이프 라벨(MAIN-02).
import { describe, expect, it } from "vitest";
import { cardText, friendsLine, kakaoFeed, TAPE_BALANCED, tapeAttach, tapeLabel } from "../../../src/lib/mirror/card";
import { ANSWER_ME_LABEL } from "../../../src/lib/mirror/mainLinks";
import { ATTACHMENT_LABEL, attachment, mapTypeLabel } from "../../../src/lib/mirror/measure";
import { drawCard, tapeYOnCover, TAPE_Y_PHOTO } from "../../../src/components/mirror/share/drawCard";

/** 캔버스 대역: 부른 그리기 명령만 적어 둔다(글자 폭은 글자 수 × 20). */
function fakeCtx() {
  const calls: { m: string; a: unknown[] }[] = [], t: Record<string, unknown> = { font: "10px x" };
  const ctx = new Proxy(t, {
    get(_, k: string) {
      if (k in t) return t[k];
      if (k === "measureText") return (x: string) => ({ width: x.length * 20 });
      if (k === "createLinearGradient") return () => ({ addColorStop() {} });
      if (k === "getImageData") return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
      return (...a: unknown[]) => { calls.push({ m: k, a }); };
    },
    set(_, k: string, v) { t[k] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe("공유 카드 글(MAIN-02)", () => {
  it("친구 수 줄은 하늘 · 은하 말 없이 숫자만", () => {
    expect(friendsLine(3)).toBe("친구 3명이 답해 줬어요");
    expect(friendsLine(3)).not.toMatch(/하늘|은하|별/);
  });
  it("테이프 라벨: 「{이름:은는} {애착 이름}일까?」(기존 조사 처리) · 결과가 없으면 「나 회피형이야?」", () => {
    expect(tapeLabel("민지", "회피형")).toBe("민지는 회피형일까?");
    expect(tapeLabel("서준", "안정형")).toBe("서준은 안정형일까?");
    expect(tapeLabel("민지", "안정형 · 회피형 사이")).toBe("민지는 안정형 · 회피형 사이일까?");
    expect(tapeLabel("민지", null)).toBe(ANSWER_ME_LABEL);
    expect(tapeLabel("", "회피형")).toBe("나 회피형이야?");
  });
  it("MAIN-03 7: 애착 이름이 「A · B 사이」면 균형 띠 안 값이 기운 쪽 하나(50 이상 → 높은 쪽) — 라벨에 「사이」가 없다(두 줄 방지)", () => {
    expect(tapeAttach(30, 75)).toBe("회피형");
    expect(tapeAttach(50, 75)).toBe("불안-회피형"); expect(tapeAttach(45, 75)).toBe("회피형");
    expect(tapeAttach(30, 55)).toBe("회피형"); expect(tapeAttach(30, 42)).toBe("안정형");
    expect(tapeAttach(70, 59)).toBe("불안-회피형"); expect(tapeAttach(70, 41)).toBe("불안형");
    expect(tapeAttach(50, 50)).toBe("균형");
    for (let c = 0; c <= 100; c++) for (let d = 0; d <= 100; d++) {
      const one = tapeAttach(c, d), full = mapTypeLabel(attachment(c, d), ATTACHMENT_LABEL);
      expect(one).not.toContain("사이");
      if (full.endsWith(" 사이")) expect(full.replace(/ 사이$/, "").split(" · ")).toContain(one); else expect(one).toBe(full);
    }
    expect(tapeLabel("민지", tapeAttach(50, 75))).toBe("민지는 불안-회피형일까?");
  });
  it("MAIN-04 5: 두 축 다 균형(41~59)이면 「{이름:은는} 어떤 사람일까?」 — 「균형일까?」는 쓰지 않는다", () => {
    expect(tapeAttach(50, 50)).toBe(TAPE_BALANCED);
    expect(tapeLabel("민지", tapeAttach(50, 50))).toBe("민지는 어떤 사람일까?");
    expect(tapeLabel("서준", tapeAttach(41, 59))).toBe("서준은 어떤 사람일까?");
    for (let c = 0; c <= 100; c++) for (let d = 0; d <= 100; d++) expect(tapeLabel("민지", tapeAttach(c, d))).not.toContain("균형");
    expect(tapeLabel("민지", tapeAttach(40, 45))).toBe("민지는 안정형일까?"); // 한 축만 균형이면 그대로 가까운 쪽 하나
  });
  it("MAIN-03 7: 표지 카드에도 테이프 라벨(메인 표지처럼 표지 60% 높이 · 오른쪽) — 「ANSWER ME!」 스티커는 사진 카드만", () => {
    const text = cardText({ handle: "minji", state: { selfName: "쉬는 날도 바쁜 대장", othersName: null, agreement: null, friends: 0 }, showCount: false, line: null });
    const label = "민지는 회피형일까?", cover = { image: {} as CanvasImageSource, width: 880, height: 1300 };
    const a = fakeCtx(); drawCard(a.ctx, { text, cover, sticker: { font: "Archivo", label } });
    expect(a.calls.some(c => c.m === "fillText" && c.a[0] === label)).toBe(true);
    expect(a.calls.some(c => c.m === "strokeText" && c.a[0] === "ANSWER")).toBe(false);
    const coverH = Math.round(1300 * (1080 / 880)), y = tapeYOnCover(coverH);
    expect(a.calls.some(c => c.m === "translate" && c.a[1] === y)).toBe(true);
    expect(y).toBeGreaterThan(TAPE_Y_PHOTO); expect(y).toBeLessThan(1920 * 0.62); // 아래 글자 블록(아래 45% 안쪽)보다 위
    const b = fakeCtx(); drawCard(b.ctx, { text, cover });
    expect(b.calls.some(c => c.m === "fillText" && c.a[0] === label)).toBe(false);
    const photo = { image: {} as CanvasImageSource, width: 1000, height: 1000, dx: 0, dy: 0, zoom: 1 };
    const c = fakeCtx(); drawCard(c.ctx, { text, photo, sticker: { font: "Archivo", label } });
    expect(c.calls.some(x => x.m === "strokeText" && x.a[0] === "ANSWER")).toBe(true);
    expect(c.calls.some(x => x.m === "translate" && x.a[1] === TAPE_Y_PHOTO)).toBe(true);
  });
});

describe("공유 카드 글자(REDESIGN-01 2장)", () => {
  it("카카오톡 공유(21.5): 링크 미리보기와 같은 제목 · 설명 · 1200×630 그림, 단추 「답하러 가기」 — 카드 · 단추 모두 내 링크", () => {
    const url = "https://gyeolreport.com/@minji.k", image = "https://gyeolreport.com/og/og-answerme-1200x630.jpg";
    const f = kakaoFeed({ name: "민지", line: null, url, image });
    expect(f.content.title).toBe("민지는 어떤 사람일까?"); expect(f.content.description).toBe("약 2분 · 익명");
    expect([f.content.imageUrl, f.content.imageWidth, f.content.imageHeight]).toEqual([image, 1200, 630]);
    expect(f.buttons).toEqual([{ title: "답하러 가기", link: { mobileWebUrl: url, webUrl: url } }]); expect(f.content.link.webUrl).toBe(url);
    expect(kakaoFeed({ name: "덕민", line: "  나는 어떤 사람이야?  ", url, image }).content).toMatchObject({ title: "덕민은 어떤 사람일까?", description: "나는 어떤 사람이야?" });
  });
  const base = { handle: "minji.k", showCount: true, line: null };
  it("친구 답 17개 전: 「내가 본 나」(26, 흐림) · 이름(56, 2줄) · 한마디(34) · 주소(26)", () => {
    const t = cardText({ ...base, state: { selfName: "설명은 세 줄까지만 듣는 몽상가", othersName: null, agreement: null, friends: 0 } });
    expect(t.stage).toBe("self");
    expect(t.blocks.map(b => [b.role, b.size, b.tone])).toEqual([["label", 26, "dim"], ["name", 56, "main"], ["line", 34, "main"], ["link", 26, "sub"]]);
    expect(t.blocks[1].lines).toBe(2);
    expect(t.blocks.at(-1)!.text).toBe("gyeolreport.com/@minji.k");
  });
  it("17~85개 전: 「싱크로율」(26) · 71%(168, 큰 글자 하나) · 「내가 본 나」 이름 한 줄(38) · 친구 수(30) · 한마디 · 주소", () => {
    const t = cardText({ ...base, state: { selfName: "몽상가", othersName: null, agreement: 71, friends: 100 } });
    expect(t.stage).toBe("sync");
    expect(t.blocks.map(b => [b.role, b.size])).toEqual([["label", 26], ["sync", 168], ["self", 38], ["count", 30], ["line", 34], ["link", 26]]);
    expect(t.blocks[0].text).toBe("싱크로율"); expect(t.blocks[1].text).toBe("71%"); expect(t.blocks[2].lines).toBe(1); expect(t.blocks[2].prefix?.text).toBe("내가 본 나");
    expect(t.blocks[3].text).toBe(friendsLine(100)); expect(friendsLine(100)).toBe("친구 100명이 답해 줬어요");
    expect(t.blocks.filter(b => b.size >= 80)).toHaveLength(1);
  });
  it("85개(비교 열림): 내가 본 나 이름(44) · 남이 본 나 이름(44) · 71% 싱크로율(80) · 친구 수 · 한마디 · 주소, 스위치 끄면 친구 수 없음", () => {
    const t = cardText({ ...base, showCount: false, state: { selfName: "몽상가", othersName: "산책자", agreement: 71, friends: 3 } });
    expect(t.stage).toBe("compare");
    expect(t.blocks.map(b => [b.role, b.size, b.text])).toEqual([["label", 26, "내가 본 나"], ["name", 44, "몽상가"], ["label", 26, "남이 본 나"], ["name", 44, "산책자"], ["sync", 80, "71%"], ["line", 34, "나는 어떤 사람이야?"], ["link", 26, "gyeolreport.com/@minji.k"]]);
    expect(t.blocks[4].suffix?.text).toBe("싱크로율");
    expect(t.blocks.every(b => b.gap % 8 === 0)).toBe(true);
  });
});

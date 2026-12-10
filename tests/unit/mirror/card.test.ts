// 공유 카드 글(MAIN-02): 친구 수는 숫자만 · 사진 카드 테이프 라벨.
import { describe, expect, it } from "vitest";
import { friendsLine, tapeLabel } from "../../../src/lib/mirror/card";
import { ANSWER_ME_LABEL } from "../../../src/lib/mirror/mainLinks";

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
});

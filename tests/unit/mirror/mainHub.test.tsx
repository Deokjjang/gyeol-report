// MAIN-03 1~4: 메인 메뉴 시트 묶음 · 메인 전체 푸터(SNS · 카카오톡 채널 · 약관 · 사업자 정보 접힘 · AI 한 줄 · ©) · 칩 「2027」 · AI 표기는 푸터에만.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { MainFooter, menuGroups } from "../../../src/components/main/MainHub";
import { KAKAO_CHANNEL_URL, SOCIAL_LINKS, SUPPORT_CHAT_URL } from "../../../src/lib/legal/socialLinks";
import { GYEOL_BUSINESS_INFO as B } from "../../../src/lib/legal/businessInfo";
import { AI_COVER_LINE } from "../../../src/lib/mirror/mainLinks";
import { termsPolicySections } from "../../../src/lib/legal/termsPolicy";

const read = (p: string) => readFileSync(p, "utf8");

describe("메인 메뉴(§13)", () => {
  it("회원: 「내 기록 · 내 서재」 / 「계정 · 로그아웃」 / 「문의하기」 — 문의는 카카오톡 채팅", () => {
    const g = menuGroups("member");
    expect(g.map(x => x.map(i => i.label))).toEqual([["내 기록", "내 서재"], ["계정", "로그아웃"], ["문의하기"]]);
    expect(g.flat().map(i => i.href)).toEqual(["/mind", "/me#reports", "/me", undefined, SUPPORT_CHAT_URL]);
  });
  it("로그인 전: 로그인이 있어야 하는 칸은 빼고 「로그인」 / 「문의하기」만(겹치지 않게)", () => {
    expect(menuGroups("guest").map(x => x.map(i => `${i.label}→${i.href}`))).toEqual([["로그인→/mind?login=1"], [`문의하기→${SUPPORT_CHAT_URL}`]]);
  });
});

describe("메인 전체 푸터(MAIN-03 4)", () => {
  const html = renderToStaticMarkup(<MainFooter />), text = html.replace(/<[^>]+>/g, " ");
  it("SNS 아이콘 X · 인스타 · 스레드 + 카카오톡은 채널 주소(문의 채팅 아님)", () => {
    expect([...html.matchAll(/data-social="([a-z]+)"/g)].map(m => m[1])).toEqual(["x", "instagram", "threads", "kakao"]);
    for (const href of [SOCIAL_LINKS.x, SOCIAL_LINKS.instagram, SOCIAL_LINKS.threads, KAKAO_CHANNEL_URL]) expect(html).toContain(`href="${href}"`);
    expect(html).not.toContain(SUPPORT_CHAT_URL);
  });
  it("이용약관 · 개인정보처리방침(광고 설정은 기존 부품 — 운영 주소에서만 보임)", () => {
    expect(html).toContain('href="/terms"'); expect(html).toContain('href="/privacy"');
    expect(read("src/components/main/MainHub.tsx")).toContain("<MetaSettingsLink className={s.mfAd} />");
  });
  it("「사업자 정보 ▾」는 처음에 접혀 있고, 안에 기존 사업자 정보가 그대로", () => {
    const details = html.slice(html.indexOf("<details"), html.indexOf("</summary>"));
    expect(details).toContain("data-main-business"); expect(details).toContain("<summary>사업자 정보"); expect(details).toContain("▾");
    expect(details).not.toMatch(/<details[^>]*\sopen/);
    for (const v of [B.businessName, B.representativeKo, B.businessRegistrationNumber, B.mailOrderSalesRegistrationNumber, B.businessAddressKo, B.customerServicePhone, B.supportContactEmail]) expect(text).toContain(v);
    expect(html.match(/data-business-line/g)).toHaveLength(7);
  });
  it("AI 표기 한 줄 · ©", () => {
    expect(AI_COVER_LINE).toBe("표지 인물은 AI로 만든 가상 인물입니다");
    expect(text).toContain(AI_COVER_LINE); expect(text).toContain("© GYEOL REPORT");
  });
});

describe("메인 화면 글(MAIN-03 2 · 3)", () => {
  const hub = read("src/components/main/MainHub.tsx");
  it("칩 「2027」 · 「모든 리포트 보기」 없음 · 표지 아래 AI 표기 없음 · 메뉴 단추", () => {
    expect(hub).toContain('{ id: "y2027", label: "2027" }');
    expect(hub).not.toMatch(/모든 리포트 보기|\/products|AI_NOTE|2027 신년운"/);
    expect(hub).toContain("data-main-menu");
    expect(read("src/components/main/main.module.css")).toMatch(/\.desc \{[^}]*text-align: center/);
  });
  it("표지 · 기록 · 공유 카드 · 친구 화면에서 AI 표기를 뺐다 — 약관에 한 줄", () => {
    for (const f of ["src/components/mirror/screens.tsx", "src/components/mirror/record/Record.tsx", "src/components/mirror/share/drawCard.ts", "src/components/mirror/friend/FriendApp.tsx"]) expect(read(f), f).not.toMatch(/AI_NOTE|AI 생성 이미지 · 가상인물/);
    const terms = termsPolicySections.flatMap(s => s.bodyKo).join("\n");
    expect(terms).toContain("AI 생성 이미지 고지: 서비스 화면과 공유 카드의 표지 인물은 AI로 만든 가상 인물이며 실제 인물이 아닙니다.");
  });
});

// MAIN-03 1~4 · MAIN-04 2 · 4: 메인 메뉴 시트 묶음 · 메인 전체 푸터(SNS · 카카오톡 채널 → 사업자 정보 접힘 → 약관 · 방침 · 광고 설정) · 칩 「2027」 · AI 표기는 약관에만 · 유료 구역 문장.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { MAIN_BRIDGE, MainFooter, menuGroups } from "../../../src/components/main/MainHub";
import { KAKAO_CHANNEL_URL, SOCIAL_LINKS, SUPPORT_CHAT_URL } from "../../../src/lib/legal/socialLinks";
import { GYEOL_BUSINESS_INFO as B } from "../../../src/lib/legal/businessInfo";
import { termsPolicySections } from "../../../src/lib/legal/termsPolicy";
import { COVER_LABELS } from "../../../src/lib/mirror/mainLinks";
import { TEST_IDS, testOf } from "../../../src/data/mirror/questions";
import { ACCENT, accentStyle } from "../../../src/components/mirror/screens";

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

describe("메인 전체 푸터(MAIN-03 4 · MAIN-04 2)", () => {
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
  it("「사업자 정보 ▾」는 처음에 접혀 있고, 안에 기존 사업자 정보가 그대로(BusinessFooter 항목 7개 + 전화 상담 안내) — 펼치면 11px 이어 쓰기", () => {
    const details = html.slice(html.indexOf("<details"), html.indexOf("</summary>"));
    expect(details).toContain("data-main-business"); expect(details).toContain("<summary>사업자 정보"); expect(details).toContain("▾");
    expect(details).not.toMatch(/<details[^>]*\sopen/);
    for (const v of [B.businessName, `대표 ${B.representativeKo}`, `사업자등록번호 ${B.businessRegistrationNumber}`, `통신판매업 신고번호 ${B.mailOrderSalesRegistrationNumber}`, B.businessAddressKo, B.customerServicePhone, B.supportContactEmail, "전화 상담은 제공하지 않습니다."]) expect(text.replace(/\s+/g, " "), v).toContain(v);
    expect(html).toContain(`aria-label="고객센터 ${B.customerServicePhone}"`); // BusinessFooter처럼 보이는 앞말 없이, 읽기 프로그램에는 「고객센터」
    expect(html.match(/data-business-line/g)).toHaveLength(7);
    // 항목은 한 덩어리로 줄을 넘고(flex-wrap), 줄 첫머리의 「·」는 잘라 낸 왼쪽 띠에 들어간다.
    const css = read("src/components/main/main.module.css");
    expect(css).toMatch(/\.mfBizText \{ display: flex; flex-wrap: wrap; margin: 0 0 0 -10px;[^}]*clip-path: inset\(0 0 0 10px\); font-size: 11px;/);
    expect(css).toMatch(/\.mfBizText > span::before \{ content: "·"; position: absolute; left: -7px;/);
  });
  it("차례: SNS 아이콘(+ 카카오톡) → 「사업자 정보 ▾」 → 이용약관 · 개인정보처리방침 · 광고 설정", () => {
    const at = (x: string) => html.indexOf(x);
    expect(at('data-social="x"')).toBeGreaterThan(-1);
    expect(at('data-social="kakao"')).toBeLessThan(at("data-main-business"));
    expect(at("</details>")).toBeLessThan(at('href="/terms"'));
    expect(at('href="/terms"')).toBeLessThan(at('href="/privacy"'));
    expect(html.trimEnd().endsWith("</nav></footer>")).toBe(true); // 정책 링크 줄이 맨 끝
  });
  it("AI 한 줄 · 결리포트 글자 · ©는 없다(AI 표기는 이용약관에만)", () => {
    expect(text).not.toMatch(/AI로 만든|가상 인물|©|GYEOL REPORT|결리포트/); // 보이는 글만(아이콘 aria-label은 태그 안)
    expect(read("src/lib/mirror/mainLinks.ts")).not.toContain("AI_COVER_LINE");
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
  it("유료 구역 문장(MAIN-04 4): 「사주 · 자미두수 · 타로에 내 성향까지 더해 / 나를 더 깊이 읽어 보세요」", () => {
    expect(MAIN_BRIDGE).toEqual(["사주 · 자미두수 · 타로에 내 성향까지 더해", "나를 더 깊이 읽어 보세요"]);
    expect(hub).toContain("<p>{MAIN_BRIDGE[0]}<br />{MAIN_BRIDGE[1]}</p>");
  });
  it("표지 · 기록 · 공유 카드 · 친구 화면에서 AI 표기를 뺐다 — 약관에 한 줄", () => {
    for (const f of ["src/components/mirror/screens.tsx", "src/components/mirror/record/Record.tsx", "src/components/mirror/share/drawCard.ts", "src/components/mirror/friend/FriendApp.tsx"]) expect(read(f), f).not.toMatch(/AI_NOTE|AI 생성 이미지 · 가상인물/);
    const terms = termsPolicySections.flatMap(s => s.bodyKo).join("\n");
    expect(terms).toContain("AI 생성 이미지 고지: 서비스 화면과 공유 카드의 표지 인물은 AI로 만든 가상 인물이며 실제 인물이 아닙니다.");
  });
});

describe("MAIN-05 메인 배치 · 테스트별 색", () => {
  const hub = read("src/components/main/MainHub.tsx");
  it("순서: 포스터 벽(① ② ③) → ④ 표지 + 「나만 아는 나」 한 줄 → 유료 구역 문장 → 2027 표지 → 전체 푸터 · 벽 아래 번호 단추 · 글줄 없음", () => {
    const at = (x: string) => hub.indexOf(x, hub.indexOf("export function MainHub"));
    const order = ["<PosterWall onOpen={toMind} />", '<LivingCover kind="solo"', "data-main-solo-line>{COVER_LABELS[4]}", "{MAIN_BRIDGE[0]}", '<LivingCover kind="y2027"', "<MainFooter />"].map(at);
    expect(order.every(i => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(hub).not.toMatch(/MIND_LINE|aria-current={k === on|data-wall-page/);
    expect(hub).toContain("router.push(`${MIRROR_APP_PATH}?test=${test}`)");
  });
  it("테이프 라벨 · ④ 한 줄 = 테스트 제목(메인에는 문항 묶음을 싣지 않고 글만 따로)", () => {
    for (const t of TEST_IDS) expect(COVER_LABELS[t]).toBe(testOf(t).title);
    expect(hub).not.toContain("data/mirror/questions");
  });
  it("강조색 = 표지 글자 색: ① 연두 · ② 리소 노랑 · ③ 보라 · ④ 형광 민트 #C2FFDC", () => {
    expect(ACCENT).toEqual({ 1: "#CCFF33", 2: "#FFFA0D", 3: "#9466FF", 4: "#C2FFDC" });
    expect(accentStyle(null)).toEqual({ "--accent": "#CCFF33" });
    const css = read("src/components/mirror/mirror.module.css");
    for (const sel of [".traits i.traitDone", ".facetLab b", ".word.chipOn", ".mindTitle"]) expect(css, sel).toMatch(new RegExp(`${sel.replace(/\./g, "\\.")} \\{[^}]*var\\(--accent\\)`));
  });
  it("별빛 배경은 공용 부품 하나 — 메인 · mirror 뿌리 · 친구 · 기록 링크에 하나씩", () => {
    expect(hub).toContain("<Stars className={s.stars} />");
    for (const f of ["src/components/mirror/MirrorApp.tsx", "src/components/mirror/friend/FriendApp.tsx", "src/components/mirror/record/Record.tsx"]) expect(read(f).match(/<Stars className=/g), f).toHaveLength(1);
  });
});

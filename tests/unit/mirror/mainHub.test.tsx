// MAIN-03 1~4 · MAIN-04 2 · 4 · MAIN-05.2: 메인 메뉴 묶음(☰ 아래 작은 목록) · 메인 전체 푸터(사업자 정보 접힘 → SNS · 카카오톡 채널 + 약관 · 방침, 광고 설정은 처리방침 맨 위) · 칩 「2027」 · AI 표기는 약관에만 · 유료 구역 문장.
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { MAIN_BRIDGE, MainFooter, menuGroups } from "../../../src/components/main/MainHub";
import { KAKAO_CHANNEL_URL, SOCIAL_LINKS, SUPPORT_CHAT_URL } from "../../../src/lib/legal/socialLinks";
import { FTC_BUSINESS_INFO_URL, GYEOL_BUSINESS_INFO as B } from "../../../src/lib/legal/businessInfo";
import { termsPolicySections } from "../../../src/lib/legal/termsPolicy";
import { COVER_LABELS } from "../../../src/lib/mirror/mainLinks";
import { TEST_IDS, testOf } from "../../../src/data/mirror/questions";
import { ACCENT, accentStyle } from "../../../src/components/mirror/screens";
import humor, { CROSS, CYCLE, EAR, HOLD, HUMOR_FS, poseAt, SHEEN_GAP } from "../../../src/components/main/covers/humor";
import solo, { GLITCH_GAP, GLITCH_MS, SHIFT, TV_CORNERS } from "../../../src/components/main/covers/solo";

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

describe("메인 전체 푸터(FREE-01 §8 · MAIN-01 §15.1 · MAIN-05.2 [4])", () => {
  const html = renderToStaticMarkup(<MainFooter />), text = html.replace(/<[^>]+>/g, " ");
  const css = read("src/components/main/main.module.css");
  it("SNS 아이콘 X · 인스타 · 스레드 + 카카오톡은 채널 주소(문의 채팅 아님) — 작게 줄임(칸 28px · 그림 13~14px)", () => {
    expect([...html.matchAll(/data-social="([a-z]+)"/g)].map(m => m[1])).toEqual(["x", "instagram", "threads", "kakao"]);
    for (const href of [SOCIAL_LINKS.x, SOCIAL_LINKS.instagram, SOCIAL_LINKS.threads, KAKAO_CHANNEL_URL]) expect(html).toContain(`href="${href}"`);
    expect(html).not.toContain(SUPPORT_CHAT_URL);
    expect(css).toMatch(/\.mfIcon \{[^}]*width: 28px; height: 28px;/);
    for (const m of html.matchAll(/<svg[^>]*width="(\d+)"/g)) expect(Number(m[1])).toBeLessThanOrEqual(14);
  });
  it("맨 아래 한 줄 = 왼쪽 SNS 아이콘 + 그 옆 「이용약관 · 개인정보처리방침」 — 「광고 설정」은 없다(개인정보처리방침 맨 위로)", () => {
    const base = html.slice(html.indexOf("</details>"));
    expect(base.indexOf('data-social="x"')).toBeGreaterThan(-1);
    expect(base.indexOf('data-social="kakao"')).toBeLessThan(base.indexOf('href="/terms"'));
    expect(base.indexOf('href="/terms"')).toBeLessThan(base.indexOf('href="/privacy"'));
    expect(html.trimEnd().endsWith("</nav></div></footer>")).toBe(true); // 정책 링크가 맨 끝
    expect(css).toMatch(/\.mfBase \{ display: flex; align-items: center; justify-content: space-between;/);
    expect(read("src/components/main/MainHub.tsx")).not.toContain("MetaSettingsLink");
    expect(text).not.toContain("광고 설정");
  });
  it("그 위 「사업자 정보 ▾」 한 줄 — 처음에 접혀 있고, 펼치면 제목 없이 정보만(BusinessFooter 항목 7개 — 전화 상담 안내는 3줄에 안 들어가 뺌) 11px로 꽉 이어 쓰기", () => {
    const details = html.slice(html.indexOf("<details"), html.indexOf("</summary>"));
    expect(html.indexOf("<details")).toBeLessThan(html.indexOf('data-social="x"'));
    expect(details).toContain("data-main-business"); expect(details).toContain("<summary>사업자 정보"); expect(details).toContain("▾");
    expect(details).not.toMatch(/<details[^>]*\sopen/);
    for (const v of [B.businessName, `대표 ${B.representativeKo}`, `사업자등록번호 ${B.businessRegistrationNumber}`, `통신판매업 신고번호 ${B.mailOrderSalesRegistrationNumber}`, B.businessAddressKo, B.customerServicePhone, B.supportContactEmail, `호스팅서비스 제공자 ${B.hostingProvider}`, "사업자정보 확인"]) expect(text.replace(/\s+/g, " "), v).toContain(v);
    expect(text).not.toContain("전화 상담은 제공하지 않습니다.");
    expect(html).toContain(`aria-label="고객센터 ${B.customerServicePhone}"`); // BusinessFooter처럼 보이는 앞말 없이, 읽기 프로그램에는 「고객센터」
    expect(html.match(/data-business-line/g)).toHaveLength(8); // MAIN-06 [6]: 법정 항목 — 호스팅서비스 제공자(시행령 제11조의4 · 법령 말 MAIN-06.1 [7])
    expect(text).not.toMatch(/호스팅 제공자/);
    expect(html).toMatch(new RegExp(`<a href="${FTC_BUSINESS_INFO_URL.replace(/[.?]/g, "\\$&")}" target="_blank" rel="noopener noreferrer"[^>]*data-ftc-link[^>]*>사업자정보 확인</a>`)); // 시행규칙 제7조② 공정위 공개페이지 연결
    expect(FTC_BUSINESS_INFO_URL).toBe("https://www.ftc.go.kr/bizCommPop.do?wrkr_no=1842702002");
    // 한 문단 글 흐름(줄이 끝까지 찬다): 「 · 」 앞은 줄바꿈 없는 빈칸 → 줄 첫머리에 「·」가 오지 않는다. 주소 밖 값은 한 덩어리.
    expect(html.match(/\u00a0· /g)).toHaveLength(8);
    expect(css).toMatch(/\.mfBizText \{ margin: 0 0 6px; font-size: 11px;/); expect(css).toMatch(/\.mfKeep \{ white-space: nowrap; \}/);
  });
  it("푸터 글자는 11px(하한) · 2027 카드와 사이 48px", () => {
    expect(css).toMatch(/\.mf \{[^}]*margin: 48px auto 0;[^}]*font-size: 11px;/);
    for (const m of css.slice(css.indexOf("/* 메인 전체 푸터")).matchAll(/font-size: (\d+)px/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(11);
  });
  it("AI 한 줄 · 결리포트 글자 · ©는 없다(AI 표기는 이용약관에만)", () => {
    expect(text).not.toMatch(/AI로 만든|가상 인물|©|GYEOL REPORT|결리포트/); // 보이는 글만(아이콘 aria-label은 태그 안)
    expect(read("src/lib/mirror/mainLinks.ts")).not.toContain("AI_COVER_LINE");
  });
  it("「광고 설정」은 개인정보처리방침 맨 위 칸(같은 창을 여는 단추 — 창을 열 수 있는 곳에서만 보임)", () => {
    const legal = read("src/app/dev/book-preview/BookLegal.tsx"), at = legal.indexOf("if (index === 1)");
    expect(legal.slice(at, legal.indexOf("{privacyPolicyProcessingScopeKo}", at))).toContain("<MetaSettingsBox className={s.adSettings} />");
    const link = read("src/components/analytics/MetaSettingsLink.tsx");
    expect(link).toMatch(/export function MetaSettingsBox[\s\S]*useSyncExternalStore\(subscribe, available[\s\S]*onClick=\{openSettings\}/);
    expect(link).toContain("const openSettings = () => window.dispatchEvent(new Event(META_SETTINGS_EVENT));");
  });
});

describe("메인 메뉴 · 접기(FREE-01 §8 · MAIN-05.2 [5])", () => {
  const hub = read("src/components/main/MainHub.tsx"), css = read("src/components/main/main.module.css");
  it("☰ 아래 작은 목록: 머리 안에 그린다 · 글자 13px · 칸 40px · 바깥을 누르면 닫힘(항목은 menuGroups 그대로)", () => {
    expect(hub).toContain("{menu ? <MenuSheet onClose={closeMenu} /> : null}\n    </header>");
    expect(css).toMatch(/\.menuRow \{[^}]*min-height: 40px;[^}]*font: 500 13px/);
    expect(css).toMatch(/\.menu \{ position: absolute;/); expect(css).not.toMatch(/\.sheet\b/);
    expect(hub).toContain("<div className={s.menuBack} onClick={onClose}");
  });
  it("「더 보기」로 편 곳에는 「접기」", () => {
    const rec = read("src/components/mirror/record/Record.tsx");
    expect(rec).toContain("onClick={() => setAll(true)} data-johari-more");
    expect(rec).toContain("onClick={() => setAll(false)} data-johari-less>접기</button>");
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
  it("강조색 = 표지 글자 색: ① 연두 · ② 리소 노랑 · ③ 보라 · ④ 파랑 #5A74FF(MAIN-05.1 「JUST ME?」 글자색 → MAIN-05.2 [7] 조금 밝힘)", () => {
    expect(ACCENT).toEqual({ 1: "#CCFF33", 2: "#FFFA0D", 3: "#9466FF", 4: "#5A74FF" });
    // 검은 바탕 · 표면(#0B0B0D) 작은 글자 대비 4.5 이상.
    const lum = (h: string) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    for (const bg of ["#000000", "#0B0B0D"]) expect((lum(ACCENT[4]) + 0.05) / (lum(bg) + 0.05), bg).toBeGreaterThanOrEqual(4.5);
    expect(accentStyle(null)).toEqual({ "--accent": "#CCFF33" });
    const css = read("src/components/mirror/mirror.module.css");
    for (const sel of [".traits i.traitDone", ".facetLab b", ".word.chipOn", ".mindTitle"]) expect(css, sel).toMatch(new RegExp(`${sel.replace(/\./g, "\\.")} \\{[^}]*var\\(--accent\\)`));
  });
  it("별빛 배경은 공용 부품 하나 — 메인 · mirror 뿌리 · 친구 · 기록 링크에 하나씩", () => {
    expect(hub).toContain("<Stars className={s.stars} />");
    for (const f of ["src/components/mirror/MirrorApp.tsx", "src/components/mirror/friend/FriendApp.tsx", "src/components/mirror/record/Record.tsx"]) expect(read(f).match(/<Stars className=/g), f).toHaveLength(1);
  });
});

describe("MAIN-05.1 표지 ③ · ④ · 그림 정리", () => {
  const hub = read("src/components/main/MainHub.tsx"), css = read("src/components/main/main.module.css"), shell = read("src/components/main/LivingCover.tsx");
  it("③: 원래 사진 두 장만(지도 · 전시실 판 없음) · 박자 그대로(윙크 3초 · 겹침 0.07초 · 귀 0.9초) · 반사광 6~8초 · 실크스크린 잉크 · 오린 종이 없음", () => {
    expect(humor.files).toEqual(["wink.webp", "ear.webp"]);
    expect([HOLD, CROSS, EAR]).toEqual([3, 0.07, 0.9]);
    expect([poseAt(0), poseAt(HOLD - 0.01), poseAt(HOLD + CROSS + 0.1), poseAt(CYCLE + 0.001)]).toEqual([0, 0, 1, 0]);
    expect(SHEEN_GAP).toEqual([6000, 8000]);
    for (const gone of ["PAPER", "PINK", "LIL", "INK", "uMap", "uBg", "lens", "hole", "streak"]) expect(HUMOR_FS, gone).not.toContain(gone);
    expect(HUMOR_FS).toContain("floor(t*12.)"); // 고운 필름 입자 12fps
    expect(HUMOR_FS).toContain("const vec3 NAVY="); // 글자 그림자 = 짙은 남색
    expect(HUMOR_FS).toContain("VIO=vec3(.58,.4,1.)"); // 보라 #9466FF 그대로
    expect(read("src/components/main/covers/humor.ts")).not.toContain("BG_PLATE");
  });
  it("④: TV 사진 한 장(정지 그림 = 텍스처) · 화면 네 모서리 · 지지직 4~7초마다 0.3~0.6초 · 「CH 04」는 지지직에만 · 표지 전체 어긋남 = 제목 CSS와 같은 값", () => {
    expect(solo.files).toEqual(["static.webp"]);
    const spec = [[438, 207], [593, 170], [612, 291], [461, 330]];
    TV_CORNERS.forEach((p, i) => { expect(Math.abs(p[0] - spec[i][0])).toBeLessThan(5); expect(Math.abs(p[1] - spec[i][1])).toBeLessThan(5); });
    expect([GLITCH_GAP, GLITCH_MS]).toEqual([[4000, 7000], [300, 600]]);
    expect(read("src/components/main/covers/solo.ts")).toContain("if(uGl>0.&&cu.x>0.");
    expect(css).toContain(`.cov[data-fx="shift"] .just { transform: translateX(-${(SHIFT * 100).toFixed(1)}%);`);
    expect(shell).toContain("if (def.fx) {");
  });
  it("④ 제목 「JUST ME?」: 왼쪽 세로 · 표지 높이 꽉 · Archivo Black(표지 칸 글꼴) · #5A74FF = ④ 강조색 · 옛 브라운관 글자(osd · VT323 HTML) 없음", () => {
    expect(hub).toContain("<JustMe />");
    expect(hub).toMatch(/transform="rotate\(-90\)"[^>]*textLength=\{1452 - 2 \* JUST\.pad\}[^>]*lengthAdjust="spacingAndGlyphs">JUST ME\?</);
    expect(css).toMatch(new RegExp(`\\.just \\{[^}]*fill: ${ACCENT[4]};`));
    for (const gone of ["vt323", "s.osd", "고양이", "실크스크린"]) expect(hub, gone).not.toContain(gone);
    for (const gone of [".osd", ".covTv", ".flip"]) expect(css, gone).not.toContain(gone);
    expect(shell).not.toMatch(/covTv|s\.flip/);
  });
  it("그림 정리: ④ 고양이 · ③ 전시실 판 · 지도 파일 없음 · ④ 폴더 = 정지 그림 한 장(webp + jpg) · ② 정지 그림 150KB 안팎(660폭 다시 인코딩)", () => {
    for (const f of ["solo/closed.webp", "solo/closed.jpg", "solo/cover.webp", "solo/cover.jpg", "solo/map.png", "humor/bg.webp", "humor/bg.jpg", "humor/mapA.png", "humor/mapB.png"]) expect(existsSync(`public/covers/${f}`), f).toBe(false);
    expect(readdirSync("public/covers/solo").sort()).toEqual(["static.jpg", "static.webp"]);
    expect(readdirSync("public/covers/humor").sort()).toEqual(["ear.jpg", "ear.webp", "static.jpg", "static.webp", "wink.jpg", "wink.webp"]);
    expect(statSync("public/covers/leader/static.webp").size).toBeLessThan(170_000);
    expect(statSync("public/covers/leader/static.jpg").size).toBeLessThan(170_000);
  });
});

// 시험 서버 로그인 화면(SPEC D8): 터널 주소에서는 카카오 · Google을 흐리게(누를 수 없음) 두고 시험 계정 안내를 위에. 그 밖의 주소는 그대로.
// + 주인 화면 인앱 관문(REDESIGN-01 21.4): 인앱이면 기본 브라우저로 넘기는 화면(카톡 자동 · 안드로이드 크롬 · 아이폰 메뉴 그림), ?h=면 넘김 주소로.
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GUEST_KEEP_LINE, GuestStartNote, LOGIN_ASK, LoginAsk, LoginScreen, MIND_INTRO, MindIntro, MoreOffer, moreTitle, FacetPage, FriendPage, type TraitCell } from "../../../src/components/mirror/screens";
import { friendSentence } from "../../../src/lib/mirror/text";
import { CORE_QUESTIONS, FACETS, questionsOf, type FacetId } from "../../../src/data/mirror/questions";
import OwnerGate, { BrowserGate, handoffNext, withUtm } from "../../../src/components/mirror/BrowserGate";
import { GuestLoginCard } from "../../../src/components/mirror/record/Record";
import { WordSky } from "../../../src/components/mirror/WordSky";
import { existsSync, readFileSync } from "node:fs";
import { inAppBrowser, inAppPlan } from "../../../src/lib/account/inAppBrowser";
import { contactFormOn, viewOf } from "../../../src/components/mirror/account/MeApp";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const at = (hostname: string, ua = IPHONE) => {
  vi.stubGlobal("location", { hostname, href: `https://${hostname}/start`, search: "", pathname: "/start" });
  vi.stubGlobal("navigator", { userAgent: ua });
  return renderToStaticMarkup(<LoginScreen next="/mind" />);
};
afterEach(() => { vi.unstubAllGlobals(); });

describe("시험 서버 로그인", () => {
  it("터널 주소: 「시험 서버예요」 안내 · 새 계정 버튼이 먼저 · 카카오 · Google은 흐리고 눌리지 않는다", () => {
    const html = at("quiet-river-1234.trycloudflare.com");
    expect(html).toContain("시험 서버예요");
    expect(html).toContain("카카오 · Google 로그인은 여기서 쓰지 않아요.");
    expect(html.indexOf('data-trial-as="new"')).toBeLessThan(html.indexOf("카카오로 시작하기"));
    for (const as of ["new", "t0", "t5", "t40", "t100", "cust"]) expect(html).toContain(`data-trial-as="${as}"`);
    expect(html).toContain('href="/dev/v5-login?as=cust&amp;next=%2Fme"');
    expect(html.match(/disabled="" aria-disabled="true"/g)).toHaveLength(2);
  });
  it("인앱 브라우저로 터널 주소의 로그인 화면이 그려져도 시험 계정 안내 그대로 · Google 없음(21.4 — 인앱에서는 Google이 막힌다)", () => {
    const html = at("quiet-river-1234.trycloudflare.com", `${IPHONE} KAKAOTALK 10.0.0`);
    expect(html).toContain("시험 서버예요");
    expect(html).not.toContain('data-login="google"');
  });
  it("운영 · 로컬 주소: 안내 없음, 버튼 그대로", () => {
    for (const host of ["gyeolreport.com", "localhost"]) {
      const html = at(host);
      expect(html).not.toContain("시험 서버예요");
      expect(html).not.toContain("aria-disabled");
    }
    // 21.4: 인앱이면 Google 단추를 그리지 않는다(기본 브라우저에서만). 카카오는 그대로.
    const inApp = at("gyeolreport.com", `${IPHONE} KAKAOTALK 10.0.0`);
    expect(inApp).not.toContain('data-login="google"'); expect(inApp).toContain('data-login="kakao"'); expect(inApp).not.toContain("브라우저로 열기");
    expect(at("gyeolreport.com")).toContain('data-login="google"');
  });
});

const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
describe("주인 화면 인앱 관문(REDESIGN-01 21.4)", () => {
  const gate = (ua: string, search = "") => {
    const replace = vi.fn();
    vi.stubGlobal("location", { hostname: "gyeolreport.com", href: `https://gyeolreport.com/${search}`, search, pathname: "/", origin: "https://gyeolreport.com", replace });
    vi.stubGlobal("navigator", { userAgent: ua });
    return renderToStaticMarkup(<OwnerGate next="/mind"><main data-owner-app /></OwnerGate>);
  };
  it("넘기는 길: 카카오톡 = 자동(스킴) · 안드로이드의 다른 앱 = 크롬 intent · 아이폰의 다른 앱 = 메뉴 그림", () => {
    const plan = (ua: string) => inAppPlan(inAppBrowser(ua)!, ua);
    expect(plan(`${IPHONE} KAKAOTALK 10.0.0`)).toBe("auto"); expect(plan(`${ANDROID} KAKAOTALK 10.0.0`)).toBe("auto");
    expect(plan(`${ANDROID} Instagram 300.0`)).toBe("intent"); expect(plan(`${ANDROID} [FB_IAB/FB4A;FBAV/400.0;]`)).toBe("intent");
    expect(plan(`${IPHONE} Instagram 300.0`)).toBe("menu"); expect(plan(`${IPHONE} [FBAN/FBIOS;FBAV/400.0]`)).toBe("menu");
  });
  it("기본 브라우저는 화면 본체 그대로 · 인앱은 본체 대신 관문(본체를 받지 않는다)", () => {
    expect(gate(IPHONE)).toContain("data-owner-app"); expect(gate(ANDROID)).toContain("data-owner-app");
    for (const ua of [`${IPHONE} KAKAOTALK 10.0.0`, `${IPHONE} Instagram 300.0`, `${ANDROID} Instagram 300.0`]) {
      const html = gate(ua);
      expect(html).not.toContain("data-owner-app"); expect(html).toContain("브라우저에서 이어서 할게요");
    }
  });
  it("카카오톡: 「브라우저로 열기」(자동이 안 될 때) · 안드로이드: 「크롬으로 열기」 · 아이폰 인스타: 메뉴 그림 + 「외부 브라우저에서 열기」 + 링크 복사", () => {
    const kakao = gate(`${IPHONE} KAKAOTALK 10.0.0`);
    expect(kakao).toContain('data-gate-plan="auto"'); expect(kakao).toContain("브라우저로 열기");
    const android = gate(`${ANDROID} Instagram 300.0`);
    expect(android).toContain('data-gate-plan="intent"'); expect(android).toContain("크롬으로 열기"); expect(android).toContain("data-gate-copy");
    const insta = gate(`${IPHONE} Instagram 300.0`);
    expect(insta).toContain('data-gate-plan="menu"'); expect(insta).toContain('data-gate-pic="top"'); expect(insta).toContain("「외부 브라우저에서 열기」 누르기"); expect(insta).toContain("data-gate-copy");
    expect(insta).not.toContain("data-gate-open");
  });
  it("측정 하고 돌아오기(R6 21.14): 시작 주소의 ?next=(사이트 안 경로만)를 넘김 주소에 싣는다 — /me · 바깥 주소는 싣지 않는다", () => {
    expect(handoffNext("/mind", "?next=%2Freports%2Fr1")).toBe("/mind?next=%2Freports%2Fr1");
    expect(handoffNext("/mind", "?next=/products")).toBe("/mind?next=%2Fproducts");
    expect(handoffNext("/mind", "")).toBe("/mind");
    expect(handoffNext("/me", "?next=%2Freports%2Fr1")).toBe("/me");
    for (const q of ["?next=%2F%2Fevil.example", "?next=https://evil.example", "?next=%2F%5Cevil.example", "?next=/api/mirror/handoff"]) expect(handoffNext("/mind", q)).toBe("/mind");
  });
  it("MAIN-02: 넘김 주소 · 아이폰 메뉴용 지금 주소에 처음 유입(utm_*)만 붙인다 — 다른 쿼리는 옮기지 않는다", () => {
    const at = (q: string) => withUtm(new URL("https://gyeolreport.com/api/mirror/handoff?t=x"), q).toString();
    expect(at("utm_source=insta&utm_campaign=w1&utm_content=v2")).toBe("https://gyeolreport.com/api/mirror/handoff?t=x&utm_source=insta&utm_campaign=w1&utm_content=v2");
    expect(at("?h=abc&utm_source=kakao&next=%2Fx")).toBe("https://gyeolreport.com/api/mirror/handoff?t=x&utm_source=kakao");
    expect(at("")).toBe("https://gyeolreport.com/api/mirror/handoff?t=x");
    const gate = readFileSync("src/components/mirror/BrowserGate.tsx", "utf8");
    expect(gate).toContain("withUtm(new URL(`/api/mirror/handoff?t=${h}`, location.origin), location.search)");
    expect(gate).toMatch(/const utm = utmQuery\(\), target = withUtm\(/);
    expect(gate).toContain('const u = withUtm(new URL(location.href), utm); u.searchParams.set("h", t);');
  });
  it("기본 브라우저로 ?h=토큰(43자)을 들고 오면 본체를 그리지 않는다(넘김 주소로 보낸다) — 이상한 토큰은 무시", () => {
    expect(gate(IPHONE, `?h=${"a".repeat(43)}`)).not.toContain("data-owner-app");
    expect(gate(IPHONE, "?h=bad")).toContain("data-owner-app");
  });
});

describe("내 리포트(REDESIGN-01 21.8)", () => {
  it("설정의 「내 리포트」(#reports)는 가입 정보 칸 없이 바로 서재 · 결제 · 선물의 「가입 정보 입력하기」(/account → #library)는 지금처럼 가입 정보 칸", () => {
    expect(viewOf("#reports")).toBe("reports"); expect(viewOf("#library")).toBe("library"); expect(viewOf("#settings")).toBe("main");
    expect(contactFormOn("reports", "required")).toBe(false);
    expect(contactFormOn("library", "required")).toBe(true); expect(contactFormOn("library", "complete")).toBe(false);
  });
});

describe("로그인 전 흐름 화면(R9 24.1 · 24.2 · 24.5 · 24.7)", () => {
  const KAKAO = `${IPHONE} KAKAOTALK 10.0.0`, INSTA = `${IPHONE} Instagram 300.0`;
  const owner = (ua: string, guestFirst: boolean) => {
    vi.stubGlobal("location", { hostname: "gyeolreport.com", href: "https://gyeolreport.com/", search: "", pathname: "/", origin: "https://gyeolreport.com", replace: vi.fn() });
    vi.stubGlobal("navigator", { userAgent: ua });
    return renderToStaticMarkup(<OwnerGate next="/mind" guestFirst={guestFirst}><main data-owner-app /></OwnerGate>);
  };
  const read = (f: string) => readFileSync(f, "utf8");
  it("인앱(카톡 · 인스타)에서도 「/」 · 「/start」는 본체 그대로(예시 · 질문은 관문 없이) — 「/me」는 예전처럼 관문", () => {
    for (const ua of [KAKAO, INSTA]) { expect(owner(ua, true)).toContain("data-owner-app"); expect(owner(ua, false)).not.toContain("data-owner-app"); }
    expect(read("src/components/mirror/MirrorEntry.tsx")).toContain("<OwnerGate next={appPath} guestFirst>");
    expect(read("src/app/me/page.tsx")).not.toContain("guestFirst");
  });
  it("로그인할 때만 관문: 로그인 전 사람은 ?login=1로 넘기고 「돌아가기」가 있다 · 인앱 회원은 예전처럼 들어올 때 관문", () => {
    vi.stubGlobal("location", { hostname: "gyeolreport.com", href: "https://gyeolreport.com/", search: "", pathname: "/", origin: "https://gyeolreport.com", replace: vi.fn() });
    vi.stubGlobal("navigator", { userAgent: INSTA });
    const html = renderToStaticMarkup(<BrowserGate kind="instagram" ua={INSTA} plan="menu" next="/?login=1" onBack={() => undefined} />);
    expect(html).toContain("data-gate-back"); expect(html).toContain("돌아가기");
    expect(renderToStaticMarkup(<BrowserGate kind="instagram" ua={INSTA} plan="menu" next="/" />)).not.toContain("data-gate-back");
    const app = read("src/components/mirror/MirrorApp.tsx");
    expect(app).toContain("`${appPath}?login=1`");
    expect(app).toMatch(/inApp && r\.data\.account !== "guest"/);
  });
  it("질문 시작 화면 고지(덕짱 답 「친구와 같은 고지 + 7일 줄」): 약관 · 방침 링크 + 만 14세, 아래 작은 7일 줄은 처리방침으로", () => {
    const html = renderToStaticMarkup(<GuestStartNote />);
    expect(html.replace(/<[^>]+>/g, "")).toBe(`시작하면 이용약관과 개인정보처리방침에 동의하고, 만 14세 이상임을 확인한 것으로 봅니다.${GUEST_KEEP_LINE}`);
    expect(GUEST_KEEP_LINE).toBe("로그인 전에는 답이 7일 동안 임시로 보관돼요");
    expect(html).toMatch(/<a href="\/privacy"[^>]*data-guest-keep[^>]*>로그인 전에는 답이 7일 동안 임시로 보관돼요<\/a>/);
    expect(html).toContain('href="/terms"');
  });
  it("로그인 안내: 같은 말 한 줄(시트 · 기록 맨 위 카드) · 「로그인하기」 · 「나중에」, 로그인 전 공유 · 친구에게 묻기 · 기록 링크 · 계정 단추는 모두 이 안내로", () => {
    expect(LOGIN_ASK).toBe("공유하거나 친구 답을 받으려면 로그인이 필요해요");
    const sheet = renderToStaticMarkup(<LoginAsk onLogin={() => undefined} onClose={() => undefined} />);
    for (const m of [LOGIN_ASK, "data-login-ask-go", "로그인하기", "data-login-ask-later", "나중에", 'aria-modal="true"']) expect(sheet).toContain(m);
    const card = renderToStaticMarkup(<GuestLoginCard onLogin={() => undefined} />);
    expect(card).toContain(LOGIN_ASK); expect(card).toContain("data-guest-login-go");
    const app = read("src/components/mirror/MirrorApp.tsx");
    expect(app).toMatch(/Record source="guest-record"[^\n]*lead=\{<GuestLoginCard onLogin=\{goLogin\} \/>\}/);
    expect(app.match(/askLogin/g)!.length).toBeGreaterThanOrEqual(4);
  });
  it("가입 직후 공유 안내 → 닫으면 홈(기록) · 로그인 전 답을 붙이는 것은 「로그인하기」(또는 인터뷰 끝의 로그인)를 누른 뒤 1시간 안의 이 브라우저만", () => {
    const app = read("src/components/mirror/MirrorApp.tsx");
    expect(app).toContain('const CLAIM_KEY = "gyeol-mirror-claim", CLAIM_MS = 3_600_000;');
    expect(app).toMatch(/claimMark\.take\(\)\) \{ const c = await claim\(\)/);
    expect(app).toMatch(/\(boot\.ask \|\| claimed\) && p === "home"/);
    // MAIN-01 §3 끝: 로그인 전이면 로그인(인앱이면 관문), 로그인 상태면 홈 + 공유 카드.
    expect(app).toMatch(/if \(guest\) \{ funnel\("m_login_ask"\); claimMark\.set\(\); gateBack\.current = "home"; setPhase\(inApp \? "gate" : "login"\); return; \}\n\s+setPhase\("home"\); setSheet\(true\);/);
  });
  it("/mind 소개(MAIN-03 5 니다체): 제목 · 부제 · 근거 세 줄 · 문항 출처 고지 · 「인터뷰 시작」 · 위쪽 애시드 띠(표지 정지 그림, AI 표기 없음) — 예시 기록 화면은 없다", () => {
    const html = renderToStaticMarkup(<MindIntro answered={0} onStart={() => undefined} note={<GuestStartNote />} />);
    const text = html.replace(/<[^>]+>/g, "");
    for (const t of ["ANSWER ME!", "나에 대한 인터뷰", "성격 5요인", "성격 심리학에서 가장 널리 쓰는 틀로 성향을 봅니다.", "성인 애착", "가까운 사이에서 기대고 거리를 두는 방식을 봅니다.",
      "내가 본 나 × 친구가 본 나", "걱정처럼 속에서 일어나는 모습은 내가, 똑똑함처럼 평가가 걸린 모습은 친구가 더 정확하게 본다는 연구가 있습니다(Vazire, 2010).",
      "이 질문들은 위 연구의 개념을 바탕으로 결리포트가 새로 만든 문항입니다. 표준화된 심리검사나 진단이 아닙니다.", "인터뷰 시작"]) expect(text, t).toContain(t);
    expect(text).not.toMatch(/AI 생성|가상인물/);
    expect(MIND_INTRO.lines).toHaveLength(3);
    expect(html).toContain('src="/covers/answerme/static.jpg"'); expect(html).toContain("data-acid");
    expect(renderToStaticMarkup(<MindIntro answered={12} onStart={() => undefined} />)).toContain("이어서 하기");
    expect(read("src/components/mirror/MirrorApp.tsx")).not.toMatch(/ExampleRecord|"example"|m_example/);
    expect(read("src/lib/mirror/api.ts")).not.toMatch(/action === "example"/);
  });
  it("5문항 화면(MAIN-01 §3): 「성향: 사교」만(양쪽 설명 숨김) · 20칸 성향 바 · 문항 5개 · 도장 · 「진행할까요?」", () => {
    const cells = Object.fromEntries(FACETS.map((f, i) => [f.id, i < 3 ? "done" : i === 3 ? "now" : "todo"])) as Record<FacetId, TraitCell>;
    const qs = questionsOf("trust");
    const html = renderToStaticMarkup(<FacetPage facet="trust" qs={qs} seed="s1" answers={{ [qs[0].id]: 3 }} done={16} total={60} cells={cells} stamp busy={false} canBack canNext={false} onPick={() => undefined} onBack={() => undefined} onNext={() => undefined} />);
    const text = html.replace(/<[^>]+>/g, "");
    expect(text).toContain("성향: 신뢰");
    for (const hidden of ["확인하고 믿음", "일단 믿고 봄"]) expect(text, hidden).not.toContain(hidden);
    expect(html.match(/data-question="/g)).toHaveLength(5);
    expect(html.match(/data-cell="/g)).toHaveLength(20);
    expect(html.match(/data-state="done"/g)).toHaveLength(3);
    expect(html).toContain('data-stamp="trust"'); expect(html).toContain('data-answered="1"');
    expect(text).toContain("16 / 60");
    // MAIN-03 6: 60 뒤 안내 — 무엇이 열리는지 한 줄.
    expect(moreTitle("extra")).toBe("다음은 유머 · 맞춤 25문항이에요.");
    expect(moreTitle("hidden")).toBe("다음은 나만 아는 나 15문항이에요.");
    const more = renderToStaticMarkup(<MoreOffer part="extra" onYes={() => undefined} onLater={() => undefined} />);
    for (const m of ["data-more-yes", "data-more-later", "다음은 유머 · 맞춤 25문항이에요.", "답하면 친구에게도 이 25문항이 열려 결과를 더 볼 수 있어요."]) expect(more).toContain(m);
    expect(renderToStaticMarkup(<MoreOffer part="hidden" onYes={() => undefined} onLater={() => undefined} />)).toContain("친구에게는 열리지 않는, 나만 보는 결과예요.");
    const app = read("src/components/mirror/MirrorApp.tsx");
    expect(app).toContain('useEffect(() => (phase === "quiz" ? holdMetaCard() : undefined), [phase]);');
    expect(app).toMatch(/\[\[1, "m_q_first"\], \[30, "m_q_half"\]\]/);
    expect(app).toContain('if (guest) funnel("m_q_core");'); expect(app).toContain('if (part === "extra" && guest) funnel("m_q_all");');
  });
  it("친구 한 화면 5문항(MAIN-03 8 — 주인 화면과 같은 꼴): 친구 문장(주인 이름) · 「5 / 20」 진행 막대 · 성향 이름 · 성향 바 없음 · 첫 묶음 뒤 단어 한 번 · 「20개 더 답하기」", () => {
    const qs = [0, 5, 10, 15, 20].map(i => CORE_QUESTIONS[i]);
    const sentences = new Map(qs.map(q => [q.id, friendSentence(q, "민지")!]));
    const html = renderToStaticMarkup(<FriendPage qs={qs} sentences={sentences} seed="friend:minji:1" answers={{ [qs[0].id]: 2 }} done={5} total={20} head="민지에 대한 질문" busy={false} canBack canNext={false} onPick={() => undefined} onBack={() => undefined} onNext={() => undefined} />);
    const text = html.replace(/<[^>]+>/g, "");
    expect(html.match(/data-question="/g)).toHaveLength(5);
    expect(html.match(/role="radio"/g)).toHaveLength(20);
    expect(text).toContain("5 / 20"); expect(text).toContain("민지에 대한 질문");
    for (const q of qs) expect(text).toContain(sentences.get(q.id)!.situation);
    expect(text).toContain("민지");
    expect(html).not.toContain("data-cell="); expect(text).not.toContain("성향:"); expect(html).not.toContain("data-stamp");
    expect(html).toContain('data-answered="1"'); expect(html).toContain('aria-label="앞 화면"');
    const app = read("src/components/mirror/friend/FriendApp.tsx");
    expect(app).toContain("const PER_PAGE = 5");
    expect(app).toMatch(/<FriendPage key=\{`page:\$\{pi\}`\}/);
    expect(app).not.toMatch(/QuizScreen|\/ 17\b/);
    // 단어 3개는 첫 묶음 끝에 한 번(이미 골랐으면 건너뜀) — 묶음을 보낸 뒤 단어가 없으면 단어 화면.
    expect(app).toContain('if (!session?.words) setPhase("words"); else if (session.canMore && !stopping.current) setPhase("result"); else land();');
    expect(app).toContain("const more = mine?.next ? `${mine.next}개 더 답하기` : \"더 답하기\";");
    expect(app).toContain('webEvent("mirror_friend_round", { round: String(r.data.session?.stage ?? 0) })');
    expect(read("src/components/mirror/screens.tsx")).not.toMatch(/export function QuizScreen/);
  });
  it("단어 별하늘(MAIN-03 11): 캔버스 별 · 리퀴드 글래스 낱말 · 싱크로율 숫자 — 서버 그림은 다 보이는 정지 상태, 움직임은 붙은 뒤 · 움직임 줄이기면 정지", () => {
    const html = renderToStaticMarkup(<WordSky agree={72} label="민지와 나의 싱크로율" seed="t" groups={[{ key: "friend", words: [{ label: "다정한" }, { label: "엉뚱한" }, { label: "든든한", count: 2 }] }]} />);
    const text = html.replace(/<[^>]+>/g, "");
    expect(html).toContain("data-word-sky"); expect(html).toContain("<canvas"); expect(html).not.toContain("data-motion");
    expect(html).toContain('data-agreement="72"'); expect(text).toContain("민지와 나의 싱크로율"); expect(text).toContain("72%");
    for (const w of ["다정한", "엉뚱한", "든든한×2"]) expect(text).toContain(w);
    const none = renderToStaticMarkup(<WordSky agree={null} label="싱크로율" seed="t" groups={[{ key: "hidden", title: "나만 고른 단어", words: [] }]} />);
    expect(none).not.toContain("data-agreement"); expect(none).toContain("나만 고른 단어"); expect(none).toContain("없음");
    const src = read("src/components/mirror/WordSky.tsx"), css = read("src/components/mirror/mirror.module.css");
    expect(src).not.toMatch(/from "three"|@react-three/); expect(src).toContain('getContext("2d")');
    expect(src).toMatch(/if \(!el \|\| reduced\(\)\) return;/); // 움직임 줄이기면 armed를 달지 않는다 → 처음부터 다 보임 · 별은 한 번만 그림
    expect(src).toMatch(/const loop = \(\) => \{ if \(!still && seen && !document\.hidden && !raf\)/);
    expect(css).toMatch(/backdrop-filter: blur\(12px\)/); expect(css).toMatch(/@keyframes skyRise \{ from \{ opacity: 0; transform: translateY\(44px\)/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^}]*\}\s*\.sky \.glass \{ animation: none; opacity: 1; \}/);
    // 쓰는 곳: 친구 결과 · 마지막 화면(친구가 고른 단어) · 주인 기록의 낱말 칸(세 칸을 별하늘 하나에)
    const app = read("src/components/mirror/friend/FriendApp.tsx"), rec = read("src/components/mirror/record/Record.tsx");
    expect(app.match(/<ResultScene name="(result|final)" agree=\{agree\} words=\{mine\?\.words\}/g)).toHaveLength(2);
    expect(app).toContain("<WordSky agree={agree} label={label} seed={seed}");
    expect(rec).toContain('<WordSky agree={h.agreement} label="싱크로율"');
    for (const k of ['{ key: "open", title: "같이 고른 단어", words: s.johari.open }', '{ key: "blind", title: "친구들만 고른 단어", words: s.johari.blind }', '{ key: "hidden", title: "나만 고른 단어", words: s.johari.hidden }']) expect(rec).toContain(k);
    expect(rec).not.toMatch(/JCell|resultNum/); expect(app).not.toMatch(/resultNum|resultLab/);
    // 결과 끝 작은 한 줄(margin-top:auto)과 여백을 나눠 글자 묶음이 화면 가운데에(위로 붙지 않게).
    expect(css).toContain(".friendRoot .resultScene > .resultBlock { margin-top: auto; }");
  });
  it("친구 첫 화면(MAIN-03 10): 표지 크게 · 세로 가운데 · 「약 2분 · 익명」 · 동의 줄은 작게(11px clickwrap 그대로)", () => {
    const app = read("src/components/mirror/friend/FriendApp.tsx"), css = read("src/components/mirror/mirror.module.css");
    expect(app).toContain("cx(s.scene, s.scroll, s.friendLanding)"); expect(app).toContain("className={s.coverBig}");
    expect(app).toContain('fetchPriority="high"'); expect(app).not.toContain("2분이면 끝나요");
    expect(css).toMatch(/\.friendLanding \.wrap \{ justify-content: center;/);
    expect(css).toMatch(/\.coverBig \{[^}]*height: min\(50svh, 440px\)/);
    expect(css).toMatch(/\.startNote \{ margin-top: 12px; \}/); // 글자 크기는 .clickwrap(11px) 그대로 — 13px 덮어쓰기 없음
    expect(css).toMatch(/\.clickwrap \{[^}]*font-size: 11px/);
  });
  it("공유 카드(MAIN-02): [표지 | 내 사진] — 표지 = ANSWER ME 정지 그림, 사진 = 「ANSWER ME!」 · 테이프 라벨 스티커, 하늘 · 은하 렌더 없음 · 첫 공유는 한 번만 센다", () => {
    const sheet = read("src/components/mirror/share/ShareSheet.tsx"), draw = read("src/components/mirror/share/drawCard.ts");
    expect(sheet).toContain('data-share-mode="cover"'); expect(sheet).toContain('data-share-mode="photo"'); expect(sheet).toContain('type="file"');
    expect(sheet).toContain('const COVER_SRC = "/covers/answerme/static.jpg";');
    expect(sheet).toMatch(/sticker: \{ font: archivo\.style\.fontFamily, label: p\.tag \}/);
    const code = (x: string) => x.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""); // 주석의 설명(은하를 뺐다)은 빼고 본다
    for (const gone of ["shot", "galaxy", "sky", "photoGalaxy", "paintStars"]) { expect(code(sheet), gone).not.toContain(gone); expect(code(draw), gone).not.toContain(gone); }
    expect(read("src/components/mirror/MirrorApp.tsx")).toContain("tag={tapeLabel(member.profile.name, attach)}");
    expect(read("src/components/mirror/MirrorApp.tsx")).toContain("tapeAttach(Math.round(scores.check), Math.round(scores.dist))"); // MAIN-03 7: 「사이」면 가까운 쪽 하나
    expect(sheet).toMatch(/const SHARE_FIRST_KEY = "gyeol-mirror-share-first-v1"/);
    expect(sheet).toMatch(/export function countFirstShare\(\)/);
  });
  it("기록을 열 때 기록 링크를 미리 받는다 · 은하(three · 하늘) 코드는 없다(MAIN-02)", () => {
    for (const gone of ["src/components/mirror/sky", "src/lib/mirror/render", "src/lib/mirror/galaxy.ts", "src/lib/mirror/ogSky.ts"]) expect(existsSync(gone), gone).toBe(false);
    expect(read("src/components/mirror/MirrorApp.tsx")).toMatch(/isHomeMember \|\| recordLink\.current/);
  });
});

// 시험 서버 로그인 화면(SPEC D8): 터널 주소에서는 카카오 · Google을 흐리게(누를 수 없음) 두고 시험 계정 안내를 위에. 그 밖의 주소는 그대로.
// + 주인 화면 인앱 관문(REDESIGN-01 21.4): 인앱이면 기본 브라우저로 넘기는 화면(카톡 자동 · 안드로이드 크롬 · 아이폰 메뉴 그림), ?h=면 넘김 주소로.
// + MEASURE-01 테스트 넷 화면: 소개 넷 · 성향 화면(그 테스트 성향 바) · 탭 막기 · 친구 한 화면 = 성향 하나 · 테스트별 단어 · 기록 표지 줄.
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * 화면 함수를 직접 부르는 시험(탭 막기 · 기록 화면)용 작은 훅 판: H.on일 때만 useRef · useState · useEffect를 칸(H.slots)에 담고 효과는 runEffects()로 돌린다.
 * 꺼져 있으면 React 그대로(서버 그림 renderToStaticMarkup) — 다른 시험은 바뀌지 않는다. DOM 없이 누르기 · 시간을 본다.
 */
const H = vi.hoisted(() => ({ on: false, i: 0, slots: [] as { v: unknown }[], due: [] as (() => void)[] }));
vi.mock("react", async original => {
  const R = await original<typeof import("react")>();
  // 꺼져 있을 때 부를 React 원래 훅(이름을 바꿔 둔다 — 이 판 자체는 화면 함수가 아니다).
  const real = { ref: R.useRef, state: R.useState, effect: R.useEffect };
  const slot = <T,>(init: () => T): { v: T } => { const k = H.i++; if (!H.slots[k]) H.slots[k] = { v: init() }; return H.slots[k] as { v: T }; };
  const useRef = (x: unknown) => (H.on ? slot(() => ({ current: x })).v : real.ref(x));
  const useState = (x: unknown) => {
    if (!H.on) return real.state(x);
    const s = slot(() => (typeof x === "function" ? (x as () => unknown)() : x));
    return [s.v, (n: unknown) => { s.v = typeof n === "function" ? (n as (p: unknown) => unknown)(s.v) : n; }];
  };
  const useEffect = (fn: () => void | (() => void), deps?: readonly unknown[]) => {
    if (!H.on) return real.effect(fn, deps);
    const s = slot<{ deps?: readonly unknown[]; stop?: void | (() => void) }>(() => ({}));
    const prev = s.v.deps;
    if (prev && deps && deps.length === prev.length && deps.every((d, j) => Object.is(d, prev[j]))) return;
    s.v.deps = deps;
    H.due.push(() => { if (typeof s.v.stop === "function") s.v.stop(); s.v.stop = fn(); });
  };
  return { ...R, useRef, useState, useEffect };
});
/** 컴포넌트 함수를 한 번 그린다(칸을 이어 쓴다 — 다시 부르면 다시 그리기). */
const draw = <Q,>(C: (p: Q) => ReactNode, props: Q): ReactNode => { H.on = true; H.i = 0; try { return C(props); } finally { H.on = false; } };
const runEffects = () => { for (const f of H.due.splice(0)) f(); };
const fresh = () => { H.slots = []; H.due = []; H.i = 0; };
type El = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
/** 그려진 요소 나무에서 조건에 맞는 요소(함수 컴포넌트는 펼치지 않는다). */
const find = (n: unknown, hit: (e: El & { type: { name?: string } }) => boolean, out: El[] = []): El[] => {
  if (Array.isArray(n)) { for (const x of n) find(x, hit, out); return out; }
  if (n && typeof n === "object" && "props" in n) { const e = n as El & { type: { name?: string } }; if (hit(e)) out.push(e); find(e.props.children, hit, out); }
  return out;
};

import { ACCENT, GUEST_KEEP_LINE, GuestStartNote, LOGIN_ASK, LoginAsk, LoginScreen, MIND_INTRO, MindIntro, FacetPage, FriendPage, TAP_GUARD_MS, TEST_INTRO, WordsScreen, type TraitCell } from "../../../src/components/mirror/screens";
import { friendSentence } from "../../../src/lib/mirror/text";
import { FACET_BY_ID, firstRoundSize, QUESTIONS, questionsOf, testOf, testQuestions, type FacetId, type TestId } from "../../../src/data/mirror/questions";
import { WORD_LIST, wordsOfTest } from "../../../src/data/mirror/names";
import { facetQuestions, wordOrder, type Level } from "../../../src/lib/mirror/measure";
import { asksFriends, buildResultSheet, HIDDEN_LOCKED, NEXT_TITLE, NOT_YET_LINE, pairLine, SYNC_LOCKED } from "../../../src/lib/mirror/report";
import type { RecordSheets } from "../../../src/lib/mirror/api";
import OwnerGate, { BrowserGate, handoffNext, withUtm } from "../../../src/components/mirror/BrowserGate";
import { AskList, GuestLoginCard, Record as RecordScreen, type RecordOwner } from "../../../src/components/mirror/record/Record";
import { Footer } from "../../../src/components/mirror/Footer";
import { Landing, ResultScene, Scene } from "../../../src/components/mirror/friend/FriendApp";
import { AnnualCard } from "../../../src/components/mirror/record/AnnualCard";
import { SUPPORT_CHAT_URL } from "../../../src/lib/legal/socialLinks";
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
/** 태그를 뗀 글(HTML 문자 참조는 되돌린다). */
const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
/** 성향 바 칸(MirrorApp과 같은 규칙): 그 테스트 성향 표 순서 — 앞 성향은 다 답함 · 지금 성향 · 뒤는 아직. */
const cellsOf = (t: TestId, now: FacetId): Partial<Record<FacetId, TraitCell>> => {
  const list = testOf(t).facets, at = list.indexOf(now);
  return Object.fromEntries(list.map((f, i) => [f, i < at ? "done" : i === at ? "now" : "todo"]));
};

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
  it("가입 직후 공유 안내 → 닫으면 홈(기록) · 로그인 전 답을 붙이는 것은 「로그인하기」(또는 인터뷰 끝의 로그인)를 누른 뒤 1시간 안의 이 브라우저만 · 끝의 로그인 안내는 처음 끝낸 테스트에서 한 번(MEASURE-01 · FREE-01 §3)", () => {
    const app = read("src/components/mirror/MirrorApp.tsx");
    expect(app).toContain('const CLAIM_KEY = "gyeol-mirror-claim", CLAIM_MS = 3_600_000;');
    expect(app).toMatch(/claimMark\.take\(\)\) \{ const c = await claim\(\)/);
    expect(app).toMatch(/\(boot\.ask \|\| claimed\) && p === "home"/);
    // MAIN-01 §3 끝 → MEASURE-01: 로그인 전이면 처음 끝낸 테스트에서만 로그인(인앱이면 관문) — 두 번째 테스트부터는 홈. 로그인 상태면 홈 + 공유 카드(④는 친구가 없어 기록만).
    expect(app).toMatch(/if \(guest\) \{\n\s+if \(first\.current\) \{ funnel\("m_login_ask"\); claimMark\.set\(\); gateBack\.current = "home"; setPhase\(inApp \? "gate" : "login"\); return; \}\n\s+setPhase\("home"\); return;\n\s+\}\n\s+setPhase\("home"\); if \(t !== 4\) setCard\(t\);/);
    expect(app).toContain("first.current = !doneOf(session).length;");
  });
  it("테스트 소개(MEASURE-01 4 · MAIN-03 5 니다체 · MAIN-05 [6]): ① ② ③ 제목 ANSWER ME! · 부제 「테스트 이름 · n문항」, ④ 제목 「나만 아는 나」 · 세 줄(맨 위 = 연구 바탕 + 진단 검사 아님 · 가운데 = 「N가지를 봅니다 — 성향」 · 셋째 = ① ② ③ 내가 본 나 × 친구가 본 나 · ④ 나만 답함) · 아래 고지 줄 없음 · 「인터뷰 시작」 · 위쪽 애시드 띠 — 예시 기록 화면은 없다", () => {
    const BOTH = "내가 본 나 × 친구가 본 나 — 속마음은 내가, 평가가 걸린 모습은 친구가 더 정확히 봅니다(Vazire, 2010). 혼자 해도 결과가 나오고, 친구가 답하면 더 또렷해집니다.";
    const LINES: Record<TestId, readonly [string, string, string]> = {
      1: ["성인 애착 · 갈등 방식 — 성인 애착(Brennan · Clark · Shaver, 1998) · 성격 5요인 · 갈등 방식(Rahim, 1983) 연구를 바탕으로 결리포트가 만든 문항입니다. 진단 검사는 아닙니다.",
        "7가지를 봅니다 — 감정 · 걱정 · 공감 · 신뢰 · 확인 · 거리 · 갈등", BOTH],
      2: ["성격 5요인 — 외향성 · 성실성 · 개방성(Costa & McCrae · Goldberg) 연구를 바탕으로 결리포트가 만든 문항입니다. 진단 검사는 아닙니다.",
        "6가지를 봅니다 — 사교 · 주도 · 계획 · 추진 · 상상 · 탐구", BOTH],
      3: ["유머 스타일 · 자기 감시 — 유머 스타일(Martin 외, 2003) · 자기 감시(Snyder, 1974) 연구를 바탕으로 결리포트가 만든 문항입니다. 진단 검사는 아닙니다.",
        "5가지를 봅니다 — 분위기 · 회복 · 풍자 · 자학 · 맞춤", BOTH],
      4: ["조절 초점 · 감각 처리 · 완벽주의 · 평가 불안 — Higgins(1997) · Aron & Aron(1997) · Hewitt & Flett(1991) · Neff(2003) · Leary(1983) 연구를 바탕으로 결리포트가 만든 문항입니다. 진단 검사는 아닙니다.",
        "5가지를 봅니다 — 얻기 · 지키기 · 섬세 · 기준 · 시선", "나만 답합니다 — 남이 보기 어려운 속마음이라 친구에게 묻지 않습니다. 결과도 나만 봅니다."],
    };
    const N: Record<TestId, number> = { 1: 56, 2: 48, 3: 25, 4: 25 };
    for (const t of [1, 2, 3, 4] as const) {
      const intro = TEST_INTRO[t], html = renderToStaticMarkup(<MindIntro test={t} answered={0} onStart={() => undefined} note={<GuestStartNote />} />), text = plain(html);
      expect(testQuestions(t)).toHaveLength(N[t]);
      expect(intro.title).toBe(t === 4 ? "나만 아는 나" : "ANSWER ME!");
      expect(intro.sub).toBe(t === 4 ? "친구에게 묻지 않는 인터뷰 · 25문항" : `${testOf(t).title} · ${N[t]}문항`);
      expect(intro.lines).toEqual(LINES[t]);
      // 가운데 줄의 성향 = 그 테스트 성향 표 순서 그대로(성향 바 · 결과지와 같다).
      expect(intro.lines[1]).toBe(`${testOf(t).facets.length}가지를 봅니다 — ${testOf(t).facets.map(f => FACET_BY_ID.get(f)!.name).join(" · ")}`);
      // 아래 따로 있던 고지 줄(맨 위 줄과 겹침)은 없다.
      expect("fine" in intro).toBe(false); expect(html).not.toContain("data-intro-fine"); expect(text).not.toContain("표준화된 심리검사");
      // 화면: 제목 · 부제 · 세 줄(앞말 굵게 + 뒷말) · 「인터뷰 시작」 · 동의 고지.
      expect(html).toContain(`data-test="${t}"`);
      for (const x of [intro.title, intro.sub, ...intro.lines.flatMap(l => l.split(" — ")), "인터뷰 시작", "만 14세 이상"]) expect(text, `${t} ${x}`).toContain(x);
      expect([...html.matchAll(/<li><b>([^<]+)<\/b>/g)].map(m => m[1])).toEqual(LINES[t].map(l => l.split(" — ")[0]));
      expect(html.match(/<li><b>/g)).toHaveLength(3);
      expect(text).not.toMatch(/AI 생성|가상인물/);
      // 위쪽 애시드 띠 = 그 테스트 표지 정지 그림(메인 표지 첫 장면).
      expect(html).toContain("data-acid");
      expect(html).toContain(`src="/covers/${({ 1: "answerme", 2: "leader", 3: "humor", 4: "solo" } as const)[t]}/static.jpg"`); // MAIN-05: 테스트마다 표지 정지 그림
    }
    expect(MIND_INTRO).toBe(TEST_INTRO[1]);
    expect(renderToStaticMarkup(<MindIntro test={3} answered={12} onStart={() => undefined} />)).toContain("이어서 하기");
    const app = read("src/components/mirror/MirrorApp.tsx");
    expect(app).toContain("<MindIntro key={test} test={test} answered={countOf(testQuestions(test), answers)}");
    expect(app).not.toMatch(/ExampleRecord|"example"|m_example/);
    expect(read("src/lib/mirror/api.ts")).not.toMatch(/action === "example"/);
  });
  it("성향 화면(MEASURE-01 3 · MAIN-01 §3): 「성향: 신뢰」만(양쪽 설명 숨김) · 성향 바 = 그 테스트 성향(① 7 · ② 6 · ③ ④ 5칸) · 그 성향 문항 전부(① ② 8 · ③ ④ 5) · 도장 · 「16 / 56」", () => {
    const qs = facetQuestions("trust", "s1");
    const html = renderToStaticMarkup(<FacetPage facet="trust" qs={qs} seed="s1" answers={{ [qs[0].id]: 3 }} done={16} total={testQuestions(1).length} cells={cellsOf(1, "trust")} stamp busy={false} canBack canNext={false} onPick={() => undefined} onBack={() => undefined} onNext={() => undefined} />);
    const text = html.replace(/<[^>]+>/g, "");
    expect(text).toContain("성향: 신뢰");
    for (const hidden of ["확인하고 믿음", "일단 믿고 봄"]) expect(text, hidden).not.toContain(hidden);
    expect(html.match(/data-question="/g)).toHaveLength(8);
    expect([...html.matchAll(/data-cell="([a-z]+)"/g)].map(m => m[1])).toEqual([...testOf(1).facets]); // ① 7칸 · 표 순서
    expect(html.match(/data-state="done"/g)).toHaveLength(3); expect(html.match(/data-state="now"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="성향 7개 중 3개 끝"'); expect(html).toContain("--cells:7");
    expect(html).toContain('data-stamp="trust"'); expect(html).toContain('data-answered="1"');
    expect(text).toContain("16 / 56");
    // 테스트마다: 첫 성향 화면 = 그 성향 문항 전부 · 그 테스트 성향 수만큼 칸.
    for (const t of [1, 2, 3, 4] as const) {
      const f = testOf(t).facets[0], page = renderToStaticMarkup(<FacetPage facet={f} qs={facetQuestions(f, "s1")} seed="s1" answers={{}} done={0} total={testQuestions(t).length} cells={cellsOf(t, f)} stamp={false} busy={false} canBack={false} canNext={false} onPick={() => undefined} onBack={() => undefined} onNext={() => undefined} />);
      expect(page.match(/data-question="/g), `${t}`).toHaveLength([8, 8, 5, 5][t - 1]);
      expect(page.match(/data-cell="/g), `${t}`).toHaveLength([7, 6, 5, 5][t - 1]);
      expect(plain(page)).toContain(`0 / ${[56, 48, 25, 25][t - 1]}`);
    }
    const app = read("src/components/mirror/MirrorApp.tsx");
    expect(app).toContain("const pagesOf = (t: TestId, seed: string): Page[] => testOf(t).facets.map(f => ({ facet: f, qs: facetQuestions(f, seed) }));");
    expect(app).toContain('return Object.fromEntries(pages.map(p => [p.facet, p.facet === now ? "now" : answeredAll(p.qs, answers) ? "done" : "todo"])) as Partial<Record<FacetId, TraitCell>>;');
    expect(app).toContain('useEffect(() => (phase === "quiz" ? holdMetaCard() : undefined), [phase]);');
    // 단계 수(MEASURE-01): 첫 답 · 첫 테스트 절반(30으로 두면 25문항 테스트를 먼저 한 사람은 절반이 안 찍힌다).
    expect(app).toContain('const qStep = (n: number, total: number): "m_q_first" | "m_q_half" | null => (n === 1 ? "m_q_first" : n === Math.ceil(total / 2) ? "m_q_half" : null);');
    expect(app).toContain("const qs = testQuestions(test), step = qStep(countOf(qs, next), qs.length); if (step) funnel(step);");
    // 단계 수(MEASURE-01): m_q_core = 로그인 전 처음 끝낸 테스트 · m_q_all = 테스트 넷을 다 끝냄.
    expect(app).toMatch(/if \(v\.account !== "guest"\) return;\n\s+if \(first\.current\) funnel\("m_q_core"\);\n\s+if \(TEST_IDS\.every\(t => \(v\.guest\?\.tests \?\? \[\]\)\.includes\(t\)\)\) funnel\("m_q_all"\);/);
    expect(read("src/components/mirror/screens.tsx")).not.toMatch(/export function (MoreOffer|IntroScreen)|moreTitle|MORE_PART/);
  });
  it("탭 막기(MEASURE-01 3 · FREE-01 §3): 화면이 처음 그려진 뒤 · 첫 문항이 바뀐 뒤(다음 성향 화면) 0.35초(TAP_GUARD_MS) 동안 누르기는 무시 — 0.35초부터 받고, 같은 화면에서 답이 바뀌어 다시 그려도 다시 막지 않는다", () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: ReturnType<typeof setTimeout>) => clearTimeout(t) });
    try {
      expect(TAP_GUARD_MS).toBe(350);
      const onPick = vi.fn(), noop = () => undefined;
      const page = (facet: FacetId, answers: Readonly<Record<string, Level>> = {}) => FacetPage({ facet, qs: facetQuestions(facet, "s1"), seed: "s1", answers, done: 0, total: 56, cells: cellsOf(1, facet), stamp: false, busy: false, canBack: false, canNext: false, onPick, onBack: noop, onNext: noop });
      // 성향 화면 안의 문항 몸통(FiveRows)을 그리고(효과까지) 동그라미 단추(문항마다 4개)를 돌려준다.
      const dotsOf = (tree: ReactNode) => {
        const rows = find(tree, e => typeof e.type === "function" && e.type.name === "FiveRows")[0];
        const out = draw(rows.type as (p: typeof rows.props) => ReactNode, rows.props); runEffects();
        return find(out, e => e.props.role === "radio").map(e => e.props.onClick as () => void);
      };
      fresh();
      const trust = facetQuestions("trust", "s1");
      let tap = dotsOf(page("trust"));
      expect(tap).toHaveLength(8 * 4);
      tap[0](); expect(onPick).not.toHaveBeenCalled();
      vi.advanceTimersByTime(TAP_GUARD_MS - 1); tap[1](); expect(onPick).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1); tap[2](); expect(onPick).toHaveBeenCalledTimes(1);
      expect(onPick.mock.calls[0][0].id).toBe(trust[0].id);
      // 같은 화면(첫 문항 그대로)에서 답이 바뀌어 다시 그림 → 막지 않는다.
      tap = dotsOf(page("trust", { [trust[0].id]: onPick.mock.calls[0][1] }));
      tap[4](); expect(onPick).toHaveBeenCalledTimes(2); expect(onPick.mock.calls[1][0].id).toBe(trust[1].id);
      // 다음 성향 화면(첫 문항이 바뀜) → 다시 0.35초 막는다(앞 화면의 두 번째 탭이 새 화면 첫 문항에 찍히지 않게).
      const check = facetQuestions("check", "s1");
      tap = dotsOf(page("check"));
      tap[0](); expect(onPick).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(TAP_GUARD_MS - 1); tap[3](); expect(onPick).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(1); tap[3](); expect(onPick).toHaveBeenCalledTimes(3); expect(onPick.mock.calls[2][0].id).toBe(check[0].id);
      // 너무 빠른 답을 무효로 만들지 않는다: 막는 틈이 지나면 연달아 눌러도 다 받는다.
      tap[4](); tap[8](); tap[12](); expect(onPick).toHaveBeenCalledTimes(6);
    } finally { vi.useRealTimers(); fresh(); }
  });
  it("친구 한 화면 = 성향 하나(MEASURE-01 6 — 주인 화면과 같은 꼴): 친구 문장(주인 이름) · 「1 / 24」 진행 · 머리 「민지에 대한 질문」 + 「성향: 사교」 한 번(문항마다 따로 없음) · 이번 묶음 성향 바(② 첫 묶음 3칸) · 도장 없음 · 첫 묶음 뒤 단어 한 번 · 「24개 더 답하기」", () => {
    const seed = "friend:minji:1", qs = facetQuestions("soc", seed);
    const sentences = new Map(qs.map(q => [q.id, friendSentence(q, "민지")!]));
    expect(testOf(2).rounds[0]).toBe(3); expect(firstRoundSize(2)).toBe(24); // ② 첫 묶음 = 3성향 24문항
    const cells: Partial<Record<FacetId, TraitCell>> = { soc: "now", lead: "todo", plan: "todo" };
    const html = renderToStaticMarkup(<FriendPage facet="soc" cells={cells} qs={qs} sentences={sentences} seed={seed} answers={{ [qs[0].id]: 2 }} done={1} total={24} head="민지에 대한 질문" busy={false} canBack canNext={false} onPick={() => undefined} onBack={() => undefined} onNext={() => undefined} />);
    const text = html.replace(/<[^>]+>/g, "");
    expect(html.match(/data-question="/g)).toHaveLength(8);
    expect(html.match(/role="radio"/g)).toHaveLength(32);
    expect(text).toContain("1 / 24"); expect(text).toContain("민지에 대한 질문");
    for (const q of qs) expect(text).toContain(sentences.get(q.id)!.situation);
    expect(text).toContain("민지");
    // 성향 바 = 이번 묶음 성향(친구에게 무엇을 묻는지 보여 준다 — FREE-01 §4). 도장은 주인 화면에만.
    expect([...html.matchAll(/data-cell="([a-z]+)"/g)].map(m => m[1])).toEqual(["soc", "lead", "plan"]);
    expect(html.match(/data-state="now"/g)).toHaveLength(1);
    expect(html).not.toContain("data-stamp");
    // 성향 이름은 머리에 한 번(문항마다 달던 「성향:」 줄은 없앴다 — 한 화면이 한 성향).
    expect([...html.matchAll(/data-facet-label="([a-z]+)"/g)].map(m => m[1])).toEqual(["soc"]);
    expect(html.match(/성향: <b>/g)).toHaveLength(1); expect(text).toContain(`성향: ${FACET_BY_ID.get("soc")!.name}`);
    expect(html.indexOf("data-quiz-head")).toBeLessThan(html.indexOf("data-facet-label")); // 「민지에 대한 질문」 아래
    const owner = renderToStaticMarkup(<FacetPage facet="trust" qs={questionsOf("trust")} seed="s1" answers={{}} done={0} total={56} cells={cellsOf(1, "trust")} stamp={false} busy={false} canBack={false} canNext={false} onPick={() => undefined} onBack={() => undefined} onNext={() => undefined} />);
    const cls = (h: string) => h.match(/<p class="([^"]+)" data-facet-label/)![1].split(" ")[0];
    expect(cls(html)).toBe(cls(owner)); // 같은 글자 꼴(크기 · 색)
    expect(owner.match(/data-facet-label/g)).toHaveLength(1);
    expect(html).toContain('data-answered="1"'); expect(html).toContain('aria-label="앞 화면"');
    const app = read("src/components/mirror/friend/FriendApp.tsx");
    expect(app).not.toContain("PER_PAGE");
    // 한 묶음을 성향마다 화면으로(서버가 성향 차례대로 낸다).
    expect(app).toContain("for (const q of list) { const last = out.at(-1); if (last && facetOf(last[0].id) === facetOf(q.id)) last.push(q); else out.push([q]); }");
    expect(app).toMatch(/<FriendPage key=\{`page:\$\{pi\}`\} facet=\{pageQs\[0\]\.facet\} cells=\{cells\}/);
    expect(app).not.toMatch(/QuizScreen|\/ 17\b/);
    // 단어 3개는 그 테스트 첫 묶음 끝에 한 번(그 테스트 단어를 이미 골랐으면 건너뜀) — 묶음을 보낸 뒤 그 테스트 단어가 없으면 단어 화면.
    expect(app).toContain('if (!session?.words?.length) setPhase("words"); else if (session.canMore && !stopping.current) setPhase("result"); else land();');
    expect(app).toContain("const more = mine?.next ? `${mine.next}개 더 답하기` : \"더 답하기\"");
    expect(app).toContain('webEvent("mirror_friend_round", { round: String(r.data.session?.stage ?? 0) })');
    expect(read("src/components/mirror/screens.tsx")).not.toMatch(/export function QuizScreen/);
  });
  it("단어 3개 화면(MEASURE-01 5): 그 테스트 묶음 단어만(① 16 · ② 16 · ③ 15 — 사람마다 섞은 순서) · 저장된 단어 배열에서 그 테스트 단어만 골라 둔다", () => {
    const saved = [26, 2, 5, 6, 11, 13, 0, 4, 9]; // 테스트마다 3개씩 이어 붙인 저장 꼴
    const words = (t: 1 | 2 | 3, initial?: number[] | null) => renderToStaticMarkup(<WordsScreen test={t} title="나를 잘 나타내는 말 3개를 골라 주세요" seed="s1" initial={initial} button="다음" busy={false} onSubmit={() => undefined} />);
    for (const t of [1, 2, 3] as const) {
      const html = words(t), shown = [...html.matchAll(/data-word="(\d+)"/g)].map(m => Number(m[1]));
      expect(shown, `${t}`).toHaveLength([16, 16, 15][t - 1]);
      expect([...shown].sort((a, b) => a - b)).toEqual(wordsOfTest(t));
      expect(shown).toEqual(wordOrder("s1", t));
      expect(html).toContain(`data-test="${t}"`);
      expect(html).toMatch(/data-word-count="true">0 \/ 3</);
      const picked = words(t, saved);
      expect(picked).toMatch(/data-word-count="true">3 \/ 3</);
      expect([...picked.matchAll(/aria-pressed="true"[^>]*data-word="(\d+)"/g)].map(m => Number(m[1])).sort((a, b) => a - b)).toEqual(saved.filter(w => wordsOfTest(t).includes(w)).sort((a, b) => a - b));
      expect(words(t, saved.filter(w => !wordsOfTest(t).includes(w)))).toMatch(/data-word-count="true">0 \/ 3</); // 다른 테스트 단어만 있으면 0
    }
    expect(new Set([1, 2, 3].flatMap(t => wordsOfTest(t as 1 | 2 | 3))).size).toBe(WORD_LIST.length); // 묶음끼리 겹치지 않고 47개를 다 쓴다
  });
  it("기록 한 장(MAIN-05.1 [2]): 테스트별 보기 · 표지 넷 줄 · 맨 위 큰 답 줄 없음 — 숫자 칸 → 요약 → 성향(① ② ③ ④ 묶음) → MBTI → 지도 → 단어 → 큰 단추 → 2027 배너 · 안 한 테스트 자리에 NOT_YET_LINE + 「하러 가기」 · 주인 넷 다 · ①만 · ③만 · ④만 · ① ② ③", () => {
    const self = new Map(QUESTIONS.map(q => [q.id, { questionId: q.id, version: q.version, level: (q.no % 4) as Level }]));
    const words: Record<TestId, number[]> = { 1: [26, 2, 5], 2: [6, 11, 13], 3: [0, 4, 9], 4: [] };
    // 서버처럼 끝낸 테스트 답만 넘긴다(compareSelf).
    const mine = (done: TestId[]) => new Map([...self].filter(([id]) => done.some(t => testQuestions(t).some(q => q.id === id))));
    const sheet = (done: TestId[]) => buildResultSheet({ seed: "u", name: "민지", date: "2026-12-12T00:00:00Z", mbti: "INFP", self: mine(done), selfWords: done.flatMap(t => words[t]), sessions: [], tests: done });
    const OWNER: RecordOwner = { ask: () => undefined, askTest: () => undefined, start: () => undefined };
    // 기록 화면(Record)은 열 때 서버에서 받는다 — 받은 값 칸(useState 첫 칸)을 채워 그린다(불러오기 효과는 돌리지 않는다).
    const record = (data: RecordSheets | null) => {
      fresh(); H.slots[0] = { v: data };
      const out = draw(RecordScreen, { owner: OWNER, action: data && asksFriends(data.sheet) ? <button type="button" data-ask>친구에게 물어보기</button> : null }); H.due = [];
      return renderToStaticMarkup(<>{out}</>);
    };
    const groups = (html: string) => [...html.matchAll(/data-test-group="(\d)"[^>]*data-done="(\d)"/g)].map(m => [Number(m[1]), Number(m[2])]);
    const starts = (html: string) => [...html.matchAll(/data-start-test="(\d)"/g)].map(m => Number(m[1]));
    const order = (html: string, keys: string[]) => { const at = keys.map(k => html.indexOf(k)); expect(at.every(x => x >= 0), keys.filter((_, i) => at[i] < 0).join()).toBe(true); expect([...at].sort((a, b) => a - b)).toEqual(at); };
    for (const gone of ["data-record-covers", "data-sheet-scope", "data-cover-test", "data-record-test", "data-record-answer-line", "data-mirror-footer", "data-pair-go"]) {
      for (const done of [[1], [1, 2, 3, 4]] as TestId[][]) expect(record({ sheet: sheet(done) }), gone).not.toContain(gone);
    }
    // 넷 다: 하러 가기 · pairLine 없음 · MBTI · 지도 둘 · 성향 23개.
    const all = record({ sheet: sheet([1, 2, 3, 4]) });
    expect(groups(all)).toEqual([[1, 1], [2, 1], [3, 1], [4, 1]]); expect(starts(all)).toEqual([]);
    expect(all.match(/data-indicator="/g)).toHaveLength(23); expect(all).toContain("23개 지표");
    expect(all).not.toContain("data-pair-line");
    // MAIN-05.2 [6]: 결 이름은 요약 맨 위(대표 결 칩 · 유형 · 고른 말보다 먼저), 크게.
    order(all, ["data-sheet-summary", "data-sheet-names", "내가 본 나</p>", "data-name-self", "data-name-line=\"self\"", ">대표 결<"]);
    order(all, ["data-sheet-head", 'data-num="agreement"', "data-sheet-summary", "data-name-self", 'data-test-group="1"', 'data-test-group="2"', 'data-test-group="3"', "data-humor", 'data-test-group="4"', "data-sheet-mbti", 'data-map="가까운 관계"', 'data-map="나만 아는 나"', 'data-ask="true"', "data-rec-annual"]); // 단어 칸(친구 답이 있을 때)은 지도 다음 — report.test 순서 시험
    // 묶음 머리 = 테스트 이름, 묶음 색 = 그 테스트 색.
    for (const t of [1, 2, 3, 4] as const) expect(all).toMatch(new RegExp(`style="--accent:${ACCENT[t]}"[^>]*data-test-group="${t}"`));
    // ①만: ② ③ = NOT_YET_LINE + 하러 가기(/mind?test=N) · ④ = HIDDEN_LOCKED + 하러 가기 · pairLine(②) · MBTI 없음 · ① 지도 + 나만 아는 나 잠김.
    const one = record({ sheet: sheet([1]) });
    expect(groups(one)).toEqual([[1, 1], [2, 0], [3, 0], [4, 0]]); expect(starts(one)).toEqual([2, 3, 4]);
    for (const t of [2, 3]) expect(one).toContain(`data-not-yet-test="${t}">${NOT_YET_LINE} <a class`);
    expect(one).toContain(`data-not-yet-test="4">${HIDDEN_LOCKED} <a class`);
    for (const t of [2, 3, 4]) expect(one).toMatch(new RegExp(`href="/mind\\?test=${t}"[^>]*data-start-test="${t}">하러 가기<`));
    expect(one).toContain(`data-pair-line="true">${pairLine([1])}<`); expect(pairLine([1])).toBe(`「${testOf(2).title}」까지 하면 결 이름 · MBTI 비교가 열려요`);
    order(one, ["data-sheet-summary", "data-sheet-names", "data-pair-line", ">대표 결<"]); // 결 이름 자리(요약 맨 위)에 pairLine
    expect(one).not.toContain("data-sheet-mbti"); expect(one).not.toContain("data-name-self");
    expect(one).toContain('data-map="가까운 관계"'); expect(one).toContain('data-map="나만 아는 나"');
    expect(one.match(/data-indicator="/g)).toHaveLength(7); expect(one).toContain("7개 지표");
    // 중간 유도: 잠긴 곳의 기존 안내 줄 끝 「물어보기」 — 숫자 칸(싱크로율) · ① 묶음 끝.
    expect(one).toContain(`${SYNC_LOCKED} <button type="button" class`); expect(one).toMatch(/data-ask-link="agreement"/);
    expect(one).toContain(`data-group-locked="1">${NEXT_TITLE} <button`); expect(one).toMatch(/data-ask-link="test-1">물어보기</);
    // ③만: pairLine(① · ② 둘 다) · 유머는 ③ 묶음 안 · 가까운 관계 지도 없음.
    const three = record({ sheet: sheet([3]) });
    expect(groups(three)).toEqual([[1, 0], [2, 0], [3, 1], [4, 0]]); expect(starts(three)).toEqual([1, 2, 4]);
    expect(three).toContain(`data-pair-line="true">「${testOf(1).title}」 · 「${testOf(2).title}」까지 하면`);
    expect(three.indexOf("data-humor")).toBeGreaterThan(three.indexOf('data-test-group="3"')); expect(three.indexOf("data-humor")).toBeLessThan(three.indexOf('data-test-group="4"'));
    expect(three).not.toContain('data-map="가까운 관계"'); expect(three).not.toContain("data-sheet-mbti");
    // ① ② ③: MBTI(친구 칸 잠김 줄 끝 물어보기) · ④만 하러 가기.
    const t123 = record({ sheet: sheet([1, 2, 3]) });
    expect(starts(t123)).toEqual([4]); expect(t123).toContain("data-sheet-mbti"); expect(t123).not.toContain("data-pair-line");
    expect(t123).toContain(`data-mbti-locked="true">${NEXT_TITLE} <button`); expect(t123).toMatch(/data-ask-link="mbti"/);
    // ④만: 숫자 칸 · 물어보기(큰 단추 · 중간 유도) · 요약 칩 없음 · 머리 한 줄 · MBTI 칸 숨김 · 나만 아는 나 지도.
    const four = record({ sheet: sheet([4]) });
    expect(four).not.toContain("data-num="); expect(four).toContain("내 답 25문항 · 친구에게 묻지 않는 테스트");
    for (const gone of ["data-ask", 'data-ask="true"', "data-sheet-mbti", "data-sheet-next", "data-sheet-johari", "data-group-locked", 'data-map="가까운 관계"', ">대표 결<"]) expect(four, gone).not.toContain(gone);
    expect(four).toContain('data-map="나만 아는 나"'); expect(starts(four)).toEqual([1, 2, 3]);
    expect(four).toContain(`data-pair-line="true">${pairLine([4])}<`);
    // 친구 값이 다 열리면 중간 유도는 사라진다(안내 줄째로).
    const s123 = sheet([1, 2, 3]);
    const open = { ...s123, head: { ...s123.head, agreement: 70, friends: 3, answers: 129 }, indicators: s123.indicators.map(x => ({ ...x, others: 50 })), mbti: { ...s123.mbti, friendsOpen: true } };
    const opened = record({ sheet: open });
    for (const gone of ["data-ask-link", "data-group-locked", "data-mbti-locked"]) expect(opened, gone).not.toContain(gone);
    expect(record(null)).toContain("data-record-empty");
    // 테스트별 기록 보기 코드 · 고정 물어보기 · 기록 끝 푸터 · 성향 겹친 두 줄은 없다.
    const rec = read("src/components/mirror/record/Record.tsx"), css = read("src/components/mirror/record/record.module.css"), mcss = read("src/components/mirror/mirror.module.css"), app = read("src/components/mirror/MirrorApp.tsx");
    for (const gone of ["RecordCovers", "recordTest", "scope", "coverAnswer", "PAIR_LINE", "<Footer"]) expect(rec, gone).not.toContain(gone);
    for (const gone of ["homeAsk", "otherTests", "pickCover", "viewing"]) { expect(mcss + app, gone).not.toContain(gone); }
    expect(css).not.toMatch(/\.ind \{[^}]*border-bottom/); expect(css).toContain(".ind + .ind { border-top: 1px solid var(--line); }");
    expect(app).toContain("<Record owner={owner} action={askBtn} />");
  });
  it("친구에게 물어보기(MAIN-05.1 [3]): 끝낸 ① ② ③ 하나면 바로 그 카드 · 둘 이상이면 목록(작은 표지 + 이름 · ④ 없음 · 제목 문구 없이 닫기) · 로그인 전이면 LOGIN_ASK 먼저", () => {
    const list = renderToStaticMarkup(<AskList tests={[1, 3]} onPick={() => undefined} onClose={() => undefined} />);
    expect([...list.matchAll(/data-ask-test="(\d)"/g)].map(m => Number(m[1]))).toEqual([1, 3]);
    for (const t of [1, 3] as const) { expect(list).toContain(`<small>${testOf(t).title}</small>`); expect(list).toMatch(new RegExp(`style="--accent:${ACCENT[t]}"[^>]*data-ask-test="${t}"`)); }
    expect(list).toContain('src="/covers/answerme/static.jpg"'); expect(list).not.toContain(testOf(4).title);
    expect(plain(list)).toBe(`${testOf(1).title}${testOf(3).title}닫기`); // 제목 · 안내 문장 없음
    expect(list).toContain("data-ask-list-close");
    // MAIN-05.2 [3]: 표지를 작게 한 줄로 나란히(셋이면 셋, 둘이면 둘) — 감싸 내리지 않는 줄 · 칸 96px · 표지 전체 비율.
    const mcss = read("src/components/mirror/mirror.module.css");
    expect(mcss).toContain(".askTiles { display: flex; justify-content: center; gap: 12px; }"); expect(mcss).toContain(".askTiles .coverTile { flex: 0 1 96px; }");
    expect(mcss).toMatch(/\.coverTile > picture \{[^}]*aspect-ratio: 880 \/ 1300;/);
    expect(renderToStaticMarkup(<AskList tests={[1, 2, 3]} onPick={() => undefined} onClose={() => undefined} />).match(/data-ask-test=/g)).toHaveLength(3);
    const app = read("src/components/mirror/MirrorApp.tsx");
    expect(app).toContain("if (asked.length === 1) setCard(asked[0]); else if (asked.length > 1) setList(true);");
    expect(app).toContain("ask: member ? () => openAsk(done) : askLogin,");
    expect(app).toContain("askTest: member ? t => setCard(t) : askLogin,");
    expect(app).toContain("<ShareSheet handle={handle} name={member.profile.name} test={card}");
    // ④만 끝낸 주인: 큰 단추 · 머리 공유 아이콘 · 기록 링크 미리 받기 없음.
    expect(app).toContain("const askBtn = asks ? <button");
    expect(app).toContain("const shareAction = !asks ? null");
    expect(app).toContain("const asks = done.some(t => t !== 4);");
  });
  it("단어 3개(MAIN-04 1 — MAIN-03 별하늘을 d3514c41 모습 · 동작으로 되돌림): 친구 결과 · 마지막 = 싱크로율 글 + 큰 숫자, 기록 낱말 칸 = 칸 셋 · 별하늘 코드 없음", () => {
    const app = read("src/components/mirror/friend/FriendApp.tsx"), rec = read("src/components/mirror/record/Record.tsx"), css = read("src/components/mirror/mirror.module.css");
    expect(existsSync("src/components/mirror/WordSky.tsx")).toBe(false);
    for (const [f, x] of [["FriendApp", app], ["Record", rec], ["mirror.module.css", css], ["record.module.css", read("src/components/mirror/record/record.module.css")]] as const) expect(x, f).not.toMatch(/WordSky|skyRise|\.glass|data-word-sky|backdrop-filter: blur\(12px\) saturate/);
    expect(app.match(/<ResultScene name="(result|final)" agree=\{agree\} label=/g)).toHaveLength(2);
    expect(app).toContain("<p className={s.resultLab}>{label}</p>");
    expect(app).toContain("<p className={s.resultNum} data-agreement={agree}>{agree}<small>%</small></p>");
    expect(css).toMatch(/\.resultNum \{ margin: 0; font-size: 64px;/);
    for (const k of ['<JCell title="같이 고른 단어" list={s.johari.open} />', '<JCell title="친구들만 고른 단어" list={s.johari.blind} cap={JOHARI_CAP} />', '<JCell title="나만 고른 단어" list={s.johari.hidden} />']) expect(rec).toContain(k);
    // MAIN-05.1 [4]: 글자 묶음은 남는 높이 가운데(margin-block:auto) — 배너 · 푸터는 바닥에 붙는다(고정 X).
    expect(css).toContain(".bottomed > .bottomedBody { margin-block: auto; }");
    expect(css).not.toContain(".friendRoot .resultScene > .resultBlock { margin-top: auto; }");
  });
  it("친구 첫 화면(MAIN-03 10): 표지 크게 · 세로 가운데 · 「약 2분 · 익명」 · 동의 줄은 작게(11px clickwrap 그대로)", () => {
    const app = read("src/components/mirror/friend/FriendApp.tsx"), css = read("src/components/mirror/mirror.module.css");
    expect(app).toContain("cx(s.scene, s.scroll, s.friendLanding)"); expect(app).toContain("className={s.coverBig}");
    expect(app).toContain('fetchPriority="high"'); expect(app).not.toContain("2분이면 끝나요");
    expect(css).toMatch(/\.friendLanding \.wrap \{ justify-content: center;/);
    expect(css).toMatch(/\.coverBig \{[^}]*height: min\(50svh, 440px\)/);
    // MAIN-05.2 [2]: 표지 아래 형광 테스트 이름 줄은 없고, 표지에 메인 벽과 같은 테이프(그 테스트 질문 · 오른쪽 4% · 위 60% · 5도 · 900 16px).
    expect(app).not.toMatch(/friendTest|data-friend-test-title/); expect(css).not.toContain(".friendTest");
    expect(app).toContain("<span className={s.coverTag} data-friend-tape>{tape}</span>");
    const main = read("src/components/main/main.module.css"), rule = (c: string, sel: string) => c.match(new RegExp(`^\\${sel} \\{([^}]*)\\}`, "m"))![1].replace(/z-index: \d+; /, "");
    expect(rule(css, ".coverTag")).toBe(rule(main, ".tag"));
    for (const t of [1, 2, 3] as const) expect(renderToStaticMarkup(<Landing title="민지는 어떤 사람일까?" test={t}>{null}</Landing>)).toContain(`data-friend-tape="true">${testOf(t).title}</span>`);
    // MAIN-06 [2] · [3]: 테이프 = 그 테스트의 한 줄(비면 질문) · 검사를 통과한 사진이 오면 표지 대신 사진(서버는 통과한 사진만 준다). 제목은 늘 「○○은 어떤 사람일까?」.
    const lined = renderToStaticMarkup(<Landing title="민지는 어떤 사람일까?" test={2} card={{ line: "나 리더 맞지?", photo: null }}>{null}</Landing>);
    expect(lined).toContain('data-friend-tape="true">나 리더 맞지?</span>'); expect(lined).toContain('data-friend-cover="cover"'); expect(lined).toContain("/covers/leader/static.jpg");
    const photo = renderToStaticMarkup(<Landing title="민지는 어떤 사람일까?" test={1} card={{ line: null, photo: { url: "https://storage.test/sign/a.jpg?token=t", crop: { x: 0.5, y: 0.5, zoom: 1 } } }}>{null}</Landing>);
    expect(photo).toContain('data-friend-cover="photo"'); expect(photo).toContain("data-friend-photo"); expect(photo).not.toContain("/covers/answerme/static.jpg");
    expect(photo).toContain('data-friend-tape="true">나 회피형이야?</span>');
    expect(app).toContain('const ask = t("{이름:은는} 어떤 사람일까?");'); expect(app).not.toContain("data.line");
    expect(read("src/lib/mirror/landing.ts")).toContain('r.mode === "photo" && r.check === "pass" && r.photoPath');
    expect(css).toMatch(/\.startNote \{ margin-top: 12px; \}/); // 글자 크기는 .clickwrap(11px) 그대로 — 13px 덮어쓰기 없음
    expect(css).toMatch(/\.clickwrap \{[^}]*font-size: 11px/);
  });
  it("공유 카드(MAIN-02 · MAIN-05.2): [표지 | 내 사진] — 표지 = 그 테스트 정지 그림, 사진 = 「ANSWER ME!」(그 테스트 색) · 테이프 라벨(그 테스트 질문) 스티커, 하늘 · 은하 렌더 없음 · 첫 공유는 한 번만 센다", () => {
    const sheet = read("src/components/mirror/share/ShareSheet.tsx"), draw = read("src/components/mirror/share/drawCard.ts");
    expect(sheet).toContain('data-share-mode="cover"'); expect(sheet).toContain('data-share-mode="photo"'); expect(sheet).toContain('type="file"');
    expect(sheet).toContain('export const coverSrc = (t: 1 | 2 | 3) => t === 2 ? "/covers/leader/card.jpg" : `/covers/${COVER_DIR[t]}/static.jpg`;');
    expect(sheet).toMatch(/sticker: \{ font: archivo\.style\.fontFamily, label, color: ACCENT\[t\] \}/);
    // 「내 사진」 탭은 서버가 쓸 수 있다고 할 때만(저장소 · 검사 키가 없으면 숨김).
    expect(sheet).toContain("const photoTab = !!view?.photo;"); expect(sheet).toMatch(/\{photoTab \? <div className=\{s\.pill\} role="tablist"/);
    const code = (x: string) => x.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""); // 주석의 설명(은하를 뺐다)은 빼고 본다
    for (const gone of ["shot", "galaxy", "sky", "photoGalaxy", "paintStars"]) { expect(code(sheet), gone).not.toContain(gone); expect(code(draw), gone).not.toContain(gone); }
    expect(read("src/components/mirror/MirrorApp.tsx")).toContain("<ShareSheet handle={handle} name={member.profile.name} test={card} share="); // 테이프는 시트가 그 테스트 질문으로(결과 이름 규칙 없음)
    expect(sheet).toMatch(/const SHARE_FIRST_KEY = "gyeol-mirror-share-first-v1"/);
    expect(sheet).toMatch(/export function countFirstShare\(\)/);
  });
  it("기록을 열 때 기록 링크를 미리 받는다 · 은하(three · 하늘) 코드는 없다(MAIN-02)", () => {
    for (const gone of ["src/components/mirror/sky", "src/lib/mirror/render", "src/lib/mirror/galaxy.ts", "src/lib/mirror/ogSky.ts"]) expect(existsSync(gone), gone).toBe(false);
    expect(read("src/components/mirror/MirrorApp.tsx")).toMatch(/isHomeMember \|\| recordLink\.current/);
  });
});

describe("MAIN-05 [5] 작은 푸터 · 2027 카드(친구 끝 화면)", () => {
  const read = (f: string) => readFileSync(f, "utf8");
  const links = (html: string) => [...html.matchAll(/<a href="([^"]+)"[^>]*>(?:<b>)?([^<]+)</g)].map(m => [m[2], m[1]]);
  const MINI = [["이용약관", "/terms"], ["개인정보처리방침", "/privacy"], ["사업자정보", "/business"], ["문의", SUPPORT_CHAT_URL]];
  it("작은 푸터(mini) = 4개 「이용약관 · 개인정보처리방침 · 사업자정보 · 문의(카카오톡 채팅)」 — 설정 푸터(links)와 같은 차례", () => {
    const mini = renderToStaticMarkup(<Footer kind="mini" />), full = renderToStaticMarkup(<Footer kind="links" />);
    expect(links(mini)).toEqual(MINI);
    expect(plain(mini)).toBe("이용약관 · 개인정보처리방침 · 사업자정보 · 문의");
    expect(links(full).slice(0, 4)).toEqual([...MINI.slice(0, 3), ["문의하기", SUPPORT_CHAT_URL]]);
  });
  it("푸터는 메인 · 친구 첫 화면(다시 온 화면) · 친구 결과 · 친구 마지막에만(MAIN-05.1 [4]) — 기록 · 로그인 · 소개 · 질문 · 단어 · 관계 · 상태 화면에는 없다", () => {
    vi.stubGlobal("location", { hostname: "gyeolreport.com", href: "https://gyeolreport.com/mind", search: "", pathname: "/mind" });
    vi.stubGlobal("navigator", { userAgent: IPHONE });
    const login = renderToStaticMarkup(<LoginScreen next="/mind" />);
    expect(login).toContain('data-mirror-screen="login"'); expect(login).not.toContain("data-mirror-footer"); expect(login).not.toContain('href="/terms"');
    expect(read("src/components/mirror/screens.tsx")).not.toMatch(/<Footer|import \{ Footer \}/); // 소개 · 질문 · 단어 · 로그인 · 가입 화면 모두
    for (const name of ["landing", "again"]) {
      const html = renderToStaticMarkup(<Landing title="민지는 어떤 사람일까?" name={name} test={1}><button type="button">시작하기</button></Landing>);
      expect(html.match(/data-mirror-footer="mini"/g), name).toHaveLength(1);
      expect(html.indexOf("data-mirror-footer")).toBeGreaterThan(html.indexOf("시작하기")); // 맨 아래
      expect(html).not.toContain("data-rec-annual"); // 첫 화면에는 카드 없음
    }
    for (const name of ["close", "owner", "gone", "wait", "off"]) expect(renderToStaticMarkup(<Scene name={name} banner={name === "wait" || name === "off"}><p>줄</p></Scene>), name).not.toContain("data-mirror-footer");
    const app = read("src/components/mirror/friend/FriendApp.tsx");
    expect(app.match(/<Footer kind="mini" \/>/g)).toHaveLength(2); // Landing · ResultScene 각 한 번
    expect(read("src/components/mirror/record/Record.tsx")).not.toMatch(/<Footer|import \{ Footer \}/); // 기록 끝 푸터 없앰(MAIN-05.1 [2])
  });
  it("2027 카드 = 기록과 같은 카드(AnnualCard): 친구 결과 · 마지막(큰 단추 아래 · 푸터 위) · 기다림 · 답 받기 꺼짐 · 잠시 후(막다른 화면) — 친구 화면은 퍼널 m_friend_annual로 센다(MAIN-05.1 [6])", () => {
    for (const name of ["result", "final"]) {
      const html = renderToStaticMarkup(<ResultScene name={name} agree={72} label="민지와 나의 싱크로율" lead={name === "final" ? "고마워요" : undefined}><a href="/mind" data-measure-me>나도 해 보기</a></ResultScene>);
      expect(html.match(/data-rec-annual="true"/g), name).toHaveLength(1);
      expect(html).toContain('data-annual-step="m_friend_annual"');
      const card = html.indexOf("data-rec-annual"), cta = html.indexOf("나도 해 보기"), foot = html.indexOf("data-mirror-footer");
      expect(cta).toBeLessThan(card); expect(card).toBeLessThan(foot);
      expect(html).toMatch(/<section class="[^"]*scene[^"]*scroll[^"]*"/); // 390 × 짧은 화면: 잘리지 않고 장면 안에서 스크롤
    }
    for (const name of ["wait", "off", "gone"]) {
      const html = renderToStaticMarkup(<Scene name={name} banner><p>아직 답할 질문이 없어요</p></Scene>);
      expect(html.match(/data-rec-annual="true"/g), name).toHaveLength(1);
      expect(html.indexOf("data-rec-annual")).toBeGreaterThan(html.indexOf("아직 답할 질문이 없어요"));
      expect(html).toContain('data-annual-step="m_friend_annual"');
    }
    for (const name of ["close", "owner"]) expect(renderToStaticMarkup(<Scene name={name}><p>줄</p></Scene>), name).not.toContain("data-rec-annual");
    const app = read("src/components/mirror/friend/FriendApp.tsx");
    expect(app.match(/<AnnualCard step="m_friend_annual" \/>/g)).toHaveLength(2); // ResultScene(결과 · 마지막) · Scene banner(기다림 · 꺼짐 · 잠시 후)
    for (const name of ["wait", "off", "gone"]) expect(app).toContain(`<Scene name="${name}" banner>`);
    expect(app).not.toMatch(/import[^;]*from "\.\.\/record\/Record"/); // 결과지 코드(report.ts · 문장 뱅크)는 친구 화면에 오지 않는다
    // 기록 카드 = m_rec_annual · 친구 · 막다른 화면 카드 = m_friend_annual(퍼널은 탭마다 한 번 — 세션 저장소 표시로 본다).
    const press = (step: "m_rec_annual" | "m_friend_annual" | undefined) => {
      const store = new Map<string, string>(), mem = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
      vi.stubGlobal("window", { sessionStorage: mem, localStorage: mem, dispatchEvent: () => true });
      fresh();
      const out = draw(AnnualCard, step === undefined ? {} : { step });
      const btn = find(out, e => e.type === "button")[0];
      (btn.props.onClick as () => void)();
      vi.unstubAllGlobals();
      return [store.get("gyeol-funnel-v1:m_rec_annual") ?? null, store.get("gyeol-funnel-v1:m_friend_annual") ?? null];
    };
    expect([press(undefined), press("m_rec_annual"), press("m_friend_annual")]).toEqual([["1", null], ["1", null], [null, "1"]]);
    expect(renderToStaticMarkup(<AnnualCard />)).toContain('data-annual-step="m_rec_annual"');
  });
});

// 「남이 본 나」 로컬 시험 모드(pnpm mirror:trial): 세 조건(시험 변수 · 로컬 Supabase · Vercel 아님)이 모두 맞을 때만 켜지고, 운영 · Vercel · 하나라도 빠지면 꺼진다.
// 켜졌을 때 더 받는 것은 터널 주소 한 개뿐이고, 꺼져 있으면 기존 출처 검사 결과가 그대로다.
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MIRROR_TRIAL_OPEN_PATHS, mirrorRequestOrigin, mirrorTrialCaddyfile, mirrorTrialMode, mirrorTrialOrigin, onTrialHost } from "../../../src/lib/mirror/trial";
import { FRIEND_ROUTES } from "../../../src/lib/mirror/friend";
import { GUEST_OPEN_ACTIONS } from "../../../src/lib/mirror/api";
import { mirrorRootEnabled, mirrorRoutesEnabled } from "../../../src/lib/mirror/gate";
import { isPublicSameOrigin, publicRequestOrigin } from "../../../src/lib/account/origin";
import { opsOriginAllowed, opsSameOrigin } from "../../../src/lib/ops/origin";
import { proxy } from "../../../src/proxy";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { FRIEND_TEST_IDS, MAIN_FACETS, MAIN_QUESTIONS, questionsOf, testOf, testQuestions } from "../../../src/data/mirror/questions";
import { seededRandom } from "../../../src/lib/mirror/hash";
import type { Level } from "../../../src/lib/mirror/measure";
import { friendRounds, validWords } from "../../../src/lib/mirror/measure";
import { FAKE_PREFIX, fakeFriends, TRIAL_DIAG_PATH, TRIAL_PRESETS, TRIAL_TOOL_PATH } from "../../../scripts/dev/mirror-trial-tools";
import { appendDiag, diagScript, injectDiag } from "../../../scripts/dev/mirror-trial-diag";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

const LOCAL = "http://127.0.0.1:54321", PROD = "https://abcdefgh.supabase.co", TUNNEL = "https://quiet-river-1234.trycloudflare.com";
const ON = { MIRROR_LOCAL_TRIAL: "1", NEXT_PUBLIC_SUPABASE_URL: LOCAL, MIRROR_TRIAL_ORIGIN: TUNNEL, NODE_ENV: "production" };
afterEach(() => { vi.unstubAllEnvs(); });
const stub = (env: Record<string, string | undefined>) => { for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v); };
// next start 뒤(Caddy → next): request.url은 묶인 주소, Host는 터널 주소.
const tunnelReq = (origin: string | null = TUNNEL, host = new URL(TUNNEL).host, method = "POST") =>
  new NextRequest("http://localhost:3460/api/account/x", { method, headers: { host, ...(origin ? { origin } : {}) }, ...(method === "POST" ? { body: "{}" } : {}) });

describe("시험 모드는 세 조건이 모두 맞을 때만", () => {
  it("셋 다 맞으면 켜진다(로컬 next start · next dev 모두)", () => {
    expect(mirrorTrialMode(ON)).toBe(true);
    expect(mirrorTrialMode({ ...ON, NODE_ENV: "development", NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321/" })).toBe(true);
  });
  it("하나라도 빠지면 꺼진다", () => {
    for (const env of [
      { ...ON, MIRROR_LOCAL_TRIAL: undefined }, { ...ON, MIRROR_LOCAL_TRIAL: "true" }, { ...ON, MIRROR_LOCAL_TRIAL: "0" }, { ...ON, MIRROR_LOCAL_TRIAL: "" },
      { ...ON, NEXT_PUBLIC_SUPABASE_URL: undefined }, { ...ON, NEXT_PUBLIC_SUPABASE_URL: PROD }, { ...ON, NEXT_PUBLIC_SUPABASE_URL: "http://192.168.0.5:54321" },
      { ...ON, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1.evil.example:54321" }, { ...ON, NEXT_PUBLIC_SUPABASE_URL: "https://localhost:54321" },
      { ...ON, VERCEL: "1" }, { ...ON, VERCEL: "" }, { ...ON, VERCEL_ENV: "preview" },
    ]) expect(mirrorTrialMode(env)).toBe(false);
  });
  it("운영(Vercel Production · Preview)은 어떤 값을 넣어도 꺼진다 — 관문 · 출처 · 검수 로그인 모두", async () => {
    for (const vercel of [{ VERCEL: "1", VERCEL_ENV: "production" }, { VERCEL: "1", VERCEL_ENV: "preview" }]) for (const supabase of [PROD, LOCAL]) {
      stub({ ...ON, ...vercel, NEXT_PUBLIC_SUPABASE_URL: supabase });
      expect(mirrorTrialMode()).toBe(false); expect(mirrorTrialOrigin()).toBeNull();
      expect([mirrorRoutesEnabled(), mirrorRootEnabled()]).toEqual([false, false]);
      expect(publicRequestOrigin(tunnelReq())).toBeNull(); expect(isPublicSameOrigin(tunnelReq())).toBe(false);
      expect(opsSameOrigin(tunnelReq())).toBe(false); expect(opsOriginAllowed(tunnelReq(null, undefined, "GET"))).toBe(false);
      expect(proxy(new NextRequest("https://gyeolreport.com/dev/v5-login")).status).toBe(404);
      vi.unstubAllEnvs();
    }
  });
  it("터널 주소는 trycloudflare 빠른 터널 꼴 하나만", () => {
    expect(mirrorTrialOrigin(ON)).toBe(TUNNEL);
    for (const o of ["http://quiet-river-1234.trycloudflare.com", "https://a.b.trycloudflare.com", "https://evil.example", `${TUNNEL}/`, "https://trycloudflare.com", ""]) expect(mirrorTrialOrigin({ ...ON, MIRROR_TRIAL_ORIGIN: o })).toBeNull();
    expect([onTrialHost("quiet-river-1234.trycloudflare.com"), onTrialHost("gyeolreport.com"), onTrialHost("localhost")]).toEqual([true, false, false]);
  });
});

describe("켜졌을 때 더 받는 것: 터널 주소 한 개", () => {
  it("관문 둘이 열리고, /dev 아래는 검수 로그인만 열린다", () => {
    stub(ON);
    expect([mirrorRoutesEnabled(), mirrorRootEnabled()]).toEqual([true, true]);
    expect(proxy(new NextRequest(`${TUNNEL}/dev/v5-login?as=new`)).status).toBe(200);
    for (const p of ["/dev/book-preview", "/dev/account/api/x", "/dev", "/dev/v5-login/x"]) expect(proxy(new NextRequest(`${TUNNEL}${p}`)).status).toBe(404);
  });
  it("터널 Host + 같은 Origin만 통과 — 다른 Origin · 다른 Host · Origin 없음은 막힌다", () => {
    stub(ON);
    expect(publicRequestOrigin(tunnelReq())).toBe(TUNNEL);
    expect([isPublicSameOrigin(tunnelReq()), opsSameOrigin(tunnelReq()), opsOriginAllowed(tunnelReq(null, undefined, "GET"))]).toEqual([true, true, true]);
    for (const r of [tunnelReq("https://evil.example"), tunnelReq(null), tunnelReq(TUNNEL, "other-1.trycloudflare.com"), tunnelReq(TUNNEL, "localhost:3460")]) {
      expect(isPublicSameOrigin(r)).toBe(false); expect(opsSameOrigin(r)).toBe(false);
    }
    expect(opsOriginAllowed(tunnelReq(null, "other-1.trycloudflare.com", "GET"))).toBe(false);
  });
});

describe("꺼져 있으면 기존 출처 검사 결과 그대로", () => {
  it("운영 도메인 · localhost 판정이 바뀌지 않는다", () => {
    stub({ NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: LOCAL, MIRROR_TRIAL_ORIGIN: TUNNEL });
    const req = (base: string, origin: string | null = base) => new NextRequest(`${base}/api/x`, { method: "POST", headers: origin ? { origin } : {}, body: "{}" });
    expect([isPublicSameOrigin(req("https://gyeolreport.com")), isPublicSameOrigin(req("https://www.gyeolreport.com"))]).toEqual([true, true]);
    for (const r of [req("http://localhost:3460"), req("https://gyeolreport.com", "https://evil.example"), tunnelReq()]) expect(isPublicSameOrigin(r)).toBe(false);
    expect(publicRequestOrigin(tunnelReq())).toBeNull();
    expect(proxy(new NextRequest("http://localhost:3460/dev/v5-login")).status).toBe(404);
  });
});

describe("시험 서버 비밀번호는 주인 쪽에만(덕짱 5 답 2)", () => {
  // Caddy path 매처와 같은 규칙: 끝이 *면 앞부분으로 시작, 아니면 똑같을 때.
  const open = (path: string) => MIRROR_TRIAL_OPEN_PATHS.some(p => (p.endsWith("*") ? path.startsWith(p.slice(0, -1)) : path === p));
  it("친구 쪽(친구 화면 · 친구 답 API 전부 · 미리보기 그림 · 빌드 정적 파일)은 비밀번호 없이", () => {
    for (const action of Object.keys(FRIEND_ROUTES)) expect(open(`/api/mirror/${action}`)).toBe(true);
    for (const p of ["/@trial.f5", "/u/trial.f5", "/api/mirror/og/trial.f5", "/_next/static/chunks/a.js", "/_next/static/media/f.woff2",
      "/brand/kakao-talk-share.svg", "/favicon.ico", "/icon.svg", "/apple-icon.png", "/api/funnel", "/_vercel/insights/script.js"]) expect(open(p)).toBe(true);
  });
  it("기록 링크(R8 23.1): 받은 사람 쪽(/rec/토큰 · record-view)은 비밀번호 없이, 링크를 만드는 주인 쪽(record-link)은 비밀번호", () => {
    for (const p of ["/rec/rl_abcdefghijklmnopqrstuvwxyzABCDEF", "/api/mirror/record-view"]) expect(open(p)).toBe(true);
    for (const p of ["/api/mirror/record-link", "/api/mirror/record", "/rec", "/api/mirror/record-viewx"]) expect(open(p)).toBe(false);
  });
  it("로그인 전 흐름(R9 24.1 · 24.8-5): 첫 화면 · 예시 기록 · 로그인 전 질문 API · 넘김은 비밀번호 없이(인앱 시험), 로그인 뒤 붙이기는 비밀번호", () => {
    for (const action of GUEST_OPEN_ACTIONS) expect(open(`/api/mirror/${action}`), action).toBe(true);
    for (const p of ["/", "/start"]) expect(open(p)).toBe(true);
    for (const p of ["/api/mirror/guest-claim", "/api/mirror/guest-startx", "/api/mirror/sessionx", "/startx", "/start/x"]) expect(open(p), p).toBe(false);
  });
  it("주인 쪽(로그인 · 계정 · 관리자 · 검수 로그인 · 주인 API)은 비밀번호를 거친다", () => {
    for (const p of ["/me", "/account", "/login", "/products", "/admin/mirror-items", "/admin/orders", "/dev/v5-login", "/api/mirror/record", "/api/mirror/guest-claim",
      "/api/mirror/answer", "/api/mirror/share", "/api/mirror/friendx", "/api/account/x", "/auth/start", "/_next/image", "/u", "/api/funnelx", "/api/analytics/meta", "/favicon.ico.bak"]) expect(open(p)).toBe(false);
  });
  it("프록시 설정: 주인 쪽 매처에만 기본 인증, 이동 주소는 터널 주소로", () => {
    const c = mirrorTrialCaddyfile({ port: 3461, appPort: 3460, tool: { port: 3462, path: TRIAL_TOOL_PATH }, user: "gyeol", hash: "$2a$14$x", origin: TUNNEL });
    expect(c).toContain(`@owner not path ${MIRROR_TRIAL_OPEN_PATHS.join(" ")}`);
    expect(c).toMatch(/basic_auth @owner \{\n\t\tgyeol \$2a\$14\$x\n\t\}/);
    expect(c.match(/basic_auth/g)).toHaveLength(1);
    expect(c).toContain(`header_down Location "^https?://(localhost|127\\.0\\.0\\.1):3460" "${TUNNEL}"`);
    expect(c).toContain("bind 127.0.0.1");
    // 단계 건너뛰기 도구(16.4): /__trial만 도구 서버로 · 나머지는 앱으로. 기본 인증은 그 앞(주인 쪽).
    expect(c).toMatch(/\thandle \/__trial\* \{\n\t\treverse_proxy 127\.0\.0\.1:3462\n\t\}\n\thandle \{\n\t\treverse_proxy 127\.0\.0\.1:3460 \{/);
    expect(c.indexOf("basic_auth")).toBeLessThan(c.indexOf("handle /__trial"));
    expect(open(TRIAL_TOOL_PATH)).toBe(false); expect(open(`${TRIAL_TOOL_PATH}/api`)).toBe(false);
  });
});

describe("기기 진단 기록(21.1) — 시험 서버 프록시 · 앱 밖(scripts/dev)에만", () => {
  const withDiag = () => mirrorTrialCaddyfile({ port: 3461, appPort: 3460, tool: { port: 3462, path: TRIAL_TOOL_PATH, diag: TRIAL_DIAG_PATH }, user: "gyeol", hash: "$2a$14$x", origin: TUNNEL });
  it("기록 경로는 비밀번호 없이(친구 인앱 화면도), 그 밖의 도구 경로는 그대로 비밀번호", () => {
    const c = withDiag();
    expect(c).toContain(`@owner not path ${[...MIRROR_TRIAL_OPEN_PATHS, `${TRIAL_DIAG_PATH}*`].join(" ")}\n`);
    expect(c).not.toMatch(/__trial\*(?! \{)/);
  });
  it("화면 요청(GET · HTML)만 도구를 거친다 — 기본 인증 뒤, 도구 경로 다음, 앱 경로 앞", () => {
    const c = withDiag();
    expect(c).toMatch(/\t@page \{\n\t\tmethod GET\n\t\theader Accept \*text\/html\*\n\t\}\n\thandle @page \{\n\t\treverse_proxy 127\.0\.0\.1:3462\n\t\}\n/);
    expect(c.indexOf("basic_auth")).toBeLessThan(c.indexOf("handle @page"));
    expect(c.indexOf("handle /__trial*")).toBeLessThan(c.indexOf("handle @page"));
    expect(c.indexOf("handle @page")).toBeLessThan(c.indexOf("handle {"));
    // 진단을 넘기지 않으면 예전 설정 그대로.
    expect(mirrorTrialCaddyfile({ port: 3461, appPort: 3460, tool: { port: 3462, path: TRIAL_TOOL_PATH }, user: "gyeol", hash: "$2a$14$x", origin: TUNNEL })).not.toContain("@page");
  });
  it("기록기는 <head> 바로 뒤에 한 번만 · <head>가 없으면 그대로", () => {
    const src = `${TRIAL_DIAG_PATH}.js`, html = '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"></head><body></body></html>';
    const once = injectDiag(html, src);
    expect(once).toBe(`<!DOCTYPE html><html lang="ko"><head><script src="${src}"></script><meta charset="utf-8"></head><body></body></html>`);
    expect(injectDiag(once, src)).toBe(once);
    expect(injectDiag("<div>x</div>", src)).toBe("<div>x</div>");
  });
  it("기록기: 앱에는 __mirrorProbe만 켜고, 이름 · 쿠키 · 저장소 값은 보내지 않는다", () => {
    const js = diagScript(TRIAL_DIAG_PATH);
    expect(() => new Function(js)).not.toThrow();
    expect(js).toContain("window.__mirrorProbe = 1");
    expect(js).not.toMatch(/document\.cookie|localStorage|\.handle\b|displayName/);
  });
  it("맥 파일에 한 줄씩(받은 시각을 더해) — 날짜별 파일", () => {
    const dir = mkdtempSync(join(tmpdir(), "diag-"));
    try {
      expect(appendDiag({ sid: "a", seq: 0 }, dir, new Date("2026-12-04T01:02:03Z"))).toBe(true);
      expect(appendDiag({ sid: "a", seq: 1 }, dir, new Date("2026-12-04T01:02:13Z"))).toBe(true);
      const lines = readFileSync(join(dir, "2026-12-04.jsonl"), "utf8").trim().split("\n").map(l => JSON.parse(l));
      expect(lines).toEqual([{ recv: "2026-12-04T01:02:03.000Z", sid: "a", seq: 0 }, { recv: "2026-12-04T01:02:13.000Z", sid: "a", seq: 1 }]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it("배포 빌드에 들어가는 코드(src)에는 기록기가 없다", () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
    // mirror/02 합치기(MEASURE-01 0): master 광고 코드의 CSP 주석 「전송(sendBeacon)」은 기록기가 아니다 — 기록기가 부르는 꼴(navigator.sendBeacon)로 찾는다.
    expect(files("src").filter(f => /mirror-trial-diag|mirror-diag-sid|navigator\.sendBeacon/.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});

describe("단계 건너뛰기 도구(16.4) — 앱 밖(scripts/dev)에만", () => {
  it("버튼 = 혼자 · 32 · 56 · 104 · 129 · 친구 3명 · 친구 9명(숫자 = 친구 1명의 답 수 — 묶음 끝, MEASURE-01 6)", () => {
    expect(TRIAL_PRESETS.map(p => p.label)).toEqual(["혼자", "32", "56", "104", "129", "친구 3명", "친구 9명"]);
    expect(TRIAL_PRESETS.map(p => p.counts.length)).toEqual([0, 1, 1, 1, 1, 3, 9]);
    // 숫자는 모두 묶음 끝: 회피형 32 · 56 → 리더형 더해 80 · 104 → 유머 더해 129(성향 단위 묶음 — 테스트 표에서 센다).
    const ends = FRIEND_TEST_IDS.flatMap(t => testOf(t).rounds.map(k => k * testOf(t).per)).reduce<number[]>((out, n) => [...out, (out[out.length - 1] ?? 0) + n], []);
    expect(ends).toEqual([32, 56, 80, 104, 129]);
    for (const p of TRIAL_PRESETS) for (const n of p.counts) expect(ends, p.key).toContain(n);
  });
  it("가짜 친구: 표지 기기 해시 · 답 수 그대로 · 테스트마다 성향 단위 묶음(회피형 → 리더형 → 유머) · 주인 답 근처 · 6초 간격 · 단어는 받은 테스트마다 그 묶음에서 3개 · 시드는 서로 다르다", () => {
    const self = new Map<string, Level>(MAIN_QUESTIONS.map((q, i) => [q.id, (i % 4) as Level]));
    const now = Date.parse("2026-12-03T00:00:00Z");
    const list = fakeFriends({ ownerId: "00000000-0000-4000-8000-000000000001", ownerSeed: 12345, self, seeds: [777], counts: [32, 56, 104, 129], now, rand: seededRandom(7) });
    expect(list.map(s => s.answers.length)).toEqual([32, 56, 104, 129]);
    expect(list.map(s => s.rounds)).toEqual([1, 2, 4, 5]);
    expect(list.map(s => s.words.length)).toEqual([3, 3, 6, 9]);
    for (const s of list) {
      expect(s.device).toMatch(new RegExp(`^${FAKE_PREFIX}[0-9a-f]{58}$`));
      expect(new Set(s.answers.map(a => a.questionId)).size).toBe(s.answers.length);
      // 답 시각: 시작부터 6초씩, 끝(지금 전)까지 답 수 × 6초. 너무 빠른 묶음 규칙(예전 문항당 0.5초)은 없앴다(MEASURE-01).
      expect(s.answers.every((a, i) => i === 0 || a.at - s.answers[i - 1].at === 6000)).toBe(true);
      expect([s.answers[0].at, s.end - s.start]).toEqual([s.start, s.answers.length * 6000]);
      expect(s.end).toBeLessThan(now);
      // 성향 단위: 받은 성향은 문항을 다 받는다 · 저장 칸 rounds = 끝낸 묶음 수(테스트 합).
      const asked = new Set(s.answers.map(a => a.questionId));
      expect(friendRounds(asked)).toBe(s.rounds);
      for (const f of MAIN_FACETS) expect([0, questionsOf(f).length], f).toContain(questionsOf(f).filter(q => asked.has(q.id)).length);
      // 단어: 받은 테스트마다 그 묶음에서 서로 다른 3개(테스트 차례대로 이어 붙임).
      const tests = FRIEND_TEST_IDS.filter(t => testQuestions(t).some(q => asked.has(q.id)));
      expect(s.words).toHaveLength(tests.length * 3);
      tests.forEach((t, k) => expect(validWords(s.words.slice(k * 3, k * 3 + 3), t), `${t}`).toBe(true));
    }
    const near = list.flatMap(s => s.answers).filter(a => a.level !== null && Math.abs(a.level - self.get(a.questionId)!) <= 1).length / list.flatMap(s => s.answers).filter(a => a.level !== null).length;
    expect(near).toBeGreaterThan(0.6);
    expect(new Set([12345, 777, ...list.map(s => s.seed)]).size).toBe(6);
  });
  it("배포 빌드에 들어가는 코드(src)에는 도구가 없다", () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
    expect(files("src").filter(f => /__trial\b|mirror-trial-tools|fa4e00/.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});

describe("링크 미리보기 og:image 출처(REDESIGN-01 3장 — 회색 그림 원인)", () => {
  const trial = { MIRROR_LOCAL_TRIAL: "1", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", MIRROR_TRIAL_ORIGIN: "https://quiet-river-1234.trycloudflare.com" };
  it("운영은 요청 주소(gyeolreport.com · www), 시험 서버는 터널 주소, 로컬 확인은 localhost — 그 밖의 Host는 운영 주소", () => {
    expect(mirrorRequestOrigin("gyeolreport.com", "https", {})).toBe("https://gyeolreport.com");
    expect(mirrorRequestOrigin("www.gyeolreport.com", null, {})).toBe("https://www.gyeolreport.com");
    expect(mirrorRequestOrigin("quiet-river-1234.trycloudflare.com", "https", trial)).toBe("https://quiet-river-1234.trycloudflare.com");
    expect(mirrorRequestOrigin("other-5678.trycloudflare.com", "https", trial)).toBe("https://gyeolreport.com");
    expect(mirrorRequestOrigin("localhost:3100", "http", { NODE_ENV: "development" })).toBe("http://localhost:3100");
    expect(mirrorRequestOrigin("127.0.0.1:3470", null, trial)).toBe("http://127.0.0.1:3470");
    expect(mirrorRequestOrigin("localhost:3100", "http", { NODE_ENV: "production" })).toBe("https://gyeolreport.com");
    expect(mirrorRequestOrigin("evil.example", "https", { NODE_ENV: "development" })).toBe("https://gyeolreport.com");
    expect(mirrorRequestOrigin(null, null, {})).toBe("https://gyeolreport.com");
  });
});

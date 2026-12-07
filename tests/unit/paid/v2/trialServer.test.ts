// 책 시험 서버(pnpm paid:trial): 키 빈 값 목록은 무료와 같고(+ 결제 · 배포 키) · 비밀번호는 모든 경로 · 포트는 무료와 겹치지 않음 · 기록기는 기록만.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_PORT, BLANK, BOOK_DIAG_DIR, bookCaddyfile, bookDiagScript, DIAG_PATH, FREE_BLANK, PROXY_PORT, TOOL_PORT, trialEnv } from "../../../../scripts/dev/paid-trial-lib";

describe("키 빈 값", () => {
  it("무료 시험 서버 BLANK와 같은 목록 + 토스 · Vercel 키", () => {
    const src = readFileSync("scripts/dev/mirror-trial.ts", "utf8");
    const free = /const BLANK = \[([\s\S]*?)\];/.exec(src)?.[1] ?? "";
    expect([...free.matchAll(/"([A-Z0-9_]+)"/g)].map(m => m[1])).toEqual([...FREE_BLANK]);
    expect(BLANK).toEqual([...FREE_BLANK, "TOSS_PAYMENTS_SECRET_KEY", "NEXT_PUBLIC_TOSS_PAYMENTS_CLIENT_KEY", "VERCEL_OIDC_TOKEN"]);
  });
  it("서버 환경: 키는 빈 값 · 책 시험 모드 켬 · Vercel 표시 지움 · Supabase는 로컬 파일 값", () => {
    const env = trialEnv({ OPENAI_API_KEY: "sk-x", TOSS_PAYMENTS_SECRET_KEY: "live_x", VERCEL: "1", VERCEL_ENV: "production", MIRROR_LOCAL_TRIAL: "1", NEXT_PUBLIC_SUPABASE_URL: "https://prod.supabase.co" },
      { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_URL: "http://127.0.0.1:54321" });
    for (const k of BLANK) expect(env[k], k).toBe("");
    expect(env.PAID_BOOK_TRIAL).toBe("1");
    expect(env.VERCEL).toBeUndefined(); expect(env.VERCEL_ENV).toBeUndefined(); expect(env.MIRROR_LOCAL_TRIAL).toBeUndefined();
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("http://127.0.0.1:54321");
  });
});

describe("Caddy · 포트", () => {
  const cf = bookCaddyfile({ hash: "$2a$14$hashhashhash", origin: "https://quiet-river-1234.trycloudflare.com" });
  it("모든 경로에 기본 인증(열린 경로 없음)", () => {
    expect(cf).toContain("\t@owner path *\n");
    expect(cf).not.toMatch(/not path/);
    expect(cf).toMatch(/basic_auth @owner \{\n\t\tgyeol \$2a\$14\$hashhashhash\n/);
  });
  it("포트 3470~3472 · 맥 안에서만 듣고 · 비밀번호 원문은 없다", () => {
    expect([APP_PORT, PROXY_PORT, TOOL_PORT]).toEqual([3470, 3471, 3472]);
    for (const p of [APP_PORT, PROXY_PORT, TOOL_PORT]) expect(p >= 3460 && p <= 3462).toBe(false);
    expect(cf).toContain(`http://:${PROXY_PORT} {\n\tbind 127.0.0.1`);
    expect(cf).toContain(`reverse_proxy 127.0.0.1:${APP_PORT}`);
    expect(cf).toContain(`handle ${DIAG_PATH}* {\n\t\treverse_proxy 127.0.0.1:${TOOL_PORT}`);
  });
  it("진단 기록은 .cache/paid/v2/diag(저장소 밖 · .gitignore)", () => {
    expect(BOOK_DIAG_DIR.endsWith(join(".cache", "paid", "v2", "diag"))).toBe(true);
    expect(readFileSync(".gitignore", "utf8")).toMatch(/^\/?\.cache\/?$/m);
  });
});

describe("기록기", () => {
  it("문법이 맞고 window.__bookV2를 읽어 보내기만 한다", () => {
    const js = bookDiagScript(DIAG_PATH);
    expect(() => new Function(js)).not.toThrow();
    expect(js).toContain("window.__bookV2");
    expect(js).not.toMatch(/password|cookie|localStorage/i);
  });
  it("기록은 한 줄씩 날짜 파일에(무료 appendDiag 그대로)", async () => {
    const { appendDiag } = await import("../../../../scripts/dev/mirror-trial-diag");
    const dir = mkdtempSync(join(tmpdir(), "paid-diag-"));
    try {
      appendDiag({ kind: "book-v2", book: { tier: "mid" } }, dir, new Date("2026-12-08T03:00:00Z"));
      expect(readdirSync(dir)).toEqual(["2026-12-08.jsonl"]);
      expect(JSON.parse(readFileSync(join(dir, "2026-12-08.jsonl"), "utf8"))).toMatchObject({ kind: "book-v2", book: { tier: "mid" } });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

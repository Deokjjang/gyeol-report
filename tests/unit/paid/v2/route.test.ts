// /dev/book-v2 관문: 로컬 개발은 열림 · 배포(next start · Vercel)는 404 · 책 시험 모드(PAID_BOOK_TRIAL=1 + 로컬 Supabase + Vercel 아님)만 열림.
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bookTrialMode, bookV2Open } from "../../../../src/lib/paid/v2/trial";
import { proxy } from "../../../../src/proxy";

const LOCAL = "http://127.0.0.1:54321", PROD = "https://abcdefgh.supabase.co";
const TRIAL = { PAID_BOOK_TRIAL: "1", NEXT_PUBLIC_SUPABASE_URL: LOCAL };
afterEach(() => { vi.unstubAllEnvs(); });
const stub = (env: Record<string, string | undefined>) => { for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v); };
const status = (path: string) => proxy(new NextRequest(`http://127.0.0.1:3470${path}`)).status;

describe("bookTrialMode · bookV2Open", () => {
  it("세 조건이 모두 맞을 때만 시험 모드", () => {
    expect(bookTrialMode(TRIAL)).toBe(true);
    expect(bookTrialMode({ ...TRIAL, NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321/" })).toBe(true);
    expect(bookTrialMode({ ...TRIAL, PAID_BOOK_TRIAL: "0" })).toBe(false);
    expect(bookTrialMode({ ...TRIAL, NEXT_PUBLIC_SUPABASE_URL: PROD })).toBe(false);
    expect(bookTrialMode({ ...TRIAL, VERCEL: "1" })).toBe(false);
    expect(bookTrialMode({ ...TRIAL, VERCEL_ENV: "preview" })).toBe(false);
    expect(bookTrialMode({ NEXT_PUBLIC_SUPABASE_URL: LOCAL })).toBe(false);
  });
  it("열림 = 로컬 개발 또는 시험 모드", () => {
    expect(bookV2Open({ NODE_ENV: "development" })).toBe(true);
    expect(bookV2Open({ NODE_ENV: "production" })).toBe(false);
    expect(bookV2Open({ NODE_ENV: "production", ...TRIAL })).toBe(true);
    expect(bookV2Open({ NODE_ENV: "production", ...TRIAL, VERCEL: "1" })).toBe(false);
  });
});

describe("proxy", () => {
  it("로컬 개발(next dev): 막지 않는다", () => {
    stub({ NODE_ENV: "development", PAID_BOOK_TRIAL: undefined });
    expect(status("/dev/book-v2")).toBe(200);
  });
  it("배포 빌드(next start, 시험 모드 아님): 404", () => {
    stub({ NODE_ENV: "production", PAID_BOOK_TRIAL: undefined, NEXT_PUBLIC_SUPABASE_URL: LOCAL });
    expect(status("/dev/book-v2")).toBe(404);
  });
  it("Vercel 빌드: 시험 변수를 넣어도 404", () => {
    stub({ NODE_ENV: "production", ...TRIAL, VERCEL: "1", VERCEL_ENV: "production" });
    expect(status("/dev/book-v2")).toBe(404);
    stub({ NEXT_PUBLIC_SUPABASE_URL: PROD, VERCEL: undefined, VERCEL_ENV: undefined });
    expect(status("/dev/book-v2")).toBe(404);
  });
  it("책 시험 모드: /dev/book-v2 하나만 열리고 다른 /dev는 그대로 404", () => {
    stub({ NODE_ENV: "production", ...TRIAL, VERCEL: undefined, VERCEL_ENV: undefined, MIRROR_LOCAL_TRIAL: undefined });
    expect(status("/dev/book-v2")).toBe(200);
    for (const p of ["/dev/book-v2/x", "/dev/v5-login", "/dev/book-preview", "/dev", "/dev/paid-reader"]) expect(status(p), p).toBe(404);
  });
  it("Vercel 배포는 deploy-strip이 /dev 진입 파일을 뺀다(책 시안 포함)", () => {
    const strip = readFileSync("scripts/build/deploy-strip.mjs", "utf8");
    expect(strip).toContain('"src/app/dev"');
    expect(readFileSync("src/app/dev/book-v2/page.tsx", "utf8")).toMatch(/if \(!bookV2Open\(\)\) notFound\(\);/);
  });
  it("proxy.ts에 더한 것은 예외 한 줄(+ import)", () => {
    const src = readFileSync("src/proxy.ts", "utf8");
    expect(src.match(/bookTrialMode\(\)/g)).toHaveLength(1);
    expect(src).toContain('if (path === "/dev/book-v2" && bookTrialMode()) return NextResponse.next();');
  });
});

/**
 * 책 JS 크기 재기(호출 0 · 맥 안 127.0.0.1만). INT-1 · LAY-1에서 scratch로 쓰던 bundle2 방식을 그대로 옮겨 커밋한 도구(INT-2 7B).
 *  - 첫 화면 = `?tier=off`(3D 불러오지 않음)로 연 페이지가 받은 /_next/*.js.
 *  - 늦게 = `?tier=high`로 열고 끝까지 내린 뒤 받은 것 − 첫 화면.
 *  - 크기 = 디스크(.next/static)의 같은 파일을 gzip -9로 잰 값. 전송 크기(next start 기본 압축)는 참고 줄.
 *  - three 판정: 책 · 무료 코드 표시(uSpread · __bookV2 · fillGrowth · webglAvailable · SkyCanvas)가 없고 `THREE.`가 있는 파일. 그중 `REVISION`이 있으면 three 본체.
 *    늦게 받는 three 아닌 파일은 책 표시(uSpread · __bookV2 · requestPermission · 주성 없음)가 있으면 「책 엔진」, 없으면 「무료 부품」.
 *  - 책 JS = 첫 화면(three 빼고) + 늦게(three 빼고). 상한 250KB(gzip -9).
 * 실행:
 *   pnpm exec tsx tools/paid/book-js.ts build <로그>                 시험 모드 env(paid-trial과 같은 trialEnv)로 next build
 *   pnpm exec tsx tools/paid/book-js.ts serve <포트> <로그>           그 빌드를 next start(-H 127.0.0.1, 분리 실행 — pid 출력)
 *   pnpm exec tsx tools/paid/book-js.ts measure --host http://127.0.0.1:3476 [--out budget.txt] [--only P1,P2,P1t0,P1x,book]
 * env 값은 출력하지 않는다. 로컬 Supabase 주소가 아니면 멈춘다(assertLocal).
 */
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { openSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { assertLocal, readEnvFile, ROOT } from "../../scripts/dev/local";
import { trialEnv } from "../../scripts/dev/paid-trial-lib";

const require = createRequire(join(ROOT, "package.json"));

/** 잴 페이지(key · 이름 · 주소 값). */
export const BOOK_JS_PAGES = [
  { key: "P1", name: "신년운 유나(P1)", q: "product=annual" },
  { key: "P2", name: "신년운 민재(P2)", q: "product=annual&person=P2" },
  { key: "P1t0", name: "신년운 유나 시간 모름(P1t0)", q: "product=annual&person=P1t0" },
  { key: "P1x", name: "신년운 유나 성향 기록 · MBTI 없음(P1x — INT-5)", q: "product=annual&person=P1x" },
  { key: "book", name: "종합(기본)", q: "" },
] as const;
export const BOOK_JS_CAP_KB = 250;

const OURS = /uSpread|__bookV2|fillGrowth|webglAvailable|SkyCanvas/, BOOK = /uSpread|__bookV2|requestPermission|주성 없음/;
type Chunk = { p: string; raw: number; gz: number; three: boolean; threeCore: boolean; book: boolean };
export function chunkOf(p: string): Chunk {
  const b = readFileSync(join(ROOT, ".next", p.replace(/^\/_next/, ""))), s = b.toString("utf8"), ours = OURS.test(s);
  return { p, raw: b.length, gz: gzipSync(b, { level: 9 }).length, three: !ours && /THREE\./.test(s), threeCore: !ours && /REVISION/.test(s), book: BOOK.test(s) };
}
const kb = (n: number) => (n / 1024).toFixed(1);

async function scripts(url: string, scroll: boolean, wire: Map<string, number>) {
  const { chromium } = require("playwright-core") as typeof import("playwright-core");
  const browser = await chromium.launch({ args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-angle=swiftshader"] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
    const urls = new Set<string>(), outside: string[] = [];
    page.on("requestfinished", async rq => { const u = new URL(rq.url()); if (u.pathname.startsWith("/_next/") && u.pathname.endsWith(".js")) wire.set(u.pathname, (await rq.sizes()).responseBodySize); });
    page.on("response", r => { const u = new URL(r.url()); if (!u.pathname.endsWith(".js")) return; if (u.pathname.startsWith("/_next/")) urls.add(u.pathname); else outside.push(`${u.pathname} ${r.status()}`); });
    await page.goto(url, { waitUntil: "networkidle", timeout: 120_000 });
    await page.waitForTimeout(4000);
    if (scroll) {
      const H = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < H; y += 700) { await page.evaluate(v => scrollTo(0, v), y); await page.waitForTimeout(300); }
      await page.waitForTimeout(1500);
    }
    const d = await page.evaluate(() => { const w = (window as unknown as { __bookV2?: { tier?: unknown; webgl?: unknown } }).__bookV2; return w ? { tier: w.tier, webgl: w.webgl } : null; });
    return { urls: [...urls].sort(), d, outside };
  } finally { await browser.close(); }
}

export type PageJs = { key: string; name: string; first: number; late: number; book: number; three: number; threeFirst: boolean; lines: string[] };
async function measurePage(host: string, pg: (typeof BOOK_JS_PAGES)[number]): Promise<PageJs> {
  const base = `${host}/dev/book-v2?${pg.q}`, wire = new Map<string, number>(), lines: string[] = [];
  const off = await scripts(`${base}${pg.q ? "&" : ""}tier=off`, false, wire), on = await scripts(`${base}${pg.q ? "&" : ""}tier=high`, true, wire);
  const init = off.urls.map(chunkOf), lazy = on.urls.filter(u => !off.urls.includes(u)).map(chunkOf);
  const sum = (a: Chunk[], f: (x: Chunk) => boolean) => a.filter(f).reduce((s, x) => s + x.gz, 0);
  const wsum = (a: Chunk[], f: (x: Chunk) => boolean) => a.filter(f).reduce((s, x) => s + (wire.get(x.p) ?? 0), 0);
  for (const o of [...off.outside, ...on.outside]) lines.push(`  (앱 밖 스크립트 ${o})`);
  lines.push(`off diag ${JSON.stringify(off.d)} on diag ${JSON.stringify(on.d)}`);
  lines.push("== 첫 화면 JS(?tier=off — 3D 불러오지 않음)");
  for (const x of init) lines.push(`  ${kb(x.gz).padStart(7)} KB gz  ${kb(wire.get(x.p) ?? 0).padStart(6)} KB 전송  ${kb(x.raw).padStart(7)} KB  ${x.p}${x.three ? "  [three]" : ""}${x.book ? "  [책 부품]" : ""}`);
  lines.push("== 첫 글 뒤 늦게 받는 JS(3D 엔진)");
  for (const x of lazy) lines.push(`  ${kb(x.gz).padStart(7)} KB gz  ${kb(wire.get(x.p) ?? 0).padStart(6)} KB 전송  ${kb(x.raw).padStart(7)} KB  ${x.p}${x.three ? (x.threeCore ? "  [three 본체]" : "  [three]") : x.book ? "  [책 엔진]" : "  [무료 부품]"}`);
  const first = sum(init, x => !x.three), late = sum(lazy, x => !x.three), three = sum([...init, ...lazy], x => x.three), threeFirst = init.some(x => x.three);
  lines.push(`합계: 첫 화면 ${kb(first)} KB · 늦게(three 빼고) ${kb(late)} KB · 책 JS(three 빼고) ${kb(first + late)} KB · three ${kb(three)} KB (gzip -9)`);
  lines.push(`전송(next start 기본 압축): 첫 화면 ${kb(wsum(init, x => !x.three))} KB · 늦게(three 빼고) ${kb(wsum(lazy, x => !x.three))} KB · three ${kb(wsum([...init, ...lazy], x => x.three))} KB`);
  lines.push(`three가 첫 화면에 있나: ${threeFirst ? "있음(실패)" : "없음"}`);
  return { key: pg.key, name: pg.name, first, late, book: first + late, three, threeFirst, lines };
}

export async function measureBookJs(host: string, only?: readonly string[]): Promise<PageJs[]> {
  const out: PageJs[] = [];
  for (const pg of BOOK_JS_PAGES) if (!only || only.includes(pg.key)) out.push(await measurePage(host, pg));
  return out;
}

function env() {
  const e = trialEnv(process.env, readEnvFile());
  assertLocal(e.NEXT_PUBLIC_SUPABASE_URL!, "NEXT_PUBLIC_SUPABASE_URL");
  return e;
}

async function main() {
  const a = process.argv.slice(2), opt = (k: string) => (a.includes(k) ? a[a.indexOf(k) + 1] : undefined);
  if (a[0] === "build") {
    if (!a[1]) throw new Error("build <로그>");
    const out = openSync(a[1], "w");
    const r = spawnSync("pnpm", ["exec", "next", "build"], { cwd: ROOT, env: { ...env(), NODE_ENV: "production", NODE_OPTIONS: "--max-old-space-size=8192" }, stdio: ["ignore", out, out] });
    console.log("build status", r.status);
    process.exit(r.status ?? 1);
  }
  if (a[0] === "serve") {
    const [port, log] = [a[1], a[2]];
    if (!port || !log) throw new Error("serve <포트> <로그>");
    const out = openSync(log, "w");
    const c = spawn("pnpm", ["exec", "next", "start", "-p", port, "-H", "127.0.0.1"], { cwd: ROOT, env: { ...env(), NODE_ENV: "production" }, detached: true, stdio: ["ignore", out, out] });
    c.unref();
    console.log("pid", c.pid);
    return;
  }
  if (a[0] === "measure") {
    const host = opt("--host") ?? "http://127.0.0.1:3476", only = opt("--only")?.split(","), file = opt("--out");
    const res = await measureBookJs(host, only);
    const head = `# 책 JS — 시험 모드 배포 빌드 · next start · gzip -9 (tools/paid/book-js.ts) · ${new Date().toISOString()} · HEAD ${spawnSync("git", ["rev-parse", "--short=8", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim()}${spawnSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" }).stdout.trim() ? " + 미커밋 작업 트리" : ""}`;
    const body = res.flatMap(r => [`== ${r.name}`, ...r.lines]);
    const tail = ["", "== 요약(gzip -9 · 상한 250KB)", ...res.map(r => `  ${r.name}: 책 JS ${kb(r.book)} KB${r.book / 1024 > BOOK_JS_CAP_KB ? " (상한 넘음)" : ""} · three ${kb(r.three)} KB${r.threeFirst ? " · three 첫 화면에 있음(실패)" : ""}`)];
    const text = [head, ...body, ...tail].join("\n") + "\n";
    if (file) { writeFileSync(file, text); writeFileSync(file.replace(/\.txt$/, "") + ".json", JSON.stringify(res.map(r => Object.fromEntries(Object.entries(r).filter(([k]) => k !== "lines"))), null, 2)); }
    console.log(file ? tail.join("\n") : text);
    return;
  }
  throw new Error("build | serve | measure");
}
if (process.argv[1]?.endsWith("book-js.ts")) main().catch(e => { console.error(e); process.exit(1); });

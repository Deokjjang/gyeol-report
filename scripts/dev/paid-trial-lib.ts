/**
 * 책 시험 서버(pnpm paid:trial) 부품 — 시험할 수 있게 실행부(paid-trial.ts)와 나눴다. 앱 밖(scripts/dev)에만 있어서 배포 빌드에는 코드째 없다.
 * 무료 시험 서버의 부품은 import만 한다(바꾸지 않는다): local.ts 가드 · mirrorTrialCaddyfile(src/lib/mirror/trial.ts) · injectDiag · appendDiag · proxyPage(mirror-trial-diag.ts).
 * 무료와 다른 점: 비밀번호가 모든 경로에 걸린다(친구 쪽 열린 경로 없음) · 포트 3470~3472 · 진단 기록은 .cache/paid/v2/diag/ · DB 준비 · 시험 계정 없음.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { ROOT } from "./local";
import { appendDiag, proxyPage } from "./mirror-trial-diag";
import { mirrorTrialCaddyfile } from "../../src/lib/mirror/trial";

export const APP_PORT = 3470, PROXY_PORT = 3471, TOOL_PORT = 3472, USER = "gyeol";
export const BOOK_PATH = "/dev/book-v2";
export const DIAG_PATH = "/__book-diag";
export const BOOK_DIAG_DIR = join(ROOT, ".cache", "paid", "v2", "diag");
export const BUILD_STAMP = join(ROOT, ".next", "paid-trial-stamp");

/** 무료 시험 서버(scripts/dev/mirror-trial.ts BLANK)와 같은 목록 — 시험이 원문과 같은지 본다. */
export const FREE_BLANK = ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "XAI_API_KEY", "LLM_API_KEY",
  "KAKAO_ADMIN_KEY", "META_CONVERSIONS_ACCESS_TOKEN", "TELEGRAM_OPS_BOT_TOKEN", "TELEGRAM_SALES_BOT_TOKEN", "NEXT_PUBLIC_META_PIXEL_ID", "NEXT_PUBLIC_KAKAO_JAVASCRIPT_KEY"] as const;
/**
 * 책 시험 서버에서 빈 값으로 덮는 변수 = 무료 목록 + 결제 · 배포 키 셋.
 * 무료 서버는 토스 키를 가짜 값(대역)으로 덮지만 책 서버는 결제를 쓰지 않아 비운다. next start가 .env.local을 읽으므로 거기 있는 키도 프로세스 값(빈 값)이 이긴다.
 */
export const BLANK: readonly string[] = [...FREE_BLANK, "TOSS_PAYMENTS_SECRET_KEY", "NEXT_PUBLIC_TOSS_PAYMENTS_CLIENT_KEY", "VERCEL_OIDC_TOKEN"];

/** 서버 환경: 로컬 Supabase 값(.env.development.local) + 책 시험 모드 + 키 빈 값. Vercel 표시는 지운다. */
export function trialEnv(base: NodeJS.ProcessEnv, file: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base, PAID_BOOK_TRIAL: "1", NEXT_TELEMETRY_DISABLED: "1" };
  for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) if (file[k] !== undefined) env[k] = file[k];
  for (const k of BLANK) env[k] = "";
  delete env.VERCEL; delete env.VERCEL_ENV; delete env.MIRROR_LOCAL_TRIAL;
  return env;
}

/**
 * Caddy 설정: 무료 mirrorTrialCaddyfile을 그대로 만든 뒤 「비밀번호를 거치지 않는 경로」 줄만 「모든 경로」로 바꾼다.
 * 도구(진단 기록) · 화면(HTML → 기록기 넣기)은 무료와 같은 길로 TOOL_PORT에 간다.
 */
export function bookCaddyfile(o: { hash: string; origin: string }): string {
  const free = mirrorTrialCaddyfile({ port: PROXY_PORT, appPort: APP_PORT, tool: { port: TOOL_PORT, path: DIAG_PATH, diag: DIAG_PATH }, user: USER, hash: o.hash, origin: o.origin });
  const out = free.replace(/^\t@owner not path .*$/m, "\t@owner path *");
  if (out === free) throw new Error("Caddy 설정에서 열린 경로 줄을 찾지 못했어요(무료 mirrorTrialCaddyfile 꼴이 바뀜)");
  return out;
}

const MAX_BODY = 256 * 1024;
/** 도구 서버: GET {DIAG_PATH}.js = 기록기, POST {DIAG_PATH} = 한 줄 기록, 그 밖의 화면 요청은 앱으로 넘기며 기록기를 넣는다(무료 proxyPage). */
export async function handleTool(req: IncomingMessage, res: ServerResponse, o: { app: string; origin: string; dir?: string }): Promise<void> {
  const path = (req.url ?? "/").split("?")[0];
  if (req.method === "GET" && path === `${DIAG_PATH}.js`) {
    res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" });
    res.end(bookDiagScript(DIAG_PATH)); return;
  }
  if (path === DIAG_PATH) {
    if (req.method !== "POST") { res.writeHead(404); res.end(); return; }
    let raw = "", over = false;
    for await (const chunk of req) { raw += chunk; if (raw.length > MAX_BODY) { over = true; break; } }
    let body: unknown = null;
    try { body = over ? null : JSON.parse(raw); } catch { body = null; }
    if (!body || typeof body !== "object" || Array.isArray(body)) { res.writeHead(400, { "content-type": "text/plain" }); res.end("bad"); return; }
    appendDiag(body as object, o.dir ?? BOOK_DIAG_DIR);
    res.writeHead(204, { "cache-control": "no-store" }); res.end(); return;
  }
  proxyPage(req, res, { app: o.app, origin: o.origin, src: DIAG_PATH });
}

/**
 * 기록기(브라우저): 10초마다 · 탭을 숨길 때 한 줄. 책 화면의 window.__bookV2(등급 · fps · DPR · 장면 · 첫 글 ms · three 불러오기 ms · 등급 기록 · 쉼)와
 * 기기 정보(UA · 인앱 · DPR · 화면 크기 · 동작 줄이기)와 오류(최대 20개)를 보낸다. 앱 동작은 바꾸지 않는다(읽기만).
 */
export function bookDiagScript(post: string): string {
  return `(function(){
if (window.__bookDiag) return; window.__bookDiag = 1;
var POST = ${JSON.stringify(post)}, seq = 0, errs = [], t0 = Date.now();
function inApp(ua){ return /KAKAOTALK/i.test(ua) ? "kakao" : /Instagram/i.test(ua) ? "instagram" : /FBAN|FBAV/i.test(ua) ? "facebook" : /NAVER/i.test(ua) ? "naver" : /SamsungBrowser/i.test(ua) ? "samsung" : null; }
function err(kind, msg){ if (errs.length < 20) errs.push({ t: Math.round((Date.now() - t0) / 1000), kind: kind, msg: String(msg).slice(0, 300) }); }
addEventListener("error", function(e){ err("error", e.message); });
addEventListener("unhandledrejection", function(e){ err("rejection", e.reason && e.reason.message || e.reason); });
var ce = console.error; console.error = function(){ try { err("console", Array.prototype.join.call(arguments, " ")); } catch (_) {} return ce.apply(console, arguments); };
function line(why){
  var b = window.__bookV2 || null, ua = navigator.userAgent;
  return JSON.stringify({ kind: "book-v2", why: why, seq: seq++, path: location.pathname + location.search, ua: ua, inApp: inApp(ua),
    dpr: devicePixelRatio, screen: [screen.width, screen.height], view: [innerWidth, innerHeight],
    reduce: matchMedia("(prefers-reduced-motion: reduce)").matches, hidden: document.hidden, up: Math.round((Date.now() - t0) / 1000),
    book: b ? { tier: b.tier, webgl: b.webgl, fps: b.fps, dpr: b.dpr, scene: b.scene, firstText: b.firstText, threeLoad: b.threeLoad, drops: b.drops, paused: b.paused, off: b.off } : null,
    errors: errs.splice(0) });
}
function send(why){
  var body = line(why);
  try { if (navigator.sendBeacon && navigator.sendBeacon(POST, new Blob([body], { type: "application/json" }))) return; } catch (_) {}
  try { fetch(POST, { method: "POST", body: body, headers: { "content-type": "application/json" }, keepalive: true, credentials: "same-origin" }); } catch (_) {}
}
setTimeout(function(){ send("start"); }, 4000);
setInterval(function(){ if (!document.hidden) send("tick"); }, 10000);
addEventListener("visibilitychange", function(){ if (document.hidden) send("hide"); });
addEventListener("pagehide", function(){ send("leave"); });
})();`;
}

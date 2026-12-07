/**
 * 「남이 본 나」 기기 진단 기록(REDESIGN-01 21.1) — 시험 서버 전용. Next 앱 밖(이 스크립트)에만 있어서 배포 빌드에는 코드째 없다.
 *  - 프록시(Caddy)가 화면 요청(GET · Accept text/html)만 시험 도구 서버로 보내고, 도구가 앱에서 받은 HTML의 <head> 바로 뒤에 기록기 <script>를 넣는다.
 *  - 기록기(diagScript): 기기 · 브라우저(UA) · 인앱 여부 · WebGL 렌더러 · 최대 텍스처 · 점 크기 범위 · DPR, 10초마다 초당 프레임(평균 · 1초 최저),
 *    하늘 장면(window.__mirrorSky — 기록기가 켠 __mirrorProbe로 앱이 내놓는다)의 품질 등급 · 낮춘 까닭 · 그린 알갱이 수 · 점 크기 · 몫마다 단계 · 답 수 · 그린 길(가까이 / 작게),
 *    오류(콘솔 · 잡히지 않은 오류 · WebGL context lost)를 이 경로로 보낸다.
 *  - 도구가 맥의 파일(.cache/mirror-trial-diag/날짜.jsonl, 저장소 밖 — .gitignore)에 한 줄씩 쌓는다. 이름 · 아이디 · 비밀번호 · 쿠키는 적지 않는다.
 *  - 기록 경로는 친구 쪽처럼 비밀번호 없이 열린다(인앱 친구 화면에서도 기록이 오도록 — 받는 것은 크기 상한이 있는 JSON 한 줄뿐).
 */
import { appendFileSync, mkdirSync, statSync } from "node:fs";
import { request, type IncomingMessage, type ServerResponse } from "node:http";
import { join } from "node:path";
import { ROOT } from "./local";

export const DIAG_DIR = join(ROOT, ".cache", "mirror-trial-diag");
/** 한 번에 받는 기록 상한 · 파일 하나 상한(넘으면 더 쌓지 않는다). */
const MAX_BODY = 512 * 1024, MAX_FILE = 64 * 1024 * 1024;

/** 앱 HTML의 <head> 바로 뒤에 기록기를 넣는다(이미 있으면 그대로). <head>가 없으면 손대지 않는다. */
export function injectDiag(html: string, src: string): string {
  if (html.includes(`src="${src}"`)) return html;
  return html.replace(/<head(\s[^>]*)?>/i, m => `${m}<script src="${src}"></script>`);
}

/** 맥 파일에 한 줄(받은 시각을 더한다). 상한을 넘으면 버린다. */
export function appendDiag(line: object, dir = DIAG_DIR, now = new Date()): boolean {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${now.toISOString().slice(0, 10)}.jsonl`);
  try { if (statSync(file).size > MAX_FILE) return false; } catch { /* 새 파일 */ }
  appendFileSync(file, `${JSON.stringify({ recv: now.toISOString(), ...line })}\n`);
  return true;
}

/** 기록 경로: GET {path}.js = 기록기, POST {path} = 기록 한 줄. 그 밖은 404. */
export async function handleDiag(req: IncomingMessage, res: ServerResponse, path: string, base: string): Promise<void> {
  if (req.method === "GET" && path === `${base}.js`) {
    res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" });
    res.end(diagScript(base)); return;
  }
  if (req.method !== "POST" || path !== base) { res.writeHead(404, { "content-type": "text/plain" }); res.end("not found"); return; }
  let raw = "", over = false;
  for await (const chunk of req) { raw += chunk; if (raw.length > MAX_BODY) { over = true; break; } }
  let body: unknown = null;
  try { body = over ? null : JSON.parse(raw); } catch { body = null; }
  if (!body || typeof body !== "object" || Array.isArray(body)) { res.writeHead(400, { "content-type": "text/plain" }); res.end("bad"); return; }
  appendDiag(body as object);
  res.writeHead(204, { "cache-control": "no-store" }); res.end();
}

/**
 * 화면 요청을 앱으로 넘기고, HTML이면 기록기를 넣어 돌려준다. 이동 주소(localhost)는 터널 주소로, X-Forwarded-Proto는 http로(프록시의 앱 경로와 같은 규칙).
 * 압축은 받지 않는다(넣으려면 원문이어야 한다 — 맥 안에서만 오가는 구간).
 */
export function proxyPage(req: IncomingMessage, res: ServerResponse, o: { app: string; origin: string; src: string }): void {
  const app = new URL(o.app), local = new RegExp(`^https?://(localhost|127\\.0\\.0\\.1):${app.port}`);
  const up = request({ host: app.hostname, port: app.port, method: req.method, path: req.url, headers: { ...req.headers, "accept-encoding": "identity", "x-forwarded-proto": "http" } }, r => {
    const h = { ...r.headers };
    if (typeof h.location === "string") h.location = h.location.replace(local, o.origin);
    const html = req.method === "GET" && /^text\/html/i.test(String(h["content-type"] ?? "")) && (r.statusCode ?? 0) < 300;
    if (!html) { res.writeHead(r.statusCode ?? 502, h); r.pipe(res); return; }
    const chunks: Buffer[] = [];
    r.on("data", (c: Buffer) => chunks.push(c));
    r.on("end", () => {
      const out = injectDiag(Buffer.concat(chunks).toString("utf8"), `${o.src}.js`);
      delete h["transfer-encoding"]; h["content-length"] = String(Buffer.byteLength(out));
      res.writeHead(r.statusCode ?? 200, h); res.end(out);
    });
  });
  up.on("error", () => { if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain" }); res.end("app unreachable"); });
  req.pipe(up);
}

/**
 * 기록기(브라우저에서 돈다). 10초마다 한 줄 · 화면이 바뀌면 바로 한 줄 · 페이지를 떠날 때 한 줄. 앱 동작은 바꾸지 않는다(읽기만 — __mirrorProbe만 켠다).
 * 하늘 장면 값은 scene.ts의 필드를 읽는다(배포 빌드도 속성 이름을 줄이지 않는다). 없는 값은 null.
 */
export function diagScript(post: string): string {
  return `(function(){
if (window.__mirrorDiag) return; window.__mirrorDiag = 1; window.__mirrorProbe = 1;
var POST = ${JSON.stringify(post)}, seq = 0, errs = [], frames = [], last = 0, sent = "";
var sid = (function(){ try { var k = "mirror-diag-sid", v = sessionStorage.getItem(k); if (!v) { v = Math.random().toString(36).slice(2, 10); sessionStorage.setItem(k, v); } return v; } catch (e) { return Math.random().toString(36).slice(2, 10); } })();
function str(a){ try { return a && a.stack ? String(a.stack) : typeof a === "object" ? JSON.stringify(a) : String(a); } catch (e) { return String(a); } }
function err(kind, msg){ if (errs.length < 40) errs.push({ t: Date.now(), kind: kind, msg: String(msg).slice(0, 400) }); }
addEventListener("error", function(e){ var el = e.target; if (el && el !== window && el.tagName) err("resource", el.tagName + " " + (el.src || el.href || "")); else err("error", (e.message || "") + " @" + String(e.filename || "").split("/").pop() + ":" + (e.lineno || "")); }, true);
addEventListener("unhandledrejection", function(e){ err("reject", str(e.reason)); });
["error", "warn"].forEach(function(lv){ var o = console[lv]; console[lv] = function(){ try { err("console." + lv, Array.prototype.map.call(arguments, str).join(" ")); } catch (x) {} return o.apply(console, arguments); }; });
document.addEventListener("webglcontextlost", function(e){ err("webglcontextlost", (e.target && e.target.className) || ""); }, true);
document.addEventListener("webglcontextrestored", function(e){ err("webglcontextrestored", (e.target && e.target.className) || ""); }, true);
function loop(now){ if (last) frames.push(now - last); last = now; requestAnimationFrame(loop); }
requestAnimationFrame(loop);
document.addEventListener("visibilitychange", function(){ last = 0; });
function fps(){
  var f = frames; frames = []; if (f.length < 2) return null;
  var sum = 0, max = 0, win = 0, cnt = 0, min = Infinity;
  for (var i = 0; i < f.length; i++) { var d = f[i]; if (d > 1000) continue; sum += d; if (d > max) max = d; win += d; cnt++; if (win >= 1000) { min = Math.min(min, cnt * 1000 / win); win = 0; cnt = 0; } }
  return sum ? { avg: +(f.length * 1000 / sum).toFixed(1), min: isFinite(min) ? +min.toFixed(1) : null, frames: f.length, longest: Math.round(max) } : null;
}
function glInfo(){
  try {
    var c = document.createElement("canvas"), gl = c.getContext("webgl2") || c.getContext("webgl"); if (!gl) return null;
    var d = gl.getExtension("WEBGL_debug_renderer_info"), hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    var r = { v: gl.getParameter(gl.VERSION), renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), vendor: d ? gl.getParameter(d.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), point: Array.prototype.slice.call(gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)), maxRb: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
      halfRT: !!(gl.getExtension("EXT_color_buffer_half_float") || gl.getExtension("EXT_color_buffer_float")), highp: hp ? hp.precision : null };
    var l = gl.getExtension("WEBGL_lose_context"); if (l) l.loseContext();
    return r;
  } catch (e) { return { err: String(e) }; }
}
var ua = navigator.userAgent;
var inApp = /KAKAOTALK/i.test(ua) ? "kakao" : /Instagram/.test(ua) ? "instagram" : /FBAN|FBAV|FB_IAB/.test(ua) ? "facebook" : /\\bLine\\//.test(ua) ? "line" : /NAVER\\(inapp/.test(ua) ? "naver" : /DaumApps/.test(ua) ? "daum" : null;
var dev = { ua: ua, inApp: inApp, dpr: window.devicePixelRatio || 1, screen: [screen.width, screen.height], view: [innerWidth, innerHeight], cores: navigator.hardwareConcurrency || null, mem: navigator.deviceMemory || null,
  reduce: matchMedia("(prefers-reduced-motion: reduce)").matches, gl: glInfo() };
function r2(x){ return typeof x === "number" ? +x.toFixed(2) : null; }
function sky(){
  var sc = window.__mirrorSky; if (!sc) return null;
  try {
    var I = sc.input || {}, cam = sc.camera.position, uPx = sc.shared.uPx.value, uDpr = sc.shared.uDpr.value, imp = sc.impostors;
    var at = function(z){ return uPx / Math.max(0.05, cam.z - z); };
    var me = sc.me ? { count: sc.me.L ? sc.me.L.n : null, drawn: sc.me.light ? sc.me.light.geometry.drawRange.count : null, n: r2(sc.me.n), alpha: r2(sc.me.u.uAlpha.value), kind: sc.me.params ? sc.me.params.kind : null,
      diam: Math.round(2 * sc.me.root.scale.x * at(0)), star1px: r2(sc.me.u.uStar.value * at(0) * uDpr) } : null;
    var fr = [];
    sc.friends.forEach(function(f){
      var real = f.real, d = 2 * f.place.r * at(f.place.z), baked = imp.has(f.key);
      fr.push({ k: f.key, st: f.stage, ans: f.answered == null ? null : f.answered, n: real ? r2(real.n) : f.n, grow: f.key === sc.grow.key ? r2(sc.grow.shown) : null, kind: real && real.params ? real.params.kind : null,
        path: real && f.realK > 0.5 ? "close" : baked ? "small" : "none", px: Math.round(d), a: r2(f.alpha), drawn: real && real.light ? real.light.geometry.drawRange.count : null,
        star1px: real ? r2(real.u.uStar.value * at(f.place.z) * uDpr) : r2(0.006 * d * uDpr) });
    });
    var m = sc.meter ? sc.meter() : null;
    return { tier: sc.tier, tierLog: sc.tierLog || null, mode: I.mode, phase: I.phase, band: I.band || null, solo: I.solo || null, focus: sc.focusKey || null, dpr: sc.renderer.getPixelRatio(), uDpr: uDpr, motion: sc.shared.uMotion.value,
      bake: { count: imp.bakeCount, tile: imp.tile }, real: sc.realCount, frames: sc.frames, meter: m, me: me, grow: sc.grow ? { key: sc.grow.key, shown: r2(sc.grow.shown), goal: r2(sc.grow.goal) } : null, friends: fr };
  } catch (e) { return { err: String(e) }; }
}
function screens(){ var out = []; document.querySelectorAll("[data-mirror-screen]").forEach(function(el){ out.push(el.getAttribute("data-mirror-screen")); }); return out; }
function send(reason){
  var body = { sid: sid, seq: seq++, reason: reason, t: Date.now(), path: location.pathname, screens: screens(), vis: document.visibilityState, fps: fps(), sky: sky(), err: errs.splice(0, errs.length) };
  if (seq === 1) body.dev = dev;
  var s = JSON.stringify(body);
  try { if (reason === "leave" && navigator.sendBeacon) navigator.sendBeacon(POST, s); else fetch(POST, { method: "POST", body: s, keepalive: s.length < 60000, headers: { "content-type": "text/plain" } }).catch(function(){}); } catch (e) {}
}
setTimeout(function(){ send("start"); }, 3000);
setInterval(function(){ if (document.visibilityState === "visible") send("tick"); }, 10000);
setInterval(function(){ var k = location.pathname + "|" + screens().join(","); if (k !== sent) { sent = k; if (seq) send("screen"); } }, 1000);
addEventListener("pagehide", function(){ send("leave"); });
})();`;
}

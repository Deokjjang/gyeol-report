/**
 * paid 화면 캡처(개발 서버 · 호출 0): 아이폰 WebKit(iPhone 13, DPR 3) · 데스크톱 Chromium 1440×900.
 * P-4c 답 2장 g: 요소 · 쪽 전체 캡처는 고정 쪽 막대(입력 「입력 페이지」 · 열람 「책 읽기 위치」)를 숨기고 찍는다 — 막대가 캡처 아래쪽을 가리지 않게.
 *   첫 화면 캡처(손님이 처음 보는 화면)는 막대를 그대로 둔다.
 * P-4e: 열람 — 로컬 paid 발행본 꼴(.cache/paid/reader/<책>.json, tools/paid/reader-fixtures.ts)을 /dev/paid-reader로, 7c 발행본은 실제 경로(/reports/<id>, 로컬 개발 로그인)로 연다.
 *   책마다 표지 · 결과지 표 · 1장 · 엔진별 장 하나 · 컨설팅 장 하나 · 뒷장. 쪽마다 첫 화면(-first) + 쪽 전체(-full, 막대 숨김 · 스크롤 상자 펼침) + 기계 점검(잘림 · 겹침 · 글자 위계).
 *   주문서(P-4e a · b · d) · 대운 시간대 묻기(c)도 찍는다.
 * 쓰기: node tools/paid/capture.mjs <보고 json> [readers|receipts|all]  (개발 서버 CAPTURE_HOST, 기본 http://localhost:3230 · 책 하나만 CAPTURE_ONLY=<이름>)
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const ROOT = new URL("../..", import.meta.url).pathname;
const require = createRequire(join(ROOT, "package.json"));
const { webkit, chromium, devices } = require("playwright-core");
const OUT = process.env.CAPTURE_OUT ?? join(process.env.HOME, "Desktop/gyeol-review/paid-01/P-4e");
const HOST = process.env.CAPTURE_HOST ?? "http://localhost:3230";
mkdirSync(OUT, { recursive: true });
const report = [];
const what = process.argv[3] ?? "all";

// ── g: 고정 쪽 막대 숨기기 ─────────────────────────────────────────────
const BAR_CSS = 'nav[aria-label="입력 페이지"], nav[aria-label="책 읽기 위치"] { display: none !important; }';
// 열람 쪽 전체: 책 틀 · 쪽 스크롤 상자를 펼친다(높이 고정 · 넘침 자르기를 풀어 쪽 끝까지).
const UNROLL_CSS = `${BAR_CSS} [data-book-report] > section { height: auto !important; overflow: visible !important; } [data-book-report] [role="region"][aria-label="책 내용"] { height: auto !important; overflow: visible !important; }`;
// 주문서 전체: 입력 책 틀 · 쪽 스크롤 상자를 펼친다(요소 캡처가 스크롤 상자 안에서 잘리지 않게).
const RECEIPT_UNROLL_CSS = `${BAR_CSS} main section:has(> [role="region"][aria-label="책 입력"]) { height: auto !important; overflow: visible !important; } [role="region"][aria-label="책 입력"] { height: auto !important; overflow: visible !important; }`;
async function withStyle(page, css, fn) {
  const tag = await page.addStyleTag({ content: css });
  try { await page.waitForTimeout(150); return await fn(); } finally { await tag.evaluate(e => e.remove()); }
}
const barHidden = page => page.evaluate(() => [...document.querySelectorAll('nav[aria-label="입력 페이지"], nav[aria-label="책 읽기 위치"]')].every(n => getComputedStyle(n).display === "none"));

// ── 기계 점검 ─────────────────────────────────────────────────────────
const short = e => `${e.tagName.toLowerCase()}${[...e.attributes].filter(a => a.name.startsWith("data-")).map(a => `[${a.name}]`).join("")}`;
const pageMetrics = page => page.evaluate(() => {
  const region = document.querySelector('[role="region"][aria-label="책 내용"]');
  if (!region) return { missing: true };
  const rr = region.getBoundingClientRect(), els = [...region.querySelectorAll("*")];
  const name = e => `${e.tagName.toLowerCase()}${[...e.attributes].filter(a => a.name.startsWith("data-")).map(a => `[${a.name}]`).join("")}${typeof e.className === "string" && e.className ? `.${e.className.split(/\s+/)[0].replace(/^.*?__(\w+)__.*$/, "$1").slice(-24)}` : ""}`;
  const scrollX = e => ["auto", "scroll"].includes(getComputedStyle(e).overflowX);
  const inScroller = e => { for (let p = e.parentElement; p && p !== region; p = p.parentElement) if (scrollX(p)) return true; return false; };
  // 잘림: 쪽 밖으로 나간 요소(가로 스크롤 표 안은 뺀다) · 넘침을 숨긴 칸.
  const outside = els.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && !inScroller(e) && (r.right > rr.right + 1 || r.left < rr.left - 1); }).map(name);
  const clipped = els.filter(e => e.scrollWidth > e.clientWidth + 1 && !scrollX(e) && ["hidden", "clip"].includes(getComputedStyle(e).overflowX) && !["svg", "path"].includes(e.tagName.toLowerCase())).map(name);
  const scrollers = els.filter(e => scrollX(e) && e.scrollWidth > e.clientWidth + 1).map(e => `${name(e)} ${e.clientWidth}/${e.scrollWidth}`);
  // 겹침: 쪽 안 블록(형제끼리).
  const overlaps = [];
  for (const parent of [region, ...els]) {
    const kids = [...parent.children].filter(k => { const cs = getComputedStyle(k); return cs.position !== "absolute" && cs.position !== "fixed" && cs.display !== "inline"; }).map(k => [k, k.getBoundingClientRect()]).filter(([, r]) => r.height > 0 && r.width > 0);
    for (let i = 1; i < kids.length; i++) { const [a, ra] = kids[i - 1], [b, rb] = kids[i]; if (rb.top < ra.bottom - 1 && rb.left < ra.right - 1 && rb.right > ra.left + 1) overlaps.push(`${name(a)} × ${name(b)}`); }
  }
  // 글자 위계: 띠 · 머리 작은 줄 · 제목 · 결론 줄 · 소제목 · 본문 · 표.
  const type = sel => { const e = region.querySelector(sel); if (!e) return null; const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return { size: parseFloat(cs.fontSize), weight: cs.fontWeight, top: Math.round(r.top - rr.top + region.scrollTop), text: (e.textContent ?? "").trim().slice(0, 28) }; };
  const scale = { band: type("[data-lens-band]"), eyebrow: type("h1 ~ p, p:first-child"), h1: type("h1"), lead: type("[data-paid-conclusion]"), h2: type("h2"), h3: type("h3"), p: type("p:not([data-lens-band]):not([data-paid-conclusion])"), th: type("th"), td: type("td"), reason: type("[data-sheet-reason]") };
  const back = region.dataset.page === "back" ? {
    aiNotice: region.querySelector("[data-ai-notice]")?.textContent ?? null, edition: [...region.querySelectorAll("span,p")].map(e => e.textContent).find(t => /^제7판/.test(t ?? "")) ?? null,
    support: Boolean(region.querySelector("[data-paid-support] a")), save: [...region.querySelectorAll("button,a")].map(e => (e.textContent ?? "").trim()).filter(t => /서재/.test(t)),
    shareSection: Boolean(region.querySelector('[aria-label="이 책 공유하기 미리보기"]')) || /공유할 수 없습니다/.test(region.textContent ?? ""),
  } : undefined;
  const cover = region.dataset.page === "cover" ? { headline: region.querySelector("h1")?.textContent ?? null, edition: region.querySelector("p:last-child")?.textContent ?? null, coverBg: getComputedStyle(document.querySelector("[data-book-report]")).getPropertyValue("--cover").trim() } : undefined;
  return { kind: region.dataset.page, id: region.dataset.chapterId ?? null, pageNo: region.dataset.pageNumber, scrollHeight: region.scrollHeight, viewHeight: region.clientHeight, docOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth, outside: [...new Set(outside)].slice(0, 8), clipped: [...new Set(clipped)].slice(0, 8), scrollers, overlaps: overlaps.slice(0, 8), scale, back, cover };
});
void short;

// ── 열람 ──────────────────────────────────────────────────────────────
const READERS = [
  { name: "r6-full-P1", fixture: "r6-P1-C4" },
  { name: "7c-full-published", fixture: "p37c", real: "/reports/report_38d0bd0edd784b4289a7b83c9e83241a" },
  { name: "c1-career-P1", fixture: "c1-career-P1" },
  { name: "c4-love-P1", fixture: "c4-love-P1" },
  { name: "c1-compat-love-P1xP2", fixture: "c1-compat-love-P1xP2-A" },
  { name: "c4-compat-parentChild-K1nm", fixture: "c4-compat-parentChild-K1nmxP1-B" },
  { name: "c3-annual-P2-2027", fixture: "c3-annual-P2-2027" },
  { name: "c3-major-P4", fixture: "c3-major-P4" },
];
const LENS_PICK = ["myeongri", "ziwei", "measure", "mbti"];
// 목차로 옮기면 열람 틀이 쪽 상자를 화면 맨 위로 끌어올린다(v5와 같은 동작 — 머리가 가려지고 아래 사이트 꼬리가 보인다). 쪽 캡처는 손님이 책을 처음 연 화면처럼 창을 맨 위로 되돌려 찍는다.
async function waitTurn(page) { await page.waitForTimeout(800); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(150); }
async function toTarget(page, target) {
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await page.waitForSelector(`[data-target-chapter="${target}"]`, { timeout: 15000 });
  await page.locator(`[data-target-chapter="${target}"]`).click();
  await waitTurn(page);
}
async function readerBook(page, label, r) {
  const snap = JSON.parse(readFileSync(join(ROOT, ".cache/paid/reader", `${r.fixture}.json`), "utf8")), chapters = snap.draft.chapters;
  const engine = LENS_PICK.map(id => chapters.find(c => c.id === id)).find(Boolean), consult = chapters.find(c => c.id.startsWith("consult-"));
  const url = r.real ? `${HOST}/dev/v5-login?next=${encodeURIComponent(r.real)}` : `${HOST}/dev/paid-reader?book=${r.fixture}`;
  await page.goto(url, { waitUntil: "load", timeout: 180000 });
  await page.waitForSelector("[data-book-report]", { timeout: 120000 });
  await page.waitForTimeout(1200);
  await dismiss(page); // 사이트 공통 광고 측정 안내 카드(첫 방문)는 닫고 찍는다 — 열람 화면만 보이게.
  const steps = [["1-cover", null], ["2-sheet", "paid-sheet"], ["3-ch1", "chapter-1"], ["4-engine", engine ? `chapter-${engine.n}` : null], ["5-consult", consult ? `chapter-${consult.n}` : null], ["6-back", "back"]];
  for (const [step, target] of steps) {
    if (step !== "1-cover" && !target) { report.push({ name: `${r.name}-${step}-${label}`, missing: "이 책에 그런 장이 없음" }); continue; }
    if (target === "back") { await toTarget(page, `chapter-${chapters.at(-1).n}`); await page.getByRole("button", { name: "다음 페이지" }).click(); await waitTurn(page); }
    else if (target) await toTarget(page, target);
    const file = `${r.name}-${step}-${label}`;
    await page.screenshot({ path: join(OUT, `${file}-first.png`) });
    const m = await pageMetrics(page);
    const hidden = await withStyle(page, UNROLL_CSS, async () => { const h = await barHidden(page); await page.locator("[data-book-report] > section").screenshot({ path: join(OUT, `${file}-full.png`) }); return h; });
    report.push({ name: file, url: r.real ?? `/dev/paid-reader?book=${r.fixture}`, chapter: target && target.startsWith("chapter-") ? chapters.find(c => `chapter-${c.n}` === target)?.id : target, barHiddenInFull: hidden, ...m });
  }
}

// ── 주문서 · 대운 시간대 ───────────────────────────────────────────────
const BASE = `${HOST}/dev/paid-intro?product=`;
async function dismiss(page) { const later = page.getByRole("button", { name: "닫기(나중에 정하기)" }); if (await later.count()) { await later.first().click(); await page.waitForTimeout(300); } }
async function openIntro(page, slug) { await page.goto(BASE + slug, { waitUntil: "load", timeout: 120000 }); await page.waitForSelector("[data-paid-intro], [data-paid-measure-gate]", { timeout: 60000 }); await page.waitForTimeout(900); await dismiss(page); }
const blur = page => page.evaluate(() => document.activeElement?.blur());
async function person(page, prefix, o) {
  await page.fill(`#${prefix}-name`, o.name);
  await page.selectOption(`#${prefix}-gender`, o.gender ?? "FEMALE");
  await page.locator(`input[name="${prefix}-calendar"]`).nth(o.cal === "lunar" ? 1 : 0).check();
  if (o.cal === "lunar") {
    const [y, m, d] = o.date.split("-").map(Number), box = page.locator(`[data-paid-person="${prefix}"]`);
    await page.selectOption(`#${prefix}-birthDate`, String(y));
    await box.locator('select[aria-label="태어난 달(음력)"]').selectOption(String(m));
    await box.locator('select[aria-label="태어난 날(음력)"]').selectOption(String(d));
  } else await page.fill(`#${prefix}-birthDate`, o.date);
  await page.selectOption(`#${prefix}-birthPlace`, o.sido ?? "서울");
  if (o.city) await page.locator(`[data-paid-person="${prefix}"] select[aria-label="태어난 시 · 군"]`).selectOption(o.city);
  if (o.time === "unknown") await page.locator(`input[name="${prefix}-precision"]`).nth(2).check();
  else { await page.locator(`input[name="${prefix}-precision"]`).nth(0).check(); await page.fill(`#${prefix}-birthTime`, "10:00"); }
}
const nextPage = async page => { await page.getByRole("button", { name: /다음 페이지/ }).click(); await page.waitForTimeout(800); };
async function toReceipt(page, slug, A, B, category) {
  await openIntro(page, slug);
  if (category) await page.locator("main form label", { hasText: "관계 유형" }).locator("select").selectOption(category);
  await person(page, "a", A);
  if (B) await person(page, "b", B);
  await nextPage(page);
  await page.waitForSelector("text=MBTI", { timeout: 30000 });
  await nextPage(page);
  // 세운은 「읽고 싶은 한 해」 한 장을 더 지난다(기본 해 그대로).
  const checkout = page.locator("[data-book-checkout]");
  await checkout.or(page.getByRole("heading", { name: "읽고 싶은 한 해" })).first().waitFor({ timeout: 60000 });
  if (!(await checkout.count())) await nextPage(page);
  await page.waitForSelector("[data-book-checkout]", { timeout: 60000 });
  await page.waitForTimeout(700);
  await blur(page);
}
async function receiptShot(page, name, label) {
  await page.evaluate(() => { const d = document.querySelector("[data-paid-toc]"); if (d) d.open = true; });
  await page.waitForTimeout(200);
  const flags = await page.evaluate(() => ({
    toc: [...document.querySelectorAll("[data-paid-toc] li")].map(l => l.textContent), tocKey: document.querySelector("[data-paid-toc]")?.getAttribute("data-paid-toc") ?? null,
    tocNote: document.querySelector("[data-paid-toc-note]")?.textContent ?? null, v5Chapters: Boolean(document.querySelector("[data-book-chapters]:not([data-paid-toc])")),
    aiLine: document.querySelector("[data-ai-notice]")?.textContent ?? null, locked: document.querySelector("[data-consents-locked]") ? getComputedStyle(document.querySelector("[data-consents-locked]")).opacity : null,
    lockedPointer: document.querySelector("[data-consents-locked] input") ? getComputedStyle(document.querySelector("[data-consents-locked] input")).pointerEvents : null,
    block: document.querySelector("[data-paid-adult-block]")?.textContent ?? null,
  }));
  const hidden = await withStyle(page, RECEIPT_UNROLL_CSS, async () => { const h = await barHidden(page); await page.locator("[data-book-checkout]").screenshot({ path: join(OUT, `${name}-${label}-receipt.png`) }); return h; });
  await page.evaluate(() => document.querySelector("[data-paid-toc]")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(OUT, `${name}-${label}-first.png`) });
  report.push({ name: `${name}-${label}`, barHiddenInElement: hidden, ...flags });
}
async function receipts(page, label) {
  // CAPTURE_ONLY=r1 … r5 이면 그 주문서만.
  const want = n => !process.env.CAPTURE_ONLY || process.env.CAPTURE_ONLY === n;
  if (want("r1")) { await toReceipt(page, "saju-mbti-full", { name: "유나", date: "1990-05-10" }); await receiptShot(page, "r1-receipt-full-adult", label); }
  if (want("r2")) { await toReceipt(page, "compatibility", { name: "엄마", date: "1972-06-18" }, { name: "하늘", date: "2001-03-02", gender: "MALE" }, "parentChild"); await receiptShot(page, "r2-receipt-compat-parentChild", label); }
  if (want("r3")) { await toReceipt(page, "annual-fortune", { name: "유나", date: "1990-05-10" }); await receiptShot(page, "r3-receipt-annual", label); }
  if (want("r4")) { await toReceipt(page, "saju-mbti-full", { name: "하늘", date: "2010-05-05" }); await receiptShot(page, "r4-receipt-under19", label); }
  if (!want("r5")) return;
  // c: 대운 · 음력 1985-12-20(여) · 시간 모름 → 시간대 묻기 — 부산 · 서울.
  for (const [sido, city, tag] of [["부산", "21", "busan"], ["서울", null, "seoul"]]) {
    await openIntro(page, "major-fortune");
    await person(page, "a", { name: "유나", date: "1985-12-20", cal: "lunar", sido, city, time: "unknown" });
    await nextPage(page);
    const alert = page.locator('main [role="alert"]', { hasText: "계산할 수 있는 시간대" });
    await alert.waitFor({ timeout: 30000 });
    await alert.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(OUT, `r5-major-slots-${tag}-${label}.png`) });
    report.push({ name: `r5-major-slots-${tag}-${label}`, message: await alert.textContent() });
  }
}

async function shoot(browserType, label, ctxOpts) {
  const browser = await browserType.launch();
  const ctx = await browser.newContext(ctxOpts);
  // 개발 서버 표시(Next.js 개발 배지)는 운영 화면에 없다 — 캡처에서 뺀다.
  await ctx.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = "nextjs-portal { display: none !important; }"; document.head.append(st); }));
  const page = await ctx.newPage();
  try {
    if (what === "all" || what === "readers") for (const r of READERS.filter(x => !process.env.CAPTURE_ONLY || x.name === process.env.CAPTURE_ONLY)) { try { await readerBook(page, label, r); } catch (e) { report.push({ name: `${r.name}-${label}`, error: String(e).slice(0, 300) }); } }
    if (what === "all" || what === "receipts") { try { await receipts(page, label); } catch (e) { report.push({ name: `receipts-${label}`, error: String(e).slice(0, 300) }); } }
  } finally { await browser.close(); }
}
await shoot(webkit, "iphone", { ...devices["iPhone 13"] });
await shoot(chromium, "desktop", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
writeFileSync(process.argv[2] ?? "/dev/stdout", JSON.stringify(report, null, 1));

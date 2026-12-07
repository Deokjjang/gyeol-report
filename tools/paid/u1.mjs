/**
 * U1 묶음(P-4d 답 3장 · P4-design 8절, 호출 0): 덕짱이 5분에 볼 첫 시안 — 지금 코드로 아이폰(WebKit iPhone 13, DPR 3)에서 읽는 차례대로 찍는다.
 * - 화면은 개발 서버(로컬)의 검수 경로만 쓴다: 상품 소개 · 입력 · 주문서 = /dev/paid-intro(운영 스위치 PAID_V1_PRODUCTS는 그대로 빈 배열),
 *   열람 · 결과지 = /dev/paid-reader(로컬 저장본 .cache/paid/reader — tools/paid/reader-fixtures.ts), 대기 · 서재 · 완성 알림 = tools/paid/p4d-waiting.ts(대역 작가 e2e)가 찍은 그림.
 * - 개발 표시(Next 개발 배지 · 「Issue」 표)는 찍을 때 숨긴다(nextjs-portal). 첫 방문 광고 측정 안내 카드는 닫고 찍는다.
 * - 첫 화면 그림은 손님이 처음 보는 그대로(고정 쪽 막대 포함), 긴 화면(입력 · 주문서 · 결과지)은 막대를 숨기고 스크롤 상자를 펼쳐 끝까지 찍는다.
 * 쓰기(개발 서버 다른 창: PORT=3230 pnpm dev:v5):
 *   node tools/paid/u1.mjs prep <폴더>/<before|after>       — P-4d 답 1 · 2장 전후: 세운 「달마다」 · 대운 시간 모름(결과지 사실 표 · 만세력) 아이폰 · 데스크톱 + 기계 점검
 *   node tools/paid/u1.mjs u1 <U1 폴더> <대기 e2e 폴더>      — U1 그림 21장 · index.html · u1.json
 */
import { createRequire } from "node:module";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const ROOT = new URL("../..", import.meta.url).pathname;
const require = createRequire(join(ROOT, "package.json"));
const { webkit, chromium, devices } = require("playwright-core");
const HOST = process.env.CAPTURE_HOST ?? "http://localhost:3230";
const [mode, OUT, WAITING] = process.argv.slice(2);
if (!["prep", "u1"].includes(mode) || !OUT || (mode === "u1" && !WAITING)) { console.error("쓰기: node tools/paid/u1.mjs prep <폴더> | u1 <U1 폴더> <대기 e2e 폴더>"); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const report = [];

// ── 공통 ──────────────────────────────────────────────────────────────
const BAR_CSS = 'nav[aria-label="입력 페이지"], nav[aria-label="책 읽기 위치"] { display: none !important; }';
const READER_UNROLL = `${BAR_CSS} [data-book-report] > section { height: auto !important; overflow: visible !important; } [data-book-report] [role="region"][aria-label="책 내용"] { height: auto !important; overflow: visible !important; }`;
const INPUT_UNROLL = `${BAR_CSS} main section:has(> [role="region"][aria-label="책 입력"]) { height: auto !important; overflow: visible !important; } [role="region"][aria-label="책 입력"] { height: auto !important; overflow: visible !important; }`;
async function withStyle(page, css, fn) {
  const tag = await page.addStyleTag({ content: css });
  try { await page.waitForTimeout(200); return await fn(); } finally { await tag.evaluate(e => e.remove()); }
}
async function dismiss(page) { const later = page.getByRole("button", { name: "닫기(나중에 정하기)" }); if (await later.count()) { await later.first().click(); await page.waitForTimeout(300); } }
/** 개발 표시가 화면에 남았는지(숨김 확인) · 문서 가로 넘침. */
const devMarks = page => page.evaluate(() => ({ devBadgeVisible: [...document.querySelectorAll("nextjs-portal")].some(e => getComputedStyle(e).display !== "none"), docOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth }));
const pngSize = file => { const b = readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
async function newPage(browserType, ctxOpts) {
  const browser = await browserType.launch(), ctx = await browser.newContext(ctxOpts);
  // 개발 서버 표시(Next.js 개발 배지 · 「Issue」 표)는 운영 화면에 없다 — 찍을 때 뺀다.
  await ctx.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = "nextjs-portal { display: none !important; }"; document.head.append(st); }));
  return { browser, page: await ctx.newPage() };
}
const IPHONE = { ...devices["iPhone 13"] }, DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

// ── 열람(로컬 저장본) ─────────────────────────────────────────────────
async function waitTurn(page) { await page.waitForTimeout(800); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(150); }
async function openBook(page, fixture) {
  await page.goto(`${HOST}/dev/paid-reader?book=${fixture}`, { waitUntil: "load", timeout: 180000 });
  await page.waitForSelector("[data-book-report]", { timeout: 120000 });
  await page.waitForTimeout(1200); await dismiss(page);
}
async function toTarget(page, target) {
  if (target === "cover") return;
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await page.waitForSelector(`[data-target-chapter="${target}"]`, { timeout: 15000 });
  await page.locator(`[data-target-chapter="${target}"]`).click();
  await waitTurn(page);
}
const chaptersOf = fixture => JSON.parse(readFileSync(join(ROOT, ".cache/paid/reader", `${fixture}.json`), "utf8")).draft.chapters;
/** 결과지 쪽 사실 표 기계 점검: 표 상자 가로 넘침 · 행마다 줄 수 · 굵은 행 · 표 밑 줄 · 「원국과 관계」 자리. */
const factsMetrics = page => page.evaluate(() => {
  const sec = document.querySelector("[data-sheet-facts]");
  if (!sec) return { facts: null };
  const wrap = sec.querySelector("table")?.parentElement, table = sec.querySelector("table");
  const lineH = el => parseFloat(getComputedStyle(el).lineHeight) || 20;
  const rows = [...(table?.querySelectorAll("tbody tr") ?? [])].filter(tr => getComputedStyle(tr).display !== "none").map(tr => {
    const cells = [...tr.children], h = Math.max(...cells.map(c => c.getBoundingClientRect().height - parseFloat(getComputedStyle(c).paddingTop) - parseFloat(getComputedStyle(c).paddingBottom)));
    return { below: tr.hasAttribute("data-below"), strong: tr.hasAttribute("data-strong"), head: (cells[0]?.textContent ?? "").trim().slice(0, 24), lines: Math.round(h / lineH(cells[0])), text: tr.textContent.trim().slice(0, 60) };
  });
  const head = [...(table?.querySelectorAll("thead th") ?? [])].filter(th => getComputedStyle(th).display !== "none").map(th => th.textContent.trim());
  return { facts: { title: sec.querySelector("h2,h3")?.textContent ?? null, head, wrap: wrap ? `${wrap.clientWidth}/${wrap.scrollWidth}` : null, wrapOverflowX: wrap ? wrap.scrollWidth > wrap.clientWidth + 1 : null,
    rows: rows.length, maxLines: Math.max(0, ...rows.filter(r => !r.below).map(r => r.lines)), belowRows: rows.filter(r => r.below).length, strong: rows.filter(r => r.strong).map(r => r.head), first: rows[0] ?? null, second: rows[1] ?? null,
    notes: [...sec.querySelectorAll("p")].map(p => p.textContent.trim()), height: Math.round(sec.getBoundingClientRect().height) } };
});
const manseLines = page => page.evaluate(() => [...(document.querySelector('[data-sheet-block="manse"]')?.querySelectorAll("dd") ?? [])].map(d => d.textContent.trim()).filter(t => /태어난 시간/.test(t)));

// ── prep: P-4d 답 1 · 2장 전후 ─────────────────────────────────────────
async function prep() {
  const BOOKS = [["annual-months", "c3-annual-P2-2027"], ["major-unknown", "u1-major-P3"]];
  for (const [label, type, opts] of [["iphone", webkit, IPHONE], ["desktop", chromium, DESKTOP]]) {
    const { browser, page } = await newPage(type, opts);
    try {
      for (const [name, fixture] of BOOKS) {
        await openBook(page, fixture); await toTarget(page, "paid-sheet");
        await page.screenshot({ path: join(OUT, `${name}-${label}-first.png`) });
        const m = await withStyle(page, READER_UNROLL, async () => {
          await page.locator("[data-sheet-facts]").screenshot({ path: join(OUT, `${name}-${label}-facts.png`) });
          if (name === "major-unknown") await page.locator('[data-sheet-block="manse"]').screenshot({ path: join(OUT, `${name}-${label}-manse.png`) });
          return { ...(await factsMetrics(page)), manseTimeLines: await manseLines(page), ...(await devMarks(page)) };
        });
        report.push({ name: `${name}-${label}`, fixture, ...m });
        console.log(`찍음 ${name}-${label}`);
      }
    } finally { await browser.close(); }
  }
}

// ── u1: 그림 21장 ─────────────────────────────────────────────────────
const shots = [];
async function save(page, n, slug, caption, how, extra = {}) {
  const file = `${n}-${slug}.png`, path = join(OUT, file);
  // 요소 그림은 둘레 12px을 같이 찍는다(글이 그림 가장자리에 붙지 않게).
  if (how.element) await withStyle(page, how.css, async () => {
    const box = await page.locator(how.element).boundingBox(), [sx, sy] = await page.evaluate(() => [window.scrollX, window.scrollY]), M = 12;
    const x = Math.max(0, box.x + sx - M), y = Math.max(0, box.y + sy - M);
    await page.screenshot({ path, fullPage: true, clip: { x, y, width: box.width + (box.x + sx - x) + M, height: box.height + (box.y + sy - y) + M } });
  });
  else await page.screenshot({ path });
  const marks = await devMarks(page);
  shots.push({ n, file, caption, ...pngSize(path), ...marks, ...extra });
  console.log(`찍음 ${file}`);
}
async function openIntro(page, slug, q = "") {
  await page.goto(`${HOST}/dev/paid-intro?product=${slug}${q}`, { waitUntil: "load", timeout: 120000 });
  await page.waitForSelector("[data-paid-intro], [data-paid-measure-gate]", { timeout: 60000 });
  await page.waitForTimeout(900); await dismiss(page);
}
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
  if (o.time === "unknown") await page.locator(`input[name="${prefix}-precision"]`).nth(2).check();
  else if (o.time === "approx") { await page.locator(`input[name="${prefix}-precision"]`).nth(1).check(); await page.selectOption(`#${prefix}-birthTime`, { index: o.slot ?? 5 }); }
  else { await page.locator(`input[name="${prefix}-precision"]`).nth(0).check(); await page.fill(`#${prefix}-birthTime`, o.time ?? "10:00"); }
}
const blur = page => page.evaluate(() => document.activeElement?.blur());
const nextPage = async page => { await page.getByRole("button", { name: /다음 페이지/ }).click(); await page.waitForTimeout(800); };
const INPUT_REGION = '[role="region"][aria-label="책 입력"]';
/**
 * 주문서의 개발 검수 전용 표시를 운영 화면 꼴로(BookCheckout.tsx: internal일 때만 쿠폰 칸 · 「모의 결제 · 책 발행」 — 운영은 쿠폰 칸 없음 · 「결제하기」).
 * 화면 코드는 바꾸지 않고 찍을 때만 감춘다/바꾼다. 무엇을 했는지 돌려준다(u1.json).
 */
const prodCheckout = page => page.evaluate(() => {
  const done = [];
  for (const f of document.querySelectorAll("[data-book-checkout] fieldset")) if (f.querySelector(":scope > legend")?.textContent?.trim() === "쿠폰") { f.style.display = "none"; done.push("쿠폰 칸(개발 전용) 감춤"); }
  for (const b of document.querySelectorAll("[data-book-checkout] button")) if (/^모의 결제 · 책 발행/.test(b.textContent.trim())) { b.textContent = "결제하기 →"; done.push("「모의 결제 · 책 발행 →」 → 운영 글 「결제하기 →」"); }
  return done;
});

async function u1() {
  const { browser, page } = await newPage(webkit, IPHONE);
  try {
    // 01~03 상품 소개 첫 화면
    for (const [n, slug, name] of [["01", "saju-mbti-full", "종합"], ["02", "compatibility", "궁합"], ["03", "annual-fortune", "세운"]]) {
      await openIntro(page, slug);
      await save(page, n, `intro-${slug}`, `상품 소개 — ${name} 첫 화면`, {}, { url: `/dev/paid-intro?product=${slug}` });
    }
    // 04 측정 없음 안내(첫 화면)
    await openIntro(page, "saju-mbti-full", "&measure=none");
    await save(page, "04", "measure-none", "측정 없음 안내 — 종합 첫 화면(측정 기록이 없는 회원)", {}, { url: "/dev/paid-intro?product=saju-mbti-full&measure=none", gate: await page.locator("[data-paid-measure-gate]").count() });
    // 05 입력: 나(음력 · 시간 대략)
    await openIntro(page, "saju-mbti-full");
    await person(page, "a", { name: "유나", date: "1990-04-16", cal: "lunar", time: "approx" }); await blur(page);
    await save(page, "05", "input-me-lunar-approx", "입력 — 나(음력 · 출생시간 대략, 종합)", { element: INPUT_REGION, css: INPUT_UNROLL }, { slot: await page.locator("#a-birthTime option:checked").textContent() });
    // 06 입력: 궁합(나 · 상대)
    await openIntro(page, "compatibility");
    await person(page, "a", { name: "유나", date: "1990-05-10" });
    await person(page, "b", { name: "민재", date: "1991-02-03", gender: "MALE", time: "unknown" }); await blur(page);
    await save(page, "06", "input-compat", "입력 — 궁합(나 · 상대)", { element: INPUT_REGION, css: INPUT_UNROLL });
    // 07 주문서(성인 · 종합) 전체
    await openIntro(page, "saju-mbti-full");
    await person(page, "a", { name: "유나", date: "1990-05-10" });
    await nextPage(page); await page.waitForSelector("text=MBTI", { timeout: 30000 }); await nextPage(page);
    await page.waitForSelector("[data-book-checkout]", { timeout: 60000 }); await page.waitForTimeout(700); await blur(page);
    await page.evaluate(() => { const d = document.querySelector("[data-paid-toc]"); if (d) d.open = true; });
    const devOnly = await prodCheckout(page);
    await save(page, "07", "checkout-adult-full", "주문서 — 성인 · 종합 전체(대표 목차 펼침)", { element: "[data-book-checkout]", css: INPUT_UNROLL }, { adultBlock: await page.locator("[data-paid-adult-block]").count(), devOnlyHidden: devOnly });
    // 08~12 대기 · 서재 · 완성 알림(대역 작가 e2e 그림 — 아이폰)
    for (const [n, from, slug, caption] of [
      ["08", "01-start-0ch-iphone-first.png", "waiting-0ch", "대기 — 0장(결제 직후 · 「책 쓰기」 · 결과지 먼저 보기 단추)"],
      ["09", "02-sheet-open-iphone-full.png", "waiting-sheet-open", "대기 — 결과지 먼저 보기 펼침(쪽 전체)"],
      ["10", "05-delay-12min-iphone-first.png", "waiting-12min", "대기 — 12분(「평소보다 조금 더 걸리고 있어요」)"],
      ["11", "04-library-card-making-iphone-first.png", "library-making", "서재 — 만드는 중 카드(n/{장 수}장)"],
      ["12", "10-shelf-toast-iphone-first.png", "shelf-done-toast", "진열대 — 완성 알림(「책이 다 됐어요 · 펼치기」)"]]) {
      const file = `${n}-${slug}.png`; copyFileSync(join(WAITING, from), join(OUT, file));
      shots.push({ n, file, caption, from: `${WAITING}/${from}`, ...pngSize(join(OUT, file)) }); console.log(`옮김 ${file} ← ${from}`);
    }
    // 13~18 열람(종합 r6 P1 — 로컬 저장본)
    const BOOK = "r6-P1-C4", chapters = chaptersOf(BOOK), engine = chapters.find(c => c.id === "myeongri"), consult = chapters.find(c => c.id.startsWith("consult-"));
    await openBook(page, BOOK);
    for (const [n, slug, target, caption, full] of [
      ["13", "read-cover", "cover", "열람(종합) — 표지", false],
      ["14", "read-sheet", "paid-sheet", "열람(종합) — 결과지(쪽 전체)", true],
      ["15", "read-ch1", "chapter-1", "열람(종합) — 1장", false],
      ["16", "read-engine-myeongri", `chapter-${engine.n}`, `열람(종합) — 엔진 장(명리) ${engine.n}장`, false],
      ["17", "read-consult", `chapter-${consult.n}`, `열람(종합) — 컨설팅 장 ${consult.n}장`, false],
      ["18", "read-back", "back", "열람(종합) — 뒷장", false]]) {
      if (target === "back") { await toTarget(page, `chapter-${chapters.at(-1).n}`); await page.getByRole("button", { name: "다음 페이지" }).click(); await waitTurn(page); }
      else await toTarget(page, target);
      await save(page, n, slug, caption, full ? { element: "[data-book-report] > section", css: READER_UNROLL } : {}, { book: BOOK, page: await page.evaluate(() => document.querySelector('[role="region"][aria-label="책 내용"]')?.getAttribute("data-page") ?? null) });
    }
    // 19~21 결과지(궁합 쪽 전체 · 세운 「달마다」 · 대운 「14년 흐름」)
    await openBook(page, "c1-compat-love-P1xP2-A"); await toTarget(page, "paid-sheet");
    await save(page, "19", "sheet-compat", "결과지 — 궁합(나 · 상대 · 궁합 점수, 쪽 전체)", { element: "[data-book-report] > section", css: READER_UNROLL }, { book: "c1-compat-love-P1xP2-A" });
    for (const [n, slug, book, caption] of [["20", "sheet-annual-months", "c3-annual-P2-2027", "결과지 — 세운 「달마다」(해 줄 · 13달)"], ["21", "sheet-major-14y-time-unknown", "u1-major-P3", "결과지 — 대운 「14년 흐름」(시간 모름 줄)"]]) {
      await openBook(page, book); await toTarget(page, "paid-sheet");
      const m = await withStyle(page, READER_UNROLL, () => factsMetrics(page));
      await save(page, n, slug, caption, { element: "[data-sheet-facts]", css: READER_UNROLL }, { book, ...m });
    }
  } finally { await browser.close(); }
  writeFileSync(join(OUT, "u1.json"), JSON.stringify(shots, null, 1));
  writeFileSync(join(OUT, "index.html"), indexHtml(shots));
}

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** 한 장에 모아 보기: 그림은 아이폰 폭(390px)으로 두 칸씩, 누르면 원래 크기. 바깥 파일을 부르지 않는다(같은 폴더의 그림만). */
function indexHtml(list) {
  const fig = s => { const tall = s.h / s.w * 390 > 1500; return `<figure id="u${s.n}"><a href="${esc(s.file)}" target="_blank" rel="noopener"${tall ? ' class="tall"' : ""}><img src="${esc(s.file)}" width="390" height="${Math.round(s.h / s.w * 390)}" alt="${esc(`${s.n} ${s.caption}`)}" loading="lazy"></a><figcaption><b>${esc(s.n)}</b> ${esc(s.caption)}${tall ? ` <small>(긴 그림 ${Math.round(s.h / s.w * 390)}px — 눌러서 전체)</small>` : ""}</figcaption></figure>`; };
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>U1 — paid v1 첫 시안</title>
<style>
body{margin:0;padding:28px 24px 60px;background:#f2f2ef;color:#111;font:14px/1.6 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}
h1{font-size:20px;margin:0 0 4px}p.lead{margin:0 0 24px;color:#555;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(2,390px);gap:32px 28px;align-items:start}
@media(max-width:860px){.grid{grid-template-columns:390px}}
figure{margin:0;background:#fff;border:1px solid #bbb}
figure a{display:block}figure a.tall{max-height:1500px;overflow:hidden;position:relative}
figure a.tall::after{content:"";position:absolute;left:0;right:0;bottom:0;height:60px;background:linear-gradient(#fff0,#fff)}
img{display:block;width:390px;height:auto}
figcaption{padding:8px 12px 10px;border-top:1px solid #ddd;font-size:13px}figcaption b{margin-right:6px}figcaption small{color:#666}
</style></head><body>
<h1>U1 — paid v1 첫 시안 (아이폰 · 읽는 차례)</h1>
<p class="lead">WebKit iPhone 13(390px). 로컬 개발 서버 · 로컬 저장본 · 대역 작가로 찍음(호출 0). 그림을 누르면 원래 크기로 열립니다. 글은 U1.md.</p>
<div class="grid">
${list.map(fig).join("\n")}
</div>
</body></html>
`;
}

if (mode === "prep") await prep(); else await u1();
if (mode === "prep") writeFileSync(join(OUT, "prep.json"), JSON.stringify(report, null, 1));
console.log("끝");

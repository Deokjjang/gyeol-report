/**
 * ORD-1 · INT-4.1 출생 시간 확인 창 캡처(개발 서버 · 호출 0): 아이폰 WebKit(iPhone 13, 390×844, DPR 3).
 * 신년운(paid annual) 주문서까지 가서 「모의 결제 · 책 발행」을 누르면 뜨는 확인 창을 찍는다 — 창에서 「진행」은 누르지 않는다(발행 안 함).
 * INT-4.1: 창은 한 번(시진 고르기 단계 없음).
 *   A  : 1990-05-10 서울 · 시간 모름 (엔진이 6자로 정함) → A 글 · Esc = 창만 닫힘
 *   B  : 1990-02-04 서울 · 시간 모름 (입춘 날 · 시간 없이 못 정함) → 임의(정오) 글 · × = 창만 닫힘 · 다시 열고 [시간 넣기] = 주문서 첫 쪽 출생 시간 칸 초점
 * 쓰기: node tools/paid/ord1-capture.mjs <보고 json>  (CAPTURE_HOST, 기본 http://localhost:3230 · CAPTURE_OUT, 기본 ~/Desktop/gyeol-review/paid-01/INT-4.1)
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const ROOT = new URL("../..", import.meta.url).pathname;
const require = createRequire(join(ROOT, "package.json"));
const { webkit, devices } = require("playwright-core");
const OUT = process.env.CAPTURE_OUT ?? join(process.env.HOME, "Desktop/gyeol-review/paid-01/INT-4.1");
const HOST = process.env.CAPTURE_HOST ?? "http://localhost:3230";
mkdirSync(OUT, { recursive: true });
const report = [];

const BASE = `${HOST}/dev/paid-intro?product=`;
async function dismiss(page) { const later = page.getByRole("button", { name: "닫기(나중에 정하기)" }); if (await later.count()) { await later.first().click(); await page.waitForTimeout(300); } }
async function openIntro(page, slug) { await page.goto(BASE + slug, { waitUntil: "load", timeout: 120000 }); await page.waitForSelector("[data-paid-intro], [data-paid-measure-gate]", { timeout: 60000 }); await page.waitForTimeout(900); await dismiss(page); }
const blur = page => page.evaluate(() => document.activeElement?.blur());
async function person(page, prefix, o) {
  await page.fill(`#${prefix}-name`, o.name);
  await page.selectOption(`#${prefix}-gender`, o.gender ?? "FEMALE");
  await page.locator(`input[name="${prefix}-calendar"]`).nth(0).check();
  await page.fill(`#${prefix}-birthDate`, o.date);
  await page.selectOption(`#${prefix}-birthPlace`, o.sido ?? "서울");
  await page.locator(`input[name="${prefix}-precision"]`).nth(2).check();
}
const nextPage = async page => { await page.getByRole("button", { name: /다음 페이지/ }).click(); await page.waitForTimeout(800); };
async function toReceipt(page, A) {
  await openIntro(page, "annual-fortune");
  await person(page, "a", A);
  await nextPage(page);
  await page.waitForSelector("text=MBTI", { timeout: 30000 });
  await nextPage(page);
  const checkout = page.locator("[data-book-checkout]");
  await checkout.or(page.getByRole("heading", { name: "읽고 싶은 한 해" })).first().waitFor({ timeout: 60000 });
  if (!(await checkout.count())) await nextPage(page);
  await page.waitForSelector("[data-book-checkout]", { timeout: 60000 });
  await page.waitForTimeout(700);
  await blur(page);
}
async function order(page) {
  await page.locator("[data-book-checkout] label", { hasText: "전체 동의" }).locator("input").check();
  const button = page.getByRole("button", { name: /모의 결제 · 책 발행/ });
  await button.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find(x => /모의 결제 · 책 발행/.test(x.textContent ?? "")); return b && !b.disabled; }, null, { timeout: 60000 });
  await button.click();
  await page.waitForSelector("[data-birth-confirm]", { timeout: 30000 });
  await page.waitForTimeout(600);
}
// 창 점검: 대화상자 · 초점 · 설명 연결 · 390 넘침 · 버튼 크기 · 「임의」 글자 크기.
const facts = page => page.evaluate(() => {
  const box = document.querySelector("[data-birth-confirm]");
  const dialog = box?.tagName === "DIALOG" ? box : box?.closest("dialog");
  const d = dialog ?? box, a = document.activeElement;
  const desc = d?.getAttribute("aria-describedby"), descEl = desc ? document.getElementById(desc) : null;
  const label = d?.getAttribute("aria-labelledby"), labelEl = label ? document.getElementById(label) : null;
  const r = d?.getBoundingClientRect();
  const wide = [...(d?.querySelectorAll("*") ?? [])].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > window.innerWidth + 1 || q.left < -1); }).map(e => e.tagName.toLowerCase());
  const strong = d?.querySelector("strong, b, [class*='arbitrary']"), body = descEl ?? d?.querySelector("p");
  const sel = d?.querySelector("select"), opts = sel ? [...sel.options].map(o => `${o.textContent}${o.disabled ? " (막힘)" : ""}`) : [];
  return {
    element: dialog ? "dialog" : null, open: dialog?.open ?? false, modal: dialog ? dialog.matches(":modal") : false,
    title: labelEl?.textContent ?? d?.getAttribute("aria-label") ?? null, describedBy: desc, description: descEl?.textContent ?? null,
    focusInside: Boolean(d && a && d.contains(a)), focused: a ? `${a.tagName.toLowerCase()}${a.textContent ? ` 「${a.textContent.trim().slice(0, 30)}」` : ""}` : null,
    buttons: [...(d?.querySelectorAll("button") ?? [])].map(b => ({ text: (b.textContent ?? "").trim() || b.getAttribute("aria-label"), h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width), disabled: b.disabled })),
    slotOptions: opts, slotLabel: sel ? (sel.labels?.[0]?.childNodes[0]?.textContent ?? null) : null,
    dialogBox: r ? { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) } : null,
    viewport: window.innerWidth, docOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth, outside: [...new Set(wide)],
    arbitrary: strong ? { text: strong.textContent, size: parseFloat(getComputedStyle(strong).fontSize), weight: getComputedStyle(strong).fontWeight, bodySize: body ? parseFloat(getComputedStyle(body).fontSize) : null } : null,
  };
});
async function shot(page, name) {
  const box = page.locator("[data-birth-confirm]");
  await page.screenshot({ path: join(OUT, `${name}-screen.png`) });
  await box.screenshot({ path: join(OUT, `${name}-sheet.png`) });
  report.push({ name, ...(await facts(page)) });
}

const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"] });
await ctx.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = "nextjs-portal { display: none !important; }"; document.head.append(st); }));
// 밖으로 나가는 요청은 모두 막고 적는다(개발 화면의 분석 스크립트 등 — 호출 0).
const requests = new Set();
await ctx.route("**/*", route => { const u = new URL(route.request().url()); if (u.host === new URL(HOST).host || u.protocol === "data:" || u.protocol === "blob:") return route.continue(); requests.add(u.host); return route.abort(); });
const page = await ctx.newPage();
try {
  // A
  await toReceipt(page, { name: "유나", date: "1990-05-10" });
  await order(page);
  await shot(page, "a-time-unknown");
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  report.push({ name: "a-escape", dialogGone: (await page.locator("[data-birth-confirm]").count()) === 0, payPick: (await page.locator("[data-pay-methods]").count()) > 0 });
  // B 임의(창 한 번 — 바로 정오 글)
  await toReceipt(page, { name: "민재", date: "1990-02-04", gender: "MALE" });
  await order(page);
  await shot(page, "b-noon");
  await page.getByRole("button", { name: "확인 창 닫기" }).click(); await page.waitForTimeout(400);
  report.push({ name: "b-close", dialogGone: (await page.locator("[data-birth-confirm]").count()) === 0, stillReceipt: (await page.locator("[data-book-checkout]").count()) > 0, payPick: (await page.locator("[data-pay-methods]").count()) > 0 });
  // [시간 넣기] → 주문서 첫 쪽 출생 시간 칸(정확)에 초점(결제 없음).
  await order(page);
  await page.getByRole("button", { name: "시간 넣기" }).click(); await page.waitForTimeout(800);
  report.push({ name: "b-enter-time", dialogGone: (await page.locator("[data-birth-confirm]").count()) === 0, receiptGone: (await page.locator("[data-book-checkout]").count()) === 0,
    focused: await page.evaluate(() => document.activeElement?.id ?? null), exactChecked: await page.locator('input[name="a-precision"]').nth(0).isChecked(), hash: await page.evaluate(() => location.hash) });
  await page.screenshot({ path: join(OUT, "b-enter-time-screen.png") });
} catch (e) {
  report.push({ error: String(e).slice(0, 500) });
  await page.screenshot({ path: join(OUT, "error.png") }).catch(() => {});
} finally { await browser.close(); }
report.push({ name: "blocked-external-hosts", hosts: [...requests] });
writeFileSync(process.argv[2] ?? "/dev/stdout", JSON.stringify(report, null, 1));

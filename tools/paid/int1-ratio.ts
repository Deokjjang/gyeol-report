/**
 * INT-1 6 — 글 / 그림 비율 측정기(호출 0 · 개발 서버). /dev/book-v2 신년운 시안(유나 P1 · 민재 P2)을 390×844(@2x · 움직임 줄이기 · ?tier=off)로 열어
 * 장(section[data-ch])마다 블록(data-block) 높이를 재고 interpRules.chapterShare로 「해설 · 해석 문단(lead · text) 높이 ÷ 장 높이」를 낸다. 목표 60~70%(관문 아님 — 기준선).
 *  - 블록 안의 블록은 바깥 블록만 센다. 근거 접기(details) · 장 머리(header) · 「시안 글」 표시는 따로, 나머지는 빈틈(간격 · 여백 · 칩 줄 · 카드 틀).
 *  - 화면 강조도 센다: 해설 블록 안 <strong> · <u> 수, 결론 줄(lead — CSS 굵게 문장 전체) 수.
 *  - 그림 안 해석 글(1장 운 타일 줄 — data-text-in-figure)은 그림에서 떼어 「그림 안 글」로 따로 센다(과제 기준 비율에는 넣지 않고 참고 비율에만).
 *  - 비율 캡처: 글(분홍 칠) · 그림 안 글(분홍 테두리) · 그림 · 표(하늘) · 해 볼 것(노랑)을 얹어 장마다 한 장(jpeg — 장 목차 띠 · 개발 표시는 숨김).
 * LAY-1: 소제목(data-block="sub")은 「소제목」으로 따로(내용 분모에는 넣고 글 분자에는 넣지 않는다) · 장마다 본문 시각 자료 수(VISUAL_BLOCKS 맨 바깥 블록 — 타로 카드(data-tarot · 애시드 카드) 뺌)를 세어
 *  interpRules.visualProblems로 1개 넘는 장을 오류로 낸다(ratio.json visualProblems). 결론 줄은 블록 수(leads)와 화면 글자 굵기 700 이상인 수(leadsBold — LAY-1에서 CSS 굵게를 껐는지)를 따로 센다.
 * 실행: (개발 서버 next dev -p 3241) pnpm exec tsx tools/paid/int1-ratio.ts --host http://localhost:3241 --out <폴더>
 * 출력: <폴더>/ratio.json · <폴더>/ratio/<P1|P2>-chNN.jpg (R-2: --people R2C,R2A)
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chapterShare, SHARE_KIND, VISUAL_BLOCKS, visualProblems, type ShareBlock, type ShareChapter, type ShareKind, type ShareResult } from "@/lib/paid/v2/interpRules";
import type { Section } from "@/lib/paid/v2/sections";

const require = createRequire(join(process.cwd(), "package.json"));
const { webkit } = require("playwright-core") as typeof import("playwright-core");

type Raw = { n: number; section: Section; h: number; blocks: { kind: string; h: number; inner?: number }[]; header: number; why: number; draft: number; strong: number; under: number; leads: number; leadsBold?: number; visuals?: number; subs?: number };
export type RatioRow = ShareResult & { readonly dom: { readonly strong: number; readonly under: number; readonly leads: number; readonly leadsBold: number; readonly visuals: number; readonly subs: number } };

const OVERLAY = `
[data-block="lead"], [data-block="text"] { outline: 2px solid #FF3D8B !important; background: rgba(255, 61, 139, 0.22) !important; }
[data-block="figure"], [data-block="list"], [data-block="quote"], [data-block="share"] { outline: 2px dashed #4FD1FF !important; background: rgba(79, 209, 255, 0.14) !important; }
[data-block="tip"] { outline: 2px dotted #FFD400 !important; background: rgba(255, 212, 0, 0.16) !important; }
[data-block="sub"] { outline: 2px solid #7CFFB2 !important; background: rgba(124, 255, 178, 0.12) !important; }
[data-text-in-figure] { outline: 2px solid #FF3D8B !important; }
nav[aria-label="장 목차"], nextjs-portal { visibility: hidden !important; }`;

/** 화면에서 장마다 블록 높이 — 브라우저 안에서 도는 글(tsx가 함수에 덧붙이는 도움 함수가 없게 글자로 둔다). */
const MEASURE_IN_PAGE = `(() => {
  const VISUAL = ${JSON.stringify(VISUAL_BLOCKS)};
  const out = [];
  for (const sec of Array.from(document.querySelectorAll("[data-ch]"))) {
    const inBlock = e => { const p = e.parentElement && e.parentElement.closest("[data-block]"); return !!p && sec.contains(p); };
    const h = e => e.getBoundingClientRect().height;
    const blocks = Array.from(sec.querySelectorAll("[data-block]")).filter(e => !inBlock(e)).map(e => ({ kind: e.dataset.block || "", h: h(e), inner: Array.from(e.querySelectorAll("[data-text-in-figure]")).reduce((n, x) => n + h(x), 0) }));
    const header = Array.from(sec.querySelectorAll(":scope > header")).reduce((n, e) => n + h(e), 0);
    const why = Array.from(sec.querySelectorAll("details")).filter(e => !inBlock(e) && !(e.parentElement && e.parentElement.closest("details"))).reduce((n, e) => n + h(e), 0);
    const draft = Array.from(sec.querySelectorAll("span[title]")).filter(e => !inBlock(e) && /^시안 글/.test(e.textContent || "")).reduce((n, e) => n + h(e), 0);
    const texts = Array.from(sec.querySelectorAll('[data-block="lead"], [data-block="text"]'));
    const top = Array.from(sec.querySelectorAll("[data-block]")).filter(e => !inBlock(e));
    const visuals = top.filter(e => VISUAL.includes(e.dataset.block || "") && !e.closest("[data-tarot]") && !e.querySelector("[data-tarot], [data-acid-card]")).length;
    out.push({
      n: Number(sec.dataset.ch), section: sec.dataset.section || "고정", h: h(sec), blocks, header, why, draft,
      strong: texts.reduce((n, e) => n + e.querySelectorAll("strong").length, 0), under: texts.reduce((n, e) => n + e.querySelectorAll("u").length, 0),
      leads: sec.querySelectorAll('[data-block="lead"]').length,
      leadsBold: Array.from(sec.querySelectorAll('[data-block="lead"]')).filter(e => Number(getComputedStyle(e).fontWeight) >= 700).length,
      visuals, subs: top.filter(e => e.dataset.block === "sub").length,
    });
  }
  return out;
})()`;

export function toShare(r: Raw): ShareChapter {
  // 그림 안 해석 글(1장 운 타일 줄 — data-text-in-figure)은 그림 높이에서 떼어 따로 센다.
  const blocks: ShareBlock[] = r.blocks.flatMap(b => { const k = (SHARE_KIND[b.kind] ?? "그림") as ShareKind, inner = b.inner ?? 0; return inner > 0 ? [{ kind: k, h: b.h - inner }, { kind: "그림 안 글" as const, h: inner }] : [{ kind: k, h: b.h }]; });
  blocks.push({ kind: "머리", h: r.header }, { kind: "근거 접기", h: r.why }, { kind: "표시", h: r.draft });
  return { n: r.n, section: r.section, h: r.h, blocks };
}

async function main() {
  const a = process.argv.slice(2), opt = (k: string) => (a.includes(k) ? a[a.indexOf(k) + 1] : undefined);
  const host = opt("--host") ?? "http://localhost:3241", out = opt("--out");
  if (!out) throw new Error("--out <폴더>");
  mkdirSync(join(out, "ratio"), { recursive: true });
  const browser = await webkit.launch();
  const res: Record<string, RatioRow[]> = {};
  try {
    // R-2: --people R2C,R2A(기본 P1,P2) — 개발 페이지 person 값 그대로.
    const people = (opt("--people") ?? "P1,P2").split(",").filter(Boolean);
    for (const person of people) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      await page.goto(`${host}/dev/book-v2?product=annual${person === "P1" ? "" : `&person=${person}`}&tier=off`, { waitUntil: "networkidle", timeout: 120_000 });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.waitForTimeout(600);
      const raw = (await page.evaluate(MEASURE_IN_PAGE)) as Raw[];
      if (!raw.length) throw new Error(`${person}: 장(data-ch)이 없다 — 시안 자료 · 개발 서버 확인`);
      res[person] = raw.map(r => ({ ...chapterShare(toShare(r)), dom: { strong: r.strong, under: r.under, leads: r.leads, leadsBold: r.leadsBold ?? r.leads, visuals: r.visuals ?? 0, subs: r.subs ?? 0 } }));
      await page.addStyleTag({ content: OVERLAY });
      await page.waitForTimeout(200);
      for (const r of raw) {
        const el = page.locator(`[data-ch="${r.n}"]`).first();
        await el.screenshot({ path: join(out, "ratio", `${person}-ch${String(r.n).padStart(2, "0")}.jpg`), type: "jpeg", quality: 70 });
      }
      await ctx.close();
    }
  } finally { await browser.close(); }
  const vis = Object.fromEntries(Object.entries(res).map(([p, rows]) => [p, visualProblems(rows.map(r => ({ n: r.n, visuals: r.dom.visuals })))]));
  writeFileSync(join(out, "ratio.json"), JSON.stringify({ at: new Date().toISOString(), host, viewport: "390×844 @2x · WebKit · 움직임 줄이기 · ?tier=off", rows: res, visualProblems: vis }, null, 2));
  for (const [p, rows] of Object.entries(res)) console.log(p, rows.map(r => `ch${r.n} ${(r.text * 100).toFixed(1)}% · 내용 ${(r.ofContent * 100).toFixed(1)}% · 시각 ${r.dom.visuals}`).join(" | "), `시각 자료 오류 ${vis[p].length}`);
}
if (process.argv[1]?.endsWith("int1-ratio.ts")) main().catch(e => { console.error(e); process.exit(1); });

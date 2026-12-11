/**
 * LAY-1 화면 캡처 · 대조 시트(호출 0 · 개발 서버). 덕짱 검토용. INT-2: 유나 − 시간(P1t0) 한 권 · 차례 판 2.2 짝(PAIRS_INT2). INT-3: 판 2.2 그대로 짝(PAIRS_INT3).
 * INT-5: 유나 − 성향 기록 · MBTI(P1x) 한 권 · 짝(PAIRS)은 장 번호 그대로 — 바뀐 장 3(시간 없음 네 별 × 내 결) · 9(갈래) · 10(쓰는 법 칸) · 12(결합 쌍) · 13(MBTI 문구).
 *  - shots: /dev/book-v2 신년운 시안(유나 P1 · 민재 P2 · 유나 시간 모름 P1t0)을 390×844(@2x · WebKit · 움직임 줄이기 · ?tier=off)로 열어 장(section[data-ch])마다 한 장(jpeg).
 *           종합 시안(/dev/book-v2 기본)은 한 장 전체(png)와 그 PNG의 sha256 — 전후가 같은지 본다.
 *  - sheet: 전 · 후 캡처 폴더를 받아 사람마다 대조 시트 한 장(왼쪽 = 전 장, 오른쪽 = 후 장 — 옛 장 → 새 장 짝은 PAIRS).
 * 실행: (next dev -p 3241)
 *   pnpm exec tsx tools/paid/lay1-shots.ts shots --host http://localhost:3241 --out <폴더>
 *   pnpm exec tsx tools/paid/lay1-shots.ts sheet --host http://localhost:3241 --before <전 폴더> --after <후 폴더> --out <폴더> [--label INT-2 --base fb260e2a]
 */
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const require = createRequire(join(process.cwd(), "package.json"));
const { webkit } = require("playwright-core") as typeof import("playwright-core");

const HIDE = `nav[aria-label="장 목차"], nextjs-portal { visibility: hidden !important; }`;
const PEOPLE = { P1: "유나", P2: "민재", P1t0: "유나 시간 모름", P1x: "유나 성향 기록 · MBTI 없음" } as const;
const QUERY: Readonly<Record<keyof typeof PEOPLE, string>> = { P1: "", P2: "&person=P2", P1t0: "&person=P1t0", P1x: "&person=P1x" };
type Pairs = readonly (readonly [readonly number[], readonly number[], string])[];
/** 옛 차례(INT-1 · 11장) → 차례 v2(LAY-1 · INTERP-01 §8). 줄마다 [옛 장들, 새 장들, 이름]. */
export const PAIRS_LAY1: Pairs = [
  [[0], [0], "표지"],
  [[1, 2], [1], "한눈에 (+ 이 책 읽는 법 → 1장 위 접기)"],
  [[3], [2], "큰 흐름 → 올해 기운이 내 판에 닿는 법"],
  [[4], [4], "영역별 운"],
  [[5], [6, 8], "열두 달 → 상반기 · 하반기"],
  [[6], [9, 10], "내 결로 → 나와 올해의 결 · 올해를 쓰는 법"],
  [[9], [11], "올해 계획"],
  [[7, 8], [12], "나의 한 줄 · 운명 카드 → 답의 카드 · 나의 한 줄"],
  [[10], [13], "만든 방법"],
];
/** 차례 v2(LAY-1) → 판 2.2(INT-2): 3장 올해 네 별이 새로 들고, 영역별 운이 4 → 5장. 나머지는 같은 번호. */
/** INT-2 짝(LAY-1 차례 v2 → 판 2.2). */
export const PAIRS_INT2: Pairs = [
  [[0], [0], "표지"],
  [[1], [1], "한눈에 (운 한 줄 문단 앞 운 이름 굵게)"],
  [[2], [2], "올해 기운이 내 판에 닿는 법"],
  [[], [3], "올해 네 별(새 장 — 자미)"],
  [[4], [5], "영역별 운(4 → 5장)"],
  [[6], [6], "열두 달 상반기"],
  [[8], [8], "열두 달 하반기"],
  [[9], [9], "나와 올해의 결"],
  [[10], [10], "올해를 쓰는 법"],
  [[11], [11], "올해 계획"],
  [[12], [12], "답의 카드 · 나의 한 줄"],
  [[13], [13], "만든 방법(사화 표 · 계산 기준)"],
];
/** INT-3 짝(판 2.2 → 판 2.2 — 장 번호 그대로). 바뀐 장: 1(읽는 법 접기 자미 줄) · 2(해석 사슬) · 3(사화 머리 · 쉬운 이름) · 9(성향 칸 쓰는 법 안 고름 — 시안 글 그대로) · 13(명리 기준 · 자미 기준 ④). */
export const PAIRS_INT3: Pairs = [
  [[0], [0], "표지"],
  [[1], [1], "한눈에 (읽는 법 접기에 자미 줄 하나)"],
  [[2], [2], "올해 기운이 내 판에 닿는 법(표 → 단계 다섯 소제목 + 글 → 다리 한 줄 → 근거 접기 안 대운표)"],
  [[3], [3], "올해 네 별(사화 뜻은 머리에서 한 번 · 쉬운 이름 · 별마다 원리 한 줄 → 당신에게는 → 모습)"],
  [[5], [5], "영역별 운"],
  [[6], [6], "열두 달 상반기"],
  [[8], [8], "열두 달 하반기"],
  [[9], [9], "나와 올해의 결"],
  [[10], [10], "올해를 쓰는 법"],
  [[11], [11], "올해 계획"],
  [[12], [12], "답의 카드 · 나의 한 줄"],
  [[13], [13], "만든 방법(명리 기준 줄 · 자미 기준 ④ 문장)"],
];
/** INT-5 짝(판 2.2 그대로 — 장 번호 그대로). 바뀐 장만. */
export const PAIRS: Pairs = [
  [[3], [3], "올해 네 별(시간 없음: 사화 별마다 「네 별 × 내 결」 한 문장)"],
  [[9], [9], "나와 올해의 결(갈래 — 나 + 친구 · 나만 · 기록 없음, 비교표는 친구 답 있을 때만)"],
  [[10], [10], "올해를 쓰는 법(영역마다 쓰는 법 칸 + 까닭 한 마디 · 올해 전체로 · 내 성향으로)"],
  [[12], [12], "답의 카드 · 나의 한 줄(어떻게 살리고 · 무엇을 조심 · 그 궁 사화)"],
  [[13], [13], "만든 방법(성향 · MBTI 읽기 줄 — MBTI는 입력했을 때만)"],
];

async function shots(host: string, out: string) {
  mkdirSync(out, { recursive: true });
  const browser = await webkit.launch();
  const log: Record<string, unknown> = {};
  try {
    for (const p of Object.keys(PEOPLE) as (keyof typeof PEOPLE)[]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      await page.goto(`${host}/dev/book-v2?product=annual${QUERY[p]}&tier=off`, { waitUntil: "networkidle", timeout: 120_000 });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.addStyleTag({ content: HIDE });
      await page.waitForTimeout(600);
      const chs = await page.$$eval("[data-ch]", es => es.map(e => Number((e as HTMLElement).dataset.ch)));
      for (const n of chs) await page.locator(`[data-ch="${n}"]`).first().screenshot({ path: join(out, `${p}-ch${String(n).padStart(2, "0")}.jpg`), type: "jpeg", quality: 72 });
      log[p] = chs;
      await ctx.close();
    }
    // 종합 시안: 전체 한 장 + sha256(전후가 같은지).
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${host}/dev/book-v2?tier=off`, { waitUntil: "networkidle", timeout: 120_000 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.addStyleTag({ content: HIDE });
    await page.waitForTimeout(800);
    const png = await page.screenshot({ fullPage: true, type: "png", path: join(out, "book-v2.png") });
    log.bookV2 = { sha256: createHash("sha256").update(png).digest("hex"), bytes: png.length };
    await ctx.close();
  } finally { await browser.close(); }
  writeFileSync(join(out, "shots.json"), JSON.stringify({ at: new Date().toISOString(), host, viewport: "390×844 @2x · WebKit · 움직임 줄이기 · ?tier=off", ...log }, null, 2));
  console.log(JSON.stringify(log));
}

async function sheet(host: string, before: string, after: string, out: string, label = "INT-2", base = "fb260e2a") {
  mkdirSync(out, { recursive: true });
  const browser = await webkit.launch();
  try {
    for (const p of Object.keys(PEOPLE) as (keyof typeof PEOPLE)[]) {
      const img = (dir: string, n: number) => { const f = resolve(dir, `${p}-ch${String(n).padStart(2, "0")}.jpg`); return existsSync(f) ? `<img src="data:image/jpeg;base64,${readFileSync(f).toString("base64")}">` : ""; };
      const have = (dir: string) => new Set(readdirSync(dir).filter(f => f.startsWith(`${p}-ch`)).map(f => Number(f.slice(5, 7))));
      const a = have(after);
      if (!a.size) continue;
      const rows = PAIRS.map(([o, nw, name]) => `<tr><th colspan="2">${name} <small>전 ${o.join(" · ")}장 → 후 data-ch ${nw.filter(n => a.has(n)).join(" · ")}</small></th></tr><tr><td>${o.map(n => img(before, n)).join("")}</td><td>${nw.map(n => img(after, n)).join("")}</td></tr>`).join("");
      const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:#eee;font:14px/1.4 -apple-system,sans-serif}table{border-collapse:collapse}th{text-align:left;padding:18px 10px 6px;font-size:16px}th small{color:#aaa;font-weight:400;margin-left:8px}td{vertical-align:top;padding:0 10px 10px;width:390px}td img{display:block;width:390px;margin:0 0 6px}h1{padding:12px 10px 0;margin:0;font-size:18px}.c{display:grid;grid-template-columns:390px 390px;gap:20px;padding:6px 10px 0;color:#aaa}</style>
<h1>${label} 대조 시트 — ${PEOPLE[p]} (${p}) · 왼쪽 전(${base}) · 오른쪽 후</h1><div class="c"><b>전</b><b>후</b></div><table>${rows}</table>`;
      const ctx = await browser.newContext({ viewport: { width: 830, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.setContent(html, { waitUntil: "load" });
      await page.screenshot({ fullPage: true, type: "jpeg", quality: 70, path: join(out, `sheet-${p}.jpg`) });
      await ctx.close();
    }
  } finally { await browser.close(); }
  void host;
  console.log(`sheet → ${out}/sheet-<사람>.jpg`);
}

async function main() {
  const a = process.argv.slice(2), opt = (k: string) => (a.includes(k) ? a[a.indexOf(k) + 1] : undefined);
  const host = opt("--host") ?? "http://localhost:3241", out = opt("--out");
  if (!out) throw new Error("--out <폴더>");
  if (a[0] === "shots") return shots(host, out);
  if (a[0] === "sheet") { const b = opt("--before"), af = opt("--after"); if (!b || !af) throw new Error("--before · --after"); return sheet(host, b, af, out, opt("--label"), opt("--base")); }
  throw new Error("shots | sheet");
}
if (process.argv[1]?.endsWith("lay1-shots.ts")) main().catch(e => { console.error(e); process.exit(1); });

/**
 * P-4e(P4-design 6절 · P-4c 답 2장 「결과지 표 페이지」): 발행본 결과지 줄(draft.sheet — sheet.ts resultSheet가 만든 마크다운 줄)을 표 페이지 꼴로 읽는다.
 * - 저장된 줄만 읽는다. 다시 계산하지 않는다. 화면 묶음에 들어가는 가벼운 모듈이다(엔진 · 계획 코드를 부르지 않는다).
 * - 결과지 줄만 받는다(장 글에 기대지 않는다) — P-4d 대기 화면이 책 저장 전에도 같은 표를 보이려고.
 * - 독자에게 보일 때만 바꾼다(저장본은 그대로): 「균형」(reader.ts paidReaderText) · 독음(P3-8 답 3 — 간지 「己卯(기묘)」 · 지지 「戌(술)」, 같은 꼴로 십성 「偏財(편재)」).
 * - 값이 없는 칸(「—」)은 비우고 까닭 한 줄을 단다: 시간 모름의 시주 · 명반, MBTI 없음, 측정 없음(궁합 상대), 친구 답 0.
 * - 사람: 「## 」 머리마다 한 사람. 궁합은 첫째가 「나」(받는 사람), 둘째가 「상대」(sheet.ts pairSheet).
 * P-4d(P-4e 답 1장 1 · 3 · 2장 c):
 * - 까닭 줄은 원인 하나에 한 줄, 책을 만든 때 기준(「아직」을 쓰지 않는다). 측정이 없는 상대는 「측정 표들」 한 줄 — 빈 「MBTI」 머리는 그리지 않는다.
 * - 사실 줄(draft.facts — 궁합 · 세운 · 대운)은 표만 읽는다(readFacts). 글머리 줄은 작가에게 준 말이 섞여 그리지 않는다. 궁합만 점수 표 밑에 「기본 40점에 …」 한 문장.
 * - 「 · 」 앞 띄어쓰기는 줄이 안 바뀌는 칸(U+00A0)으로 보인다 — 구분점이 줄 머리에 오지 않게(표시만, 저장본은 그대로).
 */
import { earthlyBranchDisplays, heavenlyStemDisplays } from "@/lib/report-tables/displayDictionaries";
import { paidReaderText } from "./reader";

/** strong: 굵게 보일 줄 번호(사실 표의 「**합계**」 · 세운 해 줄). below: 좁은 화면(767px 이하)에서 행 아래 전체 폭 한 줄로 내리는 칸 번호(세운 「원국과 관계」 — P-4d 답 1장 3). */
export type SheetTable = { readonly head: readonly string[]; readonly rows: readonly (readonly string[])[]; readonly strong?: readonly number[]; readonly below?: number };
export type SheetItem = { readonly label: string; readonly values: readonly string[] };
export type SheetBlockKey = "summary" | "manse" | "ziwei" | "measure" | "mbti" | "facts" | "other";
export type SheetBlock = { readonly key: SheetBlockKey; readonly title: string; readonly table: SheetTable | null; readonly items: readonly SheetItem[]; readonly notes: readonly string[]; readonly reasons: readonly string[] };
export type SheetPerson = { readonly role: string | null; readonly blocks: readonly SheetBlock[] };
export type SheetView = { readonly people: readonly SheetPerson[] };

/** 까닭 한 줄(값이 없는 칸) — P-4e 답 1장 1(설계 · 검수 창 글). 원인 하나에 한 줄, 책을 만든 때 기준. */
export const SHEET_REASONS = {
  hour: "태어난 시간을 몰라 시주는 비워 두었어요.",
  ziwei: "태어난 시간을 몰라 자미두수 명반은 비워 두었어요.",
  measurePartner: "상대는 측정하지 않아 측정 표들은 비워 두었어요.",
  measureSelf: "측정 기록이 없어 측정 칸은 비워 두었어요.",
  friends: "책을 만들 때 친구 답이 없어 남이 본 나 칸은 비워 두었어요.",
  mbtiNone: "MBTI를 입력하지 않아 MBTI 칸은 비워 두었어요.",
} as const;
export const SHEET_ROLES = ["나", "상대"] as const;

const TEN_GOD_KO: Readonly<Record<string, string>> = { 比肩: "비견", 劫財: "겁재", 食神: "식신", 傷官: "상관", 偏財: "편재", 正財: "정재", 偏官: "편관", 正官: "정관", 偏印: "편인", 正印: "정인" };
const STEM_KO = heavenlyStemDisplays as Readonly<Record<string, { readonly ko: string }>>, BRANCH_KO = earthlyBranchDisplays as Readonly<Record<string, { readonly ko: string }>>;
const charKo = (c: string): string | null => STEM_KO[c]?.ko ?? BRANCH_KO[c]?.ko ?? null;
/** 한자 낱말 하나의 독음(십성 낱말 · 천간 · 지지 글자만). 모르는 한자가 섞이면 null. */
export function hanjaReading(run: string): string | null {
  if (TEN_GOD_KO[run]) return TEN_GOD_KO[run];
  const ko = [...run].map(charKo);
  return ko.every((x): x is string => x !== null) ? ko.join("") : null;
}
/** 독음 붙이기: 「명궁(戌)」 → 「명궁 戌(술)」, 한자 낱말 뒤에 「(독음)」. 이미 괄호가 붙은 낱말은 그대로. */
export function withReading(s: string): string {
  return s.replace(/명궁\(([子丑寅卯辰巳午未申酉戌亥])\)/g, "명궁 $1").replace(/[㐀-鿿]+/g, (run, at: number, all: string) => {
    if (all[at + run.length] === "(") return run;
    const ko = hanjaReading(run);
    return ko ? `${run}(${ko})` : run;
  });
}
const EMPTY = "—";
/** P-4e 답 2장 c: 「 · 」 앞 띄어쓰기를 줄이 안 바뀌는 칸으로 — 구분점 「·」이 줄 머리에 오지 않는다(줄은 「· 」 뒤에서 바뀐다). 열람 장 제목 · 표지 머리말도 같은 함수. */
export const keepDot = (s: string): string => s.replace(/ ·/g, "\u00a0·");
/** P-4d 답 2장 b: 「오행 글자 + 숫자」(「수 0」)도 줄이 안 바뀌는 칸으로 — 숫자가 다음 줄 머리에 오지 않게(keepDot과 같은 표시 규칙, 결과지 칸만). 앞 글자가 한글이면(「지금 2」) 오행 글자가 아니다. */
export const keepCount = (s: string): string => s.replace(/(^|[^가-힣])([목화토금수]) (\d)/g, "$1$2\u00a0$3");
/** 독자에게 보이는 칸 글: 균형 → 독음 → 「·」 붙임 → 오행 글자 + 숫자 붙임. 빈 값(「—」)은 빈 칸. */
export const sheetCell = (s: string): string => (s.trim() === EMPTY ? "" : keepCount(keepDot(withReading(paidReaderText(s.trim())))));
/** 한 줄 안의 빈 값 낱말(「원국 己卯 丁卯 乙丑 —」의 「—」)을 뺀다. */
const dropEmptyWords = (s: string) => s.replace(/(^|\s)—(?=\s|$)/g, "").replace(/\s{2,}/g, " ").trim();

const cells = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());
// 「MBTI와 측정 (글자 축)」은 MBTI 블록이다 — MBTI를 측정보다 먼저 본다.
const keyOf = (title: string | null): SheetBlockKey => (title === null ? "summary" : /만세력/.test(title) ? "manse" : /명반/.test(title) ? "ziwei" : /MBTI/.test(title) ? "mbti" : /측정/.test(title) ? "measure" : "other");
type RawSection = { title: string | null; lines: string[] };

/** 결과지 줄 → 사람마다 블록(그리기 전 값). pair: 궁합이면 사람마다 「나」 · 「상대」 머리. */
export function readSheet(lines: readonly string[], pair = false): SheetView {
  const raw: RawSection[][] = [];
  for (const line of lines) {
    if (/^##\s/.test(line)) { raw.push([{ title: null, lines: [] }]); continue; }
    if (!raw.length) raw.push([{ title: null, lines: [] }]);
    const h = /^###\s+(.+)$/.exec(line);
    if (h) { raw.at(-1)!.push({ title: h[1].trim(), lines: [] }); continue; }
    raw.at(-1)!.at(-1)!.lines.push(line);
  }
  const people = raw.map((sections, i): SheetPerson => {
    const role = pair ? SHEET_ROLES[i] ?? null : null;
    const blocks = sections.map(sec => blockOf(sec)).filter(b => b.table || b.items.length || b.notes.length);
    return { role, blocks: withReasons(blocks, role) };
  }).filter(p => p.blocks.length);
  return { people };
}

function blockOf(sec: RawSection): SheetBlock {
  const key = keyOf(sec.title), rows: string[][] = [], items: SheetItem[] = [], notes: string[] = [];
  for (const line of sec.lines) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith("|")) { if (!/^\|\s*-{3}/.test(t)) rows.push(cells(t)); continue; }
    if (t.startsWith("- ")) {
      const body = t.slice(2), at = body.indexOf(": ");
      if (at > 0) { const label = body.slice(0, at), value = body.slice(at + 2); items.push({ label, values: label === "대운" ? value.split(" · ").map(sheetCell) : [sheetCell(value)] }); }
      else items.push({ label: "", values: [sheetCell(body)] });
      continue;
    }
    if (t.startsWith(">")) { notes.push(sheetCell(t.replace(/^>\s*/, ""))); continue; }
    notes.push(sheetCell(t));
  }
  const [head, ...body] = rows;
  // 요약 표: 값 칸 안의 빈 낱말은 뺀다. 그 밖의 표: 「—」 칸은 빈 칸.
  const table = head ? { head: head.map(sheetCell), rows: body.map(r => r.map((c, j) => (key === "summary" && j > 0 ? sheetCell(dropEmptyWords(c)) : sheetCell(c)))) } : null;
  return { key, title: sec.title ?? "요약", table, items, notes, reasons: [] };
}

/** 값이 없는 칸의 까닭 한 줄 · 빠진 블록 자리(명반 · 측정 · MBTI). 저장된 줄에 없는 값은 만들지 않는다. */
function withReasons(blocks: readonly SheetBlock[], role: string | null): SheetBlock[] {
  const out = blocks.map(b => ({ ...b, reasons: [...b.reasons] }));
  const summary = out.find(b => b.key === "summary");
  const sumRow = (label: RegExp) => summary?.table?.rows.find(r => label.test(r[0] ?? ""));
  const measured = Boolean(sumRow(/^내가 본 나/)) || out.some(b => b.key === "measure");
  // 측정이 없는 사람(궁합 상대)의 「남이 본 나 · 아직 친구 답 없음」은 측정을 했다는 뜻으로 읽히므로 그리지 않는다(아래 측정 자리 까닭 한 줄이 대신한다).
  if (summary?.table && !measured) (summary as { table: SheetTable }).table = { head: summary.table.head, rows: summary.table.rows.filter(r => !/^남이 본 나/.test(r[0] ?? "")) };
  const manse = out.find(b => b.key === "manse");
  if (manse?.table?.rows.some(r => /천간|지지/.test(r[0] ?? "") && r.slice(1).some(c => c === ""))) manse.reasons.push(SHEET_REASONS.hour);
  const after = (key: SheetBlockKey) => { const order: SheetBlockKey[] = ["summary", "manse", "ziwei", "measure", "mbti"]; const i = order.indexOf(key); return out.findLastIndex(b => order.indexOf(b.key) >= 0 && order.indexOf(b.key) < i) + 1; };
  const add = (key: SheetBlockKey, title: string, reason: string) => out.splice(after(key), 0, { key, title, table: null, items: [], notes: [], reasons: [reason] });
  if (!out.some(b => b.key === "ziwei") && /태어난 시간/.test(sumRow(/^자미두수/)?.[1] ?? "")) add("ziwei", "명반 (자미두수)", SHEET_REASONS.ziwei);
  const measure = out.find(b => b.key === "measure");
  // 측정이 없으면 측정 자리 한 줄이 측정 표들(20면 · MBTI와 맞댄 표)을 함께 말한다(P-4e 답 1장 1 — 두 줄을 한 줄로).
  if (!measure) add("measure", "측정", role === "상대" ? SHEET_REASONS.measurePartner : SHEET_REASONS.measureSelf);
  else {
    const col = measure.table?.head.findIndex(h => h === "남") ?? -1;
    // 친구 답이 하나도 없을 때만(칸이 모두 비었을 때). 「답 부족」은 칸이 스스로 까닭을 말한다(친구는 있고 답이 모자람).
    if (col > 0 && measure.table!.rows.every(r => r[col] === "" || r[col] === "(나만)")) measure.reasons.push(SHEET_REASONS.friends);
  }
  // MBTI 자리는 MBTI를 입력하지 않았을 때만(측정이 없어 빈 MBTI 표는 위 측정 한 줄이 말한다 — 빈 「MBTI」 머리를 그리지 않는다).
  const mbtiCell = sumRow(/^MBTI/)?.[1];
  if (!out.some(b => b.key === "mbti") && (mbtiCell === undefined || /입력 없음$/.test(mbtiCell))) add("mbti", "MBTI", SHEET_REASONS.mbtiNone);
  return out;
}

/** 사실 표 블록 이름(P-4e 답 1장 3). 사실 줄이 있는 상품만(종합 · 커리어 · 연애는 비어 있다). */
export const FACT_TITLES: Readonly<Record<string, string>> = { major_fortune: "14년 흐름", annual_fortune: "달마다", saju_mbti_compatibility: "궁합 점수" };
/** 궁합 점수 표 밑에 같이 보이는 한 문장 — 없으면 합계가 항목 합과 맞지 않아 보인다. 저장된 글머리 줄에서 이 문장만 그대로 뗀다. */
const SCORE_BASE = /기본 \d+점에 [^.]*\./;
/** P-4d 답 1장 2: 대운 시간 모름 — 14년 표 「전환」 칸의 달이 범위인 까닭(sheet.ts dayunMonthLine). 저장된 글머리 줄에서 이 문장만 그대로 뗀다. */
const DAYUN_MONTHS = /태어난 시간을 몰라 대운이 바뀌는 달은 [^.]*\./;
/** 표 밑에 같이 보이는 한 문장(상품마다 하나까지). */
const FACT_NOTE: Readonly<Record<string, RegExp>> = { saju_mbti_compatibility: SCORE_BASE, major_fortune: DAYUN_MONTHS };
/** 좁은 화면에서 행 아래로 내리는 칸(머리 이름). */
const BELOW_COLUMN: Readonly<Record<string, string>> = { annual_fortune: "원국과 관계" };
/** 사실 줄(draft.facts) → 표 블록. 표만 읽고(첫 표), 글머리 줄은 그리지 않는다. 「**합계**」 · 해 줄은 굵게(strong). 상품 밖이면 빈 목록. */
export function readFacts(lines: readonly string[], productType: string): SheetBlock[] {
  const title = FACT_TITLES[productType];
  if (!title) return [];
  const rows: string[][] = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t.startsWith("|")) { if (rows.length) break; continue; }
    if (!/^\|\s*-{3}/.test(t)) rows.push(cells(t));
  }
  const [head, ...body] = rows;
  if (!head) return [];
  const strong = body.flatMap((r, i) => (/^\*\*.+\*\*$/.test(r[0] ?? "") ? [i] : []));
  const note = FACT_NOTE[productType], notes = note ? lines.flatMap(l => { const m = note.exec(l); return m ? [sheetCell(m[0])] : []; }).slice(0, 1) : [];
  const below = BELOW_COLUMN[productType] ? head.indexOf(BELOW_COLUMN[productType]) : -1;
  return [{ key: "facts", title, table: { head: head.map(sheetCell), rows: body.map(r => r.map(c => sheetCell(c.replace(/\*\*/g, "")))), ...(strong.length ? { strong } : {}), ...(below > 0 ? { below } : {}) }, items: [], notes, reasons: [] }];
}

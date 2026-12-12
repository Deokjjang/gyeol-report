/**
 * R-2 — 신년 작가 품질 시험 도구(INTERP-01 §13-7). 두 권: R2C(유나 · 시간 있음 · MBTI · MEASURE-01 기록) · R2A(민재 − 시간 − MBTI − 기록).
 *  prompt: 작가 입력(지시 · 브리프 · 칸 목록)을 .cache/r2/prompt/에 쓰고 크기 · 최악 비용만 낸다(호출 0).
 *  run --budget <USD>: 작가를 부른다 — tools/llm/budget.ts(범위 paid-v1 · 원장 · 비용 표) · 지금 작가 설정 C4(모델 · 생각 adaptive high · 출력 한도 그대로 — 분량에서 계산하지 않는 비용 안전 상한).
 *   - 호출 상한은 코드로 4번(두 권 합 · 잘림 · 관문 실패로 다시 쓰는 것 포함 — .cache/r2/calls.json에 센다). 넘으면 부르지 않고 멈춘다.
 *   - 차례: ① 두 권 첫 호출(사람마다 1번) → ② 끝난 이유가 length면 잘림(annualCallClass — 그 글은 쓰지 않는다) → 남은 상한 안에서 다시 쓰기
 *     → ③ 관문(checkAnnualBook 문제 · 칸 빠짐)에 걸린 권은 남은 상한 안에서 걸린 칸만 다시 쓴다(한 권에 한 번). 그래도 걸리면 그대로 두고 보고(발행 · 저장 · DB 없음 — 로컬 산출물만).
 *   - 칸 글: MAT31_BOOKS.<id>.slots(.cache) · 첫 원고 칸은 .cache/r2/out/<id>-first-slots.json · 원문 · 사용량은 .cache/r2/out/<id>-call<n>.json.
 * R-2.1: --set r21 = R21C(유나 — R2C 책 · 칸 파일만 따로) · R21F(민재 프리랜서 · 기혼 · 기록 ①②③) — .cache/r21(호출 수 · 원문 따로). 기본 --set r2(R-2 그대로 · 상한 4).
 *  0자 끊김(annualCallClass empty_cut — 글 0자로 끊긴 호출)은 같은 입력으로 한 번 다시 부른다(ANNUAL_EMPTY_RETRY — 신년 작가만 · 공용 runner는 그대로). 다시 부른 것도 상한에 센다.
 *  R-2.1 작가(덕짱 승인 12-12 — 상한 6 · 예산 $2.4): 세트 상한 6번 · 권마다 첫 원고 1 + 걸린 칸 수리 1 + 0자 끊김 다시 부르기 1(권 하나에 한 번)까지.
 *   잘림 다시 쓰기는 승인 목록에 없어 하지 않는다(잘리면 그 권은 멈추고 보고). 실행 이름 하나(r21-annual — 두 권 합으로 실행 예산을 센다)
 *   + 부르기 전 세트 누적(calls.json 비용 합) + 이 호출 최악 비용이 --budget을 넘으면 부르지 않고 멈춘다.
 * R-2.3: --set r23 = R23C · R23F(R21C · R21F 입력 그대로 · 작가 v19 · 브리프 10 — .cache/r23). 덕짱 승인 12-12: 상한 6 · 예산 $2.4 · 권마다 첫 원고 1 + 수리 1 + 0자 다시 1(R-2.1과 같은 규칙) · 실행 r23-annual.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/r2-writer.ts prompt | run --budget 4 [--set r2 | r21 | r23] [R2C R2A | R21C R21F | R23C R23F]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { budgetArg, budgetGate, ensureScope, readLedger, spent, worstCost } from "../llm/budget";
import { loadDevEnv } from "../llm/env";
import type { StreamCompletionInput, StreamCompletionResult } from "../../src/lib/llm";
import { SETTINGS } from "../../src/lib/paid/book";
import { rawKey, thinkingKey } from "../../src/lib/writer/runner";
import { ANNUAL_EMPTY_RETRY, annualCallClass, annualFieldsOf, annualRepairUser, annualWriterGaps, annualWriterSystem, annualWriterUser, assembleAnnualSlots, parseAnnualWriter, type AnnualField } from "../../src/lib/paid/v2/annualWriter";
import type { AnnualSlots } from "../../src/lib/paid/v2/annualSlots";
import type { AnnualBrief } from "../../src/lib/paid/v2/annualBrief";
import { briefMarkdown, briefOfFixture, MAT31_BOOKS } from "./v2-brief";
import { mat31Book } from "./v2-mat31-check";

export const R2_PEOPLE = ["R2C", "R2A"] as const;
/** 시험 세트: 사람 · 산출 폴더(호출 수 · 원문). R-2.1은 R-2 원고 · 호출 수와 섞이지 않게 따로. */
type PerBook = { readonly first: number; readonly repair: number; readonly retry: number };
type R2Set<P extends readonly string[]> = { readonly people: P; readonly dir: string; readonly cap: number; readonly perBook: PerBook | null; readonly rewriteTruncated: boolean; readonly run: string | null; readonly title: string };
export const R2_SETS: { readonly r2: R2Set<typeof R2_PEOPLE>; readonly r21: R2Set<readonly ["R21C", "R21F"]>; readonly r23: R2Set<readonly ["R23C", "R23F"]>; readonly r24: R2Set<readonly ["R24C", "R24F"]> } = {
  r2: { people: R2_PEOPLE, dir: ".cache/r2", cap: 4, perBook: null, rewriteTruncated: true, run: null, title: "R-2" },
  r21: { people: ["R21C", "R21F"] as const, dir: ".cache/r21", cap: 6, perBook: { first: 1, repair: 1, retry: ANNUAL_EMPTY_RETRY }, rewriteTruncated: false, run: "r21-annual", title: "R-2.1" },
  r23: { people: ["R23C", "R23F"] as const, dir: ".cache/r23", cap: 6, perBook: { first: 1, repair: 1, retry: ANNUAL_EMPTY_RETRY }, rewriteTruncated: false, run: "r23-annual", title: "R-2.3" },
  /** PKG-1 04: 작가 v20 · 브리프 11 — 상한 6 · $2.4(04-run). */
  r24: { people: ["R24C", "R24F"] as const, dir: ".cache/r24", cap: 6, perBook: { first: 1, repair: 1, retry: ANNUAL_EMPTY_RETRY }, rewriteTruncated: false, run: "r24-annual", title: "PKG-1 04" },
};
export type R2SetId = keyof typeof R2_SETS;
export type R2Id = (typeof R2_SETS)[R2SetId]["people"][number];
/** R-2(--set r2) 호출 상한. 세트마다 상한은 R2_SETS.<세트>.cap(R-2.1 = 6). */
export const R2_CALL_CAP = R2_SETS.r2.cap;
const SCOPE = "paid-v1", SCOPE_CAP = 25;
let SET: R2SetId = "r2";
const CAP = () => R2_SETS[SET].cap;
const DIR = () => R2_SETS[SET].dir, OUT = () => join(DIR(), "out"), CALLS = () => join(DIR(), "calls.json");
/** 칸 파일 안 책 이름(R-2 · R-2.1 같은 꼴). */
const bookNameOf = (id: R2Id) => `paid-v1-local-${id.startsWith("R24") ? "r24" : id.startsWith("R23") ? "r23" : id.startsWith("R21") ? "r21" : "r2"}-annual-${id.slice(-1)}-2027`;
const THINKING = { type: "adaptive", effort: (SETTINGS.C4.effort ?? "high") as "high" } as const;

/** 작가가 읽는 브리프 글: 브리프 작가 꼴(briefMarkdown writer — 씨앗이 있는 단위는 씨앗만)에서 고른 까닭 줄 · 브리프 검사 절을 뺀다(만드는 쪽 기록 — 글감이 아님). */
export function writerBriefText(br: AnnualBrief): string {
  const md = briefMarkdown(br, { writer: true }), cut = md.indexOf("\n## 브리프 검사");
  return (cut >= 0 ? md.slice(0, cut) : md).split("\n").filter(l => !/^\s+- 까닭: /.test(l)).join("\n");
}
export function writerInput(id: R2Id): { readonly br: AnnualBrief; readonly fields: readonly AnnualField[]; readonly system: string; readonly user: string; readonly briefText: string } {
  const br = briefOfFixture(id), fields = annualFieldsOf(br), briefText = writerBriefText(br);
  return { br, fields, system: annualWriterSystem(), user: annualWriterUser(briefText, fields), briefText };
}
const req = (system: string, user: string): StreamCompletionInput => ({ provider: "anthropic", model: SETTINGS.C4.model, system, user, maxOutputTokens: SETTINGS.C4.maxTokens, timeoutMs: 1_200_000, cacheSystem: false, thinking: THINKING });

type CallRec = { readonly id: R2Id; readonly n: number; readonly kind: "first" | "rewrite" | "repair"; readonly key: string; readonly finish: string; readonly cls: string | null; readonly ms: number; readonly firstTextMs: number | null;
  readonly usage: StreamCompletionResult["usage"]; readonly thinkingTokens: number | null; readonly costUsd: number; readonly chars: number; readonly cached: boolean; readonly error?: string;
  /** 0자 끊김 뒤 같은 입력으로 다시 부른 호출(R-2.1 — 권마다 한 번). */
  readonly retry?: boolean };
const readCalls = (): CallRec[] => (existsSync(CALLS()) ? (JSON.parse(readFileSync(CALLS(), "utf8")) as CallRec[]) : []);
const liveCalls = (id?: R2Id) => readCalls().filter(c => !c.cached && (!id || c.id === id)).length;
/** 권마다 자리(첫 원고 · 수리 · 0자 끊김 다시 부르기)가 남았나 — R-2.1만. 남지 않았으면 멈춤 까닭. */
function perBookStop(id: R2Id, kind: CallRec["kind"], retry: boolean): string | null {
  const pb = R2_SETS[SET].perBook; if (!pb) return null;
  const mine = readCalls().filter(c => !c.cached && c.id === id);
  if (retry) return mine.filter(c => c.retry).length >= pb.retry ? `${id}: 0자 끊김 다시 부르기 ${pb.retry}번을 이미 썼다` : null;
  const k = kind === "repair" ? "repair" : "first", used = mine.filter(c => !c.retry && (k === "repair" ? c.kind === "repair" : c.kind !== "repair")).length;
  return used >= pb[k] ? `${id}: ${k === "repair" ? "수리" : "첫 원고"} ${pb[k]}번을 이미 썼다` : null;
}

/** 한 번 부른다(상한 · 예산 관문 · 원문 저장소). 같은 입력이 저장소에 있으면 부르지 않고 그 원문(상한에 세지 않음). */
async function callOnce(id: R2Id, kind: CallRec["kind"], system: string, user: string, budget: number, attempt = 0): Promise<{ readonly text: string; readonly rec: CallRec } | null> {
  const input = req(system, user), key = rawKey(input.model, system, user, thinkingKey(input.thinking));
  const gate = budgetGate({ scope: SCOPE, run: R2_SETS[SET].run ?? `r2-annual-${id}`, runBudget: budget, stage: `${R2_SETS[SET].title} 신년 작가 ${id} ${kind}${attempt ? " 다시(0자 끊김)" : ""}` });
  const n = readCalls().filter(c => c.id === id).length + 1, out = join(OUT(), `${id}-call${n}.json`);
  const hit = await gate.cache.get(key);
  if (hit && hit.finish === "complete") {
    const rec: CallRec = { id, n, kind, key, finish: "complete", cls: null, ms: 0, firstTextMs: null, usage: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 }, thinkingTokens: null, costUsd: 0, chars: hit.text.length, cached: true };
    writeFileSync(CALLS(), JSON.stringify([...readCalls(), rec], null, 1));
    return { text: hit.text, rec };
  }
  if (liveCalls() >= CAP()) { console.log(`멈춤: 호출 상한 ${CAP()}번을 다 썼다(${id} ${kind} 부르지 않음)`); return null; }
  const pbStop = perBookStop(id, kind, attempt > 0);
  if (pbStop) { console.log(`멈춤: ${pbStop}(${kind} 부르지 않음)`); return null; }
  const setSpent = readCalls().reduce((s, c) => s + c.costUsd, 0), worst = worstCost(input);
  if (R2_SETS[SET].run && setSpent + worst > budget) { console.log(`멈춤: 누적 $${setSpent.toFixed(4)} + 이 호출 최악 $${worst.toFixed(4)} > 예산 $${budget}(${id} ${kind} 부르지 않음)`); return null; }
  const t0 = Date.now();
  console.log(`부름: ${id} ${kind} · 최악 $${worstCost(input).toFixed(4)} · 지시 ${system.length}자 · 입력 ${user.length}자 · 출력 한도 ${input.maxOutputTokens}`);
  const r = await gate.stream(input);
  const cls = annualCallClass(r) ?? null;
  const rec: CallRec = { id, n, kind, key, finish: r.finishReason, cls, ms: Date.now() - t0, firstTextMs: r.observed?.firstTextMs ?? null, usage: r.usage, thinkingTokens: r.observed?.thinkingTokens ?? null, costUsd: r.costUsd ?? 0, chars: r.text.length, cached: false, ...(r.error ? { error: r.error.code } : {}), ...(attempt ? { retry: true } : {}) };
  writeFileSync(CALLS(), JSON.stringify([...readCalls(), rec], null, 1));
  writeFileSync(out, JSON.stringify({ rec, text: r.text, refusals: gate.refusals() }, null, 1));
  if (r.finishReason === "complete" && r.text) await gate.cache.put({ key, kind: kind === "first" ? "first" : "repair", provider: input.provider, model: input.model, finish: r.finishReason, text: r.text, costUsd: r.costUsd ?? 0 }, { system, user });
  console.log(`받음: ${id} ${kind} · 끝 ${r.finishReason}${cls ? `(${cls})` : ""}${r.error ? ` · 오류 ${r.error.code}` : ""} · ${Math.round(rec.ms / 1000)}초 · 출력 ${r.usage.outputTokens}토큰 · $${(r.costUsd ?? 0).toFixed(4)} · ${r.text.length}자`);
  if (cls === "empty_cut" && attempt < ANNUAL_EMPTY_RETRY && !perBookStop(id, kind, true)) { console.log(`${id} ${kind}: 글 0자로 끊김 — 같은 입력으로 한 번 다시 부른다(${attempt + 1}/${ANNUAL_EMPTY_RETRY})`); return callOnce(id, kind, system, user, budget, attempt + 1); }
  return cls ? { text: "", rec } : { text: r.text, rec };
}

/** 관문(작가 부르기 뒤 — 같은 검사): 칸 빠짐 · checkAnnualBook 문제(칸 검사 · 사실 대조 · 4층 · 책 안 규칙 · 고객 글 분리 · 성향) · 브리프 검사. */
export function gateOf(id: R2Id, fields: readonly AnnualField[], got: Readonly<Record<string, unknown>>) {
  const r = mat31Book(id), gaps = annualWriterGaps(fields, got);
  return { r, gaps, problems: r.problems, ok: r.problems.length === 0 && gaps.missing.length === 0 && r.brief.length === 0 };
}
/** 관문 문제의 칸 경로(checkAnnualBook은 칸 검사에서 끝 마디만 줄 때가 있다 — 칸 목록에서 그 끝 마디를 가진 칸으로 넓힌다). */
function badPaths(fields: readonly AnnualField[], problems: readonly { readonly path: string }[]): string[] {
  const all = fields.map(f => f.path), out = new Set<string>();
  for (const p of problems) {
    const q = p.path.replace(/\.text$/, "");
    if (all.includes(q)) { out.add(q); continue; }
    const pre = all.filter(f => f.startsWith(`${q}.`) || f.endsWith(`.${q}`));
    if (pre.length && pre.length <= 6) pre.forEach(x => out.add(x));
  }
  return [...out];
}

type Draft = { readonly x: ReturnType<typeof writerInput>; got: Record<string, string | string[]> | null; truncated: boolean };
const slotsOf = (x: Draft["x"], id: R2Id, g: Record<string, string | string[]>): AnnualSlots => assembleAnnualSlots(x.br, x.fields, g, bookNameOf(id));

/** 1단계 — 첫 원고(사람마다 한 번). 잘림이면 글을 쓰지 않고 표시만(2단계가 남은 상한 안에서 다시 쓴다). */
async function writeFirst(id: R2Id, budget: number, kind: "first" | "rewrite" = "first"): Promise<Draft> {
  const x = writerInput(id), d: Draft = { x, got: null, truncated: false };
  const user = kind === "first" ? x.user : `${x.user}\n\n(앞 호출은 출력 한도에서 잘렸다 — 칸 글은 칸 역할만큼만, JSON 하나로 끝까지 낸다.)`;
  const r = await callOnce(id, kind, x.system, user, budget);
  if (!r) return d;
  if (!r.text) { d.truncated = r.rec.cls === "truncated"; console.log(`${id}: 원고 없음(${r.rec.cls ?? r.rec.finish})`); return d; }
  try { d.got = parseAnnualWriter(r.text); } catch (e) { console.log(`${id}: JSON 아님 — ${String(e)}`); writeFileSync(join(OUT(), `${id}-parse-error.txt`), r.text); return d; }
  writeFileSync(join(OUT(), `${id}-first-slots.json`), `${JSON.stringify(slotsOf(x, id, d.got), null, 1)}\n`);
  writeFileSync(MAT31_BOOKS[id].slots, `${JSON.stringify(slotsOf(x, id, d.got), null, 1)}\n`);
  const g = gateOf(id, x.fields, d.got);
  console.log(`${id}: 첫 원고 관문 — 문제 ${g.problems.length} · 칸 빠짐 ${g.gaps.missing.length} · 목록 밖 ${g.gaps.extra.length} · 브리프 ${g.r.brief.length}`);
  return d;
}

/** 3단계 — 관문에 걸린 칸만 한 번 다시 쓴다(남은 상한 안에서). */
async function repair(id: R2Id, d: Draft, budget: number): Promise<void> {
  if (!d.got) return;
  const { x } = d; let got = d.got;
  const g = gateOf(id, x.fields, got);
  if (g.ok) return;
  const bad = [...new Set([...badPaths(x.fields, g.problems), ...g.gaps.missing])];
  const now = (p: string) => (typeof got[p] === "string" ? (got[p] as string) : "");
  const items = bad.map(p => ({ path: p, now: now(p), why: [...g.problems.filter(q => badPaths(x.fields, [q]).includes(p)).map(q => `${q.group} · ${q.why}`), ...(g.gaps.missing.includes(p) ? ["비어 있음"] : [])].join(" / ") || "관문" }));
  writeFileSync(join(OUT(), `${id}-repair-request.json`), JSON.stringify({ problems: g.problems, missing: g.gaps.missing, items }, null, 1));
  if (!items.length) { console.log(`${id}: 고칠 칸을 칸 목록에서 찾지 못함 — 그대로 둔다`); return; }
  const fix = await callOnce(id, "repair", x.system, annualRepairUser(x.briefText, x.fields, items), budget);
  if (!fix || !fix.text) { console.log(`${id}: 다시 쓰기 없음(상한 · 실패) — 첫 원고 그대로`); return; }
  let patch: Record<string, string | string[]>;
  try { patch = parseAnnualWriter(fix.text); } catch (e) { console.log(`${id}: 다시 쓰기 JSON 아님 — ${String(e)}`); return; }
  const allowed = new Set(items.map(i => i.path));
  got = { ...got, ...Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.has(k))) };
  d.got = got;
  writeFileSync(MAT31_BOOKS[id].slots, `${JSON.stringify(slotsOf(x, id, got), null, 1)}\n`);
  const g2 = gateOf(id, x.fields, got);
  console.log(`${id}: 다시 쓴 뒤 관문 — 문제 ${g2.problems.length} · 칸 빠짐 ${g2.gaps.missing.length}`);
}

async function main() {
  const a = process.argv.slice(2), mode = a[0], si = a.indexOf("--set");
  if (si >= 0) { if (!(a[si + 1] in R2_SETS)) throw new Error(`--set ${a[si + 1]} — r2 | r21 | r23 | r24`); SET = a[si + 1] as R2SetId; }
  const setPeople = R2_SETS[SET].people as readonly R2Id[], ids = a.filter(x => (setPeople as readonly string[]).includes(x)) as R2Id[];
  const people = ids.length ? ids : [...setPeople];
  mkdirSync(join(DIR(), "prompt"), { recursive: true }); mkdirSync(OUT(), { recursive: true });
  if (mode === "prompt") {
    for (const id of people) {
      const x = writerInput(id);
      writeFileSync(join(DIR(), "prompt", `${id}-system.txt`), x.system); writeFileSync(join(DIR(), "prompt", `${id}-user.txt`), x.user);
      writeFileSync(join(DIR(), "prompt", `${id}-brief.md`), briefMarkdown(x.br)); writeFileSync(join(DIR(), "prompt", `${id}-fields.json`), `${JSON.stringify(x.fields, null, 1)}\n`);
      console.log(`${id}: 칸 ${x.fields.length} · 지시 ${x.system.length}자 · 입력 ${x.user.length}자 · 최악 $${worstCost(req(x.system, x.user)).toFixed(4)} · 키 ${rawKey(SETTINGS.C4.model, x.system, x.user, thinkingKey(THINKING))}`);
    }
    return;
  }
  if (mode !== "run") throw new Error("prompt | run --budget <USD>");
  const budget = budgetArg(a);
  loadDevEnv();
  ensureScope(SCOPE, SCOPE_CAP, "paid v1 생성 회차 전체(덕짱님 S2 결정 6, 2026-11-30: 전체 $25, 넘으면 멈추고 묻기)");
  const l = readLedger();
  console.log(`예산: 범위 ${SCOPE} 상한 $${l.scopes[SCOPE]?.cap} · 누적 $${spent(l, SCOPE).toFixed(4)} · 이번 실행 예산 $${budget} · 호출 상한 ${CAP()}(이미 ${liveCalls()})${R2_SETS[SET].perBook ? ` · 권마다 ${JSON.stringify(R2_SETS[SET].perBook)}` : ""}`);
  const todo = people.filter(id => { if (existsSync(MAT31_BOOKS[id].slots)) { console.log(`${id}: 칸 파일이 이미 있음 ${MAT31_BOOKS[id].slots} — 부르지 않는다`); return false; } return true; });
  const drafts = new Map<R2Id, Draft>();
  for (const id of todo) drafts.set(id, await writeFirst(id, budget));
  for (const id of todo) if (drafts.get(id)!.truncated) {
    if (!R2_SETS[SET].rewriteTruncated) { console.log(`${id}: 잘림 — 이 세트는 잘림 다시 쓰기를 하지 않는다(승인 목록 밖) · 멈추고 보고`); continue; }
    drafts.set(id, await writeFirst(id, budget, "rewrite"));
  }
  for (const id of todo) await repair(id, drafts.get(id)!, budget);
  console.log(`끝: 호출 ${liveCalls()}/${CAP()} · 이번 세트 비용 $${readCalls().reduce((s, c) => s + c.costUsd, 0).toFixed(4)}`);
}
if (process.argv[1]?.endsWith("r2-writer.ts")) main().catch(e => { console.error(e); process.exit(1); });

/**
 * paid v1 새 Book(로컬 파일만 — S1 결정 11, 설계안 §7). 운영 표와 섞이지 않는다: 저장소 .cache/paid/books/<bookId>.json(git 밖) + 검토 사본.
 * 읽기본(md) = 결과지 표(코드) + 원고(근거 표시 지움). 원본(json) = 입력 · 카드 · 판정 · 계획 · 프롬프트 해시 · 모델 · 설정 · 토큰 · 비용 · 시간 · 검사 · 원문.
 */
import type { PersonMaterial } from "./assemble";
import type { CheckResult } from "./check";
import { readableText } from "./check";
import type { ChapterPlan } from "./edit";
import type { WriterInput } from "./prompt";
import { PAID_WRITER_PROMPT_VERSION } from "./prompt";
import { resultSheet } from "./sheet";
import { CROSSWALK_VERSION } from "./crosswalk";
import { bookMbti } from "./measure/mbti";
import { inputMbti } from "./people";

export const PAID_BOOK_FORMAT = "paid-book-v1";
export type WriterSetting = { readonly name: "A" | "C4"; readonly model: string; readonly thinking: string; readonly effort: string | null; readonly maxTokens: number };
export const SETTINGS: Readonly<Record<"A" | "C4", WriterSetting>> = {
  // A: 생각 끄기 = between_tools(Sonnet 5.5의 유일한 끄기 값 — disabled는 400). 운영 MODEL_OPTIONS가 보낸다(book usage.sent에 기록).
  A: { name: "A", model: "claude-sonnet-5-5", thinking: "between_tools", effort: null, maxTokens: 48_000 },
  // C4 출력 한도 80K(S4-r3 답 4, 2026-11-30 — r1~r3 실측 최대 53,329토큰). 세운 · 대운처럼 긴 상품은 1권 실측 뒤 정한다(run.ts --c4-max).
  // effort는 6종 모두 high로 굳힘(S5-E 답 0장 · 1, 2026-12-03 — e1 medium은 종합에서 지침이 본문에 샜고 세운이 얇아졌다. 원가 차이 권당 $0.12~0.17).
  C4: { name: "C4", model: "claude-sonnet-5-5", thinking: "adaptive", effort: "high", maxTokens: 80_000 },
};
export type WriterRun = { readonly text: string; readonly finish: string; readonly usage: { readonly inputTokens: number; readonly cachedInputTokens: number; readonly outputTokens: number }; readonly thinkingTokens?: number; readonly costUsd: number; readonly ms: number; readonly firstTextMs: number | null; readonly requestId: string | null; readonly stop?: string | null; readonly sent?: unknown; /** P3-7b: 생각 요약 글(thinking.display summarized로 부른 개발 시험만 — 운영 Book에는 없다). */ readonly thinkingSummary?: string };

/** P5(S5-B 답 2): product · title · facts(상품 사실 표 — 결과지 뒤에 그린다)는 상품 책만. 없으면 종합. */
export function buildBook(a: { bookId: string; round: string; m: PersonMaterial; plan: readonly ChapterPlan[]; input: WriterInput; setting: WriterSetting; run: WriterRun; check: CheckResult; codeSha: string; useDraft: boolean; product?: string; title?: string; facts?: readonly string[] }) {
  const { m } = a;
  const json = {
    format: PAID_BOOK_FORMAT, bookId: a.bookId, round: a.round, product: a.product ?? "comprehensive", ...(a.title ? { title: a.title } : {}), createdAt: new Date().toISOString(),
    // P2-A 답 4 · 5: mbti = 입력(구매자 → 측정 때), mbtiComputed = 입력이 없어 내 답으로 계산한 유형(MBTI 장 글감에만 씀).
    person: { id: m.person.id, callName: m.person.callName, gender: m.person.gender, birth: m.person.birth, mbti: inputMbti(m.person), ...(bookMbti(m.person).computed ? { mbtiComputed: bookMbti(m.person).type } : {}) },
    time: { precision: m.time.precision, clock: m.time.clock, ...(m.time.approx ? { approx: m.time.approx } : {}), policy: m.time.policy, pillars: m.time.pillars, methods: m.time.methods ?? null, chartLines: m.time.chartLines, notes: m.time.notes, ...(m.time.assumed ? { assumed: m.time.assumed } : {}) },
    snapshot: m.person.snapshot ? { id: m.person.snapshot.id, schema: m.person.snapshot.data.schema, data: m.person.snapshot.data } : null,
    engines: { saju: { calendarVersion: m.saju.calculationVersion, pillars: m.saju.pillars }, ziwei: m.ziwei ? { calcVersion: m.ziwei.calcVersion, lifePalace: m.ziwei.lifePalace, fiveClass: m.ziwei.fiveClass } : null },
    versions: { ...m.versions, crosswalk: CROSSWALK_VERSION, prompt: PAID_WRITER_PROMPT_VERSION, code: a.codeSha, useDraft: a.useDraft },
    ...(m.partner ? { partner: { id: m.partner.person.id, callName: m.partner.person.callName, gender: m.partner.person.gender, mbti: inputMbti(m.partner.person), measured: Boolean(m.partner.person.snapshot) } } : {}),
    cards: m.cards, judgements: m.judgements, plan: a.plan, ...(a.facts?.length ? { facts: a.facts } : {}), ...(a.input.dropped.length ? { dropped: a.input.dropped } : {}),
    writer: a.setting, prompt: { inputHash: a.input.hash, systemChars: a.input.system.length, userChars: a.input.user.length, ...(a.input.version ? { version: a.input.version } : {}) },
    usage: { inputTokens: a.run.usage.inputTokens, cachedInputTokens: a.run.usage.cachedInputTokens, outputTokens: a.run.usage.outputTokens, thinkingTokens: a.run.thinkingTokens ?? null, costUsd: a.run.costUsd, totalMs: a.run.ms, firstTextMs: a.run.firstTextMs, finish: a.run.finish, stop: a.run.stop ?? null, requestId: a.run.requestId, sent: a.run.sent ?? null },
    raw: a.run.text, ...(a.run.thinkingSummary ? { thinkingSummary: a.run.thinkingSummary } : {}), check: a.check,
  };
  const sheet = resultSheet(m).markdown;
  const md = [`# ${a.bookId} — ${a.title ?? `종합 · ${m.person.id} ${m.person.callName}`} · 작가 ${a.setting.name}${a.input.version && a.input.version !== "paid-writer-v13" ? ` · 지침 ${a.input.version}` : ""}${a.run.thinkingSummary ? " · 생각 요약 받음(json thinkingSummary)" : ""}`, "",
    `- 본문 ${a.check.style.total as number}자 · 비용 $${a.run.costUsd.toFixed(4)} · ${Math.round(a.run.ms / 1000)}초 · 끝 ${a.run.finish} · 검사 후보 ${a.check.blocking}(${Object.entries(a.check.byId).map(([k, v]) => `${k} ${v}`).join(" · ") || "없음"})`, "", "---", "",
    ...sheet, ...(a.facts?.length ? ["### 상품 사실 표 (코드)", "", ...a.facts, ""] : []), "---", "", readableText(a.run.text).trim(), ""].join("\n");
  return { json, md };
}

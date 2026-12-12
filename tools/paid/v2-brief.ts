/**
 * MAT-3 2 · 5 · MAT-3.1 — 신년운 시안 책의 브리프를 만든다(호출 0 · 결정론). 고정 자료(reader-fixtures 책) + 시안 입력 파일(상황 · 나의 한 줄) + 저장된 운명 카드 → src/lib/paid/v2/annualBrief.ts.
 * 입력은 도구 인자가 아니라 입력 json이다(MAT-3.1 1 — 주문서 화면은 R-3): { version: "annual-input-1", jobStatus, relationshipStatus, line: { kind, text, area? } } → annualInput.ts parseAnnualInput.
 * 출력: <out>.json(R-2 작가가 받을 꼴) · <out>.md(검수용 — 칸마다 고른 단위 id · 글 · 까닭).
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-brief.ts --person P1|P2 [--input <입력 json>] --out <경로(확장자 없이)>
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { annualLensOf, isAnnualLens, lensMismatch, type AnnualLens } from "@/lib/paid/v2/lens";
import { isNoonSheet } from "@/lib/paid/order/birthTimeCopy";
import { dirname } from "node:path";
import { buildAnnualBrief, briefProblems, MR_QUIET, type AnnualBrief } from "@/lib/paid/v2/annualBrief";
import { maskLine, normalizeLine, parseAnnualInput, type AnnualOrderInput } from "@/lib/paid/v2/annualInput";
import { computeFortune, fortuneInputOf } from "@/lib/paid/v2/fortune";
import { measureOf, natalOf, type AnnualBookLike } from "@/lib/paid/v2/annualView";
import { isAnnualZiwei, type AnnualZiwei } from "@/lib/paid/v2/ziwei";
import { isAnnualMyeongri, type AnnualMyeongri } from "@/lib/paid/v2/myeongri";
import type { AnnualSlots } from "@/lib/paid/v2/annualSlots";

/** 시안 두 권(SELECT §6 · MAT-3.1 7): 유나 = R-1.3 고정 자료 · 운명 카드(XV 악마), 민재 = 기존 신년운 고정 자료(c3) · MAT-3에서 한 번 뽑은 카드(다시 뽑지 않음). 입력 · 칸 글은 MAT-3.1.
 *  INT-2: 자미 값(ziwei — 발행 때 고정, tools/paid/v2-ziwei-fix.ts가 한 번 씀) · 시간 없음 유나 P1t0(유나에서 출생 시간만 뺀 한 권 — 입력 · 운명 카드는 유나 것, 책은 v2-annual-fixtures make-p1t0). */
export const MAT31_BOOKS = {
  P1: { book: ".cache/paid/reader/r13-annual-P1-2027.json", tarot: ".cache/paid/v2/r13-annual-P1-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P1-2027-input.json", slots: ".cache/paid/v2/mat31-annual-P1-2027-slots.json", ziwei: ".cache/paid/v2/r13-annual-P1-2027-ziwei.json", myeongri: ".cache/paid/v2/r13-annual-P1-2027-myeongri.json" },
  P2: { book: ".cache/paid/reader/c3-annual-P2-2027.json", tarot: ".cache/paid/v2/mat3-annual-P2-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P2-2027-input.json", slots: ".cache/paid/v2/mat31-annual-P2-2027-slots.json", ziwei: ".cache/paid/v2/c3-annual-P2-2027-ziwei.json", myeongri: ".cache/paid/v2/c3-annual-P2-2027-myeongri.json" },
  P1t0: { book: ".cache/paid/reader/int2-annual-P1t0-2027.json", tarot: ".cache/paid/v2/r13-annual-P1-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P1-2027-input.json", slots: ".cache/paid/v2/int2-annual-P1t0-2027-slots.json", ziwei: ".cache/paid/v2/int2-annual-P1t0-2027-ziwei.json", myeongri: ".cache/paid/v2/int2-annual-P1t0-2027-myeongri.json" },
  /** INT-5 갈래 표본: 유나에서 성향 기록 · MBTI만 뺀 한 권(「기록 없음 · MBTI 없음」 — 시간 · 원국 · 자미 · 명리 · 입력 · 운명 카드는 유나 것). */
  P1x: { book: ".cache/paid/reader/int5-annual-P1x-2027.json", tarot: ".cache/paid/v2/r13-annual-P1-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P1-2027-input.json", slots: ".cache/paid/v2/int5-annual-P1x-2027-slots.json", ziwei: ".cache/paid/v2/r13-annual-P1-2027-ziwei.json", myeongri: ".cache/paid/v2/r13-annual-P1-2027-myeongri.json" },
  /** R-2 작가 품질 시험 두 권(INTERP-01 §13-7): C = 유나(시간 있음 · MBTI ENFP) + MEASURE-01 꼴 기록 — 입력 · 운명 카드 · 자미 · 명리는 유나 것 / A = 민재 − 시간 − MBTI − 기록 — 입력 · 운명 카드는 민재 것.
   *  칸(slots)은 신년 작가(annualWriter · tools/paid/r2-writer.ts)가 쓴 글(.cache만 — 커밋하지 않음). */
  R2C: { book: ".cache/paid/reader/r2-annual-C-2027.json", tarot: ".cache/paid/v2/r13-annual-P1-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P1-2027-input.json", slots: ".cache/paid/v2/r2-annual-C-2027-slots.json", ziwei: ".cache/paid/v2/r13-annual-P1-2027-ziwei.json", myeongri: ".cache/paid/v2/r13-annual-P1-2027-myeongri.json" },
  R2A: { book: ".cache/paid/reader/r2-annual-A-2027.json", tarot: ".cache/paid/v2/mat3-annual-P2-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P2-2027-input.json", slots: ".cache/paid/v2/r2-annual-A-2027-slots.json", ziwei: ".cache/paid/v2/r2-annual-A-2027-ziwei.json", myeongri: ".cache/paid/v2/r2-annual-A-2027-myeongri.json" },
  /** R-2.1(호출 0 · 작가 입력까지만): C = R2C 책 · 입력 · 렌즈 그대로(칸 파일만 따로 — R-2 v17 원고 r2-annual-C-2027-slots.json을 지킨다) / F = 민재(시간 있음 · ISTJ) + 기록 ①②③ 친구 7명 · 프리랜서 · 기혼(P2 입력). */
  R21C: { book: ".cache/paid/reader/r2-annual-C-2027.json", tarot: ".cache/paid/v2/r13-annual-P1-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P1-2027-input.json", slots: ".cache/paid/v2/r21-annual-C-2027-slots.json", ziwei: ".cache/paid/v2/r13-annual-P1-2027-ziwei.json", myeongri: ".cache/paid/v2/r13-annual-P1-2027-myeongri.json" },
  R21F: { book: ".cache/paid/reader/r21-annual-F-2027.json", tarot: ".cache/paid/v2/mat3-annual-P2-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P2-2027-input.json", slots: ".cache/paid/v2/r21-annual-F-2027-slots.json", ziwei: ".cache/paid/v2/c3-annual-P2-2027-ziwei.json", myeongri: ".cache/paid/v2/c3-annual-P2-2027-myeongri.json" },
  /** R-2.3(작가 v19 · 브리프 10): 같은 두 사람 — R21C · R21F 입력 그대로(책 · 입력 · 카드 · 자미 · 명리 · 렌즈 같음), 칸 파일만 따로(v18 원고를 지킨다). */
  R23C: { book: ".cache/paid/reader/r2-annual-C-2027.json", tarot: ".cache/paid/v2/r13-annual-P1-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P1-2027-input.json", slots: ".cache/paid/v2/r23-annual-C-2027-slots.json", ziwei: ".cache/paid/v2/r13-annual-P1-2027-ziwei.json", myeongri: ".cache/paid/v2/r13-annual-P1-2027-myeongri.json" },
  R23F: { book: ".cache/paid/reader/r21-annual-F-2027.json", tarot: ".cache/paid/v2/mat3-annual-P2-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P2-2027-input.json", slots: ".cache/paid/v2/r23-annual-F-2027-slots.json", ziwei: ".cache/paid/v2/c3-annual-P2-2027-ziwei.json", myeongri: ".cache/paid/v2/c3-annual-P2-2027-myeongri.json" },
  /** PKG-1 04: R24C · R24F = R21C · R21F 입력 그대로 · 작가 v20 · 브리프 11(씨앗 · 타로 없음). tarot 칸은 옛 시안 화면 호환만(작가 · 브리프는 읽지 않음). */
  R24C: { book: ".cache/paid/reader/r2-annual-C-2027.json", tarot: ".cache/paid/v2/r13-annual-P1-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P1-2027-input.json", slots: ".cache/paid/v2/r24-annual-C-2027-slots.json", ziwei: ".cache/paid/v2/r13-annual-P1-2027-ziwei.json", myeongri: ".cache/paid/v2/r13-annual-P1-2027-myeongri.json" },
  R24F: { book: ".cache/paid/reader/r21-annual-F-2027.json", tarot: ".cache/paid/v2/mat3-annual-P2-2027-tarot.json", input: ".cache/paid/v2/mat31-annual-P2-2027-input.json", slots: ".cache/paid/v2/r24-annual-F-2027-slots.json", ziwei: ".cache/paid/v2/c3-annual-P2-2027-ziwei.json", myeongri: ".cache/paid/v2/c3-annual-P2-2027-myeongri.json" },
} as const;
/** INT-5 발행 때 고정한 렌즈(tools/paid/v2-lens-fix.ts가 결과지에서 한 번 씀). */
export const LENS_FILES: Readonly<Record<keyof typeof MAT31_BOOKS, string>> = {
  P1: ".cache/paid/v2/r13-annual-P1-2027-lens.json", P2: ".cache/paid/v2/c3-annual-P2-2027-lens.json", P1t0: ".cache/paid/v2/int2-annual-P1t0-2027-lens.json", P1x: ".cache/paid/v2/int5-annual-P1x-2027-lens.json",
  /** R-2: C는 기록에서 읽은 렌즈(annualLensOfRecord — 23면 · 친구 답 6개 기준 · 끝낸 테스트), A는 결과지 길(기록 없음 — 모두 기록 없음). */
  R2C: ".cache/paid/v2/r2-annual-C-2027-lens.json", R2A: ".cache/paid/v2/r2-annual-A-2027-lens.json",
  R21C: ".cache/paid/v2/r2-annual-C-2027-lens.json", R21F: ".cache/paid/v2/r21-annual-F-2027-lens.json",
  R23C: ".cache/paid/v2/r2-annual-C-2027-lens.json", R23F: ".cache/paid/v2/r21-annual-F-2027-lens.json",
  R24C: ".cache/paid/v2/r2-annual-C-2027-lens.json", R24F: ".cache/paid/v2/r21-annual-F-2027-lens.json",
};
/**
 * 시안 칸 파일 읽기. R-2: 옛 시안(INT-5.3 전 P1x)의 9장 성향 열쇠 conflict · standard는 무료 실제 키 clash · strict로 읽는다(파일은 고치지 않는다 — 시안은 비교 기준으로만).
 */
export const LEGACY_TRAIT_KEY: Readonly<Record<string, string>> = { conflict: "clash", standard: "strict" };
export function readSlots(path: string): AnnualSlots {
  const s = JSON.parse(readFileSync(path, "utf8")) as AnnualSlots;
  if (!Object.keys(s.traits?.items ?? {}).some(k => k in LEGACY_TRAIT_KEY)) return s;
  return { ...s, traits: { ...s.traits, items: Object.fromEntries(Object.entries(s.traits.items).map(([k, v]) => [LEGACY_TRAIT_KEY[k] ?? k, v])) } };
}
/** 저장된 렌즈(꼴이 아니면 멈춘다 — 다시 읽지 않는다). */
export function readLens(path: string): AnnualLens {
  const z = JSON.parse(readFileSync(path, "utf8")) as unknown;
  if (!isAnnualLens(z)) throw new Error(`렌즈 꼴이 아님: ${path}`);
  return z;
}
/** 저장된 자미 값(꼴이 아니면 멈춘다 — 다시 계산하지 않는다). */
export function readZiwei(path: string): AnnualZiwei {
  const z = JSON.parse(readFileSync(path, "utf8")) as unknown;
  if (!isAnnualZiwei(z)) throw new Error(`자미 값 꼴이 아님: ${path}`);
  return z;
}
/** 저장된 명리 값(INT-3 — tools/paid/v2-myeongri-fix.ts가 발행 때 한 번 씀. 꼴이 아니면 멈춘다 — 다시 계산하지 않는다). */
export function readMyeongri(path: string): AnnualMyeongri {
  const z = JSON.parse(readFileSync(path, "utf8")) as unknown;
  if (!isAnnualMyeongri(z)) throw new Error(`명리 값 꼴이 아님: ${path}`);
  return z;
}
/** 입력 json → 검증된 입력(오류면 멈춘다 — 상황 모름이면 브리프를 만들지 않음). 오류 글에는 한 줄을 넣지 않는다. */
export function readAnnualInput(path: string): AnnualOrderInput {
  const r = parseAnnualInput(JSON.parse(readFileSync(path, "utf8")));
  if (!r.ok) throw new Error(`입력 오류(${path}): ${r.errors.map(e => `${e.field} — ${e.why}`).join(" / ")}`);
  return r.input;
}

/**
 * 위기 안전망 표본(SELECT-03 §1): 주문서에서는 막히는 한 줄(code crisis)을 책 칸에 넣어 본다(정상 흐름에서는 닿지 않는다 — 시험 · 측정 도구만).
 * 같은 상황 · 같은 종류로 검증을 지난 뒤 한 줄만 가림 처리한 위기 글로 바꾼다(책 안 판정은 lineWords crisisOf가 다시 한다).
 */
export function safetyNetInputOf(raw: { jobStatus: string; relationshipStatus: string; line: { kind: string; text: string; area?: string } }): AnnualOrderInput {
  const blocked = parseAnnualInput(raw);
  if (blocked.ok || blocked.errors[0]?.code !== "crisis") throw new Error("위기 표본이 아님(주문서에서 code crisis로 막혀야 한다)");
  const twin = parseAnnualInput({ ...raw, line: { kind: raw.line.kind, text: "올해는 몸과 마음을 잘 챙기고 싶어요", area: raw.line.area ?? "condition" } });
  if (!twin.ok) throw new Error(`위기 표본 상황 오류: ${twin.errors.map(e => e.field).join(",")}`);
  const m = maskLine(normalizeLine(raw.line.text));
  return { ...twin.input, line: { ...twin.input.line, text: m.text, masked: m.masked, areaFrom: "고객", suggested: null, crisis: true, decision: null } };
}
export function readSafetyNetInput(path: string): AnnualOrderInput { return safetyNetInputOf(JSON.parse(readFileSync(path, "utf8"))); }

export function briefOfFixture(person: keyof typeof MAT31_BOOKS, input: AnnualOrderInput = readAnnualInput(MAT31_BOOKS[person].input)): AnnualBrief {
  const f = MAT31_BOOKS[person];
  const book = JSON.parse(readFileSync(f.book, "utf8")) as AnnualBookLike;
  const spec = book.evidencePacket.fixture?.spec ?? `annual:${person}:2027`, year = Number(/:(\d{4})$/.exec(spec)?.[1]);
  const natal = natalOf(book.draft.sheet);
  return buildAnnualBrief({ key: spec, callName: book.draft.callName, fortune: computeFortune(fortuneInputOf(natal, year)), situation: input.situation, raw: { jobStatus: input.jobStatus, relationshipStatus: input.relationshipStatus }, measure: measureOf(book.draft.sheet), lens: lensOfFixture(person, book), line: input.line, ziwei: readZiwei(f.ziwei), myeongri: readMyeongri(f.myeongri), assumed: isNoonSheet(book.draft.sheet) });
}
/** 시안 책의 렌즈: 고정한 파일이 있으면 그 값(결과지와 어긋나면 멈춘다), 없으면 결과지에서 읽은 값. */
export function lensOfFixture(person: keyof typeof MAT31_BOOKS, book: AnnualBookLike): AnnualLens {
  const p = LENS_FILES[person];
  if (!existsSync(p)) return annualLensOf(book.draft.sheet, "fixture", () => new Date(0));
  const l = readLens(p), bad = lensMismatch(l, book.draft.sheet);
  if (bad.length) throw new Error(`렌즈가 결과지와 다름(${p}): ${bad.join(" / ")}`);
  return l;
}

/**
 * 브리프 읽기 꼴. writer = 작가가 읽는 꼴(writerBriefText): 씨앗이 있는 단위는 씨앗만(원문 · 까닭 줄 없음). 기본(검수 꼴)은 원문 + 「씨앗:」 줄.
 *  PKG-1 01(INTERP-01 §42): 작가에게 넘기지 않는 값 — 달 표 절기 칸 · 해 첫머리 절기(R-2.3 C 13달 모두 「(절기)에 드는 n월이에요」 — 달 카드 머리가 이미 절기 · 월건을 보인다) ·
 *   점수 숫자(운 · 영역 · 나의 한 줄 영역 — R-2.3 C 5장 「점수는 n점이고」, 세기 말만) · 타로(운명 카드 줄 · 답의 카드 칸 — 작가는 카드를 모른다). 계산 값 json(br.calc)은 그대로(엔진 대조).
 */
export function briefMarkdown(br: AnnualBrief, o: { readonly writer?: boolean } = {}): string {
  const c = br.calc, L: string[] = [];
  L.push(`# 브리프 ${br.key} — ${br.callName} · ${br.situation.label}`, "", `- 고객 상황(주문서 말 그대로): 일 상태 ${br.situation.raw.job} · 연애 상태 ${br.situation.raw.love}`, `- 판 ${br.version} · 씨앗 ${br.seed} · 세운 ${c.year} ${c.ganjiKo}(${c.ganji}) · 천간 ${c.stemGod} · 지지 본기 ${c.branchGod}`, "");
  L.push("## 1층 계산 값", "", `- 들어오는 운: ${c.lucks.map(l => `${l.name}(${l.basis}) ${l.level}`).join(" · ")}`, `- TOP 3: ${c.top.map(l => `${l.name} ${l.level}`).join(" · ")}`,
    `- 가장 좋은 달: ${c.best.join(" · ") || "없음"} · 쉬어 갈 달: ${c.rest.join(" · ") || "없음"}`, `- 세운 신호: ${c.yearSignals.join(" / ")}`,
    `- 올해 신살 · 귀인(운 세기 밖 — 근거 줄에 보임): ${c.yearMarks.join(" · ") || "없음"}`, ...Object.entries(c.markMeanings).map(([k, v]) => `  - ${k}: ${v}`), "", "| 영역 | 세기 | 좋은 달 | 운 | 신호 |", "| --- | --- | --- | --- | --- |",
    ...c.areas.map(a => `| ${a.name} | ${a.level} | ${a.bestLabel} ${a.bestMonths.join(" · ") || "없음"} | ${a.lucks.join(" · ")} | ${a.signals.join(" / ")} |`), "",
    "| 달 | 간지 | 운(세기) | 좋은/쉬어 갈 | 영역 세기(일 · 돈 · 사랑 · 사람 · 컨디션 · 변화) | 신살 · 귀인(운 세기 밖) |", "| --- | --- | --- | --- | --- | --- |",
    ...c.months.map(m => `| ${m.label}${m.best ? " ★좋은 달" : ""}${m.restMonth ? " ☾쉬어 갈 달" : ""} | ${m.ganjiKo} | ${m.lucks.map(l => `${l.name} ${l.level}`).join(" · ")} | ${m.good}/${m.rest} | ${Object.values(m.areas).join(" · ")} | ${m.marks.join(" · ") || "—"} |`), "",
    `- 성향(INT-5 갈래): ${c.traits.map(t => `${t.name}(${t.desc}) ${t.branch}${t.me !== null ? ` 나 ${t.me}%` : ""}${t.friend !== null ? ` · 친구 ${t.friend}%` : ""}${t.basis ? ` · ${t.basis}` : ""} · ${t.from}`).join(" / ")}`,
    `- 위로 한 줄: ${c.restSignal ? `가장 센 쉬어 갈 신호 ${c.restSignal.text}(${c.restSignal.key})` : "쉬어 갈 신호 없음 — 가장 센 운의 뜻"}`, "");
  const z = c.ziwei;
  L.push("## 3장 올해 네 별 — 자미 값(INT-2 · 발행 때 고정)", "", `- ${z.year} ${z.stem}${z.branch}년 · 명반 ${z.hasChart ? "있음" : "없음(출생 시간 없음 — 궁 · 명반 낱말 없이)"} · ${z.basis}`,
    ...z.rows.map(r => `- ${r.mutagenKo}(${r.mutagenEasy}) ${r.starKo}(${r.starEasy})${r.palaceKo ? ` → ${r.palaceKo}(${r.palaceEasy}${r.areaName ? ` · 영역 ${r.areaName}` : " · 영역 없음 — 3장에서만"})` : ""}`),
    ...(z.life ? [`- 유년 명궁 ${z.life.palaceKo}(${z.life.easy}) · ${z.life.branch}`] : []), ...(z.decadal ? [`- 그해 대한 ${z.decadal.palaceKo} · ${z.decadal.startYear} ~ ${z.decadal.endYear}`] : []), "");
  const mr = c.myeongri;
  L.push("## 2장 해석 사슬 — 명리 값(INT-3 · 발행 때 고정)", "", `- 타고난 판: 일간 ${mr.dayMaster} · ${mr.season}에 태어남 · 오행 ${mr.balance} · 조후 ${mr.climate}`,
    `- 지금 10년(${mr.decade.state}): ${mr.decade.lines.join(" / ")}${mr.decade.notice ? ` · 엔진 안내: ${mr.decade.notice}` : ""}`, `- 올해 기운: 천간 ${mr.year.stemGod} · 지지 본기 ${mr.year.branchGod}`,
    `- 닿는 자리: ${mr.touches.join(" / ") || "없음"} · 세운 × 대운: ${mr.yearDayun.join(" · ") || "없음"}`,
    `- 채움 판정(엔진 값만 · 억부 안 씀): ${mr.fill.map(f => `${f.kind} ${f.element}(${f.by} ${f.char}) — ${f.basis}`).join(" / ") || "채움 · 넘침 없음"}`,
    `- 고리(판 2.3 — 같은 글자 = 한 고리 · 본문 좋은 쪽 2 + 넘침 1 · 판 3 같은 길은 한마디): ${mr.quiet ? `고리 없음 — 「${MR_QUIET}」` : mr.rings.map(r => `${r.source} ${r.char}[${r.kinds.join("·")}]${r.body === "echo" ? " 같은 길(한마디)" : r.body ? ` 본문 ${r.body}` : " 근거에만"}`).join(" / ")}`,
    ...(mr.countDiffs.length ? [`- 개수 규칙과 다른 곳(보고용 — 책은 엔진을 따름): ${mr.countDiffs.join(" / ")}`] : []), "");
  const cr = c.cross;
  L.push("## 명리 × 자미 결합(INT-4 — cross.ts 판정)", "", ...(!cr.hasChart ? ["- 출생 시간 없음 — 결합 없음(궁을 모름): 1장 한 줄 · 5장 결합 문장 칸 없음"]
    : [`- 1장 「두 풀이가 함께 가리키는 곳」: ${cr.glance ? cr.pairs.find(p => p.area === cr.glance)!.name : "없음(겹침 영역 없음 — 칸을 그리지 않음)"}`,
      ...(cr.pairs.length ? cr.pairs.flatMap(p => [`- ${p.name}: ${p.relation}(「${p.phrase}」) — 명리 ${p.myeongri.level}${p.myeongri.lucks.length ? `(${p.myeongri.lucks.join(" · ")})` : ""}${p.myeongri.bestMonths.length ? ` · ${p.myeongri.bestLabel} ${p.myeongri.bestMonths.join(" · ")}` : ""} × 자미 ${p.ziwei.map(z => `${z.mutagenKo} ${z.starKo}(${z.palaceKo})`).join(" · ")}${p.others.length ? ` · 쓰지 않을 사화 ${p.others.join(" · ")}` : ""}${p.mixed ? " · 엇갈림 감도 있음(겹침으로 봄)" : ""}`,
        ...(["mr", "zw"] as const).map(k => { const f = p.looks[k]; return `  - ${k === "mr" ? "명리" : "자미"} 모습: ${f.why}${f.got ? ` ${f.got}` : ""} · 찾은 곳 ${f.tried.map(x => `${x.id} ${x.left}/${x.looks}`).join(" · ") || "없음"}`; })]) : ["- 결합 있는 영역 없음"])]), "");
  const hw = c.how, ax = (h: { name: string; pole: string; source: string; basis: string; against: string | null }) => `${h.name} ${h.pole}쪽(${h.source} · ${h.basis}${h.against ? ` · 엇갈림 ${h.against}` : ""})`;
  L.push("## 「어떻게」 — 정답지 값 · 결합 쌍(INT-5 · how.ts)", "", `- MBTI ${hw.mbti ?? "없음"} · 일간 ${hw.dayMaster} · 명궁 주성 ${hw.stars.join(" · ") || "없음(시간 없음)"}`,
    `- 정답지 값(근거 차례 나 → 친구 → MBTI → 명궁 → 일간): ${hw.values.map(ax).join(" / ") || "없음"}`,
    ...hw.pairs.map(p => `- 결합 쌍 ${p.area}: 무엇 ${p.what} × 어떻게 ${ax(p.how)} — ${p.because}`),
    ...hw.single.map(x => `- 쌍 아님 ${x.area}: ${x.why}`),
    `- 13장 쌍: ${hw.line ? `${hw.line.area} · ${ax(hw.line.how)} · 별 ${hw.line.stars.join(" · ") || "없음"} — ${hw.line.because}` : "없음"}`,
    `- 3장 네 별 × 내 결: ${hw.mine.map(m => `${m.mutagen} ${m.star} ${m.starPole} × ${ax(m.how)}`).join(" / ") || "없음(시간 있음 또는 맞는 차원 없음)"}`,
    `- 내 성향으로: ${hw.self ?? "없음"}`, "");
  const ln = c.line;
  L.push("## 나의 한 줄 — 계산 값", "", `- 한 줄(${ln.kind} · 고객 글 — 자기 칸에 글자 그대로, 생성 문장 안에 넣지 않음): 「${ln.text}」${ln.masked.length ? ` · 가림 ${ln.masked.join(" · ")}` : ""}`,
    `- 영역 ${ln.areaName}(${ln.areaFrom}) · ${ln.level}${ln.quiet ? " · 조용 — 「크게 움직이는 해는 아니에요」" : ""} · ${ln.bestLabel} ${ln.bestMonths.join(" · ") || "없음"} · 쉬어 갈 달 ${ln.restMonths.join(" · ") || "없음"}`,
    `- 닿는 신호: ${ln.signals.join(" / ") || "없음"} · 운: ${ln.lucks.join(" · ") || "없음"}`,
    `- 답의 결: ${ln.askAs}${ln.decision ? ` · ${ln.decision} 결정 — 흐름 · 시기만` : ""}${ln.crisis ? " · 위기 낱말 — 고정 안내(운세 답 없음)" : ""}`,
    `- 계획 장 다시 부를 분기: ${ln.recall ? `${ln.recall.label}(${ln.recall.months.join(" · ")})` : "없음"}`, "");
  L.push("## 칸마다 고른 단위", "", ...(o.writer ? ["- 「씨앗」이라 적힌 단위는 원문 대신 씨앗(무슨 일 · 어디서 · 누구와)만 싣는다 — 문장은 이 사람 장면으로 새로 쓴다.", ""] : []));
  for (const s of br.slots) {
    L.push(`### ${s.path} — ${s.need}`, "");
    if (!s.units.length) { L.push("- (재료 없음)", ""); continue; }
    s.groups.forEach((g, gi) => {
      L.push(`- 묶음 ${gi + 1} · ${g.signal}`);
      for (const id of g.ids) {
        const u = s.units.find(x => x.id === id)!;
        if (o.writer && u.seed) { L.push(`  - \`${u.id}\` (${u.kind} · ${u.domain} · 씨앗) ${u.seed}`); continue; }
        L.push(`  - \`${u.id}\` (${u.kind} · ${u.domain}${u.legacy ? " · 옛 장면" : ""}) ${u.text}`, ...(u.seed ? [`    - 씨앗: ${u.seed}`] : []), `    - 까닭: 순위 ${u.why.rank}${u.why.rank >= 100 ? "(닿은 영역 밖)" : ""} · ${u.why.cond} · 같은 순위 후보 ${u.why.ties}`);
      }
    });
    L.push("");
  }
  const probs = briefProblems(br);
  L.push("## 브리프 검사", "", probs.length ? probs.map(p => `- ${p.kind} · ${p.path} · ${p.detail}`).join("\n") : "- 빈 칸 0 · 같은 단위 0 · 조건 어긋남 0 · 쓰는 법 둘 0 · 같은 신호 같은 영역 · 종류 0 · 영역 카드 첫 장면 0 · 해 볼 것 신호 0 · 신호 묶음 0 · 위로 칸 0 · 7장 칸 0 · 8장 칸(타로 없음) 0 · 9장 칸 0 · 3장 칸 0 · 2장 칸 0 · 풀이 칸 쓰는 법 0", "");
  return L.join("\n");
}

function main() {
  const a = process.argv.slice(2), opt = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const person = (opt("--person") ?? "P1") as keyof typeof MAT31_BOOKS, out = opt("--out");
  if (!out) throw new Error("--out 경로를 주세요");
  const br = briefOfFixture(person, readAnnualInput(opt("--input") ?? MAT31_BOOKS[person].input));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(`${out}.json`, JSON.stringify(br, null, 1) + "\n");
  writeFileSync(`${out}.md`, briefMarkdown(br));
  const probs = briefProblems(br);
  console.log(`${br.key} ${br.situation.label}: 칸 ${br.slots.length} · 단위 ${br.slots.reduce((n, s) => n + s.units.length, 0)} · 옛 장면 ${br.slots.flatMap(s => s.units).filter(u => u.legacy).length} · 문제 ${probs.length}`);
  for (const p of probs) console.log(`  ${p.kind} ${p.path} ${p.detail}`);
}
if (process.argv[1]?.endsWith("v2-brief.ts")) main();

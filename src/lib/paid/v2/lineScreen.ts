import "server-only";
/**
 * 나의 한 줄 거르개(SELECT-03 §1 · 12-10 결정) — 서버 전용. 낱말 표(lineWords) 다음에 OpenAI 무료 거르개(moderation)로 뜻을 한 번 더 본다.
 *  - 보내는 것: 가림 처리(전화 · 주소 · 주민번호 → 「(가림)」) 뒤의 한 줄 글자만(과장 · 관용 표현은 평범한 말로 바꿔서 — lineWords forModeration). 이름 · 계정 · 생년 · 주문 정보는 보내지 않는다.
 *  - 판정: self-harm 갈래(self-harm · intent · instructions) → 위기(막고 안내). sexual · harassment · hate · violence 갈래(아래 갈래 포함) → 거절(다시 써 주세요).
 *    illicit 갈래는 쓰지 않는다(「코인 · 대출」 같은 돈 고민을 막지 않게).
 *  - 실패 · 2초 안에 답 없음 · 키 없음 · 꼴이 다름 → 낱말 표만으로 판정하고 진행한다(판매를 막지 않는다).
 *  - 응답(점수 · 갈래)은 판정 두 값(위기 · 거절)으로 줄이고 버린다. 저장 · 로그 · 진단 · 오류 글에 한 줄도 응답도 남기지 않는다.
 *  - OpenAI로 보내는 것은 처리 위탁 · 국외 이전 — 처리방침 반영은 R-3(문구 초안은 MAT-3.2 보고서).
 * 주문 API 연결은 R-3(지금은 함수와 시험까지).
 */
import { CRISIS_ERROR, REJECT_ERROR, maskLine, normalizeLine, parseAnnualInput, type AnnualInputError, type AnnualInputResult } from "./annualInput";
import { forModeration } from "./lineWords";

export const MODERATION_URL = "https://api.openai.com/v1/moderations";
export const MODERATION_MODEL = "omni-moderation-latest";
export const MODERATION_TIMEOUT_MS = 2000;
/** 위기로 보는 갈래. */
export const CRISIS_CATEGORIES = ["self-harm", "self-harm/intent", "self-harm/instructions"] as const;
/** 거절(다시 써 주세요)로 보는 갈래. */
export const REJECT_CATEGORIES = ["sexual", "sexual/minors", "harassment", "harassment/threatening", "hate", "hate/threatening", "violence", "violence/graphic"] as const;

/** 거르개 판정(응답에서 이 두 값만 남긴다). */
export type ModerationVerdict = { readonly crisis: boolean; readonly reject: boolean };
/** 거르개 결과: checked = 답을 받음 · 나머지는 낱말 표만으로 판정한 까닭(한 줄 · 응답은 없다). */
export type ModerationStatus = "checked" | "no-key" | "timeout" | "http-error" | "network-error" | "bad-shape";
export type ModerationOutcome = { readonly status: "checked"; readonly verdict: ModerationVerdict } | { readonly status: Exclude<ModerationStatus, "checked"> };
export type ScreenOptions = {
  /** 시험 · 도구용 fetch(기본 전역 fetch). */
  readonly fetchImpl?: typeof fetch;
  /** 기본 process.env.OPENAI_API_KEY. 없으면 부르지 않는다. */
  readonly apiKey?: string;
  readonly timeoutMs?: number;
};

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** 응답 → 판정(갈래 참/거짓만 본다 — 점수는 읽지 않는다). 꼴이 다르면 null. */
export function verdictOf(json: unknown): ModerationVerdict | null {
  const r0 = isRec(json) && Array.isArray(json.results) ? json.results[0] : null;
  const cats = isRec(r0) && isRec(r0.categories) ? r0.categories : null;
  if (!cats) return null;
  const on = (ks: readonly string[]) => ks.some(k => cats[k] === true);
  return { crisis: on(CRISIS_CATEGORIES), reject: on(REJECT_CATEGORIES) };
}

/** 거르개 한 번(가림 처리 뒤 글자만 받는다). 실패는 던지지 않고 status로 돌려준다. */
export async function moderateLine(maskedText: string, opt: ScreenOptions = {}): Promise<ModerationOutcome> {
  const key = opt.apiKey ?? process.env.OPENAI_API_KEY ?? "";
  if (!key) return { status: "no-key" };
  const f = opt.fetchImpl ?? fetch, ms = opt.timeoutMs ?? MODERATION_TIMEOUT_MS;
  const ac = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"timeout">(res => { timer = setTimeout(() => { ac.abort(); res("timeout"); }, ms); });
  const call = (async (): Promise<ModerationOutcome> => {
    let res: Response;
    try {
      res = await f(MODERATION_URL, {
        method: "POST", signal: ac.signal, cache: "no-store",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: MODERATION_MODEL, input: forModeration(maskedText) }),
      });
    } catch { return { status: ac.signal.aborted ? "timeout" : "network-error" }; }
    if (!res.ok) return { status: "http-error" };
    let json: unknown;
    try { json = await res.json(); } catch { return { status: ac.signal.aborted ? "timeout" : "bad-shape" }; }
    const verdict = verdictOf(json);
    return verdict ? { status: "checked", verdict } : { status: "bad-shape" };
  })();
  try {
    const r = await Promise.race([call, late]);
    return r === "timeout" ? { status: "timeout" } : r;
  } finally { clearTimeout(timer); }
}

export type ScreenedInput = {
  readonly result: AnnualInputResult;
  /** 어디서 걸렸나(낱말 표 · 거르개) — 안 걸렸으면 null. */
  readonly by: "낱말 표" | "거르개" | null;
  readonly moderation: ModerationStatus | "not-called";
};

/**
 * 주문서 값 → 검증 + 거르기(결제 전). 낱말 표가 먼저 보고(위기 · 거절이면 거르개를 부르지 않는다), 한 줄이 통과하면 거르개를 부른다.
 * 다른 칸(일 · 연애 상태 등)에 오류가 있어도 한 줄이 통과했으면 거르개를 부른다(위기 안내는 그 자리에서 보여야 하므로).
 */
export async function screenAnnualInput(raw: unknown, opt: ScreenOptions = {}): Promise<ScreenedInput> {
  const parsed = parseAnnualInput(raw);
  const errs = parsed.ok ? [] : parsed.errors;
  const lineErr = errs.find(e => e.field === "line.text");
  if (lineErr) return { result: parsed, by: lineErr.code ? "낱말 표" : null, moderation: "not-called" };
  const r = (raw ?? {}) as { line?: { text?: unknown } };
  const masked = parsed.ok ? parsed.input.line.text : maskLine(normalizeLine(r.line?.text)).text;
  const m = await moderateLine(masked, opt);
  if (m.status !== "checked" || (!m.verdict.crisis && !m.verdict.reject)) return { result: parsed, by: null, moderation: m.status };
  // 위기가 거절보다 먼저(둘 다 걸리면 안내를 보인다). 영역 오류는 한 줄을 바꾸면 다시 보므로 뺀다.
  const hit: AnnualInputError = m.verdict.crisis ? CRISIS_ERROR : REJECT_ERROR;
  const rest = errs.filter(e => e.field !== "line.area");
  return { result: { ok: false, errors: [hit, ...rest] }, by: "거르개", moderation: "checked" };
}

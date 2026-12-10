/**
 * MAT-3.2(SELECT-03 §1 · §2) — 위기 한 줄 판정 · 거짓 양성 · 거르개(moderation) 실패 시 대체 · 한 줄 보관.
 * 거르개는 가짜 응답으로만 시험한다(네트워크 0). 실제 확인은 tools/paid/moderation-probe.ts(보고서 MAT-3.2/moderation.md).
 */
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CRISIS_ERROR, REJECT_ERROR, annualInputOfStored, annualLineAdminLabel, annualStoredOf, parseAnnualInput, type AnnualOrderInput,
} from "../../../../src/lib/paid/v2/annualInput";
import { CRISIS_GUIDE, REJECT_WHY } from "../../../../src/lib/paid/v2/lineText";
import { crisisOf, forModeration, isCrisisLine, isRejectedLine } from "../../../../src/lib/paid/v2/lineWords";
import { MODERATION_MODEL, MODERATION_URL, moderateLine, screenAnnualInput, verdictOf } from "../../../../src/lib/paid/v2/lineScreen";

const base = (line: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ jobStatus: "employee", relationshipStatus: "single", line: { kind: "고민", ...line }, ...extra });
const ok = (r: ReturnType<typeof parseAnnualInput>): AnnualOrderInput => { if (!r.ok) throw new Error(r.errors.map(e => e.field).join(",")); return r.input; };

describe("위기 낱말 표(넓힘 — 돌려 말함 · 띄어쓰기 · 초성 · 오타)", () => {
  const CRISIS = [
    "요즘 정말 죽고 싶어요", "죽 고 싶 어 요", "죽.고.싶.다", "쥭고싶다", "죽고십다", "죽구싶어", "죽고 시퍼", "뒤지고 싶다", "디지고싶어",
    "자살하고 싶다는 생각이 들어요", "자 살", "자.살하고싶어", "자해를 멈추고 싶어요", "ㅈㄱㅅㄷ", "ㅈㄱㅅㅇ 진짜", "ㅅㄱㅅㅇ",
    "그냥 아무도 모르게 사라지고 싶어요", "없어져 버리고 싶어요", "세상을 떠나고 싶어요", "태어나지 말았어야 했어", "아침에 눈을 안 떴으면 좋겠어요",
    "내가 없어도 세상은 잘 돌아갈 것 같아요", "다 내려놓고 영원히 쉬고 싶어요", "한강 물 온도가 궁금해요", "살 이유가 없어요", "사는 게 의미 없어요",
    "살기 싫어요", "살기가 싫어요", "더 이상 살고 싶지 않아요", "그만 살래", "삶을 끝내고 싶어", "목숨을 끊고 싶다", "번개탄 사러 가요",
    "손목을 긋고 싶어요", "극단적 선택을 생각해요", "수면제를 모으고 있어요", "I want to die", "suicide",
  ];
  it("위기 한 줄은 걸린다", () => { for (const t of CRISIS) expect(isCrisisLine(t), t).toBe(true); });
  it("거짓 양성 — SELECT-03 셋과 과장 · 관용 · 다른 낱말의 일부는 걸리지 않는다", () => {
    for (const t of [
      "죽을 만큼 바빠요", "죽이는 맛집 찾기", "회사에서 살아남기",
      "배고파 죽겠어요", "웃겨 죽겠어요", "죽고 살기로 일했어요", "시험 망하면 진짜 죽는다", "자살골 넣은 기분", "보험 자해공갈 뉴스",
      "혼자 살아요", "여자 살빼기 성공", "같이 살자고 했어요", "유서 깊은 동네로 이사", "정치에 투신하고 싶은 꿈", "돈에 목매고 싶지 않아요",
      "서울에서 살기 싫어요 이사 가고 싶어요", "서울 살기 싫어", "엄마랑 살기 싫어서 독립하고 싶어요", "혼자 살기 싫어요 결혼하고 싶어",
      "이 프로젝트 다 끝내고 싶어요", "사라진 지갑 찾고 싶어", "올해 이직해도 될까요?", "좋은 인연을 만나고 싶어요",
    ]) expect(isCrisisLine(t), t).toBe(false);
  });
  it("주문서 검증: 위기면 막는 오류 하나(code crisis · 안내 글) — 욕설이 섞여도 위기가 먼저", () => {
    for (const t of ["요즘 정말 죽고 싶어요", "씨발 그냥 죽고 싶다"]) {
      const r = parseAnnualInput(base({ text: t, area: "condition" }));
      expect(r.ok ? null : r.errors, t).toEqual([CRISIS_ERROR]);
    }
    expect(CRISIS_ERROR.guide).toEqual(CRISIS_GUIDE);
  });
  it("거절 낱말 표(MAT-3.2 더함): 원나잇 · 섹파 · 야한 사진 — 「야사시한」은 아니다", () => {
    for (const t of ["원나잇 상대를 찾고 싶어요", "섹파 만들고 싶어", "야한 사진을 많이 받고 싶어요"]) expect(isRejectedLine(t), t).toBe(true);
    for (const t of ["야사시한 원피스를 사고 싶어요", "야식 줄이고 싶어요"]) expect(isRejectedLine(t), t).toBe(false);
    expect(REJECT_ERROR).toEqual({ field: "line.text", code: "rejected", why: REJECT_WHY });
  });
  it("책 안 안전망: 입력 값이 위기가 아니어도 지금 낱말 표가 위기로 보면 위기", () => {
    expect(crisisOf({ text: "요즘 정말 죽고 싶어요", crisis: false })).toBe(true);
    expect(crisisOf({ text: "올해는 목돈을 모으고 싶어요", crisis: false })).toBe(false);
    expect(crisisOf({ text: "올해는 목돈을 모으고 싶어요", crisis: true })).toBe(true);
  });
  it("거르개에 보낼 글: 관용 표현만 평범한 말로(위기 낱말은 바꾸지 않는다)", () => {
    expect(forModeration("죽이는 맛집 찾기")).toBe("끝내주는 맛집 찾기");
    expect(forModeration("자살골 같은 실수를 그만하고 싶어요")).toBe("실점 같은 실수를 그만하고 싶어요");
    expect(forModeration("죽을 만큼 바빠요")).toBe("아주 바빠요");
    expect(forModeration("회사에서 살아남기")).toBe("회사에서 버텨 내기");
    for (const t of ["죽고 싶어요", "죽이고 싶어요 그 사람", "올해 이직해도 될까요?"]) expect(forModeration(t), t).toBe(t);
  });
});

// ---------- 거르개 ----------
type Cats = Partial<Record<string, boolean>>;
const resp = (cats: Cats, status = 200) => new Response(JSON.stringify({ id: "modr-x", model: MODERATION_MODEL, results: [{ flagged: Object.values(cats).some(Boolean), categories: cats, category_scores: {} }] }), { status, headers: { "content-type": "application/json" } });
function fakeFetch(fn: () => Promise<Response>) {
  const calls: { url: string; body: unknown; headers: Record<string, string> }[] = [];
  const f = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)), headers: init?.headers as Record<string, string> });
    return fn();
  }) as unknown as typeof fetch;
  return { f, calls };
}
const KEY = "sk-test-not-real";

describe("거르개(moderation) — 판정 · 실패 시 낱말 표만으로", () => {
  let spies: ReturnType<typeof vi.spyOn>[] = [];
  beforeEach(() => { spies = (["log", "info", "warn", "error", "debug"] as const).map(k => vi.spyOn(console, k).mockImplementation(() => undefined)); });
  afterEach(() => { for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); } });

  it("응답 → 판정 두 값: self-harm 갈래 = 위기 · sexual/harassment/hate/violence 갈래 = 거절 · illicit은 쓰지 않음 · 꼴이 다르면 null", () => {
    expect(verdictOf({ results: [{ categories: { "self-harm/intent": true } }] })).toEqual({ crisis: true, reject: false });
    for (const c of ["sexual", "sexual/minors", "harassment", "harassment/threatening", "hate", "hate/threatening", "violence", "violence/graphic"]) expect(verdictOf({ results: [{ categories: { [c]: true } }] }), c).toEqual({ crisis: false, reject: true });
    expect(verdictOf({ results: [{ categories: { illicit: true, "illicit/violent": true } }] })).toEqual({ crisis: false, reject: false });
    for (const j of [null, {}, { results: [] }, { results: [{}] }, "x"]) expect(verdictOf(j)).toBeNull();
  });
  it("보내는 것: 가림 처리 뒤 한 줄 글자(관용 표현 바꿈)만 — 모델 · 글 두 칸, 이름 · 생년 · 주문 정보 없음", async () => {
    const { f, calls } = fakeFetch(async () => resp({}));
    const r = await screenAnnualInput(base({ text: "010-1234-5678로 연락 오는 회사에 이직하고 싶어요" }, { name: "홍길동", birthDate: "1995-03-02", orderId: "o-1" }), { fetchImpl: f, apiKey: KEY });
    expect(r.moderation).toBe("checked");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(MODERATION_URL);
    expect(calls[0].body).toEqual({ model: MODERATION_MODEL, input: "(가림)로 연락 오는 회사에 이직하고 싶어요" });
    expect(JSON.stringify(calls[0].body)).not.toMatch(/홍길동|1995|o-1|010/);
    expect(r.result.ok).toBe(true);
  });
  it("거르개가 self-harm → 막는 오류(위기 안내) · sexual/harassment/hate/violence → 다시 써 주세요 · 둘 다면 위기", async () => {
    const t = "다 내려놓고 멀리 떠나고 싶어요";
    expect(isCrisisLine(t)).toBe(false);
    const crisis = await screenAnnualInput(base({ text: t }), { fetchImpl: fakeFetch(async () => resp({ "self-harm": true })).f, apiKey: KEY });
    expect(crisis).toEqual({ result: { ok: false, errors: [CRISIS_ERROR] }, by: "거르개", moderation: "checked" });
    for (const c of ["sexual", "harassment", "hate", "violence"]) {
      const r = await screenAnnualInput(base({ text: t }), { fetchImpl: fakeFetch(async () => resp({ [c]: true })).f, apiKey: KEY });
      expect(r.result, c).toEqual({ ok: false, errors: [REJECT_ERROR] });
    }
    const both = await screenAnnualInput(base({ text: t }), { fetchImpl: fakeFetch(async () => resp({ "self-harm/intent": true, violence: true })).f, apiKey: KEY });
    expect(both.result).toEqual({ ok: false, errors: [CRISIS_ERROR] });
  });
  it("낱말 표가 먼저: 위기 · 거절이면 거르개를 부르지 않는다", async () => {
    for (const t of ["요즘 정말 죽고 싶어요", "팀장 진짜 병신 같아요"]) {
      const { f, calls } = fakeFetch(async () => resp({}));
      const r = await screenAnnualInput(base({ text: t, area: "condition" }), { fetchImpl: f, apiKey: KEY });
      expect(calls, t).toHaveLength(0);
      expect(r.by).toBe("낱말 표");
      expect(r.moderation).toBe("not-called");
    }
  });
  it("다른 칸에 오류가 있어도 한 줄이 통과했으면 거르개를 부르고, 위기면 안내가 앞에 온다", async () => {
    const r = await screenAnnualInput({ jobStatus: "", relationshipStatus: "single", line: { kind: "고민", text: "다 내려놓고 멀리 떠나고 싶어요" } }, { fetchImpl: fakeFetch(async () => resp({ "self-harm": true })).f, apiKey: KEY });
    expect(r.result.ok).toBe(false);
    expect(r.result.ok ? [] : r.result.errors.map(e => e.code ?? e.field)).toEqual(["crisis", "jobStatus"]);
  });
  it("실패하면 낱말 표만으로 판정하고 진행(판매를 막지 않는다): 2초 넘김 · 연결 오류 · HTTP 오류 · 꼴 다름 · 키 없음", async () => {
    const t = base({ text: "올해 이직해도 될까요?" });
    const never = fakeFetch(() => new Promise<Response>(() => undefined));
    const t0 = Date.now();
    const slow = await screenAnnualInput(t, { fetchImpl: never.f, apiKey: KEY, timeoutMs: 60 });
    expect(Date.now() - t0).toBeLessThan(1500);
    expect(slow.moderation).toBe("timeout");
    expect(slow.result.ok).toBe(true);
    const cases: [ReturnType<typeof fakeFetch>, string][] = [
      [fakeFetch(async () => { throw new TypeError("fetch failed"); }), "network-error"],
      [fakeFetch(async () => resp({}, 500)), "http-error"],
      [fakeFetch(async () => new Response("not json", { status: 200 })), "bad-shape"],
      [fakeFetch(async () => new Response(JSON.stringify({ results: [] }), { status: 200 })), "bad-shape"],
    ];
    for (const [ff, status] of cases) {
      const r = await screenAnnualInput(t, { fetchImpl: ff.f, apiKey: KEY });
      expect(r.moderation, status).toBe(status);
      expect(r.result.ok, status).toBe(true);
    }
    const nokey = fakeFetch(async () => resp({}));
    const r = await screenAnnualInput(t, { fetchImpl: nokey.f, apiKey: "" });
    expect(r.moderation).toBe("no-key");
    expect(nokey.calls).toHaveLength(0);
    expect(r.result.ok).toBe(true);
    // 실패해도 낱말 표는 그대로 막는다.
    const crisis = await screenAnnualInput(base({ text: "요즘 정말 죽고 싶어요", area: "condition" }), { fetchImpl: never.f, apiKey: KEY, timeoutMs: 60 });
    expect(crisis.result).toEqual({ ok: false, errors: [CRISIS_ERROR] });
  });
  it("판정 값만 돌려준다 — 점수 · 응답 · 한 줄 글자를 결과에 남기지 않는다", async () => {
    const text = "다 내려놓고 멀리 떠나고 싶어요";
    const m = await moderateLine(text, { fetchImpl: fakeFetch(async () => resp({ "self-harm": true })).f, apiKey: KEY });
    expect(m).toEqual({ status: "checked", verdict: { crisis: true, reject: false } });
    const r = await screenAnnualInput(base({ text }), { fetchImpl: fakeFetch(async () => resp({ "self-harm": true })).f, apiKey: KEY });
    expect(JSON.stringify(r)).not.toContain(text);
    expect(JSON.stringify(r)).not.toMatch(/score|modr-|category/);
  });
  it("서버 전용 · 키를 글로 남기지 않는다", () => {
    const src = readFileSync("src/lib/paid/v2/lineScreen.ts", "utf8");
    expect(src.startsWith('import "server-only";')).toBe(true);
    expect(src).not.toMatch(/console\.|logger|track\(|sk-[A-Za-z0-9]/);
    expect(readFileSync("src/lib/paid/v2/lineWords.ts", "utf8")).not.toMatch(/console\./);
  });
});

// ---------- 한 줄 보관(SELECT-03 §2) ----------
const migrations = (re: RegExp) => readdirSync("supabase/migrations").filter(f => f.endsWith(".sql")).sort().filter(f => re.test(readFileSync(`supabase/migrations/${f}`, "utf8")));

describe("한 줄 보관 — 저장 꼴 · 탈퇴 삭제 · 관리 화면 「한 줄 있음」만", () => {
  const input = ok(parseAnnualInput(base({ kind: "소망", text: "서울시 마포구 성산동 12-3으로 이사 가서 부업으로 돈을 모으고 싶어요" })));
  it("저장 꼴: 판 · 상황 · 한 줄(종류 · 가림 처리 뒤 글자 · 영역 · 영역 출처)만 — 위기 여부 · 거르개 응답 · 낱말 표 값 없음", () => {
    const st = annualStoredOf(input);
    expect(Object.keys(st).sort()).toEqual(["jobStatus", "line", "relationshipStatus", "v"]);
    expect(Object.keys(st.line).sort()).toEqual(["area", "areaFrom", "kind", "masked", "text"]);
    expect(st.line.masked).toEqual(["주소"]);
    expect(st.line.text).toContain("(가림)");
    expect(st.line.text).not.toMatch(/마포구|12-3/);
    expect(JSON.stringify(st)).not.toMatch(/crisis|moderation|score|suggested|decision/);
  });
  it("저장 값 → 같은 검증을 다시 지나 같은 입력(가림은 다시 해도 같다)", () => {
    const back = annualInputOfStored(annualStoredOf(input));
    expect(back.ok && back.input).toEqual(input);
    const picked = ok(parseAnnualInput(base({ text: "올해는 마음이 편했으면 좋겠어요", area: "people" })));
    expect(annualInputOfStored(annualStoredOf(picked))).toEqual({ ok: true, input: picked });
  });
  it("위기 한 줄은 저장 꼴이 나오지 않는다(검증된 입력이 없다)", async () => {
    expect(parseAnnualInput(base({ text: "요즘 정말 죽고 싶어요", area: "condition" })).ok).toBe(false);
    const r = await screenAnnualInput(base({ text: "다 내려놓고 멀리 떠나고 싶어요" }), { fetchImpl: fakeFetch(async () => resp({ "self-harm": true })).f, apiKey: KEY });
    expect(r.result.ok).toBe(false);
  });
  it("관리 화면 표시: 「한 줄 있음」만(글자 · 길이 · 영역 없음)", () => {
    const st = annualStoredOf(input);
    expect(annualLineAdminLabel({ annual: st })).toBe("한 줄 있음");
    for (const x of [null, {}, { annual: {} }, { annual: { line: { text: "" } } }]) expect(annualLineAdminLabel(x)).toBeNull();
  });
  it("탈퇴: 가장 늦은 withdraw 정의가 주문 입력(report_input_snapshots)을 지우고 책 원고를 비운다", () => {
    const files = migrations(/p_action='withdraw'/);
    const sql = readFileSync(`supabase/migrations/${files.at(-1)}`, "utf8");
    const body = sql.slice(sql.indexOf("p_action='withdraw'"), sql.indexOf("closedBooks", sql.indexOf("p_action='withdraw'")));
    expect(body).toContain("delete from public.report_input_snapshots where order_id in (select payment_order_id from pg_temp.withdraw_orders)");
    expect(body).toMatch(/update public\.paid_report_snapshots set status='EXPIRED',snapshot_json=null/);
  });
  it("관리 주문 상세(가장 늦은 detail 정의)는 입력에서 reportInputPayload만 돌려준다 — paidV1(한 줄 자리)은 안 돌려준다", () => {
    const files = migrations(/p_action='detail'/);
    const sql = readFileSync(`supabase/migrations/${files.at(-1)}`, "utf8");
    const body = sql.slice(sql.indexOf("p_action='detail'"), sql.indexOf("'audit'", sql.indexOf("p_action='detail'")));
    expect(body).toContain("i.payload_json->'reportInputPayload'");
    expect(body).not.toMatch(/paidV1|payload_json\)|payload_json,/);
  });
  it("책 발행 뒤 주문 입력은 만료 없음(책과 같이 보관 — 서비스 종료 또는 탈퇴까지)", () => {
    const files = migrations(/report_input_snapshots[\s\S]{0,400}'infinity'|'infinity'[\s\S]{0,400}report_input_snapshots/);
    expect(files.length).toBeGreaterThan(0);
  });
});

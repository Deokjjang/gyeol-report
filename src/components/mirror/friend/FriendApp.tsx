"use client";
/**
 * 친구 흐름(SPEC 「친구 흐름」 · REDESIGN-01 4장 · 19.5 · MAIN-02): 첫 화면(ANSWER ME 표지 띠 · 「{이름:은는} 어떤 사람일까?」 · 「시작하기」)
 * → 관계(가까운 사이 · 친구 · 아는 사이 + 작은 예시, 고르면 바로) → 한 묶음 → 그 묶음을 서버로 보내 센다 → 그 테스트 첫 묶음 뒤에만 단어 3개(한 번)
 * → 선택 화면(싱크로율 + 「24개 더 답하기」 · 「여기까지 할게요」). 「여기까지」 또는 더 낼 문항 없음 → 마지막 화면(「나도 해 보기」 — 퍼널 m_friend_try).
 * MEASURE-01 6(FREE-01 §4): 테스트 = 주소(/@아이디/1 · 2 · 3) → 주인이 마지막으로 공유한 테스트 → ①(서버가 주인이 끝낸 것 중에서 고른다).
 *   묶음 = 성향 단위(① 4성향 32 + 3성향 24 · ② 24 + 24 · ③ 25 한 번에), 한 화면 = 성향 하나. 마지막 화면의 큰 단추는 「나도 해 보기」 하나(MAIN-05.1 — 「다른 질문도」 줄은 없앴다).
 * MAIN-05 [5]: 작은 푸터는 첫 화면(다시 온 화면 포함) · 결과 · 마지막 화면에만(관계 · 질문 · 단어에는 없음). 2027 신년운 카드(기록과 같은 카드 — 퍼널 m_friend_annual)는
 *   결과 · 마지막(푸터 바로 위) · 기다림 · 답 받기 꺼짐 · 오류(맨 밑) — MAIN-05.1 [4]: 배너 · 푸터는 바닥에 붙는다(고정 X).
 * 인앱 그대로 · 로그인 없음. 은하 · 하늘 그림과 단계 이름은 없다(MAIN-02 — 검정 바탕 집 스타일).
 * 답(R4 답 3): 끝내지 않은 묶음의 답은 이 기기(localStorage)에만 — 중간에 나갔다가 같은 브라우저로 돌아오면 「이어서 하기」로 그 자리부터. 묶음을 마치고 나갔다 오면 선택 화면부터.
 * 주인 기기 · 답 받기 꺼짐은 안내 한 줄만. 순위 · 다른 친구 점수 · 시각은 어디에도 없다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SHARE_DESCRIPTION, tapeText } from "../../../lib/mirror/card";
import type { LandingCard, LandingData } from "../../../lib/mirror/landing";
import type { Closeness, Level } from "../../../lib/mirror/measure";
import { fillName } from "../../../lib/mirror/text";
import { mirrorApi, useHideSiteFooter, useKeyboardFocus } from "../client";
import { ACCENT, accentStyle, COVER_DIR, FriendPage, FriendStartNote, StateView, WordsScreen } from "../screens";
import { drawLandingPhoto } from "../share/drawCard";
import { archivo } from "../../main/coverFonts";
import { Stars } from "../Stars";
import { Footer } from "../Footer";
import { AnnualCard } from "../record/AnnualCard";
import { FACET_TEST, QUESTION_BY_ID, testOf, type FacetId, type Question, type TestId } from "../../../data/mirror/questions";
import type { TraitCell } from "../screens";
import s from "../mirror.module.css";
import { webEvent } from "../../../lib/analytics/web";
import { funnel } from "../../../lib/analytics/funnel";
/** asked = 이 테스트에서 답한 수, stage = 끝낸 묶음 수(모든 테스트), next = 다음 묶음 크기(0이면 더 없음), words = 이 테스트 단어. */
type Mine = { closeness: Closeness; galaxySeed: number; asked: number; stage: number; next: number; words: number[] | null; ended: boolean; canMore: boolean; rounds?: number };
/** test = 지금 답하는 테스트(주인이 끝낸 것 — 없으면 null), tests = 주인이 끝낸 친구 테스트. */
type State = { name: string; ownerDevice: boolean; receiving: boolean; remaining: number; full: boolean; session: Mine | null; agreement?: number | null; test?: TestId | null; tests?: TestId[] };
type RoundQ = { id: string; version: number; situation: string; a: string; b: string };
type Phase = "boot" | "landing" | "again" | "close" | "quiz" | "words" | "result" | "final" | "owner" | "off" | "wait" | "gone";
type Finished = State & { agreement: number | null };
/** 관계 고르기(15.5 · 19.8): 쉬운 말 + 칸 아래 작고 흐린 예시 — 값 · 저장 · 순서는 그대로(1 아는 사이 · 2 친구 · 3 가까운 사이). */
export const CLOSE: readonly { v: Closeness; label: string; ex: string }[] = [
  { v: 1, label: "아는 사이", ex: "같은 반 · 모임에서 만난 사이" }, { v: 2, label: "친구", ex: "자주 만나는 친구 · 동료" }, { v: 3, label: "가까운 사이", ex: "가족 · 연인 · 오랜 친구" },
];
/** 끝내지 않은 한 묶음(이 기기에만): 낸 문항 · 고른 답 · 그 묶음을 처음 본 뒤 답한 때(ms). */
type Draft = { ids: string[]; picked: Record<string, Level>; t: Record<string, number>; start: number };
const draftKey = (handle: string) => `gyeol-mirror-friend-draft:${handle}`;
const drafts = {
  get(handle: string): Draft | null { try { const v = JSON.parse(localStorage.getItem(draftKey(handle)) ?? "null") as Draft | null; return v && Array.isArray(v.ids) && v.picked && v.t ? v : null; } catch { return null; } },
  set(handle: string, d: Draft | null) { try { if (d) localStorage.setItem(draftKey(handle), JSON.stringify(d)); else localStorage.removeItem(draftKey(handle)); } catch { /* 저장소 없음 */ } },
};
/** 진동: 지원하는 폰에서만 — 답할 때 12ms. 소리는 없다. */
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* 없음 */ } };
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const nowMs = () => Date.now(); // 이벤트에서만 부른다(렌더 중 아님)
/** 한 화면을 다 답한 뒤 다음 화면까지(ms). 한 화면 = 성향 하나(주인 화면과 같다). */
const NEXT_MS = 220;
/** 한 묶음을 성향마다 화면으로(묶음은 서버가 성향 차례대로 낸다). */
const facetOf = (id: string): FacetId | undefined => QUESTION_BY_ID.get(id)?.facet;
function pagesOf<T extends { id: string }>(list: readonly T[]): T[][] {
  const out: T[][] = [];
  for (const q of list) { const last = out.at(-1); if (last && facetOf(last[0].id) === facetOf(q.id)) last.push(q); else out.push([q]); }
  return out;
}
const inTest = (t: TestId | null | undefined) => (id: string) => { const f = facetOf(id); return !!t && !!f && FACET_TEST[f] === t; };

export default function FriendApp({ data, appPath, test: want = null }: { data: LandingData; appPath: "/mind"; /** 주소의 테스트(/@아이디/1 · 2 · 3). */ test?: 1 | 2 | 3 | null }) {
  const t = useCallback((tpl: string) => fillName(tpl, data.name), [data.name]);
  const [st, setSt] = useState<State | null>(null), [phase, setPhase] = useState<Phase>("boot");
  const [round, setRound] = useState<RoundQ[]>([]), [pi, setPi] = useState(0), [moving, setMoving] = useState(false), [picked, setPicked] = useState<Record<string, Level>>({});
  /** 한 묶음을 다 답함(보내는 중) · 다시 열었을 때 이 기기에만 있는 답(묶음 중간에 나감, R4 답 3). */
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false), [toast, setToast] = useState<string | null>(null), [agree, setAgree] = useState<number | null>(null), [mode, setMode] = useState<"new" | "reset">("new");
  const timer = useRef(0), draft = useRef<Draft | null>(null), nextTimer = useRef(0), stopping = useRef(false), testRef = useRef<TestId | null>(want);
  useHideSiteFooter(); useKeyboardFocus();
  const say = useCallback((m: string) => { setToast(m); clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 2600); }, []);
  // 모든 친구 요청에 지금 테스트를 붙인다(처음 열 때는 주소의 테스트 — 서버가 주인이 끝낸 테스트로 정해 돌려준다).
  const api = useCallback(<T,>(action: string, body?: object) => {
    const t = testRef.current;
    return mirrorApi<T>(action, body ? { method: "POST", body: { handle: data.handle, ...(t ? { test: t } : null), ...body } } : { query: `?handle=${encodeURIComponent(data.handle)}${t ? `&test=${t}` : ""}` });
  }, [data.handle]);
  const keep = (d: Draft | null) => { draft.current = d; drafts.set(data.handle, d); };

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    void api<State>("friend").then(r => {
      const d = drafts.get(data.handle);
      if (!r.ok) { setPhase("gone"); return; }
      setSt(r.data); testRef.current = r.data.test ?? null;
      const s0 = r.data.session, here = !!d && d.ids.length > 0 && d.ids.every(inTest(r.data.test));
      setAgree(r.data.agreement ?? null);
      // 묶음 중간에 나감(이 테스트) → 「이어서 하기」. 묶음을 마치고 나갔다 옴 → 단어(첫 묶음 뒤 안 골랐으면) · 선택 화면(19.5) · 다 했으면 마지막 화면.
      // 주인이 끝낸 친구 테스트가 없음(링크만 먼저 보냄) → 「아직 답할 질문이 없어요」.
      setPhase(r.data.ownerDevice ? "owner" : !r.data.receiving ? "off" : !r.data.test ? "wait" : !s0 ? "landing" : here && s0.canMore ? "again"
        : s0.asked > 0 ? (!s0.words?.length ? "words" : s0.canMore ? "result" : "final") : "landing");
    });
    return () => { document.documentElement.style.overflow = ""; clearTimeout(nextTimer.current); };
  }, [api, data.handle]);

  const mine = st?.session ?? null;
  const inRound = round.filter(q => picked[q.id] !== undefined).length, allDone = round.length > 0 && inRound === round.length;
  /** 화면(성향 하나씩) · 친구 문장(주인 이름으로 채운 것). */
  const pages = useMemo(() => pagesOf(round), [round]);
  const sentences = useMemo(() => new Map(round.map(x => [x.id, { situation: x.situation, a: x.a, b: x.b }])), [round]);
  /** 현재 자리(19.2): 아직 답하지 않은 첫 문항이 있는 화면. 그보다 앞 화면은 고치기만(머문다). */
  const pageOf = (list: readonly RoundQ[], p: Readonly<Record<string, Level>>) => { const ps = pagesOf(list), i = ps.findIndex(g => g.some(x => p[x.id] === undefined)); return i < 0 ? Math.max(0, ps.length - 1) : i; };
  const frontPage = pageOf(round, picked);
  /** 이번 묶음 성향 바: 다 답한 성향 · 지금 · 아직. */
  const cells = useMemo(() => Object.fromEntries(pages.map((g, i) => [facetOf(g[0].id), i === pi ? "now" : g.every(x => picked[x.id] !== undefined) ? "done" : "todo"])) as Partial<Record<FacetId, TraitCell>>, [pages, pi, picked]);

  /** 한 묶음을 시작한다: 이 기기에 같은 문항의 임시 답이 있으면 그 화면부터(R4 답 3). 다 답해 둔 채 나갔으면 바로 끝내기로. */
  function begin(list: RoundQ[]) {
    const old = drafts.get(data.handle), ids = list.map(q => q.id);
    const same = !!old && old.ids.length === ids.length && old.ids.every((x, i) => x === ids[i]);
    const d: Draft = same ? old! : { ids, picked: {}, t: {}, start: nowMs() };
    keep(d);
    setRound(list); setPicked(d.picked); setEnding(false);
    setPi(pageOf(list, d.picked)); setPhase("quiz");
    if (list.every(q => d.picked[q.id] !== undefined)) { setEnding(true); void complete(list); }
  }
  async function nextRound() {
    setBusy(true);
    const r = await api<State & { round: RoundQ[] }>("friend-round", {});
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    setSt(x => ({ ...x!, ...r.data })); testRef.current = r.data.test ?? testRef.current;
    // 더 답할 문항이 없으면: 단어를 이미 골랐으면 마지막 화면, 아니면 단어로(19.5).
    if (!r.data.round.length) { stop(r.data.session); return; }
    begin(r.data.round);
  }
  async function start(closeness: Closeness) {
    if (busy) return; setBusy(true);
    if (mode === "reset") keep(null);
    const r = await api<State & { round?: RoundQ[] }>(mode === "reset" ? "friend-reset" : "friend-start", { closeness });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    setSt(x => ({ ...x!, ...r.data }));
    if (r.data.round?.length && r.data.session) begin(r.data.round); else await nextRound();
  }
  function answer(q: Question, level: Level) {
    const d = draft.current;
    if (!d || ending) return;
    const first = d.picked[q.id] === undefined;
    // 답은 이 기기에만(끝낸 묶음만 서버로). 고친 답은 처음 답한 시각을 그대로 둔다(무효 판정 시각이 뒤섞이지 않게).
    const next: Draft = { ...d, picked: { ...d.picked, [q.id]: level }, t: d.t[q.id] === undefined ? { ...d.t, [q.id]: nowMs() - d.start } : d.t };
    keep(next); setPicked(next.picked);
    buzz(12);
    // 고친 답 · 이 화면에 아직 빈 문항: 머문다(19.2). 이 화면을 처음 다 답함 → 다음 빈 화면(마지막이면 보낸다).
    if (!first || !(pages[pi] ?? []).every(x => next.picked[x.id] !== undefined)) return;
    const open = pages.findIndex(g => g.some(x => next.picked[x.id] === undefined));
    clearTimeout(nextTimer.current);
    if (open < 0) { setEnding(true); void complete(round); return; }
    setMoving(true);
    nextTimer.current = window.setTimeout(() => { setPi(open); setMoving(false); }, NEXT_MS);
  }
  function goBack() { if (pi === 0 || ending) return; clearTimeout(nextTimer.current); setMoving(false); setPi(i => Math.max(0, i - 1)); }
  /** 「다음」: 앞 화면으로 돌아와 있으면 한 화면 앞으로. 다 답했는데 보내기가 실패했으면 다시 보낸다. */
  function goNext() {
    if (ending) return;
    if (allDone && pi >= frontPage) { setEnding(true); void complete(round); return; }
    if (pi >= frontPage) return;
    clearTimeout(nextTimer.current); setMoving(false); setPi(i => Math.min(frontPage, i + 1));
  }
  /** 한 묶음을 다 답함(19.5): 그 묶음을 보내 센다 → 첫 묶음 뒤면 단어(MAIN-03 8 — 한 번) → 선택 화면(더 낼 문항이 없으면 마지막). */
  async function complete(list: RoundQ[]) {
    const res = await send(list, null);
    setEnding(false);
    if (!res) return;
    setSt(res); setAgree(res.agreement);
    stopping.current = false;
    after(res.session);
  }
  function after(session: Mine | null | undefined) {
    if (!session?.words?.length) setPhase("words"); else if (session.canMore && !stopping.current) setPhase("result"); else land();
  }
  async function send(list: RoundQ[], words: number[] | null): Promise<Finished | null> {
    const d = draft.current;
    if (list.length && !d) return null;
    setBusy(true);
    const r = await api<Finished>("friend-finish", { answers: list.map(q => ({ questionId: q.id, version: q.version, level: d!.picked[q.id], t: d!.t[q.id] ?? null })), ...(words ? { words } : null) });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "보내지 못했습니다. 다시 시도해 주세요."); return null; }
    if (list.length) { keep(null); webEvent("mirror_friend_round", { round: String(r.data.session?.stage ?? 0) }); }
    buzz(20);
    return r.data;
  }
  /** 「여기까지 할게요」 · 더 낼 문항 없음(19.5): 단어를 아직 안 골랐으면(옛 세션) 단어 뒤, 골랐으면 바로 마지막 화면. */
  function stop(session: Mine | null | undefined) {
    stopping.current = true;
    if (session?.words?.length) land(); else setPhase("words");
  }
  function land() { setEnding(false); setPhase("final"); }
  async function submitWords(words: number[]) {
    if (busy) return;
    const res = await send([], words);
    if (!res) return;
    setSt(res); if (res.agreement !== null) setAgree(res.agreement);
    after(res.session);
  }
  const pageQs = (pages[pi] ?? []).map(x => QUESTION_BY_ID.get(x.id)).filter((x): x is Question => !!x);
  const more = mine?.next ? `${mine.next}개 더 답하기` : "더 답하기", test = st?.test ?? null;
  // 별 밝기(MAIN-05.1 [4]): 글 많은 화면(질문 · 단어 · 결과 · 마지막)은 50%.
  const dim = phase === "quiz" || phase === "words" || phase === "result" || phase === "final";
  // 첫 화면 카드(MAIN-06 [2] · [3]): 그 테스트의 한 줄(테이프) · 검사를 통과한 사진(없으면 표지). 번호 없는 주소는 ①, ④는 저장값 없음.
  const card: LandingCard | null = test === null ? data.cards[1] : test <= 3 ? data.cards[test as 1 | 2 | 3] : null;
  const ask = t("{이름:은는} 어떤 사람일까?");
  return <div className={cx(s.root, s.friendRoot)} style={accentStyle(test)} data-mirror-friend={data.handle} data-friend-phase={phase}>
    <Stars className={s.stars} dim={dim} />
    {phase === "landing" ? <Landing title={ask} test={test} card={card}>
      {/* 이미 관계를 고른 친구(다른 테스트에서 왔음)는 관계를 다시 묻지 않고 바로 이 테스트 첫 묶음. */}
      <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => { if (mine) { void nextRound(); return; } setMode("new"); setPhase("close"); }} data-friend-start>시작하기</button>
      <FriendStartNote />
    </Landing> : null}
    {phase === "again" && mine ? <Landing title={ask} name="again" test={test} card={card}>
      <div className={s.actions}>
        {mine.canMore ? <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void nextRound()} data-friend-continue>이어서 하기</button> : null}
        <button className={mine.canMore ? s.link : cx(s.cta, s.press)} type="button" onClick={() => { setMode("reset"); setPhase("close"); }} data-friend-reset>다시 하기</button>
      </div>
    </Landing> : null}
    {phase === "close" ? <Scene name="closeness">
      <h1 className={s.title}>{t("{이름:과와} 나는")}</h1>
      <div className={s.closeList}>{CLOSE.map(c => <button key={c.v} type="button" className={cx(s.closeOpt, s.press)} disabled={busy} onClick={() => void start(c.v)} data-closeness={c.v}>
        <span>{c.label}</span><small className={s.closeEx} data-closeness-ex>{c.ex}</small></button>)}</div>
    </Scene> : null}
    {phase === "quiz" && pageQs.length ? <FriendPage key={`page:${pi}`} facet={pageQs[0].facet} cells={cells} qs={pageQs} sentences={sentences} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} answers={picked}
      done={inRound} total={round.length} head={t("{이름}에 대한 질문")} busy={ending} canBack={pi > 0 && !ending} onBack={goBack}
      canNext={!ending && !moving && (pi < frontPage || allDone)} onNext={goNext} onPick={answer} /> : null}
    {phase === "words" && test && test !== 4 ? <WordsScreen key={test} test={test} title={t("{이름:을를} 잘 나타내는 말 3개를 골라 주세요")} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} initial={mine?.words} button="보내기" busy={busy}
      onSubmit={w => void submitWords(w)} /> : null}
    {phase === "result" ? <ResultScene name="result" agree={agree} label={t("{이름:과와} 나의 싱크로율")} fallback={t("{이름}에게 답을 보냈어요")}>
      {/* 13.6 · 18.3: 버튼은 큰 「n개 더 답하기」 · 텍스트 「여기까지 할게요」뿐(결과 화면은 더 답할 문항이 있을 때만 온다). */}
      <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void nextRound()} data-friend-more-after>{more}</button>
      <button className={s.link} type="button" disabled={busy} onClick={() => stop(mine)} data-friend-stop>여기까지 할게요</button>
    </ResultScene> : null}
    {phase === "final" ? <ResultScene name="final" agree={agree} label={t("{이름:과와} 나의 싱크로율")} lead={t("고마워요, {이름}에게 답이 전해졌어요")}>
      {/* 큰 버튼 「나도 해 보기」 하나 → 인터뷰(/mind): 해 줄 게 더 없을 때만 — 이 화면에만(13.6). 퍼널 m_friend_try(MAIN-02). */}
      <a className={cx(s.cta, s.press)} href={appPath} onClick={() => funnel("m_friend_try")} data-measure-me>나도 해 보기</a>
    </ResultScene> : null}
    {phase === "owner" ? <Scene name="owner"><StateView name="owner" line="내 페이지예요" action={{ label: "물어보기", href: `${appPath}?ask=1` }} /></Scene> : null}
    {/* 끝 화면(할 일 없음) — 2027 카드 하나(MAIN-05 [5]). */}
    {phase === "off" ? <Scene name="off" banner><StateView name="off" line="지금은 답을 받지 않고 있어요" /></Scene> : null}
    {phase === "wait" ? <Scene name="wait" banner><StateView name="wait" line="아직 답할 질문이 없어요" /></Scene> : null}
    {phase === "gone" ? <Scene name="gone" banner><StateView name="gone" line="잠시 후 다시 열어 주세요" action={{ label: "다시 열기", onClick: () => location.reload() }} /></Scene> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

/**
 * 첫 화면 · 다시 온 화면(MAIN-03 10): 그 테스트 표지를 크게(MAIN-05 — ① ② ③ 정지 그림 · 테스트를 모르면 ① · 세로 그림 전체 — 들어올 때 애시드 한 번)
 * + 표지 위 테이프(그 테스트 질문 — 메인 벽과 같은 자리 · 꼴, MAIN-05.2 [2]) · 제목 · 「약 2분 · 익명」 · 버튼 · 작은 동의 줄을
 * 한 덩어리로 세로 가운데에(위로 몰리지 않게). 화면이 낮으면 표지가 줄어든다(svh). 맨 아래 작은 푸터(MAIN-05 [5] — 덩어리는 그대로 가운데).
 */
export function Landing({ title, name = "landing", test, card = null, children }: { title: string; name?: string; test?: TestId | null; card?: LandingCard | null; children: ReactNode }) {
  const t0 = test ?? 1, tape = t0 <= 3 ? tapeText(card?.line, t0 as 1 | 2 | 3) : testOf(t0).title;
  const [photoFailed, setPhotoFailed] = useState(false), photo = card?.photo && !photoFailed ? card.photo : null;
  return <section className={cx(s.scene, s.scroll, s.friendLanding)} data-friend-screen={name} data-friend-test={test ?? undefined}><div className={s.wrap}>
    <div className={s.coverBig} data-acid data-friend-cover={photo ? "photo" : "cover"}>
      {photo ? <LandingPhoto url={photo.url} crop={photo.crop} test={t0} onFail={() => setPhotoFailed(true)} />
        : <picture><source srcSet={`/covers/${COVER_DIR[t0]}/static.webp`} type="image/webp" /><img src={`/covers/${COVER_DIR[t0]}/static.jpg`} alt="" width={880} height={1300} decoding="async" fetchPriority="high" /></picture>}
      {/* 테이프(MAIN-05.2 [2] · MAIN-06 [2]): 메인 벽과 같은 자리 · 꼴 · 그 테스트의 한 줄(비면 그 테스트 질문). */}
      <span className={s.coverTag} data-friend-tape>{tape}</span>
    </div>
    <h1 className={s.title} data-friend-title>{title}</h1>
    <p className={s.sub} data-friend-sub>{SHARE_DESCRIPTION}</p>
    {children}
    {/* 첫 화면 끝 작은 한 줄(MAIN-05 [5]). */}
    <Footer kind="mini" />
  </div></section>;
}

/** 첫 화면 사진(MAIN-06 [3]): 검사를 통과한 사진만 서버가 짧은 서명 주소로 준다. 맞춘 자리 + 「ANSWER ME!」 스티커(카드와 같은 꼴). 못 받으면 표지. */
function LandingPhoto({ url, crop, test, onFail }: { url: string; crop: NonNullable<LandingCard["photo"]>["crop"]; test: TestId; onFail: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null), fail = useRef(onFail);
  useEffect(() => { fail.current = onFail; }, [onFail]);
  useEffect(() => {
    let live = true;
    const img = new Image();
    img.decoding = "async";
    img.onerror = () => { if (live) fail.current(); };
    img.onload = () => {
      const ctx = ref.current?.getContext("2d");
      if (!live || !ctx) return;
      const font = archivo.style.fontFamily, draw = () => { if (live) drawLandingPhoto(ctx, { image: img, width: img.naturalWidth, height: img.naturalHeight, crop }, 880, 1300, { font, color: ACCENT[test] }); };
      void document.fonts.load(`400 150px ${font}`, "ANSWER ME!").then(draw, draw);
    };
    img.src = url;
    return () => { live = false; };
  }, [url, crop, test]);
  return <canvas ref={ref} width={880} height={1300} aria-label="" data-friend-photo />;
}

/**
 * 결과 · 마지막 화면(15.2): 글자 블록 하나(lead 한 줄 · 싱크로율 · 버튼)는 남는 높이의 가운데 · 2027 카드(m_friend_annual)와 작은 푸터는 바닥에 붙는다
 * (MAIN-05.1 [4] — 짧으면 푸터 맨 밑 · 배너 바로 위, 길면 내용 끝 → 배너 → 푸터). 화면이 낮으면 화면 안에서 스크롤한다(scroll — 친구 흐름은 문서 스크롤을 막는다).
 */
export function ResultScene({ name, agree, label, lead, fallback, children }: { name: string; agree: number | null; label: string; lead?: string; fallback?: string; children: ReactNode }) {
  return <section className={cx(s.scene, s.scroll)} data-friend-screen={name}><div className={cx(s.wrap, s.resultScene, s.bottomed)}>
    <div className={cx(s.resultBlock, s.bottomedBody)} data-result-block>
      <div className={s.result}>
        {lead ? <p className={s.lead} data-final-lead>{lead}</p> : null}
        {agree !== null ? <>
          <p className={s.resultLab}>{label}</p>
          <p className={s.resultNum} data-agreement={agree}>{agree}<small>%</small></p>
        </> : !lead && fallback ? <p className={s.lead}>{fallback}</p> : null}
      </div>
      <div className={s.actions}>{children}</div>
    </div>
    <div className={s.friendAnnual}><AnnualCard step="m_friend_annual" /></div>
    {/* 친구 결과 끝 작은 한 줄(MAIN-03 4). */}
    <Footer kind="mini" />
  </div></section>;
}

/**
 * 관계 · 상태 화면: 글자 묶음 하나를 가운데에. banner = 막다른 화면(답 안 받음 · 질문 없음 · 오류)이라 2027 카드 하나(m_friend_annual) —
 * 푸터가 없어 카드가 맨 밑(MAIN-05.1 [4]), 글자 묶음은 남는 높이의 가운데.
 */
export function Scene({ name, banner = false, children }: { name: string; banner?: boolean; children: ReactNode }) {
  return <section className={cx(s.scene, banner && s.scroll)} data-friend-screen={name}><div className={cx(s.wrap, s.intro, banner && s.bottomed)}>
    <div className={cx(s.textBlock, banner && s.bottomedBody)}>{children}</div>
    {banner ? <div className={s.friendAnnual}><AnnualCard step="m_friend_annual" /></div> : null}
  </div></section>;
}

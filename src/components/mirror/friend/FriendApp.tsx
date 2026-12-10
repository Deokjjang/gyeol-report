"use client";
/**
 * 친구 흐름(SPEC 「친구 흐름」 · REDESIGN-01 4장 · 19.5 · MAIN-02): 첫 화면(ANSWER ME 표지 띠 · 「{이름:은는} 어떤 사람일까?」 · 「시작하기」)
 * → 관계(가까운 사이 · 친구 · 아는 사이 + 작은 예시, 고르면 바로) → 한 묶음(주인이 끝낸 성향마다 1문항 — 필수 60만 끝냈으면 12개, 「3 / 12」,
 * 이번 묶음 안에서 뒤로 · 「다음」) → 그 묶음을 서버로 보내 센다 → 선택 화면(싱크로율 + 「n개 더 답하기」 · 「여기까지 할게요」).
 * 「여기까지」 또는 더 낼 문항 없음 → 단어 3개(처음이자 마지막 한 번, 이미 골랐으면 건너뜀) → 보내기 → 마지막 화면(「나도 해 보기」 — 퍼널 m_friend_try).
 * 인앱 그대로 · 로그인 없음. 은하 · 하늘 그림과 단계 이름은 없다(MAIN-02 — 검정 바탕 집 스타일).
 * 답(R4 답 3): 끝내지 않은 묶음의 답은 이 기기(localStorage)에만 — 중간에 나갔다가 같은 브라우저로 돌아오면 「이어서 하기」로 그 자리부터. 묶음을 마치고 나갔다 오면 선택 화면부터.
 * 주인 기기 · 답 받기 꺼짐은 안내 한 줄만. 순위 · 다른 친구 점수 · 시각은 어디에도 없다.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SHARE_DESCRIPTION } from "../../../lib/mirror/card";
import type { LandingData } from "../../../lib/mirror/landing";
import type { Closeness, Level } from "../../../lib/mirror/measure";
import { fillName } from "../../../lib/mirror/text";
import { mirrorApi, useHideSiteFooter, useKeyboardFocus } from "../client";
import { FriendStartNote, QuizScreen, StateView, WordsScreen } from "../screens";
import { Footer } from "../Footer";
import { QUESTION_BY_ID } from "../../../data/mirror/questions";
import s from "../mirror.module.css";
import { webEvent } from "../../../lib/analytics/web";
import { funnel } from "../../../lib/analytics/funnel";
type Mine = { closeness: Closeness; galaxySeed: number; asked: number; words: number[] | null; ended: boolean; canMore: boolean };
type State = { name: string; ownerDevice: boolean; receiving: boolean; remaining: number; full: boolean; session: Mine | null; agreement?: number | null };
type RoundQ = { id: string; version: number; situation: string; a: string; b: string };
type Phase = "boot" | "landing" | "again" | "close" | "quiz" | "words" | "result" | "final" | "owner" | "off" | "gone";
type Finished = State & { agreement: number | null };
/** 관계 고르기(15.5 · 19.8): 쉬운 말 + 칸 아래 작고 흐린 예시 — 값 · 저장 · 순서는 그대로(1 아는 사이 · 2 친구 · 3 가까운 사이). */
export const CLOSE: readonly { v: Closeness; label: string; ex: string }[] = [
  { v: 1, label: "아는 사이", ex: "같은 반 · 모임에서 만난 사이" }, { v: 2, label: "친구", ex: "자주 만나는 친구 · 동료" }, { v: 3, label: "가까운 사이", ex: "가족 · 연인 · 오랜 친구" },
];
/** 끝내지 않은 한 번(이 기기에만): 낸 문항 · 고른 답 · 그 회차를 처음 본 뒤 답한 때(ms). */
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

export default function FriendApp({ data, appPath }: { data: LandingData; appPath: "/mind" }) {
  const t = useCallback((tpl: string) => fillName(tpl, data.name), [data.name]);
  const [st, setSt] = useState<State | null>(null), [phase, setPhase] = useState<Phase>("boot");
  const [round, setRound] = useState<RoundQ[]>([]), [qi, setQi] = useState(0), [moving, setMoving] = useState(false), [picked, setPicked] = useState<Record<string, Level>>({});
  /** 한 묶음을 다 답함(보내는 중) · 다시 열었을 때 이 기기에만 있는 답(묶음 중간에 나감, R4 답 3). */
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false), [toast, setToast] = useState<string | null>(null), [agree, setAgree] = useState<number | null>(null), [mode, setMode] = useState<"new" | "reset">("new");
  const timer = useRef(0), draft = useRef<Draft | null>(null), nextTimer = useRef(0);
  const [lastSize, setLastSize] = useState(0);
  useHideSiteFooter(); useKeyboardFocus();
  const say = useCallback((m: string) => { setToast(m); clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 2600); }, []);
  const api = useCallback(<T,>(action: string, body?: object) => mirrorApi<T>(action, body ? { method: "POST", body: { handle: data.handle, ...body } } : { query: `?handle=${encodeURIComponent(data.handle)}` }), [data.handle]);
  const keep = (d: Draft | null) => { draft.current = d; drafts.set(data.handle, d); };

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    void api<State>("friend").then(r => {
      const d = drafts.get(data.handle);
      if (!r.ok) { setPhase("gone"); return; }
      setSt(r.data);
      const s0 = r.data.session;
      setAgree(r.data.agreement ?? null);
      // 라운드 중간에 나감 → 「이어서 하기」. 회차를 마치고 나갔다 옴 → 선택 화면(19.5) · 85를 다 했으면 단어(안 골랐으면) 또는 마지막 화면.
      setPhase(r.data.ownerDevice ? "owner" : !r.data.receiving ? "off" : !s0 ? "landing" : d && s0.canMore ? "again"
        : s0.asked > 0 ? (s0.canMore ? "result" : s0.words ? "final" : "words") : "landing");
    });
    return () => { document.documentElement.style.overflow = ""; clearTimeout(nextTimer.current); };
  }, [api, data.handle]);

  const mine = st?.session ?? null;
  const inRound = round.filter(q => picked[q.id] !== undefined).length;
  /** 현재 자리(19.2): 이번 묶음에서 아직 답하지 않은 첫 문항. 그보다 앞은 고치기만(머문다). */
  const frontQ = (() => { const i = round.findIndex(x => picked[x.id] === undefined); return i < 0 ? round.length : i; })();

  /** 한 묶음을 시작한다: 이 기기에 같은 문항의 임시 답이 있으면 그 자리부터(R4 답 3). 다 답해 둔 채 나갔으면 바로 끝내기로. */
  function begin(list: RoundQ[]) {
    const old = drafts.get(data.handle), ids = list.map(q => q.id);
    const same = !!old && old.ids.length === ids.length && old.ids.every((x, i) => x === ids[i]);
    const d: Draft = same ? old! : { ids, picked: {}, t: {}, start: nowMs() };
    keep(d);
    setRound(list); setPicked(d.picked); setEnding(false); setLastSize(list.length);
    const open = list.findIndex(q => d.picked[q.id] === undefined);
    setQi(open < 0 ? list.length - 1 : open); setPhase("quiz");
    if (open < 0) { setEnding(true); void complete(list); }
  }
  async function nextRound() {
    setBusy(true);
    const r = await api<State & { round: RoundQ[] }>("friend-round", {});
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    setSt(x => ({ ...x!, ...r.data }));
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
  function answer(level: Level) {
    const q = round[qi], d = draft.current;
    if (!q || !d || ending) return;
    const atFront = qi >= frontQ;
    // 답은 이 기기에만(끝낸 회차만 서버로). 고친 답은 처음 답한 시각을 그대로 둔다(무효 판정 시각이 뒤섞이지 않게).
    const next: Draft = { ...d, picked: { ...d.picked, [q.id]: level }, t: d.t[q.id] === undefined ? { ...d.t, [q.id]: nowMs() - d.start } : d.t };
    keep(next); setPicked(next.picked);
    buzz(12);
    if (!atFront) return; // 뒤로 간 자리: 그 답만 바꾸고 머문다(19.2)
    const open = round.findIndex(x => next.picked[x.id] === undefined);
    clearTimeout(nextTimer.current);
    if (open < 0) { setEnding(true); void complete(round); return; }
    // 넘어가는 0.18초 동안 「다음」을 숨긴다(방금 답한 문항이 현재 자리보다 앞이 되어 잠깐 보이지 않게 — 19.2).
    setMoving(true);
    nextTimer.current = window.setTimeout(() => { setQi(open); setMoving(false); }, 180);
  }
  function goBack() { if (qi === 0 || ending) return; clearTimeout(nextTimer.current); setMoving(false); setQi(i => Math.max(0, i - 1)); }
  function goNext() { if (ending || qi >= frontQ) return; clearTimeout(nextTimer.current); setMoving(false); setQi(i => Math.min(frontQ, i + 1)); }
  /** 한 묶음을 다 답함(19.5): 그 묶음을 보내 센다 → 선택 화면(더 낼 문항이 없으면 단어 또는 마지막). */
  async function complete(list: RoundQ[]) {
    const res = await send(list, null);
    setEnding(false);
    if (!res) return;
    setSt(res); setAgree(res.agreement);
    if (res.session?.canMore) setPhase("result"); else stop(res.session);
  }
  async function send(list: RoundQ[], words: number[] | null): Promise<Finished | null> {
    const d = draft.current;
    if (list.length && !d) return null;
    setBusy(true);
    const r = await api<Finished>("friend-finish", { answers: list.map(q => ({ questionId: q.id, version: q.version, level: d!.picked[q.id], t: d!.t[q.id] ?? null })), ...(words ? { words } : null) });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "보내지 못했습니다. 다시 시도해 주세요."); return null; }
    if (list.length) { keep(null); webEvent("mirror_friend_round", { round: String(Math.round((r.data.session?.asked ?? 0) / 17)) }); }
    buzz(20);
    return r.data;
  }
  /** 「여기까지 할게요」 · 끝(19.5): 단어를 아직 안 골랐으면 단어(한 번), 골랐으면 바로 마지막 화면. */
  function stop(session: Mine | null | undefined) {
    if (session?.words) land(); else setPhase("words");
  }
  function land() { setEnding(false); setPhase("final"); }
  async function submitWords(words: number[]) {
    if (busy) return;
    const res = await send([], words);
    if (!res) return;
    setSt(res); if (res.agreement !== null) setAgree(res.agreement);
    land();
  }
  const q = round[qi], question = q ? QUESTION_BY_ID.get(q.id) : undefined;
  const more = lastSize ? `${lastSize}개 더 답하기` : "더 답하기";
  return <div className={cx(s.root, s.friendRoot)} data-mirror-friend={data.handle} data-friend-phase={phase}>
    {phase === "landing" ? <Landing title={data.line ?? t("{이름:은는} 어떤 사람일까?")}>
      <button className={cx(s.cta, s.press)} type="button" onClick={() => { setMode("new"); setPhase("close"); }} data-friend-start>시작하기</button>
      <FriendStartNote />
    </Landing> : null}
    {phase === "again" && mine ? <Landing title={data.line ?? t("{이름:은는} 어떤 사람일까?")} name="again">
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
    {phase === "quiz" && q && question ? <QuizScreen q={question} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} done={inRound} total={round.length} picked={picked[q.id]} busy={ending}
      milestone={null} onPick={level => answer(level)} canBack={qi > 0 && !ending} onBack={goBack} canNext={qi < frontQ && !ending && !moving} onNext={goNext} sentence={q}
      head={t("{이름}에 대한 질문")} /> : null}
    {phase === "words" ? <WordsScreen title={t("{이름:을를} 잘 나타내는 말 3개를 골라 주세요")} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} initial={mine?.words} button="보내기" busy={busy}
      onSubmit={w => void submitWords(w)} /> : null}
    {phase === "result" ? <ResultScene name="result" agree={agree} label={t("{이름:과와} 나의 싱크로율")} fallback={t("{이름}에게 답을 보냈어요")}>
      {/* 13.6 · 18.3: 버튼은 큰 「n개 더 답하기」 · 텍스트 「여기까지 할게요」뿐(결과 화면은 더 답할 문항이 있을 때만 온다). */}
      <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void nextRound()} data-friend-more-after>{more}</button>
      <button className={s.link} type="button" disabled={busy} onClick={() => stop(mine)} data-friend-stop>여기까지 할게요</button>
    </ResultScene> : null}
    {phase === "final" ? <ResultScene name="final" agree={agree} label={t("{이름:과와} 나의 싱크로율")} lead={t("고마워요, {이름}에게 답이 전해졌어요")}>
      {/* 큰 버튼 「나도 해 보기」 → 인터뷰(/mind): 해 줄 게 더 없을 때만 — 이 화면에만(13.6). 퍼널 m_friend_try(MAIN-02). */}
      <a className={cx(s.cta, s.press)} href={appPath} onClick={() => funnel("m_friend_try")} data-measure-me>나도 해 보기</a>
    </ResultScene> : null}
    {phase === "owner" ? <Scene name="owner"><StateView name="owner" line="내 페이지예요" action={{ label: "물어보기", href: `${appPath}?ask=1` }} /></Scene> : null}
    {phase === "off" ? <Scene name="off"><StateView name="off" line="지금은 답을 받지 않고 있어요" /></Scene> : null}
    {phase === "gone" ? <Scene name="gone"><StateView name="gone" line="잠시 후 다시 열어 주세요" action={{ label: "다시 열기", onClick: () => location.reload() }} /></Scene> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

/** 첫 화면 · 다시 온 화면(MAIN-02): /mind 소개처럼 위쪽에 ANSWER ME 표지 띠(애시드 순간) · 제목 · 작은 글 · 버튼. */
function Landing({ title, name = "landing", children }: { title: string; name?: string; children: ReactNode }) {
  return <section className={cx(s.scene, s.scroll, s.mindIntro)} data-friend-screen={name}><div className={s.wrap}>
    <div className={s.acid} aria-hidden="true" data-acid>
      <picture><source srcSet="/covers/answerme/static.webp" type="image/webp" /><img src="/covers/answerme/static.jpg" alt="" width={880} height={1300} decoding="async" /></picture>
    </div>
    <h1 className={s.title} data-friend-title>{title}</h1>
    <p className={s.sub}>{SHARE_DESCRIPTION}</p>
    <div className={s.space} />
    {children}
  </div></section>;
}

/** 결과 · 마지막 화면(15.2): 글자 블록 하나(lead 한 줄 · 싱크로율 · 버튼)를 화면 가운데에. */
function ResultScene({ name, agree, label, lead, fallback, children }: { name: string; agree: number | null; label: string; lead?: string; fallback?: string; children: ReactNode }) {
  return <section className={s.scene} data-friend-screen={name}><div className={cx(s.wrap, s.resultScene)}>
    <div className={s.resultBlock} data-result-block>
      <div className={s.result}>
        {lead ? <p className={s.lead} data-final-lead>{lead}</p> : null}
        {agree !== null ? <>
          <p className={s.resultLab}>{label}</p>
          <p className={s.resultNum} data-agreement={agree}>{agree}<small>%</small></p>
        </> : !lead && fallback ? <p className={s.lead}>{fallback}</p> : null}
      </div>
      <div className={s.actions}>{children}</div>
    </div>
    {/* 친구 결과 끝 작은 한 줄(MAIN-03 4). */}
    <Footer kind="mini" />
  </div></section>;
}

function Scene({ name, children }: { name: string; children: ReactNode }) {
  return <section className={s.scene} data-friend-screen={name}><div className={cx(s.wrap, s.intro)}><div className={s.textBlock}>{children}</div></div></section>;
}

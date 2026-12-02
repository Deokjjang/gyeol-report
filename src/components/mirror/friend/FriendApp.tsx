"use client";
/**
 * 친구 흐름(SPEC 「친구 흐름」 · REDESIGN-01 4장 · 9.4 · 13.5 · 13.6 · 15장): 첫 화면 「시작하기」(+ 「17개 답하면 별이 태어나요」) → 관계(가까운 사이 · 친구 · 아는 사이, 고르면 바로)
 * → 17문항(버튼 없음, 답하면 180ms 뒤 다음, 「5 / 17」) — 답마다 빛 알갱이가 가운데 별로 모이고, 17번째에 빅뱅 → 별 탄생(15.1)
 * → 단어 3개(첫 번째 17개 뒤 한 번만 · 고른 칩이 별 색으로 빛남 · 3개면 별이 맥동) → 「보내기」 → 날아가 박히기(15.4) → 결과(주인 하늘 가운데 · 글자는 표면색 바탕).
 * 「17개 더 답하기」(아래 작은 글자 「다음: 성운」) → 카메라가 주인 하늘 속 내 몫으로 다가가 그 자리에서 자람 → 라운드 끝 큰 순간 → 물러나며 결과(갱신).
 * 「여기까지 할게요」 또는 더 답할 문항이 없을 때(85개) → 마지막 화면 「고마워요, {이름}의 하늘에 별이 생겼어요」 + 큰 「나도 해 보기」(이 화면에만).
 * 답(R4 답 3): 끝내지 않은 답은 이 기기(localStorage)에만 임시로 두고, 서버에는 끝낸 회차만 friend-finish로 한꺼번에 보낸다 — 중간에 나갔다가 같은 브라우저로
 *  돌아오면 「이어서 하기」로 그 자리부터. 주인 기기 · 답 받기 꺼짐은 안내 한 줄만. 순위 · 다른 친구 점수 · 시각은 어디에도 없다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FACETS, QUESTION_BY_ID } from "../../../data/mirror/questions";
import { galaxyParams, paletteCss } from "../../../lib/mirror/galaxy";
import { nextLabel, startLine } from "../../../lib/mirror/growth";
import type { LandingData } from "../../../lib/mirror/landing";
import { friendStage, type Closeness, type Level } from "../../../lib/mirror/measure";
import { fillName } from "../../../lib/mirror/text";
import { mirrorApi, useHideSiteFooter } from "../client";
import { QuizScreen, StateView, WordsScreen } from "../screens";
import { SkyCanvas, type SkyCanvasHandle } from "../sky/SkyCanvas";
import type { SkyGalaxy } from "../../../lib/mirror/render/scene";
import s from "../mirror.module.css";

type Mine = { closeness: Closeness; galaxySeed: number; asked: number; stage: number; words: number[] | null; ended: boolean; canMore: boolean };
type State = { name: string; ownerDevice: boolean; receiving: boolean; remaining: number; full: boolean; session: Mine | null; sky?: { owner: number; others: { seed: number; stage: number }[] } };
type RoundQ = { id: string; version: number; situation: string; a: string; b: string };
type Phase = "boot" | "landing" | "again" | "close" | "quiz" | "words" | "settle" | "result" | "final" | "owner" | "off" | "gone";
type Finished = State & { agreement: number | null };
/** 관계 고르기(15.5): 쉬운 말로 — 값 · 저장 · 순서는 그대로(1 아는 사이 · 2 친구 · 3 가까운 사이). */
export const CLOSE: readonly { v: Closeness; label: string }[] = [{ v: 1, label: "아는 사이" }, { v: 2, label: "친구" }, { v: 3, label: "가까운 사이" }];
/** 끝내지 않은 한 번(이 기기에만): 낸 문항 · 고른 답 · 그 회차를 처음 본 뒤 답한 때(ms). */
type Draft = { ids: string[]; picked: Record<string, Level>; t: Record<string, number>; start: number };
const draftKey = (handle: string) => `gyeol-mirror-friend-draft:${handle}`;
const drafts = {
  get(handle: string): Draft | null { try { const v = JSON.parse(localStorage.getItem(draftKey(handle)) ?? "null") as Draft | null; return v && Array.isArray(v.ids) && v.picked && v.t ? v : null; } catch { return null; } },
  set(handle: string, d: Draft | null) { try { if (d) localStorage.setItem(draftKey(handle), JSON.stringify(d)); else localStorage.removeItem(draftKey(handle)); } catch { /* 저장소 없음 */ } },
};
/** 진동(9.5): 안드로이드만. */
const buzz = (p: number | number[]) => { try { if (/Android/i.test(navigator.userAgent)) navigator.vibrate?.(p); } catch { /* 없음 */ } };
const FACET_INDEX = new Map<string, number>(FACETS.map((f, i) => [f.id, i]));
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const MY = "me";
const nowMs = () => Date.now(); // 이벤트에서만 부른다(렌더 중 아님)
/** 17번째 답 뒤 큰 순간을 보여 줄 시간(알갱이 0.42초 + 빅뱅 1.2초). */
const MOMENT_WAIT = 1700;

export default function FriendApp({ data, appPath }: { data: LandingData; appPath: "/" | "/start" }) {
  const t = useCallback((tpl: string) => fillName(tpl, data.name), [data.name]);
  const [st, setSt] = useState<State | null>(null), [phase, setPhase] = useState<Phase>("boot");
  const [round, setRound] = useState<RoundQ[]>([]), [qi, setQi] = useState(0), [picked, setPicked] = useState<Record<string, Level>>({});
  /** 이번 한 번을 시작할 때 이미 보낸 답 수 · 뒤로 간 걸음(자라는 n에서 뺀다) · 17개를 다 답함(큰 순간을 보는 중). */
  const [base, setBase] = useState(0), [back, setBack] = useState(0), [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false), [toast, setToast] = useState<string | null>(null), [agree, setAgree] = useState<number | null>(null), [mode, setMode] = useState<"new" | "reset">("new");
  const [here, setHere] = useState<{ x: number; y: number; r: number } | null>(null), [draftCount, setDraftCount] = useState(0);
  const field = useRef<SkyCanvasHandle>(null), timer = useRef(0), draft = useRef<Draft | null>(null), nextTimer = useRef(0);
  useHideSiteFooter();
  const say = useCallback((m: string) => { setToast(m); clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 2600); }, []);
  const api = useCallback(<T,>(action: string, body?: object) => mirrorApi<T>(action, body ? { method: "POST", body: { handle: data.handle, ...body } } : { query: `?handle=${encodeURIComponent(data.handle)}` }), [data.handle]);
  const keep = (d: Draft | null) => { draft.current = d; drafts.set(data.handle, d); setDraftCount(d ? Object.keys(d.picked).length : 0); };

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    void api<State>("friend").then(r => {
      const d = drafts.get(data.handle); setDraftCount(d ? Object.keys(d.picked).length : 0);
      if (!r.ok) { setPhase("gone"); return; }
      setSt(r.data);
      const s0 = r.data.session;
      setPhase(r.data.ownerDevice ? "owner" : !r.data.receiving ? "off" : s0 && (s0.asked > 0 || (d && s0.canMore)) ? "again" : "landing");
    });
    return () => { document.documentElement.style.overflow = ""; clearTimeout(nextTimer.current); };
  }, [api, data.handle]);

  const mine = st?.session ?? null;
  const growing = phase === "quiz" || phase === "words" || phase === "settle";
  const inRound = round.filter(q => picked[q.id] !== undefined).length;
  /** 자라는 몫의 사다리 n(15.1): 보낸 답 + 이번 한 번에 답한 수 − 뒤로 간 걸음. */
  const liveN = Math.max(0, base + inRound - (phase === "quiz" ? back : 0));
  // 주인 하늘(친구 쪽): 다른 친구 은하는 시드 · 단계만 받으므로(이름 · 친밀도 · 일치 없음) 모두 한 무리 바깥 가장자리로 놓인다(layout.ts, 결정론).
  const friendsSky = useMemo<SkyGalaxy[]>(() => {
    if (!st?.sky) return [];
    // 크기 등급 순위(7.1): 다른 친구는 단계만 받으므로 답한 개수 = 단계 × 17로 본다(싱크로율 없음 → 답 수 · 도착 순서).
    const list: SkyGalaxy[] = st.sky.others.map((g, i) => ({ key: `o${i}`, seed: g.seed, stage: g.stage, answered: g.stage * 17 }));
    if (mine && (growing || phase === "result" || phase === "final" || phase === "again")) {
      // 자라는 동안 배치(크기 등급)는 이번 한 번을 시작할 때 값 그대로 — 답마다 자리를 다시 계산하지 않는다. 보낸 뒤 한 번 다시(커진 모습).
      const asked = growing ? base : mine.asked;
      list.push({ key: MY, seed: mine.galaxySeed, stage: Math.max(1, friendStage(asked)), answered: asked, ...(growing ? { n: liveN } : null) });
    }
    return list;
  }, [st, mine, phase, growing, base, liveN]);
  const starColor = mine ? paletteCss(galaxyParams(mine.galaxySeed).color) : undefined;

  /** 한 번(17문항)을 시작한다: 이 기기에 같은 문항의 임시 답이 있으면 그 자리부터(R4 답 3). 다 답해 둔 채 나갔으면 바로 끝내기로. */
  function begin(list: RoundQ[], session: Mine) {
    const old = drafts.get(data.handle), ids = list.map(q => q.id);
    const same = !!old && old.ids.length === ids.length && old.ids.every((x, i) => x === ids[i]);
    const d: Draft = same ? old! : { ids, picked: {}, t: {}, start: nowMs() };
    keep(d);
    setRound(list); setPicked(d.picked); setBase(session.asked); setBack(0); setEnding(false);
    const open = list.findIndex(q => d.picked[q.id] === undefined);
    setQi(open < 0 ? list.length - 1 : open); setPhase("quiz");
    if (open < 0) { setEnding(true); void complete(list, session); }
  }
  async function nextRound() {
    setBusy(true);
    const r = await api<State & { round: RoundQ[] }>("friend-round", {});
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    setSt(x => ({ ...x!, ...r.data }));
    // 더 답할 문항이 없으면: 단어를 이미 골랐으면 마지막 화면, 아니면 단어로(13.6).
    if (!r.data.round.length) { setPhase(r.data.session?.words ? "final" : "words"); return; }
    begin(r.data.round, r.data.session!);
  }
  async function start(closeness: Closeness) {
    if (busy) return; setBusy(true);
    if (mode === "reset") keep(null);
    const r = await api<State & { round?: RoundQ[] }>(mode === "reset" ? "friend-reset" : "friend-start", { closeness });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    setSt(x => ({ ...x!, ...r.data }));
    if (r.data.round?.length && r.data.session) begin(r.data.round, r.data.session); else await nextRound();
  }
  function answer(level: Level, el: HTMLElement) {
    const q = round[qi], d = draft.current;
    if (!q || !d || ending) return;
    // 답은 이 기기에만(끝낸 회차만 서버로). 입력은 막지 않는다 — 다음 문항은 180ms 뒤(9.2).
    const next: Draft = { ...d, picked: { ...d.picked, [q.id]: level }, t: { ...d.t, [q.id]: nowMs() - d.start } };
    keep(next); setPicked(next.picked); setBack(b => Math.max(0, b - 1));
    buzz(8);
    const r = el.getBoundingClientRect(), facet = QUESTION_BY_ID.get(q.id)?.facet;
    field.current?.emit(r.left + r.width / 2, r.top + r.height / 2, { strong: level === 0 || level === 3, facet: facet ? FACET_INDEX.get(facet) ?? null : null });
    const open = round.findIndex(x => next.picked[x.id] === undefined);
    clearTimeout(nextTimer.current);
    if (open < 0) { setEnding(true); if (mine) void complete(round, { ...mine, asked: base }); return; }
    nextTimer.current = window.setTimeout(() => setQi(open), 180);
  }
  function goBack() { if (qi === 0 || ending) return; clearTimeout(nextTimer.current); setBack(b => b + 1); setQi(i => Math.max(0, i - 1)); }
  /** 17개를 다 답함: 큰 순간을 보인 뒤 — 첫 회차는 단어로, 그 뒤 회차는 바로 보낸다(단어는 처음 고른 그대로). */
  async function complete(list: RoundQ[], session: Mine) {
    if (!session.words) { window.setTimeout(() => setPhase("words"), MOMENT_WAIT); return; }
    const [res] = await Promise.all([send(list, null), new Promise(r => setTimeout(r, MOMENT_WAIT))]);
    if (res) land(res, false); else setEnding(false);
  }
  async function send(list: RoundQ[], words: number[] | null): Promise<Finished | null> {
    const d = draft.current;
    if (!d) return null;
    setBusy(true);
    const r = await api<Finished>("friend-finish", { answers: list.map(q => ({ questionId: q.id, version: q.version, level: d.picked[q.id], t: d.t[q.id] ?? null })), ...(words ? { words } : null) });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "보내지 못했어요. 다시 시도해 주세요."); return null; }
    keep(null); buzz(20);
    return r.data;
  }
  /** 보낸 뒤: 날아가 박히기(15.4 — 첫 회차는 날아감, 그 뒤는 그 자리에서 물러남) → 결과 글자. 더 답할 문항이 없으면(85개) 마지막 화면. */
  function land(res: Finished, fly: boolean) {
    setSt(res); setAgree(res.agreement); setPhase("settle"); setEnding(false);
    const next: Phase = res.session?.canMore ? "result" : "final";
    field.current?.embed(MY, { fly, onText: () => { setPhase(next); const w = field.current?.where(MY); if (w) { setHere(w); window.setTimeout(() => setHere(null), 1600); } } });
  }
  async function submitWords(words: number[]) {
    if (busy) return;
    const res = await send(round, words);
    if (res) land(res, true);
  }

  const q = round[qi], question = q ? QUESTION_BY_ID.get(q.id) : undefined;
  // 하늘(13.5 · 15.2): 관계 · 17문항 · 단어 = 별이 화면 가운데 배경(2라운드부터는 주인 하늘 속에서), 박히기 · 결과 · 마지막 = 주인 하늘이 화면 가운데.
  const band = phase === "close" || phase === "quiz" || phase === "words" ? "back" : phase === "settle" || phase === "result" || phase === "final" ? "result" : null;
  const solo = phase === "quiz" || phase === "words" ? MY : phase === "landing" || phase === "again" || phase === "close" || phase === "owner" || phase === "off" ? "center" : null;
  const front = phase === "landing" || phase === "again" || phase === "owner" || phase === "off";
  const left = mine ? startLine(mine.asked + draftCount) : null;
  return <div className={cx(s.root, s.friendRoot, s.backed)} data-mirror-friend={data.handle} data-friend-phase={phase}>
    <SkyCanvas ref={field} mode="sky" phase="home" center={st?.sky ? { seed: st.sky.owner, halo: false } : null} answered={85} friends={friendsSky} solo={solo} band={band}
      keepSky={front || ((phase === "quiz" || phase === "words") && base >= 17)} drift={front ? true : undefined} freeze={phase === "gone"} />
    {phase === "landing" ? <Scene name="landing">
      <h1 className={s.title}>{data.line ?? t("{이름:은는} 어떤 사람일까?")}</h1>
      <p className={s.sub}>질문 17개 · 2분 · 이름은 남지 않아요</p>
      <p className={s.ladderLine} data-ladder-line>{startLine(0)}</p>
      <button className={cx(s.cta, s.press)} type="button" onClick={() => { setMode("new"); setPhase("close"); }} data-friend-start>시작하기</button>
    </Scene> : null}
    {phase === "again" && mine ? <Scene name="again">
      <h1 className={s.title}>{data.line ?? t("{이름:은는} 어떤 사람일까?")}</h1>
      {mine.canMore && left ? <p className={s.ladderLine} data-ladder-line>{left}</p> : null}
      <div className={s.actions}>
        {mine.canMore ? <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void nextRound()} data-friend-continue>이어서 하기</button> : null}
        <button className={mine.canMore ? s.link : cx(s.cta, s.press)} type="button" onClick={() => { setMode("reset"); setPhase("close"); }} data-friend-reset>다시 하기</button>
      </div>
    </Scene> : null}
    {phase === "close" ? <Scene name="closeness">
      <h1 className={s.title}>{t("{이름:과와} 나는")}</h1>
      <div className={s.closeList}>{CLOSE.map(c => <button key={c.v} type="button" className={cx(s.closeOpt, s.press)} disabled={busy} onClick={() => void start(c.v)} data-closeness={c.v}>{c.label}</button>)}</div>
    </Scene> : null}
    {phase === "quiz" && q && question ? <QuizScreen q={question} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} done={inRound} total={round.length} picked={picked[q.id]} busy={ending}
      milestone={qi === 0 && inRound === 0 ? startLine(base) : null} onPick={answer} canBack={qi > 0 && !ending} onBack={goBack} sentence={q}
      at={qi + 1} head={t("{이름}에 대한 질문")} /> : null}
    {phase === "words" ? <WordsScreen title={t("{이름:을를} 잘 나타내는 말 3개를 골라 주세요")} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} initial={mine?.words} button="보내기" busy={busy}
      glow={starColor} onFull={() => field.current?.beat()} onSubmit={w => void submitWords(w)} /> : null}
    {phase === "settle" ? <div className={s.skipArea} onClick={() => field.current?.skipEmbed()} data-embed-skip /> : null}
    {here && (phase === "result" || phase === "final") ? <p className={s.here} style={{ left: here.x, top: here.y + Math.max(10, here.r * 1.6) + 6 }} data-here>여기 있어요</p> : null}
    {phase === "result" ? <ResultScene name="result" agree={agree} label={t("{이름:과와} 나의 싱크로율")} fallback={t("{이름} 하늘에 내 은하가 생겼어요")}>
      {/* 13.6 · 15.1: 큰 「17개 더 답하기」 + 아래 작은 글자 다음 모양 · 텍스트 「여기까지 할게요」(결과 화면은 더 답할 문항이 있을 때만 온다). */}
      <div className={s.moreWrap}>
        <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void nextRound()} data-friend-more-after>17개 더 답하기</button>
        {mine ? <p className={s.nextHint} data-next-shape>{nextLabel(mine.asked)}</p> : null}
      </div>
      <button className={s.link} type="button" onClick={() => setPhase("final")} data-friend-stop>여기까지 할게요</button>
    </ResultScene> : null}
    {phase === "final" ? <ResultScene name="final" agree={agree} label={t("{이름:과와} 나의 싱크로율")} lead={t("고마워요, {이름}의 하늘에 별이 생겼어요")}>
      {/* 큰 버튼 「나도 해 보기」 → 내 하늘 만들기(가입): 해 줄 게 더 없을 때만 — 이 화면에만(13.6). */}
      <a className={cx(s.cta, s.press)} href={appPath} data-measure-me>나도 해 보기</a>
    </ResultScene> : null}
    {phase === "owner" ? <Scene name="owner"><StateView name="owner" line="내 페이지예요" action={{ label: "물어보기", href: `${appPath}?ask=1` }} /></Scene> : null}
    {phase === "off" ? <Scene name="off"><StateView name="off" line="지금은 답을 받지 않고 있어요" /></Scene> : null}
    {phase === "gone" ? <Scene name="gone"><StateView name="gone" line="잠시 후 다시 열어 주세요" action={{ label: "다시 열기", onClick: () => location.reload() }} /></Scene> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

/** 결과 · 마지막 화면(15.2): 주인 하늘은 화면 가운데(scene.ts BAND.result), 글자 블록 하나(lead 한 줄 · 싱크로율 · 버튼)는 아래에 표면색 바탕으로 겹친다. */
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
  </div></section>;
}

function Scene({ name, children }: { name: string; children: ReactNode }) {
  return <section className={s.scene} data-friend-screen={name}><div className={cx(s.wrap, s.intro)}><div className={s.space} /><div className={s.textBlock}>{children}</div></div></section>;
}

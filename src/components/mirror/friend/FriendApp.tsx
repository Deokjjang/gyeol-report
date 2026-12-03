"use client";
/**
 * 친구 흐름(SPEC 「친구 흐름」 · REDESIGN-01 4장 · 13.5 · 15.4 · 19.5): 첫 화면 「시작하기」(주인 하늘) → 관계(가까운 사이 · 친구 · 아는 사이 + 작은 예시, 고르면 바로 — 먼 별만)
 * → 빅뱅(1.5초) → 17문항(답하면 180ms 뒤 다음, 「5 / 17」, 이번 라운드 안에서 뒤로 · 「다음」) — 답마다 누른 보기에서 빛 알갱이가 가운데로 모인다(19.3 사다리)
 * → 17번째: 그 라운드의 큰 순간(17 성운 · 34 첫 별 · 51 별 무리 · 68 은하 · 85 거대 은하) → 그 회차를 서버로 보내 센다 → 선택 화면(싱크로율 + 「17개 더 답하기」 · 「여기까지 할게요」).
 * 「17개 더」 → 같은 가운데에서 이어 키운다. 「여기까지」 또는 85 끝 → 단어 3개(처음이자 마지막 한 번, 이미 골랐으면 건너뜀) → 보내기 → 날아가 박히기(15.4) → 마지막 화면(「나도 해 보기」).
 * 답(R4 답 3): 끝내지 않은 회차의 답은 이 기기(localStorage)에만 — 중간에 나갔다가 같은 브라우저로 돌아오면 「이어서 하기」로 그 자리부터. 회차를 마치고 나갔다 오면 선택 화면부터.
 * 주인 기기 · 답 받기 꺼짐은 안내 한 줄만. 순위 · 다른 친구 점수 · 시각은 어디에도 없다.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FACETS, QUESTION_BY_ID } from "../../../data/mirror/questions";
import { answerPalette, paletteCss as toneCss, toneWeights, type Palette } from "../../../lib/mirror/growth";
import { galaxyParams } from "../../../lib/mirror/galaxy";
import type { LandingData } from "../../../lib/mirror/landing";
import { friendStage, pickOf, type Closeness, type Level } from "../../../lib/mirror/measure";
import { fillName } from "../../../lib/mirror/text";
import { mirrorApi, useHideSiteFooter } from "../client";
import { QuizScreen, StateView, WordsScreen } from "../screens";
import { SkyCanvas, type SkyCanvasHandle } from "../sky/SkyCanvas";
import type { SkyGalaxy } from "../../../lib/mirror/render/scene";
import s from "../mirror.module.css";
import { webEvent } from "../../../lib/analytics/web";

type Mine = { closeness: Closeness; galaxySeed: number; asked: number; stage: number; words: number[] | null; ended: boolean; canMore: boolean; /** 보낸 답의 면 색 무게(19.3 — 이 기기의 내 몫 색). */ tones?: number[] };
type State = { name: string; ownerDevice: boolean; receiving: boolean; remaining: number; full: boolean; session: Mine | null; agreement?: number | null; sky?: { owner: number; palette?: Palette | null; others: SkyOther[] } };
/** 주인 하늘의 친구 몫(19.6 같은 데이터): 주인 하늘과 같은 키 · 무리 · 크기 순위 · 답 색(반영본). mine = 이 기기의 내 몫. 싱크로율 · 답 수 · 이름 없음. */
type SkyOther = { key: string; seed: number; stage: number; group: number; rank: number; palette: Palette | null; mine?: boolean };
type RoundQ = { id: string; version: number; situation: string; a: string; b: string };
type Phase = "boot" | "landing" | "again" | "close" | "quiz" | "words" | "settle" | "result" | "final" | "owner" | "off" | "gone";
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
/** 진동(19.3): 지원하는 폰에서만 — 알갱이가 닿는 순간 12ms. 소리는 없다. */
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* 없음 */ } };
const FACET_INDEX = new Map<string, number>(FACETS.map((f, i) => [f.id, i]));
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
/** 내 몫(친구 자신의 은하) key — 장면 · 2D는 "me"를 가운데(주인) 은하로 읽으므로 겹치지 않는 값(서버 key는 base36이라 「~」가 없다). */
const MY = "~mine";
const nowMs = () => Date.now(); // 이벤트에서만 부른다(렌더 중 아님)
/** 17번째 답 뒤 큰 순간을 보여 줄 시간(알갱이 0.6초 + 큰 순간 1.2초). */
const MOMENT_WAIT = 1900;

export default function FriendApp({ data, appPath }: { data: LandingData; appPath: "/" | "/start" }) {
  const t = useCallback((tpl: string) => fillName(tpl, data.name), [data.name]);
  const [st, setSt] = useState<State | null>(null), [phase, setPhase] = useState<Phase>("boot");
  const [round, setRound] = useState<RoundQ[]>([]), [qi, setQi] = useState(0), [moving, setMoving] = useState(false), [picked, setPicked] = useState<Record<string, Level>>({});
  /** 이번 한 번을 시작할 때 이미 보낸 답 수 · 17개를 다 답함(큰 순간을 보는 중) · 첫 문항 직전 빅뱅(문항을 잠깐 감춘다). */
  const [base, setBase] = useState(0), [ending, setEnding] = useState(false), [banging, setBanging] = useState(false);
  const [busy, setBusy] = useState(false), [toast, setToast] = useState<string | null>(null), [agree, setAgree] = useState<number | null>(null), [mode, setMode] = useState<"new" | "reset">("new");
  const [here, setHere] = useState<{ x: number; y: number; r: number } | null>(null), [blockTop, setBlockTop] = useState<number | null>(null);
  const field = useRef<SkyCanvasHandle>(null), timer = useRef(0), draft = useRef<Draft | null>(null), nextTimer = useRef(0);
  useHideSiteFooter();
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
  const growing = phase === "quiz" || phase === "words" || phase === "settle";
  const inRound = round.filter(q => picked[q.id] !== undefined).length;
  /** 현재 자리(19.2): 이번 라운드에서 아직 답하지 않은 첫 문항. 그보다 앞은 고치기만(머문다). */
  const frontQ = (() => { const i = round.findIndex(x => picked[x.id] === undefined); return i < 0 ? round.length : i; })();
  /** 자라는 몫의 사다리 n(19.3): 보낸 답 + 이번 한 번에 답한 수 — 뒤로 가도 줄지 않는다(19.2). */
  const liveN = base + inRound;
  /** 내 몫의 색(19.3): 보낸 답 + 이번 라운드 답의 면 색 × 세기 · 쪽. */
  const myPalette = useMemo(() => answerPalette(toneWeights(round.flatMap(x => picked[x.id] === undefined ? [] : [[x.id, picked[x.id]] as const]), st?.session?.tones)), [round, picked, st?.session?.tones]);
  // 주인 하늘(19.6 같은 데이터 · 같은 배치 · 같은 구도): 주인 하늘과 같은 목록 · 도착 순서 · 무리 · 크기 순위 · 답 색 — 다른 것은 밝기뿐(9.1).
  //  내 몫은 주인 하늘 속 그 자리(mine)에, 아직 없으면(첫 회차 중) 맨 뒤에.
  const friendsSky = useMemo<SkyGalaxy[]>(() => {
    if (!st?.sky) return [];
    // 자라는 동안 배치(크기 등급)는 이번 한 번을 시작할 때 값 그대로 — 답마다 자리를 다시 계산하지 않는다. 보낸 뒤 한 번 다시(커진 모습).
    const show = !!mine && (growing || phase === "result" || phase === "final" || phase === "again"), asked = growing ? base : mine?.asked ?? 0;
    const me = mine && show ? { key: MY, seed: mine.galaxySeed, stage: Math.max(1, friendStage(asked)), palette: myPalette, ...(growing ? { n: liveN } : null) } : null;
    const list: SkyGalaxy[] = st.sky.others.flatMap(g => g.mine ? (me ? [{ ...me, group: g.group, rank: g.rank }] : []) : [{ key: g.key, seed: g.seed, stage: g.stage, group: g.group, rank: g.rank, palette: g.palette }]);
    if (me && !st.sky.others.some(g => g.mine)) list.push({ ...me, group: st.sky.others[st.sky.others.length - 1]?.group ?? 0, rank: list.length });
    return list;
  }, [st, mine, phase, growing, base, liveN, myPalette]);
  const starColor = mine ? toneCss((myPalette ?? galaxyParams(mine.galaxySeed)).color) : undefined;

  /** 한 번(17문항)을 시작한다: 이 기기에 같은 문항의 임시 답이 있으면 그 자리부터(R4 답 3). 다 답해 둔 채 나갔으면 바로 끝내기로. */
  function begin(list: RoundQ[], session: Mine) {
    const old = drafts.get(data.handle), ids = list.map(q => q.id);
    const same = !!old && old.ids.length === ids.length && old.ids.every((x, i) => x === ids[i]);
    const d: Draft = same ? old! : { ids, picked: {}, t: {}, start: nowMs() };
    keep(d);
    setRound(list); setPicked(d.picked); setBase(session.asked); setEnding(false);
    const open = list.findIndex(q => d.picked[q.id] === undefined);
    setQi(open < 0 ? list.length - 1 : open); setPhase("quiz");
    if (open < 0) { setEnding(true); void complete(list); return; }
    // 첫 라운드 첫 문항 직전(19.5 · 19.3): 빅뱅 1.5초 — 그동안 문항을 감춘다.
    if (session.asked === 0 && !Object.keys(d.picked).length) {
      const ms = field.current?.bang() ?? 0;
      if (ms > 0) { setBanging(true); window.setTimeout(() => setBanging(false), ms); }
    }
  }
  async function nextRound() {
    setBusy(true);
    const r = await api<State & { round: RoundQ[] }>("friend-round", {});
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    setSt(x => ({ ...x!, ...r.data }));
    // 더 답할 문항이 없으면(85): 단어를 이미 골랐으면 박히기 → 마지막 화면, 아니면 단어로(19.5).
    if (!r.data.round.length) { stop(r.data.session); return; }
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
    const q = round[qi], d = draft.current, question = q ? QUESTION_BY_ID.get(q.id) : undefined;
    if (!q || !d || !question || ending || banging) return;
    const atFront = qi >= frontQ;
    // 답은 이 기기에만(끝낸 회차만 서버로). 고친 답은 처음 답한 시각을 그대로 둔다(무효 판정 시각이 뒤섞이지 않게).
    const next: Draft = { ...d, picked: { ...d.picked, [q.id]: level }, t: d.t[q.id] === undefined ? { ...d.t, [q.id]: nowMs() - d.start } : d.t };
    keep(next); setPicked(next.picked);
    const r = el.getBoundingClientRect(), { side, strong } = pickOf(question, level);
    const hit = field.current?.emit(r.left + r.width / 2, r.top + r.height / 2, { strong, side, facet: FACET_INDEX.get(question.facet) ?? null, small: !atFront }) ?? 0;
    window.setTimeout(() => buzz(12), hit);
    if (!atFront) return; // 뒤로 간 자리: 그 답만 바꾸고 머문다(19.2)
    const open = round.findIndex(x => next.picked[x.id] === undefined);
    clearTimeout(nextTimer.current);
    if (open < 0) { setEnding(true); void complete(round); return; }
    // 넘어가는 0.18초 동안 「다음」을 숨긴다(방금 답한 문항이 현재 자리보다 앞이 되어 잠깐 보이지 않게 — 19.2).
    setMoving(true);
    nextTimer.current = window.setTimeout(() => { setQi(open); setMoving(false); }, 180);
  }
  function goBack() { if (qi === 0 || ending || banging) return; clearTimeout(nextTimer.current); setMoving(false); setQi(i => Math.max(0, i - 1)); }
  function goNext() { if (ending || qi >= frontQ) return; clearTimeout(nextTimer.current); setMoving(false); setQi(i => Math.min(frontQ, i + 1)); }
  /** 17개를 다 답함(19.5): 큰 순간을 보이는 동안 그 회차를 보내 센다 → 선택 화면(85를 다 했으면 단어 또는 마지막). */
  async function complete(list: RoundQ[]) {
    const [res] = await Promise.all([send(list, null), new Promise(r => setTimeout(r, MOMENT_WAIT))]);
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
  /** 「여기까지 할게요」 · 85 끝(19.5): 단어를 아직 안 골랐으면 단어(한 번), 골랐으면 바로 박히기 → 마지막 화면. */
  function stop(session: Mine | null | undefined) {
    if (session?.words) land(); else setPhase("words");
  }
  /** 날아가 박히기(15.4) → 마지막 화면. 「여기 있어요」는 2초(글자에 겹치지 않게 자리를 고른다). */
  function land() {
    setPhase("settle"); setEnding(false);
    field.current?.embed(MY, { fly: true, onText: () => { setPhase("final"); const w = field.current?.where(MY); if (w) { setHere(w); window.setTimeout(() => setHere(null), 2000); } } });
  }
  async function submitWords(words: number[]) {
    if (busy) return;
    const res = await send([], words);
    if (!res) return;
    setSt(res); if (res.agreement !== null) setAgree(res.agreement);
    land();
  }
  // 「여기 있어요」(19.5 · R3c 남은 것): 마지막 화면 글자 블록 위쪽만 — 몫 아래가 블록에 걸리면 몫 위로, 그래도 걸리면 블록 바로 위로.
  // 블록 자리는 그린 다음 프레임에 잰다(그 전에는 표시를 숨긴다).
  useLayoutEffect(() => {
    if (!here || phase !== "final") return;
    const id = requestAnimationFrame(() => { const top = document.querySelector("[data-result-block]")?.getBoundingClientRect().top; setBlockTop(top === undefined ? null : top); });
    return () => cancelAnimationFrame(id);
  }, [here, phase]);
  const hereTop = (() => {
    if (!here) return 0;
    const gap = Math.max(10, here.r * 1.6) + 6, H = 26, below = here.y + gap, above = here.y - gap - H;
    if (blockTop === null || below + H <= blockTop - 8) return below;
    return Math.max(8, Math.min(above, blockTop - 8 - H));
  })();

  const q = round[qi], question = q ? QUESTION_BY_ID.get(q.id) : undefined;
  // 하늘(13.5 · 18.4 · 19.5): 관계 = 먼 별만(기운 없음), 17문항 · 선택 화면 · 단어 = 내 몫이 화면 가운데 배경(라운드마다 같은 가운데에서 이어 키움), 박히기 · 마지막 = 주인 하늘이 화면 가운데.
  const band = phase === "close" || phase === "quiz" || phase === "words" || phase === "result" ? "back" : phase === "settle" || phase === "final" ? "result" : null;
  // 첫 화면 · 다시 온 화면(19.6): 주인 하늘 전체를 주인 화면과 같은 구도로(혼자 보기 없음) — 다른 것은 밝기뿐(친구 몫 0.7, scene.ts FRONT_ALPHA).
  const solo = phase === "quiz" || phase === "words" || phase === "result" ? MY : phase === "close" ? "none" : null;
  const front = phase === "landing" || phase === "again" || phase === "owner" || phase === "off";
  return <div className={cx(s.root, s.friendRoot, s.backed)} data-mirror-friend={data.handle} data-friend-phase={phase}>
    <SkyCanvas ref={field} mode="sky" phase="home" center={st?.sky ? { seed: st.sky.owner, halo: false } : null} palette={st?.sky?.palette ?? null} answered={85} friends={friendsSky} solo={solo} band={band}
      keepSky={front} drift={front ? true : undefined} freeze={phase === "gone"} />
    {phase === "landing" ? <Scene name="landing">
      <h1 className={s.title}>{data.line ?? t("{이름:은는} 어떤 사람일까?")}</h1>
      <p className={s.sub}>질문 17개 · 2분 · 이름은 남지 않아요</p>
      <button className={cx(s.cta, s.press)} type="button" onClick={() => { setMode("new"); setPhase("close"); }} data-friend-start>시작하기</button>
    </Scene> : null}
    {phase === "again" && mine ? <Scene name="again">
      <h1 className={s.title}>{data.line ?? t("{이름:은는} 어떤 사람일까?")}</h1>
      <div className={s.actions}>
        {mine.canMore ? <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void nextRound()} data-friend-continue>이어서 하기</button> : null}
        <button className={mine.canMore ? s.link : cx(s.cta, s.press)} type="button" onClick={() => { setMode("reset"); setPhase("close"); }} data-friend-reset>다시 하기</button>
      </div>
    </Scene> : null}
    {phase === "close" ? <Scene name="closeness">
      <h1 className={s.title}>{t("{이름:과와} 나는")}</h1>
      <div className={s.closeList}>{CLOSE.map(c => <button key={c.v} type="button" className={cx(s.closeOpt, s.press)} disabled={busy} onClick={() => void start(c.v)} data-closeness={c.v}>
        <span>{c.label}</span><small className={s.closeEx} data-closeness-ex>{c.ex}</small></button>)}</div>
    </Scene> : null}
    {phase === "quiz" && q && question && !banging ? <QuizScreen q={question} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} done={inRound} total={round.length} picked={picked[q.id]} busy={ending}
      milestone={null} onPick={answer} canBack={qi > 0 && !ending} onBack={goBack} canNext={qi < frontQ && !ending && !moving} onNext={goNext} sentence={q}
      head={t("{이름}에 대한 질문")} /> : null}
    {phase === "words" ? <WordsScreen title={t("{이름:을를} 잘 나타내는 말 3개를 골라 주세요")} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} initial={mine?.words} button="보내기" busy={busy}
      glow={starColor} onFull={() => field.current?.beat()} onSubmit={w => void submitWords(w)} /> : null}
    {phase === "settle" ? <div className={s.skipArea} onClick={() => field.current?.skipEmbed()} data-embed-skip /> : null}
    {here && phase === "final" ? <p className={s.here} style={{ left: here.x, top: hereTop, visibility: blockTop === null ? "hidden" : undefined }} data-here>여기 있어요</p> : null}
    {phase === "result" ? <ResultScene name="result" agree={agree} label={t("{이름:과와} 나의 싱크로율")} fallback={t("{이름} 하늘에 내 은하가 생겼어요")}>
      {/* 13.6 · 18.3: 버튼은 큰 「17개 더 답하기」 · 텍스트 「여기까지 할게요」뿐(결과 화면은 더 답할 문항이 있을 때만 온다). */}
      <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void nextRound()} data-friend-more-after>17개 더 답하기</button>
      <button className={s.link} type="button" disabled={busy} onClick={() => stop(mine)} data-friend-stop>여기까지 할게요</button>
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

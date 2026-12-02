"use client";
/**
 * 「남이 본 나」 v2 한 화면 앱(SPEC 「가입과 내 측정」 · REDESIGN-01 11장): 로그인(클릭랩 동의) → 가입 한 칸씩(이름 · 주소 · MBTI) → 첫 빛 → 85문항(답마다 저장 · ← · 이어서 하기 · 17마다 단계)
 * → 내 단어(글자 먼저, 은하는 위 20% 띠에 0.8초 뒤) → 은하 탄생과 이름 → 15문항 제안(한 번) → 하늘 → 한 번만 뜨는 아래 시트 「이제 친구에게 물어볼 차례예요」(11.7).
 * 하늘 캔버스(SkyCanvas — WebGL 장면 하나) 하나가 모든 화면 뒤에 있고, 화면 전환은 그 장면의 카메라로 만든다. 공유는 하늘의 「물어보기」 하나(보고서 안 공유 없음, 11.10).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FACETS, MAIN_QUESTIONS, QUESTIONS } from "../../data/mirror/questions";
import { DEMO_SKY, NEBULA_SPOT } from "../../lib/mirror/growth";
import { inAppBrowser } from "../../lib/account/inAppBrowser";
import { hiddenOrder, nameOf, selfOrder, selfScores, SELF_MAIN_COUNT, type Level } from "../../lib/mirror/measure";
import type { CardState } from "../../lib/mirror/card";
import { mirrorApi, toSelfAnswers, useHideSiteFooter, type Member, type SessionView } from "./client";
import { BirthName, FirstLight, HIDDEN_OPENED, HiddenOffer, IntroScreen, Layer, LoginScreen, MILESTONES, QuizScreen, SignupScreen, SkyScreen, takeRelogin, WordsScreen } from "./screens";
import type { SkyPhase } from "./sky/Sky";
import { SkyCanvas, type SkyCanvasHandle } from "./sky/SkyCanvas";
import type { SkyGalaxy } from "../../lib/mirror/render/scene";
import { Record } from "./record/Record";
import { SHARED_KEY, ShareSheet, STORY_HINT_KEY } from "./share/ShareSheet";
import s from "./mirror.module.css";

type Phase = "boot" | "login" | "profile" | "light" | "intro" | "quiz" | "words" | "birth" | "name" | "offer" | "hidden" | "fix" | "refix" | "sky";
type Overlay = "record" | null;
const BORN_KEY = "gyeol-mirror-born-v2", OFFER_KEY = "gyeol-mirror-offer-v2";
/** 처음 공유한 뒤 하늘에 친구 별이 처음 생기면 한 번만(11.6, 3초). */
const STORY_HINT = "스토리에 올리면 더 많은 별이 와요";
/** 하늘 아래 안내 한 줄(5.4): 친구 답 17개 전까지만(서버 skyGuide와 같은 말). */
const GUIDE_ZERO = "많이 받을수록 더 정확해져요";
type Picked = { stageName: string; agree: number | null; line: string | null };
/** 진동(9.5): 안드로이드만 — 답 8 · 이정표 [12, 40, 18]. */
const buzz = (p: number | number[]) => { try { if (/Android/i.test(navigator.userAgent)) navigator.vibrate?.(p); } catch { /* 없음 */ } };
const FACET_INDEX = new Map<string, number>(FACETS.map((f, i) => [f.id, i]));
/** 면 하나의 문항(9.2 면 완료 별 — 그 면 5문항을 다 답하면). */
const FACET_QS = FACETS.map(f => QUESTIONS.filter(q => q.facet === f.id).map(q => q.id));
const local = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 저장소 없음 */ } } };

function phaseFor(view: SessionView): Phase {
  if (view.account === "guest") return "login";
  if (!view.profile || view.account === "needs_consent") return "profile";
  if (!view.self.mainCompletedAt) return "intro";
  if (!view.self.words) return "words";
  // 문항 버전이 바뀌어 지금 버전 답이 없는 85문항이 있으면 그것만 다시 묻는다(감사 F3).
  return staleIds(view).length ? "fix" : "sky";
}
const staleIds = (view: SessionView): string[] => view.account === "guest" || !view.self.mainCompletedAt ? [] : MAIN_QUESTIONS.filter(q => view.self.answers[q.id] === undefined).map(q => q.id);

export default function MirrorApp({ appPath = "/" }: { appPath?: "/" | "/start" }) {
  const [session, setSession] = useState<SessionView | null>(null), [phase, setPhase] = useState<Phase>("boot");
  const [answers, setAnswers] = useState<Record<string, Level>>({}), [qi, setQi] = useState(0), [busy, setBusy] = useState(false);
  const [milestone, setMilestone] = useState<string | null>(null), [overlay, setOverlay] = useState<Overlay>(null), [toast, setToast] = useState<string | null>(null);
  const [friendCard, setFriendCard] = useState<Picked | null>(null), seenSent = useRef(false), [fixIds, setFixIds] = useState<string[]>([]), [sheet, setSheet] = useState(false);
  /** 내 질문을 막 끝냄(단어를 보낸 이 방문) — 하늘에 닿으면 결과지(혼자 단계)를 바로 연다(REDESIGN-01 13.4, 11.7 아래 시트 대신). */
  const finished = useRef(false);
  /** 계정 「나만 아는 나」로 들어와 15개를 다 답해 둔 사람: 빈 문항이 아니라 처음부터 차례로 다시 답한다. */
  const [walk, setWalk] = useState(false);
  /** 뒤로 간 걸음(9.2 — 자라는 은하에서 그만큼 뺀다) · 마지막 답을 보낸 뒤 저장을 기다리는 중. */
  const [backN, setBackN] = useState(0), [ending, setEnding] = useState(false);
  /** 답 저장 줄(차례대로): 입력은 막지 않고 저장만 뒤에서 하나씩 — 실패하면 그 답을 되돌리고 그 문항으로 돌아간다. */
  const saving = useRef<Promise<boolean>>(Promise.resolve(true)), nextTimer = useRef(0);
  const sky = useRef<SkyCanvasHandle>(null), toastTimer = useRef(0), mileTimer = useRef(0);
  const reduce = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  useHideSiteFooter();

  const say = useCallback((m: string, ms = 2600) => { setToast(m); clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(null), ms); }, []);
  const apply = useCallback((view: SessionView) => { setSession(view); if (view.account !== "guest") setAnswers(view.self.answers); }, []);
  // 주소 표시(?h= 넘김 · ?ask=1 물어보기 · ?test=hidden 15문항)는 처음 그릴 때 한 번만 읽는다(개발 모드에서 effect가 두 번 돌아도 잃지 않게).
  const [boot] = useState(() => { const q = new URLSearchParams(location.search); return { h: q.get("h"), ask: q.get("ask") === "1", test: q.get("test") }; });

  useEffect(() => {
    document.documentElement.style.overflow = "hidden"; document.body.style.overflow = "hidden";
    takeRelogin(); // 넘김이 IP 조건에 걸린 표시(?handoff=login)는 먼저 주소에서 걷어 둔다 — 로그인 화면이 안내한다.
    const { h, ask, test } = boot;
    if (ask || test) history.replaceState(null, "", appPath);
    // 인앱 → 기본 브라우저로 넘어온 경우: 주소의 일회용 토큰으로 이전 기기 상태를 잇는다.
    if (h && /^[A-Za-z0-9_-]{43}$/.test(h) && !inAppBrowser(navigator.userAgent)) { location.replace(`/api/mirror/handoff?t=${h}`); return; }
    void mirrorApi<SessionView>("session").then(r => {
      if (!r.ok) { setPhase("login"); say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
      apply(r.data); setPhase(phaseFor(r.data));
      if (ask && phaseFor(r.data) === "sky") setSheet(true);
      // 계정 「테스트 · 나만 아는 나(15문항)」: 85를 끝낸 사람만. 빈 문항부터, 다 답했으면 처음부터 다시.
      if (test === "hidden" && phaseFor(r.data) === "sky" && r.data.account !== "guest") {
        const ho = hiddenOrder(r.data.self.seed), open = ho.findIndex(x => r.data.account !== "guest" && r.data.self.answers[x.id] === undefined);
        setWalk(open < 0); setQi(open < 0 ? 0 : open); setPhase("hidden");
      }
    });
    return () => { document.documentElement.style.overflow = ""; document.body.style.overflow = ""; };
  }, [apply, say, appPath, boot]);

  const member = session && session.account !== "guest" ? session as Member : null;
  const seed = member?.self.seed ?? "guest";
  const hiddenMode = phase === "hidden", fixMode = phase === "refix";
  const mainOrder = useMemo(() => selfOrder(seed), [seed]), hidOrder = useMemo(() => hiddenOrder(seed), [seed]);
  const fixOrder = useMemo(() => mainOrder.filter(q => fixIds.includes(q.id)), [mainOrder, fixIds]);
  const order = hiddenMode ? hidOrder : fixMode ? fixOrder : mainOrder;
  const done = order.filter(q => answers[q.id] !== undefined).length;
  const mainDone = mainOrder.filter(q => answers[q.id] !== undefined).length;
  const hiddenDone = hidOrder.every(q => answers[q.id] !== undefined);
  const name = useMemo(() => nameOf(selfScores(toSelfAnswers(answers)), seed)?.text ?? "", [answers, seed]);
  const firstOpen = (list: typeof order, a: Record<string, Level>) => { const i = list.findIndex(q => a[q.id] === undefined); return i < 0 ? list.length : i; };

  /**
   * 답 한 번(9.2 · 9.5): 누른 그 프레임에 알갱이가 날고(장면), 다음 문항은 180ms 뒤 — 저장은 뒤에서 차례대로(입력은 막지 않는다).
   * 마지막 문항이면 저장이 다 끝난 뒤 끝내기. 저장이 실패하면 그 답만 되돌리고 그 문항으로 돌아간다.
   */
  function pick(level: Level, el: HTMLElement) {
    if (!member || ending) return;
    const q = order[qi], prev = answers[q.id], before = done;
    const next = { ...answers, [q.id]: level };
    const after = order.filter(x => next[x.id] !== undefined).length;
    setAnswers(a => ({ ...a, [q.id]: level })); setBackN(b => Math.max(0, b - 1));
    buzz(8);
    const strong = level === 0 || level === 3, r = el.getBoundingClientRect();
    sky.current?.emit(r.left + r.width / 2, r.top + r.height / 2, { strong, facet: FACET_INDEX.get(q.facet) ?? null, gold: hiddenMode });
    // 이정표(15.3): 알갱이가 닿을 때(0.42초) 1.4초 동안.
    if (!hiddenMode && !fixMode && after > before && MILESTONES[after]) {
      clearTimeout(mileTimer.current);
      mileTimer.current = window.setTimeout(() => { setMilestone(MILESTONES[after]); buzz([12, 40, 18]); mileTimer.current = window.setTimeout(() => setMilestone(null), 1400); }, reduce ? 0 : 420);
    }
    // 15번째(9.3): 핵의 빛 고리(장면)와 함께 「나만 아는 나가 열렸어요」 — 처음 다 답했을 때만(다시 답하기는 이미 열려 있다).
    const hiddenOpened = hiddenMode && before < order.length && after === order.length;
    if (hiddenOpened) { clearTimeout(mileTimer.current); setMilestone(HIDDEN_OPENED); buzz([12, 40, 18]); }
    const saved = saving.current.then(() => mirrorApi("answer", { method: "POST", body: { questionId: q.id, version: q.version, level } })).then(res => {
      if (res.ok) return true;
      setAnswers(a => { const b = { ...a }; if (prev === undefined) delete b[q.id]; else b[q.id] = prev; return b; });
      clearTimeout(nextTimer.current); setEnding(false); setQi(order.findIndex(x => x.id === q.id));
      say(res.data.error ?? "저장하지 못했어요. 다시 눌러 주세요."); return false;
    }, () => false);
    saving.current = saved;
    const open = walk && hiddenMode ? qi + 1 : firstOpen(order, next);
    clearTimeout(nextTimer.current);
    if (open >= order.length) {
      // 마지막: 저장이 다 끝나면 — 15문항은 하늘로(15번째 고리는 장면이), 바뀐 질문은 새 값을 받아 하늘로, 85번째는 최종 섬광(1.4초)을 본 뒤 끝내기.
      setEnding(true);
      // 「열렸어요」는 동작 줄이기여도 1.4초 읽을 시간을 둔다(글자이지 움직임이 아니다).
      void Promise.all([saved, new Promise(res => setTimeout(res, hiddenOpened ? 1400 : reduce ? 0 : hiddenMode ? 1300 : fixMode ? 0 : 2000))]).then(async ([ok]) => {
        if (!ok) return;
        if (hiddenMode) { setMilestone(null); setEnding(false); setWalk(false); setPhase("sky"); return; }
        if (fixMode) { const v = await mirrorApi<SessionView>("session"); setEnding(false); if (v.ok) apply(v.data); setPhase("sky"); return; }
        await finishMain();
      });
      return;
    }
    nextTimer.current = window.setTimeout(() => setQi(open), 180);
  }
  function back() {
    if (ending || qi === 0) return;
    clearTimeout(nextTimer.current); setBackN(b => b + 1); setQi(i => Math.max(0, i - 1));
  }
  async function finishMain() {
    const r = await mirrorApi<SessionView>("complete", { method: "POST", body: {} });
    setBusy(false); setEnding(false);
    if (!r.ok) { say(r.data.error ?? "저장하지 못했어요. 다시 시도해 주세요."); return; }
    apply(r.data); setPhase("words");
  }
  async function submitWords(words: number[]) {
    if (busy) return; setBusy(true);
    const r = await mirrorApi<SessionView>("words", { method: "POST", body: { words } });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "저장하지 못했어요. 다시 시도해 주세요."); return; }
    apply(r.data); finished.current = true;
    // 은하 탄생(가장 큰 의식 3~4초). 두 번째부터는 짧게, 누르면 건너뛴다.
    setPhase("birth");
    sky.current?.birth(local.get(BORN_KEY) === "1", () => setPhase("name"));
  }
  const afterName = useCallback(() => {
    const first = local.get(BORN_KEY) !== "1";
    local.set(BORN_KEY, "1");
    if (first && !hiddenDone && local.get(OFFER_KEY) !== "1") { local.set(OFFER_KEY, "1"); setPhase("offer"); return; }
    setPhase("sky");
  }, [hiddenDone]);

  // 하늘: 내 은하는 가운데, 친구 은하는 무리로(render/layout.ts). 하늘을 열면 먼 곳에서 다가가고(1.6초), 마지막 방문 뒤 온 은하는 혜성처럼 날아온다(0.3초 간격 · 최대 5개).
  const friends = useMemo(() => member?.sky?.friends ?? [], [member?.sky]);
  const mySeed = member?.profile?.galaxySeed ?? null;
  const skyFriends = useMemo<SkyGalaxy[]>(() => friends.map(f => ({ key: f.key, seed: f.seed, stage: f.stage, group: f.group, agree: f.agree, answered: f.answered })), [friends]);
  useEffect(() => {
    if (phase !== "sky" || seenSent.current) return;
    seenSent.current = true;
    const arrived = friends.filter(f => f.arrived).map(f => f.key);
    sky.current?.open();
    window.setTimeout(() => sky.current?.arrive(arrived), 300);
    void mirrorApi("sky-seen", { method: "POST", body: {} });
    // 끝낸 뒤 흐름(13.4): 85 → 탄생 → 15문항 제안 → 결과지(혼자 단계)가 바로 열린다 — 내 은하를 눌러 기록을 여는 것과 같은 연출. 닫으면 하늘.
    if (finished.current) { finished.current = false; window.setTimeout(() => { setFriendCard(null); setOverlay("record"); }, reduce ? 0 : 600); }
  }, [phase, friends, reduce]);
  // 스토리 안내(11.6): 처음 공유한 때 친구가 0명이었고 지금 하늘에 친구 별이 생겼으면 한 번만(3초). 공유 때 이미 친구가 있었으면 띄우지 않고 끝.
  useEffect(() => {
    if (phase !== "sky" || !friends.length || local.get(STORY_HINT_KEY) === "1") return;
    const at = local.get(SHARED_KEY); if (at === null) return;
    local.set(STORY_HINT_KEY, "1");
    if (Number(at) !== 0) return;
    const t = window.setTimeout(() => say(STORY_HINT, 3000), 2600);
    return () => clearTimeout(t);
  }, [phase, friends.length, say]);
  // 기록(11.10): 맨 위 내 은하 띠는 뺐다 — 기록이 아래에서 올라와 하늘을 덮는다.
  const openRecord = useCallback(() => { setFriendCard(null); setOverlay("record"); }, []);
  const closeOverlay = useCallback(() => setOverlay(null), []);
  const tapGalaxy = useCallback((key: string) => {
    if (key === "me") { openRecord(); return; }
    // 은하 탭: 카메라가 그 은하로 0.8초 이동하고, 정보 카드가 아래에서 올라온다(REDESIGN-01 1.8).
    const f = friends.find(x => x.key === key);
    sky.current?.focus(f ? key : null);
    setFriendCard(f ? { stageName: f.stageName, agree: f.agree, line: f.line } : null);
  }, [friends, openRecord]);
  const closeFriendCard = useCallback(() => { setFriendCard(null); sky.current?.focus(null); }, []);

  const skyPhase: SkyPhase = phase === "boot" || phase === "login" || phase === "profile" ? "dark"
    : phase === "light" || phase === "intro" ? "light" : phase === "quiz" || phase === "hidden" || phase === "refix" ? "build" : phase === "fix" ? "home" : phase === "words" || phase === "birth" ? "birth" : "home";
  const handle = member?.profile?.handle ?? "";
  // 면 완료 별(9.2): 그 면 문항을 다 답한 면 번호(85 → 17개, 15까지 → 20개).
  const facets = useMemo(() => FACET_QS.flatMap((ids, i) => ids.every(id => answers[id] !== undefined) ? [i] : []), [answers]);
  const hiddenCount = hidOrder.filter(q => answers[q.id] !== undefined).length;
  // 화면별 하늘(9.1): 로그인 = 데모 하늘(떠다님), 가입 = 성운이 짙은 빈 자리(거의 멈춤), 그 밖은 내 은하.
  const demo = phase === "login", nebula = phase === "profile";
  const liveCard: CardState = member?.card ?? { selfName: name || null, othersName: null, agreement: null, friends: 0 };
  return <div className={`${s.root} ${s.backed}`} data-mirror-phase={phase}>
    <SkyCanvas ref={sky} mode={phase === "sky" || demo ? "sky" : "self"} phase={skyPhase}
      center={demo ? { seed: DEMO_SKY.seed, halo: false } : nebula ? { seed: NEBULA_SPOT.seed, halo: false } : mySeed === null ? null : { seed: mySeed, halo: hiddenDone }}
      answered={phase === "quiz" || phase === "intro" || phase === "light" ? Math.max(0, mainDone - (phase === "quiz" ? backN : 0)) : SELF_MAIN_COUNT} friends={demo ? DEMO_SKY.friends : skyFriends}
      onTap={phase === "sky" && !overlay && !sheet ? tapGalaxy : undefined} dim={sheet} band={phase === "words" ? "words" : null}
      facets={phase === "sky" || nebula ? undefined : facets} drift={demo ? true : nebula ? "still" : undefined} centerN={nebula ? NEBULA_SPOT.n : undefined} nebulaOnly={nebula}
      coreGlow={phase === "hidden" ? hiddenCount / hidOrder.length : undefined} />
    {phase === "login" ? <LoginScreen next={appPath} /> : null}
    {phase === "profile" && member ? <SignupScreen session={member} onSaved={view => { apply(view); const p = phaseFor(view); setPhase(p === "intro" ? "light" : p); }} /> : null}
    {phase === "light" ? <FirstLight handle={handle} onDone={() => setPhase("intro")} /> : null}
    {phase === "intro" ? <IntroScreen kind="main" answered={mainDone} onStart={() => { setQi(firstOpen(mainOrder, answers) % mainOrder.length); setPhase("quiz"); }} /> : null}
    {phase === "fix" && member ? <IntroScreen kind="fix" count={staleIds(member).length} answered={0} onStart={() => { const ids = staleIds(member); setFixIds(ids); setQi(0); setPhase("refix"); }} /> : null}
    {(phase === "quiz" || phase === "hidden" || phase === "refix") && order[qi] ? <QuizScreen q={order[qi]} seed={seed} done={done} total={order.length} at={qi + 1} picked={answers[order[qi].id]} milestone={milestone} busy={ending}
      onPick={pick} canBack={qi > 0} onBack={back} /> : null}
    {phase === "words" ? <WordsScreen title="나를 잘 나타내는 말 3개를 골라 주세요" seed={seed} initial={member?.self.words} button="다음" busy={busy} onSubmit={w => void submitWords(w)} /> : null}
    {phase === "birth" ? <div className={s.skipArea} onClick={() => sky.current?.skip()} data-birth-skip /> : null}
    {phase === "name" ? <BirthName name={name} short={local.get(BORN_KEY) === "1"} onDone={afterName} /> : null}
    {phase === "offer" ? <HiddenOffer onYes={() => { setQi(Math.min(firstOpen(hidOrder, answers), hidOrder.length - 1)); setPhase("hidden"); }} onLater={() => setPhase("sky")} /> : null}
    {phase === "sky" && member?.profile ? <SkyScreen initial={[...member.profile.name][0] ?? "나"} name={name} guide={member.sky ? member.sky.guide : GUIDE_ZERO} covered={!!overlay} quiet={!!friendCard}
      onAccount={() => location.assign("/me")} onRecord={openRecord} onAsk={() => setSheet(true)} /> : null}
    {phase === "sky" && friendCard && !overlay ? <div className={s.friendCard} role="dialog" aria-label="친구 은하" onClick={closeFriendCard} data-friend-card>
      <span className={s.lab}>{friendCard.stageName}</span>
      {friendCard.agree !== null ? <b>싱크로율 {friendCard.agree}%</b> : null}
      {friendCard.line ? <p>{friendCard.line}</p> : null}
    </div> : null}
    {overlay === "record" ? <Layer label="기록" onClose={closeOverlay}><Record onShare={() => setSheet(true)} /></Layer> : null}
    {sheet && member?.profile ? <ShareSheet handle={handle} name={member.profile.name} seed={member.profile.galaxySeed} halo={hiddenDone} share={member.profile.share} state={liveCard}
      onSaved={share => setSession(v => v && v.account !== "guest" && v.profile ? { ...v, profile: { ...v.profile, share } } : v)} onClose={() => setSheet(false)} say={say}
      shot={(frame, w, h, o) => sky.current?.shot(frame, w, h, o) ?? null} /> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

"use client";
/**
 * 「남이 본 나」 v2 한 화면 앱(SPEC 「가입과 내 측정」 · REDESIGN-01 11장): 로그인(클릭랩 동의) → 가입 한 칸씩(이름 · 주소 · MBTI) → 첫 빛 → 85문항(답마다 저장 · ← · 이어서 하기 · 17마다 단계)
 * → 내 단어(글자 먼저, 은하는 위 20% 띠에 0.8초 뒤) → 은하 탄생과 이름 → 15문항 제안(한 번) → 하늘 → 한 번만 뜨는 아래 시트 「이제 친구에게 물어볼 차례예요」(11.7).
 * 하늘 캔버스(SkyCanvas — WebGL 장면 하나) 하나가 모든 화면 뒤에 있고, 화면 전환은 그 장면의 카메라로 만든다. 공유는 하늘의 「물어보기」 하나(보고서 안 공유 없음, 11.10).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MAIN_QUESTIONS } from "../../data/mirror/questions";
import { inAppBrowser } from "../../lib/account/inAppBrowser";
import { hiddenOrder, nameOf, selfOrder, selfScores, SELF_MAIN_COUNT, type Level } from "../../lib/mirror/measure";
import type { CardState } from "../../lib/mirror/card";
import { mirrorApi, toSelfAnswers, useHideSiteFooter, type Member, type SessionView } from "./client";
import { AskSheet, BirthName, FirstLight, HiddenOffer, IntroScreen, Layer, LoginScreen, MILESTONES, QuizScreen, SignupScreen, SkyScreen, takeRelogin, WordsScreen } from "./screens";
import type { SkyPhase } from "./sky/Sky";
import { SkyCanvas, type SkyCanvasHandle } from "./sky/SkyCanvas";
import type { SkyGalaxy } from "../../lib/mirror/render/scene";
import { Record } from "./record/Record";
import { SHARED_KEY, ShareSheet, STORY_HINT_KEY } from "./share/ShareSheet";
import s from "./mirror.module.css";

type Phase = "boot" | "login" | "profile" | "light" | "intro" | "quiz" | "words" | "birth" | "name" | "offer" | "hidden" | "fix" | "refix" | "sky";
type Overlay = "record" | null;
const BORN_KEY = "gyeol-mirror-born-v2", OFFER_KEY = "gyeol-mirror-offer-v2", ASK_SHEET_KEY = "gyeol-mirror-ask-sheet-v2";
/** 처음 공유한 뒤 하늘에 친구 별이 처음 생기면 한 번만(11.6, 3초). */
const STORY_HINT = "스토리에 올리면 더 많은 별이 와요";
/** 하늘 아래 안내 한 줄(5.4): 친구 답 17개 전까지만(서버 skyGuide와 같은 말). */
const GUIDE_ZERO = "많이 받을수록 더 정확해져요";
type Picked = { stageName: string; agree: number | null; line: string | null };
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
  /** 내 질문을 막 끝냄(단어를 보낸 이 방문) — 하늘에 닿으면 한 번만 아래 시트(11.7). */
  const finished = useRef(false), [askSheet, setAskSheet] = useState(false);
  /** 계정 「나만 아는 나」로 들어와 15개를 다 답해 둔 사람: 빈 문항이 아니라 처음부터 차례로 다시 답한다. */
  const [walk, setWalk] = useState(false);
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

  /** 빛 한 줄기: 누른 점에서 가운데로 모인다. 확실히(큰 점)는 굵고 밝게, 조금은 가늘게. 0.4초. */
  function beam(from: HTMLElement, strong: boolean, onHit: () => void) {
    const r = from.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2, [x1, y1] = sky.current?.core() ?? [innerWidth / 2, innerHeight * .3];
    const count = strong ? 6 : 3, dur = reduce ? 120 : 400;
    for (let k = 0; k < count; k++) {
      const el = document.createElement("span"); el.className = s.beam;
      const sz = (strong ? 3 : 2) * (1 - k * .12);
      el.style.width = el.style.height = `${sz}px`; el.style.margin = `${-sz / 2}px 0 0 ${-sz / 2}px`; el.style.background = `rgba(255,255,255,${strong ? .95 : .7})`;
      document.body.appendChild(el);
      const a = el.animate([{ transform: `translate(${x0}px,${y0}px)`, opacity: 0 }, { transform: `translate(${(x0 + x1) / 2}px,${(y0 + y1) / 2}px)`, opacity: 1, offset: .4 }, { transform: `translate(${x1}px,${y1}px)`, opacity: .9 }],
        { duration: dur, delay: k * 22, easing: "cubic-bezier(.5,0,.75,.3)", fill: "forwards" });
      a.onfinish = () => { el.remove(); if (k === 0) onHit(); };
    }
  }

  async function pick(level: Level, el: HTMLElement) {
    if (busy || !member) return;
    const q = order[qi], prev = answers[q.id], before = done;
    const next = { ...answers, [q.id]: level };
    const after = order.filter(x => next[x.id] !== undefined).length;
    setBusy(true); setAnswers(next);
    try { navigator.vibrate?.(8); } catch { /* 진동 없는 기기 */ }
    const strong = level === 0 || level === 3;
    beam(el, strong, () => {
      sky.current?.pulse(strong);
      if (!hiddenMode && !fixMode && after > before && MILESTONES[after]) { setMilestone(MILESTONES[after]); clearTimeout(mileTimer.current); mileTimer.current = window.setTimeout(() => setMilestone(null), 1800); }
    });
    const [saved] = await Promise.all([mirrorApi("answer", { method: "POST", body: { questionId: q.id, version: q.version, level } }), new Promise(r => setTimeout(r, reduce ? 60 : 380))]);
    if (!saved.ok) {
      setAnswers(a => { const b = { ...a }; if (prev === undefined) delete b[q.id]; else b[q.id] = prev; return b; });
      say(saved.data.error ?? "저장하지 못했어요. 다시 눌러 주세요."); setBusy(false); return;
    }
    const open = walk && hiddenMode ? qi + 1 : firstOpen(order, next);
    if (open >= order.length) {
      if (hiddenMode) { setBusy(false); setWalk(false); setPhase("sky"); return; }
      // 바뀐 질문을 다 답하면 하늘로(수치 · 일치율을 새로 받아 온다).
      if (fixMode) { const r = await mirrorApi<SessionView>("session"); setBusy(false); if (r.ok) apply(r.data); setPhase("sky"); return; }
      await finishMain(); return;
    }
    setQi(open); setBusy(false);
  }
  function back() {
    if (busy || qi === 0) return;
    sky.current?.unpulse(); setQi(i => Math.max(0, i - 1));
  }
  async function finishMain() {
    const r = await mirrorApi<SessionView>("complete", { method: "POST", body: {} });
    setBusy(false);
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
    // 끝낸 뒤 흐름(11.7): 85 → 탄생 → 15문항 제안 → 하늘 → 한 번만 뜨는 아래 시트.
    if (finished.current && local.get(ASK_SHEET_KEY) !== "1") { local.set(ASK_SHEET_KEY, "1"); window.setTimeout(() => setAskSheet(true), reduce ? 0 : 1800); }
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
    : phase === "light" || phase === "intro" ? "light" : phase === "quiz" ? "build" : phase === "fix" || phase === "refix" ? "home" : phase === "words" || phase === "birth" ? "birth" : "home";
  const handle = member?.profile?.handle ?? "";
  const liveCard: CardState = member?.card ?? { selfName: name || null, othersName: null, agreement: null, friends: 0 };
  return <div className={s.root} data-mirror-phase={phase}>
    <SkyCanvas ref={sky} mode={phase === "sky" ? "sky" : "self"} phase={skyPhase} center={mySeed === null ? null : { seed: mySeed, halo: hiddenDone }}
      answered={phase === "quiz" || phase === "intro" ? mainDone : SELF_MAIN_COUNT} friends={skyFriends} onTap={phase === "sky" && !overlay && !sheet && !askSheet ? tapGalaxy : undefined} dim={sheet}
      band={phase === "words" ? "words" : null} />
    {phase === "login" ? <LoginScreen next={appPath} /> : null}
    {phase === "profile" && member ? <SignupScreen session={member} onSaved={view => { apply(view); const p = phaseFor(view); setPhase(p === "intro" ? "light" : p); }} /> : null}
    {phase === "light" ? <FirstLight handle={handle} onDone={() => setPhase("intro")} /> : null}
    {phase === "intro" ? <IntroScreen kind="main" answered={mainDone} onStart={() => { setQi(firstOpen(mainOrder, answers) % mainOrder.length); setPhase("quiz"); }} /> : null}
    {phase === "fix" && member ? <IntroScreen kind="fix" count={staleIds(member).length} answered={0} onStart={() => { const ids = staleIds(member); setFixIds(ids); setQi(0); setPhase("refix"); }} /> : null}
    {(phase === "quiz" || phase === "hidden" || phase === "refix") && order[qi] ? <QuizScreen q={order[qi]} seed={seed} done={done} total={order.length} at={qi + 1} picked={answers[order[qi].id]} milestone={milestone} busy={busy}
      onPick={pick} canBack={qi > 0} onBack={back} /> : null}
    {phase === "words" ? <WordsScreen title="나를 잘 나타내는 말 3개를 골라 주세요" seed={seed} initial={member?.self.words} button="다음" busy={busy} onSubmit={w => void submitWords(w)} /> : null}
    {phase === "birth" ? <div className={s.skipArea} onClick={() => sky.current?.skip()} data-birth-skip /> : null}
    {phase === "name" ? <BirthName name={name} short={local.get(BORN_KEY) === "1"} onDone={afterName} /> : null}
    {phase === "offer" ? <HiddenOffer onYes={() => { setQi(Math.min(firstOpen(hidOrder, answers), hidOrder.length - 1)); setPhase("hidden"); }} onLater={() => setPhase("sky")} /> : null}
    {phase === "sky" && member?.profile ? <SkyScreen initial={[...member.profile.name][0] ?? "나"} name={name} guide={member.sky ? member.sky.guide : GUIDE_ZERO} covered={!!overlay} quiet={!!friendCard}
      onAccount={() => location.assign("/me")} onRecord={openRecord} onAsk={() => setSheet(true)} /> : null}
    {phase === "sky" && askSheet && !sheet ? <AskSheet onAsk={() => { setAskSheet(false); setSheet(true); }} onLater={() => setAskSheet(false)} /> : null}
    {phase === "sky" && friendCard && !overlay ? <div className={s.friendCard} role="dialog" aria-label="친구 은하" onClick={closeFriendCard} data-friend-card>
      <span className={s.lab}>{friendCard.stageName}</span>
      {friendCard.agree !== null ? <b>싱크로율 {friendCard.agree}%</b> : null}
      {friendCard.line ? <p>{friendCard.line}</p> : null}
    </div> : null}
    {overlay === "record" ? <Layer label="기록" onClose={closeOverlay}><Record /></Layer> : null}
    {sheet && member?.profile ? <ShareSheet handle={handle} name={member.profile.name} seed={member.profile.galaxySeed} halo={hiddenDone} share={member.profile.share} state={liveCard}
      onSaved={share => setSession(v => v && v.account !== "guest" && v.profile ? { ...v, profile: { ...v.profile, share } } : v)} onClose={() => setSheet(false)} say={say}
      shot={(frame, w, h, o) => sky.current?.shot(frame, w, h, o) ?? null} /> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

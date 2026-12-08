"use client";
/**
 * 「남이 본 나」 v2 한 화면 앱(SPEC 「가입과 내 측정」 · REDESIGN-01 11장): 로그인(클릭랩 동의) → 가입 한 칸씩(이름 · 주소 · MBTI) → 첫 빛 → 85문항(답마다 저장 · ← · 이어서 하기 · 17마다 단계)
 * → 내 단어(글자 먼저, 은하는 위 20% 띠에 0.8초 뒤) → 은하 탄생과 이름 → 15문항 제안(한 번) → 하늘 → 한 번만 뜨는 아래 시트 「이제 친구에게 물어볼 차례예요」(11.7).
 * 하늘 캔버스(SkyCanvas — WebGL 장면 하나) 하나가 모든 화면 뒤에 있고, 화면 전환은 그 장면의 카메라로 만든다. 공유는 하늘의 「물어보기」 하나(보고서 안 공유 없음, 11.10).
 * R9 24.1(질문 먼저 · 로그인은 공유할 때): 로그인하지 않은 사람은 예시 기록 → 「나도 해 보기」 → (동의 고지 · 7일 줄) 85문항 → 탄생 → 15문항 제안 → 로그인 전 기록.
 *  답은 로그인 없이 서버에 임시로(guest-*, 익명 표시 = 기기 해시, 7일). 공유 · 물어보기 · 기록 링크 · 계정은 로그인 안내(LoginAsk)로 이어지고, 「로그인하기」 = 지금 로그인 · 가입 흐름
 *  (인앱이면 기본 브라우저로 넘기는 관문 — 넘김이 답을 옮긴다). 로그인 · 가입이 끝나면 그 답을 계정에 붙이고(guest-claim) 바로 공유 시트, 닫으면 하늘. 로그인한 사람은 지금 흐름 그대로.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FACETS, MAIN_QUESTIONS, QUESTIONS } from "../../data/mirror/questions";
import { hiddenOrder, nameOf, pickOf, selfOrder, selfScores, SELF_MAIN_COUNT, type Level } from "../../lib/mirror/measure";
import { answerPalette, toneWeights } from "../../lib/mirror/growth";
import type { CardState } from "../../lib/mirror/card";
import { copyText, mirrorApi, toSelfAnswers, useHideSiteFooter, useKeyboardFocus, type GuestView, type Member, type SessionView } from "./client";
import { BirthName, FirstLight, GuestStartNote, HIDDEN_OPENED, HiddenOffer, IntroScreen, Layer, LoginAsk, LoginScreen, QuizScreen, ReturnScreen, SignupScreen, SkyScreen, takeRelogin, WordsScreen } from "./screens";
import type { SkyPhase } from "./sky/Sky";
import { SkyCanvas, type SkyCanvasHandle } from "./sky/SkyCanvas";
import type { SkyGalaxy } from "../../lib/mirror/render/scene";
import { ExampleRecord, GuestLoginCard, Record, ShareGlyph } from "./record/Record";
import { BrowserGate, handoffNext, inAppGate } from "./BrowserGate";
import { funnel } from "../../lib/analytics/funnel";
import { countFirstShare, SHARED_KEY, ShareSheet, STORY_HINT_KEY } from "./share/ShareSheet";
import s from "./mirror.module.css";
import { webEvent } from "../../lib/analytics/web";
import { safeReturnPath } from "../../lib/mirror/returnPath";

type Phase = "boot" | "example" | "gate" | "login" | "profile" | "light" | "intro" | "quiz" | "words" | "birth" | "name" | "offer" | "hidden" | "fix" | "refix" | "return" | "sky";
type Overlay = "record" | null;
const BORN_KEY = "gyeol-mirror-born-v2", OFFER_KEY = "gyeol-mirror-offer-v2";
/** 처음 공유한 뒤 하늘에 친구 별이 처음 생기면 한 번만(11.6, 3초). */
const STORY_HINT = "스토리에 올리면 더 많은 별이 와요";
/** 하늘 아래 안내 한 줄(5.4): 친구 답 17개 전까지만(서버 skyGuide와 같은 말). */
const GUIDE_ZERO = "많이 받을수록 더 정확해져요";
type Picked = { stageName: string; agree: number | null; line: string | null };
/** 진동(19.3): 지원하는 폰에서만(navigator.vibrate) — 알갱이가 닿는 순간 12ms · 큰 순간 [12, 40, 18]. 소리는 없다. */
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* 없음 */ } };
/** 사다리 큰 순간(19.3): 17 성운 · 34 첫 별 · 51 별 무리 · 68 은하 — 글자는 없다(덕짱 12-03), 진동만. */
const BIG = new Set([17, 34, 51, 68]);
const FACET_INDEX = new Map<string, number>(FACETS.map((f, i) => [f.id, i]));
/** 면 하나의 문항(18.1 면 완료 불꽃 — 그 면 문항을 이번 답으로 다 답하면). */
const FACET_QS = FACETS.map(f => QUESTIONS.filter(q => q.facet === f.id).map(q => q.id));
const local = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 저장소 없음 */ } } };
/** 측정 하고 돌아오기(21.14): 돌아갈 곳은 이 탭에만(sessionStorage) — 로그인(카카오 · Google)으로 다른 곳에 다녀와도 남는다. */
const RETURN_KEY = "gyeol-mirror-return";
const tab = { get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string | null) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch { /* 저장소 없음 */ } } };
/**
 * 로그인 전 답 붙이기 표시(R9 24.3): 로그인 안내에서 「로그인하기」를 누른 이 기기에만 1시간 — 로그인(카카오 앱 왕복 · 새 탭) · 가입을 지나도 남는다.
 * 이 표시가 있을 때만 로그인 뒤 guest-claim을 부른다(같은 기기를 쓰는 다른 사람의 로그인 전 답이 우연히 붙지 않게).
 */
const CLAIM_KEY = "gyeol-mirror-claim", CLAIM_MS = 3_600_000;
const claimMark = { set: () => local.set(CLAIM_KEY, String(Date.now())), take: () => { const at = Number(local.get(CLAIM_KEY)); return at > 0 && Date.now() - at < CLAIM_MS; }, clear: () => { try { localStorage.removeItem(CLAIM_KEY); } catch { /* 없음 */ } } };
/** 질문 단계 수(24.4): 로그인 전 85문항의 1 · 17 · 51 · 85번째 답. */
const Q_STEPS = new Map<number, "m_q_first" | "m_q_seventeen" | "m_q_fiftyone" | "m_q_all">([[1, "m_q_first"], [17, "m_q_seventeen"], [51, "m_q_fiftyone"], [85, "m_q_all"]]);

function phaseFor(view: SessionView): Phase {
  // 로그인 전(R9 24.1): 시작 전이면 예시 기록, 시작했으면 이어서(85 → 단어 → 하늘). 7일이 지난 답은 서버가 주지 않는다.
  if (view.account === "guest") { const g = view.guest; return !g ? "example" : !g.mainCompletedAt ? "intro" : g.words ? "sky" : "words"; }
  if (!view.profile || view.account === "needs_consent") return "profile";
  if (!view.self.mainCompletedAt) return "intro";
  if (!view.self.words) return "words";
  // 문항 버전이 바뀌어 지금 버전 답이 없는 85문항이 있으면 그것만 다시 묻는다(감사 F3).
  return staleIds(view).length ? "fix" : "sky";
}
const staleIds = (view: SessionView): string[] => view.account === "guest" || !view.self.mainCompletedAt ? [] : MAIN_QUESTIONS.filter(q => view.self.answers[q.id] === undefined).map(q => q.id);

export default function MirrorApp({ appPath = "/" }: { appPath?: "/" | "/start" }) {
  const [session, setSession] = useState<SessionView | null>(null), [phase, setPhase] = useState<Phase>("boot");
  const [answers, setAnswers] = useState<Record<string, Level>>({}), [qi, setQi] = useState(0), [moving, setMoving] = useState(false), [busy, setBusy] = useState(false);
  const [milestone, setMilestone] = useState<string | null>(null), [overlay, setOverlay] = useState<Overlay>(null), [toast, setToast] = useState<string | null>(null);
  const [friendCard, setFriendCard] = useState<Picked | null>(null), seenSent = useRef(false), [fixIds, setFixIds] = useState<string[]>([]), [sheet, setSheet] = useState(false);
  /** 내 질문을 막 끝냄(단어를 보낸 이 방문) — 하늘에 닿으면 결과지(혼자 단계)를 바로 연다(REDESIGN-01 13.4, 11.7 아래 시트 대신). */
  const finished = useRef(false);
  /** 계정 「나만 아는 나」로 들어와 15개를 다 답해 둔 사람: 빈 문항이 아니라 처음부터 차례로 다시 답한다(walkAt = 그 걸음의 현재 자리). */
  const [walk, setWalk] = useState(false), [walkAt, setWalkAt] = useState(0);
  /** 마지막 답을 보낸 뒤 저장을 기다리는 중 · 85문항 첫 문항 직전 빅뱅(19.3, 문항을 잠깐 감춘다). */
  const [ending, setEnding] = useState(false), [banging, setBanging] = useState(false);
  /** 답 저장 줄(차례대로): 입력은 막지 않고 저장만 뒤에서 하나씩 — 실패하면 그 답을 되돌리고 그 문항으로 돌아간다. */
  const saving = useRef<Promise<boolean>>(Promise.resolve(true)), nextTimer = useRef(0);
  const sky = useRef<SkyCanvasHandle>(null), toastTimer = useRef(0), mileTimer = useRef(0);
  const reduce = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  useHideSiteFooter(); useKeyboardFocus();

  const say = useCallback((m: string, ms = 2600) => { setToast(m); clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(null), ms); }, []);
  // 기록 링크(R8 23.1 · R9 24.7): 서버가 링크를 한 번 만들고(기록을 처음 열 때 미리 · 그 뒤 같은 링크) 기록 오른쪽 위 공유 = 시스템 공유(카톡 · 인스타 DM)로, 없으면 링크 복사 + 짧은 토스트.
  //  받은 링크는 이 화면에 남겨 둔다 — 두 번째부터는 기다림 없이 바로 공유 창(누른 순간이 지나 공유가 막힌 브라우저도 다시 누르면 열린다).
  //  첫 누름 + 공유 창 없음: 사파리는 누른 순간 안에서만 클립보드 쓰기를 받는다 → 링크를 기다리기 전에 쓰기를 시작하고 값은 약속으로 넘긴다(ClipboardItem).
  const recordLink = useRef<string | null>(null);
  const shareRecord = useCallback(async () => {
    const cached = recordLink.current, canShare = typeof navigator.share === "function";
    const name = session && session.account !== "guest" ? session.profile?.name : null;
    const link = cached ? Promise.resolve(cached) : mirrorApi<{ path: string }>("record-link", { method: "POST" }).then(x => {
      if (!x.ok) throw new Error(x.data.error ?? "링크를 만들지 못했어요. 다시 눌러 주세요.");
      return (recordLink.current = new URL(x.data.path, location.origin).toString());
    });
    const early = !cached && !canShare && window.isSecureContext && typeof ClipboardItem === "function" && navigator.clipboard?.write
      ? navigator.clipboard.write([new ClipboardItem({ "text/plain": link.then(u => new Blob([u], { type: "text/plain" })) })]).then(() => true, () => false)
      : null;
    let url: string;
    try { url = await link; } catch (e) { say((e as Error).message); return; }
    if (canShare) {
      try { await navigator.share({ title: name ? `${name}의 결 리포트` : "결 리포트", url }); countFirstShare(); return; }
      catch (e) {
        const n = (e as Error)?.name;
        if (n === "AbortError") return;
        if (!cached && n === "NotAllowedError") { say("기록 링크를 만들었어요. 한 번 더 누르면 보내요."); return; }
      }
    }
    const copied = (early && await early) || await copyText(url);
    if (copied) countFirstShare();
    say(copied ? "기록 링크를 복사했어요" : "복사하지 못했어요. 다시 눌러 주세요.");
  }, [say, session]);
  /** 기록을 열 때 링크를 미리 받아 둔다(R9 24.7 — 23.1 「처음 누를 때 만든다」를 바꿈): 아이폰 첫 누름에도 기다림 없이 바로 공유 창. 실패하면 누를 때 다시 받는다. */
  const prefetchRecordLink = useCallback(() => {
    if (recordLink.current) return;
    void mirrorApi<{ path: string }>("record-link", { method: "POST" }).then(x => { if (x.ok && !recordLink.current) recordLink.current = new URL(x.data.path, location.origin).toString(); });
  }, []);
  const apply = useCallback((view: SessionView) => { setSession(view); if (view.account !== "guest") setAnswers(view.self.answers); else setAnswers(view.guest?.answers ?? {}); }, []);
  /** 인앱(R9 24.1): 로그인할 때만 기본 브라우저로 넘기는 관문을 띄운다. */
  const [inApp] = useState(() => inAppGate());
  /** 로그인 안내 시트 · 관문에서 「돌아가기」로 돌아갈 화면. */
  const [ask, setAsk] = useState(false), gateBack = useRef<Phase>("example");
  /** 로그인 전 답을 계정에 붙인다(guest-claim). 붙였으면 claimed = true. 실패해도 지금 흐름은 그대로(답은 7일 동안 남는다). */
  const claim = useCallback(async (): Promise<(SessionView & { claimed?: boolean }) | null> => {
    claimMark.clear();
    const r = await mirrorApi<SessionView & { claimed?: boolean }>("guest-claim", { method: "POST", body: {} });
    if (!r.ok) { say(r.data.error ?? "로그인 전 답을 잇지 못했어요."); return null; }
    return r.data;
  }, [say]);
  // 주소 표시(?ask=1 물어보기 · ?test=hidden 15문항 · ?next= 돌아갈 곳)는 처음 그릴 때 한 번만 읽는다(개발 모드에서 effect가 두 번 돌아도 잃지 않게). ?h= 넘김은 입구 관문(BrowserGate)이 맡는다.
  //  측정 하고 돌아오기(21.14): 돌아갈 곳(사이트 안 경로만 — safeReturnPath)은 주소에 ?next=가 있으면 그것(이상하면 없음), 없으면 이 탭에 남겨 둔 것.
  const [boot] = useState(() => {
    const q = new URLSearchParams(location.search), given = q.has("next");
    // ?login=1(R9): 로그인 안내에서 「로그인하기」 → 인앱 넘김 뒤 기본 브라우저(로그인 화면부터 · 로그인 전 답을 붙인다).
    return { ask: q.get("ask") === "1", test: q.get("test"), login: q.get("login") === "1", given, back: safeReturnPath(given ? q.get("next") : tab.get(RETURN_KEY)) };
  });
  const [returnTo, setReturnTo] = useState(boot.back);
  /** 85를 끝낸 뒤 갈 곳: 돌아갈 곳이 있으면 「돌아가기」 화면, 아니면 하늘. */
  const home = (p: Phase): Phase => p === "sky" && returnTo ? "return" : p;

  useEffect(() => {
    document.documentElement.style.overflow = "hidden"; document.body.style.overflow = "hidden";
    takeRelogin(); // 넘김이 IP 조건에 걸린 표시(?handoff=login)는 먼저 주소에서 걷어 둔다 — 로그인 화면이 안내한다.
    const { ask, test } = boot;
    if (boot.given) tab.set(RETURN_KEY, boot.back);
    if (boot.login) claimMark.set();
    if (ask || test || boot.given || boot.login) history.replaceState(null, "", appPath);
    void mirrorApi<SessionView>("session").then(async r0 => {
      if (!r0.ok) { setPhase("login"); say(r0.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
      let r = r0, claimed = false;
      // 로그인한 사람이 인앱에 있으면(드묾) 지금처럼 기본 브라우저로(21.4). 로그인 전은 인앱 그대로(R9).
      if (inApp && r.data.account !== "guest") { apply(r.data); setPhase("gate"); return; }
      // 로그인 안내에서 로그인해 돌아옴(R9 24.3): 프로필이 있으면 지금 붙인다(없으면 가입을 마친 뒤 — SignupScreen onSaved).
      if (r.data.account === "member" && r.data.profile && claimMark.take()) { const c = await claim(); if (c) { r = { ok: true, data: c }; claimed = !!c.claimed; } }
      apply(r.data);
      if (r.data.account === "guest" && boot.login) { gateBack.current = phaseFor(r.data); setPhase("login"); return; }
      if (r.data.account === "guest" && phaseFor(r.data) === "example") funnel("m_example");
      setPhase(phaseFor(r.data) === "sky" && boot.back ? "return" : phaseFor(r.data));
      // 가입 · 로그인이 끝나 붙였으면 바로 공유 카드 안내(24.1 6) — 닫으면 하늘.
      if ((ask || claimed) && phaseFor(r.data) === "sky") setSheet(true);
      // 계정 「테스트 · 나만 아는 나(15문항)」: 85를 끝낸 사람만. 빈 문항부터, 다 답했으면 처음부터 다시.
      if (test === "hidden" && phaseFor(r.data) === "sky" && r.data.account !== "guest") {
        const ho = hiddenOrder(r.data.self.seed), open = ho.findIndex(x => r.data.account !== "guest" && r.data.self.answers[x.id] === undefined);
        setWalk(open < 0); setWalkAt(0); setQi(open < 0 ? 0 : open); setPhase("hidden");
      }
    });
    return () => { document.documentElement.style.overflow = ""; document.body.style.overflow = ""; };
  }, [apply, say, appPath, boot, inApp, claim]);

  const member = session && session.account !== "guest" ? session as Member : null;
  /** 로그인 전 측정(R9): 시작했으면 그 묶음(씨앗 · 은하 씨앗 · 답). */
  const guest: GuestView | null = session?.account === "guest" ? session.guest ?? null : null;
  const seed = member?.self.seed ?? guest?.seed ?? "guest";
  const hiddenMode = phase === "hidden", fixMode = phase === "refix";
  const mainOrder = useMemo(() => selfOrder(seed), [seed]), hidOrder = useMemo(() => hiddenOrder(seed), [seed]);
  const fixOrder = useMemo(() => mainOrder.filter(q => fixIds.includes(q.id)), [mainOrder, fixIds]);
  const order = hiddenMode ? hidOrder : fixMode ? fixOrder : mainOrder;
  const done = order.filter(q => answers[q.id] !== undefined).length;
  const mainDone = mainOrder.filter(q => answers[q.id] !== undefined).length;
  const hiddenDone = hidOrder.every(q => answers[q.id] !== undefined);
  const name = useMemo(() => nameOf(selfScores(toSelfAnswers(answers)), seed)?.text ?? "", [answers, seed]);
  const firstOpen = (list: typeof order, a: Record<string, Level>) => { const i = list.findIndex(q => a[q.id] === undefined); return i < 0 ? list.length : i; };
  /** 현재 자리(19.2): 아직 답하지 않은 첫 문항(다시 걷기면 그 걸음의 자리). 그보다 앞은 「뒤로 간 자리」 — 고르면 그 답만 바꾸고 머문다. */
  const front = walk && hiddenMode ? walkAt : firstOpen(order, answers);
  /** 내 은하의 색(19.3): 85문항 답의 면 색 × 세기 · 쪽 — 같은 답이면 같은 색. */
  const palette = useMemo(() => answerPalette(toneWeights(mainOrder.flatMap(q => answers[q.id] === undefined ? [] : [[q.id, answers[q.id]] as const]))), [mainOrder, answers]);

  /**
   * 답 한 번(9.2 · 19.2 · 19.3): 누른 보기에서 빛 알갱이가 날아가 가운데에 닿고(장면), 닿는 순간 짧은 진동. 저장은 뒤에서 차례대로(입력은 막지 않는다).
   * 현재 자리면 180ms 뒤 다음 문항(마지막이면 저장이 다 끝난 뒤 끝내기). 뒤로 간 자리면 그 답만 바꿔 저장하고 그 문항에 머문다(작은 빛 하나, 에너지는 그대로).
   * 저장이 실패하면 그 답만 되돌리고 그 문항으로 돌아간다.
   */
  function pick(level: Level, el: HTMLElement) {
    if (!(member || guest) || ending || banging) return;
    const q = order[qi], prev = answers[q.id], before = done, atFront = qi >= front;
    const next = { ...answers, [q.id]: level };
    const after = order.filter(x => next[x.id] !== undefined).length;
    setAnswers(a => ({ ...a, [q.id]: level }));
    const { side, strong } = pickOf(q, level), r = el.getBoundingClientRect();
    // 면 하나를 이번 답으로 다 끝냄(18.1): 그 면 색 불꽃 하나가 핵으로 날아가 흡수된다(0.6초, 남는 별 없음). 85문항만(15문항은 금빛 알갱이).
    const fi = FACET_INDEX.get(q.facet) ?? -1, faceDone = !hiddenMode && fi >= 0 && prev === undefined && FACET_QS[fi].every(id => next[id] !== undefined);
    const hit = sky.current?.emit(r.left + r.width / 2, r.top + r.height / 2, { strong, side, facet: fi >= 0 ? fi : null, gold: hiddenMode, spark: faceDone, small: !atFront }) ?? 0;
    const big = !hiddenMode && !fixMode && after > before && BIG.has(after);
    window.setTimeout(() => buzz(big ? [12, 40, 18] : 12), hit);
    // 15번째(9.3): 핵의 빛 고리(장면)와 함께 「나만 아는 나가 열렸어요」 — 처음 다 답했을 때만(다시 답하기는 이미 열려 있다).
    const hiddenOpened = hiddenMode && before < order.length && after === order.length;
    if (hiddenOpened) { clearTimeout(mileTimer.current); setMilestone(HIDDEN_OPENED); }
    // 로그인 전(R9): 같은 규칙의 guest-answer. 단계 수(24.4): 85문항 1 · 17 · 51 · 85번째 답.
    if (guest && !hiddenMode && !fixMode && after > before) { const step = Q_STEPS.get(after); if (step) funnel(step); }
    const saved = saving.current.then(() => mirrorApi(guest ? "guest-answer" : "answer", { method: "POST", body: { questionId: q.id, version: q.version, level } })).then(res => {
      if (res.ok) return true;
      setAnswers(a => { const b = { ...a }; if (prev === undefined) delete b[q.id]; else b[q.id] = prev; return b; });
      clearTimeout(nextTimer.current); setMoving(false); setEnding(false); setQi(order.findIndex(x => x.id === q.id));
      say(res.data.error ?? "저장하지 못했습니다. 다시 눌러 주세요."); return false;
    }, () => false);
    saving.current = saved;
    if (!atFront) return; // 뒤로 간 자리: 머문다 — 「다음」으로 앞으로 간다
    const open = walk && hiddenMode ? qi + 1 : firstOpen(order, next);
    if (walk && hiddenMode) setWalkAt(open);
    clearTimeout(nextTimer.current);
    if (open >= order.length) {
      // 마지막: 저장이 다 끝나면 — 15문항은 하늘로(15번째 고리는 장면이), 바뀐 질문은 새 값을 받아 하늘로, 85번째는 최종 섬광(1.4초)을 본 뒤 끝내기.
      setEnding(true);
      // 「열렸어요」는 동작 줄이기여도 1.4초 읽을 시간을 둔다(글자이지 움직임이 아니다).
      void Promise.all([saved, new Promise(res => setTimeout(res, hiddenOpened ? 1400 : reduce ? 0 : hiddenMode ? 1300 : fixMode ? 0 : 2000))]).then(async ([ok]) => {
        if (!ok) return;
        if (hiddenMode) { if (hiddenOpened) webEvent("mirror_done", { stage: "100" }); setMilestone(null); setEnding(false); setWalk(false); setPhase("sky"); return; }
        if (fixMode) { const v = await mirrorApi<SessionView>("session"); setEnding(false); if (v.ok) apply(v.data); setPhase(home("sky")); return; }
        await finishMain();
      });
      return;
    }
    // 넘어가는 0.18초 동안 「다음」을 숨긴다(방금 답한 문항이 현재 자리보다 앞이 되어 잠깐 보이지 않게 — 19.2).
    setMoving(true);
    nextTimer.current = window.setTimeout(() => { setQi(open); setMoving(false); }, 180);
  }
  /** 「이전」(19.2): 원하는 만큼 뒤로 — 에너지 · 모양은 그대로(빠지는 효과 없음). */
  function back() {
    if (ending || banging || qi === 0) return;
    clearTimeout(nextTimer.current); setMoving(false); setQi(i => Math.max(0, i - 1));
  }
  /** 「다음」(19.2): 뒤로 가 있는 동안만, 한 번에 한 문항씩. 현재 자리에 오면 숨는다. */
  function forward() {
    if (ending || qi >= front) return;
    clearTimeout(nextTimer.current); setMoving(false); setQi(i => Math.min(front, i + 1));
  }
  /** 85문항 시작(19.3): 처음 시작이면 첫 문항 직전 빅뱅(1.5초) — 그동안 문항을 감춘다. 이어서 하기는 바로. */
  function startMain() {
    setQi(firstOpen(mainOrder, answers) % mainOrder.length); setPhase("quiz");
    if (mainDone > 0) return;
    const ms = sky.current?.bang() ?? 0;
    if (ms > 0) { setBanging(true); window.setTimeout(() => setBanging(false), ms); }
  }
  async function finishMain() {
    const r = await mirrorApi<SessionView>(guest ? "guest-complete" : "complete", { method: "POST", body: {} });
    setBusy(false); setEnding(false);
    if (!r.ok) { say(r.data.error ?? "저장하지 못했습니다. 다시 시도해 주세요."); return; }
    webEvent("mirror_done", { stage: "85" });
    apply(r.data); setPhase("words");
  }
  async function submitWords(words: number[]) {
    if (busy) return; setBusy(true);
    const r = await mirrorApi<SessionView>(guest ? "guest-words" : "words", { method: "POST", body: { words } });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "저장하지 못했습니다. 다시 시도해 주세요."); return; }
    apply(r.data); finished.current = true;
    // 은하 탄생(가장 큰 의식 3~4초). 두 번째부터는 짧게, 누르면 건너뛴다.
    setPhase("birth");
    sky.current?.birth(local.get(BORN_KEY) === "1", () => setPhase("name"));
  }
  const afterName = useCallback(() => {
    const first = local.get(BORN_KEY) !== "1";
    local.set(BORN_KEY, "1");
    if (returnTo) { setPhase("return"); return; }
    if (first && !hiddenDone && local.get(OFFER_KEY) !== "1") { local.set(OFFER_KEY, "1"); setPhase("offer"); return; }
    setPhase("sky");
  }, [hiddenDone, returnTo]);
  /** 「돌아가기」: 남겨 둔 곳을 지우고 그 경로로. 「내 하늘 먼저 보기」: 지우고 하늘(돌아가기를 고르지 않은 것). */
  const leave = (go: boolean) => { tab.set(RETURN_KEY, null); setReturnTo(null); if (go && returnTo) location.assign(returnTo); else setPhase("sky"); };

  // 하늘: 내 은하는 가운데, 친구 은하는 무리로(render/layout.ts). 하늘을 열면 먼 곳에서 다가가고(1.6초), 마지막 방문 뒤 온 은하는 혜성처럼 날아온다(0.3초 간격 · 최대 5개).
  const friends = useMemo(() => member?.sky?.friends ?? [], [member?.sky]);
  const mySeed = member?.profile?.galaxySeed ?? guest?.galaxySeed ?? null, signedIn = !!member;
  const skyFriends = useMemo<SkyGalaxy[]>(() => friends.map(f => ({ key: f.key, seed: f.seed, stage: f.stage, group: f.group, agree: f.agree, answered: f.answered, palette: f.palette ?? null })), [friends]);
  useEffect(() => {
    if (phase !== "sky" || seenSent.current) return;
    seenSent.current = true;
    const arrived = friends.filter(f => f.arrived).map(f => f.key);
    sky.current?.open();
    window.setTimeout(() => sky.current?.arrive(arrived), 300);
    if (signedIn) void mirrorApi("sky-seen", { method: "POST", body: {} });
    // 끝낸 뒤 흐름(13.4): 85 → 탄생 → 15문항 제안 → 결과지(혼자 단계)가 바로 열린다 — 내 은하를 눌러 기록을 여는 것과 같은 연출. 닫으면 하늘.
    if (finished.current) { finished.current = false; window.setTimeout(() => { setFriendCard(null); setOverlay("record"); }, reduce ? 0 : 600); }
  }, [phase, friends, reduce, signedIn]);
  // 스토리 안내(11.6): 처음 공유한 때 친구가 0명이었고 지금 하늘에 친구 별이 생겼으면 한 번만(3초). 공유 때 이미 친구가 있었으면 띄우지 않고 끝.
  useEffect(() => {
    if (phase !== "sky" || !friends.length || local.get(STORY_HINT_KEY) === "1") return;
    const at = local.get(SHARED_KEY); if (at === null) return;
    local.set(STORY_HINT_KEY, "1");
    if (Number(at) !== 0) return;
    const t = window.setTimeout(() => say(STORY_HINT, 3000), 2600);
    return () => clearTimeout(t);
  }, [phase, friends.length, say]);
  // 기록(11.10): 맨 위 내 은하 띠는 뺐다 — 기록이 아래에서 올라와 하늘을 덮는다. 로그인한 사람은 기록 링크를 이때 미리 받아 둔다(24.7).
  const openRecord = useCallback(() => { setFriendCard(null); setOverlay("record"); }, []);
  const isMember = !!member;
  useEffect(() => { if (overlay === "record" && isMember) prefetchRecordLink(); }, [overlay, isMember, prefetchRecordLink]);
  // 로그인 전 기록(24.4 「기록」): 처음 열 때.
  useEffect(() => { if (overlay === "record" && guest) funnel("m_record"); }, [overlay, guest]);
  /** 로그인 안내(24.1 4): 공유 · 물어보기 · 기록 링크 · 계정 → 이 시트. 「로그인하기」 = 지금 로그인 흐름(인앱이면 관문). */
  const askLogin = useCallback(() => { funnel("m_login_ask"); setAsk(true); }, []);
  const goLogin = useCallback(() => {
    funnel("m_login_ask"); claimMark.set(); setAsk(false); setOverlay(null);
    gateBack.current = phase === "boot" || phase === "gate" || phase === "login" ? "example" : phase;
    setPhase(inApp ? "gate" : "login");
  }, [inApp, phase]);
  /** 「나도 해 보기」(24.1 2): 로그인 없이 바로 질문 시작 화면(동의 고지 · 7일 줄). */
  const tryIt = useCallback(async () => {
    if (busy) return; setBusy(true); funnel("m_try");
    const r = await mirrorApi<SessionView>("guest-start", { method: "POST", body: {} });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    apply(r.data); setPhase(phaseFor(r.data) === "example" ? "intro" : phaseFor(r.data));
  }, [busy, apply, say]);
  const closeOverlay = useCallback(() => setOverlay(null), []);
  const tapGalaxy = useCallback((key: string) => {
    if (key === "me") { openRecord(); return; }
    // 은하 탭: 카메라가 그 은하로 0.8초 이동하고, 정보 카드가 아래에서 올라온다(REDESIGN-01 1.8).
    const f = friends.find(x => x.key === key);
    sky.current?.focus(f ? key : null);
    setFriendCard(f ? { stageName: f.stageName, agree: f.agree, line: f.line } : null);
  }, [friends, openRecord]);
  const closeFriendCard = useCallback(() => { setFriendCard(null); sky.current?.focus(null); }, []);

  const skyPhase: SkyPhase = phase === "boot" || phase === "example" || phase === "gate" || phase === "login" || phase === "profile" ? "dark"
    : phase === "light" || phase === "intro" ? "light" : phase === "quiz" || phase === "hidden" || phase === "refix" ? "build" : phase === "fix" ? "home" : phase === "words" || phase === "birth" ? "birth" : "home";
  const handle = member?.profile?.handle ?? "";
  const hiddenCount = hidOrder.filter(q => answers[q.id] !== undefined).length;
  const liveCard: CardState = member?.card ?? { selfName: name || null, othersName: null, agreement: null, friends: 0 };
  /** 가입(프로필 저장) 뒤: 로그인 안내에서 왔으면 로그인 전 답을 붙이고(24.3), 붙였고 다 끝난 측정이면 바로 공유 시트(24.1 6). */
  const signed = async (view: SessionView) => {
    let v = view, claimed = false;
    if (v.account === "member" && v.profile && claimMark.take()) { const c = await claim(); if (c) { v = c; claimed = !!c.claimed; } }
    apply(v); const p = phaseFor(v);
    setPhase(p === "intro" ? "light" : home(p));
    if (claimed && p === "sky") setSheet(true);
  };
  return <div className={`${s.root} ${s.backed}`} data-mirror-phase={phase}>
    <SkyCanvas ref={sky} mode={phase === "sky" ? "sky" : "self"} phase={skyPhase} center={mySeed === null ? null : { seed: mySeed, halo: hiddenDone }}
      answered={phase === "quiz" || phase === "intro" || phase === "light" ? mainDone : SELF_MAIN_COUNT} palette={palette} friends={skyFriends}
      onTap={phase === "sky" && !overlay && !sheet ? tapGalaxy : undefined} onMiss={friendCard ? closeFriendCard : undefined} dim={sheet} band={phase === "words" ? "words" : null}
      coreGlow={phase === "hidden" ? hiddenCount / hidOrder.length : undefined} />
    {phase === "example" ? <ExampleRecord busy={busy} onTry={() => void tryIt()} onLogin={goLogin} /> : null}
    {/* 관문(R9): 로그인 안내에서 → 넘긴 뒤 기본 브라우저에서 로그인 화면부터(?login=1). 로그인한 사람(드묾) → 지금처럼(돌아갈 곳 ?next= 그대로). */}
    {phase === "gate" && inApp ? <BrowserGate {...inApp} next={member ? handoffNext(appPath, boot.back ? `?next=${encodeURIComponent(boot.back)}` : "") : `${appPath}?login=1`} onBack={member ? undefined : () => setPhase(gateBack.current)} /> : null}
    {phase === "login" ? <LoginScreen next={appPath} extra={session?.account === "guest" ? <button className={s.link} type="button" onClick={() => setPhase(gateBack.current)} data-login-back>돌아가기</button> : undefined} /> : null}
    {phase === "profile" && member ? <SignupScreen session={member} onSaved={view => void signed(view)} /> : null}
    {phase === "light" ? <FirstLight handle={handle} onDone={() => setPhase("intro")} /> : null}
    {phase === "intro" ? <IntroScreen kind="main" answered={mainDone} onStart={startMain} note={guest ? <GuestStartNote /> : undefined} /> : null}
    {phase === "fix" && member ? <IntroScreen kind="fix" count={staleIds(member).length} answered={0} onStart={() => { const ids = staleIds(member); setFixIds(ids); setQi(0); setPhase("refix"); }} /> : null}
    {(phase === "quiz" || phase === "hidden" || phase === "refix") && order[qi] && !banging ? <QuizScreen q={order[qi]} seed={seed} done={walk && hiddenMode ? walkAt : done} total={order.length} label={phase === "quiz" ? "답 " : ""} picked={answers[order[qi].id]} milestone={milestone} busy={ending}
      onPick={pick} canBack={qi > 0} onBack={back} canNext={qi < front && !ending && !moving} onNext={forward} /> : null}
    {phase === "words" ? <WordsScreen title="나를 잘 나타내는 말 3개를 골라 주세요" seed={seed} initial={member?.self.words} button="다음" busy={busy} onSubmit={w => void submitWords(w)} /> : null}
    {phase === "birth" ? <div className={s.skipArea} onClick={() => sky.current?.skip()} data-birth-skip /> : null}
    {phase === "name" ? <BirthName name={name} short={local.get(BORN_KEY) === "1"} onDone={afterName} /> : null}
    {phase === "return" ? <ReturnScreen onGo={() => leave(true)} onStay={() => leave(false)} /> : null}
    {phase === "offer" ? <HiddenOffer onYes={() => { setQi(Math.min(firstOpen(hidOrder, answers), hidOrder.length - 1)); setPhase("hidden"); }} onLater={() => setPhase("sky")} /> : null}
    {phase === "sky" && member?.profile ? <SkyScreen initial={[...member.profile.name][0] ?? "나"} name={name} guide={member.sky ? member.sky.guide : GUIDE_ZERO} covered={!!overlay} quiet={!!friendCard}
      onAccount={() => location.assign("/me")} onRecord={openRecord} onAsk={() => setSheet(true)} /> : null}
    {phase === "sky" && guest ? <SkyScreen initial="나" name={name} guide={GUIDE_ZERO} covered={!!overlay || ask} onAccount={askLogin} onRecord={openRecord} onAsk={askLogin} /> : null}
    {phase === "sky" && friendCard && !overlay ? <div className={s.friendCard} role="dialog" aria-label="친구 은하" onClick={closeFriendCard} data-friend-card>
      {/* 닫기(19.6): ✕ · 카드 · 하늘의 바깥(은하가 아닌 곳)을 탭해도 닫힌다(SkyCanvas onMiss). */}
      <button className={s.cardX} type="button" aria-label="닫기" onClick={e => { e.stopPropagation(); closeFriendCard(); }} data-friend-card-close>✕</button>
      <span className={s.lab}>{friendCard.stageName}</span>
      {friendCard.agree !== null ? <b>싱크로율 {friendCard.agree}%</b> : null}
      {friendCard.line ? <p>{friendCard.line}</p> : null}
    </div> : null}
    {/* R8 23.1: 기록 오른쪽 위 공유 = 기록 링크(시스템 공유 · 없으면 복사). 「내 하늘」 카드 시트는 「물어보기」 · 결과지 「공유하기」 쪽 그대로. */}
    {overlay === "record" && !guest ? <Layer label="기록" onClose={closeOverlay} action={<button className={`${s.headAction} ${s.press}`} type="button" onClick={() => void shareRecord()} aria-label="기록 링크 공유" data-record-share><ShareGlyph /></button>}>
      <Record onShare={() => setSheet(true)} />
    </Layer> : null}
    {/* 로그인 전 기록(R9 24.1 3 · 4): 같은 결과지 + 맨 위 로그인 안내. 오른쪽 위 공유 · 결과지 「공유하기」는 로그인 안내 시트로. */}
    {overlay === "record" && guest ? <Layer label="기록" onClose={closeOverlay} action={<button className={`${s.headAction} ${s.press}`} type="button" onClick={askLogin} aria-label="기록 링크 공유" data-record-share><ShareGlyph /></button>}>
      <Record source="guest-record" onShare={askLogin} lead={<GuestLoginCard onLogin={goLogin} />} />
    </Layer> : null}
    {ask ? <LoginAsk onLogin={goLogin} onClose={() => setAsk(false)} /> : null}
    {sheet && member?.profile ? <ShareSheet handle={handle} name={member.profile.name} seed={member.profile.galaxySeed} halo={hiddenDone} share={member.profile.share} state={liveCard}
      onSaved={share => setSession(v => v && v.account !== "guest" && v.profile ? { ...v, profile: { ...v.profile, share } } : v)} onClose={() => setSheet(false)} say={say}
      shot={(frame, w, h, o) => sky.current?.shot(frame, w, h, o) ?? null} /> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

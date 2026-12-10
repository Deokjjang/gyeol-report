"use client";
/**
 * /mind 한 화면 앱(MAIN-01 §3 · §12 — ANSWER ME!): 소개 → 필수 60(성향 12 × 5문항, 한 화면에 한 성향) → 단어 3개
 *  → 「다음은 ○○ 부분이에요. 진행할까요?」로 나머지를 하나씩(유머 · 맞춤 25 → 나만 아는 나 15, 「나중에」면 건너뜀) → 끝.
 * 끝: 로그인 안 했으면 로그인(인앱이면 기본 브라우저로 넘기는 관문 — 넘김이 답을 옮긴다) → 로그인 전 답을 계정에 붙이고(guest-claim) 공유 카드. 로그인 상태면 바로 공유 카드.
 * 끝낸 뒤 첫 화면(홈) = 기록(결과지). 아직 안 한 부분은 기록 위 한 줄로 이어서 한다. 은하 · 하늘 그림은 없다(덕짱 §12).
 * 답은 누를 때마다 저장(guest-* · answer — 로그인 전 답은 익명 표시 · 7일, R9 24.3). 필수 60은 끝내면 고정, 나머지 25는 그 부분을 다 답하면 고정(서버 selfAnswerLocked).
 * 5문항 화면에서는 광고 안내 카드를 잠시 숨긴다(holdMetaCard — 소개 · 홈에서는 보인다).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CORE_FACETS, CORE_QUESTIONS, EXTRA_FACETS, EXTRA_QUESTIONS, FACETS, HIDDEN_FACETS, QUESTION_BY_ID, questionsOf, type FacetId, type Question } from "../../data/mirror/questions";
import { ATTACHMENT_LABEL, attachment, mapTypeLabel, nameOf, selfScores, type Level } from "../../lib/mirror/measure";
import { seededShuffle } from "../../lib/mirror/hash";
import { tapeLabel, type CardState } from "../../lib/mirror/card";
import { holdMetaCard } from "../../lib/analytics/metaConsent";
import { copyText, mirrorApi, toSelfAnswers, useHideSiteFooter, useKeyboardFocus, type GuestView, type Member, type SessionView } from "./client";
import { FacetPage, GuestStartNote, IntroScreen, LoginAsk, LoginScreen, MindIntro, MoreOffer, MORE_PART, ReturnScreen, SignupScreen, takeRelogin, WordsScreen, type MorePart, type TraitCell } from "./screens";
import { Wordmark } from "./Wordmark";
import { GuestLoginCard, Record, ShareGlyph } from "./record/Record";
import { BrowserGate, handoffNext, inAppGate } from "./BrowserGate";
import { funnel } from "../../lib/analytics/funnel";
import { countFirstShare, ShareSheet } from "./share/ShareSheet";
import s from "./mirror.module.css";
import { webEvent } from "../../lib/analytics/web";
import { safeReturnPath } from "../../lib/mirror/returnPath";

type Phase = "boot" | "gate" | "login" | "profile" | "intro" | "quiz" | "words" | "more" | "fix" | "return" | "home";
/** 질문 묶음: 필수 12면 · 유머 · 맞춤 5면 · 나만 아는 나 3면 · 바뀐 질문(감사 F3). */
type Part = "core" | MorePart | "fix";
type Page = { facet: FacetId; qs: Question[] };
const PART_FACETS: Readonly<Record<Exclude<Part, "fix">, readonly FacetId[]>> = { core: CORE_FACETS, extra: EXTRA_FACETS, hidden: HIDDEN_FACETS };
/** 진동(19.3): 지원하는 폰에서만 — 답 12ms · 도장 [14, 40, 20]. 소리는 없다. */
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* 없음 */ } };
const STAMP_MS = 700, NEXT_MS = 180;
/** 질문 단계 수(MAIN-01 §11 · SQL 20261210120000): 로그인 전 필수 1 · 30번째 답, 60 = 필수 완료(끝내기 성공), 85 = 유머 · 맞춤까지(나머지 25 끝). */
const Q_STEPS = new Map<number, "m_q_first" | "m_q_half">([[1, "m_q_first"], [30, "m_q_half"]]);
/** 한 화면 = 한 성향의 5문항(문항 순서는 사람마다 고정 — 씨앗). */
const pagesOf = (facets: readonly FacetId[], seed: string): Page[] => facets.map(f => ({ facet: f, qs: seededShuffle(questionsOf(f), `${seed}:page:${f}`) }));
const answeredAll = (qs: readonly Question[], a: Readonly<Record<string, Level>>) => qs.every(q => a[q.id] !== undefined);
const countOf = (qs: readonly Question[], a: Readonly<Record<string, Level>>) => qs.filter(q => a[q.id] !== undefined).length;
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

function phaseFor(view: SessionView): Phase {
  // 로그인 전(R9 24.1 → MAIN-02): 시작 전이면 소개, 시작했으면 이어서(필수 60 → 단어 → 홈). 7일이 지난 답은 서버가 주지 않는다.
  if (view.account === "guest") { const g = view.guest; return !g || !g.mainCompletedAt ? "intro" : g.words ? "home" : "words"; }
  if (!view.profile || view.account === "needs_consent") return "profile";
  if (!view.self.mainCompletedAt) return "intro";
  if (!view.self.words) return "words";
  // 문항 버전이 바뀌어 지금 버전 답이 없는 필수 문항이 있으면 그것만 다시 묻는다(감사 F3).
  return staleIds(view).length ? "fix" : "home";
}
const staleIds = (view: SessionView): string[] => view.account === "guest" || !view.self.mainCompletedAt ? [] : CORE_QUESTIONS.filter(q => view.self.answers[q.id] === undefined).map(q => q.id);

export default function MirrorApp({ appPath = "/mind" }: { appPath?: "/mind" }) {
  const [session, setSession] = useState<SessionView | null>(null), [phase, setPhase] = useState<Phase>("boot");
  const [answers, setAnswers] = useState<Record<string, Level>>({}), [busy, setBusy] = useState(false), [toast, setToast] = useState<string | null>(null);
  const [part, setPart] = useState<Part>("core"), [pi, setPi] = useState(0), [stamp, setStamp] = useState<FacetId | null>(null), [ending, setEnding] = useState(false);
  const [more, setMore] = useState<MorePart>("extra"), [fixIds, setFixIds] = useState<string[]>([]), [sheet, setSheet] = useState(false);
  /** 답 저장 줄(차례대로): 입력은 막지 않고 저장만 뒤에서 하나씩 — 실패하면 그 답을 되돌리고 그 화면에 머문다. */
  const saving = useRef<Promise<boolean>>(Promise.resolve(true)), stampTimer = useRef(0), toastTimer = useRef(0);
  const reduce = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  useHideSiteFooter(); useKeyboardFocus();
  // 5문항 화면에서는 광고 안내 카드를 잠시 숨긴다(MAIN-01 §11) — 소개 · 홈에서는 보인다.
  useEffect(() => (phase === "quiz" ? holdMetaCard() : undefined), [phase]);

  const say = useCallback((m: string, ms = 2600) => { setToast(m); clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(null), ms); }, []);
  // 기록 링크(R8 23.1 · R9 24.7): 서버가 링크를 한 번 만들고(기록을 처음 열 때 미리 · 그 뒤 같은 링크) 오른쪽 위 공유 = 시스템 공유(카톡 · 인스타 DM)로, 없으면 링크 복사 + 짧은 토스트.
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
  const apply = useCallback((view: SessionView) => { setSession(view); if (view.account !== "guest") setAnswers(view.self.answers); else setAnswers(view.guest?.answers ?? {}); }, []);
  /** 인앱(R9 24.1): 로그인할 때만 기본 브라우저로 넘기는 관문을 띄운다. */
  const [inApp] = useState(() => inAppGate());
  /** 로그인 안내 시트 · 관문에서 「돌아가기」로 돌아갈 화면. */
  const [ask, setAsk] = useState(false), gateBack = useRef<Phase>("intro");
  /** 로그인 전 답을 계정에 붙인다(guest-claim). 붙였으면 claimed = true. 실패해도 지금 흐름은 그대로(답은 7일 동안 남는다). */
  const claim = useCallback(async (): Promise<(SessionView & { claimed?: boolean }) | null> => {
    claimMark.clear();
    const r = await mirrorApi<SessionView & { claimed?: boolean }>("guest-claim", { method: "POST", body: {} });
    if (!r.ok) { say(r.data.error ?? "로그인 전 답을 잇지 못했어요."); return null; }
    return r.data;
  }, [say]);
  // 주소 표시(?ask=1 물어보기 · ?test=hidden 15문항 · ?next= 돌아갈 곳 · ?login=1 로그인 화면부터)는 처음 그릴 때 한 번만 읽는다. ?h= 넘김은 입구 관문(BrowserGate)이 맡는다.
  const [boot] = useState(() => {
    const q = new URLSearchParams(location.search), given = q.has("next");
    return { ask: q.get("ask") === "1", test: q.get("test"), login: q.get("login") === "1", given, back: safeReturnPath(given ? q.get("next") : tab.get(RETURN_KEY)) };
  });
  const [returnTo, setReturnTo] = useState(boot.back);

  const member = session && session.account !== "guest" ? session as Member : null;
  const guest: GuestView | null = session?.account === "guest" ? session.guest ?? null : null;
  const seed = member?.self.seed ?? guest?.seed ?? "guest";
  const pages = useMemo<Page[]>(() => part === "fix"
    ? pagesOf(FACETS.map(f => f.id).filter(f => fixIds.some(id => QUESTION_BY_ID.get(id)?.facet === f)), seed).map(p => ({ ...p, qs: p.qs.filter(q => fixIds.includes(q.id)) }))
    : pagesOf(PART_FACETS[part], seed), [part, seed, fixIds]);
  const partQs = useMemo(() => pages.flatMap(p => p.qs), [pages]);
  const extraDone = answeredAll(EXTRA_QUESTIONS, answers);
  const hiddenDone = HIDDEN_FACETS.every(f => answeredAll(questionsOf(f), answers));
  const scores = useMemo(() => selfScores(toSelfAnswers(answers)), [answers]);
  const name = useMemo(() => nameOf(scores, seed)?.text ?? "", [scores, seed]);
  // 사진 카드 테이프 라벨(§12): 기록의 가까운 관계 이름(report.ts와 같은 반올림 · 같은 함수), 아직 없으면 「나 회피형이야?」.
  const attach = scores.check != null && scores.dist != null ? mapTypeLabel(attachment(Math.round(scores.check), Math.round(scores.dist)), ATTACHMENT_LABEL) : null;

  useEffect(() => {
    document.documentElement.style.overflow = "hidden"; document.body.style.overflow = "hidden";
    takeRelogin(); // 넘김이 IP 조건에 걸린 표시(?handoff=login)는 먼저 주소에서 걷어 둔다 — 로그인 화면이 안내한다.
    if (boot.given) tab.set(RETURN_KEY, boot.back);
    if (boot.login) claimMark.set();
    if (boot.ask || boot.test || boot.given || boot.login) history.replaceState(null, "", appPath);
    void mirrorApi<SessionView>("session").then(async r0 => {
      if (!r0.ok) { setPhase("login"); say(r0.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
      let r = r0, claimed = false;
      // 로그인한 사람이 인앱에 있으면(드묾) 지금처럼 기본 브라우저로(21.4). 로그인 전은 인앱 그대로(R9).
      if (inApp && r.data.account !== "guest") { apply(r.data); setPhase("gate"); return; }
      // 로그인 안내에서 로그인해 돌아옴(R9 24.3): 프로필이 있으면 지금 붙인다(없으면 가입을 마친 뒤 — SignupScreen onSaved).
      if (r.data.account === "member" && r.data.profile && claimMark.take()) { const c = await claim(); if (c) { r = { ok: true, data: c }; claimed = !!c.claimed; } }
      apply(r.data);
      const p = phaseFor(r.data);
      if (r.data.account === "guest" && boot.login) { gateBack.current = p; setPhase("login"); return; }
      setPhase(p === "home" && boot.back ? "return" : p);
      // 가입 · 로그인이 끝나 붙였으면(또는 ?ask=1) 바로 공유 카드(24.1 6) — 닫으면 홈(기록).
      if ((boot.ask || claimed) && p === "home" && r.data.account !== "guest") setSheet(true);
      // 계정 「나만 아는 나(15문항)」: 필수를 끝낸 사람만(다 답했으면 처음부터 다시 — 답이 그대로 보이고 고칠 수 있다).
      if (boot.test === "hidden" && p === "home" && r.data.account !== "guest") startPart("hidden", r.data.self.answers);
    });
    return () => { document.documentElement.style.overflow = ""; document.body.style.overflow = ""; };
    // startPart는 이 첫 확인에서 한 번만 부른다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apply, say, appPath, boot, inApp, claim]);

  /** 묶음 시작: 아직 답하지 않은 첫 성향부터(다 답했으면 첫 성향 — 다시 걷기). */
  function startPart(next: Part, a: Readonly<Record<string, Level>> = answers, ids: string[] = fixIds) {
    const list = next === "fix" ? pagesOf(FACETS.map(f => f.id).filter(f => ids.some(id => QUESTION_BY_ID.get(id)?.facet === f)), seed).map(p => ({ ...p, qs: p.qs.filter(q => ids.includes(q.id)) })) : pagesOf(PART_FACETS[next], seed);
    const open = list.findIndex(p => !answeredAll(p.qs, a));
    setPart(next); setPi(open < 0 ? 0 : open); setStamp(null); setEnding(false); setPhase("quiz");
  }
  /** 끝(MAIN-01 §3): 돌아갈 곳이 있으면 「돌아가기」, 로그인 전이면 로그인(인앱이면 관문), 로그인 상태면 홈 + 공유 카드. */
  const end = useCallback(() => {
    if (returnTo) { setPhase("return"); return; }
    if (guest) { funnel("m_login_ask"); claimMark.set(); gateBack.current = "home"; setPhase(inApp ? "gate" : "login"); return; }
    setPhase("home"); setSheet(true);
  }, [returnTo, guest, inApp]);
  /** 단어 다음 · 한 묶음 다음: 남은 부분을 하나씩 묻는다(유머 · 맞춤 → 나만 아는 나). */
  const afterPart = useCallback((a: Readonly<Record<string, Level>>) => {
    if (!answeredAll(EXTRA_QUESTIONS, a)) { setMore("extra"); setPhase("more"); return; }
    if (!HIDDEN_FACETS.every(f => answeredAll(questionsOf(f), a))) { setMore("hidden"); setPhase("more"); return; }
    end();
  }, [end]);

  /**
   * 답 한 번(5문항 화면): 저장은 뒤에서 차례대로(입력은 막지 않는다). 이 성향의 다섯 번째 답을 처음 하면 도장(0.7초) 뒤 다음 성향(마지막이면 저장이 다 끝난 뒤 끝내기).
   * 저장이 실패하면 그 답만 되돌리고 그 화면에 머문다.
   */
  function pick(q: Question, level: Level) {
    if (!(member || guest) || ending || stamp) return;
    const page = pages[pi], prev = answers[q.id], next = { ...answers, [q.id]: level };
    setAnswers(next); buzz(12);
    // 단계 수(MAIN-01 §11): 로그인 전 필수 1 · 30번째 답(60은 끝내기 성공 때).
    if (guest && part === "core" && prev === undefined) { const step = Q_STEPS.get(countOf(CORE_QUESTIONS, next)); if (step) funnel(step); }
    const saved = saving.current.then(() => mirrorApi(guest ? "guest-answer" : "answer", { method: "POST", body: { questionId: q.id, version: q.version, level } })).then(res => {
      if (res.ok) return true;
      setAnswers(a => { const b = { ...a }; if (prev === undefined) delete b[q.id]; else b[q.id] = prev; return b; });
      clearTimeout(stampTimer.current); setStamp(null); setEnding(false);
      say(res.data.error ?? "저장하지 못했습니다. 다시 눌러 주세요."); return false;
    }, () => false);
    saving.current = saved;
    // 이 성향을 방금 다 답함(처음) → 도장 → 다음 성향 · 끝.
    if (prev !== undefined || !answeredAll(page.qs, next)) return;
    setStamp(page.facet); window.setTimeout(() => buzz([14, 40, 20]), 120);
    const last = pi >= pages.length - 1 || pages.slice(pi + 1).every(p => answeredAll(p.qs, next));
    if (last) setEnding(true);
    clearTimeout(stampTimer.current);
    stampTimer.current = window.setTimeout(() => {
      setStamp(null);
      if (!last) { const open = pages.findIndex((p, i) => i > pi && !answeredAll(p.qs, next)); setPi(open < 0 ? pi + 1 : open); return; }
      void saved.then(ok => { if (ok) void finishPart(next); else setEnding(false); });
    }, reduce ? 420 : STAMP_MS);
  }
  async function finishPart(a: Readonly<Record<string, Level>>) {
    if (part === "core") {
      const r = await mirrorApi<SessionView>(guest ? "guest-complete" : "complete", { method: "POST", body: {} });
      setEnding(false);
      if (!r.ok) { say(r.data.error ?? "저장하지 못했습니다. 다시 시도해 주세요."); return; }
      if (guest) funnel("m_q_core");
      apply(r.data); setPhase("words"); return;
    }
    if (part === "fix") { const v = await mirrorApi<SessionView>("session"); setEnding(false); if (v.ok) apply(v.data); setPhase(returnTo ? "return" : "home"); return; }
    setEnding(false);
    if (part === "extra" && guest) funnel("m_q_all");
    if (part === "hidden") webEvent("mirror_done", { stage: "100" });
    afterPart(a);
  }
  /** 「‹ 앞 성향」 · 「다음」(끝낸 성향으로 돌아왔을 때). */
  const back = () => { if (!ending && !stamp && pi > 0) setPi(pi - 1); };
  const forward = () => { if (ending || stamp || pi >= pages.length - 1) return; if (answeredAll(pages[pi].qs, answers)) setTimeout(() => setPi(pi + 1), NEXT_MS); };
  async function submitWords(words: number[]) {
    if (busy) return; setBusy(true);
    const r = await mirrorApi<SessionView>(guest ? "guest-words" : "words", { method: "POST", body: { words } });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "저장하지 못했습니다. 다시 시도해 주세요."); return; }
    webEvent("mirror_done", { stage: "85" });
    apply(r.data); afterPart(r.data.account === "guest" ? r.data.guest?.answers ?? {} : r.data.self.answers);
  }
  /** 「돌아가기」: 남겨 둔 곳을 지우고 그 경로로. 「내 기록 먼저 보기」: 지우고 홈(기록). */
  const leave = (go: boolean) => { tab.set(RETURN_KEY, null); setReturnTo(null); if (go && returnTo) location.assign(returnTo); else setPhase("home"); };

  /** 로그인 안내(24.1 4): 로그인 전 공유 · 물어보기 · 기록 링크 · 계정 → 이 시트. 「로그인하기」 = 지금 로그인 흐름(인앱이면 관문). */
  const askLogin = useCallback(() => { funnel("m_login_ask"); setAsk(true); }, []);
  const goLogin = useCallback(() => {
    funnel("m_login_ask"); claimMark.set(); setAsk(false);
    gateBack.current = phase === "boot" || phase === "gate" || phase === "login" ? "intro" : phase;
    setPhase(inApp ? "gate" : "login");
  }, [inApp, phase]);
  /** 「인터뷰 시작」: 로그인 전이면 묶음을 만들고(동의 고지 · 7일 줄), 바로 필수 60 첫 화면. */
  const begin = useCallback(async () => {
    if (busy) return;
    if (guest || member) { startPart("core"); return; }
    setBusy(true); funnel("m_try");
    const r = await mirrorApi<SessionView>("guest-start", { method: "POST", body: {} });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    apply(r.data);
    const a = r.data.account === "guest" ? r.data.guest?.answers ?? {} : {};
    if (phaseFor(r.data) === "intro") startPart("core", a); else setPhase(phaseFor(r.data));
    // startPart는 이 순간의 답으로 부른다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, guest, member, apply, say]);
  // 로그인 전 기록(24.4 「기록」): 홈을 처음 열 때.
  useEffect(() => { if (phase === "home" && guest) funnel("m_record"); }, [phase, guest]);
  // 로그인한 홈: 기록 링크를 미리 받아 둔다(24.7 — 아이폰 첫 누름에도 기다림 없이 공유 창).
  const isHomeMember = phase === "home" && !!member;
  useEffect(() => {
    if (!isHomeMember || recordLink.current) return;
    void mirrorApi<{ path: string }>("record-link", { method: "POST" }).then(x => { if (x.ok && !recordLink.current) recordLink.current = new URL(x.data.path, location.origin).toString(); });
  }, [isHomeMember]);

  const handle = member?.profile?.handle ?? "";
  const liveCard: CardState = member?.card ?? { selfName: name || null, othersName: null, agreement: null, friends: 0 };
  /** 가입(프로필 저장) 뒤: 로그인 안내에서 왔으면 로그인 전 답을 붙이고(24.3), 붙였고 다 끝난 인터뷰면 바로 공유 카드(24.1 6). */
  const signed = async (view: SessionView) => {
    let v = view, claimed = false;
    if (v.account === "member" && v.profile && claimMark.take()) { const c = await claim(); if (c) { v = c; claimed = !!c.claimed; } }
    apply(v); const p = phaseFor(v);
    setPhase(p === "home" && returnTo ? "return" : p);
    if (claimed && p === "home") setSheet(true);
  };
  const cells = useMemo(() => {
    const now = phase === "quiz" ? pages[pi]?.facet : undefined;
    return Object.fromEntries(FACETS.map(f => [f.id, f.id === now ? "now" : answeredAll(questionsOf(f.id), answers) ? "done" : "todo"])) as Record<FacetId, TraitCell>;
  }, [phase, pages, pi, answers]);
  const page = pages[pi];
  const morePart: MorePart | null = !extraDone ? "extra" : !hiddenDone ? "hidden" : null;
  const shareAction = member ? <button className={`${s.headAction} ${s.press}`} type="button" onClick={() => void shareRecord()} aria-label="기록 링크 공유" data-record-share><ShareGlyph /></button>
    : <button className={`${s.headAction} ${s.press}`} type="button" onClick={askLogin} aria-label="기록 링크 공유" data-record-share><ShareGlyph /></button>;

  return <div className={s.root} data-mirror-phase={phase}>
    {/* 관문(R9): 로그인 안내 · 끝에서 → 넘긴 뒤 기본 브라우저에서 로그인 화면부터(?login=1). 로그인한 사람(드묾) → 지금처럼(돌아갈 곳 ?next= 그대로). */}
    {phase === "gate" && inApp ? <BrowserGate {...inApp} next={member ? handoffNext(appPath, boot.back ? `?next=${encodeURIComponent(boot.back)}` : "") : `${appPath}?login=1`} onBack={member ? undefined : () => setPhase(gateBack.current)} /> : null}
    {phase === "login" ? <LoginScreen next={appPath} extra={session?.account === "guest" ? <button className={s.link} type="button" onClick={() => setPhase(gateBack.current)} data-login-back>돌아가기</button> : undefined} /> : null}
    {phase === "profile" && member ? <SignupScreen session={member} onSaved={view => void signed(view)} /> : null}
    {phase === "intro" ? <MindIntro answered={countOf(CORE_QUESTIONS, answers)} busy={busy} onStart={() => void begin()} note={!member ? <GuestStartNote /> : undefined} /> : null}
    {phase === "fix" && member ? <IntroScreen kind="fix" count={staleIds(member).length} answered={0} onStart={() => { const ids = staleIds(member); setFixIds(ids); startPart("fix", answers, ids); }} /> : null}
    {phase === "quiz" && page ? <FacetPage key={`${part}:${page.facet}`} facet={page.facet} qs={page.qs} seed={seed} answers={answers} done={countOf(partQs, answers)} total={partQs.length} cells={cells}
      stamp={stamp === page.facet} busy={ending} canBack={pi > 0} canNext={pi < pages.length - 1 && answeredAll(page.qs, answers) && !stamp && !ending} onPick={pick} onBack={back} onNext={forward} /> : null}
    {phase === "words" ? <WordsScreen title="나를 잘 나타내는 말 3개를 골라 주세요" seed={seed} initial={member?.self.words} button="다음" busy={busy} onSubmit={w => void submitWords(w)} /> : null}
    {phase === "more" ? <MoreOffer part={more} onYes={() => startPart(more)} onLater={end} /> : null}
    {phase === "return" ? <ReturnScreen onGo={() => leave(true)} onStay={() => leave(false)} /> : null}
    {/* 홈 = 기록(결과지). 로그인 전 기록(R9 24.1 3 · 4)은 맨 위 로그인 안내, 공유 · 물어보기는 로그인 안내 시트로. */}
    {phase === "home" ? <section className={s.page} aria-label="기록" data-mirror-screen="home"><div className={s.pg}>
      <div className={s.homeHead}><Wordmark size="sm" />{shareAction}
        <button className={s.icon} type="button" aria-label="계정" onClick={member ? () => location.assign("/me") : askLogin} data-account>{member?.profile ? [...member.profile.name][0] ?? "나" : "나"}</button>
      </div>
      {morePart ? <button type="button" className={`${s.moreRow} ${s.press}`} onClick={() => startPart(morePart)} data-more-row={morePart}><span>{MORE_PART[morePart].name}</span><small>{morePart === "extra" ? "25문항 이어서 ›" : "15문항 이어서 ›"}</small></button> : null}
      {member ? <Record onShare={() => setSheet(true)} /> : <Record source="guest-record" onShare={askLogin} lead={<GuestLoginCard onLogin={goLogin} />} />}
      <div className={s.homeAsk}><button className={`${s.cta} ${s.press}`} type="button" onClick={member ? () => setSheet(true) : askLogin} data-ask>친구에게 물어보기</button></div>
    </div></section> : null}
    {ask ? <LoginAsk onLogin={goLogin} onClose={() => setAsk(false)} /> : null}
    {sheet && member?.profile ? <ShareSheet handle={handle} name={member.profile.name} tag={tapeLabel(member.profile.name, attach)} share={member.profile.share} state={liveCard}
      onSaved={share => setSession(v => v && v.account !== "guest" && v.profile ? { ...v, profile: { ...v.profile, share } } : v)} onClose={() => setSheet(false)} say={say} /> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

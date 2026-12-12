"use client";
/**
 * /mind 한 화면 앱(MAIN-01 §3 · §12 → MEASURE-01 테스트 넷): 테스트 소개 → 성향 화면(한 화면에 한 성향의 문항 전부) → 단어 3개(① ② ③) → 끝.
 *  테스트 = ① 나 회피형이야? · ② 나 리더형이야? · ③ 내 유머 방식은? · ④ 나만 아는 나(questions.ts TESTS). 하는 순서는 자유(?test=1~4 · 기록 표지 줄).
 * 끝: 처음 끝낸 테스트면 로그인(로그인 전 — 인앱이면 기본 브라우저로 넘기는 관문, 넘김이 답을 옮긴다) → 로그인 전 답을 붙이고(guest-claim) 공유 카드. 로그인 상태면 그 테스트 공유 카드(④는 친구가 없어 기록만).
 * 홈 = 기록 한 장(MAIN-05.1 [2] — 테스트별 보기 · 표지 줄 없음). 「친구에게 물어보기」: 끝낸 ① ② ③이 하나면 바로 그 공유 카드, 둘 이상이면 목록(AskList) → 고른 테스트 카드.
 * 은하 · 하늘 그림은 없다(덕짱 §12).
 * 답은 누를 때마다 저장(guest-* · answer — 로그인 전 답은 익명 표시 · 7일, R9 24.3). 테스트마다 끝내면(답 + 단어) 고정(서버 selfAnswerLocked), ④는 언제든 다시.
 * 성향 화면에서는 광고 안내 카드를 잠시 숨긴다(holdMetaCard — 소개 · 홈에서는 보인다).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTestId, TEST_IDS, testOf, testQuestions, type FacetId, type Question, type TestId } from "../../data/mirror/questions";
import { facetQuestions, nameOf, selfScores, testWords, type Level } from "../../lib/mirror/measure";
import { tapeAttach, tapeLabel, type CardState } from "../../lib/mirror/card";
import { holdMetaCard } from "../../lib/analytics/metaConsent";
import { copyText, mirrorApi, toSelfAnswers, useHideSiteFooter, useKeyboardFocus, type GuestView, type Member, type SessionView } from "./client";
import { accentStyle, FacetPage, GuestStartNote, LoginAsk, LoginScreen, MindIntro, ReturnScreen, SignupScreen, takeRelogin, WordsScreen, type TraitCell } from "./screens";
import { Stars } from "./Stars";
import { Wordmark } from "./Wordmark";
import { AskList, GuestLoginCard, Record, ShareGlyph, type RecordOwner } from "./record/Record";
import { BrowserGate, handoffNext, inAppGate } from "./BrowserGate";
import { funnel } from "../../lib/analytics/funnel";
import { countFirstShare, ShareSheet } from "./share/ShareSheet";
import s from "./mirror.module.css";
import { webEvent } from "../../lib/analytics/web";
import { safeReturnPath } from "../../lib/mirror/returnPath";

type Phase = "boot" | "gate" | "login" | "profile" | "intro" | "quiz" | "words" | "return" | "home";
type Page = { facet: FacetId; qs: Question[] };
/** 진동(19.3): 지원하는 폰에서만 — 답 12ms · 도장 [14, 40, 20]. 소리는 없다. */
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* 없음 */ } };
const STAMP_MS = 700, NEXT_MS = 180;
/**
 * 질문 단계 수(MAIN-01 §11 · SQL 20261210120000 — 단계 이름 그대로, 뜻은 MEASURE-01): 로그인 전 첫 테스트의 첫 답 · 절반(① 28 · ② 24 · ③ ④ 13 — 예전 필수 60의 30번째;
 * 30으로 두면 25문항 테스트를 먼저 한 사람은 절반 단계가 안 찍힌다), m_q_core = 처음 끝낸 테스트(예전 필수 60 완료 — 광고 「필수 완료」도 이때), m_q_all = 테스트 넷을 다 끝냄(예전 85).
 */
const qStep = (n: number, total: number): "m_q_first" | "m_q_half" | null => (n === 1 ? "m_q_first" : n === Math.ceil(total / 2) ? "m_q_half" : null);
/** 한 화면 = 한 성향의 문항 전부(문항 순서는 사람마다 고정 — 씨앗, 친구 묶음 화면과 같은 섞기). */
const pagesOf = (t: TestId, seed: string): Page[] => testOf(t).facets.map(f => ({ facet: f, qs: facetQuestions(f, seed) }));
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

/** 끝낸 테스트(표지 줄 · 기록): 로그인 전은 그 묶음, 로그인 뒤는 비교용(테스트마다 끝낸 시도). */
const doneOf = (view: SessionView | null): TestId[] => !view ? [] : view.account === "guest" ? view.guest?.tests ?? [] : view.self?.tests ?? [];
/** 지금 시도에서 문항은 다 답했지만 단어를 아직 안 고른 테스트(① ② ③) — 들어오면 단어부터. */
function wordsDue(view: SessionView): TestId | null {
  const a = view.account === "guest" ? view.guest?.answers ?? {} : view.self.answers, w = view.account === "guest" ? view.guest?.words ?? null : view.self.words;
  const current = view.account === "guest" ? view.guest?.tests ?? [] : view.self.current;
  return TEST_IDS.find(t => t !== 4 && !current.includes(t) && answeredAll(testQuestions(t), a) && testWords(w, t).length < 3 && (view.account === "guest" ? !!view.guest?.mainCompletedAt : !!view.self.mainCompletedAt)) ?? null;
}
/** 들어온 화면: 가입 → (단어가 남은 테스트) → 끝낸 테스트가 있으면 홈(기록), 없으면 소개(want 테스트 — 없으면 ①). */
function phaseFor(view: SessionView): Phase {
  if (view.account !== "guest" && (!view.profile || view.account === "needs_consent")) return "profile";
  if (view.account === "guest" && !view.guest) return "intro";
  if (wordsDue(view)) return "words";
  return doneOf(view).length ? "home" : "intro";
}

export default function MirrorApp({ appPath = "/mind" }: { appPath?: "/mind" }) {
  const [session, setSession] = useState<SessionView | null>(null), [phase, setPhase] = useState<Phase>("boot");
  const [answers, setAnswers] = useState<Record<string, Level>>({}), [busy, setBusy] = useState(false), [toast, setToast] = useState<string | null>(null);
  const [test, setTest] = useState<TestId>(1), [pi, setPi] = useState(0), [stamp, setStamp] = useState<FacetId | null>(null), [ending, setEnding] = useState(false);
  /** card = 열린 공유 카드의 테스트, list = 물어보기 목록(MAIN-05.1 [3]). first = 지금 하는 테스트가 처음 끝내는 테스트인가(로그인 안내 · 단계 수). */
  const [card, setCard] = useState<1 | 2 | 3 | null>(null), [list, setList] = useState(false), first = useRef(true);
  /** 답 저장 줄(차례대로): 입력은 막지 않고 저장만 뒤에서 하나씩 — 실패하면 그 답을 되돌리고 그 화면에 머문다. */
  const saving = useRef<Promise<boolean>>(Promise.resolve(true)), stampTimer = useRef(0), toastTimer = useRef(0);
  const reduce = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  useHideSiteFooter(); useKeyboardFocus();
  // 성향 화면에서는 광고 안내 카드를 잠시 숨긴다(MAIN-01 §11) — 소개 · 홈에서는 보인다.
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
  /**
   * 친구에게 물어보기(MAIN-05.1 [3]): 끝낸 ① ② ③이 하나면 바로 그 공유 카드, 둘 이상이면 목록. prefer = 바로 열 테스트(방금 끝냄 · 묶음 끝 「물어보기」).
   * 로그인 전은 부르는 쪽이 로그인 안내(LOGIN_ASK)를 먼저 띄운다.
   */
  const openAsk = useCallback((tests: readonly TestId[], prefer?: TestId | null) => {
    const asked = tests.filter((t): t is 1 | 2 | 3 => t !== 4);
    if (prefer && prefer !== 4 && asked.includes(prefer)) { setCard(prefer); return; }
    if (asked.length === 1) setCard(asked[0]); else if (asked.length > 1) setList(true);
  }, []);
  // 주소 표시(?ask=1 물어보기 · ?test=1~4 그 테스트(hidden = ④, 예전 주소) · ?next= 돌아갈 곳 · ?login=1 로그인 화면부터)는 처음 그릴 때 한 번만 읽는다. ?h= 넘김은 입구 관문(BrowserGate)이 맡는다.
  const [boot] = useState(() => {
    const q = new URLSearchParams(location.search), given = q.has("next"), raw = q.get("test"), t = raw === "hidden" ? 4 : Number(raw);
    return { ask: q.get("ask") === "1", test: isTestId(t) ? t : null, login: q.get("login") === "1", given, back: safeReturnPath(given ? q.get("next") : tab.get(RETURN_KEY)) };
  });
  const [returnTo, setReturnTo] = useState(boot.back);

  const member = session && session.account !== "guest" ? session as Member : null;
  const guest: GuestView | null = session?.account === "guest" ? session.guest ?? null : null;
  const seed = member?.self.seed ?? guest?.seed ?? "guest";
  const pages = useMemo<Page[]>(() => pagesOf(test, seed), [test, seed]);
  const partQs = useMemo(() => pages.flatMap(p => p.qs), [pages]);
  const done = doneOf(session);
  const scores = useMemo(() => selfScores(toSelfAnswers(answers)), [answers]);
  const name = useMemo(() => nameOf(scores, seed)?.text ?? "", [scores, seed]);
  // 공유 카드 테이프 라벨(§12 · MAIN-03 7): 기록의 가까운 관계 이름(report.ts와 같은 반올림) — 「사이」면 가까운 쪽 하나, 아직 없으면 「나 회피형이야?」.
  const attach = scores.check != null && scores.dist != null ? tapeAttach(Math.round(scores.check), Math.round(scores.dist)) : null;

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
      const p = phaseFor(r.data), due = wordsDue(r.data), have = doneOf(r.data);
      // ?test=N: 안 한 테스트면 그 소개, 끝낸 테스트면 기록(한 장). 없으면 ①(처음) · 기록(홈).
      if (due) setTest(due);
      else if (boot.test && !have.includes(boot.test) && p !== "profile") { setTest(boot.test); first.current = !have.length; if (r.data.account === "guest" && boot.login) { gateBack.current = "intro"; setPhase("login"); return; } setPhase("intro"); return; }
      if (r.data.account === "guest" && boot.login) { gateBack.current = p; setPhase("login"); return; }
      first.current = !have.length;
      setPhase(p === "home" && boot.back ? "return" : p);
      // 가입 · 로그인이 끝나 붙였으면 방금 끝낸 테스트 공유 카드(24.1 6), ?ask=1이면 물어보기(하나면 카드 · 둘 이상이면 목록) — 닫으면 홈(기록).
      if ((boot.ask || claimed) && p === "home" && r.data.account !== "guest") openAsk(have, claimed ? r.data.self.last : null);
    });
    return () => { document.documentElement.style.overflow = ""; document.body.style.overflow = ""; };
  }, [apply, say, appPath, boot, inApp, claim, openAsk]);

  /** 테스트 시작: 아직 답하지 않은 첫 성향부터. 다 답했으면 끝내기로(단어 · 끝). */
  function startTest(t: TestId, a: Readonly<Record<string, Level>> = answers) {
    const list = pagesOf(t, seed), open = list.findIndex(p => !answeredAll(p.qs, a));
    first.current = !doneOf(session).length;
    setTest(t); setStamp(null);
    if (open < 0) { setEnding(true); void finishTest(t); return; }
    setPi(open); setEnding(false); setPhase("quiz");
  }
  /** 기록의 「하러 가기」(안 한 테스트 묶음 자리 — /mind?test=N과 같은 곳): 그 테스트 소개. */
  const startIntro = (t: TestId) => { setTest(t); first.current = !done.length; setPhase("intro"); };
  /**
   * 끝(MAIN-01 §3): 돌아갈 곳이 있으면 「돌아가기」, 로그인 전이면 처음 끝낸 테스트일 때만 로그인(인앱이면 관문 — FREE-01 §3 「처음 테스트를 끝냈을 때 한 번」),
   * 로그인 상태면 홈 + 방금 끝낸 테스트 공유 카드(친구가 답하는 테스트만).
   */
  const end = useCallback((t: TestId) => {
    if (returnTo) { setPhase("return"); return; }
    if (guest) {
      if (first.current) { funnel("m_login_ask"); claimMark.set(); gateBack.current = "home"; setPhase(inApp ? "gate" : "login"); return; }
      setPhase("home"); return;
    }
    setPhase("home"); if (t !== 4) setCard(t);
  }, [returnTo, guest, inApp]);

  /**
   * 답 한 번(성향 화면): 저장은 뒤에서 차례대로(입력은 막지 않는다). 이 성향의 마지막 답을 처음 하면 도장(0.7초) 뒤 다음 성향(마지막이면 저장이 다 끝난 뒤 끝내기).
   * 저장이 실패하면 그 답만 되돌리고 그 화면에 머문다.
   */
  function pick(q: Question, level: Level) {
    if (!(member || guest) || ending || stamp) return;
    const page = pages[pi], prev = answers[q.id], next = { ...answers, [q.id]: level };
    setAnswers(next); buzz(12);
    // 단계 수(MAIN-01 §11): 로그인 전 첫 테스트의 첫 답 · 절반(끝은 끝내기 성공 때).
    if (guest && first.current && prev === undefined) { const qs = testQuestions(test), step = qStep(countOf(qs, next), qs.length); if (step) funnel(step); }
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
      void saved.then(ok => { if (ok) void finishTest(test); else setEnding(false); });
    }, reduce ? 420 : STAMP_MS);
  }
  /** 테스트 끝내기: 서버에 그 테스트 완료를 알리고(처음이면 「처음 끝낸 때」) → ① ② ③은 단어, ④는 끝. */
  async function finishTest(t: TestId) {
    const r = await mirrorApi<SessionView>(guest ? "guest-complete" : "complete", { method: "POST", body: { test: t } });
    setEnding(false);
    if (!r.ok) { say(r.data.error ?? "저장하지 못했습니다. 다시 시도해 주세요."); return; }
    apply(r.data);
    if (t !== 4) { setPhase("words"); return; }
    counted(r.data); webEvent("mirror_done", { stage: "100" }); end(4);
  }
  /** 테스트를 끝낸 순간의 단계 수(로그인 전): 처음 끝낸 테스트 = m_q_core, 넷 다 = m_q_all. */
  function counted(v: SessionView) {
    if (v.account !== "guest") return;
    if (first.current) funnel("m_q_core");
    if (TEST_IDS.every(t => (v.guest?.tests ?? []).includes(t))) funnel("m_q_all");
  }
  /** 「‹ 앞 성향」 · 「다음」(끝낸 성향으로 돌아왔을 때). */
  const back = () => { if (!ending && !stamp && pi > 0) setPi(pi - 1); };
  const forward = () => { if (ending || stamp || pi >= pages.length - 1) return; if (answeredAll(pages[pi].qs, answers)) setTimeout(() => setPi(pi + 1), NEXT_MS); };
  async function submitWords(words: number[]) {
    if (busy) return; setBusy(true);
    const r = await mirrorApi<SessionView>(guest ? "guest-words" : "words", { method: "POST", body: { test, words } });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "저장하지 못했습니다. 다시 시도해 주세요."); return; }
    webEvent("mirror_done", { stage: "85" });
    apply(r.data); counted(r.data); end(test);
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
  /** 「인터뷰 시작」: 로그인 전이면 묶음을 만들고(동의 고지 · 7일 줄), 바로 그 테스트 첫 화면. */
  const begin = useCallback(async () => {
    if (busy) return;
    if (guest || member) { startTest(test); return; }
    setBusy(true); funnel("m_try");
    const r = await mirrorApi<SessionView>("guest-start", { method: "POST", body: {} });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    apply(r.data);
    startTest(test, r.data.account === "guest" ? r.data.guest?.answers ?? {} : {});
    // startTest는 이 순간의 답으로 부른다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, guest, member, apply, say, test]);
  // 로그인 전 기록(24.4 「기록」): 홈을 처음 열 때.
  useEffect(() => { if (phase === "home" && guest) funnel("m_record"); }, [phase, guest]);
  // 친구에게 묻는 테스트(① ② ③)를 하나라도 끝냈나: 아니면(④만) 물어보기 · 기록 링크(공유 아이콘 · 미리 받기) · 중간 유도가 없다(MAIN-05.1 [2] — 서버도 링크를 만들지 않는다).
  const asks = done.some(t => t !== 4);
  // 로그인한 홈: 기록 링크를 미리 받아 둔다(24.7 — 아이폰 첫 누름에도 기다림 없이 공유 창).
  const isHomeMember = phase === "home" && !!member && asks;
  useEffect(() => {
    if (!isHomeMember || recordLink.current) return;
    void mirrorApi<{ path: string }>("record-link", { method: "POST" }).then(x => { if (x.ok && !recordLink.current) recordLink.current = new URL(x.data.path, location.origin).toString(); });
  }, [isHomeMember]);

  const handle = member?.profile?.handle ?? "";
  const liveCard: CardState = member?.card ?? { selfName: name || null, othersName: null, agreement: null, friends: 0 };
  /** 가입(프로필 저장) 뒤: 로그인 안내에서 왔으면 로그인 전 답을 붙이고(24.3), 붙였고 다 끝난 인터뷰면 바로 공유 카드(24.1 6). */
  const signed = async (next: SessionView) => {
    let v = next, claimed = false;
    if (v.account === "member" && v.profile && claimMark.take()) { const c = await claim(); if (c) { v = c; claimed = !!c.claimed; } }
    apply(v); const p = phaseFor(v), due = wordsDue(v);
    if (due) setTest(due);
    setPhase(p === "home" && returnTo ? "return" : p);
    if (claimed && p === "home" && v.account !== "guest") openAsk(doneOf(v), v.self.last);
  };
  const cells = useMemo(() => {
    const now = phase === "quiz" ? pages[pi]?.facet : undefined;
    return Object.fromEntries(pages.map(p => [p.facet, p.facet === now ? "now" : answeredAll(p.qs, answers) ? "done" : "todo"])) as Partial<Record<FacetId, TraitCell>>;
  }, [phase, pages, pi, answers]);
  const page = pages[pi];
  // 머리 공유 아이콘(기록 링크 — 그대로): 로그인 전이면 로그인 안내. ④만 끝냈으면 없다.
  const shareAction = !asks ? null : member ? <button className={`${s.headAction} ${s.press}`} type="button" onClick={() => void shareRecord()} aria-label="기록 링크 공유" data-record-share><ShareGlyph /></button>
    : <button className={`${s.headAction} ${s.press}`} type="button" onClick={askLogin} aria-label="기록 링크 공유" data-record-share><ShareGlyph /></button>;
  const friendTests = done.filter((t): t is 1 | 2 | 3 => t !== 4);
  const owner: RecordOwner = {
    ask: member ? () => openAsk(done) : askLogin,
    askTest: member ? t => setCard(t) : askLogin,
    start: startIntro,
  };
  // 이 화면의 큰 단추(MAIN-05.1 [2]): 결과지 맨 끝 「친구에게 물어보기」 하나(고정하지 않는다) — 그 아래 2027 배너. ④만 끝냈으면 없다.
  const askBtn = asks ? <button className={`${s.cta} ${s.press}`} type="button" onClick={owner.ask} data-ask>친구에게 물어보기</button> : null;
  // 별 밝기(MAIN-05.1 [4]): 글 많은 화면(기록 · 소개 · 질문 · 단어)은 50%.
  const dim = phase === "home" || phase === "intro" || phase === "quiz" || phase === "words";
  return <div className={s.root} style={accentStyle(phase === "home" ? null : test)} data-mirror-phase={phase}>
    <Stars className={s.stars} dim={dim} />
    {/* 관문(R9): 로그인 안내 · 끝에서 → 넘긴 뒤 기본 브라우저에서 로그인 화면부터(?login=1). 로그인한 사람(드묾) → 지금처럼(돌아갈 곳 ?next= 그대로). */}
    {phase === "gate" && inApp ? <BrowserGate {...inApp} next={member ? handoffNext(appPath, boot.back ? `?next=${encodeURIComponent(boot.back)}` : "") : `${appPath}?login=1`} onBack={member ? undefined : () => setPhase(gateBack.current)} /> : null}
    {phase === "login" ? <LoginScreen next={appPath} extra={session?.account === "guest" ? <button className={s.link} type="button" onClick={() => setPhase(gateBack.current)} data-login-back>돌아가기</button> : undefined} /> : null}
    {phase === "profile" && member ? <SignupScreen session={member} onSaved={view => void signed(view)} /> : null}
    {phase === "intro" ? <MindIntro key={test} test={test} answered={countOf(testQuestions(test), answers)} busy={busy} onStart={() => void begin()} note={!member ? <GuestStartNote /> : undefined} /> : null}
    {phase === "quiz" && page ? <FacetPage key={`${test}:${page.facet}`} facet={page.facet} qs={page.qs} seed={seed} answers={answers} done={countOf(partQs, answers)} total={partQs.length} cells={cells}
      stamp={stamp === page.facet} busy={ending} canBack={pi > 0} canNext={pi < pages.length - 1 && answeredAll(page.qs, answers) && !stamp && !ending} onPick={pick} onBack={back} onNext={forward} /> : null}
    {phase === "words" && test !== 4 ? <WordsScreen key={test} test={test} title="나를 잘 나타내는 말 3개를 골라 주세요" seed={seed} initial={member?.self.words ?? guest?.words} button="다음" busy={busy} onSubmit={w => void submitWords(w)} /> : null}
    {phase === "return" ? <ReturnScreen onGo={() => leave(true)} onStay={() => leave(false)} /> : null}
    {/* 홈 = 기록(결과지). 로그인 전 기록(R9 24.1 3 · 4)은 맨 위 로그인 안내, 공유 · 물어보기는 로그인 안내 시트로. */}
    {phase === "home" ? <section className={s.page} aria-label="기록" data-mirror-screen="home"><div className={`${s.pg} ${s.pgFill}`}>
      <div className={s.homeHead}><Wordmark size="sm" />{shareAction}
        <button className={s.icon} type="button" aria-label="계정" onClick={member ? () => location.assign("/me") : askLogin} data-account>{member?.profile ? [...member.profile.name][0] ?? "나" : "나"}</button>
      </div>
      {member ? <Record owner={owner} action={askBtn} /> : <Record source="guest-record" owner={owner} lead={<GuestLoginCard onLogin={goLogin} />} action={askBtn} />}
    </div></section> : null}
    {ask ? <LoginAsk onLogin={goLogin} onClose={() => setAsk(false)} /> : null}
    {list && member ? <AskList tests={friendTests} onPick={t => { setList(false); setCard(t); }} onClose={() => setList(false)} /> : null}
    {card && member?.profile ? <ShareSheet handle={handle} name={member.profile.name} test={card} tag={tapeLabel(member.profile.name, attach)} share={member.profile.share} state={liveCard}
      onSaved={share => setSession(v => v && v.account !== "guest" && v.profile ? { ...v, profile: { ...v.profile, share } } : v)} onClose={() => setCard(null)} say={say} /> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

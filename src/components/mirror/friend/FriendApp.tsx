"use client";
/**
 * 친구 흐름(SPEC 「친구 흐름」): 랜딩 → 친밀도 → 17문항(잘 모르겠어요) → 「17개 더 / 끝내기」 → 단어 3개 → 은하 생성과 안착 → 결과(일치 · 「내 결 측정하기」).
 * 같은 링크로 다시 오면 이 브라우저를 기억해 「이어서 하기 / 다시 하기」. 주인 기기 · 답 받기 꺼짐은 안내 한 줄만. 순위 · 다른 친구 점수 · 시각은 어디에도 없다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { QUESTION_BY_ID } from "../../../data/mirror/questions";
import type { LandingData } from "../../../lib/mirror/landing";
import { friendStage, MAX_ROUNDS, ROUND_SIZE, type Closeness, type Level } from "../../../lib/mirror/measure";
import { fillName } from "../../../lib/mirror/text";
import { mirrorApi, useHideSiteFooter } from "../client";
import { QuizScreen, WordsScreen } from "../screens";
import { SkyCanvas, type SkyCanvasHandle } from "../sky/SkyCanvas";
import type { SkyGalaxy } from "../../../lib/mirror/render/scene";
import s from "../mirror.module.css";

type Mine = { closeness: Closeness; galaxySeed: number; asked: number; stage: number; words: number[] | null; ended: boolean; canMore: boolean };
type State = { name: string; ownerDevice: boolean; receiving: boolean; remaining: number; full: boolean; session: Mine | null; sky?: { owner: number; others: { seed: number; stage: number }[] } };
type RoundQ = { id: string; version: number; situation: string; a: string; b: string };
type Phase = "boot" | "landing" | "again" | "close" | "quiz" | "roundEnd" | "words" | "settle" | "result" | "owner" | "off" | "gone";
const CLOSE: readonly { v: Closeness; label: string; sub: string }[] = [
  { v: 1, label: "아는 사이", sub: "얼굴과 이름 정도" }, { v: 2, label: "친구", sub: "같이 놀고 연락해요" }, { v: 3, label: "가까운 사이", sub: "가족 · 연인 · 오래된 단짝" },
];
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const MY = "me";

export default function FriendApp({ data, appPath }: { data: LandingData; appPath: "/" | "/start" }) {
  const t = useCallback((tpl: string) => fillName(tpl, data.name), [data.name]);
  const [st, setSt] = useState<State | null>(null), [phase, setPhase] = useState<Phase>("boot");
  const [round, setRound] = useState<RoundQ[]>([]), [qi, setQi] = useState(0), [picked, setPicked] = useState<Record<string, Level | null>>({});
  const [busy, setBusy] = useState(false), [toast, setToast] = useState<string | null>(null), [agree, setAgree] = useState<number | null>(null), [mode, setMode] = useState<"new" | "reset">("new");
  const field = useRef<SkyCanvasHandle>(null), timer = useRef(0);
  useHideSiteFooter();
  const say = useCallback((m: string) => { setToast(m); clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 2600); }, []);
  const api = useCallback(<T,>(action: string, body?: object) => mirrorApi<T>(action, body ? { method: "POST", body: { handle: data.handle, ...body } } : { query: `?handle=${encodeURIComponent(data.handle)}` }), [data.handle]);

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    void api<State>("friend").then(r => {
      if (!r.ok) { setPhase("gone"); return; }
      setSt(r.data);
      setPhase(r.data.ownerDevice ? "owner" : !r.data.receiving ? "off" : r.data.session && r.data.session.asked > 0 ? "again" : "landing");
    });
    return () => { document.documentElement.style.overflow = ""; };
  }, [api]);

  const mine = st?.session ?? null;
  const building = phase === "quiz" || phase === "roundEnd" || phase === "words";
  // 답하는 동안 친구 화면 가운데에 빛이 모인다: 이번 한 번이 끝나면 될 단계로 자라는 중.
  const asked = (mine?.asked ?? 0) + (phase === "quiz" ? qi : 0);
  // 주인 하늘(친구 쪽): 다른 친구 은하는 시드 · 단계만 받으므로(이름 · 친밀도 · 일치 없음) 모두 한 무리 바깥 가장자리로 놓인다(layout.ts, 결정론).
  const friendsSky = useMemo<SkyGalaxy[]>(() => {
    if (!st?.sky) return [];
    // 크기 등급 순위(7.1): 다른 친구는 단계만 받으므로 답한 개수 = 단계 × 17로 본다(싱크로율 없음 → 답 수 · 도착 순서).
    const list: SkyGalaxy[] = st.sky.others.map((g, i) => ({ key: `o${i}`, seed: g.seed, stage: g.stage, answered: g.stage * 17 }));
    if (mine && (building || phase === "settle" || phase === "result" || phase === "again")) {
      const stage = building ? Math.min(5, Math.max(1, friendStage(asked) + (phase === "quiz" ? 1 : 0))) : Math.max(1, friendStage(mine.asked));
      list.push({ key: MY, seed: mine.galaxySeed, stage, answered: mine.asked });
    }
    return list;
  }, [st, mine, phase, asked, building]);
  const solo = building ? MY : phase === "landing" || phase === "close" || phase === "owner" || phase === "off" ? "center" : null;

  async function nextRound() {
    setBusy(true);
    const r = await api<State & { round: RoundQ[] }>("friend-round", {});
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    setSt(x => ({ ...x!, ...r.data }));
    if (!r.data.round.length) { setPhase("words"); return; }
    setRound(r.data.round); setQi(0); setPicked({}); setPhase("quiz");
  }
  async function start(closeness: Closeness) {
    if (busy) return; setBusy(true);
    const r = await api<State & { round?: RoundQ[] }>(mode === "reset" ? "friend-reset" : "friend-start", { closeness });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    setSt(x => ({ ...x!, ...r.data })); setPicked({});
    if (r.data.round?.length) { setRound(r.data.round); setQi(0); setPhase("quiz"); } else await nextRound();
  }
  async function answer(level: Level | null) {
    if (busy) return;
    const q = round[qi], prev = picked[q.id];
    setBusy(true); setPicked(p => ({ ...p, [q.id]: level }));
    const r = await api("friend-answer", { questionId: q.id, version: q.version, level });
    if (!r.ok) {
      setBusy(false); setPicked(p => { const n = { ...p }; if (prev === undefined) delete n[q.id]; else n[q.id] = prev; return n; });
      say(r.data.error ?? "저장하지 못했어요. 다시 눌러 주세요."); return;
    }
    if (qi + 1 < round.length) { setBusy(false); setQi(qi + 1); return; }
    // 한 번 끝: 남은 개수를 새로 받아 온다(이 친구의 답까지 넣은 값). 85에 닿으면 바로 단어로.
    const fresh = await api<State>("friend");
    setBusy(false);
    if (fresh.ok) setSt(fresh.data);
    setPhase((fresh.ok ? fresh.data.session?.asked ?? 0 : 0) >= ROUND_SIZE * MAX_ROUNDS ? "words" : "roundEnd");
  }
  async function finish(words: number[]) {
    if (busy) return; setBusy(true);
    const r = await api<State & { agreement: number | null }>("friend-finish", { words });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "보내지 못했어요. 다시 시도해 주세요."); return; }
    setSt(r.data); setAgree(r.data.agreement); setPhase("settle");
    // 모은 빛이 뭉쳐 주인 하늘로 날아가 빈자리에 천천히 앉는다(2~3초).
    window.setTimeout(() => field.current?.settle(MY, 2600, () => window.setTimeout(() => setPhase("result"), 400)), 700);
  }

  const q = round[qi], question = q ? QUESTION_BY_ID.get(q.id) : undefined;
  const roundEndLine = st && !st.full && st.remaining > 0 ? t(`{이름}의 비교 분석까지 ${st.remaining}개 남았어요. 더 답할수록 정확해져요.`) : t("더 답할수록 {이름}의 분석이 정확해져요.");
  return <div className={s.root} data-mirror-friend={data.handle} data-friend-phase={phase}>
    <SkyCanvas ref={field} mode="sky" phase="home" center={st?.sky ? { seed: st.sky.owner, halo: false } : null} answered={85} friends={friendsSky} solo={solo} dim={phase === "close"} />
    {phase === "landing" ? <Scene name="landing">
      <h1 className={s.qtitle}>{data.line ?? t("{이름:은는} 어떤 사람일까?")}</h1>
      <p className={s.introSub}>질문 17개 · 2분 · 이름은 남지 않아요</p>
      <button className={cx(s.cta, s.press)} type="button" onClick={() => { setMode("new"); setPhase("close"); }} data-friend-start>{t("{이름}에 대해 답하기")}</button>
    </Scene> : null}
    {phase === "again" && mine ? <Scene name="again">
      <h1 className={s.qtitle}>{data.line ?? t("{이름:은는} 어떤 사람일까?")}</h1>
      {mine.canMore ? <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void nextRound()} data-friend-continue>이어서 하기</button> : null}
      <button className={mine.canMore ? s.link : cx(s.cta, s.press)} type="button" onClick={() => { setMode("reset"); setPhase("close"); }} data-friend-reset>다시 하기</button>
    </Scene> : null}
    {phase === "close" ? <Scene name="closeness">
      <h1 className={s.qtitle}>{t("{이름:과와} 나는")}</h1>
      <div className={s.closeList}>{CLOSE.map(c => <button key={c.v} type="button" className={cx(s.closeOpt, s.press)} disabled={busy} onClick={() => void start(c.v)} data-closeness={c.v}><b>{c.label}</b><span>{c.sub}</span></button>)}</div>
    </Scene> : null}
    {phase === "quiz" && q && question ? <QuizScreen q={question} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} done={qi} total={round.length} picked={picked[q.id] ?? undefined} milestone={null} busy={busy}
      onPick={level => void answer(level)} canBack={qi > 0} onBack={() => setQi(i => Math.max(0, i - 1))} sentence={q}
      head={t(`{이름}에 대한 질문 ${qi + 1} / ${round.length}`)}
      foot={<button className={s.unsure} type="button" disabled={busy} onClick={() => void answer(null)} data-unsure>잘 모르겠어요</button>} /> : null}
    {phase === "roundEnd" ? <Scene name="round-end">
      <h1 className={s.qtitle}>17개 다 답했어요</h1>
      <p className={s.introSub} data-round-line>{roundEndLine}</p>
      <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void nextRound()} data-friend-more>17개 더</button>
      <button className={s.link} type="button" onClick={() => setPhase("words")} data-friend-end>끝내기</button>
    </Scene> : null}
    {phase === "words" ? <WordsScreen title={t("{이름:을를} 떠올리면?")} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} initial={mine?.words} button="보내기" busy={busy} onSubmit={w => void finish(w)} /> : null}
    {phase === "result" ? <Scene name="result">
      <p className={s.lab}>{t("{이름} 하늘에 내 은하가 생겼어요")}</p>
      {agree !== null ? <h1 className={s.agree} data-agreement={agree}>{t(`{이름:과와} ${agree}% 일치`)}</h1> : null}
      <a className={cx(s.cta, s.press, s.ctaLink)} href={appPath} data-measure-me>내 결 측정하기</a>
      <p className={s.fine}>85문항 · 약 11분</p>
    </Scene> : null}
    {phase === "owner" ? <Scene name="owner">
      <p className={s.guide}>내 페이지예요</p>
      <a className={cx(s.cta, s.press, s.ctaLink)} href={`${appPath}?ask=1`} data-owner-ask>물어보기</a>
    </Scene> : null}
    {phase === "off" ? <Scene name="off"><p className={s.guide} data-not-receiving>지금은 답을 받지 않고 있어요</p></Scene> : null}
    {phase === "gone" ? <Scene name="gone"><p className={s.guide}>잠시 후 다시 열어 주세요</p></Scene> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

function Scene({ name, children }: { name: string; children: ReactNode }) {
  return <section className={s.scene} data-friend-screen={name}><div className={cx(s.wrap, s.intro)}><div className={s.qspace} />{children}</div></section>;
}

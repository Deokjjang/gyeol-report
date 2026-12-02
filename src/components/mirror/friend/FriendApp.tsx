"use client";
/**
 * 친구 흐름(SPEC 「친구 흐름」 · REDESIGN-01 4장 · 11.9 · 13.5 · 13.6): 첫 화면 「시작하기」 → 관계(고르면 바로 넘어감) → 17문항(버튼 없음, 답하면 넘어감, 「5 / 17」)
 * → 단어 3개(첫 번째 17개 뒤 한 번만 · 「2 / 3」 · 「보내기」) → 은하가 주인 하늘로 날아가 자리 잡음 → 결과(위 45% 주인 하늘 · 아래 「{이름}과 나의 싱크로율」 + 숫자 64px ·
 * 큰 버튼 「17개 더 답하기」 · 텍스트 「여기까지 할게요」). 17개 더 → 바로 보내기(단어는 처음 고른 그대로) → 결과(갱신, 같은 두 버튼).
 * 「여기까지 할게요」 또는 더 답할 문항이 없을 때(85개) → 마지막 화면 「고마워요, {이름}의 하늘에 별이 생겼어요」 + 싱크로율 + 큰 「나도 해 보기」 하나 — 「나도 해 보기」는 이 화면에만.
 * 관계 · 17문항 · 단어 화면의 별은 화면 세로 가운데 배경(0.8배 · 밝기 0.35, scene.ts BAND.back) — 글자 층은 표면색 바탕. 크기는 더 얇게(큰 버튼 48 · 보조 44 · 질문 제목 20 · 관계 줄 44).
 * 「잘 모르겠어요」는 없앴다(덕짱 결정) — 모든 문항에 답해야 넘어가고, ‹로 돌아가 고칠 수 있다. 예전 로컬 데이터의 모르겠어요 답은 그대로(서버 저장 규칙 그대로).
 * 같은 링크로 다시 오면 이 브라우저를 기억해 「이어서 하기 / 다시 하기」. 주인 기기 · 답 받기 꺼짐은 안내 한 줄만. 순위 · 다른 친구 점수 · 시각은 어디에도 없다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { QUESTION_BY_ID } from "../../../data/mirror/questions";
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
/** 관계 고르기 문구(11.9): 값 · 저장 · 묶음 규칙은 그대로(1 아는 사이 · 2 친구 · 3 가까운 사이와 1:1). 관계 종류(친구 · 직장 · 가족) 단계는 넣지 않는다. */
const CLOSE: readonly { v: Closeness; label: string }[] = [
  { v: 1, label: "얼굴은 아는 사이" }, { v: 2, label: "자주 보는 사이" }, { v: 3, label: "속 얘기까지 하는 사이" },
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
  const building = phase === "quiz" || phase === "words";
  // 답하는 동안 친구 화면 가운데에 빛이 모인다: 이번 한 번이 끝나면 될 단계로 자라는 중.
  const asked = (mine?.asked ?? 0) + (phase === "quiz" ? qi : 0);
  // 주인 하늘(친구 쪽): 다른 친구 은하는 시드 · 단계만 받으므로(이름 · 친밀도 · 일치 없음) 모두 한 무리 바깥 가장자리로 놓인다(layout.ts, 결정론).
  const friendsSky = useMemo<SkyGalaxy[]>(() => {
    if (!st?.sky) return [];
    // 크기 등급 순위(7.1): 다른 친구는 단계만 받으므로 답한 개수 = 단계 × 17로 본다(싱크로율 없음 → 답 수 · 도착 순서).
    const list: SkyGalaxy[] = st.sky.others.map((g, i) => ({ key: `o${i}`, seed: g.seed, stage: g.stage, answered: g.stage * 17 }));
    if (mine && (building || phase === "settle" || phase === "result" || phase === "final" || phase === "again")) {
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
    // 더 답할 문항이 없으면: 단어를 이미 골랐으면 마지막 화면, 아니면 단어로(13.6).
    if (!r.data.round.length) { setPhase(r.data.session?.words ? "final" : "words"); return; }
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
  async function answer(level: Level) {
    if (busy) return;
    const q = round[qi], prev = picked[q.id];
    setBusy(true); setPicked(p => ({ ...p, [q.id]: level }));
    const r = await api("friend-answer", { questionId: q.id, version: q.version, level });
    if (!r.ok) {
      setBusy(false); setPicked(p => { const n = { ...p }; if (prev === undefined) delete n[q.id]; else n[q.id] = prev; return n; });
      say(r.data.error ?? "저장하지 못했어요. 다시 눌러 주세요."); return;
    }
    if (qi + 1 < round.length) { setBusy(false); setQi(qi + 1); return; }
    // 한 번 끝(17개): 남은 개수를 새로 받아 온다. 첫 번째 17개 뒤에만 단어 3개(13.6), 그 뒤 회차는 처음 고른 단어로 바로 보낸다.
    const fresh = await api<State>("friend");
    if (fresh.ok) setSt(fresh.data);
    const words = (fresh.ok ? fresh.data.session : mine)?.words;
    if (words?.length) { await finish(words, true); return; }
    setBusy(false);
    setPhase("words");
  }
  async function finish(words: number[], held = false) {
    if (busy && !held) return; setBusy(true);
    const r = await api<State & { agreement: number | null }>("friend-finish", { words });
    setBusy(false);
    if (!r.ok) { say(r.data.error ?? "보내지 못했어요. 다시 시도해 주세요."); return; }
    setSt(r.data); setAgree(r.data.agreement); setPhase("settle");
    // 모은 빛이 뭉쳐 주인 하늘로 날아가 빈자리에 천천히 앉는다(2~3초). 더 답할 문항이 없으면(85개) 결과 대신 마지막 화면.
    const next: Phase = r.data.session?.canMore ? "result" : "final";
    window.setTimeout(() => field.current?.settle(MY, 2600, () => window.setTimeout(() => setPhase(next), 400)), 700);
  }

  const q = round[qi], question = q ? QUESTION_BY_ID.get(q.id) : undefined;
  // 하늘 띠: 관계 · 17문항 · 단어는 별을 가운데 배경에(13.5), 자리 잡기 · 결과 · 마지막 화면은 주인 하늘 전체를 위 45%에(11.9).
  const band = phase === "close" || building ? "back" : phase === "settle" || phase === "result" || phase === "final" ? "result" : null;
  return <div className={cx(s.root, s.friendRoot)} data-mirror-friend={data.handle} data-friend-phase={phase}>
    <SkyCanvas ref={field} mode="sky" phase="home" center={st?.sky ? { seed: st.sky.owner, halo: false } : null} answered={85} friends={friendsSky} solo={solo} band={band} />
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
      <div className={s.closeList}>{CLOSE.map(c => <button key={c.v} type="button" className={cx(s.closeOpt, s.press)} disabled={busy} onClick={() => void start(c.v)} data-closeness={c.v}>{c.label}</button>)}</div>
    </Scene> : null}
    {phase === "quiz" && q && question ? <QuizScreen q={question} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} done={qi} total={round.length} picked={picked[q.id] ?? undefined} milestone={null} busy={busy}
      onPick={level => void answer(level)} canBack={qi > 0} onBack={() => setQi(i => Math.max(0, i - 1))} sentence={q}
      at={qi + 1} head={t("{이름}에 대한 질문")} /> : null}
    {phase === "words" ? <WordsScreen title={t("{이름:을를} 잘 나타내는 말 3개를 골라 주세요")} seed={`friend:${data.handle}:${mine?.galaxySeed ?? 0}`} initial={mine?.words} button="보내기" busy={busy} onSubmit={w => void finish(w)} /> : null}
    {phase === "result" ? <ResultScene name="result" agree={agree} label={t("{이름:과와} 나의 싱크로율")} fallback={t("{이름} 하늘에 내 은하가 생겼어요")}>
      {/* 13.6: 큰 「17개 더 답하기」 · 텍스트 「여기까지 할게요」(결과 화면은 더 답할 문항이 있을 때만 온다). */}
      <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void nextRound()} data-friend-more-after>17개 더 답하기</button>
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

/** 결과 · 마지막 화면: 위 45%는 주인 하늘(띠 result), 아래에 글자 블록 하나(lead 한 줄 · 싱크로율 · 버튼). */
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
  return <section className={s.scene} data-friend-screen={name}><div className={cx(s.wrap, s.intro)}><div className={s.space} />{children}</div></section>;
}

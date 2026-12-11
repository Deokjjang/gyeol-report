"use client";
/**
 * 기록 = 결 리포트 결과지(REDESIGN-03): A 머리 · (혼자면 G) · B 요약 · C 지표(근거 보기 접힘) · D MBTI 표 · E 지도 · 유머 · F 조하리 · (첫 묶음부터 G) · 2027 신년운 카드(MAIN-02).
 * MEASURE-01 8(FREE-01 §13): 맨 위 작은 표지 넷 줄(끝낸 테스트 = 색, 안 한 테스트 = 흐리게 · 누르면 그 테스트) · 그 아래 **한 테스트만**의 결과지.
 *   ①만 끝냈으면 표지 줄 아래 한 줄 PAIR_LINE(「「나 리더형이야?」까지 하면 결 이름 · MBTI 비교가 열려요」 — ②를 하면 사라짐). 안 한 테스트의 빈 칸 · 「하러 가기」 칸은 없다(표지 줄이 그 일을 함).
 * MAIN-05 [7]: 결과지 맨 위(테스트 이름 아래)에 표지 질문의 답을 크게(coverAnswer — 이미 있는 값만). 사다리 칸 조건은 사람 수 · 사다리 안 「공유하기」는 뺐다
 *   (공유 = 머리 아이콘, 기록 첫 화면의 큰 단추는 「친구에게 물어보기」 하나). 기록 링크(/rec)에는 ④(나만 아는 나)가 없다 — 표지 칸도 셋만.
 * MAIN-02: 구조는 그대로, 느낌만 표지와 맞춘다 — 집 스타일(검정 · 표면 · 선 · 알약 단추) + 연두 포인트, 애시드는 머리 제목에서만 짧게. 아직 답하지 않은 성향은 「아직」.
 * 모델은 서버가 만든 ResultSheet 하나(src/lib/mirror/report.ts) — 글 출력(sheetToText)과 같은 값을 그린다. 화면은 보이는 모양만 정한다.
 * 글자 단계 28 / 17 / 15 / 13 · 줄간격 1.6 · 색 · 둥근 값은 mirror.module.css .root 토큰 변수만. 지난 호 목록 · 선반 · 「더 깊은 리포트」는 없앴다(R4 답: 셋 다 빼기).
 * 실시간 현황판(v3 4.1): 열 때마다 지금 반영된 값. 호 · 발행일 · 날짜는 화면에 없다.
 * 기록 링크(R8 23.1): 같은 그림(RecordSheet)을 /rec/토큰에서 읽기만으로(RecordView) — 주인 단추 없음 · 로그인 없음 · 인앱 그대로(BrowserGate 안 씀).
 * R9 24.1: 로그인 전 내 기록(Record source="guest-record" — 맨 위 로그인 안내)도 같은 그림. 예시 기록(가상 인물)은 MAIN-02에서 뺐다(덕짱 답 「흐름에서 뺌」).
 */
import { startTransition, useEffect, useState, type ReactNode } from "react";
import { FRIEND_TEST_IDS, TEST_IDS, testOf, type TestId } from "../../../data/mirror/questions";
import { BOOKS } from "../../../lib/book/product";
import {
  CELL_LABELS, chipText, COMING_SOON, COVER_OTHERS, coverAnswer, evidenceRows, FRIENDS_HIDDEN_LINE, headLine, heldText, HIDDEN_LOCKED, mbtiCellText, NEXT_TITLE, nextLeftText, PAIR_LINE, PENDING_LINE, stepText, SYNC_LOCKED,
  type Chip, type Indicator, type MapView, type Pair, type ResultSheet,
} from "../../../lib/mirror/report";
import type { RecordSheets, RecordView as RecordViewData } from "../../../lib/mirror/api";
import { mirrorApi, useHideSiteFooter } from "../client";
import { accentStyle, LOGIN_ASK, LOGIN_ASK_SUB, StateView, TestCover } from "../screens";
import { Stars } from "../Stars";
import { Footer } from "../Footer";
import { AnnualCard } from "./AnnualCard";
import s0 from "../mirror.module.css";
import r from "./record.module.css";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const BALANCED = "균형 · ";

export const ShareGlyph = () => <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.8v10M6.2 6.4 10 2.8l3.8 3.6M4.2 10.4v5.2c0 .9.7 1.6 1.6 1.6h8.4c.9 0 1.6-.7 1.6-1.6v-5.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** 기록 첫 보기: 고른 테스트(끝낸 것) → 가장 최근에 끝낸 테스트 → 끝낸 첫 테스트. */
export const recordTest = (d: Pick<RecordSheets, "tests" | "done" | "last">, want?: TestId | null): TestId | null =>
  [want ?? null, d.last, ...d.done].find((t): t is TestId => t !== null && !!d.tests[t]) ?? null;

/**
 * source: record = 로그인한 내 기록, guest-record = 로그인 전 내 기록(R9 24.1 3 — 친구 칸은 「친구 답이 모이면 …」, 공유는 로그인 안내로). lead = 결과지 위에 놓을 것(로그인 안내).
 * test = 보고 싶은 테스트(끝낸 것만 — 아니면 가장 최근), onPick = 표지를 눌렀을 때(끝낸 테스트 → 그 결과, 안 한 테스트 → 그 테스트 시작은 부르는 쪽이 정한다).
 * action = 이 화면의 큰 단추(「친구에게 물어보기」) — 결과지 끝 배너 · 푸터 위에 놓는다(RecordSheet action).
 */
export function Record({ onShare, source = "record", lead, test, onPick, action }: { onShare: () => void; source?: "record" | "guest-record"; lead?: ReactNode; test?: TestId | null; onPick?: (t: TestId) => void; action?: ReactNode }) {
  const [data, setData] = useState<RecordSheets | null | undefined>(undefined), [error, setError] = useState(""), [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    // 그리기는 끊어 가며(startTransition) — 기록을 여는 카메라 연출 중에 긴 프레임이 생기지 않게(REDESIGN-01 1.9).
    void mirrorApi<RecordSheets | { sheet: null }>(source).then(x => {
      if (!live) return;
      if (x.ok) startTransition(() => { setError(""); setData(x.data.sheet ? x.data as RecordSheets : null); });
      else setError(x.data.error ?? "불러오지 못했습니다.");
    });
    return () => { live = false; };
  }, [retry, source]);
  if (error) return <div role="alert"><StateView name="record-error" line={error} action={{ label: "다시 불러오기", onClick: () => setRetry(x => x + 1) }} /></div>;
  if (data === undefined) return <p className={r.loading} role="status" data-record-loading>불러오는 중</p>;
  const view = data ? recordTest(data, test) : null;
  if (!data || !view) return <p className={r.loading} data-record-empty>테스트 하나를 다 답하면 결과지가 열려요.</p>;
  const sheet = data.tests[view]!;
  return <>
    <RecordCovers done={data.done} current={view} onPick={onPick} />
    {view === 1 && data.done.includes(1) && !data.done.includes(2) ? <PairLine onPick={onPick} /> : null}
    {lead}
    <RecordSheet key={view} sheet={sheet} onShare={onShare} action={action} />
  </>;
}

/**
 * 기록 맨 위 표지 넷 줄(FREE-01 §13): ① ② ③ · 나만 아는 나. 끝낸 테스트는 색이 차 있고 안 한 테스트는 흐리게 — 숫자 · 「미완성」 말 없음.
 * onPick이 없으면(기록 링크) 끝낸 테스트만 누를 수 있다(보는 결과 바꾸기) — 안 한 테스트는 흐린 그림만. 기록 링크에는 ④ 칸이 아예 없다(MAIN-05 [7] — 주인만 보는 테스트).
 */
export function RecordCovers({ done, current, onPick, view }: { done: readonly TestId[]; current: TestId; onPick?: (t: TestId) => void; /** 기록 링크: 끝낸 테스트 결과로만 바꾼다. */ view?: (t: TestId) => void }) {
  return <nav className={s0.covers} aria-label="테스트" data-record-covers>
    {(onPick ? TEST_IDS : FRIEND_TEST_IDS).map(t => {
      const has = done.includes(t), go = onPick ? () => onPick(t) : has && view ? () => view(t) : undefined;
      return <button key={t} type="button" className={cx(s0.coverTile, go && s0.press)} data-cover-test={t} data-done={has ? "1" : "0"} aria-current={t === current ? "true" : undefined} disabled={!go} onClick={go}>
        <TestCover test={t} /><small>{testOf(t).title}</small>
      </button>;
    })}
  </nav>;
}
/** ①만 끝냈을 때 표지 줄 아래 한 줄(FREE-01 §13) — 누르면 ② 소개(주인만). ②를 하면 사라진다. */
function PairLine({ onPick }: { onPick?: (t: TestId) => void }) {
  return onPick
    ? <button type="button" className={cx(s0.pairLine, r.pairGo)} onClick={() => onPick(2)} data-pair-line>{PAIR_LINE} ›</button>
    : <p className={s0.pairLine} data-pair-line>{PAIR_LINE}</p>;
}

/** 로그인 전 기록 맨 위 로그인 안내(24.1 4): 「공유하거나 친구 답을 받으려면 로그인이 필요해요」 · 「로그인하기」. */
export function GuestLoginCard({ onLogin }: { onLogin: () => void }) {
  return <section className={r.loginCard} data-guest-login>
    <b>{LOGIN_ASK}</b>
    <p className={r.sub}>{LOGIN_ASK_SUB}</p>
    <button className={cx(s0.cta, s0.press)} type="button" onClick={onLogin} data-guest-login-go>로그인하기</button>
  </section>;
}

/**
 * 결과지 그림 하나(주인 기록 · 기록 링크가 같이 쓴다). onShare가 없으면 링크로 보는 화면(R8 23.1): 주인 전용(다음 단계 사다리 · 반영 대기 줄)은 그리지 않는다.
 * friendsHidden = 반영된 친구 3명 전 — 서버가 친구 답 없이 그린 결과지를 주고, 친구 부분(싱크로율 · 친구가 본 대표 결 · 나/친구 비교 · 친구만 고른 단어) 자리에 안내 한 줄.
 * action = 이 화면의 큰 단추(MAIN-05 [5]): 결과지 끝 → 큰 단추 → 배너 → 푸터 순서. 푸터가 맨 아래.
 */
export function RecordSheet({ sheet: s, onShare, friendsHidden = false, action }: { sheet: ResultSheet; onShare?: () => void; friendsHidden?: boolean; action?: ReactNode }) {
  // 친구 3명 전 안내(R9 24.7): 머리에 한 번만(R8은 머리 · 요약 · 지표 세 곳).
  const h = s.head, hiddenLine = (at: string) => <p className={r.sub} data-friends-hidden={at}>{FRIENDS_HIDDEN_LINE}</p>, answer = coverAnswer(s);
  // 한 테스트 보기(MEASURE-01 8): ④는 친구에게 묻지 않아 숫자 칸 · 반영 줄이 없다. 지도 · 유머는 그 테스트 것만.
  const solo = s.scope === 4, inScope = (t: TestId) => s.scope === undefined || s.scope === t;
  const maps = [inScope(1) ? <MapBox key="attach" title="가까운 관계" m={s.maps.attach} /> : null, inScope(4) ? <MapBox key="focus" title="나만 아는 나" m={s.maps.focus} /> : null].filter(Boolean);
  return <div className={r.record} data-record data-sheet-stage={s.stage} data-sheet-scope={s.scope} data-record-viewer={onShare ? undefined : friendsHidden ? "hidden" : "open"}>
    {/* A. 머리 */}
    <header className={r.head} data-sheet-head>
      {s.scope ? <p className={r.kicker} data-record-test={s.scope}>{testOf(s.scope).title}</p> : null}
      {/* 표지 질문의 답(MAIN-05 [7]): 테스트 이름 바로 아래 크게 · 친구 값이 열렸으면 작은 한 줄. */}
      {answer ? <div className={r.answer} data-sheet-answer={s.scope}><b>{answer.self}</b>{answer.others ? <small data-sheet-answer-others>{COVER_OTHERS} — {answer.others}</small> : null}</div> : null}
      <h2 className={r.title} data-record-title>{h.name}의 결 리포트</h2>
      {friendsHidden && !solo ? hiddenLine("head") : solo ? null : <div className={r.nums}>
        <div className={r.num} data-num="agreement">{h.agreement !== null ? <b>{h.agreement}%</b> : <span className={r.numWait}>{SYNC_LOCKED}</span>}<small>싱크로율</small></div>
        <div className={r.num} data-num="friends"><b>{h.friends}명</b><small>친구</small></div>
        <div className={r.num} data-num="answers"><b>{h.answers}개</b><small>친구 답</small></div>
      </div>}
      {/* 반영을 기다리는 친구 답(4.1 · 5장): 숫자 칸 바로 아래 한 줄 — 공유를 부르는 줄이기도 하다(주인만). */}
      {onShare && h.pending ? <p className={r.pending} data-pending-line>{PENDING_LINE}</p> : null}
      {friendsHidden && !solo ? null : <p className={r.sub} data-head-line>{headLine(s)}</p>}
    </header>
    {onShare && s.next?.top ? <Next s={s} /> : null}

    {/* B. 요약 */}
    <section className={r.card} data-sheet-summary>
      <Row label="대표 결"><Chips list={s.summary.top} /></Row>
      {s.summary.topOthers ? <Row label="친구들이 본 대표 결"><Chips list={s.summary.topOthers} /></Row> : null}
      {s.summary.types.length ? <Row label="유형"><div className={r.chips}>{s.summary.types.map(t => <span key={t.label} className={r.typeChip} data-type-chip={t.label}><small>{t.label}</small>{t.value}</span>)}</div></Row> : null}
      {s.summary.words ? <Row label="친구들이 가장 많이 고른 말">{s.summary.words.length ? <Chips list={s.summary.words} /> : <p className={r.sub}>아직 고른 말이 없어요</p>}</Row> : null}
      {s.summary.split ? <Row label="가장 크게 갈린 3개">{s.summary.split.length ? <Pairs list={s.summary.split} /> : <p className={r.sub}>20점 넘게 갈린 면이 없어요</p>}</Row> : null}
      {s.summary.same ? <Row label="가장 같게 본 3개">{s.summary.same.length ? <Pairs list={s.summary.same} /> : <p className={r.sub}>같게 본 면이 아직 없어요</p>}</Row> : null}
      <div className={r.names}>
        {/* 이름 아래 한 줄(R7 22.2b): 이름마다 두 문장. */}
        {s.summary.names.self ? <p data-name-self>내가 본 나 — {s.summary.names.self}</p> : null}
        {s.summary.names.self && s.summary.names.selfLine ? <p className={r.nameLine} data-name-line="self">{s.summary.names.selfLine}</p> : null}
        {s.summary.names.others ? <p data-name-others>남이 본 나 — {s.summary.names.others}</p> : null}
        {s.summary.names.others && s.summary.names.othersLine ? <p className={r.nameLine} data-name-line="others">{s.summary.names.othersLine}</p> : null}
      </div>
    </section>

    {/* C. 지표(그 테스트의 성향 — ① 7 · ② 6 · ③ ④ 5) */}
    <section className={r.part} data-sheet-indicators>
      <h3>{s.indicators.length}개 지표</h3>
      {groups(s.indicators).map(([g, list]) => <div key={g} className={r.group} data-group={g}>
        <h4>{g}</h4>
        {list.map(x => <IndicatorView key={x.facet} x={x} />)}
      </div>)}
    </section>

    {/* D. MBTI(① · ② 둘 다 끝냈을 때 그 두 테스트 보기에서만): 나온 칸만 채우고 빈 칸은 비워 둔다. */}
    {s.mbti.shown !== false ? <section className={r.part} data-sheet-mbti>
      <h3>MBTI 비교</h3>
      <table className={r.table}>
        <thead><tr><th /><th>입력</th><th>내 답</th>{s.mbti.friendsOpen ? <th>친구 답</th> : null}</tr></thead>
        <tbody>{s.mbti.rows.map(row => <tr key={row.axis} data-mbti-row={row.axis}>
          <th>{row.axis}</th><td>{row.input ?? ""}</td><td>{row.self ? mbtiCellText(row.self) : ""}</td>{s.mbti.friendsOpen ? <td>{row.others ? mbtiCellText(row.others) : ""}</td> : null}
        </tr>)}</tbody>
      </table>
      <div className={r.mbtiBig} data-mbti-big>
        {s.mbti.input ? <p><small>입력</small><b>{s.mbti.input}</b></p> : null}
        {s.mbti.self ? <p><small>내 답</small><b>{s.mbti.self}</b></p> : null}
        {s.mbti.others ? <p><small>친구</small><b>{s.mbti.others}</b></p> : null}
      </div>
      <p className={r.sub} data-mbti-note>{s.mbti.note}</p>
    </section> : null}

    {/* E. 지도(① 가까운 관계 · ④ 나만 아는 나) · 유머(③) — 그 테스트 것만 */}
    {maps.length ? <section className={r.part} data-sheet-maps>
      <h3>지도</h3>
      {maps}
    </section> : null}
    {inScope(3) ? <section className={r.part} data-sheet-humor>
      <h3>유머</h3>
      <div className={r.humor} data-humor>
        <h4>유머{s.humor.style ? <em className={r.chip}>{s.humor.style}</em> : s.humor.bars.every(b => b.self === null) ? <em className={r.chip} data-not-yet="humor">아직</em> : null}{s.humor.othersStyle ? <em className={r.chip}>친구 {s.humor.othersStyle}</em> : null}</h4>
        {s.humor.bars.map(b => <div key={b.facet} className={r.humorRow}>
          <span className={r.humorName}>{b.name}</span>
          <Bar low={b.low} high={b.high} self={b.self} others={b.others} />
        </div>)}
      </div>
    </section> : null}

    {/* F. 조하리 */}
    {s.johari ? <section className={r.part} data-sheet-johari>
      <h3>낱말 격자</h3>
      <div className={r.johari}>
        {/* 21.6: 이름은 고른 사람으로 — 「나만 아는 나」(15문항 이름)와 겹치지 않는다. 아무도 안 고른 단어 칸은 없앴다. 세로로 쌓고 칸마다 내용만큼.
            MAIN-04 1: 친구들만 고른 단어는 많이 고른 순 6개 + 「더 보기」. */}
        <JCell title="같이 고른 단어" list={s.johari.open} />
        <JCell title="친구들만 고른 단어" list={s.johari.blind} cap={JOHARI_CAP} />
        <JCell title="나만 고른 단어" list={s.johari.hidden} />
      </div>
    </section> : null}

    {onShare && s.next && !s.next.top ? <Next s={s} /> : null}

    {action}
    {/* 기록 → 신년운(MAIN-02 · m_rec_annual): 큰 단추 아래 하나 — 떠 있거나 따라다니지 않는다. */}
    <AnnualCard />
    {/* 기록 끝 작은 한 줄(MAIN-03 4): 약관 · 처리방침 · 문의. */}
    <Footer kind="mini" />
  </div>;
}

/**
 * 기록 링크로 보는 화면(/rec/토큰, R8 23.1): 위 「OO의 결 리포트」(결과지 머리) · 가운데 결과지(읽기만, 지금 값) · 아래 「나도 해 보기」(시작 화면) · 「OO에게 답해 주기」(친구 링크, 답 받기를 껐으면 없음).
 * 결과지는 /api/mirror/record-view에서 받는다(친구 링크와 같은 폭주 제한). 뒤로 · 공유 · 설정 · 다시 하기 같은 주인 단추는 없다.
 */
export function RecordView({ token, name, handle, receiving, appPath }: { token: string; name: string; handle: string; receiving: boolean; appPath: string }) {
  useHideSiteFooter();
  const [view, setView] = useState<RecordViewData | null | undefined>(undefined), [error, setError] = useState(""), [retry, setRetry] = useState(0), [pick, setPick] = useState<TestId | null>(null);
  useEffect(() => {
    let live = true;
    void mirrorApi<RecordViewData>("record-view", { query: `?t=${encodeURIComponent(token)}` }).then(x => {
      if (!live) return;
      if (x.ok) startTransition(() => { setError(""); setView(x.data); });
      else if (x.status === 404) setView(null);
      else setError(x.data.error ?? "불러오지 못했습니다.");
    });
    return () => { live = false; };
  }, [token, retry]);
  const body = error ? <div role="alert"><StateView name="record-error" line={error} action={{ label: "다시 불러오기", onClick: () => setRetry(x => x + 1) }} /></div>
    : view === undefined ? <p className={r.loading} role="status" data-record-loading>불러오는 중</p>
      : view === null ? <p className={r.loading} data-record-missing>없는 주소예요.</p>
        : null;
  // 큰 단추(MAIN-05 [5]): 결과지가 있으면 결과지 끝 배너 · 푸터 위(RecordSheet action), 없으면(불러오는 중 · 오류 · 없는 주소) 그 아래.
  const cta = <div className={r.viewerCta} data-record-view-cta>
    <a className={cx(s0.cta, s0.press)} href={appPath} data-record-try>나도 해 보기</a>
    {receiving && view !== null ? <a className={cx(s0.btn2, s0.press)} href={`/@${handle}`} data-record-answer>{name}에게 답해 주기</a> : null}
  </div>;
  return <div className={s0.root} style={accentStyle(view ? recordTest(view, pick) : 1)}><Stars className={s0.stars} /><section className={s0.page} aria-label={`${name}의 결 리포트`} data-record-view>
    <div className={s0.pg}>
      {body ?? <RecordLinkBody view={view!} pick={pick} onPick={setPick} action={cta} />}
      {body ? cta : null}
    </div>
  </section></div>;
}

/** 기록 링크 본문: 주인 기록과 같은 표지 줄(끝낸 테스트만 눌러 바꿔 본다) · 한 테스트 결과지. */
function RecordLinkBody({ view, pick, onPick, action }: { view: RecordViewData; pick: TestId | null; onPick: (t: TestId) => void; action: ReactNode }) {
  const t = recordTest(view, pick);
  if (!t) return <><p className={r.loading} data-record-missing>없는 주소예요.</p>{action}</>;
  return <><RecordCovers done={view.done} current={t} view={onPick} /><RecordSheet key={t} sheet={view.tests[t]!} friendsHidden={view.friendsHidden} action={action} /></>;
}

function groups(list: readonly Indicator[]): [string, Indicator[]][] {
  const out: [string, Indicator[]][] = [];
  for (const x of list) { const last = out.at(-1); if (last && last[0] === x.group) last[1].push(x); else out.push([x.group, [x]]); }
  return out;
}
const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className={r.row}><p className={r.rowLabel}>{label}</p>{children}</div>;
const Chips = ({ list }: { list: readonly Chip[] }) => <div className={r.chips}>{list.map(c => <span key={c.label} className={cx(r.chip, c.mine && r.chipMine)}>{chipText(c)}</span>)}</div>;
const Pairs = ({ list }: { list: readonly Pair[] }) => <ul className={r.pairs}>{list.map(x => <li key={x.facet}><b>{x.name}</b><span>○ 나 {x.self}</span><span>● 친구 {x.others}</span></li>)}</ul>;

/** 1장 표기: 「균형」은 칩, 나머지는 「사람 속에서 충전 74%」. */
function LeanText({ label, balanced }: { label: string; balanced: boolean }) {
  return balanced ? <><em className={r.chip}>균형</em>{label.slice(BALANCED.length)}</> : <>{label}</>;
}

/** 막대: 양 끝 극 이름 · 가운데 50 눈금 · ○ 나 · ● 친구들. */
function Bar({ low, high, self, others }: { low: string; high: string; self: number | null; others: number | null }) {
  return <div className={r.bar}>
    <div className={r.track} aria-hidden="true">
      <i className={r.tick} />
      {self !== null ? <i className={r.me} style={{ left: `${self}%` }} /> : null}
      {others !== null ? <i className={r.them} style={{ left: `${others}%` }} /> : null}
    </div>
    <div className={r.ends}><span>{low}</span><span>{high}</span></div>
  </div>;
}

function IndicatorView({ x }: { x: Indicator }) {
  const rows = evidenceRows(x);
  return <article className={r.ind} data-indicator={x.facet}>
    <header className={r.indHead}>
      <b>{x.name}</b>
      {x.chip && !x.selfBalanced ? <em className={r.chip} data-type={x.facet}>{x.chip}</em> : null}
    </header>
    <Bar low={x.low} high={x.high} self={x.self} others={x.others} />
    <p className={r.values}>
      <span>○ 나 {x.selfLabel ? <LeanText label={x.selfLabel} balanced={x.selfBalanced} /> : x.self === null ? <span data-not-yet={x.facet}>아직</span> : "-"}</span>
      {x.othersLabel ? <span>● 친구 <LeanText label={x.othersLabel} balanced={x.othersBalanced} />{x.othersChip && !x.othersBalanced ? <em className={r.chip}>{x.othersChip}</em> : null}</span> : null}
    </p>
    {x.lines.map(t => <p key={t} className={r.body}>{t}</p>)}
    {rows.length ? <details className={r.why} data-why={x.facet}>
      <summary>근거 보기</summary>
      <div className={r.whyBody}>
        {/* 근거 한 칸(19.9): 문항 · A/B 보기 · 4칸. 내 답 = 그 칸 테두리. 칸 숫자는 그 문항에 친구 3명 이상일 때만 · 친구 값이 안 열린 면은 친구 줄 없음. */}
        <ul className={r.evidence}>{rows.map(e => {
          const held = heldText(e);
          return <li key={e.id} className={r.ev} data-evidence={e.id} data-dist={e.friends ? (e.friends.dist ? "open" : "held") : undefined}>
            <span className={r.evQ}>{e.situation}</span>
            <p className={r.ab}><small>A</small>{e.a}</p><p className={r.ab}><small>B</small>{e.b}</p>
            <div className={r.cells}>{CELL_LABELS.map((k, i) => <p key={k} className={e.mine === i ? r.cellMine : undefined} data-evidence-cell={i} data-mine={e.mine === i ? "1" : undefined}>
              {e.friends?.dist ? <b>{e.friends.dist[i]}</b> : null}<small>{k}</small>{e.mine === i ? <span className={r.sr}>내 답</span> : null}
            </p>)}</div>
            {held ? <p className={r.sub} data-evidence-held>{held}</p> : null}
          </li>;
        })}</ul>
        {x.mineFact ? <p className={r.fact} data-fact="mine">{x.mineFact}</p> : null}
        {x.friendFact ? <p className={r.fact} data-fact="friends">{x.friendFact}</p> : null}
      </div>
    </details> : null}
  </article>;
}

/** 2×2 지도: 칸 이름(2.2 표) · 가운데 띠(41~59 = M — measure.ts leanOf, 하나만 M이면 「두 칸 사이」(R7 22.1) · 둘 다 M이면 「균형」) · ○ 나 · ● 친구들. 가로 = 첫 면, 세로 = 둘째 면(위가 높음). */
function MapBox({ title, m }: { title: string; m: MapView | null }) {
  if (!m) return <div className={r.map} data-map={title}><h4>{title}</h4><p className={r.sub}>{HIDDEN_LOCKED}</p></div>;
  return <div className={r.map} data-map={title}>
    <h4>{title}{m.selfType ? <em className={r.chip}>{m.selfType}</em> : null}{m.othersType ? <em className={r.chip}>친구 {m.othersType}</em> : null}</h4>
    <div className={r.plane} aria-label={`${title} 지도`}>
      <i className={r.bandX} /><i className={r.bandY} />
      <span className={cx(r.q, r.qLH)}>{m.cells.LH}</span><span className={cx(r.q, r.qHH)}>{m.cells.HH}</span>
      <span className={cx(r.q, r.qLL)}>{m.cells.LL}</span><span className={cx(r.q, r.qHL)}>{m.cells.HL}</span>
      {/* 점 판: 지도 안쪽으로 점 반지름만큼 들인 상자 — 0 · 100 점이 잘리지 않고 점 가운데는 0~100에 그대로 맞는다(19.9). */}
      <div className={r.dots} data-map-dots>
        {m.self ? <i className={r.me} style={{ left: `${m.self.x}%`, top: `${100 - m.self.y}%` }} /> : null}
        {m.others ? <i className={r.them} style={{ left: `${m.others.x}%`, top: `${100 - m.others.y}%` }} /> : null}
      </div>
    </div>
    <p className={r.axis}><span>가로 {m.x.name}: {m.x.low} → {m.x.high}</span><span>세로 {m.y.name}: {m.y.low} → {m.y.high}</span></p>
  </div>;
}

/** 친구들만 고른 단어 칸에 처음 보이는 수(MAIN-04 1) — 넘으면 「더 보기」로 나머지를 편다. */
export const JOHARI_CAP = 6;
function JCell({ title, list, cap }: { title: string; list: readonly Chip[]; cap?: number }) {
  const [all, setAll] = useState(false), shown = cap && !all ? list.slice(0, cap) : list;
  return <div className={r.jcell} data-johari={title}><h4>{title}</h4>
    {list.length ? <Chips list={shown} /> : <p className={r.sub}>없음</p>}
    {shown.length < list.length ? <button type="button" className={r.jmore} onClick={() => setAll(true)} data-johari-more={list.length - shown.length}>더 보기</button> : null}
  </div>;
}

/**
 * G. 다음에 열리는 것: 사다리 칸(지금 단계 켬 — 칸 조건은 「친구 n명」) · 다음 칸까지 남은 친구 수. MAIN-05 [7]: 안에 있던 큰 「공유하기」는 뺐다 —
 * 공유는 머리 아이콘, 큰 단추는 기록 첫 화면의 「친구에게 물어보기」 하나(MirrorApp homeAsk).
 */
function Next({ s }: { s: ResultSheet }) {
  const n = s.next!;
  return <section className={r.card} data-sheet-next={n.top ? "top" : "bottom"}>
    <p className={r.bridgeTitle}>{NEXT_TITLE}</p>
    <ol className={r.ladder}>{n.steps.map(x => <li key={x.at} className={cx(x.open && r.on)} data-step={x.at} data-people={x.people} data-open={x.open ? "1" : "0"}><b>{stepText(x)}</b><span>{x.label}</span></li>)}</ol>
    <p className={r.sub} data-next-left>{nextLeftText(n)}</p>
  </section>;
}

/** 기록 → 2027 신년운(MAIN-02 · m_rec_annual): 카드는 AnnualCard.tsx(친구 화면도 같은 카드 — 세지 않음). */
export { AnnualCard };

/**
 * 리포트 배너(21.7 — 19.10을 대신한다): 설정 「내 리포트」가 비었을 때(MeApp). 결과지 맨 아래는 2027 카드로 바꿨다(MAIN-02). 누르는 동작 · 시트 없이 놓인 정적인 배너 하나(눈도장).
 * 우리 책 표지 모양(서재의 표지와 같은 색 · 글자 배치)을 쓴다: 표지 한 권(종합) + 글(시안 A — R7 22.8-17에서 B 「여러 권」 시안은 지웠다).
 */
export function ComingSoonBanner() {
  const text = <div className={r.soonText}>
    <small className={r.soonTag}>{COMING_SOON.tag}</small>
    <b className={r.soonTitle}>{COMING_SOON.title}</b>
    <p className={r.soonLine}>{COMING_SOON.line}</p>
    <p className={r.soonMore}>{COMING_SOON.more}</p>
  </div>;
  return <section className={r.soon} aria-label={`${COMING_SOON.tag} · ${COMING_SOON.title}`} data-coming-soon="cover">
    <Cover book={BOOKS[0]} title={"나의\n모든 결"} />{text}
  </section>;
}
/** 책 표지(서재 LibraryHome과 같은 배치 — 결리포트 · 제목 · PERSONAL EDITION, 책 색 그대로). 그림이라 읽기 도구에는 숨긴다. */
function Cover({ book, title }: { book: typeof BOOKS[number]; title?: string }) {
  return <div className={r.cover} style={{ background: book.color, color: book.ink }} aria-hidden="true" data-token-skip="book-cover">
    <small>결리포트</small><strong>{title ?? book.title}</strong><small>PERSONAL EDITION</small>
  </div>;
}

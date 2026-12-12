"use client";
/**
 * 기록 = 결 리포트 결과지(REDESIGN-03) — MAIN-05.1 [2]: 테스트별 보기 없이 **한 장**. 차례: 숫자 칸(싱크로율 · 친구 · 친구 답) → 요약(맨 위 결 이름 크게 + 이름 아래 한 줄 — MAIN-05.2 [6])
 *   → 성향(테스트 ① ② ③ ④ 묶음 · 질문 차례, 묶음마다 그 테스트 색) → MBTI → 지도 → 고른 단어 → (사다리) → 큰 단추 「친구에게 물어보기」 → 2027 배너. 푸터 없음.
 * 주인만: ④ 성향 · 「나만 아는 나」 지도(④를 안 했으면 HIDDEN_LOCKED), 안 한 테스트 묶음 자리에 NOT_YET_LINE + 「하러 가기」, ① · ② 중 안 한 게 있으면 결 이름 자리에 pairLine.
 *   친구 답이 모자라 잠긴 곳(숫자 칸 · 테스트 묶음 끝 · MBTI)의 기존 안내 줄 끝에 작은 「물어보기」(다 열리면 사라짐). ①②③을 하나도 안 끝냈으면(④만) 숫자 칸 · 물어보기가 없다.
 * 기록 링크(/rec — R8 23.1): 같은 그림(RecordSheet)을 읽기만으로 — ④ · 「하러 가기」 · pairLine · 사다리 · 물어보기 없음, 요약은 주인과 같다.
 * MAIN-02: 집 스타일(검정 · 표면 · 선 · 알약 단추) + 연두 포인트, 애시드는 머리 제목에서만 짧게. 모델은 서버가 만든 ResultSheet 하나(report.ts) — 글 출력(sheetToText)과 같은 값.
 * 글자 단계 28 / 17 / 15 / 13 · 줄간격 1.6 · 색 · 둥근 값은 mirror.module.css .root 토큰 변수만. 실시간 현황판(v3 4.1): 열 때마다 지금 반영된 값. 호 · 발행일 · 날짜는 화면에 없다.
 * R9 24.1: 로그인 전 내 기록(Record source="guest-record" — 맨 위 로그인 안내)도 같은 그림(물어보기 · 하러 가기는 부르는 쪽이 로그인 안내로).
 */
import { startTransition, useEffect, useState, type ReactNode } from "react";
import { testOf, type TestId } from "../../../data/mirror/questions";
import { BOOKS } from "../../../lib/book/product";
import {
  asksFriends, CELL_LABELS, chipText, COMING_SOON, evidenceRows, FRIENDS_HIDDEN_LINE, headLine, heldText, HIDDEN_LOCKED, mbtiCellText, NEXT_TITLE, nextLeftText, NOT_YET_LINE, pairLine, PENDING_LINE, stepText, SYNC_LOCKED, testGroups,
  type Chip, type Indicator, type MapView, type Pair, type ResultSheet,
} from "../../../lib/mirror/report";
import type { RecordSheets, RecordView as RecordViewData } from "../../../lib/mirror/api";
import { mirrorApi, useHideSiteFooter } from "../client";
import { accentStyle, LOGIN_ASK, LOGIN_ASK_SUB, StateView, TestCover } from "../screens";
import { Stars } from "../Stars";
import { AnnualCard } from "./AnnualCard";
import s0 from "../mirror.module.css";
import r from "./record.module.css";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const BALANCED = "균형 · ";

export const ShareGlyph = () => <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.8v10M6.2 6.4 10 2.8l3.8 3.6M4.2 10.4v5.2c0 .9.7 1.6 1.6 1.6h8.4c.9 0 1.6-.7 1.6-1.6v-5.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** 주인 기록의 할 일(MAIN-05.1 [2] · [3]): ask = 큰 단추와 같은 물어보기, askTest = 그 테스트 공유 카드, start = 안 한 테스트 하러 가기(/mind?test=N). */
export type RecordOwner = { ask: () => void; askTest: (t: 1 | 2 | 3) => void; start: (t: TestId) => void };

/**
 * source: record = 로그인한 내 기록, guest-record = 로그인 전 내 기록(R9 24.1 3 — 친구 칸은 「친구 답이 모이면 …」). lead = 결과지 위에 놓을 것(로그인 안내).
 * action = 이 화면의 큰 단추(「친구에게 물어보기」) — 결과지 끝, 2027 배너 위.
 */
export function Record({ source = "record", lead, owner, action }: { source?: "record" | "guest-record"; lead?: ReactNode; owner: RecordOwner; action?: ReactNode }) {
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
  if (!data) return <p className={r.loading} data-record-empty>테스트 하나를 다 답하면 결과지가 열려요.</p>;
  return <>{lead}<RecordSheet sheet={data.sheet} owner={owner} action={action} /></>;
}

/**
 * 친구에게 물어보기 목록(MAIN-05.1 [3]): 끝낸 ① ② ③이 둘 이상일 때 — 작은 표지 + 테스트 이름(그 테스트 색) · 제목 문구 없이 닫기만. 누르면 그 테스트 공유 카드.
 * 표지는 작게 한 줄로 나란히(MAIN-05.2 [3] — 셋이면 셋, 둘이면 둘). ④는 없다.
 */
export function AskList({ tests, onPick, onClose }: { tests: readonly (1 | 2 | 3)[]; onPick: (t: 1 | 2 | 3) => void; onClose: () => void }) {
  return <div className={s0.askBack} onClick={onClose} role="presentation" data-ask-list>
    <section className={s0.askSheet} role="dialog" aria-modal="true" aria-label="친구에게 물어보기" onClick={e => e.stopPropagation()}>
      <nav className={s0.askTiles} aria-label="테스트">
        {tests.map(t => <button key={t} type="button" className={cx(s0.coverTile, s0.press)} style={accentStyle(t)} onClick={() => onPick(t)} data-ask-test={t}>
          <TestCover test={t} /><small>{testOf(t).title}</small>
        </button>)}
      </nav>
      <button className={s0.link} type="button" onClick={onClose} data-ask-list-close>닫기</button>
    </section>
  </div>;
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
 * 결과지 그림 하나(주인 기록 · 기록 링크가 같이 쓴다). owner가 없으면 링크로 보는 화면(R8 23.1): 주인 전용(사다리 · 반영 대기 줄 · ④ · 하러 가기 · pairLine · 물어보기)은 그리지 않는다.
 * friendsHidden = 반영된 친구 3명 전 — 서버가 친구 답 없이 그린 결과지를 주고, 친구 부분 자리에 안내 한 줄(머리에 한 번).
 */
export function RecordSheet({ sheet: s, owner, friendsHidden = false, action, annual = "m_rec_annual" }: { sheet: ResultSheet; owner?: RecordOwner; friendsHidden?: boolean; action?: ReactNode; annual?: "m_rec_annual" | "m_friend_annual" }) {
  const h = s.head, tests = s.tests ?? [], asks = asksFriends(s), did = (t: TestId) => s.tests === undefined || tests.includes(t);
  /** 중간 유도: 잠긴 곳의 기존 안내 줄 끝 작은 「물어보기」(주인 · 친구에게 묻는 테스트를 끝냈을 때만). */
  const askLink = (go: () => void, at: string) => owner && asks ? <>{" "}<button type="button" className={r.askLink} onClick={go} data-ask-link={at}>물어보기</button></> : null;
  // 기록 링크는 끝낸 테스트 묶음만(④는 서버가 이미 뺐다). 주인은 안 한 테스트 묶음도 자리를 둔다(NOT_YET_LINE + 하러 가기).
  const groups = testGroups(s).filter(g => owner || did(g.test));
  const count = groups.filter(g => did(g.test)).reduce((n, g) => n + g.list.length, 0);
  const missing = owner ? pairLine(tests) : null;
  const maps = [did(1) && s.maps.attach ? <MapBox key="attach" title="가까운 관계" m={s.maps.attach} /> : null, owner ? <MapBox key="focus" title="나만 아는 나" m={did(4) ? s.maps.focus : null} /> : null].filter(Boolean);
  return <div className={r.record} data-record data-sheet-stage={s.stage} data-record-viewer={owner ? undefined : friendsHidden ? "hidden" : "open"}>
    {/* 1. 숫자 칸(친구에게 묻는 테스트를 끝냈을 때만) */}
    <header className={r.head} data-sheet-head>
      <h2 className={r.title} data-record-title>{h.name}의 결 리포트</h2>
      {!asks ? null : friendsHidden ? <p className={r.sub} data-friends-hidden="head">{FRIENDS_HIDDEN_LINE}</p> : <div className={r.nums}>
        <div className={r.num} data-num="agreement">{h.agreement !== null ? <b>{h.agreement}%</b> : <span className={r.numWait}>{SYNC_LOCKED}{owner ? askLink(owner.ask, "agreement") : null}</span>}<small>싱크로율</small></div>
        <div className={r.num} data-num="friends"><b>{h.friends}명</b><small>친구</small></div>
        <div className={r.num} data-num="answers"><b>{h.answers}개</b><small>친구 답</small></div>
      </div>}
      {/* 반영을 기다리는 친구 답(4.1 · 5장): 숫자 칸 바로 아래 한 줄(주인만). */}
      {owner && h.pending ? <p className={r.pending} data-pending-line>{PENDING_LINE}</p> : null}
      {friendsHidden && asks ? null : <p className={r.sub} data-head-line>{headLine(s)}</p>}
    </header>
    {owner && s.next?.top ? <Next s={s} /> : null}

    {/* 2. 요약(끝낸 ① ② ③으로 — ④ 안 섞음). 맨 위에 결 이름 크게 + 이름 아래 한 줄(MAIN-05.2 [6]) — 남이 본 이름이 열렸으면 그 아래.
         ① · ② 중 안 한 게 있으면 그 자리에 pairLine(주인만 — 기록 링크는 이름도 pairLine도 없음). */}
    <section className={r.card} data-sheet-summary>
      {s.summary.names.self || missing ? <div className={r.names} data-sheet-names>
        {s.summary.names.self ? <NameView label="내가 본 나" name={s.summary.names.self} line={s.summary.names.selfLine} who="self" /> : null}
        {s.summary.names.others ? <NameView label="남이 본 나" name={s.summary.names.others} line={s.summary.names.othersLine} who="others" /> : null}
        {missing ? <p className={r.pairLine} data-pair-line>{missing}</p> : null}
      </div> : null}
      {asks ? <>
        <Row label="대표 결"><Chips list={s.summary.top} /></Row>
        {s.summary.topOthers ? <Row label="친구들이 본 대표 결"><Chips list={s.summary.topOthers} /></Row> : null}
        {s.summary.types.length ? <Row label="유형"><div className={r.chips}>{s.summary.types.map(t => <span key={t.label} className={r.typeChip} data-type-chip={t.label}><small>{t.label}</small>{t.value}</span>)}</div></Row> : null}
        {s.summary.words ? <Row label="친구들이 가장 많이 고른 말">{s.summary.words.length ? <Chips list={s.summary.words} /> : <p className={r.sub}>아직 고른 말이 없어요</p>}</Row> : null}
        {s.summary.split ? <Row label="가장 크게 갈린 3개">{s.summary.split.length ? <Pairs list={s.summary.split} /> : <p className={r.sub}>20점 넘게 갈린 면이 없어요</p>}</Row> : null}
        {s.summary.same ? <Row label="가장 같게 본 3개">{s.summary.same.length ? <Pairs list={s.summary.same} /> : <p className={r.sub}>같게 본 면이 아직 없어요</p>}</Row> : null}
      </> : null}
    </section>

    {/* 3. 성향: 테스트 ① ② ③ ④ 묶음 · 질문 차례 — 묶음 머리 · 막대는 그 테스트 색 */}
    <section className={r.part} data-sheet-indicators>
      <h3>{count}개 지표</h3>
      {groups.map(g => <div key={g.test} className={r.group} style={accentStyle(g.test)} data-test-group={g.test} data-done={did(g.test) ? "1" : "0"}>
        <h4 className={r.groupHead}>{testOf(g.test).title}</h4>
        {!did(g.test) ? <p className={r.notYet} data-not-yet-test={g.test}>{g.test === 4 ? HIDDEN_LOCKED : NOT_YET_LINE}{owner ? <>{" "}<a className={r.askLink} href={`/mind?test=${g.test}`} onClick={e => { e.preventDefault(); owner.start(g.test); }} data-start-test={g.test}>하러 가기</a></> : null}</p> : <>
          {g.list.map(x => <IndicatorView key={x.facet} x={x} />)}
          {/* 테스트별 답(유머 막대 · 대표 스타일)은 그 테스트 묶음 안에만. */}
          {g.test === 3 ? <HumorBox s={s} /> : null}
          {/* 친구 값이 아직 안 열린 성향이 남은 묶음 끝: 기존 안내 줄 + 「물어보기」 → 그 테스트 카드. */}
          {owner && g.test !== 4 && g.list.some(x => x.others === null) ? <p className={r.groupLocked} data-group-locked={g.test}>{NEXT_TITLE}{askLink(() => owner.askTest(g.test as 1 | 2 | 3), `test-${g.test}`)}</p> : null}
        </>}
      </div>)}
    </section>

    {/* 4. MBTI(① · ② 둘 다 끝냈을 때): 입력 · 여기서 나온 것 · 친구가 본 것. 나온 칸만 채우고 빈 칸은 비워 둔다. */}
    {s.mbti.shown ? <section className={r.part} data-sheet-mbti>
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
      {owner && !s.mbti.friendsOpen ? <p className={r.groupLocked} data-mbti-locked>{NEXT_TITLE}{askLink(owner.ask, "mbti")}</p> : null}
      <p className={r.sub} data-mbti-note>{s.mbti.note}</p>
    </section> : null}

    {/* 5. 지도(① 가까운 관계 · ④ 나만 아는 나 — 주인만) */}
    {maps.length ? <section className={r.part} data-sheet-maps>
      <h3>지도</h3>
      {maps}
    </section> : null}

    {/* 6. 고른 단어 */}
    {s.johari ? <section className={r.part} data-sheet-johari>
      <h3>낱말 격자</h3>
      <div className={r.johari}>
        {/* 21.6: 이름은 고른 사람으로. 아무도 안 고른 단어 칸은 없앴다. MAIN-04 1: 친구들만 고른 단어는 많이 고른 순 6개 + 「더 보기」. */}
        <JCell title="같이 고른 단어" list={s.johari.open} />
        <JCell title="친구들만 고른 단어" list={s.johari.blind} cap={JOHARI_CAP} />
        <JCell title="나만 고른 단어" list={s.johari.hidden} />
      </div>
    </section> : null}

    {owner && s.next && !s.next.top ? <Next s={s} /> : null}

    {action}
    {/* 2027 배너(MAIN-02): 큰 단추 아래 하나 — 떠 있거나 따라다니지 않는다. 내용이 짧으면 바닥에(MAIN-05.1 [4]). */}
    <AnnualCard step={annual} />
  </div>;
}

/**
 * 기록 링크로 보는 화면(/rec/토큰, R8 23.1): 결과지(읽기만, 지금 값) · 아래 「나도 해 보기」(시작 화면) · 「OO에게 답해 주기」(친구 링크, 답 받기를 껐으면 없음) · 2027 배너.
 * 결과지는 /api/mirror/record-view에서 받는다(친구 링크와 같은 폭주 제한). 없는 주소 · 오류(막다른 화면)도 문구 아래 · 바닥에 2027 배너(m_friend_annual).
 */
export function RecordView({ token, name, handle, receiving, appPath }: { token: string; name: string; handle: string; receiving: boolean; appPath: string }) {
  useHideSiteFooter();
  const [view, setView] = useState<RecordViewData | null | undefined>(undefined), [error, setError] = useState(""), [retry, setRetry] = useState(0);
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
  const cta = <div className={r.viewerCta} data-record-view-cta>
    <a className={cx(s0.cta, s0.press)} href={appPath} data-record-try>나도 해 보기</a>
    {receiving && view !== null ? <a className={cx(s0.btn2, s0.press)} href={`/@${handle}`} data-record-answer>{name}에게 답해 주기</a> : null}
  </div>;
  const dead = (body: ReactNode) => <div className={r.dead}><div className={r.deadBody}>{body}{cta}</div><AnnualCard step="m_friend_annual" /></div>;
  const body = error ? dead(<div role="alert"><StateView name="record-error" line={error} action={{ label: "다시 불러오기", onClick: () => setRetry(x => x + 1) }} /></div>)
    : view === undefined ? <><p className={r.loading} role="status" data-record-loading>불러오는 중</p>{cta}</>
      : view === null ? dead(<p className={r.missing} data-record-missing>없는 주소예요.</p>)
        : <RecordSheet sheet={view.sheet} friendsHidden={view.friendsHidden} action={cta} />;
  return <div className={s0.root} style={accentStyle(null)}><Stars className={s0.stars} dim /><section className={s0.page} aria-label={`${name}의 결 리포트`} data-record-view>
    <div className={cx(s0.pg, s0.pgFill)}>{body}</div>
  </section></div>;
}

/** 유머(③ 묶음 안 — MAIN-05.1 [2]): 대표 스타일 칩 · 네 막대. */
function HumorBox({ s }: { s: ResultSheet }) {
  return <div className={r.humor} data-humor>
    <h4>유머{s.humor.style ? <em className={r.chip}>{s.humor.style}</em> : null}{s.humor.othersStyle ? <em className={r.chip}>친구 {s.humor.othersStyle}</em> : null}</h4>
    {s.humor.bars.map(b => <div key={b.facet} className={r.humorRow}>
      <span className={r.humorName}>{b.name}</span>
      <Bar low={b.low} high={b.high} self={b.self} others={b.others} />
    </div>)}
  </div>;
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

/** 결 이름 한 덩어리(요약 맨 위 — MAIN-05.2 [6]): 작은 이름표 · 큰 이름 · 이름 아래 한 줄(R7 22.2b — 두 문장). */
function NameView({ label, name, line, who }: { label: string; name: string; line: string | null; who: "self" | "others" }) {
  return <div className={r.nameBox}>
    <p className={r.nameLab}>{label}</p>
    <p className={r.name} {...{ [`data-name-${who}`]: "" }}>{name}</p>
    {line ? <p className={r.nameLine} data-name-line={who}>{line}</p> : null}
  </div>;
}

/** 친구들만 고른 단어 칸에 처음 보이는 수(MAIN-04 1) — 넘으면 「더 보기」로 나머지를 펴고, 편 뒤에는 「접기」(MAIN-05.2 [5]). */
export const JOHARI_CAP = 6;
function JCell({ title, list, cap }: { title: string; list: readonly Chip[]; cap?: number }) {
  const [all, setAll] = useState(false), shown = cap && !all ? list.slice(0, cap) : list;
  return <div className={r.jcell} data-johari={title}><h4>{title}</h4>
    {list.length ? <Chips list={shown} /> : <p className={r.sub}>없음</p>}
    {shown.length < list.length ? <button type="button" className={r.jmore} onClick={() => setAll(true)} data-johari-more={list.length - shown.length}>더 보기</button>
      : cap && all && list.length > cap ? <button type="button" className={r.jmore} onClick={() => setAll(false)} data-johari-less>접기</button> : null}
  </div>;
}

/**
 * G. 다음에 열리는 것: 사다리 칸(지금 단계 켬 — 칸 조건은 「친구 n명」, 두 칸이 같은 수면 한 칸 — MAIN-05.1) · 다음 칸까지 남은 친구 수.
 * 안에 큰 「공유하기」는 없다(공유는 머리 아이콘, 큰 단추는 결과지 끝 「친구에게 물어보기」 하나).
 */
function Next({ s }: { s: ResultSheet }) {
  const n = s.next!;
  return <section className={r.card} data-sheet-next={n.top ? "top" : "bottom"}>
    <p className={r.bridgeTitle}>{NEXT_TITLE}</p>
    <ol className={r.ladder}>{n.steps.map(x => <li key={x.at} className={cx(x.open && r.on)} data-step={x.at} data-people={x.people} data-open={x.open ? "1" : "0"}><b>{stepText(x)}</b><span>{x.label}</span></li>)}</ol>
    <p className={r.sub} data-next-left>{nextLeftText(n)}</p>
  </section>;
}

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

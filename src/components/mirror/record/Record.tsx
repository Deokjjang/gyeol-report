"use client";
/**
 * 기록 = 결 리포트 결과지(REDESIGN-03): A 머리 · (혼자면 G) · B 요약 · C 20개 지표(근거 보기 접힘) · D MBTI 표 · E 지도 · 유머 · F 조하리 · (17부터 G) · 리포트 배너(19.10, H 다리 카드를 대신함).
 * 모델은 서버가 만든 ResultSheet 하나(src/lib/mirror/report.ts) — 글 출력(sheetToText)과 같은 값을 그린다. 화면은 보이는 모양만 정한다.
 * 글자 단계 28 / 17 / 15 / 13 · 줄간격 1.6 · 색 · 둥근 값은 mirror.module.css .root 토큰 변수만. 지난 호 목록 · 선반 · 「더 깊은 리포트」는 없앴다(R4 답: 셋 다 빼기).
 * 실시간 현황판(v3 4.1): 열 때마다 지금 반영된 값. 호 · 발행일 · 날짜는 화면에 없다.
 */
import { startTransition, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  CELL_LABELS, chipText, COMING_SOON, evidenceRows, headLine, heldText, HIDDEN_LOCKED, mbtiCellText, NEXT_TITLE, nextLeftText, PENDING_LINE,
  type Chip, type Indicator, type MapView, type Pair, type ResultSheet,
} from "../../../lib/mirror/report";
import { mirrorApi } from "../client";
import { StateView } from "../screens";
import r from "./record.module.css";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const BALANCED = "균형 · ";

export const ShareGlyph = () => <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.8v10M6.2 6.4 10 2.8l3.8 3.6M4.2 10.4v5.2c0 .9.7 1.6 1.6 1.6h8.4c.9 0 1.6-.7 1.6-1.6v-5.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export function Record({ onShare }: { onShare: () => void }) {
  const [sheet, setSheet] = useState<ResultSheet | null | undefined>(undefined), [error, setError] = useState(""), [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    // 그리기는 끊어 가며(startTransition) — 기록을 여는 카메라 연출 중에 긴 프레임이 생기지 않게(REDESIGN-01 1.9).
    void mirrorApi<{ sheet: ResultSheet | null }>("record").then(x => { if (!live) return; if (x.ok) startTransition(() => { setError(""); setSheet(x.data.sheet); }); else setError(x.data.error ?? "불러오지 못했습니다."); });
    return () => { live = false; };
  }, [retry]);
  if (error) return <div role="alert"><StateView name="record-error" line={error} action={{ label: "다시 불러오기", onClick: () => setRetry(x => x + 1) }} /></div>;
  if (sheet === undefined) return <p className={r.loading} role="status" data-record-loading>불러오는 중</p>;
  if (sheet === null) return <p className={r.loading} data-record-empty>내 질문을 다 답하면 결과지가 열려요.</p>;
  const s = sheet, h = s.head;
  return <div className={r.record} data-record data-sheet-stage={s.stage}>
    {/* A. 머리 */}
    <header className={r.head} data-sheet-head>
      <h2 className={r.title}>{h.name}의 결 리포트</h2>
      <div className={r.nums}>
        <div className={r.num} data-num="agreement">{h.agreement !== null ? <b>{h.agreement}%</b> : <span className={r.numWait}>친구 답 17개면 열려요</span>}<small>싱크로율</small></div>
        <div className={r.num} data-num="friends"><b>{h.friends}명</b><small>친구</small></div>
        <div className={r.num} data-num="answers"><b>{h.answers}개</b><small>친구 답</small></div>
      </div>
      {/* 반영을 기다리는 친구 답(4.1 · 5장): 숫자 칸 바로 아래 한 줄 — 공유를 부르는 줄이기도 하다. */}
      {h.pending ? <p className={r.pending} data-pending-line>{PENDING_LINE}</p> : null}
      <p className={r.sub} data-head-line>{headLine(s)}</p>
    </header>
    {s.next?.top ? <Next s={s} onShare={onShare} /> : null}

    {/* B. 요약 */}
    <section className={r.card} data-sheet-summary>
      <Row label="대표 결"><Chips list={s.summary.top} /></Row>
      {s.summary.topOthers ? <Row label="친구들이 본 대표 결"><Chips list={s.summary.topOthers} /></Row> : null}
      {s.summary.types.length ? <Row label="유형"><div className={r.chips}>{s.summary.types.map(t => <span key={t.label} className={r.typeChip} data-type-chip={t.label}><small>{t.label}</small>{t.value}</span>)}</div></Row> : null}
      {s.summary.words ? <Row label="친구들이 가장 많이 고른 말">{s.summary.words.length ? <Chips list={s.summary.words} /> : <p className={r.sub}>아직 고른 말이 없어요</p>}</Row> : null}
      {s.summary.split ? <Row label="가장 크게 갈린 3개">{s.summary.split.length ? <Pairs list={s.summary.split} /> : <p className={r.sub}>20점 넘게 갈린 면이 없어요</p>}</Row> : null}
      {s.summary.same ? <Row label="가장 같게 본 3개">{s.summary.same.length ? <Pairs list={s.summary.same} /> : <p className={r.sub}>같게 본 면이 아직 없어요</p>}</Row> : null}
      <div className={r.names}>
        {s.summary.names.self ? <p data-name-self>내가 본 나 — {s.summary.names.self}</p> : null}
        {s.summary.names.others ? <p data-name-others>남이 본 나 — {s.summary.names.others}</p> : null}
      </div>
    </section>

    {/* C. 20개 지표 */}
    <section className={r.part} data-sheet-indicators>
      <h3>20개 지표</h3>
      {groups(s.indicators).map(([g, list]) => <div key={g} className={r.group} data-group={g}>
        <h4>{g}</h4>
        {list.map(x => <IndicatorView key={x.facet} x={x} />)}
      </div>)}
    </section>

    {/* D. MBTI */}
    <section className={r.part} data-sheet-mbti>
      <h3>MBTI 비교</h3>
      <table className={r.table}>
        <thead><tr><th /><th>입력</th><th>내 답</th>{s.mbti.friendsOpen ? <th>친구 답</th> : null}</tr></thead>
        <tbody>{s.mbti.rows.map(row => <tr key={row.axis} data-mbti-row={row.axis}>
          <th>{row.axis}</th><td>{row.input ?? "—"}</td><td>{row.self ? mbtiCellText(row.self) : "-"}</td>{s.mbti.friendsOpen ? <td>{row.others ? mbtiCellText(row.others) : "-"}</td> : null}
        </tr>)}</tbody>
      </table>
      <div className={r.mbtiBig} data-mbti-big>
        <p><small>입력</small><b>{s.mbti.input ?? "—"}</b></p>
        <p><small>내 답</small><b>{s.mbti.self ?? "-"}</b></p>
        {s.mbti.others ? <p><small>친구</small><b>{s.mbti.others}</b></p> : null}
      </div>
      <p className={r.sub} data-mbti-note>{s.mbti.note}</p>
    </section>

    {/* E. 지도 · 유머 */}
    <section className={r.part} data-sheet-maps>
      <h3>지도</h3>
      <MapBox title="가까운 관계" m={s.maps.attach} />
      <MapBox title="나만 아는 나" m={s.maps.focus} />
      <div className={r.humor} data-humor>
        <h4>유머{s.humor.style ? <em className={r.chip}>{s.humor.style}</em> : null}{s.humor.othersStyle ? <em className={r.chip}>친구 {s.humor.othersStyle}</em> : null}</h4>
        {s.humor.bars.map(b => <div key={b.facet} className={r.humorRow}>
          <span className={r.humorName}>{b.name}</span>
          <Bar low={b.low} high={b.high} self={b.self} others={b.others} />
        </div>)}
      </div>
    </section>

    {/* F. 조하리 */}
    {s.johari ? <section className={r.part} data-sheet-johari>
      <h3>낱말 격자</h3>
      <div className={r.johari}>
        <JCell title="열린 나" list={s.johari.open} />
        <JCell title="나만 모르는 나" list={s.johari.blind} />
        <JCell title="나만 아는 나" list={s.johari.hidden} />
        <div className={r.jcell} data-johari="아직 모르는 나"><h4>아직 모르는 나</h4><div className={r.chips}>{s.johari.unknown.map(w => <span key={w} className={r.dim}>{w}</span>)}</div></div>
      </div>
    </section> : null}

    {s.next && !s.next.top ? <Next s={s} onShare={onShare} /> : null}

    {/* 리포트 배너(19.10): 맨 아래 하나 — 떠 있거나 따라다니지 않는다. */}
    <ComingSoonBanner />
  </div>;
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
      <span>○ 나 {x.selfLabel ? <LeanText label={x.selfLabel} balanced={x.selfBalanced} /> : "-"}</span>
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

/** 2×2 지도: 칸 이름(2.2 표) · 가운데 띠(41~59 = M — measure.ts leanOf, 「~에 가까움」 · 「가운데」) · ○ 나 · ● 친구들. 가로 = 첫 면, 세로 = 둘째 면(위가 높음). */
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

function JCell({ title, list }: { title: string; list: readonly Chip[] }) {
  return <div className={r.jcell} data-johari={title}><h4>{title}</h4>{list.length ? <Chips list={list} /> : <p className={r.sub}>없음</p>}</div>;
}

/** G. 다음에 열리는 것: 사다리 3칸(지금 단계 켬) · 남은 답 수 · 「공유하기」(공유 시트). */
function Next({ s, onShare }: { s: ResultSheet; onShare: () => void }) {
  const n = s.next!;
  return <section className={r.card} data-sheet-next={n.top ? "top" : "bottom"}>
    <p className={r.bridgeTitle}>{NEXT_TITLE}</p>
    <ol className={r.ladder}>{n.steps.map(x => <li key={x.at} className={cx(x.open && r.on)} data-step={x.at} data-open={x.open ? "1" : "0"}><b>친구 답 {x.at}개</b><span>{x.label}</span></li>)}</ol>
    <p className={r.sub} data-next-left>{nextLeftText(n)}</p>
    <button type="button" className={r.share} onClick={onShare} data-sheet-share><ShareGlyph />공유하기</button>
  </section>;
}

/**
 * 리포트 배너(19.10 — COMING SOON, H 다리 카드를 대신함): 결과지 맨 아래 · 설정 「내 리포트」가 비었을 때. 버튼처럼 놓인 정적인 배너 하나(떠 있거나 따라다니지 않는다).
 * 누르면 작은 아래 시트(「곧 열려요 · 준비 중인 리포트」 + 갈래 목록). 상품 · 결제 화면으로 가지 않고 알림 신청도 없다.
 * 시트는 <dialog>(맨 위 층) — 결과지 층의 움직임(transform) · 스크롤 안에서도 화면 아래에 붙는다. 바깥을 누르거나 Esc · 닫기로 닫는다.
 */
export function ComingSoonBanner() {
  const sheet = useRef<HTMLDialogElement>(null), title = `${useId().replace(/[^\w-]/g, "")}-soon`;
  const close = () => sheet.current?.close();
  return <>
    <button type="button" className={r.soon} onClick={() => sheet.current?.showModal()} aria-haspopup="dialog" data-coming-soon>
      <GazeArt />
      <small className={r.soonTag}>{COMING_SOON.tag}</small>
      <b className={r.soonTitle}>{COMING_SOON.title}</b>
      <span className={r.soonChips}>{COMING_SOON.strands.map(x => <i key={x}>{x}</i>)}<i>…</i></span>
      <span className={r.soonLine}>{COMING_SOON.line}<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3.5 10.5 8 6 12.5" /></svg></span>
    </button>
    <dialog ref={sheet} className={r.soonSheet} aria-labelledby={title} onClick={e => { if (e.target === e.currentTarget) close(); }} data-coming-soon-sheet>
      <div className={r.soonBody}>
        <div className={r.soonHead}>
          <p id={title} className={r.soonSheetTitle}>{COMING_SOON.sheetTitle}</p>
          <button type="button" className={r.soonClose} onClick={close} aria-label="닫기" data-coming-soon-close><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M5 5l10 10M15 5 5 15" /></svg></button>
        </div>
        <p className={r.sub}>{COMING_SOON.sheetSub}</p>
        <ul className={r.soonList}>{COMING_SOON.strands.map(x => <li key={x} data-coming-soon-item={x}>{x}</li>)}</ul>
      </div>
    </dialog>
  </>;
}

/** 배너 그림: 여러 갈래의 빛(시선)이 한 점(나)으로 모인다 — 갈래 끝마다 작은 별, 모이는 점은 은은하게 번진다. 빛은 그 점에 가까울수록 밝다. */
const GAZES: readonly (readonly [number, number])[] = [[6, 10], [0, 44], [4, 84], [30, 116], [52, 4], [88, 0], [96, 120]];
const STARS: readonly (readonly [number, number])[] = [[22, 30], [70, 22], [44, 70], [78, 100], [110, 14], [146, 102], [152, 26], [16, 104]];
function GazeArt() {
  const k = useId().replace(/[^\w-]/g, ""), ray = `${k}-ray`, glow = `${k}-glow`;
  return <svg className={r.soonArt} viewBox="0 0 160 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id={ray} cx="128" cy="60" r="132" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="currentColor" stopOpacity=".85" /><stop offset="1" stopColor="currentColor" stopOpacity=".04" /></radialGradient>
      <radialGradient id={glow}><stop offset="0" stopColor="currentColor" stopOpacity=".5" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></radialGradient>
    </defs>
    {STARS.map(([x, y]) => <circle key={`s${x}-${y}`} cx={x} cy={y} r=".6" fill="currentColor" opacity=".35" />)}
    <g stroke={`url(#${ray})`} strokeWidth=".8" strokeLinecap="round">{GAZES.map(([x, y]) => <path key={`g${x}-${y}`} d={`M${x} ${y}L128 60`} />)}</g>
    {GAZES.map(([x, y]) => <circle key={`o${x}-${y}`} cx={x} cy={y} r="1.2" fill="currentColor" opacity=".6" />)}
    <circle cx="128" cy="60" r="24" fill={`url(#${glow})`} />
    <circle cx="128" cy="60" r="2.6" fill="currentColor" />
  </svg>;
}

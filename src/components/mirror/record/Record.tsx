"use client";
/**
 * 기록(SPEC 「기록과 결 보고서」): 위에서 아래로 내려 읽는 결과지. 맨 위 진행 고리(비교 분석이 열리면 사라짐) → 호 머리 · 이름 두 개 → 10꼭지 → 근거 모두 보기 → 선반.
 * 수치(진행 고리 · 싱크로율)는 지금 값, 글은 고른 호에 고정된 값. 글자 · 문장은 보고서 그대로(8.3) — 이 화면은 보이는 모양(글자 단계 28 / 17 / 15 · 줄간격 1.6 · 단락 24 · 표 칸 12)만 정한다. 선반 = 결 보고서 묶음 + 기존 서재 책(원본 · 주소 · 권한 그대로, 표지는 임시 단색 카드).
 */
import { startTransition, useEffect, useState } from "react";
import type { ShelfBook } from "../../../lib/library/shelf";
import { sceneText, type CardState } from "../../../lib/mirror/card";
import type { Report, Section } from "../../../lib/mirror/report";
import { startLibraryHome } from "../../account/LibraryHome";
import { mirrorApi } from "../client";
import { StateView } from "../screens";
import r from "./record.module.css";

type RecordData = { issues: { no: number; date: string; stage: string }[]; report: Report | null; live: { remaining: number; full: boolean; answers: number; agreement: number | null; people: number } };
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const ymd = (iso: string) => { const d = new Date(Date.parse(iso) + 9 * 3_600_000); return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${String(d.getUTCDate()).padStart(2, "0")}`; };

type Share = (state: CardState | null, scene: { count: string; text: string } | null) => void;
/** owner: 장면 카드 문장의 주어(친구에게 보인 문장 그대로). onShare: 보고서 요약(그 호의 이름 · 싱크로율) · 장면 하나를 공유 시트로. */
export function Record({ owner, onAsk, onShare }: { owner: string; onAsk: () => void; onShare: Share }) {
  const [data, setData] = useState<RecordData | null>(null), [no, setNo] = useState<number | null>(null), [error, setError] = useState(""), [books, setBooks] = useState<ShelfBook[] | null>(null), [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    // 보고서 그리기는 끊어 가며(startTransition) — 기록을 여는 카메라 연출 중에 긴 프레임이 생기지 않게(REDESIGN-01 1.9).
    void mirrorApi<RecordData>("record", { query: no ? `?no=${no}` : "" }).then(x => { if (!live) return; if (x.ok) startTransition(() => { setError(""); setData(x.data); }); else setError(x.data.error ?? "불러오지 못했어요."); });
    return () => { live = false; };
  }, [no, retry]);
  useEffect(() => { let live = true; void startLibraryHome().then(x => { if (live) startTransition(() => setBooks(x.data?.books ?? [])); }); return () => { live = false; }; }, []);
  if (error) return <div role="alert"><StateView name="record-error" line={error} action={{ label: "다시 불러오기", onClick: () => setRetry(x => x + 1) }} /></div>;
  if (!data) return <p className={r.loading} role="status" data-record-loading>불러오는 중</p>;
  const rep = data.report, L = data.live, done = Math.max(0, 85 - L.remaining);
  return <div className={r.record} data-record={rep?.issueNo ?? 0}>
    {!L.full ? <div className={r.ring} data-progress-ring={L.remaining}>
      <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" className={r.track} /><circle cx="22" cy="22" r="19" className={r.fill} style={{ strokeDasharray: `${(done / 85) * 119.4} 119.4` }} /></svg>
      <span>비교 분석까지 {L.remaining}개</span>
    </div> : null}
    {rep ? <>
      <header className={r.head}>
        <p className={r.issue} data-issue-head>결 보고서 {rep.issueNo}호 · No. {rep.code} · {ymd(rep.date)}{rep.people ? ` · ${rep.people}명의 눈` : ""}{rep.agreement !== null ? ` · 싱크로율 ${rep.agreement}%` : ""}</p>
        <div className={r.names}>
          <p><small>내가 본 나</small><b data-name-self>{rep.names.self}</b></p>
          <p><small>남이 본 나</small>{rep.names.others ? <b data-name-others>{rep.names.others}</b> : <span>친구 답이 85개 모이면 열려요.</span>}</p>
        </div>
        {rep.names.self ? <button type="button" className={r.shareBtn} onClick={() => onShare({ selfName: rep.names.self, othersName: rep.names.others, agreement: rep.agreement, friends: rep.people }, null)} data-share-summary>공유</button> : null}
      </header>
      {rep.sections.map(s => <SectionView key={s.key} s={s} owner={owner} onShare={onShare} />)}
      {rep.held.length ? <p className={r.held} data-held>지난 호와 같음 · {rep.held.join(" · ")}</p> : null}
      <details className={r.evidence} data-evidence>
        <summary>근거 모두 보기</summary>
        <table><thead><tr><th /><th>나</th><th>남</th><th>답</th></tr></thead>
          <tbody>{rep.evidence.rows.map(x => <tr key={x.name}><th>{x.name}</th><td>{x.self ?? "-"}%</td><td>{x.others === null ? "–" : `${x.others}%`}</td><td>{x.answers}</td></tr>)}</tbody></table>
        <p className={r.sub}>답한 사람 {rep.evidence.people}명{rep.evidence.byCloseness.length ? ` · ${rep.evidence.byCloseness.map(c => `${c.label} ${c.count}`).join(" · ")}` : ""}</p>
      </details>
    </> : null}
    {data.issues.length > 1 ? <nav className={r.issues} aria-label="지난 호">{data.issues.map(i => <button key={i.no} type="button" className={cx(r.chip, rep?.issueNo === i.no && r.chipOn)} onClick={() => setNo(i.no)} data-issue={i.no}>{i.no}호 · {ymd(i.date)}</button>)}</nav> : null}
    <section className={r.shelf} aria-label="선반" data-shelf>
      <div className={r.books}>
        {data.issues.length ? <button type="button" className={cx(r.cover, r.coverGyeol)} onClick={() => setNo(data.issues[0].no)} data-shelf-gyeol><b>결 보고서</b><small>{data.issues.length}호까지</small></button> : null}
        {(books ?? []).filter(b => b.href).map(b => <a key={b.reportId} className={r.cover} href={b.href!} style={{ background: b.coverColor, color: b.ink }} data-token-skip="book-cover" data-shelf-book={b.reportId}><b>{b.title}</b><small>{b.publishedAt ? ymd(b.publishedAt) : ""}</small></a>)}
      </div>
      <a className={r.deeper} href="/products" data-deeper>더 깊은 리포트 ›</a>
    </section>
    {!L.full ? <button type="button" className={r.ask} onClick={onAsk} data-record-ask>물어보기</button> : null}
  </div>;
}

function SectionView({ s, owner, onShare }: { s: Section; owner: string; onShare: Share }) {
  const scene = s.share && owner ? sceneText(s.share, owner) : null;
  return <section className={r.section} data-section={s.key}>
    <h3>{s.title}{s.label ? <em>{s.label}</em> : null}</h3>
    {s.bars ? <div className={r.bars}>{s.bars.map(b => <div key={b.name} className={r.bar}>
      <span className={r.barName}>{b.name}</span>
      <div className={r.barTrack} aria-label={`${b.name} 나 ${b.self ?? "-"}%${b.others !== null ? `, 남 ${b.others}%` : ""}`}>
        {b.self !== null ? <i className={r.me} style={{ left: `${b.self}%` }} /> : null}
        {b.others !== null ? <i className={r.them} style={{ left: `${b.others}%` }} /> : null}
      </div>
      <span className={r.barNum}>○ {b.self ?? "-"}%{b.others !== null ? ` · ● ${b.others}%` : ""}</span>
    </div>)}</div> : null}
    {s.head ? <p className={r.lead}>{s.head}</p> : null}
    {s.scenes?.map(x => <p key={x} className={r.scene}>{x}</p>)}
    {scene ? <button type="button" className={r.shareBtn} onClick={() => onShare(null, scene)} data-share-scene={s.key}>이 장면 공유</button> : null}
    {s.body?.map(x => <p key={x} className={r.body}>{x}</p>)}
    {s.rows ? <table className={r.table}><tbody>{s.rows.map((row, i) => <tr key={i}>{row.cells.map((c, j) => i === 0 ? <th key={j}>{c}</th> : <td key={j}>{c}</td>)}</tr>)}</tbody></table> : null}
    {s.lists?.map(l => <p key={l.label} className={r.item}><b>{l.label}</b>{l.text ? ` ${l.text}` : ""}</p>)}
    {s.tip ? <p className={r.tip}>{s.tip}</p> : null}
    {s.note ? <p className={r.note}>{s.note}</p> : null}
  </section>;
}

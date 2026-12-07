/**
 * P-4e(P-4c 답 2장 「결과지 표 페이지」): paid 결과지 표 — 명리 원국(만세력) · 자미 명반 · 측정 · MBTI. 열람 화면의 결과지 페이지이고, P-4d 대기 화면에서 그대로 다시 쓴다.
 * 결과지 줄(draft.sheet)만 받는다 — 장 글 · 근거 묶음에 기대지 않는다. 읽기 · 독음 · 까닭 줄은 lib/paid/sheetView.ts.
 * P-4d(P-4e 답 1장 3): 사실 줄(draft.facts — 궁합 · 세운 · 대운)도 받으면 사람 표 뒤에 표만 그린다(readFacts). 대기 화면도 같은 두 묶음을 넘긴다.
 */
import { readFacts, readSheet, type SheetBlock } from "../../lib/paid/sheetView";
import r from "./paidReader.module.css";

/**
 * 표 한 행. below(세운 「원국과 관계」 — P-4d 답 1장 3): 데스크톱은 그 칸 그대로, 767px 이하는 그 칸을 감추고 행 아래 전체 폭 한 줄(data-below)로 보인다.
 * 한쪽만 보이므로(display) 읽기 도구도 한 번만 읽는다. 빈 칸이면 아래 줄을 두지 않는다.
 */
function Row({ row, head, below, strong }: { row: readonly string[]; head: readonly string[]; below?: number; strong: boolean }) {
  const s = strong ? { "data-strong": "" } : {}, wide = below !== undefined && Boolean(row[below]);
  return <>
    <tr {...s} {...(wide ? { "data-has-below": "" } : {})}>{row.map((c, j) => j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j} {...(j === below ? { "data-wide": "" } : {})}>{c}</td>)}</tr>
    {wide ? <tr {...s} data-below=""><td colSpan={row.length - 1}><span className={r.belowLabel}>{head[below!]}</span> {row[below!]}</td></tr> : null}
  </>;
}

function Block({ b, sub }: { b: SheetBlock; sub: boolean }) {
  const H = sub ? "h3" : "h2";
  return <section className={r.block} data-sheet-block={b.key}>
    {b.key === "summary" ? null : <H className={r.blockTitle}>{b.title}</H>}
    {b.table ? (b.key === "summary"
      ? <dl className={r.summary}>{b.table.rows.map((row, i) => <div key={i}><dt>{row[0]}</dt><dd>{row.slice(1).join(" ")}</dd></div>)}</dl>
      : <div className={r.tableWrap}><table className={r.table}><thead><tr>{b.table.head.map((h, i) => <th key={i} scope="col" {...(i === b.table!.below ? { "data-wide": "" } : {})}>{h}</th>)}</tr></thead>
        <tbody>{b.table.rows.map((row, i) => <Row key={i} row={row} head={b.table!.head} below={b.table!.below} strong={Boolean(b.table!.strong?.includes(i))} />)}</tbody></table></div>) : null}
    {b.items.length ? <dl className={r.items}>{b.items.map((it, i) => <div key={i}>{it.label ? <dt>{it.label}</dt> : null}<dd>{it.values.length > 1 ? <ul className={r.chips}>{it.values.map((v, j) => <li key={j}>{v}</li>)}</ul> : it.values[0]}</dd></div>)}</dl> : null}
    {b.notes.map((n, i) => <p key={i} className={r.note}>{n}</p>)}
    {b.reasons.map((n, i) => <p key={i} className={r.reason} data-sheet-reason>{n}</p>)}
  </section>;
}

export function PaidResultSheet({ lines, pair = false, facts = [], product = "" }: { lines: readonly string[]; pair?: boolean; facts?: readonly string[]; product?: string }) {
  const v = readSheet(lines, pair), extra = readFacts(facts, product);
  return <div className={r.sheet} data-paid-sheet {...(pair ? { "data-pair": "" } : {})}>
    {v.people.map((p, i) => <section key={i} className={r.person} data-sheet-person={p.role ?? "single"}>
      {p.role ? <h2 className={r.personTitle}>{p.role}</h2> : null}
      {p.blocks.map((b, j) => <Block key={j} b={b} sub={Boolean(p.role)} />)}
    </section>)}
    {extra.length ? <section className={r.facts} data-sheet-facts>{extra.map((b, j) => <Block key={j} b={b} sub={false} />)}</section> : null}
  </div>;
}

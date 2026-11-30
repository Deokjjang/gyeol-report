import type { ReactNode } from "react";
import styles from "../admin.module.css";
import { FACET_BY_ID, FACETS } from "../../../data/mirror/questions";
import { computeItemStats, ITEM_STAT_RULES, WATCH_ITEMS, type Flag, type ItemRow, type ItemStatsInput, type Lean } from "../../../lib/mirror/itemStats";
import { Badge } from "../orders/ui";

const pct = (x: number | null) => (x === null ? "-" : `${Math.round(x * 100)}%`);
const r2 = (x: number | null) => (x === null ? "-" : x.toFixed(2));
const R = ITEM_STAT_RULES;
const name = (f: string) => FACET_BY_ID.get(f as never)?.name ?? f;

/** 문항 통계 본문(계산 + 그리기, 동기). 페이지(page.tsx)가 관리자 확인 · 읽기를 마친 뒤 그린다. */
export function ItemStatsView({ input, capped }: { input: ItemStatsInput; capped: boolean }) {
  const s = computeItemStats(input), fu = s.funnel;
  if (!input.self.length && !input.answers.length) return <p className={styles.note} data-mirror-items-empty="no-data">아직 데이터 없음 — 내 답 · 친구 답이 하나도 없어요.</p>;
  const lopsided = s.items.filter(x => x.self.flag === "flag" || x.friend.flag === "flag");
  const loose = s.items.filter(x => x.corr.flag === "flag");
  const skippy = s.items.filter(x => x.friend.skipFlag === "flag");
  const tight = s.pairs.filter(p => p.flag === "flag");
  const weak = s.facets.filter(f => f.flag === "flag");
  const humor = s.items.filter(x => x.facet === "tease" || x.facet === "selfdp");
  const byNo = new Map(s.items.map(x => [x.no, x]));
  const counts = [["프로필", fu.profiles], ["85 시작(첫 시도)", fu.started], ["85 끝냄(첫 시도)", fu.completed], ["나만 아는 15 끝냄", fu.hiddenDone], ["다시 하기 한 사람", fu.retakes],
    ["셈에 넣은 친구 세션", fu.friend.sessions], ["친구 답(건너뜀 포함)", s.friendAnswers], ["뺀 세션 · 주인 기기", fu.friend.ownerDevice], ["뺀 세션 · 무효", fu.friend.voided]] as const;
  return (
    <>
      <p className={styles.note}>지금 문항 버전 답만. 내 답은 사람마다 85를 끝낸 마지막 시도(없으면 마지막 시도), 나만 아는 15는 가장 최근 답. 친구 답은 주인 기기 · 무효 세션을 뺀 값(보고서 · 하늘과 같은 기준). 레벨 0~3 = 그 면 100% 쪽으로 기운 정도. 점검 표시는 표본 {R.minN} 이상일 때만, 그보다 적으면 「표본 부족」.{capped ? " 표가 커서 앞부분(표마다 20만 행)만 읽었어요." : ""}</p>
      <div className={styles.counts}>{counts.map(([k, n]) => <div key={k} className={styles.count}><strong>{n.toLocaleString("ko-KR")}</strong><span>{k}</span></div>)}</div>

      <section className={styles.section} data-check="funnel">
        <h2>⑦ 85문항 완주율(첫 시도) {pct(fu.rate)} · {fu.completed}/{fu.started}명</h2>
        <p className={styles.note}>그만둔 자리(85를 끝내지 않은 사람의 첫 시도 답 수): {fu.dropped.map(d => `${d.label} ${d.people}명`).join(" · ")}</p>
        <p className={styles.note}>친구: 17문항 한 번을 다 답한 세션 {fu.friend.round1}/{fu.friend.sessions} · 끝내기까지 {fu.friend.ended}/{fu.friend.sessions} · 세션당 평균 답 {fu.friend.meanAnswers === null ? "-" : fu.friend.meanAnswers.toFixed(1)}개</p>
      </section>

      <section className={styles.section} data-check="lopsided">
        <h2>① 한쪽으로 {Math.round(R.lopsided * 100)}% 넘게 쏠린 문항 → 교체 후보</h2>
        <p className={styles.note}>사람을 구분하지 못하는 문항. 내 답 · 친구 답(「잘 모르겠어요」 제외)을 따로 본다. 쏠림 = 레벨 2 · 3(그 면 100% 쪽)과 0 · 1 중 많은 쪽.</p>
        <FlagList rows={lopsided} empty="없어요." render={x => <>{x.self.flag === "flag" ? <Badge alert>나 「{x.self.top}」 {pct(x.self.topShare)} · {x.self.n}명</Badge> : null}{x.friend.flag === "flag" ? <Badge alert>친구 「{x.friend.top}」 {pct(x.friend.topShare)} · {x.friend.n}개</Badge> : null}</>} />
        <p className={styles.note} style={{ marginTop: 10 }}>풍자 · 자학(SPEC: 한쪽이 덜 좋아 보이는지 따로):</p>
        <ul className={styles.list}>{humor.map(x => <li key={x.id} className={styles.item} data-humor-item={x.id}>
          <div className={styles.itemHead}><span>{x.no}번 {x.facetName} 「{x.situation}」</span><LeanBadge who="나" l={x.self} unit="명" /><LeanBadge who="친구" l={x.friend} unit="개" /></div>
        </li>)}</ul>
      </section>
      <section className={styles.section} data-check="loose">
        <h2>② 같은 면의 다른 문항과 따로 노는 문항 → 교체 후보</h2>
        <p className={styles.note}>내 답 레벨 ↔ 같은 면 나머지 4문항 레벨 합의 상관 r(그 면 5문항을 다 답한 사람). r {R.lowCorrelation} 미만이면 다른 걸 재고 있다는 뜻.</p>
        <FlagList rows={loose} empty="없어요." render={x => <Badge alert>r {r2(x.corr.r)} · {x.corr.n}명</Badge>} />
      </section>
      <section className={styles.section} data-check="skip">
        <h2>③ 친구의 「잘 모르겠어요」가 {Math.round(R.skipShare * 100)}% 넘는 문항 → 교체 후보</h2>
        <p className={styles.note}>밖에서 안 보이는 행동. 그 문항에 들어온 친구 답 전체 중 건너뜀 비율.</p>
        <FlagList rows={skippy} empty="없어요." render={x => <Badge alert>건너뜀 {pct(x.friend.skipShare)} · {x.friend.skips}/{x.friend.total}</Badge>} />
      </section>
      <section className={styles.section} data-check="facet-pairs">
        <h2>④ 면끼리 상관 {R.facetCorrelation} 초과 → 문항 교체</h2>
        <p className={styles.note}>면 점수(5문항 레벨 평균)끼리 |r|. 두 면을 다 답한 사람 기준. 아래는 점검 대상과, 표본 {R.minN}명 이상 쌍 중 |r|이 큰 5개.</p>
        {!tight.length ? <p className={styles.note}>점검 대상 없어요.{s.pairs.some(p => p.flag === "ok") ? "" : ` 표본 ${R.minN}명 이상인 쌍이 아직 없어요.`}</p> : null}
        <ul className={styles.list}>{[...tight, ...s.pairs.filter(p => p.flag === "ok").slice(0, 5)].map(p => <li key={`${p.a}-${p.b}`} className={styles.item} data-facet-pair={`${p.a}-${p.b}`}>
          <div className={styles.itemHead}><span>{name(p.a)} ↔ {name(p.b)}</span><FlagBadge flag={p.flag} label={`r ${r2(p.r)} · ${p.n}명`} /></div>
        </li>)}</ul>
      </section>
      <section className={styles.section} data-check="alpha">
        <h2>⑤ 면별 신뢰도(크론바흐 α){weak.length ? ` — ${R.lowAlpha} 미만 ${weak.length}면` : ""}</h2>
        <p className={styles.note}>설계 추정 .65~.80. 5문항을 다 답한 사람 기준. {R.lowAlpha} 미만이면 그 면의 ② 문항부터 본다.</p>
        <div className={styles.badges}>{s.facets.map(f => <span key={f.id} data-facet-alpha={f.id}><FlagBadge flag={f.flag} label={`${f.name} α ${r2(f.alpha)} · ${f.n}명`} /></span>)}</div>
      </section>
      <section className={styles.section} data-check="overlaps">
        <h2>⑥ 먼저 점검할 겹침(SPEC) · 먼저 볼 문항</h2>
        <p className={styles.note}>그 문항 ↔ 섞일 수 있는 면 점수의 |r|이 자기 면 나머지와의 r보다 크면 섞임 의심.</p>
        <ul className={styles.list}>{s.overlaps.map(o => <li key={o.no} className={styles.item} data-overlap={o.no}>
          <div className={styles.itemHead}><span>{o.no}번 {o.item.facetName} 「{o.item.situation}」</span><FlagBadge flag={o.flag} label={`자기 면 r ${r2(o.item.corr.r)}`} /></div>
          <div className={styles.meta}>{o.against.map(a => <span key={a.facet}>↔ {a.name} r {r2(a.r)} · {a.n}명</span>)}</div>
        </li>)}</ul>
        <ul className={styles.list} style={{ marginTop: 8 }}>{WATCH_ITEMS.map(w => { const x = byNo.get(w.no)!; return <li key={w.no} className={styles.item} data-watch={w.no}>
          <div className={styles.itemHead}><span>{x.no}번 {x.facetName} 「{x.situation}」</span><FlagBadge flag={x.corr.flag} label={`자기 면 r ${r2(x.corr.r)} · ${x.corr.n}명`} /></div>
          <div className={styles.meta}><span>{w.why}</span></div>
        </li>; })}</ul>
      </section>

      <section className={styles.section} data-check="all">
        <h2>100문항 전체</h2>
        {FACETS.map(f => (
          <div key={f.id} style={{ marginBottom: 14 }}>
            <p className={styles.note} style={{ margin: "0 0 4px" }}><b>{f.group} · {f.name}</b> ({f.low} ↔ {f.high}){f.friend ? "" : " · 나만 답함"}</p>
            <ul className={styles.list}>{s.items.filter(x => x.facet === f.id).map(x => (
              <li key={x.id} className={styles.item} data-item={x.id}>
                <div className={styles.itemHead}><span>{x.no}번 「{x.situation}」</span></div>
                <div className={styles.meta}><span>A {x.a}</span><span>B {x.b}</span></div>
                <div className={styles.badges}>
                  <LeanBadge who="나" l={x.self} unit="명" />
                  {x.friendAsked ? <><LeanBadge who="친구" l={x.friend} unit="개" /><FlagBadge flag={x.friend.skipFlag} label={`건너뜀 ${pct(x.friend.skipShare)} · ${x.friend.skips}/${x.friend.total}`} /></> : null}
                  <FlagBadge flag={x.corr.flag} label={`면 상관 r ${r2(x.corr.r)} · ${x.corr.n}명`} />
                </div>
              </li>
            ))}</ul>
          </div>
        ))}
      </section>
    </>
  );
}

function LeanBadge({ who, l, unit }: { who: string; l: Lean; unit: string }) {
  return <FlagBadge flag={l.flag} label={l.n ? `${who} 「${l.top}」 ${pct(l.topShare)} · 평균 ${l.mean!.toFixed(1)} · ${l.n}${unit}` : `${who} 0${unit}`} />;
}
function FlagBadge({ flag, label }: { flag: Flag; label: string }) {
  return <Badge alert={flag === "flag"}>{label}{flag === "thin" ? " · 표본 부족" : flag === "flat" ? " · 모두 같은 답" : flag === "flag" ? " · 점검" : ""}</Badge>;
}
function FlagList({ rows, empty, render }: { rows: readonly ItemRow[]; empty: string; render: (x: ItemRow) => ReactNode }) {
  if (!rows.length) return <p className={styles.note}>{empty}</p>;
  return <ul className={styles.list}>{rows.map(x => (
    <li key={x.id} className={styles.item} data-flag-item={x.id}>
      <div className={styles.itemHead}><span>{x.no}번 {x.facetName} 「{x.situation}」</span>{render(x)}</div>
      <div className={styles.meta}><span>A {x.a}</span><span>B {x.b}</span></div>
    </li>
  ))}</ul>;
}

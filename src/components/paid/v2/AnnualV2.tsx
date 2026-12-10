/**
 * 신년운 2027 시안(R-1.3, PAID-REDESIGN-02 §5) — 장 0~10을 한 장의 긴 세로 스크롤로. 틀 · 무대(Stage) · 3D는 종합 시안(BookV2)과 같고, 본문 뼈대만 독자의 질문 순이다.
 * 블록 꼴(02 §4): [그림] → 결론 한 줄(굵게) → 해설 2~4문장 → 해 볼 것. 블록마다 data-block(figure · lead · text · tip · quote · list · share)을 달아 리듬 시험이 차례를 본다.
 * MAT-3.2(SELECT-03 §5 · R-1.4): 메인 2027 표지 콘셉트를 잇는다 — 0장 = 살아 있는 y2027 표지(LivingCover — origin/mirror/02 그대로, AnnualCover가 따로 나뉜 조각으로 불러옴) · 포인트 색 --accent 마젠타(tokens rootStyleOf("annual")) ·
 *   8장 = 애시드 운명 카드(AcidCard — 22장 코드 그림) · 공유 2장 = 같은 애시드 틀 + 「2027」(AnnualShare). 안쪽 글 · 표 · 장 칩 띠 · 긴 스크롤 · 검정 바탕은 그대로.
 *   3D(three · S1 은하 · S3 · S4 · S6)는 신년운에서 뺐다(덕짱 결정 — 표지 WebGL 하나만, 고리 · 기둥은 2D 그림). Stage는 등장 · 목차 · 진단만(gl={false}).
 * 숫자 · 점 · 표 · 히트맵 · 근거 줄은 annualView.ts(엔진 값) 계산값, 글은 slots(모두 「시안 글」 표시). 공유는 두 곳뿐(운명 카드 · 뒷장 대표 카드).
 * MAT-2a.1: 영역 세기는 영역 기준선(첫 기준선 아래 「조용」 ○○○) · 가장 좋은 달 · 쉬어 갈 달 · 영역의 좋은 달은 비기면 모두(최대 3)(MATERIALS-03 §3~§6).
 * MAT-3(SELECT §8): 「이 책 읽는 법」은 신년운 것만(확신도 · 자미두수 없음 — guide.ts READING_GUIDES.annual) · 6장 성향마다 작은 고리(결론 줄 안 — 블록 차례는 그대로).
 * MAT-3.1(SELECT-02 §2): 차례 6 → 7 나의 한 줄 → 8 운명 카드(그 영역 쪽으로 읽기) → 9 계획(좋은 달이 든 분기에 한 줄 다시 부르기). 고객의 한 줄은 v.line.text로만 찍는다.
 *   「만든 방법」은 신년운 재료만(MBTI 문구 없음 — MAT-3 #12).
 */
import { Fragment, type CSSProperties, type ReactNode } from "react";
import m from "../../mirror/mirror.module.css";
import s from "./book.module.css";
import { Stage } from "./Stage";
import { FateCard } from "./FateCard";
import { AcidCardBack, AcidCardFace } from "./AcidCard";
import { SHARE_SHEET_ID, ShareBackSheet, ShareFateSheet } from "./AnnualShare";
import { AnnualCover } from "./AnnualCover";
import { rootStyleOf, ELEMENT_COLOR } from "../../../lib/paid/v2/tokens";
import { dotsOf, LEVEL_KO, type Level, type UnitLuck } from "../../../lib/paid/v2/fortune";
import { READING_GUIDE } from "../../../lib/paid/v2/guide";
import { CRISIS_TEL } from "../../../lib/paid/v2/lineText";
import type { AnnualView, MonthView } from "../../../lib/paid/v2/annualView";
import type { AnnualSource } from "../../../lib/paid/v2/annualSlots";

const css = (o: Record<string, string | number>) => o as CSSProperties;
const DRAFT_NOTE: Readonly<Record<AnnualSource, string>> = {
  redesign: "PAID-REDESIGN-02 §5.1 시안 글 그대로",
  draft: "R-1.3 시안 글 — 02 규칙(해요체 · 운 이름 · 예언 기준)대로 계산 근거만으로 쓴 글. R-2에서 작가가 같은 칸을 채운다",
  example: "고객이 넣는 자리 — 예시 고민(이 책 주인이 넣은 것이 아님)",
};
/** 「시안 글」 표시. 예시 칸(고객이 넣는 자리)은 폰에서도 보이게 표시 글자에 「예시 고민」을 붙인다(title은 폰에서 안 보인다). */
const Draft = ({ sources }: { sources: readonly AnnualSource[] }) => <span className={s.draft} title={[...new Set(sources)].map(x => DRAFT_NOTE[x]).join(" / ")}>{sources.includes("example") ? "시안 글 · 예시 고민" : "시안 글"}</span>;
const Down = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>;
/** 「**굵게**」만 살린다. */
const rich = (t: string): ReactNode => t.split("**").map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : <Fragment key={i}>{x}</Fragment>));

const Lead = ({ t, pre }: { t: string; pre?: ReactNode }) => <p className={`${s.lead} ${s.rv}`} data-block="lead">{pre}{rich(t)}</p>;
/** 6장 성향마다 작은 고리(SELECT §8): 나 % 호 + 친구들 점. 위 고리 패널과 따로인 작은 그림이라 결론 줄 안에 둔다(그림 연속 0). */
function MiniRing({ me, friend }: { me: number; friend: number | null }) {
  const r = 9, c = 2 * Math.PI * r, a = ((friend ?? 0) / 100) * 2 * Math.PI - Math.PI / 2;
  return (
    <svg className={s.miniRing} viewBox="0 0 24 24" aria-hidden="true" data-mini-ring={me}>
      <circle cx="12" cy="12" r={r} fill="none" stroke="var(--line)" strokeWidth="3" />
      <circle cx="12" cy="12" r={r} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - me / 100)} transform="rotate(-90 12 12)" />
      {friend !== null ? <circle cx={12 + r * Math.cos(a)} cy={12 + r * Math.sin(a)} r="2.4" fill="var(--pearl)" stroke="var(--ink)" strokeWidth="1" /> : null}
    </svg>
  );
}
const Text = ({ t }: { t: string }) => <p className={`${s.para} ${s.rv}`} data-block="text">{rich(t)}</p>;
/** 안내 글 안 전화번호(CRISIS_TEL)만 tel: 연결로 — 글자는 그대로. */
const TEL_RE = new RegExp(`(${CRISIS_TEL.join("|")})`);
const telLinked = (g: string): ReactNode[] => g.split(TEL_RE).map((x, i) => ((CRISIS_TEL as readonly string[]).includes(x) ? <a key={i} href={`tel:${x}`}>{x}</a> : x));
const Tip = ({ t }: { t: string }) => <div className={`${s.try} ${s.rv}`} data-block="tip"><b>해 볼 것</b><span>{t}</span></div>;
const Dots = ({ l }: { l: Level }) => <span className={s.dots} aria-label={`세기 ${LEVEL_KO[l]}`}>{dotsOf(l)}</span>;
const LuckChip = ({ l }: { l: UnitLuck }) => <span className={s.chip}>{l.name} <Dots l={l.level} /></span>;
const Why = ({ lines, extra }: { lines: readonly string[]; extra?: ReactNode }) => (
  <details className={s.why}>
    <summary>근거 보기 ›</summary>
    <div className={s.whyBody}>{lines.map((l, i) => <div key={i} className={s.whyLine}><i className={s.dot} style={css({ "--c": "var(--sight-myeongri)" })} /><span>{l}</span></div>)}{extra}</div>
  </details>
);

const CHAPTERS = ["표지", "한눈에", "읽는 법", "큰 흐름", "영역별 운", "열두 달", "내 결로", "나의 한 줄", "운명 카드", "올해 계획", "만든 방법"] as const;
const TOUCH_SHORT = { hap: "합", chung: "충", hyeong: "형" } as const;
const AREA_SHORT: Readonly<Record<string, string>> = { work: "일", money: "돈", love: "사랑", people: "사람", condition: "컨디션", change: "변화" };

function Chapter({ n, title, q, children }: { n: number; title: string; q: string; children: ReactNode }) {
  return (
    <section id={`ch${n}`} className={s.chapter} data-ch={n}>
      <header className={`${s.chHead} ${s.rv}`}><span className={s.kicker}>{String(n).padStart(2, "0")}</span><h2 className={s.chTitle}>{title}</h2><p className={s.chLead}>{q}</p></header>
      <div className={s.stack}>{children}</div>
    </section>
  );
}

function MonthCard({ v, mo }: { v: AnnualView; mo: MonthView }) {
  const t = v.slots.months.cards[mo.key];
  return (
    <article className={`${s.dcard} ${s.rv}`} data-month={mo.key}>
      <div className={s.areaHead} data-block="figure">
        <div className={s.areaTop}>
          <b className={s.areaName}>{mo.label}</b><span className={s.monthTag}>{mo.termLine} · {mo.ganjiLine}</span>
          {mo.isBest ? <span className={s.flag}>가장 좋은 달</span> : null}{mo.isRest ? <span className={s.flag} data-k="rest">쉬어 갈 달</span> : null}
        </div>
        <div className={s.chips}>{mo.top.map(l => <LuckChip key={l.id} l={l} />)}</div>
        {mo.before ? <span className={s.foot}>{mo.before}</span> : null}
      </div>
      {t ? <><Lead t={t.line} /><Text t={t.body} /><Tip t={t.tip} /></> : null}
      <Why lines={mo.signals.map(x => x.text)} extra={<p>좋은 신호 {mo.good} · 쉬어 갈 신호 {mo.rest}</p>} />
      {t ? <Draft sources={[t.source]} /> : null}
    </article>
  );
}

/** 가장 좋은 달 · 쉬어 갈 달 칸 — 비긴 달은 모두(최대 3) 적고, 달마다 절기 · 간지 · 두 점수를 한 줄씩. */
function PairTile({ k, title, ms }: { k: "best" | "rest"; title: string; ms: readonly MonthView[] }) {
  return (
    <div className={`${s.pairTile} ${s.tile}`} data-k={k === "rest" ? "rest" : undefined}>
      <span className={s.pairKey}>{title}</span><b className={s.pairMonth}>{ms.map(m => m.label).join(" · ")}</b>
      <span className={s.pairSub}>
        {ms.map((m, i) => <Fragment key={m.key}>{i ? <br /> : null}{ms.length > 1 ? `${m.label} ` : ""}{m.termLine} · {m.ganjiLine}<br />{k === "best" ? `좋은 신호 ${m.good} · 쉬어 갈 신호 ${m.rest}` : `쉬어 갈 신호 ${m.rest} · 좋은 신호 ${m.good}`}</Fragment>)}
        {ms.length > 1 ? <><br />점수가 같아 모두 적었어요</> : null}
      </span>
    </div>
  );
}

export function AnnualV2({ v }: { v: AnnualView }) {
  const S = v.slots, y = v.yearPillar, R = 38, C = 2 * Math.PI * R, L = v.line;
  /** 8 · 9장이 한 줄에 이어지는가(위기 한 줄이면 잇지 않는다). */
  const linked = L !== null && !L.crisis;
  const fateNumeral = `${v.tarot.card.roman} · ${v.tarot.card.en}`;
  return (
    <div className={s.book} style={rootStyleOf("annual") as CSSProperties} data-book={v.id} data-product="annual">
      <div className={s.grain} aria-hidden="true" />
      <div className={s.page}>
        {/* 0 표지(SELECT-03 §5-1): 메인 2027 살아 있는 표지 + 「2027」 깃발 글자(표지 컴포넌트 안). 예전 노란 카드의 정보(이름의 신년운 · 발행일 · PERSONAL EDITION)는 표지 아래 작게,
            표지 아래 오른쪽에 「*AI 생성 이미지 · 가상인물」. 움직임 줄이기 · WebGL 없음이면 정지 그림(static.webp). */}
        <section id="ch0" data-ch={0}>
          <header className={s.bar}>
            <div className={`${m.wordmark} ${m.sm}`}><b>결리포트</b><span>GYEOL REPORT</span></div>
            <span className={s.barTitle}>{S.cover.title}</span>
          </header>
          <div className={s.cover27} data-block="figure">
            <AnnualCover kind="y2027" start="eager" label={`${v.year} 신년운 표지 — 누르면 비트 드롭`}
              alt="갓과 크롬 선글라스를 쓴 남자가 붉은 응원봉을 들고 있고 어깨 위에 빨간 양 캐릭터가 앉아 있는 애시드 포스터 그림" />
            <span className={s.coverAi} data-ai-note="">*AI 생성 이미지 · 가상인물</span>
            <div className={s.coverInfo} data-cover-info="">
              <h1 className={s.coverInfoTitle} id="book-title">{S.cover.title}<span className={s.coverInfoName}>{S.cover.name}</span></h1>
              <script dangerouslySetInnerHTML={{ __html: "try{requestAnimationFrame(function(){performance.mark('book-first-text')})}catch(e){}" }} />
              <div className={s.coverInfoFoot}><span>PERSONAL EDITION</span><span>{v.asOf} 발행</span></div>
            </div>
          </div>
          <div className={s.coverAfter}>
            <div className={s.coverText}>
              <p className={s.coverLead}>올해 한 문장</p>
              <p className={s.coverLine} data-block="lead">{rich(S.cover.line)}</p>
              <Draft sources={[S.cover.source]} />
            </div>
            <div className={s.cue}><span>{S.cover.cue}</span><Down /></div>
          </div>
        </section>

        <nav className={s.nav} aria-label="장 목차">
          {CHAPTERS.slice(1).map((name, i) => <a key={name} href={`#ch${i + 1}`} data-nav={i + 1}>{name}</a>)}
        </nav>

        {/* 1 한눈에 */}
        <Chapter n={1} title="한눈에" q="올해 무슨 운이 와?">
          <section className={`${s.panel} ${s.rv}`} data-block="figure">
            <div className={s.panelHead}><h3 className={s.panelTitle}>들어오는 운 TOP {v.top3.length}</h3><span className={s.foot}>{y.ko}년 · {y.term}부터</span></div>
            <div className={s.lucks}>
              {v.top3.map((l, i) => (
                <div key={l.id} className={`${s.luck} ${s.tile}`}>
                  <span className={s.luckRank}>{i + 1}</span><b className={s.luckName}>{l.name}</b><span><Dots l={l.level} /><span className={s.lvl}>{LEVEL_KO[l.level]}</span></span>
                  {S.glance.lucks[l.id] ? <p className={s.luckLine}>{S.glance.lucks[l.id]!.text}</p> : null}
                </div>
              ))}
            </div>
            {v.otherLucks.length ? <p className={s.foot}>그 밖에 들어오는 운 · {v.otherLucks.map(l => `${l.name} ${dotsOf(l.level)}`).join(" · ")}</p> : null}
          </section>
          <Lead t={S.glance.lead.text} />
          <Text t={S.glance.comfort.text} />
          <section className={`${s.pair} ${s.rv}`} data-block="figure">
            {v.best.length ? <PairTile k="best" title="가장 좋은 달" ms={v.best} /> : null}
            {v.rest.length ? <PairTile k="rest" title="쉬어 갈 달" ms={v.rest} /> : null}
          </section>
          <Lead t={S.glance.monthLead.text} />
          <Text t={S.glance.monthBody.text} />
          <Draft sources={[S.glance.lead.source, S.glance.comfort.source, S.glance.monthLead.source]} />
        </Chapter>

        {/* 2 이 책 읽는 법 (고정 글) */}
        <Chapter n={2} title="이 책 읽는 법" q={READING_GUIDE.question}>
          <section className={`${s.panel} ${s.rv}`} data-block="list">
            {READING_GUIDE.terms.map(t => <div key={t.term} className={s.readItem}><b className={s.readTerm}>{t.term}</b><p className={s.readText}>{t.text}</p></div>)}
            <div className={s.readItem} data-guide="area">
              <b className={s.readTerm}>{READING_GUIDE.area.term}</b><p className={s.readText}>{READING_GUIDE.area.text}</p>
              <div className={s.rules2}>{v.rules.areas.map(([a, , cuts]) => <Fragment key={a}><b className={s.rulesHead}>{a}</b><span>{cuts}</span></Fragment>)}</div>
              <p className={s.readText}>{READING_GUIDE.area.quiet}</p>
            </div>
          </section>
          <section className={`${s.mini3} ${s.rv}`} data-block="figure">
            {READING_GUIDE.figures.map(f => (
              <div key={f.kind} className={`${s.mini} ${s.tile}`}>
                <div className={s.miniArt} aria-hidden="true">
                  {f.kind === "strength" ? ([3, 2, 1] as const).map(l => <span key={l}>{dotsOf(l)} {LEVEL_KO[l]}</span>) : null}
                  {f.kind === "heat" ? <span className={s.swatches}>{([0, 1, 2, 3] as const).map(l => <i key={l} className={s.heatCell} data-l={l} />)}</span> : null}
                </div>
                <b className={s.miniTitle}>{f.title}</b>
                <p className={s.miniText}>{f.text}</p>
              </div>
            ))}
          </section>
          <Draft sources={["draft"]} />
        </Chapter>

        {/* 3 올해의 큰 흐름(만세력 기둥 — 2D) */}
        <Chapter n={3} title="올해의 큰 흐름" q="왜 그런 운이야?">
          <section className={`${s.panel} ${s.natalPanel} ${s.rv}`} data-block="figure">
            <div className={s.panelHead}><h3 className={s.panelTitle}>태어난 판 × {v.year} {y.ko}년</h3><span className={s.foot}>올해 글자가 닿는 자리</span></div>
            <div className={s.yearRow}>
              <span className={s.yearTag}>{v.year}<br />{y.ko}년</span>
              <div className={s.yearCell} style={css({ "--c": ELEMENT_COLOR[y.stemEl] })}><b className={s.yearChar}>{y.ganji[0]}</b><span className={s.yearGod}>{y.stemGod}</span><span className={s.yearLuck}>{y.stemLuck}</span></div>
              <div className={s.yearCell} style={css({ "--c": ELEMENT_COLOR[y.branchEl] })}><b className={s.yearChar}>{y.ganji[1]}</b><span className={s.yearGod}>{y.branchGod}</span><span className={s.yearLuck}>{y.branchLuck}</span></div>
            </div>
            <div className={s.pillars}>
              {v.natal.map(p => (
                <div key={p.key} className={s.pillar} data-pillar={p.key} data-el={p.stemEl} data-el2={p.branchEl} data-me={p.me ? "1" : undefined}>
                  <span data-me={p.me ? "" : undefined}>{p.label}</span>
                  <span>{p.topGod}</span>
                  <div className={s.cell} data-me={p.me ? "" : undefined} style={css({ "--c": ELEMENT_COLOR[p.stemEl] })}><b>{p.stem}</b><span>{p.stemKo}</span></div>
                  <div className={s.cell} style={css({ "--c": ELEMENT_COLOR[p.branchEl] })}><b>{p.branch}</b><span>{p.branchKo}</span></div>
                  <span>{p.botGod}</span>
                  <span className={s.touches}>{p.touches.length ? p.touches.map((t, i) => <em key={i} className={s.touch} data-k={t.kind} title={t.name}>{TOUCH_SHORT[t.kind]}</em>) : <em className={s.noTouch}>—</em>}</span>
                </div>
              ))}
            </div>
            <p className={s.foot}>아래 표시는 올해 글자가 그 자리와 이루는 관계예요 · 합 = 묶임 · 충 = 부딪힘 · 형 = 엇걸림</p>
          </section>
          <Lead t={S.flow.lead.text} />
          {S.flow.paras.map((p, i) => <Text key={i} t={p.text} />)}
          <div className={`${s.chips} ${s.rv}`} data-block="figure">{v.fortune.lucks.map(l => <LuckChip key={l.id} l={l} />)}</div>
          <Lead t={S.flow.lead2.text} />
          {S.flow.paras2.map((p, i) => <Text key={i} t={p.text} />)}
          <Tip t={S.flow.tip.text} />
          <Why lines={v.fortune.yearUnit.signals.map(x => x.text)} extra={<p>{y.startKst} {y.term}부터 {v.year + 1}년 입춘 전까지 · 좋은 신호 {v.fortune.yearUnit.good} · 쉬어 갈 신호 {v.fortune.yearUnit.rest}</p>} />
          <Draft sources={[S.flow.lead.source, ...S.flow.paras.map(p => p.source), ...S.flow.paras2.map(p => p.source)]} />
        </Chapter>

        {/* 4 영역별 운 */}
        <Chapter n={4} title="영역별 운" q="일 · 돈 · 사랑 · 사람 · 컨디션 · 변화는?">
          {v.areas.map(a => {
            const t = S.areas[a.id];
            return (
              <article key={a.id} className={`${s.dcard} ${s.rv}`} data-area={a.id}>
                <div className={s.areaHead} data-block="figure">
                  <div className={s.areaTop}><b className={s.areaName}>{a.name}</b><Dots l={a.level} /><span className={s.lvl}>{LEVEL_KO[a.level]}</span></div>
                  <div className={s.chips}>
                    {a.lucks.map(l => <LuckChip key={l.id} l={l} />)}
                    {a.bests.length ? <span className={s.chip} data-k="best">{a.bestLabel} · {a.bests.map(b => `${b.month.label}(${b.month.term}부터)${b.month.isRest ? " · 쉬어 갈 달과 같음" : ""}`).join(" · ")}</span> : null}
                  </div>
                </div>
                {t ? <><Lead t={t.lead} /><Text t={t.body} /><Tip t={t.tip} /></> : null}
                <Why lines={a.lines.length ? a.lines : ["올해 기둥에는 이 영역을 가리키는 신호가 없어요"]} extra={a.bests.length ? <>{a.bests.map(b => <p key={b.month.key}>{a.bestLabel} {b.month.label}({b.month.term}부터) · {b.lines.join(" · ")}</p>)}{a.bests.length > 1 ? <p>점수가 같아 모두 적었어요</p> : null}</> : null} />
                {t ? <Draft sources={[t.source]} /> : null}
              </article>
            );
          })}
        </Chapter>

        {/* 5 열두 달 */}
        <Chapter n={5} title="열두 달" q="언제 뭘 하면 돼?">
          <section className={`${s.panel} ${s.rv}`} data-block="figure">
            <div className={s.panelHead}><h3 className={s.panelTitle}>달 × 영역</h3><span className={s.legend}><span><i className={s.heatMark} />좋은 달</span><span><i className={s.heatMark} data-k="rest" />쉬어 갈 달</span></span></div>
            <div className={s.heat} role="table" aria-label="달마다 영역별 신호 세기">
              <span />{v.heat.cols.map(c => <b key={c.id} className={s.heatCol}>{AREA_SHORT[c.id] ?? c.name}</b>)}
              {v.heat.rows.map((r, ri) => (
                <Fragment key={r.key}>
                  <span className={s.heatRow}>{r.label}{r.best ? <i className={s.heatMark} /> : null}{r.rest ? <i className={s.heatMark} data-k="rest" /> : null}</span>
                  {r.cells.map((c, ci) => <i key={ci} className={s.heatCell} data-l={c.level} style={css({ "--i": ri + ci })} aria-label={`${r.label} ${v.heat.cols[ci].name} ${LEVEL_KO[c.level]}`} />)}
                </Fragment>
              ))}
            </div>
          </section>
          <Lead t={S.months.lead.text} />
          <Text t={S.months.body.text} />
          <Draft sources={[S.months.lead.source, S.months.body.source]} />
          {v.months.map(mo => <MonthCard key={mo.key} v={v} mo={mo} />)}
        </Chapter>

        {/* 6 올해 운을 내 결로 쓰는 법(성향 고리 — 2D) */}
        <Chapter n={6} title="올해 운을 내 결로 쓰는 법" q="그래서 나는 어떻게?">
          <section className={`${s.panel} ${s.ringPanel} ${s.rv}`} data-block="figure">
            <div className={s.panelHead}><h3 className={s.panelTitle}>올해와 맞물리는 성향 {v.traits.length}</h3><span className={s.legend}><span><i className={s.dot} style={css({ "--c": "var(--accent)" })} />나</span><span><i className={s.dot} style={css({ "--c": "var(--pearl)" })} />친구들</span></span></div>
            <div className={s.rings}>
              {v.traits.map(r => {
                const a = ((r.friend ?? 0) / 100) * 2 * Math.PI - Math.PI / 2;
                return (
                  <div key={r.facet} className={`${s.ringTile} ${s.tile} ${s.rv}`} data-ring={r.facet} data-pct={r.me} data-fr={r.friend ?? ""}>
                    <div className={s.ring}>
                      <svg viewBox="0 0 88 88" aria-hidden="true">
                        <circle cx="44" cy="44" r={R} fill="none" stroke="var(--line)" strokeWidth="7" />
                        <circle className={s.ringArc} cx="44" cy="44" r={R} fill="none" stroke="var(--accent)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${C} ${C}`} strokeDashoffset={C * (1 - r.me / 100)} transform="rotate(-90 44 44)" style={css({ "--len": C })} />
                        {r.friend !== null ? <circle cx={44 + R * Math.cos(a)} cy={44 + R * Math.sin(a)} r="4.5" fill="var(--pearl)" stroke="var(--ink)" strokeWidth="2" /> : null}
                      </svg>
                      <b className={s.num}><span data-count={r.me}>{r.me}</span><small>%</small></b>
                    </div>
                    <b className={s.ringName}>{r.name}</b>
                    <span className={s.ringDesc}>{r.desc}</span>
                    <span className={s.ringFr}>{r.friend !== null ? `친구들 ${r.friend}%` : "나만 답한 면"}</span>
                    <span className={s.foot}>{r.from}</span>
                  </div>
                );
              })}
            </div>
          </section>
          {v.traits.map(t => { const x = S.traits.items[t.facet]; return x ? <Fragment key={t.facet}><Lead t={x.lead} pre={<MiniRing me={t.me} friend={t.friend} />} /><Text t={x.body} /></Fragment> : null; })}
          <Tip t={S.traits.tip.text} />
          <Draft sources={[...Object.values(S.traits.items).map(x => x.source), S.traits.tip.source]} />
        </Chapter>

        {/* 7 나의 한 줄(SELECT-02 §2.2) — 고객의 한 줄은 자기 칸(blockquote)에 글자 그대로(React 글자 — HTML로 해석하지 않음), 생성 글(S.line)에는 넣지 않는다.
            차례: 한 줄 → 영역 계산 값(그림) → 결론 · 해설(장면) → 해 볼 것. 위기 한 줄이면 운세 답 대신 고정 안내 글만. */}
        <Chapter n={7} title="나의 한 줄" q={!L ? "나의 한 줄은?" : L.kind === "고민" ? "내 고민은 언제 · 무엇을 조심?" : "내 소망은 언제 · 무엇부터?"}>
          {L ? (
            <section className={`${s.worry} ${s.rv}`} data-line={L.crisis ? "crisis" : L.kind}>
              <span className={s.worryKicker}>나의 한 줄 · {L.kind}</span>
              <blockquote data-block="quote" data-customer="">{L.text}</blockquote>
            </section>
          ) : <p className={s.para} data-block="text">주문서에 나의 한 줄이 없어 이 장은 비워 두었어요.</p>}
          {/* 위기 안전망(SELECT-03 §1): 주문서와 같은 안내 글. 번호는 누르면 바로 걸리게(글자는 CRISIS_GUIDE 그대로). */}
          {L?.guide ? <><Lead t={L.guide[0]} /><p className={`${s.para} ${s.rv}`} data-block="text" data-crisis-guide="">{L.guide.slice(1).map(g => <span key={g} className={s.guideLine}>{telLinked(g)}</span>)}</p></> : null}
          {L && linked ? (
            <article className={`${s.dcard} ${s.rv}`} data-line-area={L.area.id}>
              <div className={s.areaHead} data-block="figure">
                <div className={s.areaTop}><b className={s.areaName}>{L.area.name}</b><Dots l={L.area.level} /><span className={s.lvl}>{LEVEL_KO[L.area.level]}</span></div>
                <div className={s.chips}>
                  {L.area.lucks.map(l => <LuckChip key={l.id} l={l} />)}
                  {L.area.bests.length ? <span className={s.chip} data-k="best">{L.area.bestLabel} · {L.area.bests.map(b => `${b.month.label}(${b.month.term}부터)`).join(" · ")}</span> : null}
                  {L.rest.length ? <span className={s.chip} data-k="rest">쉬어 갈 달 · {L.rest.map(m => `${m.label}(${m.term}부터)`).join(" · ")}</span> : null}
                </div>
              </div>
              {S.line ? <><Lead t={S.line.lead} /><Text t={S.line.body} /><Tip t={S.line.tip} /></> : null}
              {L.note ? <p className={s.foot} data-line-note="">{L.note}</p> : null}
              <Why lines={L.area.lines.length ? L.area.lines : ["올해 기둥에는 이 영역을 가리키는 신호가 없어요"]} />
              {S.line ? <Draft sources={[S.line.source]} /> : null}
            </article>
          ) : null}
        </Chapter>

        {/* 8 운명 카드 2027(애시드 카드 — 메이저 아르카나 22장 코드 그림, SELECT-03 §5-3). 역방향이면 카드가 거꾸로. 뒤집는 순간만 애시드 효과. */}
        <Chapter n={8} title={`운명 카드 ${v.year}`} q="올해 나를 비추는 한 장">
          <section className={`${s.fate} ${s.rv}`}>
            <span className={s.fateKicker}>{linked ? "운명 카드 · 이 한 줄을 떠올리며 뽑은 카드" : "운명 카드 · 기다리는 동안 고른 한 장"}</span>
            <div data-block="figure"><FateCard name={v.tarot.card.ko} numeral={fateNumeral}
              acid={{ front: <AcidCardFace card={v.tarot.card} reversed={v.tarot.reversed} uid="fate-front" />, back: <AcidCardBack uid="fate-back" year={v.year} /> }} /></div>
            <span className={s.fateMeta}>{v.tarot.card.ko} · {v.tarot.card.roman} · {v.tarot.card.en} · {v.tarot.reversed ? "역방향" : "정방향"}</span>
            <div className={s.chips}>{L && linked ? <span className={s.chip} data-k="line">{L.area.name} 쪽으로 읽기</span> : null}{v.tarot.words.map(w => <span key={w} className={s.chip}>{w}</span>)}</div>
            <b data-block="lead">{S.fate.lead}</b>
            <p data-block="text">{S.fate.body}</p>
            <button type="button" className={`${s.violet} ${m.press}`} data-block="share" data-share="fate" popoverTarget={SHARE_SHEET_ID.fate}>운명 카드 공유</button>
            <Draft sources={[S.fate.source]} />
          </section>
          {/* 공유 카드 2장(팝오버 — 화면 맨 위 층에 뜨므로 놓인 자리는 보이는 곳과 무관). 대표 카드 단추는 10장 뒷장에 있다. */}
          <ShareFateSheet v={v} />
          <ShareBackSheet v={v} line={rich(S.cover.line)} />
        </Chapter>

        {/* 9 올해 계획 */}
        <Chapter n={9} title="올해 계획" q="뭐부터 해?">
          <Lead t={S.plan.lead.text} />
          <section className={`${s.panel} ${s.rv}`} data-block="list">
            {v.quarters.map((q, i) => {
              const recall = L && linked && L.recall === i;
              return (
                <label key={q.label} className={s.planItem} data-recall={recall ? "" : undefined}><input type="checkbox" className={s.planCheck} />
                  <span><b className={s.planLabel}>{q.label}</b> · {S.plan.quarters[i]?.text}{recall ? <span className={s.planRecall}><b>나의 한 줄</b><q>{L.text}</q></span> : null}</span>
                </label>
              );
            })}
          </section>
          <Text t={S.plan.note.text} />
          <Draft sources={[S.plan.lead.source, ...S.plan.quarters.map(q => q.source)]} />
        </Chapter>

        {/* 10 만든 방법 · 뒷장 (니다체) */}
        <Chapter n={10} title="만든 방법" q="어떻게 믿어?">
          <section className={`${s.made} ${s.rv}`} data-block="list">
            <div className={s.madeRow}><span>재료</span><p>태어난 날 · 시각 · 곳, 내가 답한 성향 {v.made.facets}가지{v.made.friends ? ` · ${v.made.friends}의 답` : ""}{L ? " · 주문서에 적은 나의 한 줄" : ""}입니다.</p></div>
            <div className={s.madeRow}><span>계산 기준</span><p>{v.made.chartLine?.replace(/^계산 기준: /, "")}</p></div>
            <div className={s.madeRow}><span>운의 세기</span><p>이 책의 운의 세기는 세운 · 월운의 십성, 원국과의 합 · 충 · 형, 신살, 12운성을 정해진 규칙표로 계산한 값입니다. 달은 절기 기준이며 {v.year}년 입춘부터 셉니다.</p></div>
            <div className={s.madeRow}><span>영역 세기</span><p>영역마다 신호가 모이는 길의 수가 달라, 같은 영역 안에서 견줘 세기를 정합니다. 영역마다 기준선을 따로 두고, 첫 기준선 아래는 「조용」으로 적습니다. 조용은 나쁘다는 뜻이 아닙니다.</p></div>
            <details className={s.more}>
                <summary><span>규칙표 · 신호 → 운 이름 · 영역 · 좋은 달</span><b>펼치기</b></summary>
                <div className={s.moreBody}>
                  <div className={s.rules}>
                    <b className={s.rulesHead}>근거</b><b className={s.rulesHead}>운 이름</b><b className={s.rulesHead}>뜻</b>
                    {v.rules.signals.map(([b, n, d]) => <Fragment key={n}><span>{b}</span><span className={s.rulesName}>{n}</span><span>{d}</span></Fragment>)}
                  </div>
                  <div className={s.rules2}>
                    {v.rules.areas.map(([a, ls, cuts]) => <Fragment key={a}><b className={s.rulesHead}>{a}</b><span>{ls}<br />기준 · {cuts}</span></Fragment>)}
                    <b className={s.rulesHead}>운의 세기</b><span>{v.rules.levels}</span>
                    <b className={s.rulesHead}>영역 세기</b><span>{v.rules.areaLevels}</span>
                    <b className={s.rulesHead}>좋은 달</b><span>{v.rules.good}</span>
                    <b className={s.rulesHead}>쉬어 갈 달</b><span>{v.rules.rest}</span>
                  </div>
                </div>
              </details>
            <div className={s.madeRow}><span>그림</span><p>숫자 · 점 · 표 · 히트맵은 모두 계산값 그대로입니다. 운의 세기는 좋고 나쁨이 아니라 그 운을 가리키는 신호의 무게(점수)입니다. 영역 세기와 히트맵은 영역마다 정한 기준선으로 나눈 단계입니다.</p></div>
            <div className={s.madeRow}><span>기준일</span><p>{v.asOf} 기준으로 만들었습니다. 같은 입력이면 언제 열어도 같은 값이 나옵니다.</p></div>
            <div className={s.madeRow}><span>알림</span><p>운세는 참고용 해석이며, 투자 · 의료 · 법률 판단을 대신하지 않습니다.</p></div>
          </section>
          <footer className={`${s.back} ${s.rv}`}>
            <span>{S.back.end}</span>
            <h2>{S.back.title}</h2>
            <button type="button" className={`${s.backBtn} ${m.press}`} data-block="share" data-share="back" popoverTarget={SHARE_SHEET_ID.back}>대표 카드 공유하기</button>
            <p>사주 · 올해 운 · 20가지 성향과 나의 한 줄을 바탕으로 AI가 작성했습니다.<br />{v.asOf} 발행 · 결리포트</p>
          </footer>
        </Chapter>
      </div>
      <Stage seed={v.seed} fate={{ name: v.tarot.card.ko, numeral: fateNumeral }} gl={false} />
    </div>
  );
}

/**
 * 신년운 2027 시안(R-1.3, PAID-REDESIGN-02 §5) — 한 장의 긴 세로 스크롤. 틀 · 무대(Stage)는 종합 시안(BookV2)과 같고, 본문 뼈대만 독자의 질문 순이다.
 * MAT-3.2(SELECT-03 §5 · R-1.4): 0장 = 살아 있는 y2027 표지(LivingCover — AnnualCover가 따로 나뉜 조각으로 불러옴) · 포인트 색 --accent 마젠타(tokens rootStyleOf("annual")) ·
 *   3D는 뺐다(표지 WebGL 하나만 — Stage gl={false}).
 * 숫자 · 점 · 표 · 히트맵 · 근거 줄은 annualView.ts(엔진 값) 계산값, 글은 slots(모두 「시안 글」 표시).
 * PKG-1 02: 타로는 읽는 중 두 번 뽑는다(TarotSpot → TarotSpread 따로 나뉜 조각 — 4장 올해의 카드 세 장 · 11장 답의 카드 한 장, 위기 한 줄이면 ② 없음). 카드 공유 · 운명 카드 · 애시드 카드는 지웠다.
 * 고객의 한 줄은 v.line.text로만 찍는다(React 글자 — HTML로 해석하지 않음, 생성 글에는 넣지 않는다).
 *
 * LAY-1(INTERP-01 판 2.1 §3 · §8 · §13): 카드 상자 → 소제목 + 글, 시각 자료는 목적 있는 자리에만.
 *  - 장 차례 = sections.ts 판 2.2 표(INT-2 — data-ch = 표의 n · kicker · 목차는 그리는 장만 1부터). 4 · 7(타로 ① · ②)은 자리만, 3장은 자미 「올해 네 별」.
 *  - 칸이 놓이는 장도 그 표(annualChapterOf): 해 볼 것은 마무리(영역 · 큰 흐름 · 성향 → 10장, 달 → 11장 분기 아래), 달은 상반기 6장 · 하반기 8장.
 *  - 장마다 본문 시각 자료 1개까지(표지 · 타로 카드 빼고): 1장 요약 상자 · 2장 원국 × 2027 표 · 3장 네 별 표(출생 시간 있을 때만) · 5장 영역 요약표 · 6장 달 × 영역 열지도 · 9장 비교표(친구 답 있을 때만) · 10 · 11장 목록.
 *  - 영역 · 달: 소제목(data-block="sub") + 결론 줄과 해설을 한 문단으로. 칩 · 상자 · 해 볼 것 없음. 근거 보기는 장 끝 하나(이름으로 묶음).
 *  - 굵게: 결론 줄도 보통 굵기. 장마다 처음 나오는 운 이름만 굵게(emphasis.annualBoldPlan — 검사 interpRules와 같은 함수 · 같은 칸 · 같은 차례). 시각 자료 · 소제목 · 표지 · 만든 방법 안은 굵게 자리가 아니다.
 *  - data-block: lead = 한 문장 문단(결론 줄 · 위로 한 줄 — 보통 굵기) · text = 해설 문단 · sub = 소제목 · figure = 그림 · 표 · 요약 상자 · list = 목록 · tip · quote · share.
 *  - 「이 책 읽는 법」은 장이 아니라 1장 위 작은 접기(니다체 — guide.ts).
 * INT-2(판 2.2 §7): 3장 자미 값은 발행 때 고정한 책 값(v.ziwei — 화면은 다시 계산하지 않는다). 출생 시간이 없으면 표 · 명반 접기 · 궁 낱말 없이 별 넷만.
 *  1장 운 한 줄은 운마다 한 문단(앞에 운 이름 — 코드 값 · 굵게, 칸 글은 그대로 — emphasis.annualBoldPlan이 붙이고 센다).
 * INT-5(무엇 × 어떻게): 10장 = 영역마다 쓰는 법 한 칸(목록 — 칸 위 작은 글자 「어느 운 · 어떤 성향 때문에」는 how.ts 낱말 줄) + 올해 전체로 + 내 성향으로 ·
 *  13장 = 한 줄 답(결론 · 해설) 뒤 어떻게 살리고 · 무엇을 조심(+ 그 궁의 사화 한 문장)을 한 문단 · 9장 = 성향마다 갈래(기록 없음이면 % 없이 · 장 끝 작게 무료 테스트 한 줄) ·
 *  3장 시간 없음 = 별 절 끝에 「네 별 × 내 결」 한 문장(같은 문단).
 * PKG-1 03(LAY-2): 색은 검정 바탕 + 마젠타 하나(tokens) · 오행 다섯 색은 오행 낱말과 간지에만(elementWords — 그리기만, 글은 그대로 · 칠한 말을 누르면 오행 카드) ·
 *  근거 낱말(glossary — 근거 줄 · 표 · 소제목 옆 낱말 줄 · 근거 접기 안만, 본문은 아님)을 누르면 한 줄 뜻 말풍선. 말풍선은 popover(JS 없음 — 다시 누르면 닫힘).
 *  달 카드 = 머리(달 · 절기 · 월건 한글(한자)) → 제목 줄(굵게) → 근거 줄(운 이름 · 세기 + 핵심 신살 둘) → 본문 · 3장 미니 명반(네 별 궁 + 명궁) · 11장 「○○ 이야기로 읽었어요」 ·
 *  10장 체크는 「해 볼 것」마다(planMemory — 이 기기에 저장, 인라인 스크립트라 JS 조각 없음).
 *  말풍선 목록은 그 책에서 쓴 낱말만 책 끝에 한 번 — 낱말 단추는 모두 이 함수 몸에서 바로 만든다(부품 함수 안에서 부르면 목록보다 늦게 불려 빠진다).
 */
import { Fragment, type CSSProperties, type ReactNode } from "react";
import m from "../../mirror/mirror.module.css";
import s from "./book.module.css";
import ys from "./annual.module.css";
import { Stage } from "./Stage";
import { TarotProvider, type TarotDrawFn } from "./tarotContext";
import { TarotSpot } from "./TarotSpot";
import type { ShownPick } from "../../../lib/paid/v2/tarotSpread";
import { AnnualCover } from "./AnnualCover";
import { rootStyleOf, ELEMENT_COLOR, type Element } from "../../../lib/paid/v2/tokens";
import { ELEMENT_CARD_ID, ELEMENT_CYCLE, ELEMENT_TERM, GLOSSARY, glossaryParts } from "../../../lib/paid/v2/glossary";
import { elementParts } from "../../../lib/paid/v2/elementWords";
import { planMemoryScript } from "../../../lib/paid/v2/planMemory";
import { AREAS, dotsOf, LEVEL_KO, type Level } from "../../../lib/paid/v2/fortune";
import { MUTAGEN_NAMES, PALACE_NAMES, STAR_NAMES, type Branch } from "../../../lib/ziwei/ids";
import { READING_GUIDE } from "../../../lib/paid/v2/guide";
import { CRISIS_TEL } from "../../../lib/paid/v2/lineText";
import type { AnnualView, MonthView } from "../../../lib/paid/v2/annualView";
import { CROSS_PHRASE, crossSummary, type CrossArea } from "../../../lib/paid/v2/cross";
import { ANNUAL_STEP_KO, ANNUAL_STEPS, annualTexts, type AnnualSource, type AStep } from "../../../lib/paid/v2/annualSlots";
import { annualBoldPlan, emphasisParts, type EmPart } from "../../../lib/paid/v2/emphasis";
import { annualMade, CODE_LINES, LABELS, NOTICE_LINES, TOUCH_KEYS, USE_LINES } from "../../../lib/paid/v2/annualFixed";
import { ANNUAL_CHAPTERS, ANNUAL_NAV, LINE_CH, MADE_CH, YEAR_CARD_CH, annualCh, annualChapterOf, annualOrderOf, visibleNo } from "../../../lib/paid/v2/sections";

const css = (o: Record<string, string | number>) => o as CSSProperties;
const DRAFT_NOTE: Readonly<Record<AnnualSource, string>> = {
  redesign: "PAID-REDESIGN-02 §5.1 시안 글 그대로",
  draft: "R-1.3 시안 글 — 02 규칙(해요체 · 운 이름 · 예언 기준)대로 계산 근거만으로 쓴 글. R-2에서 작가가 같은 칸을 채운다",
  example: "고객이 넣는 자리 — 예시 고민(이 책 주인이 넣은 것이 아님)",
  writer: "R-2 신년 작가 글(paid-writer-v17)",
};
/** 「시안 글」 표시. 예시 칸(고객이 넣는 자리)은 폰에서도 보이게 표시 글자에 「예시 고민」을 붙인다(title은 폰에서 안 보인다). */
/** R-2: 작가 글(source "writer")뿐인 자리에는 표시가 없다. */
const Draft = ({ sources }: { sources: readonly AnnualSource[] }) => sources.every(x => x === "writer") ? null : <span className={s.draft} title={[...new Set(sources)].map(x => DRAFT_NOTE[x]).join(" / ")}>{sources.includes("example") ? "시안 글 · 예시 고민" : "시안 글"}</span>;
const Down = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>;
/** PKG-1 03 §3: 오행 색 — 칠한 말은 오행 카드를 여는 단추(글자는 그대로). 칠할 말이 없으면 글 그대로. */
const elBtn = (x: string, el: Element, key: number) => <button key={key} type="button" className={ys.yrEl} popoverTarget={ELEMENT_CARD_ID} style={css({ "--c": ELEMENT_COLOR[el] })} data-el={el}>{x}</button>;
export const paint = (t: string): ReactNode => { const ps = elementParts(t); return ps.some(p => p.el) ? ps.map((p, i) => (p.el ? elBtn(p.s, p.el, i) : <Fragment key={i}>{p.s}</Fragment>)) : t; };
/** 강조 조각 → React 글자(<strong> · <u>만 — HTML로 해석하지 않는다). 조각 안 오행 낱말 · 간지는 칠한다. */
const emNodes = (ps: readonly EmPart[]): ReactNode[] => ps.map((x, i) => (x.k === "bold" ? <strong key={i}>{paint(x.s)}</strong> : x.k === "under" ? <u key={i}>{paint(x.s)}</u> : <Fragment key={i}>{paint(x.s)}</Fragment>));
/** PKG-1 03 §6: 근거 낱말 — 용어는 한 줄 뜻 말풍선 단추(「오행」은 오행 카드), 나머지는 오행 색. used = 이 책에서 쓴 말풍선 id(책 끝 목록). */
function evidenceOf(used: Set<string>): (t: string | null | undefined) => ReactNode {
  return t => (t ? glossaryParts(t).map((p, i) => {
    if (!p.id) return <Fragment key={i}>{paint(p.s)}</Fragment>;
    if (p.id !== ELEMENT_CARD_ID) used.add(p.id);
    return <button key={i} type="button" className={ys.yrTerm} popoverTarget={p.id} data-term={p.id}>{p.s}</button>;
  }) : null);
}
type Ev = ReturnType<typeof evidenceOf>;
/** 「**굵게**」 · 「__밑줄__」만 살린다(INT-1 — emphasis.ts). 시각 자료 · 목록 · 공유 카드 안 글처럼 굵게 자리 밖에서 쓴다. */
export const rich = (t: string): ReactNode => emNodes(emphasisParts(t));

/** 칸 경로 → 화면 강조 조각(emphasis.annualBoldPlan — 검사 interpRules 굵게 수와 같은 함수). 계획 밖 칸은 칸 표기만 살린다. */
function boldOf(v: AnnualView): (path: string, text: string) => ReactNode {
  const plan = annualBoldPlan(annualTexts(v.slots), annualOrderOf(v));
  return (path, text) => emNodes(plan.get(path)?.parts ?? emphasisParts(text));
}

/** 한 문장 문단(결론 줄 · 위로 한 줄) — LAY-1부터 보통 굵기(해설 문단과 같은 글꼴). */
const Lead = ({ c }: { c: ReactNode }) => <p className={`${s.para} ${s.rv}`} data-block="lead">{c}</p>;
const Text = ({ c }: { c: ReactNode }) => <p className={`${s.para} ${s.rv}`} data-block="text">{c}</p>;
/** 소제목(영역 · 달 · 마무리 칸 이름). meta · flags = 옆 작은 글자, note = 아래 작은 글(입춘 전 안내). 글 비율에서 글이 아니다(int1-ratio 「소제목」). */
const Sub = ({ title, meta, flags, note }: { title: string; meta?: ReactNode; flags?: ReactNode; note?: string | null }) => (
  <div className={`${ys.yrSub} ${s.rv}`} data-block="sub">
    <h3 className={ys.yrSubHead}><span className={ys.yrSubTitle}>{title}</span>{meta ? <span className={ys.yrSubMeta}>{meta}</span> : null}{flags}</h3>
    {note ? <p className={ys.yrSubNote}>{note}</p> : null}
  </div>
);
/** 안내 글 안 전화번호(CRISIS_TEL)만 tel: 연결로 — 글자는 그대로. */
const TEL_RE = new RegExp(`(${CRISIS_TEL.join("|")})`);
const telLinked = (g: string): ReactNode[] => g.split(TEL_RE).map((x, i) => ((CRISIS_TEL as readonly string[]).includes(x) ? <a key={i} href={`tel:${x}`}>{x}</a> : x));
const Tip = ({ c }: { c: ReactNode }) => <div className={`${s.try} ${s.rv}`} data-block="tip"><b>해 볼 것</b><span>{c}</span></div>;
const Dots = ({ l }: { l: Level }) => <span className={s.dots} aria-label={`세기 ${LEVEL_KO[l]}`}>{dotsOf(l)}</span>;
/** 근거 줄 점은 무채(PKG-1 03 §1 — 오행 색 밖 강조색은 마젠타 하나). */
const WhyLine = ({ t }: { t: ReactNode }) => <div className={s.whyLine}><i className={s.dot} /><span>{t}</span></div>;
/** 근거 보기 — 장 끝 하나. 무리(영역 · 달 · 한 줄 영역)가 있으면 이름으로 묶는다. */
type WhyGroup = { readonly name: string; readonly lines: readonly string[]; readonly extra?: readonly string[] };
/** children = 무리 뒤에 붙는 표(INT-3 2장 대운표 — 대운표는 본문 시각 자료가 아니라 근거 접기 안, INTERP-01 §3).
 *  PKG-1 03: 부품이 아니라 함수 — 줄의 근거 낱말(ev)을 AnnualV2 몸에서 바로 만든다(말풍선 목록보다 먼저). */
const whyBox = (ev: Ev, groups: readonly WhyGroup[], children?: ReactNode) => (
  <details className={s.why}>
    <summary>{LABELS.why}</summary>
    <div className={s.whyBody}>
      {groups.map((g, gi) => (
        <Fragment key={`${g.name}-${gi}`}>
          {g.name ? <b className={ys.yrWhyHead}>{g.name}</b> : null}
          {g.lines.map((l, i) => <WhyLine key={i} t={ev(l)} />)}
          {(g.extra ?? []).map((e, i) => <p key={`e${i}`}>{ev(e)}</p>)}
        </Fragment>
      ))}
      {children}
    </div>
  </details>
);
/** 절 하나(INT-3 — 2장 단계 · 3장 별): 결론 → 해설을 한 문단으로(R-2.2: 원리 한 줄 칸은 지움 — 옛 칸 파일에 있어도 그리지 않는다). 굵게 · 밑줄 자리는 칸마다 그대로(boldOf). */
const stepNodes = (B: (path: string, text: string) => ReactNode, p: string, t: AStep & { readonly mine?: string }): ReactNode => (
  <>{B(`${p}.lead`, t.lead)} {B(`${p}.body`, t.body)}{t.mine ? <> {B(`${p}.mine`, t.mine)}</> : null}</>
);
/** 점 범례 한 줄(그 그림 옆 — 낱말 줄). */
const dotLegend = (what: string, levels: readonly Level[]) => `점 = ${what} · ${levels.map(l => `${dotsOf(l)} ${LEVEL_KO[l]}`).join(" · ")}`;

const TOUCH_SHORT = { hap: "합", chung: "충", hyeong: "형" } as const;
/** 말풍선 id(낱말 하나 — 「합」 · 「충」 · 「형」은 같은 줄 g7). */
const termIdOf = (w: string) => glossaryParts(w).find(p => p.id)?.id ?? null;
const FIVE: Readonly<Record<Element, "WOOD" | "FIRE" | "EARTH" | "METAL" | "WATER">> = { wood: "WOOD", fire: "FIRE", earth: "EARTH", metal: "METAL", water: "WATER" };
const EASY_OF: Readonly<Record<Element, string>> = Object.fromEntries(GLOSSARY.elements.map(e => [e.el, e.easy])) as Record<Element, string>;
/** PKG-1 03 §7 미니 명반 — 지지 자리(위 巳午未申 · 왼 辰卯 · 오른 酉戌 · 아래 寅丑子亥, 가운데 둘×둘은 빈칸). */
const BOARD: readonly (readonly [Branch, number, number])[] = [
  ["巳", 1, 1], ["午", 1, 2], ["未", 1, 3], ["申", 1, 4], ["辰", 2, 1], ["酉", 2, 4], ["卯", 3, 1], ["戌", 3, 4], ["寅", 4, 1], ["丑", 4, 2], ["子", 4, 3], ["亥", 4, 4],
];
const AREA_SHORT: Readonly<Record<string, string>> = { work: "일", money: "돈", love: "사랑", people: "사람", condition: "컨디션", change: "변화" };

/** PKG-1 01 장 번호(sections 표 한 곳 — 이름으로 찾는다). */
const CH = { half1: annualCh("열두 달 상반기"), half2: annualCh("열두 달 하반기"), traits: annualCh("나와 올해의 결"), use: annualCh("올해를 쓰는 법"), plan: annualCh("올해 계획") } as const;

/** 장(sections.ts 판 2 표 한 줄). kicker = 그리는 장만 1부터(visibleNo). pre = 장 머리 위(1장 「이 책 읽는 법」 접기). */
function Chapter({ n, q, titleSub, pre, children }: { n: number; q?: string; titleSub?: string; pre?: ReactNode; children: ReactNode }) {
  const row = ANNUAL_CHAPTERS[n];
  return (
    <section id={`ch${n}`} className={s.chapter} data-ch={n} data-section={row.section}>
      {pre}
      <header className={`${s.chHead} ${s.rv}`}>
        <span className={s.kicker}>{String(visibleNo(n) ?? n).padStart(2, "0")}</span>
        <h2 className={s.chTitle}>{row.name}{titleSub ? <span className={ys.yrTitleSub}>{titleSub}</span> : null}</h2>
        <p className={s.chLead}>{q ?? row.q}</p>
      </header>
      <div className={s.stack}>{children}</div>
    </section>
  );
}

/** 달 카드(PKG-1 03 §5): 머리(달 · 절기부터 · 월건 한글(한자) + 가장 좋은 달 · 쉬어 갈 달 · 입춘 전 안내) → 제목 줄(달 한 줄 — 굵게) →
 *  근거 줄(그 달 운 이름 · 세기 점 + 핵심 신살 둘까지 — R-2.1 차례 그대로, periodMarks.coreMarksOf) → 해설 문단. 함수(부품 아님) — 근거 낱말을 바로 만든다. */
function monthItem(v: AnnualView, mo: MonthView, B: (path: string, text: string) => ReactNode, ev: Ev) {
  const t = v.slots.months.cards[mo.key], p = `months.cards.${mo.key}`;
  const flags = <>{mo.isBest ? <span className={ys.yrFlag}>가장 좋은 달</span> : null}{mo.isRest ? <span className={ys.yrFlag} data-k="rest">쉬어 갈 달</span> : null}</>;
  const why = [...mo.top.map(l => ({ k: l.id, n: <>{ev(l.name)} <Dots l={l.level} /></> })), ...mo.marks.map(x => ({ k: x.code, n: ev(x.ko) }))];
  return (
    <div key={mo.key} className={ys.yrItem} data-month={mo.key}>
      <Sub title={mo.label} meta={ev(`${mo.termLine} · ${mo.ganjiLine}`)} flags={flags} note={mo.before} />
      {t?.line ? <p className={`${ys.yrMonthLine} ${s.rv}`} data-block="lead">{B(`${p}.line`, t.line)}</p> : null}
      {why.length ? <p className={ys.yrMonthWhy} data-month-why="">{why.map((x, i) => <Fragment key={x.k}>{i ? <span aria-hidden="true"> · </span> : null}<span>{x.n}</span></Fragment>)}</p> : null}
      {t ? <Text c={B(`${p}.body`, t.body)} /> : null}
    </div>
  );
}
const monthWhy = (ms: readonly MonthView[]): WhyGroup[] => ms.map(mo => ({ name: mo.label, lines: mo.signals.map(x => x.text), extra: [`좋은 신호 ${mo.good} · 쉬어 갈 신호 ${mo.rest}`, ...(mo.marksLine ? [mo.marksLine] : [])] }));
const halfRange = (ms: readonly MonthView[]) => (ms.length ? `${ms[0].label} ~ ${ms.at(-1)!.label}` : "");

/** 나의 한 줄 장(PKG-1: 11장) 머리 질문(지금 질문 그대로 — 나의 한 줄 종류마다). */
export const annualLineQuestion = (l: AnnualView["line"]): string => (!l ? ANNUAL_CHAPTERS[LINE_CH].q : l.kind === "고민" ? "내 고민은 언제 · 무엇을 조심?" : "내 소망은 언제 · 무엇부터?");

/** 타로(PKG-1 02): picks = 서버가 읽은 저장값(다시 열기 — 연출 없음) · draw = 뽑기(개발 미리보기 서버 함수) · reportId = 운영 API. 없으면 엎어 둔 채로만 그린다. */
export type AnnualTarot = { readonly picks?: readonly ShownPick[]; readonly draw?: TarotDrawFn; readonly reportId?: string };
export function AnnualV2({ v, tarot }: { v: AnnualView; tarot?: AnnualTarot }) {
  const S = v.slots, y = v.yearPillar, L = v.line, B = boldOf(v);
  /** 이 책에서 쓴 말풍선 id(책 끝 목록) · 근거 낱말 만들기. */
  const used = new Set<string>(), ev = evidenceOf(used);
  /** 한 줄 답이 이어지는가(위기 한 줄이면 운세 답 없이 안내 글만). */
  const linked = L !== null && !L.crisis, crisis = L?.crisis === true;
  const made = annualMade(v);
  /** 칸이 놓이는 장(sections 표) — 달은 상반기 · 하반기, 해 볼 것은 쓰는 법 · 계획 장. */
  const monthsIn = (n: number) => v.months.filter(mo => annualChapterOf(`months.cards.${mo.key}`)?.n === n);
  const half1 = monthsIn(CH.half1), half2 = monthsIn(CH.half2);
  const useAreas = v.areas.filter(a => S.use?.areas?.[a.id] && annualChapterOf(`use.areas.${a.id}.text`)?.n === CH.use);
  /** 계획 장 분기 아래 그 분기 달의 해 볼 것 — 똑같은 문장은 하나로(달 이름을 모은다). id = 첫 달 열쇠(체크 저장 — 같은 책이면 늘 같다). */
  const tipsOf = (keys: readonly string[]) => {
    const out: { id: string; labels: string[]; tip: string }[] = [];
    for (const k of keys) {
      const c = S.months.cards[k], mo = v.months.find(x => x.key === k);
      if (!c?.tip || !mo || annualChapterOf(`months.cards.${k}.tip`)?.n !== CH.plan) continue;
      const same = out.find(x => x.tip === c.tip);
      if (same) same.labels.push(mo.label); else out.push({ id: k, labels: [mo.label], tip: c.tip });
    }
    return out;
  };
  const lucks1 = v.top3.filter(l => S.glance.lucks[l.id]);
  /** 3장(자미): 책 값 · 칸(칸 파일에 없으면 글 없이 표만 — 검사 checkAnnualLengths가 빈칸 오류로 잡는다). */
  const Z = v.ziwei, ZS = S.ziwei as AnnualView["slots"]["ziwei"] | undefined, dec = Z.chart?.decadal ?? null;
  const areaName = (id: string | null) => AREAS.find(a => a.id === id)?.name ?? null;
  /** 결합(INT-4 — cross.ts 판정): 1장 한 줄은 겹침 영역이 있고 칸이 있을 때만 · 5장은 결합 있는 영역에 칸이 있을 때만. 판정과 칸이 어긋나면 그리지 않는다(검사가 오류로 잡는다). */
  const crossOf = (id: string) => v.cross.areas.find(c => c.area === id) ?? null;
  const gCross = v.cross.glance ? crossOf(v.cross.glance) : null, gCrossText = gCross ? S.glance.cross : undefined;
  const crossWords = (c: CrossArea) => `${c.name} · 명리 ${c.myeongri.levelKo} × ${c.stars.map(x => `${x.mutagenKo} ${x.starKo}`).join(" · ")}`;
  const hasFriend = v.traits.some(t => t.friend !== null);
  /** 3장 시간 없음 「네 별 × 내 결」: 계획(how.ts mine)에 그 사화가 있을 때만 그 칸을 잇는다(시간 있음 책은 칸이 있어도 그리지 않는다 — 검사가 오류로 잡는다). */
  const mineOf = (m: string) => (!Z.hasChart && v.how.plan.mine.some(x => x.mutagen === m) ? ZS?.stars[m as keyof NonNullable<typeof ZS>["stars"]]?.mine : undefined);
  /** 11장 인용(고객의 한 줄 — 글자 그대로, 칠하지 않음). PKG-1 03 §8: 한 줄 답이 이어지면 인용 아래 「이 한 줄을 ○○ 이야기로 읽었어요」(영역 = lineWords 판정). */
  const quote = L ? (
    <section className={`${s.worry} ${s.rv}`} data-line={L.crisis ? "crisis" : L.kind}>
      <span className={s.worryKicker}>나의 한 줄 · {L.kind}</span>
      <blockquote data-block="quote" data-customer="">{L.text}</blockquote>
      {linked ? <div className={ys.yrReadAs} data-read-as={L.area.id}>이 한 줄을 {L.area.name} 이야기로 읽었어요</div> : null}
    </section>
  ) : null;
  /** 3장 미니 명반(§7): 올해 네 별이 놓인 궁 + 명궁만(나머지 칸은 빈 테두리). 출생 시간 없음이면 없음. */
  const board = Z.chart ? (() => {
    const chart = Z.chart;
    return (
      <div className={ys.zwMini} role="group" aria-label={`미니 명반 — ${v.year} 네 별이 놓인 궁과 명궁`} data-ziwei-mini="">
        {BOARD.map(([b, row, col]) => {
          const pl = chart.palaces.find(x => x.branch === b), here = pl ? Z.rows.filter(r => r.palace === pl.id) : [];
          const on = !!pl && (here.length > 0 || pl.id === "myeong");
          return (
            <div key={b} className={ys.zwMiniCell} style={{ gridRow: row, gridColumn: col }} data-on={on ? "" : undefined} data-palace={on && pl ? pl.id : undefined} aria-hidden={on ? undefined : true}>
              {on && pl ? <>
                <span className={ys.zwMiniHead}><b>{PALACE_NAMES[pl.id].ko}</b><span>{b}</span></span>
                {here.map(r => <span key={r.mutagen} className={ys.zwMiniStar}>{r.starKo} <b>{r.mutagenKo}</b></span>)}
              </> : null}
            </div>
          );
        })}
        <span className={ys.zwMiniCenter} aria-hidden="true">{v.year} 네 별<br />· 명궁</span>
      </div>
    );
  })() : null;
  const pages = (
      <TarotProvider initial={tarot?.picks} draw={tarot?.draw} reportId={tarot?.reportId}>
      <div className={s.page}>
        {/* 0 표지(SELECT-03 §5-1): 메인 2027 살아 있는 표지 + 「2027」 깃발 글자(표지 컴포넌트 안). 이름의 신년운 · 발행일 · PERSONAL EDITION은 표지 아래 작게,
            표지 아래 오른쪽에 「*AI 생성 이미지 · 가상인물」. 움직임 줄이기 · WebGL 없음이면 정지 그림(static.webp). */}
        <section id="ch0" data-ch={0} data-section={ANNUAL_CHAPTERS[0].section}>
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
          {ANNUAL_NAV.map(c => <a key={c.n} href={`#ch${c.n}`} data-nav={c.n}>{c.name}</a>)}
        </nav>

        {/* 1 한눈에 — 위에 「이 책 읽는 법」 작은 접기(니다체). 요약 상자 하나(TOP 3 · 그 밖 운 · 좋은 달 · 쉬어 갈 달 · 점 범례), 운 설명은 상자 밖 한 문단. */}
        <Chapter n={1} pre={
          <details className={`${s.more} ${ys.yrGuide}`} data-guide="">
            <summary><span>{READING_GUIDE.summary}</span><b>펼치기</b></summary>
            <div className={s.moreBody}>{READING_GUIDE.lines.map(l => <p key={l.key}>{l.text}</p>)}</div>
          </details>
        }>
          <section className={`${s.panel} ${s.rv}`} data-block="figure" data-summary="">
            <div className={s.panelHead}><h3 className={s.panelTitle}>들어오는 운 TOP {v.top3.length}</h3><span className={s.foot}>{y.ko}년 · {y.term}부터</span></div>
            <div className={s.lucks}>
              {v.top3.map((l, i) => (
                <div key={l.id} className={`${s.luck} ${s.tile}`}>
                  <span className={s.luckRank}>{i + 1}</span><b className={s.luckName}>{l.name}</b><span><Dots l={l.level} /><span className={s.lvl}>{LEVEL_KO[l.level]}</span></span>
                </div>
              ))}
            </div>
            {v.otherLucks.length ? <p className={s.foot}>그 밖에 들어오는 운 · {v.otherLucks.map(l => `${l.name} ${dotsOf(l.level)}`).join(" · ")}</p> : null}
            {v.best.length || v.rest.length ? (
              <p className={ys.yrMonths} data-best-rest="">
                {v.best.length ? <span><b className={ys.yrKey}>가장 좋은 달</b> {v.best.map(m => `${m.label}(${m.term}부터)`).join(" · ")}</span> : null}
                {v.rest.length ? <span><b className={ys.yrKey} data-k="rest">쉬어 갈 달</b> {v.rest.map(m => `${m.label}(${m.term}부터)`).join(" · ")}</span> : null}
              </p>
            ) : null}
            {v.best.length > 1 || v.rest.length > 1 ? <p className={s.foot}>{CODE_LINES.tied}</p> : null}
            <p className={s.foot} data-legend="">{dotLegend("운의 세기", [1, 2, 3])}</p>
          </section>
          {lucks1.map(l => <Lead key={l.id} c={B(`glance.lucks.${l.id}.text`, S.glance.lucks[l.id]!.text)} />)}
          <Lead c={B("glance.comfort.text", S.glance.comfort.text)} />
          <Text c={B("glance.monthBody.text", S.glance.monthBody.text)} />
          {gCross && gCrossText ? <div className={ys.yrItem} data-cross={gCross.area}><Sub title={CROSS_PHRASE.overlap} meta={ev(crossWords(gCross))} /><Lead c={B("glance.cross.text", gCrossText.text)} /></div> : null}
          <Draft sources={[...lucks1.map(l => S.glance.lucks[l.id]!.source), S.glance.comfort.source, S.glance.monthBody.source, ...(gCross && gCrossText ? [gCrossText.source] : [])]} />
        </Chapter>

        {/* 2 올해 기운이 내 판에 닿는 법(INT-3 해석 사슬 — INTERP-01 §4) — 원국 × 2027 표 하나 → 단계 다섯(타고난 판 · 지금 10년 · 올해 기운 · 닿는 자리 · 채움)마다
            소제목(옆 작은 글자 = 계산 값) + 한 문단(원리 한 줄 → 결론 → 해설) → 들어오는 운 다리 한 줄 → 장 끝 근거 접기 하나(올해 신호 · 지금 10년 · 채움 판정 · 대운표). */}
        <Chapter n={2}>
          <section className={`${s.panel} ${s.natalPanel} ${s.rv}`} data-block="figure">
            <div className={s.panelHead}><h3 className={s.panelTitle}>태어난 판 × {v.year} {y.ko}년</h3><span className={s.foot}>올해 글자가 닿는 자리</span></div>
            <div className={s.yearRow}>
              <span className={s.yearTag}>{v.year}<br />{y.ko}년</span>
              <div className={s.yearCell} style={css({ "--c": ELEMENT_COLOR[y.stemEl] })}><b className={s.yearChar}>{y.ganji[0]}</b><span className={s.yearGod}>{ev(y.stemGod)}</span><span className={s.yearLuck}>{ev(y.stemLuck)}</span></div>
              <div className={s.yearCell} style={css({ "--c": ELEMENT_COLOR[y.branchEl] })}><b className={s.yearChar}>{y.ganji[1]}</b><span className={s.yearGod}>{ev(y.branchGod)}</span><span className={s.yearLuck}>{ev(y.branchLuck)}</span></div>
            </div>
            <div className={s.pillars}>
              {v.natal.map(p => (
                <div key={p.key} className={s.pillar} data-pillar={p.key} data-el={p.stemEl} data-el2={p.branchEl} data-me={p.me ? "1" : undefined}>
                  <span data-me={p.me ? "" : undefined}>{p.label}</span>
                  <span>{ev(p.topGod)}</span>
                  <div className={s.cell} data-me={p.me ? "" : undefined} style={css({ "--c": ELEMENT_COLOR[p.stemEl] })}><b>{p.stem}</b><span>{p.stemKo}</span></div>
                  <div className={s.cell} style={css({ "--c": ELEMENT_COLOR[p.branchEl] })}><b>{p.branch}</b><span>{p.branchKo}</span></div>
                  <span>{ev(p.botGod)}</span>
                  <span className={s.touches}>{p.touches.length ? p.touches.map((t, i) => {
                    const id = termIdOf(TOUCH_SHORT[t.kind]);
                    if (id) used.add(id);
                    return <button key={i} type="button" className={`${s.touch} ${ys.yrTouchBtn}`} data-k={t.kind} title={t.name} popoverTarget={id ?? undefined}>{TOUCH_SHORT[t.kind]}</button>;
                  }) : <em className={s.noTouch}>—</em>}</span>
                </div>
              ))}
            </div>
            <p className={s.foot}>{CODE_LINES.touchLegend} {ev(TOUCH_KEYS)}</p>
            <button type="button" className={ys.yrElGuide} popoverTarget={ELEMENT_CARD_ID} aria-label={`오행 안내 — ${GLOSSARY.elements.map(e => e.easy).join(" · ")}`} data-el-guide="">
              <span className={ys.yrElGuideKey}>{ELEMENT_TERM}</span>
              {GLOSSARY.elements.map(e => <span key={e.el} className={ys.yrElGuideItem} style={css({ "--c": ELEMENT_COLOR[e.el] })}><i className={ys.yrElDot} aria-hidden="true" />{e.easy}</span>)}
            </button>
          </section>
          {ANNUAL_STEPS.map(k => (
            <div key={k} className={ys.yrItem} data-step={k}>
              <Sub title={ANNUAL_STEP_KO[k]} meta={ev(v.chain.meta[k])} />
              {S.flow.steps[k] ? <Text c={stepNodes(B, `flow.steps.${k}`, S.flow.steps[k])} /> : null}
            </div>
          ))}
          <Lead c={B("flow.bridge.text", S.flow.bridge.text)} />
          {whyBox(ev, [{ name: "올해 신호", lines: v.fortune.yearUnit.signals.map(x => x.text), extra: [`${y.startKst} ${y.term}부터 ${v.year + 1}년 입춘 전까지 · 좋은 신호 ${v.fortune.yearUnit.good} · 쉬어 갈 신호 ${v.fortune.yearUnit.rest}`] }, ...v.chain.why], <>
            <b className={ys.yrWhyHead}>{LABELS.dayunTable}</b>
            <div className={ys.yrDayun} role="table" aria-label={LABELS.dayunTable} data-dayun-table="">
              {v.chain.dayunRows.map(r => (
                <Fragment key={r.ganji}>
                  <span className={r.current ? ys.yrDayunNow : undefined}>{ev(r.ganji)}{r.current ? ` · ${LABELS.dayunNow}` : ""}</span><span className={r.current ? ys.yrDayunNow : undefined}>{r.span}</span>
                </Fragment>
              ))}
            </div>
          </>)}
          <Draft sources={[...ANNUAL_STEPS.map(k => S.flow.steps[k]?.source ?? "draft"), S.flow.bridge.source]} />
        </Chapter>

        {/* 3 올해 네 별(INT-2 · 판 2.2 §7) — 시간 있음: 네 별 표 하나(사화 · 별 · 떨어진 궁 · 쉬운 뜻) + 유년 명궁 · 대한 줄 → 머리 글 → 별마다 소제목 + 결론 줄 + 해설 → 장 끝 명반 전체 접기.
            시간 없음: 시각 자료 없음 · 「올해 네 별이 하는 일」 소제목 → 머리 글 → 별마다 소제목 + 결론 줄 + 해설 → 명반 접기 자리에 안내 한 줄(궁 · 명반 낱말 없음). 굵게 = 장마다 처음 나오는 사화 이름. */}
        <Chapter n={3}>
          {Z.hasChart ? (
            <section className={`${s.panel} ${s.rv}`} data-block="figure" data-ziwei-table="">
              {board}
              <div className={ys.zwTable} role="table" aria-label="올해 네 별 — 사화 · 별 · 떨어진 궁 · 쉬운 뜻">
                {LABELS.zwTable.map(h => <b key={h} className={ys.yrTableHead}>{h}</b>)}
                {Z.rows.map(r => (
                  <Fragment key={r.mutagen}>
                    <b className={ys.zwTableName}>{ev(r.mutagenKo)}</b><span>{r.starKo}</span><span>{ev(r.palaceKo)}</span><span className={ys.yrTableNote}>{r.mutagenEasy} · {r.palaceEasy}({r.palaceHint})</span>
                  </Fragment>
                ))}
              </div>
              <p className={ys.zwLines}>
                {Z.life ? <span data-ziwei-life=""><b className={ys.zwKey}>{LABELS.zwLife}</b> {ev(`${Z.life.ko}(${Z.life.easy} — ${Z.life.hint}) · ${Z.life.branch}`)}</span> : null}
                {dec ? <span data-ziwei-decadal=""><b className={ys.zwKey}>{LABELS.zwDecadal}</b> {ev(`${PALACE_NAMES[dec.palace].ko}(${PALACE_NAMES[dec.palace].easy}) · ${dec.startYear} ~ ${dec.endYear}`)}</span> : null}
              </p>
            </section>
          ) : <Sub title={LABELS.zwNoTime} />}
          {ZS ? <Text c={B("ziwei.lead.text", ZS.lead.text)} /> : null}
          {Z.rows.map(r => {
            const t = ZS?.stars[r.mutagen], p = `ziwei.stars.${r.mutagen}`;
            return (
              <div key={r.mutagen} className={ys.yrItem} data-ziwei-star={r.mutagen}>
                <Sub title={`${r.mutagenKo} · ${r.starKo}`} meta={ev(Z.hasChart ? `${r.palaceKo} · ${areaName(r.area) ?? r.palaceEasy}` : `${r.mutagenEasy} · ${STAR_NAMES[r.star].easy}`)} />
                {t ? <Text c={stepNodes(B, p, { ...t, mine: mineOf(r.mutagen) })} /> : null}
              </div>
            );
          })}
          {Z.chart ? (
            <details className={s.more} data-ziwei-chart="">
              <summary><span>{LABELS.zwChart}</span><b>펼치기</b></summary>
              <div className={s.moreBody}>
                <div className={ys.zwChart}>
                  {Z.chart.palaces.map(pl => {
                    const here = Z.rows.filter(r => r.palace === pl.id), life = Z.chart!.lifePalace === pl.id, dc = dec?.palace === pl.id;
                    return (
                      <div key={pl.id} className={ys.zwCell} data-palace={pl.id} data-life={life ? "" : undefined} data-decadal={dc ? "" : undefined}>
                        <span className={ys.zwCellHead}><span>{PALACE_NAMES[pl.id].ko}</span><span>{pl.branch}</span></span>
                        <span className={ys.zwCellMajor}>{pl.majors.length ? pl.majors.map(x => STAR_NAMES[x].ko).join(" · ") : LABELS.zwNoMajor}</span>
                        {pl.birthMutagens.map(b => <span key={`${b.mutagen}${b.star}`}>{STAR_NAMES[b.star].ko} {MUTAGEN_NAMES[b.mutagen].ko}</span>)}
                        {here.map(r => <span key={r.mutagen} className={ys.zwCellYear}>{v.year} {r.starKo} {r.mutagenKo}</span>)}
                        {pl.isBody ? <span className={ys.zwCellMark}>{LABELS.zwBody}</span> : null}
                        {life ? <span className={ys.zwCellMark}>{LABELS.zwLife}</span> : null}
                        {dc && dec ? <span className={ys.zwCellMark}>{LABELS.zwDecadal} {dec.startYear} ~ {dec.endYear}</span> : null}
                      </div>
                    );
                  })}
                </div>
                <p>{LABELS.zwChartLegend}</p>
              </div>
            </details>
          ) : <p className={s.foot} data-notime="">{NOTICE_LINES.noTime}</p>}
          {ZS ? <Draft sources={[ZS.lead.source, ...Z.rows.map(r => ZS.stars[r.mutagen].source)]} /> : null}
        </Chapter>

        {/* 4 올해의 카드(타로 ① — 세 장: 여는 · 고비 · 남는). 작가 칸 없음 — 고르는 순간 서버가 뽑고, 풀이는 재료로 조립(TarotSpread · tarotSpread.readingOf). */}
        <Chapter n={YEAR_CARD_CH}>
          <TarotSpot spot="year" ctx={{ spot: "year", top: v.top3.map(l => ({ id: l.id, name: l.name })) }} />
        </Chapter>

        {/* 5 영역별 운 — 장 머리 영역 요약표 하나(영역 · 세기 점 · 좋은 달), 영역마다 소제목 + 한 문단. */}
        <Chapter n={5}>
          <section className={`${s.panel} ${s.rv}`} data-block="figure" data-area-table="">
            <div className={ys.yrTable} role="table" aria-label="영역별 세기와 좋은 달">
              {LABELS.areaTable.map(h => <b key={h} className={ys.yrTableHead}>{h}</b>)}
              {v.areas.map(a => (
                <Fragment key={a.id}>
                  <b className={ys.yrTableName}>{a.name}</b>
                  <span><Dots l={a.level} /><span className={s.lvl}>{LEVEL_KO[a.level]}</span></span>
                  <span>{a.bests.length ? <>{a.bestLabel !== "좋은 달" ? <small className={ys.yrTableNote}>{a.bestLabel} · </small> : null}{a.bests.map(b => `${b.month.label}${b.month.isRest ? "(쉬어 갈 달과 같음)" : ""}`).join(" · ")}</> : "—"}</span>
                </Fragment>
              ))}
            </div>
            <p className={s.foot} data-legend="">{dotLegend("영역 세기", [0, 1, 2, 3])}</p>
          </section>
          {v.areas.map(a => {
            const t = S.areas[a.id], c = crossOf(a.id), ct = c ? t?.cross : undefined;
            return t ? (
              <div key={a.id} className={ys.yrItem} data-area={a.id}>
                <Sub title={a.name} meta={c && ct ? ev(c.phrase) : undefined} />
                <Text c={<>{B(`areas.${a.id}.lead`, t.lead)} {B(`areas.${a.id}.body`, t.body)}</>} />
                {c && ct ? <Lead c={B(`areas.${a.id}.cross`, ct)} /> : null}
              </div>
            ) : null;
          })}
          {whyBox(ev, v.areas.map(a => { const c = crossOf(a.id); return { name: a.name, lines: a.lines.length ? a.lines : [CODE_LINES.noSignal], extra: [...a.bests.map(b => `${a.bestLabel} ${b.month.label}(${b.month.term}부터) · ${b.lines.join(" · ")}`), ...(a.bests.length > 1 ? [CODE_LINES.tied] : []), ...(c ? [`두 풀이: ${crossSummary(c)}`] : [])] }; }))}
          <Draft sources={v.areas.flatMap(a => (S.areas[a.id] ? [S.areas[a.id].source] : []))} />
        </Chapter>

        {/* 6 열두 달 상반기 — 달 × 영역 열지도(열세 달 한 번 · 범례가 읽는 법) → 결론 한 줄 → 1월 ~ 6월(소제목 + 달 제목 줄 + 해설). */}
        <Chapter n={6} titleSub={halfRange(half1)}>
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
            <p className={ys.yrLegend} data-legend=""><span className={s.swatches} aria-hidden="true">{([0, 1, 2, 3] as const).map(l => <i key={l} className={s.heatCell} data-l={l} />)}</span><span>{([0, 1, 2, 3] as const).map(l => LEVEL_KO[l]).join(" · ")} — 영역마다 견준 세기 · 빈 칸은 조용</span></p>
          </section>
          <Lead c={B("months.lead.text", S.months.lead.text)} />
          {half1.map(mo => monthItem(v, mo, B, ev))}
          {whyBox(ev, monthWhy(half1))}
          <Draft sources={[S.months.lead.source, ...half1.flatMap(mo => (S.months.cards[mo.key] ? [S.months.cards[mo.key].source] : []))]} />
        </Chapter>

        {/* 7 열두 달 하반기 — 시각 자료 없음. */}
        <Chapter n={CH.half2} titleSub={halfRange(half2)}>
          {half2.map(mo => monthItem(v, mo, B, ev))}
          {whyBox(ev, monthWhy(half2))}
          <Draft sources={half2.flatMap(mo => (S.months.cards[mo.key] ? [S.months.cards[mo.key].source] : []))} />
        </Chapter>

        {/* 8 나와 올해의 결 — 친구 답이 하나라도 있으면 「성향 · 나 · 친구들」 비교표 하나, 없으면 글만. */}
        <Chapter n={CH.traits}>
          {hasFriend ? (
            <section className={`${s.panel} ${s.rv}`} data-block="figure" data-trait-table="">
              <div className={ys.yrTable} role="table" aria-label="성향 · 나 · 친구들">
                {LABELS.traitTable.map(h => <b key={h} className={ys.yrTableHead}>{h}</b>)}
                {v.traits.map(t => (
                  <Fragment key={t.facet}>
                    <span><b className={ys.yrTableName}>{t.name}</b> <small className={ys.yrTableNote}>{t.desc}</small></span>
                    <span>{t.me !== null ? `${t.me}%` : "—"}</span>
                    <span>{t.friend !== null ? `${t.friend}%` : "—"}</span>
                  </Fragment>
                ))}
              </div>
            </section>
          ) : null}
          {v.traits.map(t => {
            const x = S.traits.items[t.facet];
            return x ? (
              <div key={t.facet} className={ys.yrItem} data-trait={t.facet}>
                <Lead c={B(`traits.items.${t.facet}.lead`, x.lead)} />
                <Text c={B(`traits.items.${t.facet}.body`, x.body)} />
              </div>
            ) : null;
          })}
          {v.how.deeper ? <p className={s.foot} data-lens-deeper="">{NOTICE_LINES.lensDeeper}</p> : null}
          <Draft sources={v.traits.flatMap(t => (S.traits.items[t.facet] ? [S.traits.items[t.facet].source] : []))} />
        </Chapter>

        {/* 9 올해를 쓰는 법(마무리 · INT-5) — 머리 글 한 줄(고정) + 영역별 쓰는 법 목록(영역 이름 · 「어느 운 · 어떤 성향 때문에」 낱말 줄 · 칸 글) + 올해 전체로(채움 고리) + 내 성향으로. */}
        <Chapter n={CH.use}>
          <Lead c={USE_LINES.head} />
          <section className={`${s.panel} ${s.rv}`} data-block="list" data-use="">
            <h3 className={s.panelTitle}>{LABELS.useList}</h3>
            <ul className={ys.yrUse}>{useAreas.map(a => <li key={a.id} className={ys.yrUseItem} data-use-area={a.id} data-pair={v.how.plan.pairs[a.id] ? "" : undefined}><b className={ys.yrUseName}>{a.name}</b><span><small className={ys.yrUseWhy}>{ev(v.how.because[a.id])}</small>{rich(S.use.areas[a.id].text)}</span></li>)}</ul>
          </section>
          {S.use?.year ? <><Sub title={LABELS.useYear} meta={ev(v.how.yearBecause)} /><Text c={B("use.year.text", S.use.year.text)} /></> : null}
          {S.use?.self && v.how.selfBecause ? <><Sub title={LABELS.useSelf} meta={ev(v.how.selfBecause)} /><Text c={B("use.self.text", S.use.self.text)} /></> : null}
          <Draft sources={[...useAreas.map(a => S.use.areas[a.id].source), ...(S.use?.year ? [S.use.year.source] : []), ...(S.use?.self ? [S.use.self.source] : [])]} />
        </Chapter>

        {/* 10 올해 계획 — 분기마다 지금 줄 + 그 분기 달의 해 볼 것(작은 목록 · 같은 문장은 하나로) · 한 줄 다시 부르기. */}
        <Chapter n={CH.plan}>
          <Lead c={B("plan.lead.text", S.plan.lead.text)} />
          {/* PKG-1 03 §9: 체크는 「해 볼 것」마다(분기 줄에는 없음) · 이 기기에 저장(planMemory 인라인 스크립트 — 책마다 열쇠). 칠한 말 단추가 label 안에 들지 않게 체크 이름은 aria-labelledby로. */}
          <section className={`${s.panel} ${s.rv}`} data-block="list" data-plan-root="">
            {v.quarters.map((q, i) => {
              const recall = L && linked && L.recall === i, tips = tipsOf(q.keys);
              return (
                <div key={q.label} className={ys.yrPlanRow}>
                  <p className={ys.yrPlanQ} data-recall={recall ? "" : undefined}>
                    <b className={s.planLabel}>{q.label}</b> · {S.plan.quarters[i]?.text}{recall ? <span className={s.planRecall}><b>나의 한 줄</b><q>{L.text}</q></span> : null}
                  </p>
                  {tips.length ? <ul className={ys.yrTips}>{tips.map(x => (
                    <li key={x.tip} className={ys.yrPlanTip}>
                      <input type="checkbox" id={`plan-${x.id}`} className={s.planCheck} data-plan-tip={x.id} aria-labelledby={`plan-${x.id}-k plan-${x.id}-t`} />
                      <span><label htmlFor={`plan-${x.id}`} id={`plan-${x.id}-k`} className={ys.yrTipsKey}>{x.labels.join(" · ")}</label> · <span id={`plan-${x.id}-t`}>{rich(x.tip)}</span></span>
                    </li>
                  ))}</ul> : null}
                </div>
              );
            })}
          </section>
          <script dangerouslySetInnerHTML={{ __html: planMemoryScript(v.id) }} />
          <Text c={B("plan.note.text", S.plan.note.text)} />
          <Draft sources={[S.plan.lead.source, ...S.plan.quarters.map(q => q.source), ...v.months.flatMap(mo => (S.months.cards[mo.key] ? [S.months.cards[mo.key].source] : []))]} />
        </Chapter>

        {/* 11 나의 한 줄(마무리 · PKG-1: 옛 12 답의 카드 + 13 나의 한 줄을 합침) — 인용 → 풀이(lead) → 해석(body) → 조언(how · star · tip) → 응원 한 줄(cheer).
            타로 ②(답의 카드 — PKG-1 02)는 인용 바로 뒤. 위기 한 줄이면 인용 + 고정 안내 글만(운세 답 · 카드 없음).
            고객의 한 줄은 자기 칸(blockquote)에 글자 그대로(생성 글에는 넣지 않는다). */}
        <Chapter n={LINE_CH} q={annualLineQuestion(L)}>
          {crisis && L ? (
            <>
              {quote}
              {L.guide ? <><Lead c={L.guide[0]} /><p className={`${s.para} ${s.rv}`} data-block="text" data-crisis-guide="">{L.guide.slice(1).map(g => <span key={g} className={s.guideLine}>{telLinked(g)}</span>)}</p></> : null}
            </>
          ) : null}
          {!L ? <p className={s.para} data-block="text">{NOTICE_LINES.noLine}</p> : null}
            {L && linked ? (
              <div className={ys.yrItem} data-line-area={L.area.id}>
                {quote}
                <TarotSpot spot="answer" ctx={{ spot: "answer", area: { id: L.area.id, name: L.area.name, best: L.area.bestLabel, months: L.area.bests.map(b => b.month.label) } }} />
                {S.line ? <><Lead c={B("line.lead", S.line.lead)} /><Text c={B("line.body", S.line.body)} />
                  {S.line.how && v.how.plan.line ? <p className={`${s.para} ${s.rv}`} data-block="text" data-line-how="">{B("line.how", S.line.how)}{S.line.star && v.how.plan.line.stars.length ? <> {B("line.star", S.line.star)}</> : null}</p> : null}
                  <Tip c={B("line.tip", S.line.tip)} />
                  {S.line.cheer ? <p className={`${s.para} ${s.rv}`} data-block="text" data-line-cheer="">{B("line.cheer", S.line.cheer)}</p> : null}</> : null}
              </div>
            ) : null}
            {L && linked && L.note ? <p className={s.foot} data-line-note="">{L.note}</p> : null}
            {L && linked ? whyBox(ev, [{ name: L.area.name, lines: L.area.lines.length ? L.area.lines : [CODE_LINES.noSignal], extra: [...L.area.bests.map(b => `${L.area.bestLabel} ${b.month.label}(${b.month.term}부터)`), ...L.rest.map(r => `쉬어 갈 달 ${r.label}(${r.term}부터)`), ...(v.how.plan.line ? [`무엇 × 어떻게 · ${v.how.plan.line.because}`] : [])] }]) : null}
            {L && linked && S.line ? <Draft sources={[S.line.source]} /> : null}
        </Chapter>

        {/* 12 만든 방법 · 뒷장 (니다체). PKG-1 02: 카드 공유 단추는 지웠다(공유 없음). */}
        <Chapter n={MADE_CH}>
          <section className={`${s.made} ${s.rv}`} data-block="list">
            {made.before.map(r => <div key={r.key} className={s.madeRow}><span>{r.label}</span><p>{r.text}</p></div>)}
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
            {made.after.map(r => <div key={r.key} className={s.madeRow}><span>{r.label}</span><p>{r.text}</p></div>)}
          </section>
          <footer className={`${s.back} ${s.rv}`}>
            <span>{S.back.end}</span>
            <h2>{S.back.title}</h2>
            <p>{made.back}<br />{v.asOf} 발행 · 결리포트</p>
          </footer>
        </Chapter>
      </div>
      </TarotProvider>
  );
  /** 말풍선은 위 모든 낱말 단추를 만든 뒤에 부르고(used가 찬 뒤), 자리는 책 맨 앞(닫혀 있으면 보이지 않음 — 장 HTML을 자르는 검사에 섞이지 않게). */
  return (
    <div className={s.book} style={rootStyleOf("annual") as CSSProperties} data-book={v.id} data-product="annual">
      {popovers(v, used)}
      <div className={s.grain} aria-hidden="true" />
      {pages}
      <Stage seed={v.seed} gl={false} />
    </div>
  );
}

/** 책 끝 말풍선(popover — JS 없음): 오행 카드(§2) 하나 + 이 책에서 쓴 근거 낱말 한 줄 뜻(§6 — 사전 차례). 위의 모든 낱말 단추보다 뒤에 불린다. */
function popovers(v: AnnualView, used: ReadonlySet<string>) {
  const sh = v.myeongri.balance.shares, five = GLOSSARY.entries.find(e => e.terms.includes(ELEMENT_TERM));
  return (
    <>
      <div id={ELEMENT_CARD_ID} popover="auto" className={ys.yrPop} data-el-card="">
        <p className={ys.yrPopHead}><b>{ELEMENT_TERM}</b>{five ? <span>{five.text}</span> : null}</p>
        <ul className={ys.yrElRows}>
          {GLOSSARY.elements.map(e => (
            <li key={e.el} className={ys.yrElRow} style={css({ "--c": ELEMENT_COLOR[e.el] })} data-el-row={e.el}>
              <i className={ys.yrElDot} aria-hidden="true" /><b className={ys.yrElName}>{e.easy} · {e.ko}({e.hanja})</b><span className={ys.yrElPct}>{Math.round(sh[FIVE[e.el]] * 100)}%</span><span className={ys.yrElText}>{e.text}</span>
            </li>
          ))}
        </ul>
        <p className={ys.yrPopFoot}>% = 내 판에서 차지하는 몫<br />낳는 차례: {ELEMENT_CYCLE.map(el => EASY_OF[el]).join(" → ")}</p>
      </div>
      {GLOSSARY.entries.filter(e => used.has(e.id)).map(e => (
        <div key={e.id} id={e.id} popover="auto" className={ys.yrPop} data-gloss={e.id}>
          <p className={ys.yrPopHead}><b>{e.head}</b><span>{e.text}</span></p>
        </div>
      ))}
    </>
  );
}

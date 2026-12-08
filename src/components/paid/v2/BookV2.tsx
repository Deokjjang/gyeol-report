/**
 * 유료 책 v2 시안(R-1) — 종합 장 0~10을 한 장의 긴 세로 스크롤로(PAID-REDESIGN-01 2.4). 서버에서 다 그린다(첫 글 먼저).
 * 움직임 · 3D · 진단은 Stage(클라이언트, three는 첫 글 뒤 동적 import), 명반 누르기는 PalaceDial, 운명 카드 기울이기는 FateCard.
 * 숫자 · 표 · 그림 · 확신도 · 근거 칩은 view.ts 계산값, 글은 slots(캔버스 그대로 · 7c-cut과 고객 입력 자리의 예시 글은 「시안 글」 표시).
 */
import type { CSSProperties, ReactNode } from "react";
import m from "../../mirror/mirror.module.css";
import s from "./book.module.css";
import { Stage } from "./Stage";
import { PalaceDial } from "./PalaceDial";
import { FateCard } from "./FateCard";
import { ROOT_STYLE, ELEMENT_COLOR, SIGHT_COLOR } from "../../../lib/paid/v2/tokens";
import { SIGHTS, SIGHT_NAME, sightsLine, type Sight } from "../../../lib/paid/v2/confidence";
import type { BookV2View } from "../../../lib/paid/v2/view";
import type { DiscoveryCard, SlotSource } from "../../../lib/paid/v2/slots";

const css = (o: Record<string, string | number>) => o as CSSProperties;
const DRAFT_NOTE: Partial<Record<SlotSource, string>> = { "7c-cut": "캔버스에 없는 칸 — 7c 원고를 칸 길이에 맞게 자른 글", example: "고객이 넣는 자리 — 캔버스 예시 글(이 책 주인이 넣은 것이 아님)" };
const Draft = ({ source }: { source: SlotSource }) => (DRAFT_NOTE[source] ? <span className={s.draft} title={DRAFT_NOTE[source]}>시안 글</span> : null);
const Check = () => <svg className={s.check} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>;
const Share = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12" /><path d="M7 8l5-5 5 5" /><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg>;
const Down = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>;
const ShareBtn = ({ label = "이 카드 공유" }: { label?: string }) => <div className={s.shareRow}><button type="button" className={`${m.btn2} ${m.press}`}>{label}</button></div>;

const CHAPTERS = ["표지", "하이라이트", "결과지", "핵심 결", "남이 보는 나", "시선별 깊이", "겹치는 곳", "컨설팅", "흐름", "운명 카드", "만든 방법"] as const;

function Chapter({ n, scene, kicker, title, lead, children }: { n: number; scene?: string; kicker: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section id={`ch${n}`} className={s.chapter} data-ch={n} data-scene={scene}>
      <header className={`${s.chHead} ${s.rv}`}><span className={s.kicker}>{kicker}</span><h2 className={s.chTitle}>{title}</h2>{lead ? <p className={s.chLead}>{lead}</p> : null}</header>
      <div className={s.stack}>{children}</div>
    </section>
  );
}

/** 확신도 줄(2.2): ●●○○ + 단계 + 시선 칩(코드). */
function Conf({ v, id }: { v: BookV2View; id?: string }) {
  const c = id ? v.conf[id] : null;
  if (!c) return null;
  return (
    <div className={s.conf}>
      {c.dots ? <span className={s.dots} data-gl-at aria-label={`네 시선 중 ${c.sights.length}개가 같은 쪽`}>{c.dots}</span> : null}
      <span className={s.confLabel} data-gl-at={c.dots ? undefined : ""}>확신도 {c.label}</span>
      {c.chips.map(ch => <span key={ch.sight} className={s.chip} style={css({ "--c": SIGHT_COLOR[ch.sight] })}><i />{SIGHT_NAME[ch.sight]} · {ch.text}</span>)}
    </div>
  );
}

/** 발견 카드(2.2) — 칸 차례: 헤드라인 → 확신도 · 근거 칩 → 요약 → (그림) → 장면 → 풀이 → 해 볼 것 · 피할 것 → 근거 보기(R-1.2 E: 모든 카드 같은 차례). */
function Discovery({ v, c, sight }: { v: BookV2View; c: DiscoveryCard; sight?: Sight }) {
  const conf = c.judgement ? v.conf[c.judgement] : null;
  const lines = conf ? conf.chips.flatMap(ch => ch.where.map(w => ({ sight: ch.sight, w }))) : [];
  return (
    <article className={`${s.dcard} ${s.rv}`} data-gl={conf ? "s5-card" : undefined} data-sights={conf ? conf.sights.join(",") : undefined} data-against={conf ? conf.against.join(",") : undefined} data-level={conf?.level}>
      <h3 className={s.dHead}>{c.headline}</h3>
      {c.judgement ? <Conf v={v} id={c.judgement} /> : c.chips ? <div className={s.chips}>{c.chips.map(t => <span key={t} className={s.chip} style={css({ "--c": SIGHT_COLOR[sight ?? "myeongri"] })}>{t}</span>)}</div> : null}
      <p className={s.dSum}>{c.summary}</p>
      {c.figure === "elements" ? <Bars5 v={v} /> : null}
      {c.figure === "dayun" ? <Years v={v} /> : null}
      {c.scene ? <p className={s.dScene}>{c.scene}</p> : null}
      <p className={s.dBody}>{c.body}</p>
      {c.tip ? <div className={s.try}><b>해 볼 것</b><span>{c.tip}</span></div> : null}
      {c.avoid ? <div className={s.try}><b>피할 것</b><span>{c.avoid}</span></div> : null}
      {c.why || lines.length ? (
        <details className={s.why}>
          <summary>근거 보기 ›</summary>
          <div className={s.whyBody}>
            {lines.map((l, i) => <div key={i} className={s.whyLine}><i className={s.dot} style={css({ "--c": SIGHT_COLOR[l.sight] })} /><span>{SIGHT_NAME[l.sight]} · {l.w}</span></div>)}
            {c.why ? <p>{c.why}</p> : null}
          </div>
        </details>
      ) : null}
      <Draft source={c.source} />
    </article>
  );
}

function Bars5({ v }: { v: BookV2View }) {
  const max = Math.max(...v.elements.map(e => e.n), 1);
  return (
    <div className={`${s.bars5} ${s.tile}`}>
      {v.elements.map(e => (
        <div key={e.el} style={css({ "--c": ELEMENT_COLOR[e.el] })}><b style={{ color: "var(--c)" }}>{e.ko}</b><div className={s.track}><div className={s.fill} style={css({ "--w": (e.n / max) * 75 })} /></div><span className={s.num}>{e.n}</span></div>
      ))}
    </div>
  );
}

function Years({ v }: { v: BookV2View }) {
  const [a, now, b] = [v.dayun[0], v.dayun.find(d => d.now), v.dayun.at(-1)];
  if (!now) return null;
  return (
    <div className={s.years} aria-label={`지금 대운 ${now.ko} ${now.from}–${now.to}`}>
      <div className={s.rail} /><div className={s.now} style={{ left: "36%", width: "36%" }} />
      {a && a !== now ? <span style={{ left: 4 }}>{a.ko} {a.from}</span> : null}
      <span data-now style={{ left: "39%" }}>{now.ko} · 지금</span>
      {b && b !== now ? <span style={{ right: 4 }}>{b.ko} {b.from}</span> : null}
    </div>
  );
}

export function BookV2({ v }: { v: BookV2View }) {
  const S = v.slots, R = 38, C = 2 * Math.PI * R;
  const hl = (id: string) => S.highlights.find(h => h.id === id)!;
  const conf1 = v.conf[hl("h2").judgement ?? ""];
  const hidden = hl("h4"), hiddenConf = v.conf[hidden.judgement ?? ""];
  const life = v.palaces.find(p => p.role === "life");
  return (
    <div className={s.book} style={ROOT_STYLE as CSSProperties} data-book={v.id}>
      <canvas className={s.gl} id="book-gl" aria-hidden="true" />
      <div className={s.grain} aria-hidden="true" />
      <div className={s.page}>
        {/* 0 표지 (S1 책의 탄생) */}
        <section id="ch0" data-ch={0} data-scene="S1">
          <header className={s.bar}>
            <div className={`${m.wordmark} ${m.sm}`}><b>결리포트</b><span>GYEOL REPORT</span></div>
            <span className={s.barTitle}>{S.cover.header}</span>
            <button type="button" className={`${s.round} ${m.press}`} aria-label="책 공유"><Share /></button>
          </header>
          <div className={s.cover}>
            <div className={s.coverBook} data-gl="s1-book" data-cover>
              <div className={s.coverMeta}><span>{S.cover.edition[0]}</span><span>{S.cover.edition[1]}</span></div>
              <svg className={s.coverRings} viewBox="0 0 248 160" aria-hidden="true"><circle cx="186" cy="54" r="40" fill="none" stroke="currentColor" strokeOpacity="0.16" /><circle cx="186" cy="54" r="62" fill="none" stroke="currentColor" strokeOpacity="0.1" /><circle cx="186" cy="54" r="86" fill="none" stroke="currentColor" strokeOpacity="0.06" /><circle cx="186" cy="54" r="6" fill="currentColor" /><circle cx="148" cy="30" r="3" fill="currentColor" fillOpacity="0.5" /><circle cx="222" cy="98" r="2.5" fill="currentColor" fillOpacity="0.5" /><circle cx="132" cy="86" r="2" fill="currentColor" fillOpacity="0.4" /></svg>
              <div>
                <h1 className={s.coverTitle} id="book-title">{S.cover.title.split(" ").map((w, i) => <span key={i}>{i ? <br /> : null}{w}</span>)}</h1>
                <script dangerouslySetInnerHTML={{ __html: "try{requestAnimationFrame(function(){performance.mark('book-first-text')})}catch(e){}" }} />
                <p className={s.coverName}>{S.cover.gyeolName}</p>
                <div className={s.coverFoot}><span>{S.cover.edition[2]}</span><span>{S.cover.edition[3]}</span></div>
              </div>
            </div>
            <div className={s.coverText}>
              <p className={s.coverLead}>{S.cover.lead}</p>
              <p className={s.coverLine}>{S.cover.conclusion.map((l, i) => <span key={i}>{i ? <br /> : null}{l}</span>)}</p>
              <p className={`${s.mist}`} style={{ fontSize: "var(--t-13)" }}>{S.cover.lensLine}</p>
            </div>
            <div className={s.cue}><span>{S.cover.cue}</span><Down /></div>
          </div>
        </section>

        <nav className={s.nav} aria-label="장 목차">
          {CHAPTERS.slice(1).map((name, i) => <a key={name} href={`#ch${i + 1}`} data-nav={i + 1}>{name}</a>)}
        </nav>

        {/* 1 하이라이트 (S2 무대) */}
        <Chapter n={1} scene="S2" kicker="01" title="하이라이트" lead={`${S.highlights.length}장 · 카드마다 공유`}>
          <div className={`${s.stack} ${s.hlStage}`}>
            {S.highlights.map((h, i) => {
              const isMonth = h.kind === "month";
              return (
                <article key={h.id} className={`${s.card} ${s.hl} ${s.rv} ${isMonth ? s.month : ""}`} data-gl="s2-card" data-i={i}>
                  <span className={s.label}>{h.label}</span>
                  <p className={s.headline}>{h.headline}</p>
                  {h.kind === "top3" ? (
                    <div className={s.top3}>{v.top3.map(t => <div key={t.name} className={s.tile}><b className={`${s.big} ${s.num}`}><span data-count={t.pct}>{t.pct}</span><small>%</small></b><span className={s.mist} style={{ fontSize: "var(--t-13)" }}>{t.name}</span></div>)}</div>
                  ) : null}
                  {h.kind === "lenses" && conf1 ? (
                    <div className={s.sightRows}>{SIGHTS.filter(x => conf1.sights.includes(x)).map(x => { const ch = conf1.chips.find(c => c.sight === x); return (
                      <div key={x} className={`${s.sightRow} ${s.tile}`} style={css({ "--c": SIGHT_COLOR[x] })}><i className={s.dot} /><b>{SIGHT_NAME[x]}</b><span className={s.mist}>{ch?.text}</span><Check /></div>); })}</div>
                  ) : null}
                  {h.kind === "gap" && v.gap ? (
                    <div className={`${s.gapBox} ${s.tile}`}>
                      <div className={s.barRow}><div className={s.barHead}><span>내가 본 나</span><b className={s.num}>{v.gap.meSide} · {v.gap.me}%</b></div><div className={s.track}><div className={s.fill} style={css({ "--w": v.gap.me, "--c": "var(--sight-measure)" })} /></div></div>
                      <div className={s.barRow}><div className={s.barHead}><span>친구들이 본 나</span><b className={s.num}>{v.gap.frSide} · {v.gap.fr}%</b></div><div className={s.track}><div className={s.fill} style={css({ "--w": v.gap.fr, "--c": "var(--pearl)" })} /></div></div>
                      <span className={s.mist} style={{ fontSize: "var(--t-13)" }}>{v.gap.name} · 친구 {v.gap.people}명의 답</span>
                    </div>
                  ) : null}
                  {h.kind === "hidden" && hiddenConf ? (
                    <>
                      <div className={s.chips}>{hiddenConf.chips.map(ch => <span key={ch.sight} className={s.chip} style={css({ "--c": SIGHT_COLOR[ch.sight] })}><i />{SIGHT_NAME[ch.sight]} · {ch.text}{h.chipNotes?.[ch.sight] ? ` — ${h.chipNotes[ch.sight]}` : ""}</span>)}</div>
                      {h.scene ? <div className={`${s.scene} ${s.tile}`}><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="var(--line)" /><path d="M15 25l6 6 12-14" fill="none" stroke="var(--gold)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg><p>{h.scene}</p></div> : null}
                    </>
                  ) : null}
                  {h.kind === "caution" && h.weeks ? (
                    <div className={`${s.weeks} ${s.tile}`}>
                      <div className={s.weekStrip}>{h.weeks.map((w, k) => <div key={w} className={s.week} data-on={k === h.focusWeek ? "" : undefined}>{w}</div>)}</div>
                    </div>
                  ) : null}
                  {isMonth && h.checklist ? (
                    <>
                      <div className={s.monthList}>{h.checklist.map(c => <label key={c.area} className={s.monthItem}><input type="checkbox" /><span><b>{c.area}</b> · {c.text}</span></label>)}</div>
                      {h.foot ? <span className={s.monthFoot}>{h.foot}</span> : null}
                    </>
                  ) : null}
                  {h.body ? <p className={s.body}>{h.body}</p> : null}
                  {!isMonth ? <ShareBtn /> : null}
                  <Draft source={h.source} />
                </article>
              );
            })}
          </div>
        </Chapter>

        {/* 2 결과지 (S3 계기판 · S4 만세력 · 명반) */}
        <Chapter n={2} scene="S3" kicker={S.sheet.kicker} title={S.sheet.title} lead={S.sheet.sub}>
          <section className={`${s.panel} ${s.ringPanel} ${s.rv}`}>
            <div className={s.panelHead}><h3 className={s.panelTitle}>{S.sheet.measureTitle}</h3><span className={s.legend}><span><i className={s.dot} style={css({ "--c": "var(--gold)" })} />나</span><span><i className={s.dot} style={css({ "--c": "var(--pearl)" })} />친구들</span></span></div>
            <div className={s.rings}>
              {v.rings.map(r => {
                const a = ((r.friend ?? 0) / 100) * 2 * Math.PI - Math.PI / 2;
                return (
                  <div key={r.facet} className={`${s.ringTile} ${s.tile} ${s.rv}`} data-gl="s3-ring" data-pct={r.me} data-fr={r.friend ?? ""}>
                    <div className={s.ring}>
                      <svg viewBox="0 0 88 88" aria-hidden="true">
                        <circle cx="44" cy="44" r={R} fill="none" stroke="var(--line)" strokeWidth="7" />
                        <circle className={s.ringArc} cx="44" cy="44" r={R} fill="none" stroke="var(--gold)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${C} ${C}`} strokeDashoffset={C * (1 - r.me / 100)} transform="rotate(-90 44 44)" style={css({ "--len": C })} />
                        {r.friend !== null ? <circle cx={44 + R * Math.cos(a)} cy={44 + R * Math.sin(a)} r="4.5" fill="var(--pearl)" stroke="var(--ink)" strokeWidth="2" /> : null}
                      </svg>
                      <b className={s.num}><span data-count={r.me}>{r.me}</span><small>%</small></b>
                    </div>
                    <b className={s.ringName}>{r.name}</b>
                    <span className={s.ringDesc}>{r.desc}</span>
                    <span className={s.ringFr}>{r.friend !== null ? `친구들 ${r.friend}%` : "나만 답한 면"}</span>
                  </div>
                );
              })}
            </div>
            <div className={s.rows}>
              {v.rows.map(r => (
                <div key={r.facet} className={`${s.row} ${s.rv}`}>
                  <b>{r.name}</b>
                  <div className={s.track}><div className={s.fill} style={css({ "--w": r.me })} />{r.friend !== null ? <i className={s.frMark} style={css({ "--f": r.friend })} /> : null}</div>
                  <b className={s.num}>{r.me}%</b>
                </div>
              ))}
            </div>
            <div className={s.stack} style={{ gap: 8 }}><span className={s.mist} style={{ fontSize: "var(--t-13)" }}>이 {["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열"][v.balanced.length] ?? v.balanced.length} 가지는 한쪽으로 기울지 않은 「균형」이에요</span><div className={s.chips}>{v.balanced.map(b => <span key={b} className={s.chip}>{b}</span>)}</div></div>
            {v.gapNote ? <div className={s.note}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16.5v.5" /></svg><p>{v.gapNote}</p></div> : null}
          </section>

          <section className={`${s.panel} ${s.orbPanel} ${s.rv}`}>
            <div className={s.panelHead}><h3 className={s.panelTitle}>{S.sheet.elementsTitle}</h3><span className={s.mist} style={{ fontSize: "var(--t-13)" }}>명리 · 드러난 여덟 글자</span></div>
            <div className={s.orbs}>
              {v.elements.map(e => (
                <div key={e.el} className={s.orb} style={css({ "--c": ELEMENT_COLOR[e.el], "--n": e.n })} data-gl="s3-orb" data-el={e.el} data-n={e.n}>
                  <div className={s.orbBall}><i data-empty={e.n === 0 ? "" : undefined} /></div>
                  <b className={s.num}>{e.ko} {e.n}</b><span>{e.word}</span>
                </div>
              ))}
            </div>
            <p className={s.body}>{S.sheet.elementsNote}</p>
            <div className={s.chips}>{S.sheet.shinsalChips.map(c => <span key={c} className={s.chip}>{c}</span>)}</div>
          </section>

          <section className={`${s.panel} ${s.rv}`}>
            <div className={s.panelHead}><h3 className={s.panelTitle}>MBTI · {v.mbti.type}</h3><span className={s.mist} style={{ fontSize: "var(--t-13)" }}>입력 · 측정 · 친구들</span></div>
            <div className={s.mbti}>
              {v.mbti.letters.map(l => (
                <div key={l.letter} className={`${s.mbtiTile} ${s.tile}`}>
                  <b>{l.letter}</b><span className={s.mist} style={{ fontSize: "var(--t-13)" }}>{l.word}</span>
                  <div className={s.vbar}><i style={css({ "--h": l.me })} /></div>
                  <b className={s.num}>{l.me}%</b>
                  <span className={s.num} style={{ fontSize: "var(--t-13)", opacity: 0.8 }}>{l.fr !== null ? `친구 ${l.fr}%` : "친구 —"}</span>
                </div>
              ))}
            </div>
            {v.mbti.same ? <div className={s.ok}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg><p>{v.mbti.same}</p></div> : null}
          </section>
        </Chapter>

        <section className={s.chapter} data-scene="S4" style={{ paddingTop: 14 }}>
          <div className={s.stack}>
            <section className={`${s.panel} ${s.natalPanel} ${s.rv}`}>
              <div className={s.panelHead}><h3 className={s.panelTitle}>{S.sheet.natalTitle}</h3><span className={s.mist} style={{ fontSize: "var(--t-13)" }}>명리</span></div>
              <div className={s.pillars}>
                {v.pillars.map(p => (
                  <div key={p.key} className={s.pillar} data-gl="s4-pillar" data-el={p.stemEl} data-el2={p.branchEl} data-me={p.me ? "1" : undefined}>
                    <span data-me={p.me ? "" : undefined}>{p.label}</span>
                    <span>{p.topGod}</span>
                    <div className={s.cell} data-me={p.me ? "" : undefined} style={css({ "--c": ELEMENT_COLOR[p.stemEl] })}><b>{p.stem}</b><span>{p.stemKo}</span></div>
                    <div className={s.cell} style={css({ "--c": ELEMENT_COLOR[p.branchEl] })}><b>{p.branch}</b><span>{p.branchKo}</span></div>
                    <span>{p.botGod}</span>
                  </div>
                ))}
              </div>
              <details className={s.more}>
                <summary><span>{v.chartLine?.replace(/^계산 기준: /, "")}</span><b>자세히 · 지장간 · 운성</b></summary>
                <div className={s.moreBody}>
                  <div className={s.hiddenTable}>
                    <span /> {v.pillars.map(p => <b key={p.key}>{p.label.replace(" · 나", "")}</b>)}
                    <span>지장간</span>{v.pillars.map(p => <span key={p.key}>{p.hidden.join(" ")}</span>)}
                    <span>운성</span>{v.pillars.map(p => <span key={p.key}>{p.stage}</span>)}
                  </div>
                  <p>{v.chartLine}</p>
                </div>
              </details>
              <div className={s.hr} />
              <h4 className={s.sub}>{S.sheet.dayunTitle}</h4>
              <div className={s.dayun}>
                {v.dayun.map(d => (
                  <div key={d.ganji} className={s.dTile} data-now={d.now ? "" : undefined}>
                    <span className={s.num}>{d.now ? `지금 · ${d.from}–${d.to}` : `${d.from}–${d.to}`}</span><b>{d.ko}</b>{d.now ? <span>{S.sheet.dayunNowNote}</span> : null}
                  </div>
                ))}
              </div>
            </section>

            <section className={`${s.panel} ${s.dialPanel} ${s.rv}`}>
              <div className={s.panelHead}><h3 className={s.panelTitle}>{S.sheet.ziweiTitle}</h3><span className={s.mist} style={{ fontSize: "var(--t-13)" }}>{S.sheet.ziweiHint}</span></div>
              <PalaceDial palaces={v.palaces} life={life ? { stars: S.sheet.ziweiLifeStars, note: S.sheet.ziweiCenterNote } : null} />
              <p className={s.legendText}><b style={{ color: "var(--violet)" }}>보라 선</b>{S.sheet.ziweiLegend.replace(/^보라 선/, "")}</p>
            </section>
          </div>
        </section>

        {/* 3 핵심 결 (S5 네 줄기 빛) */}
        <Chapter n={3} scene="S5" kicker="03" title="핵심 결" lead="네 시선이 같이 가리키는 나">
          {S.core.map(c => <Discovery key={c.id} v={v} c={c} />)}
        </Chapter>

        {/* 4 남이 보는 나 */}
        <Chapter n={4} kicker="04" title="남이 보는 나" lead="나는 모르고 친구는 아는 나">
          <Discovery v={v} c={S.others.gapCard} />
          <section className={`${s.panel} ${s.rv}`}>
            <div className={s.panelHead}><h3 className={s.panelTitle}>단어 창</h3><span className={s.mist} style={{ fontSize: "var(--t-13)" }}>친구 {v.words.people}명이 고른 단어</span></div>
            <div className={s.words}>
              <div className={`${s.wordBox} ${s.tile}`}><span>내가 고른 단어</span>{v.words.self.map(w => <div key={w} className={s.word}><b>{w}</b></div>)}</div>
              <div className={`${s.wordBox} ${s.tile}`}><span>친구들이 고른 단어</span>{v.words.friends.map(w => <div key={w.word} className={s.word} data-mine={w.mine ? "" : undefined}><b>{w.word}</b><span className={`${s.num} ${s.mist}`}>{w.count}명</span></div>)}</div>
            </div>
            <p className={s.body}>{S.others.wordsNote.text}</p>
            <Draft source={S.others.wordsNote.source} />
          </section>
          {S.others.cards.map(c => <Discovery key={c.id} v={v} c={c} />)}
        </Chapter>

        {/* 5 시선별 깊이 */}
        <Chapter n={5} kicker="05" title="시선별 깊이" lead="측정 · 명리 · 자미 · MBTI가 각각 보는 나">
          {SIGHTS.map((x, i) => (
            <div key={x} className={s.stack} style={css({ "--c": SIGHT_COLOR[x] })}>
              <div className={`${s.sightHead} ${s.rv}`}><span className={s.sightTag}><i className={s.dot} />{SIGHT_NAME[x]} · 시선 {i + 1}</span><h3>{SIGHT_NAME[x] === "자미" ? "자미두수" : SIGHT_NAME[x]}로 본 나</h3></div>
              {S.depth[x].map(c => <Discovery key={c.id} v={v} c={c} sight={x} />)}
            </div>
          ))}
        </Chapter>

        {/* 6 겹치는 곳 · 갈리는 곳 (S5 일치표) */}
        <Chapter n={6} scene="S5" kicker={S.cross.kicker} title={S.cross.title}>
          <section className={`${s.panel} ${s.rv}`} data-gl="s5-matrix">
            <div className={s.matrix}>
              <span />{SIGHTS.map(x => <b key={x} style={{ color: SIGHT_COLOR[x] }}>{SIGHT_NAME[x]}</b>)}
              {v.matrix.map(r => (
                <MatrixRow key={r.label} label={r.label} marks={r.marks} />
              ))}
            </div>
            <p className={s.mist} style={{ fontSize: "var(--t-13)" }}>{S.cross.legend}</p>
            <div className={`${s.split} ${s.tile}`}><span>{S.cross.split.label}</span><b>{S.cross.split.headline}</b><Conf v={v} id={S.cross.split.judgement} /><p className={s.body}>{S.cross.split.body}</p></div>
          </section>
          {S.cross.cards.map(c => <Discovery key={c.id} v={v} c={c} />)}
        </Chapter>

        {/* 7 컨설팅 */}
        <Chapter n={7} kicker="07" title="컨설팅" lead="일 · 돈 · 사랑 · 관계 · 마음에서 어떻게 쓰나">
          {S.consult.map(k => (
            <section key={k.id} className={`${s.consult} ${s.rv}`}>
              <div className={s.cHead}><span className={s.cIcon}>{k.area}</span><div><b className={s.cTitle}>{k.title}</b><span className={s.cSub}>{k.sub}</span></div></div>
              <div className={s.cBox} data-k="good"><b>강점 쓰는 법</b>{k.strengths.map(t => <p key={t}>· {t}</p>)}</div>
              <div className={s.cBox} data-k="care"><b>조심할 점</b>{k.cautions.map(t => <p key={t}>· {t}</p>)}</div>
              <label className={s.cMonth}><input type="checkbox" /><span><b>이번 달</b> · {k.month}</span></label>
              <Draft source={k.source} />
            </section>
          ))}
        </Chapter>

        {/* 8 흐름 */}
        <Chapter n={8} kicker="08" title="흐름" lead="지금 10년">
          {S.flow.map(c => <Discovery key={c.id} v={v} c={c} sight="myeongri" />)}
        </Chapter>

        {/* 9 운명 카드 · 고민 답 (S6 홀로그램) */}
        <Chapter n={9} scene="S6" kicker="09" title="운명 카드 · 고민 답" lead="우연과 내 판이 만나면">
          <section className={`${s.fate} ${s.rv}`}>
            <span className={s.fateKicker}>{S.fate.kicker}</span>
            <FateCard name={S.fate.name} numeral={S.fate.numeral} />
            <b>{S.fate.headline}</b>
            <p>{S.fate.body}</p>
            <button type="button" className={`${s.violet} ${m.press}`}>{S.fate.share}</button>
          </section>
          <section className={`${s.worry} ${s.rv}`}>
            <span className={s.worryKicker}>{S.worry.kicker}</span>
            <blockquote>{S.worry.question}</blockquote>
            <p>{S.worry.answer.split("**").map((t, i) => (i % 2 ? <strong key={i}>{t}</strong> : <span key={i}>{t}</span>))}</p>
            <Draft source={S.worry.source} />
          </section>
        </Chapter>

        {/* 10 만든 방법 · 뒷장 */}
        <Chapter n={10} kicker="10" title="만든 방법" lead="어떻게 믿나">
          <section className={`${s.made} ${s.rv}`}>
            <div className={s.madeRow}><span>재료</span><p>내가 답한 {v.made.questions}문항 · 친구 {v.made.people}명의 답 · 태어난 날 · 시각 · 곳{v.made.mbti ? ` · MBTI ${v.made.mbti}` : ""}</p></div>
            <div className={s.madeRow}><span>네 시선</span><p>{sightsLine(v.made.counts)}</p></div>
            <div className={s.madeRow}><span>계산 기준</span><p>{v.chartLine?.replace(/^계산 기준: /, "")}</p></div>
            <div className={s.madeRow}><span>그림</span><p>숫자 · 표 · 그림 · 확신도는 모두 계산값 그대로예요</p></div>
          </section>
          <footer className={`${s.back} ${s.rv}`}>
            <span>{S.back.end}</span>
            <h2>{S.back.title}</h2>
            <a href="#ch1" className={`${s.backBtn} ${m.press}`}>{S.back.share}</a>
            <div className={s.backPair}>{S.back.next.map(t => <a key={t} href="#ch0" className={m.press}>{t}</a>)}</div>
            <p>{S.back.ai}<br />{S.back.edition} · <a href="#ch0">{S.back.contact}</a></p>
          </footer>
        </Chapter>
      </div>
      <Stage seed={v.seed} fate={{ name: S.fate.name, numeral: S.fate.numeral }} />
    </div>
  );
}

function MatrixRow({ label, marks }: { label: string; marks: Readonly<Record<Sight, "same" | "opposite" | "quiet">> }) {
  const sym = { same: "●", opposite: "◐", quiet: "·" } as const;
  return (
    <>
      <b className={s.mLabel} data-gl="s5-row" data-marks={SIGHTS.map(x => marks[x]).join(",")}>{label}</b>
      {SIGHTS.map(x => <span key={x} className={s.mk} data-m={marks[x]}>{sym[marks[x]]}</span>)}
    </>
  );
}


"use client";
/**
 * P-4b(P4-design 3절 ①~⑤): paid 입력 칸 — BookInput.tsx(mirror/02와 겹치는 파일)에는 부르는 줄만 두고 칸은 여기 둔다.
 * ② 출생지(국내 시 · 도 → 시 · 군, 해외 도시 찾기, 모르겠어요) · ④ 양력 · 음력 · 윤달 · ① 측정 확인(조회 · 안내 카드) · ⑤ MBTI 없음 한 줄.
 * P-4c(P-4b 답 1장 3 · 2장 h): paid 사람 칸 전체(PaidPersonFields) — v5 Fields는 그대로 두고 paid 상품만 이 칸을 부른다.
 * A는 「나」 + 한 줄(내 답과 함께 읽는 책), 궁합 B는 「상대」. 음력 · 윤달을 고르면 날짜 칸이 연 · 월 · 일 고르기(일 1~30)로 바뀐다.
 * 값 ↔ json.paid는 src/lib/paid/order/screen.ts.
 */
import { useEffect, useState, type ReactNode } from "react";
import type { PersonInputState } from "../../lib/report-generation/reportInputPresentation";
import { CALENDAR_CHOICES, calendarValueOf, decodePlace, encodePlace, isSolarDate, krPlacesOf, krSidoOf, KR_SIDOS, measureStateOf, PAID_SCREEN_COPY, paidMeasureHref, paidSlotChoices, placeLabel, type PaidMeasureState, type PlaceChoice } from "../../lib/paid/order/screen";
import { PAID_MIN_YEAR } from "../../lib/paid/time/policy";
import s from "../../app/dev/book-preview/book.module.css";
import f from "./flow.module.css";
import p from "./paidFields.module.css";

const ABROAD = "__abroad", UNKNOWN = "__unknown";
type AbroadHit = { id: number; name: string; country: string; lon: number; zone: string };

/**
 * paid 사람 칸(v5 Fields 자리). 이름 · 성별 → ④ 양력 · 음력 · 윤달 → 생년월일(양력 = 날짜 칸, 음력 · 윤달 = 연 · 월 · 일) → ② 태어난 곳 → ③ 출생시간(대략 = 출생지 · 그날 시계 12칸).
 * id · name은 v5 Fields와 같다(오류 칸 찾기 · 캡처). self: A(결제하는 사람 = 측정한 본인) — 제목 아래 한 줄.
 */
export function PaidPersonFields({ person, change, prefix, role, self = false, errors, now }: { person: PersonInputState; change: (value: PersonInputState) => void; prefix: string; role: string; self?: boolean; errors: Record<string, string>; now: string }) {
  const err = (key: string) => errors[`${prefix}.${key}`] ? <small id={`${prefix}-${key}-error`} role="alert" className={f.error}>{errors[`${prefix}.${key}`]}</small> : null;
  const a11y = (key: string) => ({ "aria-invalid": Boolean(errors[`${prefix}.${key}`]), "aria-describedby": errors[`${prefix}.${key}`] ? `${prefix}-${key}-error` : undefined });
  const cal = calendarValueOf(person.calendar);
  return <fieldset className={s.fields} data-paid-person={prefix}><legend>{role}</legend>
    {self ? <p className={`${s.wide} ${p.self}`} data-paid-self-note>{PAID_SCREEN_COPY.selfNote}</p> : null}
    <label>이름<input id={`${prefix}-name`} value={person.name} maxLength={30} autoComplete="off" {...a11y("name")} onChange={e => change({ ...person, name: e.target.value })} />{err("name")}</label>
    <label>성별 (필수)<select id={`${prefix}-gender`} value={person.gender} {...a11y("gender")} onChange={e => change({ ...person, gender: e.target.value })}><option value="">미선택</option><option value="FEMALE">여성</option><option value="MALE">남성</option></select>{err("gender")}</label>
    <fieldset className={s.wide} data-paid-calendar><legend>양력 · 음력</legend><div className={s.choices}>
      {/* 양력으로 돌아오면 양력에 없는 날(음력 2월 30일 등)은 비운다. */}
      {CALENDAR_CHOICES.map(([value, label], i) => <label key={value}><input type="radio" id={i === 0 ? `${prefix}-calendar` : undefined} name={`${prefix}-calendar`} checked={cal === value} onChange={() => change({ ...person, calendar: value, ...(value === "solar" && person.birthDate && !isSolarDate(person.birthDate) ? { birthDate: "" } : {}) })} />{label}</label>)}
    </div>{err("calendar")}</fieldset>
    {cal === "solar"
      ? <label className={s.wide}>생년월일<input id={`${prefix}-birthDate`} type="date" min={`${PAID_MIN_YEAR}-01-01`} max={now.slice(0, 10)} value={person.birthDate} {...a11y("birthDate")} onChange={e => change({ ...person, birthDate: e.target.value })} />{err("birthDate")}</label>
      : <LunarDateField person={person} change={change} prefix={prefix} leap={cal === "leap"} now={now} a11y={a11y("birthDate")} error={err("birthDate")} />}
    <PlaceField person={person} change={change} prefix={prefix} error={err("birthPlace")} invalid={Boolean(errors[`${prefix}.birthPlace`])} />
    <fieldset className={s.wide}><legend>출생시간</legend><div className={s.choices}>{[["exact", "정확"], ["approximate", "대략"], ["unknown", "모름"]].map(([value, label]) => <label key={value}><input type="radio" name={`${prefix}-precision`} checked={person.paidBirthTimeMode === value} onChange={() => change({ ...person, paidBirthTimeMode: value as PersonInputState["paidBirthTimeMode"], birthTime: "", timeBranch: "", birthTimeUnknown: value === "unknown" })} />{label}</label>)}</div></fieldset>
    {person.paidBirthTimeMode === "exact" ? <label className={s.wide}>태어난 시각<input id={`${prefix}-birthTime`} type="time" value={person.birthTime} {...a11y("birthTime")} onChange={e => change({ ...person, birthTime: e.target.value })} />{err("birthTime")}</label>
      : person.paidBirthTimeMode === "approximate" ? <label className={s.wide}>대략적인 시간대<select id={`${prefix}-birthTime`} value={person.timeBranch} {...a11y("birthTime")} onChange={e => change({ ...person, timeBranch: e.target.value as PersonInputState["timeBranch"] })}><option value="">시간대 선택</option>{paidSlotChoices(person, now).map(slot => <option key={slot.value} value={slot.value}>{slot.labelKo}</option>)}</select><PaidSlotHint />{err("birthTime")}</label> : null}
  </fieldset>;
}

/**
 * 음력 · 윤달 생년월일: 연(올해 ~ 1930) · 월(1~12, 윤달이면 「윤○월」) · 일(1~30). 셋을 다 고르면 「YYYY-MM-DD」(음력 날짜 그대로)로 넣는다.
 * 고르는 중(셋이 다 차기 전)은 이 칸만 기억하고 생년월일은 비운다. 없는 날(그해 그 달이 29일까지인데 30일 · 없는 윤달)은 다음 쪽으로 갈 때 서버와 같은 말로 막는다.
 */
function LunarDateField({ person, change, prefix, leap, now, a11y, error }: { person: PersonInputState; change: (value: PersonInputState) => void; prefix: string; leap: boolean; now: string; a11y: Record<string, unknown>; error: ReactNode }) {
  const whole = /^(\d{4})-(\d{2})-(\d{2})$/.exec(person.birthDate);
  const [part, setPart] = useState(() => (whole ? { y: whole[1], m: String(Number(whole[2])), d: String(Number(whole[3])) } : { y: "", m: "", d: "" }));
  const shown = whole ? { y: whole[1], m: String(Number(whole[2])), d: String(Number(whole[3])) } : part;
  const pick = (k: "y" | "m" | "d", v: string) => {
    const next = { ...shown, [k]: v };
    setPart(next);
    change({ ...person, birthDate: next.y && next.m && next.d ? `${next.y}-${next.m.padStart(2, "0")}-${next.d.padStart(2, "0")}` : "" });
  };
  const top = Number(now.slice(0, 4)), years = Array.from({ length: Math.max(0, top - PAID_MIN_YEAR + 1) }, (_, i) => String(top - i));
  const n = (k: number) => Array.from({ length: k }, (_, i) => String(i + 1));
  return <fieldset className={`${s.wide} ${p.lunar}`} data-paid-lunar={leap ? "leap" : "lunar"}><legend>생년월일({leap ? "음력 윤달" : "음력"})</legend>
    <div className={p.ymd}>
      <select id={`${prefix}-birthDate`} aria-label="태어난 해(음력)" {...a11y} value={shown.y} onChange={e => pick("y", e.target.value)}><option value="">년</option>{years.map(y => <option key={y} value={y}>{y}년</option>)}</select>
      <select aria-label="태어난 달(음력)" value={shown.m} onChange={e => pick("m", e.target.value)}><option value="">월</option>{n(12).map(m => <option key={m} value={m}>{leap ? "윤" : ""}{m}월</option>)}</select>
      <select aria-label="태어난 날(음력)" value={shown.d} onChange={e => pick("d", e.target.value)}><option value="">일</option>{n(30).map(d => <option key={d} value={d}>{d}일</option>)}</select>
    </div>{error}</fieldset>;
}

function PlaceField({ person, change, prefix, error, invalid }: { person: PersonInputState; change: (value: PersonInputState) => void; prefix: string; error: ReactNode; invalid: boolean }) {
  const chosen = decodePlace(person.birthPlace);
  const [group, setGroup] = useState(() => (chosen?.kind === "kr" ? krSidoOf(chosen.code) ?? "" : chosen?.kind === "abroad" ? ABROAD : chosen?.kind === "unknown" ? UNKNOWN : ""));
  const [query, setQuery] = useState(chosen?.kind === "abroad" ? chosen.name : ""), [found, setFound] = useState<{ readonly q: string; readonly hits: readonly AbroadHit[] } | null>(null);
  const set = (c: PlaceChoice | null) => change({ ...person, birthPlace: c ? encodePlace(c) : "" });
  const pickGroup = (g: string) => {
    setGroup(g);
    if (g === UNKNOWN) return set({ kind: "unknown" });
    const rows = g && g !== ABROAD ? krPlacesOf(g) : [];
    set(rows.length === 1 ? { kind: "kr", code: rows[0].code } : null);
  };
  // 해외 도시 찾기: 입력이 멈추면(0.3초) 조회. 결과는 그 검색어에만 붙는다(검색어가 바뀌면 지난 결과를 보이지 않는다).
  const chosenAbroad = chosen?.kind === "abroad" ? chosen.name : "", q = query.trim(), wanted = group === ABROAD && q !== "" && q !== chosenAbroad;
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    const t = setTimeout(() => { void fetch(`/api/paid/places?q=${encodeURIComponent(q)}`, { cache: "no-store" }).then(r => r.json()).then((b: { ok?: boolean; places?: AbroadHit[] }) => { if (live) setFound({ q, hits: b.ok && Array.isArray(b.places) ? b.places : [] }); }).catch(() => { if (live) setFound({ q, hits: [] }); }); }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [wanted, q]);
  const hits = wanted && found?.q === q ? found.hits : null, searching = wanted && found?.q !== q;
  const cities = group && group !== ABROAD && group !== UNKNOWN ? krPlacesOf(group) : [];
  return <fieldset className={`${s.wide} ${p.place}`} data-paid-place={chosen?.kind ?? ""}><legend>태어난 곳</legend>
    <div className={p.row}>
      <select id={`${prefix}-birthPlace`} aria-label="태어난 시 · 도" aria-invalid={invalid} aria-describedby={invalid ? `${prefix}-birthPlace-error` : undefined} value={group} onChange={e => pickGroup(e.target.value)}>
        <option value="">시 · 도 선택</option>
        {KR_SIDOS.map(x => <option key={x} value={x}>{x}</option>)}
        <option value={ABROAD}>해외에서 태어났어요</option>
        <option value={UNKNOWN}>모르겠어요</option>
      </select>
      {cities.length > 1 ? <select aria-label="태어난 시 · 군" value={chosen?.kind === "kr" ? chosen.code : ""} onChange={e => set(e.target.value ? { kind: "kr", code: e.target.value } : null)}>
        <option value="">시 · 군 선택</option>{cities.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
      </select> : null}
    </div>
    {group === ABROAD ? <div className={p.abroad}>
      <input type="search" aria-label="태어난 도시" placeholder="도시 이름(예: 도쿄, Los Angeles)" value={query} maxLength={40} onChange={e => { setQuery(e.target.value); if (chosen?.kind === "abroad") set(null); }} />
      {hits && hits.length ? <select aria-label="도시 고르기" size={Math.min(hits.length, 5)} value={chosen?.kind === "abroad" ? String(chosen.id) : ""} onChange={e => { const h = hits.find(x => String(x.id) === e.target.value); if (h) { set({ kind: "abroad", ...h }); setQuery(h.name); } }}>
        {hits.map(h => <option key={h.id} value={h.id}>{h.name} · {h.country}</option>)}
      </select> : null}
      <small className={p.hint}>{searching ? "찾는 중…" : hits && !hits.length ? "찾은 도시가 없어요. 다른 이름으로 찾아 주세요." : chosen?.kind === "abroad" ? `고른 곳: ${placeLabel(chosen)} · ${chosen.zone}` : PAID_SCREEN_COPY.placeAbroadHint}</small>
    </div> : null}
    {group === UNKNOWN ? <small className={p.hint} data-paid-place-unknown>{PAID_SCREEN_COPY.placeUnknown}</small> : null}
    {error}
  </fieldset>;
}

/** 대략 시각 12칸 아래 한 줄(paid). */
export const PaidSlotHint = () => <small className={p.hint} data-paid-slot-hint>{PAID_SCREEN_COPY.slotHint}</small>;

/** ① 측정이 없으면 폼 대신 — 무료 측정으로 갔다가(next) 이 상품 입력으로 돌아온다. */
export function PaidMeasureGate({ productSlug }: { productSlug: string }) {
  return <section className={`${s.wide} ${p.gate}`} data-paid-measure-gate>
    <p>{PAID_SCREEN_COPY.measureBody}</p>
    <a className={f.next} href={paidMeasureHref(productSlug)}>{PAID_SCREEN_COPY.measureButton} →</a>
  </section>;
}

/**
 * ① 측정 상태(입력 준비가 끝난 뒤 한 번). internal(개발 검수 화면 /dev/paid-intro)은 조회 대신 주소 값(?measure=none|login · ?mbti=ENFP)을 쓴다 — 캡처용 대역.
 */
export function usePaidMeasure(enabled: boolean, internal: boolean): PaidMeasureState {
  const [state, setState] = useState<PaidMeasureState>({ state: "loading" });
  useEffect(() => {
    if (!enabled) return;
    // 개발 검수 화면(internal)은 주소의 대역(measure=none|login · mbti=)을 쓴다. measure=real이면 운영과 같은 조회(로그인 실제 조회 — P-4b 답 2장 g).
    const q = internal ? new URLSearchParams(window.location.search) : null, m = q?.get("measure") ?? null;
    if (q && m !== "real") {
      const t = setTimeout(() => setState(m === "none" ? { state: "none" } : m === "login" ? { state: "login" } : { state: "ready", mbti: q.get("mbti") ?? "INFP" }), 0);
      return () => clearTimeout(t);
    }
    let live = true;
    void fetch("/api/paid/measure-status", { cache: "no-store", signal: AbortSignal.timeout(15_000) }).then(r => r.json()).then(b => { if (live) setState(measureStateOf(b)); }).catch(() => { if (live) setState({ state: "error" }); });
    return () => { live = false; };
  }, [enabled, internal]);
  return state;
}

/** ⑤ MBTI 「모름」 아래 한 줄(받는 사람만). */
export const PaidMbtiNote = ({ text }: { text: string }) => <small className={p.mbtiNote} data-paid-mbti-note>{text}</small>;

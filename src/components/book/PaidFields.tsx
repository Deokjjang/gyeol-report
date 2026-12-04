"use client";
/**
 * P-4b(P4-design 3절 ①~⑤): paid 입력 칸 — BookInput.tsx(mirror/02와 겹치는 파일)에는 부르는 줄만 두고 칸은 여기 둔다.
 * ② 출생지(국내 시 · 도 → 시 · 군, 해외 도시 찾기, 모르겠어요) · ④ 양력 · 음력 · 윤달 · ① 측정 확인(조회 · 안내 카드) · ⑤ MBTI 없음 한 줄.
 * 값 ↔ json.paid는 src/lib/paid/order/screen.ts.
 */
import { useEffect, useState, type ReactNode } from "react";
import type { PersonInputState } from "../../lib/report-generation/reportInputPresentation";
import { CALENDAR_CHOICES, calendarValueOf, decodePlace, encodePlace, krPlacesOf, krSidoOf, KR_SIDOS, measureStateOf, PAID_SCREEN_COPY, paidMeasureHref, placeLabel, type PaidMeasureState, type PlaceChoice } from "../../lib/paid/order/screen";
import s from "../../app/dev/book-preview/book.module.css";
import f from "./flow.module.css";
import p from "./paidFields.module.css";

const ABROAD = "__abroad", UNKNOWN = "__unknown";
type AbroadHit = { id: number; name: string; country: string; lon: number; zone: string };

/** ④ 양력 · 음력 · 윤달 + ② 태어난 곳. Fields의 생년월일 아래(.wide 두 칸). */
export function PaidBirthFields({ person, change, prefix, errors }: { person: PersonInputState; change: (value: PersonInputState) => void; prefix: string; errors: Record<string, string> }) {
  const err = (key: string) => errors[`${prefix}.${key}`] ? <small id={`${prefix}-${key}-error`} role="alert" className={f.error}>{errors[`${prefix}.${key}`]}</small> : null;
  const cal = calendarValueOf(person.calendar);
  return <>
    <fieldset className={s.wide} data-paid-calendar><legend>양력 · 음력</legend><div className={s.choices}>
      {CALENDAR_CHOICES.map(([value, label], i) => <label key={value}><input type="radio" id={i === 0 ? `${prefix}-calendar` : undefined} name={`${prefix}-calendar`} checked={cal === value} onChange={() => change({ ...person, calendar: value })} />{label}</label>)}
    </div>{err("calendar")}</fieldset>
    <PlaceField person={person} change={change} prefix={prefix} error={err("birthPlace")} invalid={Boolean(errors[`${prefix}.birthPlace`])} />
  </>;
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
    if (internal) {
      const q = new URLSearchParams(window.location.search), m = q.get("measure");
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

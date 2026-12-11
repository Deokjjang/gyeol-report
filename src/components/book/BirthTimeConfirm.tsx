"use client";
/**
 * ORD-1 2(INTERP-01 §23 「출생 시간 확인」): 주문서 「결제하기」 바로 뒤 · 결제수단(결제 화면) 전에 한 번 묻는 창. 판정은 서버(validate-input → order/birthTime.ts)가 한다.
 *  - 갈래 A(시간 모름 · 엔진이 원국을 정함): 6자 안내 → [출생 시간 넣기] [이대로 진행].
 *  - 갈래 B(절기가 바뀌는 날): 시진 고르기(엔진이 그 시진으로 정하는 칸만 고를 수 있다) → 정해지면 그대로 진행(임의 없음).
 *    「모르겠어요」 → 임의 기준(그날 정오) 안내(「임의」 굵게 · 조금 크게) → [출생 시간 넣기] [이대로 진행].
 *  - 닫기(× · Esc · 바깥 누름) · 뒤로 = 결제하지 않는다(창만 닫힌다).
 * 창은 결제수단 시트와 같은 모양(DetailSheet — native dialog: 초점이 창 안에 갇히고, 닫으면 결제하기 단추로 돌아간다). 본문은 aria-describedby로 함께 읽힌다.
 */
import { useEffect, useRef, useState } from "react";
import { DetailSheet } from "../../app/dev/book-preview/BookLegal";
import { BIRTH_TIME_COPY as C, BIRTH_TIME_COPY_VERSION, type BirthConsentClaim, type BirthPersonView } from "../../lib/paid/order/birthTimeCopy";
import bt from "./birthTime.module.css";

/** 창 → 입력 폼(BookForm). slot: 그 시진으로 입력을 바꾼다 · unknown: 시간 모름으로 바꾼다 · edit: 첫 쪽 출생 시간 칸으로 간다 · recheck: 판정을 다시 받는다(결제 준비가 동의를 받지 않았을 때). */
export type BirthTimeAction =
  | { readonly id: "A" | "B"; readonly kind: "slot"; readonly slot: string }
  | { readonly id: "A" | "B"; readonly kind: "unknown" }
  | { readonly id: "A" | "B"; readonly kind: "edit" }
  | { readonly kind: "recheck" };
type Asked = Extract<BirthPersonView, { branch: "A" | "B" }>;
const DESC = "birth-confirm-desc";

export function BirthTimeConfirm({ person, name, onConsent, onAction, onClose }: { person: Asked; name?: string; onConsent: (consent: BirthConsentClaim) => void; onAction: (action: BirthTimeAction) => void; onClose: () => void }) {
  const [stage, setStage] = useState<"ask" | "noon">("ask"), [slot, setSlot] = useState(""), noonRef = useRef<HTMLParagraphElement>(null);
  // 「모르겠어요」로 글이 바뀌면 그 글로 초점을 옮긴다(화면 읽기가 새 안내를 읽는다).
  useEffect(() => { if (stage === "noon") noonRef.current?.focus(); }, [stage]);
  const title = name ? `${C.title} · ${name}` : C.title, id = person.id;
  const edit = <button type="button" className={bt.secondary} onClick={() => onAction({ id, kind: "edit" })}>{C.enterTime}</button>;
  const body = person.branch === "A" ? <>
    <p id={DESC} className={bt.text} data-birth-a>{C.a}</p>
    <div className={bt.actions}>{edit}<button type="button" className={bt.primary} onClick={() => onConsent({ branch: "A", copy: BIRTH_TIME_COPY_VERSION, choice: "proceed" })}>{C.proceed}</button></div>
  </> : stage === "noon" ? <>
    <p id={DESC} ref={noonRef} tabIndex={-1} className={bt.text} data-birth-noon>{C.bNoon[0]}<strong className={bt.arbitrary}>{C.bNoon[1]}</strong>{C.bNoon[2]}</p>
    <div className={bt.actions}>{edit}<button type="button" className={bt.primary} onClick={() => { onAction({ id, kind: "unknown" }); onConsent({ branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "noon" }); }}>{C.proceed}</button></div>
  </> : <>
    <p id={DESC} className={bt.text} data-birth-slot>{C.bSlot}</p>
    <label className={bt.field}>{C.slotLabel}
      <select value={slot} aria-describedby={person.slots.some(o => !o.decides) ? "birth-confirm-hint" : undefined} onChange={e => setSlot(e.target.value)}>
        <option value="">{C.slotPlaceholder}</option>
        {person.slots.map(o => <option key={o.value} value={o.value} disabled={!o.decides}>{o.labelKo}{o.decides ? "" : C.slotBoundary}</option>)}
      </select>
    </label>
    {person.slots.some(o => !o.decides) ? <small id="birth-confirm-hint" className={bt.hint}>{C.slotHint}</small> : null}
    <div className={bt.actions}>
      <button type="button" className={bt.primary} disabled={!slot} onClick={() => { onAction({ id, kind: "slot", slot }); onConsent({ branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "slot", slot }); }}>{C.slotProceed}</button>
      <button type="button" className={bt.secondary} onClick={() => setStage("noon")}>{C.unknown}</button>
      {edit}
    </div>
  </>;
  return <DetailSheet title={title} closeLabel={C.close} describedBy={DESC} data="birth-confirm" onClose={onClose}>{body}</DetailSheet>;
}

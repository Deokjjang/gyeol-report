"use client";
/**
 * ORD-1 2 · INT-4.1(INTERP-01 §23 · §25 12-12 바로잡음 「확인 창은 한 번만」): 주문서 「결제하기」 바로 뒤 · 결제수단(결제 화면) 전에 한 번 묻는 창.
 * 판정은 서버(validate-input → order/birthTime.ts)가 한다. 출생 시간이 빈 주문에만 뜬다.
 *  - 갈래 A(시간 모름 · 엔진이 원국을 정함): 6자 안내 한 줄 → [시간 넣기] [진행].
 *  - 갈래 B(시간 모름 · 절기가 바뀌는 날): 임의 기준(그날 정오) 안내 한 줄(「임의」 굵게 · 조금 크게) → [시간 넣기] [진행]. 창 안에서 시진을 고르는 단계는 없다.
 *  - [시간 넣기] = 주문서 첫 쪽 출생 시간 칸으로 돌아가 초점. 닫기(× · Esc · 바깥 누름) · 뒤로 = 결제하지 않는다(창만 닫힌다).
 * 창은 결제수단 시트와 같은 모양(DetailSheet — native dialog: 초점이 창 안에 갇히고, 닫으면 결제하기 단추로 돌아간다). 본문은 aria-describedby로 함께 읽힌다.
 */
import { DetailSheet } from "../../app/dev/book-preview/BookLegal";
import { BIRTH_TIME_COPY as C, BIRTH_TIME_COPY_VERSION, type BirthConsentClaim, type BirthPersonView } from "../../lib/paid/order/birthTimeCopy";
import bt from "./birthTime.module.css";

/** 창 → 입력 폼(BookForm). edit: 첫 쪽 출생 시간 칸으로 간다 · recheck: 판정을 다시 받는다(결제 준비가 동의를 받지 않았을 때). */
export type BirthTimeAction =
  | { readonly id: "A" | "B"; readonly kind: "edit" }
  | { readonly kind: "recheck" };
type Asked = BirthPersonView & { readonly branch: "A" | "B" };
const DESC = "birth-confirm-desc";

export function BirthTimeConfirm({ person, name, onConsent, onAction, onClose }: { person: Asked; name?: string; onConsent: (consent: BirthConsentClaim) => void; onAction: (action: BirthTimeAction) => void; onClose: () => void }) {
  const title = name ? `${C.title} · ${name}` : C.title, id = person.id, a = person.branch === "A";
  const text = a
    ? <p id={DESC} className={bt.text} data-birth-a>{C.a}</p>
    : <p id={DESC} className={bt.text} data-birth-noon>{C.bNoon[0]}<strong className={bt.arbitrary}>{C.bNoon[1]}</strong>{C.bNoon[2]}</p>;
  const consent: BirthConsentClaim = a ? { branch: "A", copy: BIRTH_TIME_COPY_VERSION, choice: "proceed" } : { branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "noon" };
  return <DetailSheet title={title} closeLabel={C.close} describedBy={DESC} data="birth-confirm" onClose={onClose}>
    {text}
    <div className={bt.actions}>
      <button type="button" className={bt.secondary} onClick={() => onAction({ id, kind: "edit" })}>{C.enterTime}</button>
      <button type="button" className={bt.primary} onClick={() => onConsent(consent)}>{C.proceed}</button>
    </div>
  </DetailSheet>;
}

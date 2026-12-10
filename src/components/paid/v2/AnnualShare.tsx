/**
 * 신년운 공유 카드 2장(SELECT-03 §5-4): 운명 카드 · 대표 카드. 운명 카드와 같은 애시드 틀(접힌 검은 종이 · 망점 · 흰 스티커 테두리) + 「2027」 깃발 글자(Anton · --accent).
 *  - 서버가 그린다(책 JS 0). 공유 단추(popoverTarget)가 브라우저 기본 팝오버로 연다 — 스크립트 없이 열고 닫는다.
 *  - 카드 글은 계산 값 · 시안 글만 쓴다. 고객의 한 줄(나의 한 줄)은 넣지 않는다(SELECT-03 §2 — 한 줄은 책 안에서만).
 *  - 그림 파일(표지 사진)은 쓰지 않는다 — 코드 그림만이라 「AI 생성 이미지」 표기가 필요 없다.
 *  - 이번에는 카드를 보여 주기까지(보내기 · 그림 파일 만들기는 다음 단계).
 */
import type { ReactNode } from "react";
import { anton } from "../../main/coverFonts";
import s from "./book.module.css";
import { AcidCardFace } from "./AcidCard";
import { dotsOf } from "../../../lib/paid/v2/fortune";
import type { AnnualView } from "../../../lib/paid/v2/annualView";

export const SHARE_SHEET_ID = { fate: "share-fate", back: "share-back" } as const;
export type ShareKind = keyof typeof SHARE_SHEET_ID;

/** 「2027」 깃발 글자(표지 .ttl과 같은 꼴 — 글자마다 span). */
const Flag = ({ year }: { year: number }) => (
  <b className={`${s.shareYear} ${anton.className}`} aria-label={String(year)}>{[...String(year)].map((ch, i) => <span key={i} aria-hidden="true">{ch}</span>)}</b>
);

function Sheet({ kind, label, children }: { kind: ShareKind; label: string; children: ReactNode }) {
  const id = SHARE_SHEET_ID[kind];
  return (
    <div id={id} popover="auto" className={s.shareSheet} data-share-sheet={kind} role="dialog" aria-label={label}>
      <div className={s.shareCard} data-share-card={kind}>{children}</div>
      <p className={s.shareNote}>카드 미리보기예요 · 보내기는 다음 단계에서 붙어요</p>
      <button type="button" className={s.shareClose} popoverTarget={id} popoverTargetAction="hide">닫기</button>
    </div>
  );
}

/** 운명 카드 공유: 카드(역방향이면 거꾸로) · 이름 · 낱말. */
export function ShareFateSheet({ v }: { v: AnnualView }) {
  const c = v.tarot.card;
  return (
    <Sheet kind="fate" label={`${v.callName}님의 ${v.year} 운명 카드 미리보기`}>
      <div className={s.shareTop}><span>GYEOL REPORT</span><span>{v.callName}님의 운명 카드</span></div>
      <Flag year={v.year} />
      <div className={s.shareArt}><AcidCardFace card={c} reversed={v.tarot.reversed} uid="share-fate" /></div>
      <b className={s.shareName}>{c.ko} · {c.roman}</b>
      <span className={s.shareSub}>{c.en} · {v.tarot.reversed ? "역방향" : "정방향"}</span>
      <div className={s.shareWords}>{v.tarot.words.map(w => <span key={w} className={s.shareWord}>{w}</span>)}</div>
      <span className={s.shareFoot}>{v.year} 신년운 · 결리포트</span>
    </Sheet>
  );
}

/** 대표 카드 공유: 올해 한 문장(시안 글) · 들어오는 운 TOP · 가장 좋은 달. */
export function ShareBackSheet({ v, line }: { v: AnnualView; line: ReactNode }) {
  return (
    <Sheet kind="back" label={`${v.callName}님의 ${v.year} 신년운 대표 카드 미리보기`}>
      <div className={s.shareTop}><span>GYEOL REPORT</span><span>{v.callName}님의 신년운</span></div>
      <Flag year={v.year} />
      <p className={s.shareLine}>{line}</p>
      <div className={s.shareLucks}>
        {v.top3.map(l => <div key={l.id} className={s.shareLuck}><span>{l.name}</span><span className={s.shareLuckDots}>{dotsOf(l.level)}</span></div>)}
      </div>
      {v.best.length ? <span className={s.shareSub}>가장 좋은 달 · {v.best.map(m => m.label).join(" · ")}</span> : null}
      <span className={s.shareFoot}>PERSONAL EDITION · 결리포트</span>
    </Sheet>
  );
}

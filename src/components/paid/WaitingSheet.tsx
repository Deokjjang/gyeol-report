"use client";
/**
 * P-4d 「결과지 먼저 보기」(P3-8 답 5 · P-4e 답 3장): 대기 화면 먼저 보기 칸. 누르면 열람 화면과 같은 결과지 표(<PaidResultSheet>)를 펼친다.
 * 표는 페이지(서버)가 주인 확인 뒤 넘긴 줄(readWaitingSheet)만 그린다 — 이 칸은 아무것도 묻지 않는다.
 */
import { useState } from "react";
import type { PaidSheetPreview } from "../../lib/paid/order/sheetPreview";
import { PaidResultSheet } from "./PaidResultSheet";

export const WAITING_SHEET_BUTTON = "결과지 먼저 보기";

export function WaitingSheet({ sheet }: { sheet: PaidSheetPreview }) {
  const [open, setOpen] = useState(false);
  // 「1장 먼저 읽기」와 같은 자리 · 꼴(밑줄 단추). 펼치면 가운데 정렬 화면 안에서도 표는 왼쪽 정렬.
  if (!open) return <p className="mt-5"><button type="button" onClick={() => setOpen(true)} data-sheet-preview className="underline underline-offset-4">{WAITING_SHEET_BUTTON}</button></p>;
  return <section aria-label={WAITING_SHEET_BUTTON} data-sheet-preview-open className="mt-8 text-left">
    <PaidResultSheet lines={sheet.lines} pair={sheet.pair} facts={sheet.facts} product={sheet.product} />
  </section>;
}

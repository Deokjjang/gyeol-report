"use server";
/**
 * PKG-1 02 §4 — /dev/book-v2 미리보기 타로 뽑기(서버 함수). 운영 API와 같은 함수(tarotServer.drawShown) · 같은 인터페이스의 메모리 저장소.
 * 열리는 때는 페이지와 같다(bookV2Open — 개발 모드 · 책 시험 모드). 그 밖에는 FORBIDDEN. 서버 프로세스가 살아 있는 동안 같은 책 · 같은 덱은 같은 값.
 * 책 열쇠 = 「시안 사람 · 덱」(페이지가 묶어 넘긴다 — ?deck=값을 바꾸면 새 책처럼 처음부터 뽑는다). DB · 외부 호출 0.
 */
import { bookV2Open } from "../../../lib/paid/v2/trial";
import { memoryTarotStore, type TarotStore } from "../../../lib/paid/v2/tarotStore";
import { drawShown, listShown, type DrawReply, type ShownPick } from "../../../lib/paid/v2/tarotServer";
import type { TarotPick } from "../../../lib/paid/v2/tarotSpread";

const KEY = /^dev:[A-Za-z0-9]{1,8}:[a-z0-9]{1,16}$/;
const g = globalThis as typeof globalThis & { __devTarotRows?: Map<string, TarotPick[]> };
function devStore(): TarotStore {
  return memoryTarotStore((g.__devTarotRows ??= new Map()));
}

export async function devTarotDraw(bookKey: string, spot: string, slot: number): Promise<DrawReply> {
  if (!bookV2Open() || !KEY.test(bookKey)) return { ok: false, code: "FORBIDDEN" };
  return drawShown(devStore(), bookKey, spot, slot);
}

export async function devTarotList(bookKey: string): Promise<ShownPick[]> {
  if (!bookV2Open() || !KEY.test(bookKey)) return [];
  return listShown(devStore(), bookKey);
}

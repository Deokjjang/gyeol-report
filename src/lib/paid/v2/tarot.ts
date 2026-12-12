/**
 * 타로 카드 표(이름 · 번호 · 열쇠말) — 화면 · 서버가 같이 쓰는 순수 값. 번호는 라이더-웨이트(8 힘 · 11 정의).
 * PKG-1 02: 「저장된 운명 카드 한 장」(TarotDraw · 책마다 미리 뽑아 둔 값)은 지웠다. 이제 카드는 읽는 중 고르는 순간 서버가 뽑아 저장한다(tarotStore · tarotSpread).
 * 카드 본문 DB(뜻 · 올해 · 일 · 연애 · 관계 · 돈 · 컨디션 · 조언)는 src/data/paid/v2/t1-tarot-1~3, 우리 그림 설명은 tarot-art.json — 서버 전용 불러오기(materials.ts · tarotText.ts)로만 읽는다.
 */
import tarotData from "../../../data/paid/tarot-major.json";

export type TarotCard = { readonly n: number; readonly roman: string; readonly ko: string; readonly en: string; readonly upright: readonly string[]; readonly reversed: readonly string[] };
export const TAROT: readonly TarotCard[] = (tarotData as { cards: TarotCard[] }).cards;

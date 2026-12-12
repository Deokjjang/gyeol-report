"use client";
/**
 * PKG-1 02 타로 자리 감싸개 — 자리 화면(TarotSpread: 부채 · 연출 · 카드 표)을 따로 나뉜 조각으로 불러온다(AnnualCover와 같은 꼴).
 * 왜: /dev/book-v2는 종합 · 신년운이 한 주소를 나눠 쓴다. 서버 부품(AnnualV2)이 TarotSpread를 바로 가져오면 그 JS가 같은 주소의 책 부품 조각에 섞여
 *   종합 책 JS에도 실린다. 클라이언트 부품 안의 import()는 따로 조각이 되고, 이 감싸개가 그려질 때(신년운)만 받는다.
 * 서버 그림(SSR)에는 자리가 그대로 들어간다. 끝난 약속에 상태를 적어 두어 use()가 다시 기다리지 않는다 — 시험(renderToStaticMarkup)도 같은 글을 받는다.
 * 조각을 못 받으면 자리만 비고 책은 그대로 읽힌다.
 */
import { Suspense, use, type ComponentProps } from "react";

type Mod = typeof import("./TarotSpread");
type Props = ComponentProps<Mod["TarotSpread"]>;
type Tracked = Promise<Mod | null> & { status?: "fulfilled"; value?: Mod | null };

const spread: Tracked = import("./TarotSpread").catch(() => null);
void spread.then(m => { spread.status = "fulfilled"; spread.value = m; });

function Loaded(p: Props) {
  const m = use(spread as Promise<Mod | null>);
  return m ? <m.TarotSpread {...p} /> : null;
}

export function TarotSpot(p: Props) {
  return <Suspense fallback={null}><Loaded {...p} /></Suspense>;
}

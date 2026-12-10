"use client";
/**
 * 신년운 표지 감싸개(MAT-3.2 · SELECT-03 §5-1) — 살아 있는 표지 LivingCover(origin/mirror/02 그대로 · 고치지 않음)를 따로 나뉜 조각으로 불러온다.
 * 왜: /dev/book-v2는 종합 · 신년운이 한 주소를 나눠 쓴다. 서버 부품(AnnualV2)이 LivingCover를 바로 가져오면 표지 JS(셰이더 글 포함)가 같은 주소의 책 부품 조각에 섞여
 *   종합 책 JS에도 실린다(Next 안내: 서버 부품이 클라이언트 부품을 동적으로 가져와도 조각은 나뉘지 않는다). 클라이언트 부품 안의 import()는 따로 조각이 되고,
 *   이 감싸개가 그려질 때(신년운)만 받는다.
 * 서버 그림(SSR)에는 표지가 그대로 들어간다(정지 그림이 먼저 보이고 조각이 오면 살아난다). 끝난 약속에 상태를 적어 두어 use()가 다시 기다리지 않는다 —
 *   시험(renderToStaticMarkup)도 같은 글을 받는다. 조각을 못 받으면 표지 자리만 비고 책은 그대로 읽힌다.
 */
import { Suspense, use, type ComponentProps } from "react";

type Mod = typeof import("../../main/LivingCover");
type Props = ComponentProps<Mod["LivingCover"]>;
type Tracked = Promise<Mod | null> & { status?: "fulfilled"; value?: Mod | null };

const cover: Tracked = import("../../main/LivingCover").catch(() => null);
void cover.then(m => { cover.status = "fulfilled"; cover.value = m; });

function Loaded(p: Props) {
  const m = use(cover as Promise<Mod | null>);
  return m ? <m.LivingCover {...p} /> : null;
}

export function AnnualCover(p: Props) {
  return <Suspense fallback={null}><Loaded {...p} /></Suspense>;
}

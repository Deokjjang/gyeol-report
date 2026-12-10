import { bookExperiencePublicEnabled } from "../lib/book/publicGate";
import { mindForward, mirrorRootEnabled } from "../lib/mirror/gate";
import { MainHub } from "../components/main/MainHub";
import { DEFAULT_VIEWPORT, MIRROR_VIEWPORT } from "../lib/mirror/viewport";
import { MAIN_METADATA } from "../lib/mirror/meta";
import { safeReturnPath } from "../lib/mirror/returnPath";
import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { BookHomeRoute } from "../components/book/BookRoutes";
import Link from "next/link";
import { REPORT_PRICE_LABEL_KO } from "../lib/payment/reportProductCatalog";

import GyeolBrandHeader from "../components/brand/GyeolBrandHeader";
import ProductGrid from "../components/product/ProductGrid";
import HomeReveal from "../components/product/HomeReveal";
import { GYEOL_HOME_PRODUCT_GRID } from "../lib/product/gyeolProducts";
import styles from "./home.module.css";

/** AM: 판매 상태(대운·세운 시각 관문)가 정적 화면에 굳지 않게 60초마다 다시 그린다(ops/config FORTUNE_SALES_OPEN_AT). */
export const revalidate = 60;
/** "/"가 새 메인일 때(정식 공개)만 그 viewport(5.7), 아니면 지금 책 홈 그대로. */
export function generateViewport(): Viewport { return mirrorRootEnabled() ? MIRROR_VIEWPORT : DEFAULT_VIEWPORT; }
/** 정식 공개 뒤 "/" 미리보기 그림 = 애시드 그림 하나(MAIN-01 §12). 그 전에는 사이트 기본(layout) 그대로. */
export function generateMetadata(): Metadata { return mirrorRootEnabled() ? MAIN_METADATA : {}; }
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** 정식 공개 "/" = 새 메인. 예전 "/"로 오던 테스트 표시는 /mind로 그대로 넘긴다(인앱 넘김 · 로그인 복귀 · 공유 링크). */
async function RootMain({ searchParams }: { searchParams?: SearchParams }) {
  const to = mindForward((await searchParams) ?? {}, safeReturnPath);
  if (to) redirect(to);
  return <MainHub />;
}

export default function Home({ searchParams }: { searchParams?: SearchParams } = {}) {
  // 새 메인(MAIN-01 §1 · §12): root 관문(정식 공개)이 열려 있으면 "/"는 표지 허브. 기존 책 홈은 /products(같은 BookHomeRoute · 이벤트 팝업 · 판매 시각 관문)로 간다.
  // 숨은 공개(routes만)에서는 "/"는 지금 홈 그대로이고, 새 메인은 /start · 테스트는 /mind에서 열린다. 검색 값은 root 관문이 열렸을 때만 읽는다(지금 홈은 정적 그대로).
  if (mirrorRootEnabled()) return <RootMain searchParams={searchParams} />;
  if (bookExperiencePublicEnabled()) return <BookHomeRoute />;
  return (
    <main className={styles.home}>
      <div className={styles.container}>
        <GyeolBrandHeader
          className={styles.brandHeader}
          taglineKo="사주와 MBTI를 함께 읽는 자기이해 리포트"
        />
        <header className={styles.hero}>
          <h1 className={styles.headline}>
            나를 읽는
            <br />
            또 하나의 방식
          </h1>
          <div className={styles.secondary}>
            <div className={styles.introduction}>
              <p className={styles.product}>사주 × MBTI 종합 리포트</p>
              <p className={styles.description}>
                명리의 구조와 MBTI의 행동 패턴을 함께 읽어 나를 조금 더
                선명하게 이해하는 리포트.
              </p>
            </div>
            <div className={styles.action}>
              <div className="mb-3 inline-flex max-w-full flex-col gap-1 border-y border-[#d8c8bb] py-2">
                <span className="text-[10px] font-semibold tracking-[0.22em] text-[#7f1d38]">
                  OPENING PRICE
                </span>
                <span className="text-[13px] font-medium text-[#493b32]">
                  오픈 기념 · 모든 리포트 {REPORT_PRICE_LABEL_KO}
                </span>
              </div>
              <p className={styles.meta}>
                결제 후 자동 생성 · 90일 열람
              </p>
              <Link
                href="/report/new?product=saju-mbti-full"
                className={styles.primaryCta}
              >
                내 리포트 만들기 <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </header>
        <section className={styles.collection} aria-labelledby="report-collection-title">
          <div className={styles.collectionHeading}>
            <h2 id="report-collection-title">어떤 리포트를 볼까요?</h2>
            <p>지금 궁금한 나의 모습부터.</p>
          </div>
          <HomeReveal>
            <ProductGrid products={GYEOL_HOME_PRODUCT_GRID} presentation="editorial" />
          </HomeReveal>
          <aside className={styles.notice} aria-label="공통 상품 안내">
            <p className={styles.noticeTitle}>오픈 기념 · 모든 리포트 {REPORT_PRICE_LABEL_KO}</p>
            <p>결제 후 보통 몇 분 안에 제공 · 30분 안에 못 만들면 자동 전액 환불 · 생성일로부터 90일 온라인 열람</p>
            <p className={styles.noticeNote}>자동 생성 디지털 리포트 · 상담이 아닌 참고용 리포트</p>
          </aside>
        </section>
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import { BRAND_DESCRIPTION } from "../sharing/reportShareMetadata";

/**
 * 새 메인 · 심리 · 성향 테스트 · 친구 링크의 미리보기 그림(MAIN-01 §12 · MAIN-02 5): 애시드 그림 하나(결과 · 이름 · 사진 없음).
 * 사이트 기본 미리보기(SHARE_IMAGE)는 유료 공유와 같이 쓰므로 그대로 둔다 — 이 주소들의 페이지 메타만 바꾼다.
 * 그림이 고정이라 주소에 ?v= 꼬리를 붙이지 않는다(그림을 바꾸면 파일 이름을 바꾼다).
 */
export const ANSWER_ME_OG = { url: "/og/og-answerme-1200x630.jpg", width: 1200, height: 630, alt: "ANSWER ME! 나에 대한 인터뷰" } as const;
/**
 * 테스트마다 미리보기 그림(MAIN-06 [5]): ①과 같은 방법(왼쪽 「ANSWER ME!」 · 오려 낸 표지 인물 · 그 테스트 질문 테이프)으로 만든 1200×630.
 * /@아이디/2 · /3 링크 미리보기와 표지 쪽 카톡 카드 그림. 사용자 사진은 쓰지 않는다(메신저가 오래 보관해 내려도 남는다). 번호 없는 /@아이디는 ①.
 */
export const TEST_OG = {
  1: ANSWER_ME_OG,
  2: { url: "/og/og-leader-1200x630.jpg", width: 1200, height: 630, alt: "ANSWER ME! 나 리더형이야?" },
  3: { url: "/og/og-humor-1200x630.jpg", width: 1200, height: 630, alt: "ANSWER ME! 내 유머 방식은?" },
} as const;
export const MIND_LINE = "나에 대한 인터뷰 · 내가 본 나 × 친구가 본 나";

const share = (title: string, description: string, path: string): Metadata => ({
  description,
  openGraph: { title, description, url: path, siteName: "결리포트", locale: "ko_KR", type: "website", images: [ANSWER_ME_OG] },
  twitter: { card: "summary_large_image", title, description, images: [ANSWER_ME_OG.url] },
});
/** 새 메인(정식 공개 "/" · 숨은 공개 /start). 제목은 사이트 기본(「결리포트」). */
export const MAIN_METADATA: Metadata = share("결리포트", BRAND_DESCRIPTION, "/");
/** /mind: 「ANSWER ME! | 결리포트」. */
export const MIND_METADATA: Metadata = { title: "ANSWER ME!", ...share("ANSWER ME! · 결리포트", MIND_LINE, "/mind") };

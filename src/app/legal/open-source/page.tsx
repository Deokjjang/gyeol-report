import { redirect } from "next/navigation";

/**
 * 예전 오픈소스 고지 주소(REDESIGN-01 23.7) → 이용약관 마지막 장 「오픈소스 고지」(24.6).
 * 고지 내용은 src/lib/legal/termsPolicy.ts openSourceTermsBodyKo(같은 생성 자료 src/data/licenses/open-source.json)가 그린다.
 * 약관 화면(v5 Book)의 장에는 id가 없어 글 조각(#:~:text=)으로 그 장 제목까지 내려 준다 — 글 조각을 모르는 브라우저는 약관 맨 위에서 열린다.
 * 307(임시): 유료와 합칠 때 같은 구조로 맞추므로 영구 캐시를 남기지 않는다.
 */
const OPEN_SOURCE_TERMS_PATH = `/terms#:~:text=${encodeURIComponent("오픈소스 고지")}`;

export default function OpenSourcePage() {
  redirect(OPEN_SOURCE_TERMS_PATH);
}

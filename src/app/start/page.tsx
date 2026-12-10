import { notFound, redirect } from "next/navigation";
import { mindForward, mirrorRootEnabled, mirrorRoutesEnabled } from "../../lib/mirror/gate";
import { MainHub } from "../../components/main/MainHub";
import { MIRROR_VIEWPORT } from "../../lib/mirror/viewport";
import { MAIN_METADATA } from "../../lib/mirror/meta";
import { safeReturnPath } from "../../lib/mirror/returnPath";

// 숨은 공개(routes 관문만)의 새 메인(MAIN-01 §12): 표지 허브. 테스트는 /mind.
// 예전 /start로 오던 테스트 표시(「친구에게 물어보기」 ?ask=1 · 인앱 넘김 ?h= · 넘김 실패 표시 ?handoff= · 로그인 안내 ?login=1(R9) ·
// 측정 하고 돌아오기 ?next=(21.14, 사이트 안 경로만))는 /mind로 그대로 넘긴다. 정식 공개(root 관문까지) 뒤에는 "/"가 새 메인이라 "/"로 보낸다. 관문이 닫혀 있으면 404.
export const viewport = MIRROR_VIEWPORT;
export const metadata = MAIN_METADATA;
export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function StartPage({ searchParams }: Props) {
  if (!mirrorRoutesEnabled()) notFound();
  const to = mindForward(await searchParams, safeReturnPath);
  if (to) redirect(to);
  if (mirrorRootEnabled()) redirect("/");
  return <MainHub />;
}

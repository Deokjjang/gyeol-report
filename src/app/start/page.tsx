import { notFound, redirect } from "next/navigation";
import { mirrorRootEnabled, mirrorRoutesEnabled } from "../../lib/mirror/gate";
import { MirrorEntry } from "../../components/mirror/MirrorEntry";
import { MIRROR_VIEWPORT } from "../../lib/mirror/viewport";
import { safeReturnPath } from "../../lib/mirror/returnPath";

// 「남이 본 나」 새 시작 주소(명령 3/3). 숨은 공개(routes 관문만)에서는 여기서 로그인 → 프로필 → 질문지 → 홈이 열린다.
// 정식 공개(root 관문까지) 뒤에는 "/"가 이 서비스라 "/"로 보낸다(쿼리 — 「친구에게 물어보기」 ?ask=1 · 인앱 넘김 ?h= · 넘김 실패 표시 ?handoff= · 로그인 안내 ?login=1(R9) ·
// 측정 하고 돌아오기 ?next=(21.14, 사이트 안 경로만) — 는 그대로). 관문이 닫혀 있으면 404.
export const viewport = MIRROR_VIEWPORT;
export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function StartPage({ searchParams }: Props) {
  if (!mirrorRoutesEnabled()) notFound();
  if (mirrorRootEnabled()) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(await searchParams)) {
      if ((k === "ask" || k === "h" || k === "handoff" || k === "login") && typeof v === "string") q.set(k, v);
      if (k === "next") { const back = safeReturnPath(v); if (back) q.set(k, back); }
    }
    redirect(q.size ? `/?${q}` : "/");
  }
  return <MirrorEntry appPath="/start" />;
}

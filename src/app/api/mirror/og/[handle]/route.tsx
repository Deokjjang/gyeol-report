import { NextResponse, type NextRequest } from "next/server";
import { mirrorRoutesEnabled } from "../../../../../lib/mirror/gate";
import { ANSWER_ME_OG } from "../../../../../lib/mirror/meta";

// 예전 링크 미리보기 그림 주소(/api/mirror/og/아이디?v=… — 이미 보낸 카카오 공유 · 메신저가 기억한 og:image). MAIN-02부터 미리보기는 ANSWER ME 그림 하나라
// 아이디 · 꼬리와 상관없이 그 그림으로 보낸다(결과 · 이름 · 사진 없음). 공개 관문 뒤 — 닫혀 있으면 404.
export function GET(request: NextRequest) {
  if (!mirrorRoutesEnabled()) return new NextResponse(null, { status: 404 });
  return NextResponse.redirect(new URL(ANSWER_ME_OG.url, request.url), { status: 308, headers: { "Cache-Control": "public, max-age=86400", "X-Robots-Tag": "noindex, nofollow, noarchive" } });
}

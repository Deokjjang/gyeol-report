import { NextRequest, NextResponse } from "next/server";
import { mirrorRoutesEnabled } from "../../../../lib/mirror/gate";

// 「남이 본 나」 API: 공개 관문(로컬 개발 · 시험 서버에서만 열림) 뒤. 닫혀 있으면 저장소 · 계정 모듈을 읽지도 않고 404.
async function handle(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  if (!mirrorRoutesEnabled()) return new NextResponse(null, { status: 404 });
  const action = (await context.params).action;
  const [{ handleMirror }, { createAccountPort }, { createMirrorStore }, { scheduleServerFunnel }, { createMirrorPhotos, createModerator }] = await Promise.all([
    import("../../../../lib/mirror/api"), import("../../../../lib/account/supabase"), import("../../../../lib/mirror/store"), import("../../../../lib/analytics/funnelServer"),
    import("../../../../lib/mirror/photos"),
  ]);
  // 단계 수 세기(R9 24.4 — 로그인 완료 · 첫 친구 답): 응답 뒤에. direct = 유입 쿠키 없이(첫 친구 답은 친구 브라우저의 요청이다).
  const funnel = (steps: Parameters<typeof scheduleServerFunnel>[2], userId: string | null, o?: { direct?: boolean }) =>
    scheduleServerFunnel(o?.direct ? { get: () => undefined } : request.cookies, userId, steps);
  // 공유 카드 사진(MAIN-06): 비공개 저장소 · 검사(OpenAI 모더레이션 — 기존 키 이름). 둘 중 하나라도 없으면 「내 사진」을 쓰지 않는다.
  return handleMirror(request, action, { enabled: true, account: createAccountPort(request), store: createMirrorStore(), funnel, photos: createMirrorPhotos(), moderate: createModerator() });
}
export const GET = handle;
export const POST = handle;

import { NextResponse, type NextRequest } from "next/server";
import { mirrorRoutesEnabled } from "../../../../../lib/mirror/gate";
import { handleProblem, normalizeHandle } from "../../../../../lib/mirror/profileRules";

// 「남이 본 나」 링크 미리보기 이미지(/@아이디의 og:image · 카카오 공유 카드 이미지). 공개 관문 뒤 — 닫혀 있으면 404.
// 사진은 쓰지 않는다. 답 받기를 껐거나 예전 · 탈퇴 · 없는 아이디면 이름 · %가 없는 기본 그림(메신저가 예전 주소를 다시 받아도 지운 값이 안 보이게).
// 주소 꼬리 ?v=는 내용 해시(랜딩 메타가 붙인다) — 서버는 읽지 않고 늘 지금 값을 그린다.
export async function GET(_request: NextRequest, context: { params: Promise<{ handle: string }> }) {
  if (!mirrorRoutesEnabled()) return new NextResponse(null, { status: 404 });
  const handle = normalizeHandle(decodeURIComponent((await context.params).handle).replace(/\.png$/, ""));
  if (handleProblem(handle) && handleProblem(handle) !== "reserved") return new NextResponse(null, { status: 404 });
  const [{ previewData }, { renderMirrorOg }] = await Promise.all([import("../../../../../lib/mirror/landing"), import("../../../../../lib/mirror/og")]);
  return renderMirrorOg(await previewData(handle).catch(() => null));
}

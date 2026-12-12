import { NextResponse, type NextRequest } from "next/server";
import { mirrorRoutesEnabled } from "../../../../lib/mirror/gate";

// 운영자 「사진 → 표지」(MAIN-06 [3]): 같은 출처 + 관리자(ADMIN_USER_IDS) + 로그인 12시간 이내를 매번 확인한다. 감사 로그에 남긴다.
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const reply = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

export async function POST(request: NextRequest) {
  if (!mirrorRoutesEnabled()) return new NextResponse(null, { status: 404 });
  const [{ opsSameOrigin }, { adminSession }, { adminResetPhotos }, { createMirrorStore }, { createMirrorPhotos }, { createOpsStores }] = await Promise.all([
    import("../../../../lib/ops/origin"), import("../../../../lib/ops/admin/access"), import("../../../../lib/mirror/api"), import("../../../../lib/mirror/store"),
    import("../../../../lib/mirror/photos"), import("../../../../lib/ops/store"),
  ]);
  if (!opsSameOrigin(request)) return reply({ ok: false, message: "허용되지 않은 요청이에요." }, 403);
  const session = await adminSession(request);
  if (session.status === "none" || !session.userId) return session.finish(reply({ ok: false, message: "허용되지 않은 요청이에요." }, 403));
  if (session.status === "expired") return session.finish(reply({ ok: false, message: "관리자 로그인 시간이 지났어요. 다시 로그인해 주세요." }, 401));
  let handle = "";
  try { const body: unknown = await request.json(); handle = typeof (body as { handle?: unknown })?.handle === "string" ? (body as { handle: string }).handle.slice(0, 40) : ""; }
  catch { return session.finish(reply({ ok: false, message: "요청 형식이 맞지 않아요." }, 400)); }
  const store = createMirrorStore();
  if (!store) return session.finish(reply({ ok: false, message: "DB 설정이 없어요." }, 503));
  const result = await adminResetPhotos(store, createMirrorPhotos(), handle);
  await createOpsStores().audit({ actor: "admin", actorUserId: session.userId, action: "mirror_photo_reset", target: result.ok ? `@${result.handle}` : handle.slice(0, 40) || "-", detail: result.ok ? { cards: result.cards } : { code: result.code } }).catch(() => false);
  if (!result.ok) return session.finish(reply({ ok: false, message: result.code === "NOT_FOUND" ? "그 아이디가 없어요." : "지우지 못했어요. 잠시 뒤 다시 눌러 주세요." }, result.code === "NOT_FOUND" ? 404 : 503));
  return session.finish(reply({ ok: true, handle: result.handle, cards: result.cards }));
}

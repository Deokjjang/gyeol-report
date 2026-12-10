import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { mirrorAppPath, mirrorRoutesEnabled } from "../../../lib/mirror/gate";
import { askTitle, shareDescription } from "../../../lib/mirror/card";
import { ANSWER_ME_OG } from "../../../lib/mirror/meta";
import { mirrorRequestOrigin } from "../../../lib/mirror/trial";
import { handleProblem, normalizeHandle } from "../../../lib/mirror/profileRules";
import { MIRROR_VIEWPORT } from "../../../lib/mirror/viewport";

// 「남이 본 나」 링크 랜딩(gyeolreport.com/@아이디 → src/proxy.ts가 여기로 넘김). 명령 2/3: 친구 응답 흐름(D3) + 링크 미리보기(D4).
// Next에서 폴더 이름 @는 병렬 라우트라 /u/[handle]에 두고, 주소창에는 /@아이디가 그대로 보인다.
// 없는 아이디 · 탈퇴한 아이디는 404, 예전 아이디는 지금 아이디로 영구 이동.
export const viewport = MIRROR_VIEWPORT;
export const dynamic = "force-dynamic";
type Params = { params: Promise<{ handle: string }> };

async function lookup(params: Params["params"]) {
  if (!mirrorRoutesEnabled()) notFound();
  const raw = decodeURIComponent((await params).handle), handle = normalizeHandle(raw);
  if (handleProblem(handle) && handleProblem(handle) !== "reserved") notFound();
  const { landingData } = await import("../../../lib/mirror/landing");
  const found = await landingData(handle);
  if (!found) notFound();
  if (found.status === "moved") permanentRedirect(`/@${found.handle}`);
  if (raw !== handle) permanentRedirect(`/@${handle}`);
  return found.data;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  if (!mirrorRoutesEnabled()) return { robots: { index: false, follow: false } };
  const d = await lookup(params);
  // 미리보기(MAIN-01 §12): 그림은 ANSWER ME 그림 하나(결과 · 이름 · 사진 없음 — 고정 그림이라 ?v= 꼬리 없음). 이름 · 한마디는 og:title · og:description에만(지금처럼).
  //  og:title 「민지는 어떤 사람일까?」 · og:description 한마디(없으면 SHARE_DESCRIPTION). 답 받기를 껐으면 이름 없는 기본 미리보기.
  //  og:image는 이 요청이 들어온 주소로 절대 주소를 만든다(시험 서버 = 터널 주소, 운영 = gyeolreport.com — 회색 그림 원인 now-10).
  const on = d.receiving;
  const title = on ? askTitle(d.name) : "결리포트", description = on ? shareDescription(d.line) : "나의 모든 결";
  const h = await headers(), origin = mirrorRequestOrigin(h.get("x-forwarded-host") ?? h.get("host"), h.get("x-forwarded-proto"));
  const images = [{ url: new URL(ANSWER_ME_OG.url, origin).toString(), width: ANSWER_ME_OG.width, height: ANSWER_ME_OG.height, alt: title }];
  return {
    // 탭 제목(20.9): 뿌리 레이아웃 꼴(「%s | 결리포트」)을 건너뛴다 — 「… · 결리포트 | 결리포트」 · 「결리포트 | 결리포트」 겹침 막기.
    title: { absolute: on ? `${title} · 결리포트` : title }, description, robots: { index: false, follow: false },
    openGraph: { title, description, url: `${origin}/@${d.handle}`, type: "website", siteName: "결리포트", images },
    twitter: { card: "summary_large_image", title, description, images: images.map(i => i.url) },
  };
}

export default async function MirrorLanding({ params }: Params) {
  if (!mirrorRoutesEnabled()) notFound();
  const d = await lookup(params);
  const { FriendEntry } = await import("../../../components/mirror/friend/FriendEntry");
  return <main data-mirror-landing={d.handle} style={{ minHeight: "100dvh", background: "#000" }}>
    <FriendEntry data={d} appPath={mirrorAppPath()} />
  </main>;
}

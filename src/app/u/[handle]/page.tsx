import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { mirrorAppPath, mirrorRoutesEnabled } from "../../../lib/mirror/gate";
import { askTitle, tapeText } from "../../../lib/mirror/card";
import { TEST_OG } from "../../../lib/mirror/meta";
import { mirrorRequestOrigin } from "../../../lib/mirror/trial";
import { handleProblem, normalizeHandle } from "../../../lib/mirror/profileRules";
import { MIRROR_VIEWPORT } from "../../../lib/mirror/viewport";

// 「남이 본 나」 링크 랜딩(gyeolreport.com/@아이디 · /@아이디/1~3(MEASURE-01 6, ?test=N) → src/proxy.ts가 여기로 넘김). 명령 2/3: 친구 응답 흐름(D3) + 링크 미리보기(D4).
// Next에서 폴더 이름 @는 병렬 라우트라 /u/[handle]에 두고, 주소창에는 /@아이디가 그대로 보인다.
// 없는 아이디 · 탈퇴한 아이디는 404, 예전 아이디는 지금 아이디로 영구 이동.
export const viewport = MIRROR_VIEWPORT;
export const dynamic = "force-dynamic";
type Params = { params: Promise<{ handle: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };
/** 테스트 친구 링크(/@아이디/1 · 2 · 3 — proxy가 ?test=N으로 넘긴다). 그 밖의 값은 없음(서버가 마지막 공유 테스트 → ①로 고른다). */
async function testOf(searchParams: Params["searchParams"]): Promise<1 | 2 | 3 | null> {
  const v = (await searchParams)?.test, n = Number(Array.isArray(v) ? v[0] : v);
  return n === 1 || n === 2 || n === 3 ? n : null;
}

async function lookup(params: Params["params"], test: 1 | 2 | 3 | null = null, withPhotos = false) {
  if (!mirrorRoutesEnabled()) notFound();
  const raw = decodeURIComponent((await params).handle), handle = normalizeHandle(raw);
  if (handleProblem(handle) && handleProblem(handle) !== "reserved") notFound();
  const { landingData } = await import("../../../lib/mirror/landing");
  const found = await landingData(handle, { withPhotos });
  if (!found) notFound();
  const tail = test ? `/${test}` : "";
  if (found.status === "moved") permanentRedirect(`/@${found.handle}${tail}`);
  if (raw !== handle) permanentRedirect(`/@${handle}${tail}`);
  return found.data;
}

export async function generateMetadata({ params, searchParams }: Params): Promise<Metadata> {
  if (!mirrorRoutesEnabled()) return { robots: { index: false, follow: false } };
  const test = await testOf(searchParams), d = await lookup(params, test);
  // 미리보기(MAIN-01 §12 · MAIN-06 [5]): 그림은 그 테스트 표지 그림(/@아이디/2 · /3 = ② · ③, 번호 없으면 ① — 결과 · 이름 · 사진 없음, 고정 그림이라 ?v= 꼬리 없음).
  //  og:title 「민지는 어떤 사람일까?」 · og:description 그 테스트 테이프 글(한 줄 — 비우면 그 테스트 질문, MAIN-06.1 [4] · 카톡 설명과 같은 규칙). 답 받기를 껐으면 이름 없는 기본 미리보기.
  //  og:image는 이 요청이 들어온 주소로 절대 주소를 만든다(시험 서버 = 터널 주소, 운영 = gyeolreport.com — 회색 그림 원인 now-10).
  const on = d.receiving;
  const og = TEST_OG[test ?? 1], title = on ? askTitle(d.name) : "결리포트", description = on ? tapeText(d.cards[test ?? 1].line, test ?? 1) : "나의 모든 결";
  const h = await headers(), origin = mirrorRequestOrigin(h.get("x-forwarded-host") ?? h.get("host"), h.get("x-forwarded-proto"));
  const images = [{ url: new URL(og.url, origin).toString(), width: og.width, height: og.height, alt: title }];
  return {
    // 탭 제목(20.9): 뿌리 레이아웃 꼴(「%s | 결리포트」)을 건너뛴다 — 「… · 결리포트 | 결리포트」 · 「결리포트 | 결리포트」 겹침 막기.
    title: { absolute: on ? `${title} · 결리포트` : title }, description, robots: { index: false, follow: false },
    openGraph: { title, description, url: `${origin}/@${d.handle}${test ? `/${test}` : ""}`, type: "website", siteName: "결리포트", images },
    twitter: { card: "summary_large_image", title, description, images: images.map(i => i.url) },
  };
}

export default async function MirrorLanding({ params, searchParams }: Params) {
  if (!mirrorRoutesEnabled()) notFound();
  const test = await testOf(searchParams), d = await lookup(params, test, true);
  const { FriendEntry } = await import("../../../components/mirror/friend/FriendEntry");
  return <main data-mirror-landing={d.handle} style={{ minHeight: "100dvh", background: "#000" }}>
    <FriendEntry data={d} appPath={mirrorAppPath()} test={test} />
  </main>;
}

import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { mirrorAppPath, mirrorRoutesEnabled } from "../../../lib/mirror/gate";
import { previewPath, previewVersion } from "../../../lib/mirror/card";
import { mirrorRequestOrigin } from "../../../lib/mirror/trial";
import { RECORD_TOKEN_RE } from "../../../lib/mirror/api";
import { MIRROR_VIEWPORT } from "../../../lib/mirror/viewport";

// 「남이 본 나」 기록 링크(REDESIGN-01 23.1): 주인이 기록 오른쪽 위 공유로 보낸 /rec/토큰. 로그인 없이 · 인앱 그대로(BrowserGate 없음) · 검색 제외.
// 기록은 /@아이디로는 열리지 않는다. 없는 토큰 · 틀린 꼴 · 탈퇴한 주인 · 결과지 전은 404.
export const viewport = MIRROR_VIEWPORT;
export const dynamic = "force-dynamic";
type Params = { params: Promise<{ token: string }> };

async function lookup(params: Params["params"]) {
  if (!mirrorRoutesEnabled()) notFound();
  const token = (await params).token;
  if (!RECORD_TOKEN_RE.test(token)) notFound();
  const { recordMeta } = await import("../../../lib/mirror/landing");
  const meta = await recordMeta(token);
  if (!meta) notFound();
  return { token, ...meta };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  if (!mirrorRoutesEnabled()) return { robots: { index: false, follow: false } };
  const d = await lookup(params);
  // 미리보기: 제목 「OO의 결 리포트」 · 그림은 「내 하늘」 카드(친구 링크와 같은 그림 주소 — 값이 바뀌면 꼬리가 바뀐다). 결과지 내용은 미리보기에 넣지 않는다.
  const { previewData } = await import("../../../lib/mirror/landing");
  const pv = await previewData(d.handle).catch(() => null);
  const v = pv ? previewVersion({ state: pv.state, line: pv.line, showCount: pv.showCount, receiving: pv.receiving }) : previewVersion({ state: { selfName: null, othersName: null, agreement: null, friends: 0 }, line: null, showCount: false, receiving: false });
  const h = await headers(), origin = mirrorRequestOrigin(h.get("x-forwarded-host") ?? h.get("host"), h.get("x-forwarded-proto"));
  const title = `${d.name}의 결 리포트`, description = "나의 모든 결";
  const images = [{ url: new URL(previewPath(d.handle, v), origin).toString(), width: 1200, height: 630, alt: title }];
  return {
    title: { absolute: `${title} · 결리포트` }, description, robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", siteName: "결리포트", images },
    twitter: { card: "summary_large_image", title, description, images: images.map(i => i.url) },
  };
}

export default async function RecordLinkPage({ params }: Params) {
  const d = await lookup(params);
  const { RecordView } = await import("../../../components/mirror/record/Record");
  return <main data-mirror-record-link style={{ minHeight: "100dvh", background: "#000" }}>
    <RecordView token={d.token} name={d.name} handle={d.handle} receiving={d.receiving} appPath={mirrorAppPath()} />
  </main>;
}

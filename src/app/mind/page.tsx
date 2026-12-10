import { notFound } from "next/navigation";
import { mirrorRoutesEnabled } from "../../lib/mirror/gate";
import { MirrorEntry } from "../../components/mirror/MirrorEntry";
import { MIRROR_VIEWPORT } from "../../lib/mirror/viewport";
import { MIND_METADATA } from "../../lib/mirror/meta";

// 심리 · 성향 테스트(MAIN-01 §3 · §12 — ANSWER ME!): 예전 시작 주소("/" · /start)의 화면 본체 그대로 — 소개 → 필수 60 → 단어 → 나머지(진행할까요?) → 로그인 → 공유 카드 · 기록.
// 관문은 routes와 같다(숨은 공개 · 정식 공개 모두 /mind). 친구 링크는 /@아이디 그대로.
export const viewport = MIRROR_VIEWPORT;
export const metadata = MIND_METADATA;
export const dynamic = "force-dynamic";

export default function MindPage() {
  if (!mirrorRoutesEnabled()) notFound();
  return <MirrorEntry appPath="/mind" />;
}

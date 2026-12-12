import "server-only";
import { RECORD_TOKEN_RE, SIGNED_SECONDS } from "./api";
import type { PhotoCrop, ShareTest } from "./card";
import { createMirrorPhotos } from "./photos";
import { createMirrorStore } from "./store";

/**
 * /@아이디 랜딩에 필요한 공개 값만(이름 · 은하 시드 · 답 받기 + 테스트마다 테이프 한 줄 · 사진). 계정 id는 화면으로 보내지 않는다.
 * cards(MAIN-06): 테스트마다 테이프 한 줄(비우면 null — 화면이 그 테스트 질문) · 사진(주인이 「내 사진」을 골랐고 검사를 통과한 사진만 — 아니면 null = 표지).
 *  사진은 짧은 서명 주소(1시간)로만 — withPhotos일 때만 만든다(미리보기 메타에는 필요 없다).
 */
export type LandingCard = { line: string | null; photo: { url: string; crop: PhotoCrop } | null };
export type LandingData = { name: string; handle: string; galaxySeed: number; receiving: boolean; cards: Record<ShareTest, LandingCard> };
export type LandingLookup = { status: "found"; data: LandingData } | { status: "moved"; handle: string } | null;

export async function landingData(handle: string, o: { withPhotos?: boolean } = {}): Promise<LandingLookup> {
  const store = createMirrorStore();
  if (!store) return null;
  const found = await store.resolveHandle(handle);
  if (!found) return null;
  if (found.status === "moved") return found;
  const [p, rows] = await Promise.all([store.profile(found.userId), store.shareCards(found.userId).catch(() => [])]);
  if (!p) return null;
  const shown = rows.filter(r => r.mode === "photo" && r.check === "pass" && r.photoPath);
  const photos = o.withPhotos && shown.length ? createMirrorPhotos() : null;
  const urls = photos && await photos.ready().catch(() => false) ? await photos.signed(shown.map(r => r.photoPath!), SIGNED_SECONDS).catch(() => new Map<string, string>()) : new Map<string, string>();
  const cards: Record<ShareTest, LandingCard> = { 1: { line: null, photo: null }, 2: { line: null, photo: null }, 3: { line: null, photo: null } };
  for (const r of rows) {
    const url = r.mode === "photo" && r.check === "pass" && r.photoPath ? urls.get(r.photoPath) : undefined;
    cards[r.test] = { line: r.line, photo: url ? { url, crop: r.crop ?? { x: 0.5, y: 0.5, zoom: 1 } } : null };
  }
  return { status: "found", data: { name: p.name, handle: p.handle, galaxySeed: p.galaxySeed, receiving: p.receiving, cards } };
}

/**
 * 기록 링크(/rec/토큰, R8 23.1) 머리 · 미리보기에 필요한 값만: 이름 · 아이디 · 답 받기. 결과지는 화면이 /api/mirror/record-view로 받는다(폭주 제한).
 * 틀린 꼴 · 없는 토큰 · 탈퇴(행이 함께 지워짐) · 결과지 전(85 + 단어 전)은 null → 404.
 * ④(나만 아는 나)만 끝낸 주인도 404 — 기록 링크에는 ④가 없어 보일 결과가 없다(MAIN-05 [7], api.ts recordView와 같은 규칙).
 */
export async function recordMeta(token: string): Promise<{ name: string; handle: string; receiving: boolean } | null> {
  if (!RECORD_TOKEN_RE.test(token)) return null;
  const store = createMirrorStore();
  if (!store) return null;
  const userId = await store.ownerByRecordToken(token);
  if (!userId) return null;
  const [p, self] = await Promise.all([store.profile(userId), store.selfState(userId)]);
  return p && self.done?.tests.some(t => t !== 4) ? { name: p.name, handle: p.handle, receiving: p.receiving } : null;
}

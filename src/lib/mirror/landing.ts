import "server-only";
import { RECORD_TOKEN_RE } from "./api";
import { createMirrorStore } from "./store";

/** /@아이디 랜딩에 필요한 공개 값만(이름 · 한마디 · 은하 시드 · 답 받기). 계정 id는 화면으로 보내지 않는다. */
export type LandingData = { name: string; handle: string; line: string | null; galaxySeed: number; receiving: boolean };
export type LandingLookup = { status: "found"; data: LandingData } | { status: "moved"; handle: string } | null;

export async function landingData(handle: string): Promise<LandingLookup> {
  const store = createMirrorStore();
  if (!store) return null;
  const found = await store.resolveHandle(handle);
  if (!found) return null;
  if (found.status === "moved") return found;
  const p = await store.profile(found.userId);
  return p ? { status: "found", data: { name: p.name, handle: p.handle, line: p.shareLine, galaxySeed: p.galaxySeed, receiving: p.receiving } } : null;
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

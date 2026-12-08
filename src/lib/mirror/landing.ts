import "server-only";
import { personSeed, compareSelf, RECORD_TOKEN_RE, reflectNow } from "./api";
import { ownerPaletteOf, skyView } from "./friend";
import type { Palette } from "./growth";
import type { OgFriend } from "./ogSky";
import type { CardState } from "./card";
import { cardState } from "./report";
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
 * 링크 미리보기(/api/mirror/og/아이디 · 랜딩 메타): 랜딩 값 + 공유 카드와 같은 숫자 · 이름(세션의 card와 같은 함수) + 하늘 그림의 친구 은하(하늘과 같은 skyView — 시드 · 단계 · 무리 · 싱크로율 · 답 수, 이름 · 시각 없음).
 * 지금 아이디만(예전 · 탈퇴 아이디는 null → 기본 그림).
 */
export type PreviewData = LandingData & { showCount: boolean; state: CardState; friends: OgFriend[]; /** 주인 은하 답 색(19.3). */ palette: Palette | null };
export async function previewData(handle: string): Promise<PreviewData | null> {
  const store = createMirrorStore();
  if (!store) return null;
  const found = await store.resolveHandle(handle);
  if (found?.status !== "current") return null;
  const [p, self, board] = await Promise.all([store.profile(found.userId), store.selfState(found.userId), store.board(found.userId)]);
  if (!p) return null;
  // 싱크로율 · 남이 본 나 이름은 결과지 · 하늘과 같은 반영본(R4 답 4 — 반영이 일어나면 여기서도 기록해 둔다), 친구 수 · 은하는 지금 값.
  const rv = self.done ? await reflectNow(store, found.userId, p, self, board, new Date()) : null;
  const state: CardState = rv ? cardState(compareSelf(self), rv.sessions, personSeed(found.userId), board) : { selfName: null, othersName: null, agreement: null, friends: 0 };
  const friends: OgFriend[] = self.everCompleted ? skyView(compareSelf(self), board, null, p.receiving, p.galaxySeed, rv?.sessions).friends.map(f => ({ key: f.key, seed: f.seed, stage: f.stage, group: f.group, agree: f.agree, answered: f.answered, palette: f.palette })) : [];
  return { name: p.name, handle: p.handle, line: p.shareLine, galaxySeed: p.galaxySeed, receiving: p.receiving, showCount: p.shareShowCount, state, friends, palette: self.done ? ownerPaletteOf(compareSelf(self)) : null };
}

/**
 * 기록 링크(/rec/토큰, R8 23.1) 머리 · 미리보기에 필요한 값만: 이름 · 아이디 · 답 받기. 결과지는 화면이 /api/mirror/record-view로 받는다(폭주 제한).
 * 틀린 꼴 · 없는 토큰 · 탈퇴(행이 함께 지워짐) · 결과지 전(85 + 단어 전)은 null → 404.
 */
export async function recordMeta(token: string): Promise<{ name: string; handle: string; receiving: boolean } | null> {
  if (!RECORD_TOKEN_RE.test(token)) return null;
  const store = createMirrorStore();
  if (!store) return null;
  const userId = await store.ownerByRecordToken(token);
  if (!userId) return null;
  const [p, self] = await Promise.all([store.profile(userId), store.selfState(userId)]);
  return p && self.done ? { name: p.name, handle: p.handle, receiving: p.receiving } : null;
}

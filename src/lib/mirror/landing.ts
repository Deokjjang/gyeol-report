import "server-only";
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

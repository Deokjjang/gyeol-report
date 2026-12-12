import "server-only";
import { createSupabaseServerClient } from "../db/supabaseServer";
import { PHOTO_PATH_RE, SIGNED_SECONDS } from "./api";

/**
 * 공유 카드 사진(MAIN-06 [3] · FREE-01 §6): 비공개 저장소 + 짧은 서명 주소, 올릴 때 한 번 뒤에서 조용히 검사(OpenAI 모더레이션).
 * 저장소 · 표는 supabase/migrations/20261212140000_mirror_share_cards.sql. 저장소 설정(Supabase 주소 · 키)이 없거나 저장소가 아직 없으면 「내 사진」을 쓰지 않는다(api.ts photoReady).
 * 시험은 이 두 가지(MirrorPhotos · Moderate)를 흉내 낸 것으로 바꿔 끼운다 — 외부 호출 0.
 */
export const PHOTO_BUCKET = "mirror-share-photos";
/** 파일 이름 규칙 · 서명 주소 기한은 api.ts(PHOTO_PATH_RE · newPhotoPath · SIGNED_SECONDS — 시험이 server-only 없이 읽는다). */

export type MirrorPhotos = {
  /** 저장소가 있는지(없으면 「내 사진」 탭을 숨긴다). */
  ready(): Promise<boolean>;
  put(path: string, jpeg: Uint8Array): Promise<boolean>;
  get(path: string): Promise<Uint8Array | null>;
  remove(paths: readonly string[]): Promise<boolean>;
  /** 탈퇴: 그 사람 폴더({user id}/1 · 2 · 3)의 파일을 모두 지운다. 저장소가 아직 없으면 지울 것이 없어 true. */
  removeUser(userId: string): Promise<boolean>;
  /** 경로 → 짧은 서명 주소(못 만든 경로는 빠진다). */
  signed(paths: readonly string[], seconds?: number): Promise<Map<string, string>>;
};

const absent = (e: { message?: string; statusCode?: string | number; status?: number } | null | undefined) =>
  !!e && (String(e.statusCode ?? e.status ?? "") === "404" || /not\s*found/i.test(e.message ?? ""));
let readyCache: { at: number; ok: boolean } | null = null;

export function createMirrorPhotos(env: Readonly<Record<string, string | undefined>> = process.env): MirrorPhotos | null {
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const storage = () => createSupabaseServerClient().storage;
  const bucket = () => storage().from(PHOTO_BUCKET);
  return {
    async ready() {
      // 저장소가 있으면 5분, 없으면 1분 기억한다(공유 시트를 열 때마다 묻지 않게).
      if (readyCache && Date.now() - readyCache.at < (readyCache.ok ? 300_000 : 60_000)) return readyCache.ok;
      const { data, error } = await storage().getBucket(PHOTO_BUCKET);
      if (error && !absent(error)) return false;
      readyCache = { at: Date.now(), ok: !!data && !error };
      return readyCache.ok;
    },
    async put(path, jpeg) {
      if (!PHOTO_PATH_RE.test(path)) return false;
      const { error } = await bucket().upload(path, jpeg, { contentType: "image/jpeg", upsert: false, cacheControl: "3600" });
      return !error;
    },
    async get(path) {
      if (!PHOTO_PATH_RE.test(path)) return null;
      const { data, error } = await bucket().download(path);
      return error || !data ? null : new Uint8Array(await data.arrayBuffer());
    },
    async remove(paths) {
      const ok = paths.filter(p => PHOTO_PATH_RE.test(p));
      if (!ok.length) return true;
      const { error } = await bucket().remove(ok);
      return !error || absent(error);
    },
    async removeUser(userId) {
      const names: string[] = [];
      for (const t of [1, 2, 3]) {
        const { data, error } = await bucket().list(`${userId}/${t}`, { limit: 100 });
        if (error) { if (absent(error)) return true; return false; }
        for (const f of data ?? []) names.push(`${userId}/${t}/${f.name}`);
      }
      if (!names.length) return true;
      const { error } = await bucket().remove(names);
      return !error;
    },
    async signed(paths, seconds = SIGNED_SECONDS) {
      const ok = [...new Set(paths.filter(p => PHOTO_PATH_RE.test(p)))], out = new Map<string, string>();
      if (!ok.length) return out;
      const { data, error } = await bucket().createSignedUrls(ok, seconds);
      if (error || !data) return out;
      for (const r of data) if (r.path && r.signedUrl && !r.error) out.set(r.path, r.signedUrl);
      return out;
    },
  };
}

// ---------- 사진 검사(OpenAI 모더레이션 — 무료 · 이미지 20MB까지) ----------
/** pass = 통과, block = 걸림(그 사진은 쓰지 않는다), error = 실패 · 5초 넘김(카드에는 쓰고 친구 첫 화면은 표지 — 다음에 열 때 다시). */
export type PhotoVerdict = "pass" | "block" | "error";
export type Moderate = (jpeg: Uint8Array) => Promise<PhotoVerdict>;
export const MODERATION_TIMEOUT_MS = 5000;
/** 막는 분류(FREE-01 §6 성적 · 폭력 · 잔인 · 자해 — 모델이 그림으로 보는 분류 여섯). 얼굴 판정은 하지 않는다. */
export const BLOCK_CATEGORIES = ["sexual", "violence", "violence/graphic", "self-harm", "self-harm/intent", "self-harm/instructions"] as const;
export function photoVerdict(body: unknown): PhotoVerdict {
  const r = (body as { results?: { categories?: Record<string, unknown> }[] } | null)?.results?.[0];
  if (!r?.categories || typeof r.categories !== "object") return "error";
  return BLOCK_CATEGORIES.some(c => r.categories![c] === true) ? "block" : "pass";
}
/** 키(OPENAI_API_KEY — 기존 이름)가 없으면 null(「내 사진」을 쓰지 않는다). */
export function createModerator(env: Readonly<Record<string, string | undefined>> = process.env, fetchImpl: typeof fetch = fetch): Moderate | null {
  const key = env.OPENAI_API_KEY?.trim();
  if (!key) return null;
  return async jpeg => {
    try {
      const res = await fetchImpl("https://api.openai.com/v1/moderations", {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: "omni-moderation-latest", input: [{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}` } }] }),
        signal: AbortSignal.timeout(MODERATION_TIMEOUT_MS),
      });
      return res.ok ? photoVerdict(await res.json()) : "error";
    } catch { return "error"; }
  };
}

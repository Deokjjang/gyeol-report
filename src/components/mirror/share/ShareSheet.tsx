"use client";
/**
 * 공유 시트(REDESIGN-01 11.6 · 21.5 · R9 24.5 · MAIN-02 · MAIN-06 · MAIN-06.2): 위 줄 [표지 | 내 사진] · 오른쪽 X(닫기) → 카드 미리보기 → 카드 바로 아래 「친구 수」 →
 * 아래 아이콘(지름 56 · 간격 32 · 글자 없음): 카카오톡 · 공유 · 사진 저장.
 *  - 저장값은 테스트마다(MAIN-06 [2] · [3]): 한 줄 · 고른 쪽(표지 / 내 사진) · 사진 · 맞춘 자리. 열 때 share-cards로 받아 그대로 보인다.
 *  - 한 줄 = 테이프 연필(MAIN-01 §15.2): 테이프의 연필을 누르면 그 자리에서 쓴다. 비우면 그 테스트 질문. 거르기에 걸리면 「'○○' 부분은 쓸 수 없어요」.
 *  - 내 사진: 폰에서 긴 변 1600 JPEG로 줄여(원본 15MB 넘으면 받지 않음 · 보내는 것은 2MB 이하) 비공개 저장소에 올린다 — 올리는 동안 검사(서버).
 *    걸리면 「이 사진은 쓸 수 없어요」 · 원래대로. 원본 15MB 넘음 = 「사진이 너무 커요」 · 그 밖에 못 엶(디코드 실패 등) = 「이 사진은 열 수 없어요」(MAIN-06.1 [5]). 미리보기 오른쪽 위 작은 ×(저장 그림에는 없음) = 확인 창 없이 내리기(그 칸 표지 · 저장소에서 바로 지움).
 *    저장소 · 검사 키가 없는 곳이면 「내 사진」 탭을 숨긴다(서버가 photo: false).
 *  - 카카오톡: 보이는 대로 — 표지 쪽은 그 테스트 링크 미리보기 그림, 사진 쪽은 사진 카드(표지와 같은 틀)의 가운데 2:1(800×400)을 카카오에 올려(Kakao.Share.uploadImage) 그 그림으로.
 *    운영 키와 도메인 등록이 필요해 시험 서버 · 키 없는 곳에서는 숨긴다.
 *  - 공유: 폰 공유 목록(링크만). 없는 기기는 링크 복사 + 「링크 복사됨」.
 *  - 사진 저장: 아이폰은 그림 파일 공유 창(「이미지 저장」 한 번이면 사진첩 — 웹은 사진첩에 바로 못 쓴다), 안드로이드 · 데스크톱은 바로 내려받기. 끝났을 때만 「사진 저장됨」.
 * 주인은 인앱에 남지 않는다(21.4 — 입구 관문이 기본 브라우저로 넘긴다).
 * 버튼을 누른 순간의 복사 · 공유는 await 없이 바로 부른다(아이폰 사파리는 기다린 뒤의 클립보드 · 공유를 막는다) — 카드 PNG는 미리 만들어 둔다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type WheelEvent as RWheelEvent } from "react";
import Script from "next/script";
import { cardText, DEFAULT_CROP, EMPTY_CARD, kakaoFeed, PHOTO_BLOCKED, PHOTO_RULES, PHOTO_TOO_BIG, PHOTO_UNREADABLE, tapeText, type CardState, type PhotoCrop, type ShareCardView, type ShareCardsView } from "../../../lib/mirror/card";
import { TEST_OG } from "../../../lib/mirror/meta";
import { charCount, LINE_MAX, lineProblem, normalizeLine } from "../../../lib/mirror/profileRules";
import { onTrialHost } from "../../../lib/mirror/trial";
import { testOf, type TestId } from "../../../data/mirror/questions";
import type { KakaoSdk } from "../../../lib/sharing/shareBrowser";
import { copyText, linkHost, mirrorApi, myLink } from "../client";
import { CARD_H, CARD_W, drawCard, drawKakaoPhoto, KAKAO_H, KAKAO_W, moveCrop, type TapeBox } from "./drawCard";
import { archivo } from "../../main/coverFonts";
import s from "../mirror.module.css";
import { COVER_DIR } from "../screens";
import { webEvent } from "../../../lib/analytics/web";
import { funnel } from "../../../lib/analytics/funnel";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
/** 처음 공유(또는 링크 복사)한 때의 친구 수(이 기기). 스토리 안내 한 번(11.6)의 조건 — MirrorApp이 읽는다. */
export const SHARED_KEY = "gyeol-mirror-shared-v2", STORY_HINT_KEY = "gyeol-mirror-story-hint-v2";
/** 첫 공유(R9 24.4 숫자 재기): 이 기기에서 처음 공유(카카오 · 공유 · 사진 저장 · 기록 링크)한 때 한 번. */
const SHARE_FIRST_KEY = "gyeol-mirror-share-first-v1";
export function countFirstShare() {
  try { if (localStorage.getItem(SHARE_FIRST_KEY) === "1") return; localStorage.setItem(SHARE_FIRST_KEY, "1"); } catch { return; }
  funnel("m_share_first");
}
/** 안내(MAIN-06 [4]에 적힌 것): 공유 목록이 없는 기기의 링크 복사 · 사진 저장이 끝났을 때. */
export const LINK_COPIED = "링크 복사됨", PHOTO_SAVED = "사진 저장됨";
/** 기존 안내(그대로): 카드가 아직 · 복사 실패 · 그 밖 실패 · 연결 끊김. 사진 안내는 card.ts(PHOTO_*). */
const NOT_READY = "카드를 만드는 중이에요. 잠시 뒤에 다시 눌러 주세요.", COPY_FAIL = "링크를 복사하지 못했어요";
const RETRY = "잠시 후 다시 시도해 주세요.", OFFLINE = "연결이 끊겼어요. 다시 시도해 주세요.";
/** 카카오 공유(21.5): 기존 책 공유와 같은 SDK · 같은 키(NEXT_PUBLIC_KAKAO_JAVASCRIPT_KEY). */
const kakaoKey = process.env.NEXT_PUBLIC_KAKAO_JAVASCRIPT_KEY?.trim();
type KakaoShare = KakaoSdk["Share"] & { uploadImage?(o: { file: FileList }): Promise<{ infos: { original: { url: string; width: number; height: number } } }> };
const ICON = {
  // 카카오톡 말풍선(브랜드 버튼 — 카카오 노랑, 토큰 예외).
  kakao: <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 3C6.5 3 2 6.5 2 10.8c0 2.7 1.8 5 4.5 6.5L5.4 21l4.4-2.5c.7.1 1.4.2 2.2.2 5.5 0 10-3.5 10-7.9S17.5 3 12 3Z" /></svg>,
  share: <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 14.5V4M7.5 8.5 12 4l4.5 4.5" /><path d="M8.5 11H7a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 7 20h10a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 17 11h-1.5" /></svg>,
  save: <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" /><path d="M5 19.5h14" /></svg>,
  close: <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M5 5l10 10M15 5 5 15" /></svg>,
  remove: <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" /></svg>,
  pencil: <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M10.5 2.5l3 3L5.5 13.5H2.5v-3Z" /></svg>,
};
/** 사람 단위 공유 설정(친구 수 · 마지막 공유 테스트). 한 줄 · 사진은 테스트마다(share-cards). */
export type ShareSettings = { showCount: boolean; test?: TestId | null };
export type ShareSheetProps = {
  handle: string; name: string; state: CardState; share: ShareSettings;
  /** 공유하는 테스트(MEASURE-01 6): 링크가 /@아이디/1 · 2 · 3으로, 설정 저장에 「마지막 공유 테스트」로 함께, 카드 표지 · 테이프도 그 테스트(MAIN-05.2). 없으면 /@아이디 · ①. */ test?: 1 | 2 | 3;
  onSaved?: (x: ShareSettings) => void; onClose: () => void; say: (m: string) => void;
};
/** 표지 카드 배경 = 그 테스트 표지 그림(비율 880:1300). ②는 576 정지 그림이 흐려 질감 원본에서 뽑은 880 그림(MAIN-06 [1]). */
export const coverSrc = (t: 1 | 2 | 3) => t === 2 ? "/covers/leader/card.jpg" : `/covers/${COVER_DIR[t]}/static.jpg`;
type Pic = { image: CanvasImageSource; width: number; height: number };
type Saved = { line: string; mode: "cover" | "photo"; crop: PhotoCrop; showCount: boolean; test: TestId | null };

function loadImage(src: string, cors = false): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.decoding = "async"; img.onload = () => ok(img); img.onerror = () => no(new Error("IMAGE")); img.src = src;
  });
}
const toBlob = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob | null>(ok => c.toBlob(ok, type, q));
/** 폰에서 줄이기(MAIN-06 [3]): 긴 변 1600 · JPEG(사진 정보 EXIF · 위치는 다시 그리며 빠진다) · 2MB 이하가 될 때까지 품질을 낮춘다. */
async function shrink(f: File): Promise<{ pic: Pic; jpeg: Blob }> {
  const src = await createImageBitmap(f, { imageOrientation: "from-image" });
  const k = Math.min(1, PHOTO_RULES.edge / Math.max(src.width, src.height)), w = Math.max(1, Math.round(src.width * k)), h = Math.max(1, Math.round(src.height * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h); ctx.drawImage(src, 0, 0, w, h);
  src.close();
  for (const q of [0.86, 0.76, 0.66, 0.56]) { const b = await toBlob(c, "image/jpeg", q); if (b && b.size <= PHOTO_RULES.serverMax) return { pic: { image: c, width: w, height: h }, jpeg: b }; }
  throw new Error("TOO_LARGE");
}

export function ShareSheet(p: ShareSheetProps) {
  const t = p.test ?? 1, question = testOf(t).title;
  // 테스트 저장값(열 때 share-cards) — 받기 전(undefined)에는 카드를 그리지 않는다.
  const [view, setView] = useState<ShareCardsView | null | undefined>(undefined);
  const [line, setLine] = useState(""), [draft, setDraft] = useState<string | null>(null);
  const [mode, setMode] = useState<"cover" | "photo">("cover"), [crop, setCrop] = useState<PhotoCrop>(DEFAULT_CROP);
  /** 사진: undefined = 받는 중, null = 없음(또는 못 받음). hasPhoto = 서버에 사진이 있음(올리는 중에는 아직 false). */
  const [pic, setPic] = useState<Pic | null | undefined>(null), [hasPhoto, setHasPhoto] = useState(false), [uploading, setUploading] = useState(false);
  const [showCount, setShowCount] = useState(p.share.showCount), [tapeBox, setTapeBox] = useState<TapeBox | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null), fileInput = useRef<HTMLInputElement>(null), blob = useRef<Blob | null>(null), blobTimer = useRef(0);
  const saved = useRef<Saved>({ line: "", mode: "cover", crop: DEFAULT_CROP, showCount: p.share.showCount, test: p.share.test ?? null });
  const url = useMemo(() => myLink(p.handle, p.test), [p.handle, p.test]);
  const text = useMemo(() => cardText({ handle: p.handle, state: p.state, showCount, host: linkHost() }), [p.handle, p.state, showCount]);
  const draftNorm = draft === null ? null : normalizeLine(draft), draftErr = draftNorm ? lineProblem(draftNorm) ?? "" : "";
  const label = tapeText(draftNorm !== null && !draftErr ? draftNorm : line, t);
  const canCount = p.state.friends > 0;
  const usePhoto = mode === "photo" && !!pic;

  // 열 때: 이 테스트 저장값 + 사진(짧은 서명 주소 — 캔버스에 그려 저장하려고 CORS로 받는다). 못 받으면 빈 값(표지 · 질문 테이프).
  const say = useRef(p.say);
  useEffect(() => { say.current = p.say; }, [p.say]);
  useEffect(() => {
    let live = true;
    void mirrorApi<ShareCardsView>("share-cards").then(async r => {
      if (!live) return;
      const v: ShareCardsView = r.ok ? r.data : { photo: false, cards: { 1: EMPTY_CARD, 2: EMPTY_CARD, 3: EMPTY_CARD }, blocked: [] };
      const c: ShareCardView = v.cards?.[t] ?? EMPTY_CARD, ln = c.line ?? "", m = c.photo && c.mode === "photo" ? "photo" : "cover", cr = c.photo?.crop ?? DEFAULT_CROP;
      saved.current = { ...saved.current, line: ln, mode: m, crop: cr };
      setLine(ln); setMode(m); setCrop(cr); setHasPhoto(!!c.photo); setPic(c.photo ? undefined : null); setView(v);
      if (v.blocked?.includes(t)) say.current(PHOTO_BLOCKED);
      if (c.photo) {
        const img = await loadImage(c.photo.url, true).catch(() => null);
        if (!live) return;
        setPic(img ? { image: img, width: img.naturalWidth, height: img.naturalHeight } : null);
        if (!img) setMode("cover");
      }
    });
    return () => { live = false; };
  }, [t]);
  // 표지 그림은 시트가 열릴 때 한 번 받는다. 못 받으면 검정 바탕.
  const [cover, setCover] = useState<HTMLImageElement | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadImage(coverSrc(t)).then(img => { if (live) setCover(img); }, () => { if (live) setCover(null); });
    return () => { live = false; };
  }, [t]);
  // 카카오톡 단추: 키가 있고 시험 서버가 아닐 때만(21.5 — 시험 서버 주소는 카카오에 등록되지 않는다). 사진 저장: 아이폰만 그림 파일 공유 창.
  const [env] = useState(() => {
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    return { kakao: !!kakaoKey && !onTrialHost(location.hostname), ios };
  });

  // 카드 그리기(글꼴 · 표지 · 저장값 · 사진이 준비된 뒤) + PNG는 조금 뒤에 미리 만들어 둔다(쓰는 중 매 글자마다 만들지 않게).
  const ready = cover !== undefined && view !== undefined && !(mode === "photo" && pic === undefined);
  const render = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !ready) return;
    const out = drawCard(ctx, {
      text, photo: usePhoto && pic ? { ...pic, crop } : null, cover: cover ? { image: cover, width: cover.naturalWidth, height: cover.naturalHeight } : null,
      frame: { font: archivo.style.fontFamily, label, test: t },
    });
    setTapeBox(out.tape);
    blob.current = null;
    clearTimeout(blobTimer.current);
    blobTimer.current = window.setTimeout(() => canvas.current?.toBlob(b => { blob.current = b; }, "image/png"), 250);
  }, [ready, text, cover, usePhoto, pic, crop, label, t]);
  useEffect(() => {
    let live = true;
    const sticker = document.fonts.load(`400 150px ${archivo.style.fontFamily}`, "ANSWER ME!").catch(() => []);
    void Promise.all([document.fonts.ready, sticker]).then(() => { if (live) render(); });
    return () => { live = false; };
  }, [render]);
  useEffect(() => () => clearTimeout(blobTimer.current), []);

  // 저장(친구 수 · 이 테스트의 한 줄 · 고른 쪽 · 맞춘 자리): 바뀐 뒤 0.7초, 시트를 닫을 때도 한 번. 사진을 올리는 중에는 기다린다(서버에 아직 사진이 없다).
  const onSaved = useRef(p.onSaved);
  useEffect(() => { onSaved.current = p.onSaved; }, [p.onSaved]);
  const persist = useCallback(async () => {
    if (view === undefined || uploading) return;
    const m = hasPhoto ? mode : "cover", cur = saved.current;
    const next: Saved = { line, mode: m, crop: hasPhoto ? crop : DEFAULT_CROP, showCount, test: p.test ?? cur.test };
    const cardChanged = next.line !== cur.line || next.mode !== cur.mode || (hasPhoto && JSON.stringify(next.crop) !== JSON.stringify(cur.crop));
    if (!cardChanged && next.showCount === cur.showCount && next.test === cur.test) return;
    saved.current = next;
    const r = await mirrorApi<{ share: ShareSettings }>("share", { method: "POST", body: { test: t, showCount, ...(cardChanged ? { line: line || null, mode: m, ...(hasPhoto ? { crop } : {}) } : {}) } });
    if (r.ok) onSaved.current?.(r.data.share);
    else saved.current = cur;
  }, [view, uploading, hasPhoto, mode, line, crop, showCount, p.test, t]);
  useEffect(() => { const id = window.setTimeout(() => void persist(), 700); return () => clearTimeout(id); }, [persist]);
  const close = () => { void persist(); p.onClose(); };

  // 한 줄(테이프 연필): 쓰는 동안 테이프에 바로 보인다. 다 쓰면(Enter · 바깥 누름) 거르기 — 걸리면 원래 한 줄 그대로 + 「'○○' 부분은 쓸 수 없어요」.
  function commitLine() {
    if (draftNorm === null) return;
    // 거르개에 걸린 채 마치면 예전 한 줄을 그대로 두고, 까닭은 잠깐 뜨는 안내로(FREE-01 「잠깐 떴다 사라지게」 — 쓰는 동안은 칸 아래 줄).
    if (draftErr) p.say(draftErr); else setLine(draftNorm);
    setDraft(null);
  }

  function file(): File | null { return blob.current ? new File([blob.current], `gyeol-${p.handle}.png`, { type: "image/png" }) : null; }
  function download(f0: File) {
    const a = document.createElement("a"), href = URL.createObjectURL(f0);
    a.href = href; a.download = f0.name; document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 4000);
  }
  /** 처음 공유한 때의 친구 수를 한 번만 남긴다(스토리 안내 조건). */
  const remember = () => { countFirstShare(); try { if (localStorage.getItem(SHARED_KEY) === null) localStorage.setItem(SHARED_KEY, String(p.state.friends)); } catch { /* 저장소 없음 */ } };
  async function copyLink() { webEvent("mirror_share", { channel: "copy" }); p.say(await copyText(url) ? LINK_COPIED : COPY_FAIL); }
  /** 공유: 폰 공유 목록(링크만 — 21.5: 문구를 같이 넘기면 「복사」가 문구 전체를 복사했다). 없으면 링크 복사. */
  function shareLink() {
    remember();
    if (typeof navigator.share === "function") {
      webEvent("mirror_share", { channel: "share" });
      void navigator.share({ url }).catch(e => { if ((e as Error)?.name !== "AbortError") void copyLink(); });
      return;
    }
    void copyLink();
  }
  /** 사진 저장(21.5): 아이폰 = 그림 파일만 넘긴 공유 창(문구 없음), 그 밖 = 바로 내려받기. 「사진 저장됨」은 끝났을 때만(공유 창을 닫으면 없음). */
  function savePhoto() {
    const f0 = file();
    if (!f0) { p.say(NOT_READY); return; }
    remember(); webEvent("mirror_share", { channel: "save" });
    if (env.ios && navigator.canShare?.({ files: [f0] })) {
      void navigator.share({ files: [f0] }).then(() => p.say(PHOTO_SAVED), e => { if ((e as Error)?.name !== "AbortError") { download(f0); p.say(PHOTO_SAVED); } });
      return;
    }
    download(f0); p.say(PHOTO_SAVED);
  }
  const initKakao = () => { try { if (kakaoKey && window.Kakao && !window.Kakao.isInitialized()) window.Kakao.init(kakaoKey); } catch { /* 키 · SDK 문제 → 공유로 */ } };
  /** 카카오톡(MAIN-06 [4]): 보이는 대로. 표지 쪽 = 그 테스트 링크 미리보기 그림, 사진 쪽 = 사진 카드 가운데 2:1을 카카오에 올린 그림. 문구 = 「○○은 어떤 사람일까?」 · 한 줄 · 「답하러 가기」. */
  async function kakaoShare() {
    initKakao();
    if (!window.Kakao?.isInitialized()) { shareLink(); return; }
    remember(); webEvent("mirror_share", { channel: "kakao" }); void persist();
    const kakao = window.Kakao.Share as KakaoShare, feedLine = line || null, test = t;
    if (usePhoto && pic) {
      try {
        // 보이는 사진 카드 그림(미리보기 캔버스)의 가운데 2:1 — 카드와 같은 그림.
        if (!canvas.current) throw new Error("KAKAO_IMAGE");
        const c = document.createElement("canvas"); c.width = KAKAO_W; c.height = KAKAO_H;
        drawKakaoPhoto(c.getContext("2d")!, canvas.current);
        const jpeg = await toBlob(c, "image/jpeg", 0.88);
        if (!jpeg || jpeg.size > 5 * 1024 * 1024 || !kakao.uploadImage) throw new Error("KAKAO_IMAGE");
        const dt = new DataTransfer(); dt.items.add(new File([jpeg], "card.jpg", { type: "image/jpeg" }));
        const o = (await kakao.uploadImage({ file: dt.files })).infos.original;
        kakao.sendDefault(kakaoFeed({ name: p.name, line: feedLine, test, url, image: o.url, width: o.width, height: o.height }));
      } catch { p.say(RETRY); }
      return;
    }
    const og = TEST_OG[t];
    try { kakao.sendDefault(kakaoFeed({ name: p.name, line: feedLine, test, url, image: new URL(og.url, url).toString(), width: og.width, height: og.height })); } catch { shareLink(); }
  }

  // 사진 고르기: 원본 15MB 넘으면 받지 않는다(「사진이 너무 커요」) → 줄여서 바로 카드에 보이고, 뒤에서 올린다(검사 포함). 실패 · 걸림이면 원래대로.
  //  줄이기 실패: 폰이 그림을 못 엶(형식 · 깨진 파일) = 「이 사진은 열 수 없어요」, 줄여도 2MB를 넘음(크기) = 「사진이 너무 커요」.
  async function pick(fl: FileList | null) {
    const f0 = fl?.[0];
    if (!f0 || !f0.type.startsWith("image/")) return;
    if (f0.size > PHOTO_RULES.sourceMax) { p.say(PHOTO_TOO_BIG); return; }
    let shrunk: { pic: Pic; jpeg: Blob };
    try { shrunk = await shrink(f0); } catch (e) { p.say((e as Error)?.message === "TOO_LARGE" ? PHOTO_TOO_BIG : PHOTO_UNREADABLE); return; }
    const before = { pic, mode, crop, hasPhoto };
    setPic(shrunk.pic); setCrop(DEFAULT_CROP); setMode("photo"); setUploading(true);
    let res: Response | null = null, body: { card?: ShareCardView; error?: string } = {};
    try { res = await fetch(`/api/mirror/share-photo?test=${t}`, { method: "POST", cache: "no-store", headers: { "content-type": "image/jpeg" }, body: shrunk.jpeg }); body = await res.json().catch(() => ({})); }
    catch { res = null; }
    setUploading(false);
    if (res?.ok && body.card?.photo) {
      setHasPhoto(true);
      saved.current = { ...saved.current, mode: "photo", crop: DEFAULT_CROP };
      return;
    }
    setPic(before.pic); setMode(before.mode); setCrop(before.crop); setHasPhoto(before.hasPhoto);
    p.say(res?.status === 422 ? PHOTO_BLOCKED : body.error ?? OFFLINE);
  }
  /** ×: 확인 창 없이 그 칸을 표지로 · 저장소에서 바로 지운다. 못 지우면 원래대로. */
  async function removePhoto() {
    const before = { pic, mode, crop };
    setPic(null); setMode("cover"); setCrop(DEFAULT_CROP); setHasPhoto(false);
    const r = await mirrorApi("share-photo-remove", { method: "POST", body: { test: t } });
    if (r.ok) { saved.current = { ...saved.current, mode: "cover", crop: DEFAULT_CROP }; return; }
    setPic(before.pic); setMode(before.mode); setCrop(before.crop); setHasPhoto(true);
    p.say(r.data.error ?? RETRY);
  }

  // 사진 맞추기: 끌어서 옮기기 · 두 손가락(또는 휠)으로 확대. 맞춘 자리는 사진 위 점 + 확대(카톡 · 친구 첫 화면도 같은 자리).
  const pointers = useRef(new Map<number, { x: number; y: number }>()), gesture = useRef<{ dist: number; zoom: number } | null>(null);
  const toCard = (el: HTMLElement) => CARD_W / el.getBoundingClientRect().width;
  function onDown(e: RPointerEvent<HTMLDivElement>) {
    if (!usePhoto || draft !== null || (e.target as HTMLElement).closest("button,input,label")) return;
    e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: crop.zoom }; }
  }
  function onMove(e: RPointerEvent<HTMLDivElement>) {
    if (!usePhoto || !pic || !pointers.current.has(e.pointerId)) return;
    const prev = pointers.current.get(e.pointerId)!, k = toCard(e.currentTarget);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && gesture.current) {
      const [a, b] = [...pointers.current.values()], zoom = gesture.current.zoom * Math.hypot(a.x - b.x, a.y - b.y) / gesture.current.dist;
      setCrop(c => moveCrop(pic, c, 0, 0, zoom));
    } else setCrop(c => moveCrop(pic, c, (e.clientX - prev.x) * k, (e.clientY - prev.y) * k));
  }
  function onUp(e: RPointerEvent<HTMLDivElement>) { pointers.current.delete(e.pointerId); if (pointers.current.size < 2) gesture.current = null; }
  function onWheel(e: RWheelEvent<HTMLDivElement>) { if (usePhoto && pic) setCrop(c => moveCrop(pic, c, 0, 0, c.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06))); }

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  // 아이콘 순서(MAIN-06 [4]): 카카오톡(운영만) · 공유 · 사진 저장. 첫 아이콘이 주 동작. 사진을 올리는 중(검사 전)에는 사진이 나가는 카카오톡 · 사진 저장을 잠시 막는다.
  const keys: ("kakao" | "share" | "save")[] = env.kakao ? ["kakao", "share", "save"] : ["share", "save"];
  const ICON_OF = { kakao: ICON.kakao, share: ICON.share, save: ICON.save } as const, LABEL = { kakao: "카카오톡", share: "공유", save: "사진 저장" } as const;
  const busy = (k: "kakao" | "share" | "save") => k !== "share" && usePhoto && uploading;
  const photoTab = !!view?.photo;
  return <section className={s.share} role="dialog" aria-label="공유" data-share-sheet={p.state.othersName ? "full" : p.state.agreement !== null ? "agree" : "self"}>
    {env.kakao ? <Script id="gyeol-kakao-sdk" src="https://t1.kakaocdn.net/kakao_js_sdk/2.8.3/kakao.min.js" integrity="sha384-oroumrnFVE0xtgqyDZJARgERibXg2C28380uaUZz2kHDS5CR7tu20eGiOU6GkTpy"
      crossOrigin="anonymous" strategy="afterInteractive" onReady={initKakao} /> : null}
    <div className={s.shareTop}>
      {photoTab ? <div className={s.pill} role="tablist" aria-label="카드 배경">
        <button type="button" role="tab" aria-selected={mode === "cover"} className={cx(mode === "cover" && s.pillOn)} onClick={() => setMode("cover")} data-share-mode="cover">표지</button>
        <button type="button" role="tab" aria-selected={mode === "photo"} className={cx(mode === "photo" && s.pillOn)} onClick={() => { if (pic) setMode("photo"); else fileInput.current?.click(); }} data-share-mode="photo">내 사진</button>
      </div> : <span />}
      <button type="button" className={cx(s.iconBtn, s.press)} onClick={close} aria-label="닫기" data-share-close>{ICON.close}</button>
    </div>
    {photoTab ? <input ref={fileInput} type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files); e.target.value = ""; }} data-share-photo-input /> : null}
    <div className={cx(s.cardFrame, usePhoto && s.cardPhoto)} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} data-share-card={usePhoto ? "photo" : "cover"}>
      <canvas ref={canvas} width={CARD_W} height={CARD_H} aria-label={`@${p.handle} 공유 카드`} />
      {usePhoto && !uploading ? <button type="button" className={cx(s.photoRemove, s.press)} onClick={() => void removePhoto()} aria-label="사진 내리기" data-share-photo-remove>{ICON.remove}</button> : null}
      {tapeBox && draft === null ? <button type="button" className={cx(s.tapePencil, s.press)} style={{ left: pct(tapeBox.cx + tapeBox.w / 2 - 10, CARD_W), top: pct(tapeBox.cy - tapeBox.h / 2 + 6, CARD_H) }}
        onClick={() => setDraft(line)} aria-label="한 줄 쓰기" data-share-tape-edit>{ICON.pencil}</button> : null}
      {tapeBox && draft !== null ? <input className={s.lineInput} style={{ left: "8%", width: "84%", top: pct(tapeBox.cy - 34, CARD_H), height: pct(68, CARD_H) }}
        autoFocus enterKeyHint="done" value={draft} placeholder={question} aria-label={`한 줄(${LINE_MAX}자)`}
        onChange={e => { const v = e.target.value.replace(/\n/g, ""); if (charCount(v) <= LINE_MAX) setDraft(v); }} onBlur={commitLine} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} data-share-line-input /> : null}
    </div>
    {/* 카드 바로 아래(21.5): 「친구 수」 스위치(누르면 카드 왼쪽 위 친구 수가 켜지고 꺼진다). */}
    <div className={s.cardTools} data-share-tools>
      {canCount ? <button type="button" role="switch" aria-checked={showCount} className={cx(s.toolChip, showCount && s.countOn, s.press)} onClick={() => setShowCount(v => !v)} data-share-count={showCount ? "on" : "off"}>친구 수</button> : null}
    </div>
    {draftErr ? <p className={s.shareErr} role="alert" data-share-line-error>{draftErr}</p> : null}
    <div className={s.shareIcons} data-share-icons={keys.length}>
      {keys.map((k, i) => <button key={k} type="button" className={cx(s.shareIcon, i === 0 && (k === "kakao" ? s.shareKakao : s.shareMain), s.press)} aria-label={LABEL[k]} data-share={k} disabled={busy(k)} {...(i === 0 ? { "data-share-primary": "" } : {})}
        {...(k === "kakao" ? { "data-token-skip": "brand" } : {})} onClick={() => { if (k === "kakao") void kakaoShare(); else if (k === "share") shareLink(); else savePhoto(); }}>{ICON_OF[k]}</button>)}
    </div>
  </section>;
}

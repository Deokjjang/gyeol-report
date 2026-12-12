"use client";
/**
 * 공유 시트(REDESIGN-01 11.6 · 21.5 · R9 24.5 · MAIN-02): 위 줄 [표지 | 내 사진] · 오른쪽 X(닫기) → 카드 미리보기 → 카드 바로 아래 줄 [✎ 한마디 · 친구 수] →
 * 아래 아이콘(지름 56 · 간격 32 · 글자 없음): 카카오톡 · 링크 복사 · 사진 저장. 큰 글자 버튼 · 글줄 · 맨 아래 「닫기」는 없앴다.
 *  - 넘기는 것은 링크뿐(21.5): 폰 공유 창에 문구를 같이 넘기지 않는다(「복사」를 누르면 문구 전체가 복사돼 검색창에 들어갔다).
 *  - 카카오톡: 카카오 공유(피드 — 링크 미리보기 그림 · 「답하러 가기」 단추). 운영 키와 도메인 등록이 필요해 시험 서버 · 키 없는 곳에서는 숨긴다.
 *  - 사진 저장: 아이폰은 그림 파일 공유 창(「이미지 저장」 한 번이면 사진첩 — 웹은 사진첩에 바로 못 쓴다), 안드로이드 · 데스크톱은 바로 내려받기.
 *  - ✎ · 「친구 수」(21.5): 카드 위에 띄우면 좁은 폰에서 주소 줄을 가려, 카드 바로 아래 줄로 옮겼다(한마디 고치기 칸은 그대로 카드의 한마디 자리에).
 *  - 복사 · 카카오 뒤 토스트: 「링크를 복사해 뒀어요 · 스토리에선 링크 스티커에 붙여 넣으면 바로 답을 받아요」. 처음 공유한 때의 친구 수를 기억해 둔다(SHARED_KEY).
 * 주인은 인앱에 남지 않는다(21.4 — 입구 관문이 기본 브라우저로 넘긴다) — 인앱 띠 「브라우저로 열면 …」은 없앴다.
 * 카드(스토리 비율 9:16, drawCard): 「표지」 = 그 테스트(① ② ③) 표지 정지 그림 위에 글자 블록(cardText), 「내 사진」 = 내 사진 위에 「ANSWER ME!」(그 테스트 글자 색) · 테이프 라벨 스티커(MAIN-01 §12).
 * 테이프 = 그 테스트 질문(MAIN-05.2 [1] — 「나 회피형이야?」 · 「나 리더형이야?」 · 「내 유머 방식은?」, 결과 이름은 쓰지 않는다: 친구 답에 선입견 · 내 결과 노출을 막는다).
 * 하늘 · 은하 그림은 없앴다(MAIN-02). 사진은 이 기기 안에서만 카드에 합쳐진다.
 * 버튼을 누른 순간의 복사 · 공유는 await 없이 바로 부른다(아이폰 사파리는 기다린 뒤의 클립보드 · 공유를 막는다) — 카드 PNG는 미리 만들어 둔다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type WheelEvent as RWheelEvent } from "react";
import Script from "next/script";
import { cardFace, cardText, kakaoFeed, type CardState } from "../../../lib/mirror/card";
import { ANSWER_ME_OG } from "../../../lib/mirror/meta";
import { charCount, LINE_MAX, lineProblem, normalizeLine } from "../../../lib/mirror/profileRules";
import { onTrialHost } from "../../../lib/mirror/trial";
import type { TestId } from "../../../data/mirror/questions";
import { copyText, linkHost, mirrorApi, myLink } from "../client";
import { CARD_H, CARD_W, drawCard, photoRect, type CardBox, type CardPhoto } from "./drawCard";
import { archivo } from "../../main/coverFonts";
import s from "../mirror.module.css";
import { COVER_LABELS } from "../../../lib/mirror/mainLinks";
import { ACCENT, COVER_DIR } from "../screens";
import { webEvent } from "../../../lib/analytics/web";
import { funnel } from "../../../lib/analytics/funnel";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
/** 처음 공유(또는 링크 복사)한 때의 친구 수(이 기기). 스토리 안내 한 번(11.6)의 조건 — MirrorApp이 읽는다. */
export const SHARED_KEY = "gyeol-mirror-shared-v2", STORY_HINT_KEY = "gyeol-mirror-story-hint-v2";
/** 첫 공유(R9 24.4 숫자 재기): 이 기기에서 처음 공유(카카오 · 링크 복사 · 사진 저장 · 기록 링크)한 때 한 번. */
const SHARE_FIRST_KEY = "gyeol-mirror-share-first-v1";
export function countFirstShare() {
  try { if (localStorage.getItem(SHARE_FIRST_KEY) === "1") return; localStorage.setItem(SHARE_FIRST_KEY, "1"); } catch { return; }
  funnel("m_share_first");
}
export const SHARE_DONE = "링크를 복사해 뒀어요 · 스토리에선 링크 스티커에 붙여 넣으면 바로 답을 받아요";
/** 카카오 공유(21.5): 기존 책 공유와 같은 SDK · 같은 키(NEXT_PUBLIC_KAKAO_JAVASCRIPT_KEY). 미리보기 그림은 링크 미리보기(og)와 같은 1200×630. */
const kakaoKey = process.env.NEXT_PUBLIC_KAKAO_JAVASCRIPT_KEY?.trim();
const ICON = {
  // 카카오톡 말풍선(브랜드 버튼 — 카카오 노랑, 토큰 예외).
  kakao: <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 3C6.5 3 2 6.5 2 10.8c0 2.7 1.8 5 4.5 6.5L5.4 21l4.4-2.5c.7.1 1.4.2 2.2.2 5.5 0 10-3.5 10-7.9S17.5 3 12 3Z" /></svg>,
  link: <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /></svg>,
  save: <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" /><path d="M5 19.5h14" /></svg>,
  close: <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M5 5l10 10M15 5 5 15" /></svg>,
  pencil: <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M10.5 2.5l3 3L5.5 13.5H2.5v-3Z" /></svg>,
};
export type ShareSettings = { line: string | null; showCount: boolean; test?: TestId | null };
export type ShareSheetProps = {
  handle: string; name: string; state: CardState; share: ShareSettings;
  /** 공유하는 테스트(MEASURE-01 6): 링크가 /@아이디/1 · 2 · 3으로, 설정 저장에 「마지막 공유 테스트」로 함께, 카드 표지 · 테이프도 그 테스트(MAIN-05.2). 없으면 /@아이디 · ①. */ test?: 1 | 2 | 3;
  onSaved?: (x: ShareSettings) => void; onClose: () => void; say: (m: string) => void;
};
/** 표지 카드 배경 = 그 테스트 표지 정지 그림(메인 표지 첫 장면 — 폭 576~880 · 비율 880:1300). */
const coverSrc = (t: 1 | 2 | 3) => `/covers/${COVER_DIR[t]}/static.jpg`;

export function ShareSheet(p: ShareSheetProps) {
  const t = p.test ?? 1, tag = COVER_LABELS[t];
  const [line, setLine] = useState(p.share.line ?? ""), [showCount, setShowCount] = useState(p.share.showCount), [editing, setEditing] = useState(false);
  const [mode, setMode] = useState<"cover" | "photo">("cover"), [photo, setPhoto] = useState<CardPhoto | null>(null), [lineBox, setLineBox] = useState<CardBox | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null), fileInput = useRef<HTMLInputElement>(null), blob = useRef<Blob | null>(null), saved = useRef<ShareSettings>(p.share);
  const url = useMemo(() => myLink(p.handle, p.test), [p.handle, p.test]);
  const normalized = normalizeLine(line);
  const lineErr = normalized ? lineProblem(normalized) ?? (charCount(normalized) > LINE_MAX ? `${LINE_MAX}자까지 쓸 수 있어요.` : "") : "";
  const face = useMemo(() => cardFace({ handle: p.handle, state: p.state, showCount, line: lineErr ? null : normalized || null, host: linkHost() }), [p.handle, p.state, showCount, normalized, lineErr]);
  const text = useMemo(() => cardText({ handle: p.handle, state: p.state, showCount, line: lineErr ? null : normalized || null, host: linkHost() }), [p.handle, p.state, showCount, normalized, lineErr]);
  const canCount = p.state.friends > 0;
  const usePhoto = mode === "photo" && !!photo;
  // 표지 그림은 시트가 열릴 때 한 번 받는다. 받기 전에는 카드를 그리지 않는다(검정 대체가 번쩍이지 않게) — 못 받으면 검정 바탕.
  const [cover, setCover] = useState<HTMLImageElement | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => { if (live) setCover(img); };
    img.onerror = () => { if (live) setCover(null); };
    img.src = coverSrc(t);
    return () => { live = false; };
  }, [t]);
  // 카카오톡 단추: 키가 있고 시험 서버가 아닐 때만(21.5 — 시험 서버 주소는 카카오에 등록되지 않는다). 사진 저장: 아이폰만 그림 파일 공유 창.
  const [env] = useState(() => {
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    return { kakao: !!kakaoKey && !onTrialHost(location.hostname), ios };
  });

  // 카드 그리기(글꼴이 준비된 뒤 — 스티커 글꼴 Archivo Black은 따로 불러 둔다) + PNG 미리 만들기.
  const render = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || cover === undefined) return;
    const out = drawCard(ctx, {
      text, photo: usePhoto ? photo : null, cover: cover ? { image: cover, width: cover.naturalWidth, height: cover.naturalHeight } : null,
      sticker: { font: archivo.style.fontFamily, label: tag, color: ACCENT[t] },
    });
    setLineBox(out.line);
    blob.current = null;
    canvas.current!.toBlob(b => { blob.current = b; }, "image/png");
  }, [text, cover, usePhoto, photo, tag, t]);
  useEffect(() => {
    let live = true;
    const sticker = document.fonts.load(`400 150px ${archivo.style.fontFamily}`, "ANSWER ME!").catch(() => []);
    void Promise.all([document.fonts.ready, sticker]).then(() => { if (live) render(); });
    return () => { live = false; };
  }, [render]);

  // 설정 저장(한마디 · 스위치): 바뀐 뒤 잠깐 있다가, 시트를 닫을 때도 한 번. 거르기에 걸린 한마디는 저장하지 않는다.
  const onSaved = useRef(p.onSaved);
  useEffect(() => { onSaved.current = p.onSaved; }, [p.onSaved]);
  const persist = useCallback(async () => {
    if (lineErr) return;
    const next: ShareSettings = { line: normalized || null, showCount, ...(p.test ? { test: p.test } : {}) };
    if (next.line === saved.current.line && next.showCount === saved.current.showCount && (!p.test || p.test === saved.current.test)) return;
    saved.current = next;
    const r = await mirrorApi<{ share: ShareSettings }>("share", { method: "POST", body: next });
    if (r.ok) onSaved.current?.(r.data.share);
  }, [normalized, showCount, lineErr, p.test]);
  // 스위치 · 한마디 고치기를 마친 순간 바로(카카오 미리보기 주소가 저장된 값과 맞게), 입력 중에는 0.7초 뒤.
  useEffect(() => { const t = window.setTimeout(() => void persist(), editing ? 700 : 0); return () => clearTimeout(t); }, [persist, editing]);
  const close = () => { void persist(); p.onClose(); };

  function file(): File | null { return blob.current ? new File([blob.current], `gyeol-${p.handle}.png`, { type: "image/png" }) : null; }
  function download(f0: File | null) {
    if (!f0) { p.say("카드를 만드는 중이에요. 잠시 뒤에 다시 눌러 주세요."); return; }
    const a = document.createElement("a"), href = URL.createObjectURL(f0);
    a.href = href; a.download = f0.name; document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 4000);
  }
  /** 처음 공유한 때의 친구 수를 한 번만 남긴다(스토리 안내 조건). */
  const remember = () => { countFirstShare(); try { if (localStorage.getItem(SHARED_KEY) === null) localStorage.setItem(SHARED_KEY, String(p.state.friends)); } catch { /* 저장소 없음 */ } };
  // 아이콘 처리는 모두 클릭 안에서 동기로 시작한다(앞에 await 없음 — 아이폰 사파리는 기다린 뒤의 클립보드 · 공유 창을 막는다).
  async function copyLink() { remember(); webEvent("mirror_share", { channel: "copy" }); p.say(await copyText(url) ? SHARE_DONE : "링크를 복사하지 못했습니다"); }
  /** 사진 저장(21.5): 아이폰 = 그림 파일만 넘긴 공유 창(문구 없음), 그 밖 = 바로 내려받기. */
  function savePhoto() {
    const f0 = file();
    if (!f0) { p.say("카드를 만드는 중이에요. 잠시 뒤에 다시 눌러 주세요."); return; }
    remember(); webEvent("mirror_share", { channel: "save" });
    if (env.ios && navigator.canShare?.({ files: [f0] })) { void navigator.share({ files: [f0] }).catch(e => { if ((e as Error)?.name !== "AbortError") download(f0); }); return; }
    download(f0); p.say("사진을 내려받았어요");
  }
  const initKakao = () => { try { if (kakaoKey && window.Kakao && !window.Kakao.isInitialized()) window.Kakao.init(kakaoKey); } catch { /* 키 · SDK 문제 → 링크 복사로 */ } };
  /** 카카오톡(21.5): 피드 카드 — 링크 미리보기와 같은 그림 · 「{이름}은 어떤 사람일까?」 · 한마디 · 「답하러 가기」. SDK가 없으면 링크 복사. */
  function kakaoShare() {
    initKakao();
    if (!window.Kakao?.isInitialized()) { void copyLink(); return; }
    remember(); webEvent("mirror_share", { channel: "kakao" }); void persist();
    // 그림 = 링크 미리보기와 같은 ANSWER ME 그림(MAIN-02 — 고정 그림, ?v= 꼬리 없음).
    const line = lineErr ? null : normalized || null, image = new URL(ANSWER_ME_OG.url, url).toString();
    try { window.Kakao.Share.sendDefault(kakaoFeed({ name: p.name, line, url, image })); } catch { void copyLink(); }
  }

  // 사진: 고르기 · 끌어서 옮기기 · 두 손가락(또는 휠)으로 확대(R9 전 「내 사진」 그대로).
  async function pick(fl: FileList | null) {
    const f0 = fl?.[0];
    if (!f0 || !f0.type.startsWith("image/")) return;
    try { const bmp = await createImageBitmap(f0); setPhoto({ image: bmp, width: bmp.width, height: bmp.height, dx: 0, dy: 0, zoom: 1 }); setMode("photo"); }
    catch { p.say("사진을 열지 못했습니다. 다른 사진을 골라 주세요."); }
  }
  const pointers = useRef(new Map<number, { x: number; y: number }>()), gesture = useRef<{ dist: number; zoom: number } | null>(null);
  const toCard = (el: HTMLElement) => CARD_W / el.getBoundingClientRect().width;
  function onDown(e: RPointerEvent<HTMLDivElement>) {
    if (!usePhoto || (e.target as HTMLElement).closest("button,input,label")) return;
    e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: photo!.zoom }; }
  }
  function onMove(e: RPointerEvent<HTMLDivElement>) {
    if (!usePhoto || !pointers.current.has(e.pointerId)) return;
    const prev = pointers.current.get(e.pointerId)!, k = toCard(e.currentTarget);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && gesture.current) {
      const [a, b] = [...pointers.current.values()], zoom = Math.min(4, Math.max(1, gesture.current.zoom * Math.hypot(a.x - b.x, a.y - b.y) / gesture.current.dist));
      setPhoto(x => x && { ...x, zoom });
    } else setPhoto(x => { if (!x) return x; const r = photoRect({ ...x, dx: x.dx + (e.clientX - prev.x) * k, dy: x.dy + (e.clientY - prev.y) * k }); return { ...x, dx: r.dx, dy: r.dy }; });
  }
  function onUp(e: RPointerEvent<HTMLDivElement>) { pointers.current.delete(e.pointerId); if (pointers.current.size < 2) gesture.current = null; }
  function onWheel(e: RWheelEvent<HTMLDivElement>) { if (usePhoto) setPhoto(x => x && { ...x, zoom: Math.min(4, Math.max(1, x.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06))) }); }

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  // 아이콘 순서(21.5): 카카오톡(운영만) · 링크 복사 · 사진 저장. 첫 아이콘이 주 동작.
  const keys: ("kakao" | "copy" | "save")[] = env.kakao ? ["kakao", "copy", "save"] : ["copy", "save"];
  const ICON_OF = { kakao: ICON.kakao, copy: ICON.link, save: ICON.save } as const, LABEL = { kakao: "카카오톡으로 보내기", copy: "링크 복사", save: "사진 저장" } as const;
  return <section className={s.share} role="dialog" aria-label="공유" data-share-sheet={p.state.othersName ? "full" : p.state.agreement !== null ? "agree" : "self"}>
    {env.kakao ? <Script id="gyeol-kakao-sdk" src="https://t1.kakaocdn.net/kakao_js_sdk/2.8.3/kakao.min.js" integrity="sha384-oroumrnFVE0xtgqyDZJARgERibXg2C28380uaUZz2kHDS5CR7tu20eGiOU6GkTpy"
      crossOrigin="anonymous" strategy="afterInteractive" onReady={initKakao} /> : null}
    <div className={s.shareTop}>
      <div className={s.pill} role="tablist" aria-label="카드 배경">
        <button type="button" role="tab" aria-selected={mode === "cover"} className={cx(mode === "cover" && s.pillOn)} onClick={() => setMode("cover")} data-share-mode="cover">표지</button>
        <button type="button" role="tab" aria-selected={mode === "photo"} className={cx(mode === "photo" && s.pillOn)} onClick={() => { if (photo) setMode("photo"); else fileInput.current?.click(); }} data-share-mode="photo">내 사진</button>
      </div>
      <button type="button" className={cx(s.iconBtn, s.press)} onClick={close} aria-label="닫기" data-share-close>{ICON.close}</button>
    </div>
    <input ref={fileInput} type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files); e.target.value = ""; }} data-share-photo-input />
    <div className={cx(s.cardFrame, usePhoto && s.cardPhoto)} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} data-share-card={usePhoto ? "photo" : "cover"}>
      <canvas ref={canvas} width={CARD_W} height={CARD_H} aria-label={`${face.handle} 공유 카드`} />
      {lineBox && editing ? <input className={s.lineInput} style={{ left: pct(lineBox.x, CARD_W), top: pct(lineBox.y, CARD_H), width: pct(lineBox.w, CARD_W), height: pct(Math.min(lineBox.h, 110), CARD_H) }}
        autoFocus enterKeyHint="done" value={line} placeholder="나는 어떤 사람이야?" aria-label="한마디(20자)"
        onChange={e => { const v = e.target.value.replace(/\n/g, ""); if (charCount(v) <= LINE_MAX) setLine(v); }} onBlur={() => setEditing(false)} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} data-share-line-input /> : null}
    </div>
    {/* 카드 바로 아래 줄(21.5): ✎ 한마디 고치기 · 「친구 수」 스위치(누르면 카드의 친구 수 줄이 켜지고 꺼진다). 카드 글자를 가리지 않는다. */}
    <div className={s.cardTools} data-share-tools>
      <button type="button" className={cx(s.toolChip, s.press)} onClick={() => setEditing(true)} disabled={!lineBox} data-share-line-edit>{ICON.pencil}한마디</button>
      {canCount ? <button type="button" role="switch" aria-checked={showCount} className={cx(s.toolChip, showCount && s.countOn, s.press)} onClick={() => setShowCount(v => !v)} data-share-count={showCount ? "on" : "off"}>친구 수</button> : null}
    </div>
    {lineErr ? <p className={s.shareErr} role="alert">{lineErr}</p> : null}
    {usePhoto ? <p className={s.shareNote} data-photo-note>사진은 이 기기 안에서만 카드에 합쳐져요.</p> : null}
    {/* 아래 아이콘(11.6 · 21.5): 글자 없음 · aria-label. 첫 아이콘이 주 동작(카카오톡은 카카오 노랑). */}
    <div className={s.shareIcons} data-share-icons={keys.length}>
      {keys.map((k, i) => <button key={k} type="button" className={cx(s.shareIcon, i === 0 && (k === "kakao" ? s.shareKakao : s.shareMain), s.press)} aria-label={LABEL[k]} data-share={k} {...(i === 0 ? { "data-share-primary": "" } : {})}
        {...(k === "kakao" ? { "data-token-skip": "brand" } : {})} onClick={() => { if (k === "kakao") kakaoShare(); else if (k === "copy") void copyLink(); else savePhoto(); }}>{ICON_OF[k]}</button>)}
    </div>
  </section>;
}

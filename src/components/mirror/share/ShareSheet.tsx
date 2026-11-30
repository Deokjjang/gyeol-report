"use client";
/**
 * 공유 시트(SPEC 「공유」, 2026-11-29 왼쪽 시안): 위에서 아래로 「내 은하 | 내 사진」 알약 → 카드(9:16) → 큰 주 버튼 「스토리에 공유」 + 닫기 →
 *  작은 줄(카카오톡 · 링크 복사 · 저장 · ⋯). 스토리를 못 쓰는 곳(인앱 브라우저 · 데스크톱)은 주 버튼이 「카카오톡으로 보내기」(덕짱 3 답 B).
 * 카드 위에서 ✎로 한마디(20자)를 바로 고치고, 카드 오른쪽 아래 작은 스위치 「친구 수」(기본 꺼짐). 어디로 보내든 같은 링크(/@아이디).
 * 카드 = 「내 하늘」 사진(REDESIGN-01 2장): 하늘 장면을 카메라만 바꿔 렌더한 그림(shot) 위에 글자 블록(cardText)을 2D로 합성한다(drawCard).
 * 사진은 이 기기 안에서만 쓰고 서버로 보내지 않는다(카카오 · 미리보기는 늘 은하 카드). 버튼 정리는 3장(R2).
 * 버튼을 누른 순간의 복사 · 공유는 await 없이 바로 부른다(아이폰 사파리는 기다린 뒤의 클립보드 · 공유를 막는다) — 카드 PNG는 미리 만들어 둔다.
 * 보고서 요약(이름 두 개) · 장면 하나도 같은 시트로(state · scene을 넘긴다. 장면 카드에는 한마디 · 친구 수가 없다).
 */
import Script from "next/script";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { askTitle, cardFace, cardText, previewPath, previewVersion, SHARE_DESCRIPTION, type CardState } from "../../../lib/mirror/card";
import { charCount, LINE_MAX, lineProblem, normalizeLine } from "../../../lib/mirror/profileRules";
import { inAppBrowser } from "../../../lib/account/inAppBrowser";
import { kakaoShareCard, type KakaoSdk } from "../../../lib/sharing/shareBrowser";
import { copyText, linkHost, mirrorApi, myLink } from "../client";
import { CARD_AVOID, CARD_H, CARD_W, drawCard, photoRect, type CardBox, type CardPhoto } from "./drawCard";
import s from "../mirror.module.css";

declare global { interface Window { Kakao?: KakaoSdk } }
const kakaoKey = process.env.NEXT_PUBLIC_KAKAO_JAVASCRIPT_KEY?.trim();
/** 카카오 공유는 등록된 사이트 도메인에서만 된다(로컬 · 다른 주소에서는 SDK를 부르지 않고 「⋯」 공유로 넘긴다). */
const kakaoSite = () => !!kakaoKey && typeof location !== "undefined" && /(^|\.)gyeolreport\.com$/.test(location.hostname);
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export type ShareSettings = { line: string | null; showCount: boolean };
export type ShareSheetProps = {
  handle: string; name: string; seed: number; halo: boolean; state: CardState; share: ShareSettings;
  /** 답 받기(꺼져 있으면 링크 미리보기는 기본 그림). */ receiving: boolean;
  /** 링크 미리보기가 그리는 지금 값(보고서 요약을 공유해도 미리보기는 지금 카드). */ live: CardState;
  /** 보고서 장면 카드(근거 줄 + 장면 문장). */ scene?: { count: string; text: string } | null;
  onSaved?: (x: ShareSettings) => void; onClose: () => void; say: (m: string) => void;
  /** 하늘 장면 렌더(카드 배경 1080×1920 · 사진 카드의 내 은하). WebGL이 없으면 null → 2D 대체. */
  shot?: (frame: "card" | "galaxy", width: number, height: number, o?: { avoid?: readonly (readonly [number, number, number, number])[] }) => HTMLCanvasElement | null;
};

export function ShareSheet(p: ShareSheetProps) {
  const [line, setLine] = useState(p.share.line ?? ""), [showCount, setShowCount] = useState(p.share.showCount), [editing, setEditing] = useState(false);
  const [mode, setMode] = useState<"galaxy" | "photo">("galaxy"), [photo, setPhoto] = useState<CardPhoto | null>(null), [lineBox, setLineBox] = useState<CardBox | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null), fileInput = useRef<HTMLInputElement>(null), blob = useRef<Blob | null>(null), saved = useRef<ShareSettings>(p.share);
  const url = useMemo(() => myLink(p.handle), [p.handle]);
  const normalized = normalizeLine(line), scene = p.scene ?? null;
  const lineErr = normalized ? lineProblem(normalized) ?? (charCount(normalized) > LINE_MAX ? `${LINE_MAX}자까지 쓸 수 있어요.` : "") : "";
  const face = useMemo(() => cardFace({ handle: p.handle, state: p.state, showCount, line: lineErr ? null : normalized || null, host: linkHost(), scene }), [p.handle, p.state, showCount, normalized, lineErr, scene]);
  const text = useMemo(() => cardText({ handle: p.handle, state: p.state, showCount, line: lineErr ? null : normalized || null, host: linkHost(), scene }), [p.handle, p.state, showCount, normalized, lineErr, scene]);
  const usePhoto = mode === "photo" && !!photo;
  // 하늘 렌더는 시트가 열린 다음 프레임에 한 번(카드 배경 · 사진 카드 은하). 그 전에는 카드를 그리지 않는다(2D 대체가 번쩍이지 않게).
  const [shots, setShots] = useState<{ sky: HTMLCanvasElement | null; galaxy: HTMLCanvasElement | null } | null>(null);
  const shotFn = useRef(p.shot);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      let sky: HTMLCanvasElement | null = null, galaxy: HTMLCanvasElement | null = null;
      try { sky = shotFn.current?.("card", CARD_W, CARD_H, { avoid: CARD_AVOID }) ?? null; galaxy = shotFn.current?.("galaxy", 768, 768) ?? null; } catch (err) { console.error("[mirror card] 하늘 렌더 실패 — 2D로 그려요.", err); }
      setShots({ sky, galaxy });
    });
    return () => cancelAnimationFrame(id);
  }, []);
  // 스토리: 폰 기본 브라우저에서 공유 창이 그림 파일을 받을 때만(인앱 · 데스크톱은 못 쓴다 → 주 버튼을 카카오톡으로).
  const [storyOk] = useState(() => {
    const ua = navigator.userAgent;
    if (inAppBrowser(ua) || !/iPhone|iPad|Android/i.test(ua)) return false;
    try { return !!navigator.canShare?.({ files: [new File([new Uint8Array([0])], "card.png", { type: "image/png" })] }); } catch { return false; }
  });

  // 카드 그리기(글꼴이 준비된 뒤) + PNG 미리 만들기.
  const render = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !shots) return;
    const out = drawCard(ctx, { text, seed: p.seed, halo: p.halo, photo: usePhoto ? photo : null, sky: shots.sky, galaxy: shots.galaxy });
    setLineBox(out.line);
    blob.current = null;
    canvas.current!.toBlob(b => { blob.current = b; }, "image/png");
  }, [text, shots, p.seed, p.halo, photo, usePhoto]);
  useEffect(() => { let live = true; void document.fonts.ready.then(() => { if (live) render(); }); return () => { live = false; }; }, [render]);

  // 설정 저장(한마디 · 스위치): 바뀐 뒤 잠깐 있다가, 시트를 닫을 때도 한 번. 거르기에 걸린 한마디는 저장하지 않는다.
  const onSaved = useRef(p.onSaved);
  useEffect(() => { onSaved.current = p.onSaved; }, [p.onSaved]);
  const persist = useCallback(async () => {
    if (scene || lineErr) return;
    const next: ShareSettings = { line: normalized || null, showCount };
    if (next.line === saved.current.line && next.showCount === saved.current.showCount) return;
    saved.current = next;
    const r = await mirrorApi<{ share: ShareSettings }>("share", { method: "POST", body: next });
    if (r.ok) onSaved.current?.(r.data.share);
  }, [normalized, showCount, lineErr, scene]);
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
  const shareText = scene ? `${scene.count}: ${scene.text}` : face.line;
  // 아래 버튼 처리는 모두 클릭 안에서 동기로 시작한다(앞에 await 없음).
  function story() {
    void copyText(url);
    p.say("링크를 복사했어요. 스토리에서 링크 스티커에 붙여 넣으세요.");
    const f0 = file();
    if (f0 && navigator.canShare?.({ files: [f0] })) { void navigator.share({ files: [f0] }).catch(() => undefined); return; }
    download(f0);
  }
  function kakao() {
    try {
      if (kakaoSite() && window.Kakao && !window.Kakao.isInitialized()) window.Kakao.init(kakaoKey!);
      if (kakaoSite() && window.Kakao?.isInitialized()) {
        // 카드 이미지 = 서버가 그린 은하 카드(사진은 보내지 않는다) · 제목 「민지는 어떤 사람일까?」 · 버튼 「답하러 가기」.
        window.Kakao.Share.sendDefault(kakaoShareCard({ title: scene ? shareText : askTitle(p.name), description: SHARE_DESCRIPTION, url } as Parameters<typeof kakaoShareCard>[0],
          { imageUrl: new URL(previewPath(p.handle, previewVersion({ state: p.live, line: lineErr ? null : normalized || null, showCount, receiving: p.receiving })), location.origin).toString(), width: 1200, height: 630, button: "답하러 가기" }));
        return;
      }
    } catch { /* 아래 다른 앱으로 */ }
    other();
  }
  function other() {
    if (typeof navigator.share === "function") { void navigator.share({ url, text: shareText }).catch(e => { if ((e as Error)?.name !== "AbortError") void copyLink(); }); return; }
    void copyLink();
  }
  async function copyLink() { p.say(await copyText(url) ? "복사했어요" : "링크를 복사하지 못했어요"); }

  // 사진: 고르기 · 끌어서 옮기기 · 두 손가락(또는 휠)으로 확대.
  async function pick(fl: FileList | null) {
    const f0 = fl?.[0];
    if (!f0 || !f0.type.startsWith("image/")) return;
    try { const bmp = await createImageBitmap(f0); setPhoto({ image: bmp, width: bmp.width, height: bmp.height, dx: 0, dy: 0, zoom: 1 }); setMode("photo"); }
    catch { p.say("사진을 열지 못했어요. 다른 사진을 골라 주세요."); }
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
  function onWheel(e: React.WheelEvent<HTMLDivElement>) { if (usePhoto) setPhoto(x => x && { ...x, zoom: Math.min(4, Math.max(1, x.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06))) }); }

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const canCount = !scene && p.state.friends > 0;
  return <section className={s.share} role="dialog" aria-label="공유" data-share-sheet={scene ? "scene" : p.state.othersName ? "full" : p.state.agreement !== null ? "agree" : "self"}>
    {kakaoSite() ? <Script id="gyeol-kakao-sdk" src="https://t1.kakaocdn.net/kakao_js_sdk/2.8.3/kakao.min.js" integrity="sha384-oroumrnFVE0xtgqyDZJARgERibXg2C28380uaUZz2kHDS5CR7tu20eGiOU6GkTpy" crossOrigin="anonymous" strategy="afterInteractive" /> : null}
    <div className={s.pill} role="tablist" aria-label="카드 배경">
      <button type="button" role="tab" aria-selected={mode === "galaxy"} className={cx(mode === "galaxy" && s.pillOn)} onClick={() => setMode("galaxy")} data-share-mode="galaxy">내 은하</button>
      <button type="button" role="tab" aria-selected={mode === "photo"} className={cx(mode === "photo" && s.pillOn)} onClick={() => { if (photo) setMode("photo"); else fileInput.current?.click(); }} data-share-mode="photo">내 사진</button>
    </div>
    <input ref={fileInput} type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files); e.target.value = ""; }} />
    <div className={cx(s.cardFrame, usePhoto && s.cardPhoto)} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} data-share-card>
      <canvas ref={canvas} width={CARD_W} height={CARD_H} aria-label={`${face.handle} 공유 카드`} />
      {!scene && lineBox ? editing
        ? <input className={s.lineInput} style={{ left: pct(lineBox.x, CARD_W), top: pct(lineBox.y, CARD_H), width: pct(lineBox.w, CARD_W), height: pct(Math.min(lineBox.h, 110), CARD_H) }}
          autoFocus enterKeyHint="done" value={line} placeholder="나는 어떤 사람이야?" aria-label="한마디(20자)"
          onChange={e => { const v = e.target.value.replace(/\n/g, ""); if (charCount(v) <= LINE_MAX) setLine(v); }} onBlur={() => setEditing(false)} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} data-share-line-input />
        : <button type="button" className={s.lineEdit} style={{ left: pct(lineBox.x + lineBox.w - 96, CARD_W), top: pct(lineBox.y + lineBox.h / 2 - 48, CARD_H) }} onClick={() => setEditing(true)} aria-label="한마디 고치기" data-share-line-edit>✎</button>
        : null}
      {canCount ? <label className={s.countSwitch} data-share-count={showCount ? "on" : "off"}>
        <span>친구 수</span><input type="checkbox" role="switch" checked={showCount} onChange={e => setShowCount(e.target.checked)} /><i aria-hidden="true" />
      </label> : null}
    </div>
    {lineErr ? <p className={s.shareErr} role="alert">{lineErr}</p> : null}
    {usePhoto ? <p className={s.shareNote} data-photo-note>사진은 이 기기 안에서만 카드에 합쳐져요.</p> : null}
    {/* 주 버튼 하나 + 닫기(시안), 그 아래 작은 줄. 스토리를 못 쓰는 곳(인앱 · 데스크톱)은 주 버튼이 카카오톡. */}
    <div className={s.shareMain}>
      {storyOk ? <button type="button" className={s.sharePrimary} onClick={story} data-share="story" data-share-primary>스토리에 공유</button>
        : <button type="button" className={s.sharePrimary} onClick={kakao} data-share="kakao" data-share-primary>카카오톡으로 보내기</button>}
      <button type="button" className={s.shareClose} onClick={close} data-share-close>닫기</button>
    </div>
    <div className={s.shareRow}>
      {storyOk ? <button type="button" onClick={kakao} data-share="kakao"><i><Icon k="kakao" /></i>카카오톡</button> : null}
      <button type="button" onClick={() => void copyLink()} data-share="copy"><i><Icon k="link" /></i>링크 복사</button>
      <button type="button" onClick={() => download(file())} data-share="save"><i><Icon k="save" /></i>저장</button>
      <button type="button" onClick={other} data-share="more" aria-label="다른 앱"><i><Icon k="more" /></i><span aria-hidden="true">&nbsp;</span></button>
    </div>
  </section>;
}

function Icon({ k }: { k: "story" | "kakao" | "link" | "save" | "more" }) {
  const p = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (k === "story") return <svg {...p}><rect x="4" y="4" width="16" height="16" rx="5" /><circle cx="12" cy="12" r="3.6" /><circle cx="16.8" cy="7.2" r=".6" fill="currentColor" /></svg>;
  if (k === "kakao") return <svg {...p} fill="currentColor" stroke="none"><path d="M12 4C7 4 3 7.1 3 11c0 2.4 1.6 4.5 4 5.8l-1 3.7 4-2.3c.6.1 1.3.2 2 .2 5 0 9-3.1 9-7.4S17 4 12 4Z" /></svg>;
  if (k === "link") return <svg {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>;
  if (k === "save") return <svg {...p}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>;
  return <svg {...p} fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18" cy="12" r="1.6" /></svg>;
}

"use client";
/**
 * 공유 시트(REDESIGN-01 3장): 위에서 아래로 [내 하늘 | 내 사진] → 카드 미리보기(✎ 한마디 · 친구 수 스위치) → 큰 버튼 하나 → 작은 줄 → 닫기.
 *  - 폰 기본 브라우저에서 그림 파일을 공유할 수 있으면(navigator.canShare({files})): 큰 버튼 「공유하기」 — 링크를 조용히 복사하고 폰 공유 창(카드 PNG + 한 줄)을 연다.
 *    끝나면 「링크도 복사해 뒀어요 · 인스타 스토리에선 링크 스티커에 붙여 넣어요」. 작은 줄 「링크 복사 · 이미지 저장」.
 *  - 아니면(인앱 · 데스크톱): 큰 버튼 「링크 복사」, 작은 줄 「이미지 저장」(운영 도메인에서 카카오 SDK가 준비됐을 때만 「카카오톡」을 더한다).
 *    인앱이면 맨 위 한 줄 「브라우저로 열면 사진까지 한 번에 보낼 수 있어요 · 브라우저로 열기」.
 *  「카카오톡으로 보내기」 · 「스토리」 · 「⋯」 버튼은 따로 두지 않는다.
 * 카드 = 「내 하늘」 사진(2장): 하늘 장면을 카메라만 바꿔 렌더한 그림(shot) 위에 글자 블록(cardText)을 2D로 합성한다(drawCard). 사진은 이 기기 안에서만 쓰고 서버로 보내지 않는다.
 * 버튼을 누른 순간의 복사 · 공유는 await 없이 바로 부른다(아이폰 사파리는 기다린 뒤의 클립보드 · 공유를 막는다) — 카드 PNG는 미리 만들어 둔다.
 * 보고서 요약(이름 두 개) · 장면 하나도 같은 시트로(state · scene을 넘긴다. 장면 카드에는 한마디 · 친구 수가 없다).
 */
import Script from "next/script";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { askTitle, cardFace, cardText, previewPath, previewVersion, shareDescription, type CardState } from "../../../lib/mirror/card";
import { charCount, LINE_MAX, lineProblem, normalizeLine } from "../../../lib/mirror/profileRules";
import { externalBrowserUrl, IN_APP_MENU_HINT, inAppBrowser } from "../../../lib/account/inAppBrowser";
import { fillName } from "../../../lib/mirror/text";
import { kakaoShareCard, type KakaoSdk } from "../../../lib/sharing/shareBrowser";
import { copyText, linkHost, mirrorApi, myLink } from "../client";
import { CARD_AVOID, CARD_H, CARD_W, drawCard, photoRect, type CardBox, type CardPhoto } from "./drawCard";
import s from "../mirror.module.css";

declare global { interface Window { Kakao?: KakaoSdk } }
const kakaoKey = process.env.NEXT_PUBLIC_KAKAO_JAVASCRIPT_KEY?.trim();
/** 카카오 공유는 등록된 사이트 도메인에서만 된다(로컬 · 다른 주소에서는 SDK를 부르지 않고 줄에서 뺀다). */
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
  // 「공유하기」: 폰 기본 브라우저에서 공유 창이 그림 파일을 받을 때만(인앱 · 데스크톱은 못 쓴다 → 큰 버튼은 「링크 복사」).
  const [env] = useState(() => {
    const ua = navigator.userAgent, inApp = inAppBrowser(ua);
    let files = false;
    if (!inApp && /iPhone|iPad|Android/i.test(ua)) try { files = !!navigator.canShare?.({ files: [new File([new Uint8Array([0])], "card.png", { type: "image/png" })] }); } catch { files = false; }
    return { inApp, ua, files };
  });
  const [kakaoReady, setKakaoReady] = useState(() => typeof window !== "undefined" && !!window.Kakao);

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
  // 공유 창 한 줄(3장): 「민지는 어떤 사람일까? 질문 17개로 알려 줘 주소」(조사는 받침에 맞춘다). 장면 카드는 근거 줄 · 장면 문장 + 주소.
  const shareText = scene ? `${scene.count}: ${scene.text} ${url}` : `${fillName("{이름:은는} 어떤 사람일까? 질문 17개로 알려 줘", p.name)} ${url}`;
  const DONE = "링크도 복사해 뒀어요 · 인스타 스토리에선 링크 스티커에 붙여 넣어요";
  // 아래 버튼 처리는 모두 클릭 안에서 동기로 시작한다(앞에 await 없음).
  function share() {
    void copyText(url);
    const f0 = file();
    if (!f0) { p.say("카드를 만드는 중이에요. 잠시 뒤에 다시 눌러 주세요."); return; }
    if (navigator.canShare?.({ files: [f0] })) {
      void navigator.share({ files: [f0], text: shareText }).then(() => p.say(DONE), e => { if ((e as Error)?.name === "AbortError") p.say(DONE); else download(f0); });
      return;
    }
    download(f0); p.say(DONE);
  }
  function kakao() {
    try {
      if (kakaoSite() && window.Kakao && !window.Kakao.isInitialized()) window.Kakao.init(kakaoKey!);
      if (kakaoSite() && window.Kakao?.isInitialized()) {
        // 카드 이미지 = 서버가 그린 하늘 그림(사진은 보내지 않는다) · 제목 「민지는 어떤 사람일까?」 · 설명 = 링크 미리보기와 같은 값 · 버튼 「답하러 가기」.
        const line = lineErr ? null : normalized || null;
        window.Kakao.Share.sendDefault(kakaoShareCard({ title: scene ? `${scene.count}: ${scene.text}` : askTitle(p.name), description: shareDescription(line), url } as Parameters<typeof kakaoShareCard>[0],
          { imageUrl: new URL(previewPath(p.handle, previewVersion({ state: p.live, line, showCount, receiving: p.receiving })), location.origin).toString(), width: 1200, height: 630, button: "답하러 가기" }));
        return;
      }
    } catch { /* 아래 링크 복사로 */ }
    void copyLink();
  }
  async function copyLink() { p.say(await copyText(url) ? "링크를 복사했어요" : "링크를 복사하지 못했어요"); }
  // 인앱: 기본 브라우저로 열면(넘김 토큰으로 로그인 그대로) 이 시트가 다시 열린다(?ask=1).
  async function openBrowser() {
    if (!env.inApp) return;
    const r = await mirrorApi<{ path: string }>("handoff", { method: "POST", body: { next: `${location.pathname}?ask=1` } });
    const target = r.ok ? new URL(r.data.path, location.origin).toString() : location.href, ext = externalBrowserUrl(env.inApp, env.ua, target);
    if (ext) { location.href = ext; return; }
    p.say(IN_APP_MENU_HINT[env.inApp]);
  }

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
    {kakaoSite() ? <Script id="gyeol-kakao-sdk" src="https://t1.kakaocdn.net/kakao_js_sdk/2.8.3/kakao.min.js" integrity="sha384-oroumrnFVE0xtgqyDZJARgERibXg2C28380uaUZz2kHDS5CR7tu20eGiOU6GkTpy" crossOrigin="anonymous" strategy="afterInteractive" onReady={() => setKakaoReady(true)} /> : null}
    {env.inApp ? <p className={s.inAppLine} data-share-inapp>브라우저로 열면 사진까지 한 번에 보낼 수 있어요<button type="button" onClick={() => void openBrowser()} data-share-open-browser>브라우저로 열기</button></p> : null}
    <div className={s.pill} role="tablist" aria-label="카드 배경">
      <button type="button" role="tab" aria-selected={mode === "galaxy"} className={cx(mode === "galaxy" && s.pillOn)} onClick={() => setMode("galaxy")} data-share-mode="galaxy">내 하늘</button>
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
    </div>
    {/* 친구 수 스위치: 카드 바로 아래 한 줄(카드 안에 두면 한마디 ✎와 겹친다). */}
    {canCount ? <label className={s.countSwitch} data-share-count={showCount ? "on" : "off"}>
      <span>친구 수 보이기</span><input type="checkbox" role="switch" checked={showCount} onChange={e => setShowCount(e.target.checked)} /><i aria-hidden="true" />
    </label> : null}
    {lineErr ? <p className={s.shareErr} role="alert">{lineErr}</p> : null}
    {usePhoto ? <p className={s.shareNote} data-photo-note>사진은 이 기기 안에서만 카드에 합쳐져요.</p> : null}
    {/* 큰 버튼 하나 → 작은 줄 → 닫기(3장). */}
    {env.files ? <button type="button" className={cx(s.cta, s.press)} onClick={share} data-share="share" data-share-primary>공유하기</button>
      : <button type="button" className={cx(s.cta, s.press)} onClick={() => void copyLink()} data-share="copy" data-share-primary>링크 복사</button>}
    <p className={s.shareMore} data-share-more>
      {env.files ? <><button type="button" onClick={() => void copyLink()} data-share="copy">링크 복사</button><span aria-hidden="true">·</span></> : null}
      <button type="button" onClick={() => download(file())} data-share="save">이미지 저장</button>
      {!env.files && kakaoSite() && kakaoReady ? <><span aria-hidden="true">·</span><button type="button" onClick={kakao} data-share="kakao">카카오톡</button></> : null}
    </p>
    <button type="button" className={s.link} onClick={close} data-share-close style={{ alignSelf: "center", width: "auto" }}>닫기</button>
  </section>;
}

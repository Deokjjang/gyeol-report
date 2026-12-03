"use client";
/**
 * 공유 시트(REDESIGN-01 11.6 — 3장을 바꿈): 위 줄 [내 하늘 | 내 사진] · 오른쪽 X(닫기) → 카드 미리보기(✎는 한마디 글자 바로 오른쪽, 그 줄 오른쪽 끝에 「친구 수」 칩) →
 * 아래 아이콘 3개(지름 56 · 간격 32 · 글자 없음): 공유 · 링크 복사 · 이미지 저장. 큰 글자 버튼 · 글줄 · 맨 아래 「닫기」는 없앴다.
 *  - 공유: 링크를 조용히 복사하고 폰 공유 창(카드 PNG + 한 줄)을 연다(3장과 같은 동작). 폰 기본 브라우저에서 그림 파일을 공유할 수 있을 때만(navigator.canShare({files})).
 *  - 인앱 · 데스크톱(파일 공유가 안 되는 곳): 공유 아이콘 자리가 링크 복사가 된다(아이콘 2개 — 링크 복사 · 이미지 저장). 인앱이면 맨 위 한 줄 「브라우저로 열면 …」 그대로.
 *  - 공유 · 복사 뒤 토스트: 「링크를 복사해 뒀어요 · 스토리에선 링크 스티커에 붙여 넣으면 바로 답을 받아요」. 처음 공유한 때의 친구 수를 기억해 두면(SHARED_KEY),
 *    하늘에 친구 별이 처음 생길 때 한 번만 「스토리에 올리면 더 많은 별이 와요」(MirrorApp).
 * 카드 = 「내 하늘」 사진(2장, 스토리 비율 9:16): 하늘 장면을 카메라만 바꿔 렌더한 그림(shot) 위에 글자 블록(cardText)을 2D로 합성한다(drawCard). 사진은 이 기기 안에서만 쓰고 서버로 보내지 않는다.
 * 버튼을 누른 순간의 복사 · 공유는 await 없이 바로 부른다(아이폰 사파리는 기다린 뒤의 클립보드 · 공유를 막는다) — 카드 PNG는 미리 만들어 둔다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { cardFace, cardText, type CardState } from "../../../lib/mirror/card";
import { charCount, LINE_MAX, lineProblem, normalizeLine } from "../../../lib/mirror/profileRules";
import { externalBrowserUrl, IN_APP_MENU_HINT, inAppBrowser } from "../../../lib/account/inAppBrowser";
import { fillName } from "../../../lib/mirror/text";
import { copyText, linkHost, mirrorApi, myLink } from "../client";
import { CARD_AVOID, CARD_H, CARD_W, drawCard, photoRect, type CardBox, type CardPhoto } from "./drawCard";
import s from "../mirror.module.css";
import { webEvent } from "../../../lib/analytics/web";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
/** 처음 공유(또는 링크 복사)한 때의 친구 수(이 기기). 스토리 안내 한 번(11.6)의 조건 — MirrorApp이 읽는다. */
export const SHARED_KEY = "gyeol-mirror-shared-v2", STORY_HINT_KEY = "gyeol-mirror-story-hint-v2";
export const SHARE_DONE = "링크를 복사해 뒀어요 · 스토리에선 링크 스티커에 붙여 넣으면 바로 답을 받아요";
/** 「친구 수」 칩이 차지하는 한마디 줄 오른쪽 폭(카드 픽셀): 칩 + ✎ 자리 — 긴 한마디는 그 앞에서 줄을 바꾼다. 아래 값은 최소, 실제 값은 카드가
 * 화면에 놓인 배율로 다시 잰다(19.7 — 칩 · ✎는 CSS px 고정이라 좁은 폰에서 칩이 ✎를 덮었다). */
const LINE_RESERVE = 420, EDIT_GAP = 20, EDIT_PX = 32, EDIT_SPACE_PX = 8, LINE_PAD = 12;
const ICON = {
  share: <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8" /><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16" /></svg>,
  link: <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /></svg>,
  save: <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" /><path d="M5 19.5h14" /></svg>,
  close: <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M5 5l10 10M15 5 5 15" /></svg>,
  pencil: <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M10.5 2.5l3 3L5.5 13.5H2.5v-3Z" /></svg>,
};
export type ShareSettings = { line: string | null; showCount: boolean };
export type ShareSheetProps = {
  handle: string; name: string; seed: number; halo: boolean; state: CardState; share: ShareSettings;
  onSaved?: (x: ShareSettings) => void; onClose: () => void; say: (m: string) => void;
  /** 하늘 장면 렌더(카드 배경 1080×1920 · 사진 카드의 내 은하). WebGL이 없으면 null → 2D 대체. */
  shot?: (frame: "card" | "galaxy", width: number, height: number, o?: { avoid?: readonly (readonly [number, number, number, number])[] }) => HTMLCanvasElement | null;
};

export function ShareSheet(p: ShareSheetProps) {
  const [line, setLine] = useState(p.share.line ?? ""), [showCount, setShowCount] = useState(p.share.showCount), [editing, setEditing] = useState(false);
  const [mode, setMode] = useState<"galaxy" | "photo">("galaxy"), [photo, setPhoto] = useState<CardPhoto | null>(null), [lineBox, setLineBox] = useState<CardBox | null>(null);
  const frame = useRef<HTMLDivElement>(null), chip = useRef<HTMLButtonElement>(null), [reserve, setReserve] = useState(LINE_RESERVE);
  const canvas = useRef<HTMLCanvasElement>(null), fileInput = useRef<HTMLInputElement>(null), blob = useRef<Blob | null>(null), saved = useRef<ShareSettings>(p.share);
  const url = useMemo(() => myLink(p.handle), [p.handle]);
  const normalized = normalizeLine(line);
  const lineErr = normalized ? lineProblem(normalized) ?? (charCount(normalized) > LINE_MAX ? `${LINE_MAX}자까지 쓸 수 있어요.` : "") : "";
  const face = useMemo(() => cardFace({ handle: p.handle, state: p.state, showCount, line: lineErr ? null : normalized || null, host: linkHost() }), [p.handle, p.state, showCount, normalized, lineErr]);
  const text = useMemo(() => cardText({ handle: p.handle, state: p.state, showCount, line: lineErr ? null : normalized || null, host: linkHost() }), [p.handle, p.state, showCount, normalized, lineErr]);
  const canCount = p.state.friends > 0;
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
  // 공유 아이콘: 폰 기본 브라우저에서 공유 창이 그림 파일을 받을 때만(인앱 · 데스크톱은 못 쓴다 → 그 자리가 링크 복사).
  const [env] = useState(() => {
    const ua = navigator.userAgent, inApp = inAppBrowser(ua);
    let files = false;
    if (!inApp && /iPhone|iPad|Android/i.test(ua)) try { files = !!navigator.canShare?.({ files: [new File([new Uint8Array([0])], "card.png", { type: "image/png" })] }); } catch { files = false; }
    return { inApp, ua, files };
  });

  // 카드 그리기(글꼴이 준비된 뒤) + PNG 미리 만들기.
  const render = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !shots) return;
    const out = drawCard(ctx, { text, seed: p.seed, halo: p.halo, photo: usePhoto ? photo : null, sky: shots.sky, galaxy: shots.galaxy, lineReserve: canCount ? reserve : 0 });
    setLineBox(out.line);
    blob.current = null;
    canvas.current!.toBlob(b => { blob.current = b; }, "image/png");
  }, [text, shots, p.seed, p.halo, photo, usePhoto, canCount, reserve]);
  // 비울 폭(19.7): ✎(글자 끝 + EDIT_GAP, 지름 EDIT_PX) + 틈 + 칩 폭이 한마디 칸 오른쪽 끝 안에 들도록 — 카드가 화면에 놓인 배율로 잰다.
  useEffect(() => {
    const el = frame.current;
    if (!el || !canCount) return;
    const measure = () => {
      const scale = el.clientWidth / CARD_W, chipW = chip.current?.offsetWidth ?? 80;
      if (scale > 0) setReserve(Math.max(LINE_RESERVE, Math.ceil(EDIT_GAP + (EDIT_PX + EDIT_SPACE_PX + chipW) / scale - LINE_PAD)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [canCount, lineBox]);
  useEffect(() => { let live = true; void document.fonts.ready.then(() => { if (live) render(); }); return () => { live = false; }; }, [render]);

  // 설정 저장(한마디 · 스위치): 바뀐 뒤 잠깐 있다가, 시트를 닫을 때도 한 번. 거르기에 걸린 한마디는 저장하지 않는다.
  const onSaved = useRef(p.onSaved);
  useEffect(() => { onSaved.current = p.onSaved; }, [p.onSaved]);
  const persist = useCallback(async () => {
    if (lineErr) return;
    const next: ShareSettings = { line: normalized || null, showCount };
    if (next.line === saved.current.line && next.showCount === saved.current.showCount) return;
    saved.current = next;
    const r = await mirrorApi<{ share: ShareSettings }>("share", { method: "POST", body: next });
    if (r.ok) onSaved.current?.(r.data.share);
  }, [normalized, showCount, lineErr]);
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
  // 공유 창 한 줄(3장): 「민지는 어떤 사람일까? 질문 17개로 알려 줘 주소」(조사는 받침에 맞춘다).
  const shareText = `${fillName("{이름:은는} 어떤 사람일까? 질문 17개로 알려 줘", p.name)} ${url}`;
  /** 처음 공유한 때의 친구 수를 한 번만 남긴다(스토리 안내 조건). */
  const remember = () => { try { if (localStorage.getItem(SHARED_KEY) === null) localStorage.setItem(SHARED_KEY, String(p.state.friends)); } catch { /* 저장소 없음 */ } };
  // 아이콘 처리는 모두 클릭 안에서 동기로 시작한다(앞에 await 없음).
  function share() {
    void copyText(url); remember(); webEvent("mirror_share", { channel: "share" });
    const f0 = file();
    if (!f0) { p.say("카드를 만드는 중이에요. 잠시 뒤에 다시 눌러 주세요."); return; }
    if (navigator.canShare?.({ files: [f0] })) {
      void navigator.share({ files: [f0], text: shareText }).then(() => p.say(SHARE_DONE), e => { if ((e as Error)?.name === "AbortError") p.say(SHARE_DONE); else download(f0); });
      return;
    }
    download(f0); p.say(SHARE_DONE);
  }
  async function copyLink() { remember(); webEvent("mirror_share", { channel: "copy" }); p.say(await copyText(url) ? SHARE_DONE : "링크를 복사하지 못했습니다"); }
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
  function onWheel(e: React.WheelEvent<HTMLDivElement>) { if (usePhoto) setPhoto(x => x && { ...x, zoom: Math.min(4, Math.max(1, x.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06))) }); }

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  // 아이콘 순서: 공유(파일 공유가 되는 곳만) · 링크 복사 · 이미지 저장. 인앱 · 데스크톱은 공유 자리가 링크 복사가 된다.
  const keys: ("share" | "copy" | "save")[] = env.files ? ["share", "copy", "save"] : ["copy", "save"];
  const ICON_OF = { share: ICON.share, copy: ICON.link, save: ICON.save } as const, LABEL = { share: "공유", copy: "링크 복사", save: "이미지 저장" } as const;
  return <section className={s.share} role="dialog" aria-label="공유" data-share-sheet={p.state.othersName ? "full" : p.state.agreement !== null ? "agree" : "self"}>
    {env.inApp ? <p className={s.inAppLine} data-share-inapp>브라우저로 열면 사진까지 한 번에 보낼 수 있어요<button type="button" onClick={() => void openBrowser()} data-share-open-browser>브라우저로 열기</button></p> : null}
    <div className={s.shareTop}>
      <div className={s.pill} role="tablist" aria-label="카드 배경">
        <button type="button" role="tab" aria-selected={mode === "galaxy"} className={cx(mode === "galaxy" && s.pillOn)} onClick={() => setMode("galaxy")} data-share-mode="galaxy">내 하늘</button>
        <button type="button" role="tab" aria-selected={mode === "photo"} className={cx(mode === "photo" && s.pillOn)} onClick={() => { if (photo) setMode("photo"); else fileInput.current?.click(); }} data-share-mode="photo">내 사진</button>
      </div>
      <button type="button" className={cx(s.iconBtn, s.press)} onClick={close} aria-label="닫기" data-share-close>{ICON.close}</button>
    </div>
    <input ref={fileInput} type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files); e.target.value = ""; }} />
    <div ref={frame} className={cx(s.cardFrame, usePhoto && s.cardPhoto)} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} data-share-card>
      <canvas ref={canvas} width={CARD_W} height={CARD_H} aria-label={`${face.handle} 공유 카드`} />
      {lineBox ? editing
        ? <input className={s.lineInput} style={{ left: pct(lineBox.x, CARD_W), top: pct(lineBox.y, CARD_H), width: pct(lineBox.w, CARD_W), height: pct(Math.min(lineBox.h, 110), CARD_H) }}
          autoFocus enterKeyHint="done" value={line} placeholder="나는 어떤 사람이야?" aria-label="한마디(20자)"
          onChange={e => { const v = e.target.value.replace(/\n/g, ""); if (charCount(v) <= LINE_MAX) setLine(v); }} onBlur={() => setEditing(false)} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} data-share-line-input />
        : <>
          {/* ✎: 한마디 글자 바로 오른쪽(11.6). */}
          <button type="button" className={s.lineEdit} style={{ left: pct(lineBox.endX + EDIT_GAP, CARD_W), top: pct(lineBox.endY, CARD_H) }} onClick={() => setEditing(true)} aria-label="한마디 고치기" data-share-line-edit>{ICON.pencil}</button>
          {/* 「친구 수」 칩: 한마디 줄 오른쪽 끝(예전 ✎ 자리). 누르면 카드의 친구 수 줄이 켜지고 꺼진다. */}
          {canCount ? <button ref={chip} type="button" role="switch" aria-checked={showCount} className={cx(s.countChip, showCount && s.countOn)} style={{ right: pct(CARD_W - (lineBox.x + lineBox.w), CARD_W), top: pct(lineBox.y + lineBox.h / 2, CARD_H) }}
            onClick={() => setShowCount(v => !v)} data-share-count={showCount ? "on" : "off"}>친구 수</button> : null}
        </> : null}
    </div>
    {lineErr ? <p className={s.shareErr} role="alert">{lineErr}</p> : null}
    {usePhoto ? <p className={s.shareNote} data-photo-note>사진은 이 기기 안에서만 카드에 합쳐져요.</p> : null}
    {/* 아래 아이콘(11.6): 글자 없음 · aria-label. 첫 아이콘(공유 — 인앱 · 데스크톱은 링크 복사)이 주 동작. */}
    <div className={s.shareIcons} data-share-icons={keys.length}>
      {keys.map((k, i) => <button key={k} type="button" className={cx(s.shareIcon, i === 0 && s.shareMain, s.press)} aria-label={LABEL[k]} data-share={k} {...(i === 0 ? { "data-share-primary": "" } : {})}
        onClick={() => { if (k === "share") share(); else if (k === "copy") void copyLink(); else download(file()); }}>{ICON_OF[k]}</button>)}
    </div>
  </section>;
}

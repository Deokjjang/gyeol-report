"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { clearAdClicks, freeStep, pageView, rememberAdClicks, syncLocalFacts, setAdChange, setMetaChoice, setMetaFrame, syncMetaFacts } from "../../lib/analytics/client";
import { FUNNEL_STEP_EVENT, markTesterBrowser } from "../../lib/analytics/funnel";
import { META_NOTICE_VERSION, metaOrigin, metaPiiNotice, metaTrackingNotice, metaTransferNotice, metaLocalReview, META_AVAILABLE_EVENT, META_CARD_SEEN_KEY, META_SETTINGS_EVENT,
  META_CARD_LATER_KEY, META_DEFAULT_FROM_SHORT_KO, metaChangeCardNotice, metaChangeRows, metaMaySend, metaOptInMeasurementLabel, metaOptInNotice, metaOptInTransferNotice,
  META_CARD_HOLD_EVENT, metaCardHeld, AD_CHANGE_FROM_KO, AD_CHANGE_FROM_DAY_KO, adCardNotice, adChangeRows, adNewCardNotice, adPiiNote, adTrackingNotice, xTransferNotice } from "../../lib/analytics/metaConsent";
import { META_CARD_SEEN_COOKIE, OLD_CARD_SEEN_KEYS, adCardFor, oldCardCookie, type AdCohort } from "../../lib/analytics/adCohort";
import styles from "./metaConsent.module.css";

// The notice card is shown once per notice version. Seen-state lives in localStorage AND a plain 1-year cookie so that either one surviving is enough.
const SEEN_MAX_AGE = 60 * 60 * 24 * 365, SEEN_COOKIE = META_CARD_SEEN_COOKIE;
const cardSeen = () => {
  try { const at = Number(localStorage.getItem(META_CARD_SEEN_KEY)); if (at === 1 || at > Date.now() - SEEN_MAX_AGE * 1000) return true; } catch { /* blocked storage */ }
  return document.cookie.split("; ").includes(`${SEEN_COOKIE}=${META_NOTICE_VERSION}`);
};
const markCardSeen = () => {
  try { localStorage.setItem(META_CARD_SEEN_KEY, String(Date.now())); } catch { /* blocked storage: cookie below */ }
  try { document.cookie = `${SEEN_COOKIE}=${META_NOTICE_VERSION}; Max-Age=${SEEN_MAX_AGE}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`; } catch { /* blocked cookies: once per page load */ }
};
// ads-01.1: localStorage에만 있는 예전 안내 카드 기록(공지 전 방문)을 판정 표시 쿠키로 옮긴다 — 서버(GET·픽셀 창)가 읽게. 판정은 서버와 같은 함수(adCohort).
// 이미 표시가 있으면(신규 표시 포함) 그대로 둔다. 신규 판정·로그인 계정 가입일은 서버 몫(동의·거부 쿠키는 화면이 읽을 수 없다).
const rememberOldCard = () => {
  try { const cookie = oldCardCookie(OLD_CARD_SEEN_KEYS.some(key => localStorage.getItem(key) !== null), document.cookie, location.protocol === "https:"); if (cookie) document.cookie = cookie; }
  catch { /* 저장소·쿠키를 못 쓰면 서버가 쿠키만으로 판정 */ }
};
// 시행일 전 카드를 닫으면 결정 보류: 이 방문(브라우저 세션) 동안만 숨기고 다음 방문에 다시 보인다. 거부로 저장하지 않는다.
const cardLater = () => { try { return sessionStorage.getItem(META_CARD_LATER_KEY) === "1"; } catch { return false; } };
const markCardLater = () => { try { sessionStorage.setItem(META_CARD_LATER_KEY, "1"); } catch { /* blocked storage: once per page load */ } };

// Third-party SDK is confined to an opaque sandbox with no parent DOM/URL access.
// 광고 설정(덕짱님 결정 A, 2026-11-09): choice true = 동의(시행일 뒤 선택 동의), null = 기록 없음, false = 거부, undefined = 서버 답 전(보내지 않음).
// optout = 기본 측정 시행 여부(서버 시계). 시행일 전에는 기록 없음도 보내지 않는다(예전 그대로 동의한 사람만).
export default function MetaPixel() {
  const pathname = usePathname();
  const bundleCallback = pathname?.startsWith("/account/tickets/checkout/") || pathname?.startsWith("/dev/account/tickets/");
  const [choice, setChoice] = useState<boolean | null | undefined>(undefined), [open, setOpen] = useState(false), [card, setCard] = useState(false), [available, setAvailable] = useState(false);
  const [optout, setOptout] = useState(false);
  // ads-01: X·무료 이벤트·광고 클릭 식별자가 이 브라우저에 켜졌는지(서버 시계·판정, GET 응답 ad — 시행일 뒤 모두, ads-01.1: 공지일부터 신규 이용자). 광고 설정 창 문구 판도 이 값으로 고른다.
  const [ad, setAd] = useState(false);
  // ads-01.1: 신규·기존(GET 응답 cohort, 공지일부터). 안내 카드의 판(신규: 지금 보내는 곳 Meta · X / 기존: 시행일부터 X 추가)과 동의한 기존 이용자 카드에 쓴다.
  const [cohort, setCohort] = useState<AdCohort | undefined>(undefined);
  // W3 P2: 생성 대기 화면이 떠 있는 동안 카드를 숨긴다(본 것으로 치지 않는다 — 대기 화면을 떠나면 보인다).
  const [held, setHeld] = useState(false);
  useEffect(() => { const sync = () => setHeld(metaCardHeld()); sync(); window.addEventListener(META_CARD_HOLD_EVENT, sync); return () => window.removeEventListener(META_CARD_HOLD_EVENT, sync); }, []);
  const allowed = metaMaySend(choice, optout);
  const [failed, setFailed] = useState(false), [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const [consents, setConsents] = useState({ measurement: false, metaUse: false, overseas: false });
  // 시행일 전 카드의 「동의」는 바로 저장하지 않는다: 상세 고지와 따로 동의 세 칸(국외 이전 별도 동의)이 있는 창을 열고 첫 칸으로 간다.
  const consentBox = useRef<HTMLInputElement>(null), toConsent = useRef(false);
  useEffect(() => { if (open && toConsent.current) { toConsent.current = false; consentBox.current?.scrollIntoView?.({ block: "center" }); consentBox.current?.focus(); } }, [open]);
  useEffect(() => {
    const withdrawn = () => { setMetaChoice(false); setChoice(false); };
    const settings = () => { setCard(false); setOpen(true); };
    window.addEventListener("gyeol:meta-withdrawn", withdrawn);
    window.addEventListener(META_SETTINGS_EVENT, settings);
    return () => { window.removeEventListener("gyeol:meta-withdrawn", withdrawn); window.removeEventListener(META_SETTINGS_EVENT, settings); };
  }, []);
  // ads-01 무료 이벤트: 퍼널 단계 이름표(m_q_first·m_q_core·m_share_first)만 받아 픽셀 창으로(시행일·광고 설정 규칙·세션당 1번은 freeStep이 본다).
  useEffect(() => {
    const step = (event: Event) => freeStep((event as CustomEvent).detail);
    window.addEventListener(FUNNEL_STEP_EVENT, step);
    return () => window.removeEventListener(FUNNEL_STEP_EVENT, step);
  }, []);
  useEffect(() => {
    if (!metaLocalReview(new URL(window.location.href)) && (process.env.NODE_ENV !== "production" || !metaOrigin(window.location.origin))) return;
    let current = true;
    // ads-01: 처음 들어온 주소(이번 페이지 로드)의 검색어 — 광고 클릭 식별자(fbclid·twclid) 값만 읽는다. 서버 답을 기다리는 동안 주소가 바뀌어도 이 값을 쓴다.
    const landing = window.location.search;
    rememberOldCard();
    void fetch("/api/analytics/meta", { cache: "no-store", headers: { "x-request-id": crypto.randomUUID() } }).then(r => r.ok ? r.json() : null).then(result => {
      if (!current || !result) return;
      if (result.tester === true) markTesterBrowser(); // F 추가 3: 서버가 본 「시험」 브라우저 — 퍼널·메타 모두 이 브라우저를 뺀다.
      const known = result.choice === true ? true : result.choice === false ? false : null, effective = result.optout === true;
      setMetaChoice(result.ready === true ? known : false, effective); setChoice(known); setOptout(effective); setReady(result.ready === true); setAvailable(true);
      // 거부(false)는 setMetaChoice가 클릭 식별자를 바로 지운다. 저장은 켜진·보낼 수 있는 브라우저만(rememberAdClicks가 다시 본다) — 픽셀 창 요청보다 먼저 쿠키를 둔다(창 서버가 twclid를 읽음).
      // 공지 기간에 꺼진 브라우저(기존 이용자)에 남은 클릭 식별자는 지운다(서버도 같은 응답에서 지운다 — 신규로 보다가 공지일 전 가입 계정으로 로그인한 때). 공지 전(cohort 없음)에는 손대지 않는다.
      const group = result.cohort === "new" || result.cohort === "existing" ? result.cohort as AdCohort : undefined;
      setAdChange(result.ad === true); setAd(result.ad === true); setCohort(group);
      if (result.ad === true) rememberAdClicks(landing); else if (group) clearAdClicks(true);
      if (!effective) {
        // 시행일 전: 정할 때까지 방문마다 변경 안내 카드(동의·거부·자세히). 본 것으로 치지 않는다.
        setCard(known === null && result.ready === true && !cardLater());
      } else {
        // ads-01.1: 기록 없음은 누구나(첫 방문), 동의한 기존 이용자도 한 번(30일 공지, adCardFor). 거부한 사람·동의한 신규는 띄우지 않고 본 것으로 친다.
        const firstVisit = adCardFor(known, group) && result.ready === true && !cardSeen();
        if ((firstVisit && !metaCardHeld()) || (known !== null && !adCardFor(known, group))) markCardSeen();
        setCard(firstVisit);
      }
      // 푸터 "광고 설정"은 Meta 픽셀이 실제로 켜져 있을 때(서버 ready)만 보인다. 꺼져 있으면 숨긴다(P6e-ops 9).
      if (result.ready === true) document.documentElement.dataset.metaSettings = "available"; else delete document.documentElement.dataset.metaSettings;
      window.dispatchEvent(new Event(META_AVAILABLE_EVENT));
    }).catch(() => {});
    return () => { current = false; };
  }, []);
  useEffect(() => {
    if (bundleCallback) return;
    if (pathname) pageView(pathname);
    void syncLocalFacts();
  }, [pathname, choice, bundleCallback]);
  useEffect(() => {
    if (bundleCallback || !allowed || !ready || !metaOrigin(window.location.origin)) return;
    // 서버 사실(가입 완료·결제) 주기 확인은 선택 동의 브라우저만. 기본 허용 브라우저의 결제는 결제 완료 화면 응답이 바로 준다(client.dispatchPurchase).
    const explicit = choice === true;
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== "null" || event.data?.type !== "gyeol:pixel-ready") return;
      setMetaFrame(frame.current.contentWindow); if (explicit) void syncMetaFacts();
    };
    window.addEventListener("message", receive);
    const timer = explicit ? setInterval(() => { if (document.visibilityState === "visible") void syncMetaFacts(); }, 5000) : undefined;
    return () => { window.removeEventListener("message", receive); clearInterval(timer); setMetaFrame(null); };
  }, [allowed, choice, ready, bundleCallback]);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("gyeol-meta-choice");
    channel.onmessage = event => { if (event.data === false) { setMetaChoice(false); setChoice(false); } };
    return () => channel.close();
  }, []);
  const cardNode = useRef<HTMLDivElement>(null);
  const showCard = card && !held;
  // The first-visit card sits in the page flow above everything; fixed-height screens subtract --meta-card-h so nothing is pushed under it.
  useEffect(() => {
    const node = cardNode.current, root = document.documentElement;
    if (!showCard || !node) { root.style.removeProperty("--meta-card-h"); return; }
    const measure = () => root.style.setProperty("--meta-card-h", `${Math.ceil(node.getBoundingClientRect().height)}px`);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(node); window.addEventListener("resize", measure);
    return () => { observer?.disconnect(); window.removeEventListener("resize", measure); root.style.removeProperty("--meta-card-h"); };
  }, [showCard]);
  // 대기 화면을 떠나 카드가 처음 보일 때 본 것으로 친다(시행일 뒤 안내 카드).
  useEffect(() => { if (showCard && optout) markCardSeen(); }, [showCard, optout]);
  // 닫기·확인은 선택이 아니다. 시행일 뒤에는 안내를 봤다는 것만 기억하고, 시행일 전에는 결정 보류(이 방문 동안만 숨김).
  const dismiss = () => { if (optout) markCardSeen(); else markCardLater(); setCard(false); setOpen(false); };
  const openPanel = (consent: boolean) => { toConsent.current = consent; setCard(false); setOpen(true); };
  async function choose(agreed: boolean) {
    setBusy(true); setFailed(false);
    // Stop local dispatch immediately when withdrawing.
    if (!agreed) { setMetaChoice(false); setChoice(false); if (typeof BroadcastChannel !== "undefined") { const channel = new BroadcastChannel("gyeol-meta-choice"); channel.postMessage(false); channel.close(); } }
    try {
      const r = await fetch("/api/analytics/meta", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ agreed, ...(agreed ? consents : {}), requestId: crypto.randomUUID() }) });
      if (!r.ok) { setFailed(true); return; }
      setMetaChoice(agreed, optout); setChoice(agreed); setOpen(false); setCard(false);
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  if (!available) return null;
  return <aside className={styles.root} aria-label="광고 성과 측정 설정">
    {!bundleCallback && allowed && ready && <iframe ref={frame} src="/api/analytics/meta/pixel" sandbox="allow-scripts" referrerPolicy="no-referrer" title="광고 성과 측정" hidden />}
    {open && !optout ? <div className={styles.panel}><strong>광고 설정</strong>
      <p>지금 설정: {choice === false ? "거부(보내지 않음)" : choice === true ? "동의(보냄)" : "정하지 않음(보내지 않음)"}</p>
      <section className={styles.change} aria-label="광고 성과 측정 변경 안내"><strong>{META_DEFAULT_FROM_SHORT_KO}부터 바뀝니다</strong>
        <dl>{metaChangeRows.map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl></section>
      <p>{metaOptInNotice}</p>
      <details><summary>Meta 제공·국외 이전 상세 고지</summary><p>{metaOptInTransferNotice}</p><a href="https://www.facebook.com/legal/technology_terms" target="_blank" rel="noreferrer">Meta 비즈니스 도구 약관</a> · <a href="https://www.facebook.com/privacy/policy/" target="_blank" rel="noreferrer">Meta 개인정보처리방침</a></details>
      <label><input ref={consentBox} type="checkbox" checked={consents.measurement} onChange={e => setConsents({ ...consents, measurement: e.target.checked })} /> {metaOptInMeasurementLabel}</label>
      <label><input type="checkbox" checked={consents.metaUse} onChange={e => setConsents({ ...consents, metaUse: e.target.checked })} /> [선택] Meta 제공 및 Meta의 광고·서비스 개선 이용에 동의</label>
      <label><input type="checkbox" checked={consents.overseas} onChange={e => setConsents({ ...consents, overseas: e.target.checked })} /> [선택] 위 항목의 미국 이전에 별도 동의</label>
      <a href="/privacy">개인정보처리방침</a>
      <div className={styles.actions}><button disabled={busy} onClick={() => void choose(false)}>거부</button><button disabled={busy || !Object.values(consents).every(Boolean)} onClick={() => void choose(true)}>동의하고 허용</button><button disabled={busy} onClick={dismiss}>닫기</button></div>
      {failed ? <p role="alert">설정을 저장하지 못했습니다. 다시 시도해 주세요.</p> : null}</div>
    : open ? <div className={styles.panel}><strong>광고 설정</strong><p>{ad ? adTrackingNotice : metaTrackingNotice}</p><p>{metaPiiNotice} {adPiiNote}</p>
      {!ad ? <section className={styles.change} aria-label="광고 성과 측정 변경 안내(X 추가)"><strong>{AD_CHANGE_FROM_DAY_KO}부터 바뀝니다</strong>
        <dl>{adChangeRows.map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl></section> : null}
      <details><summary>Meta · X 제공·국외 이전 상세 고지</summary><p>{metaTransferNotice}</p><p>{ad ? xTransferNotice : `[${AD_CHANGE_FROM_KO}부터 · X] ${xTransferNotice}`}</p>
        <a href="https://www.facebook.com/legal/technology_terms" target="_blank" rel="noreferrer">Meta 비즈니스 도구 약관</a> · <a href="https://www.facebook.com/privacy/policy/" target="_blank" rel="noreferrer">Meta 개인정보처리방침</a> · <a href="https://legal.x.com/ads-terms/korea.html" target="_blank" rel="noreferrer">X 한국 광고 약관</a> · <a href="https://x.com/en/privacy" target="_blank" rel="noreferrer">X 개인정보처리방침</a></details>
      <p>지금 설정: {choice === false ? "거부(보내지 않음)" : choice === true ? "선택 동의(해시값 포함)" : "기본(행태정보만)"}</p>
      <label><input type="checkbox" checked={consents.measurement} onChange={e => setConsents({ ...consents, measurement: e.target.checked })} /> [선택] 이메일·휴대폰 번호 해시값과 가입 완료 여부의 광고 측정 수집·이용에 동의</label>
      <label><input type="checkbox" checked={consents.metaUse} onChange={e => setConsents({ ...consents, metaUse: e.target.checked })} /> [선택] 위 정보의 Meta 제공 및 Meta의 광고·서비스 개선 이용에 동의</label>
      <label><input type="checkbox" checked={consents.overseas} onChange={e => setConsents({ ...consents, overseas: e.target.checked })} /> [선택] 위 정보의 미국 이전에 별도 동의</label>
      <a href="/privacy">개인정보처리방침</a>
      <div className={styles.actions}><button disabled={busy} onClick={() => void choose(false)}>거부</button><button disabled={busy || !Object.values(consents).every(Boolean)} onClick={() => void choose(true)}>선택 동의</button><button disabled={busy} onClick={dismiss}>닫기</button></div>
      {failed ? <p role="alert">설정을 저장하지 못했습니다. 다시 시도해 주세요.</p> : null}</div>
    : showCard && !optout ? <div className={styles.card} ref={cardNode} data-meta-card="change"><strong>광고 성과 측정 변경 안내</strong><p>{metaChangeCardNotice}</p>
        <div><button disabled={busy} onClick={() => openPanel(true)}>동의</button><button disabled={busy} onClick={() => void choose(false)}>거부</button><button disabled={busy} onClick={() => openPanel(false)}>자세히</button><button disabled={busy} className={styles.later} aria-label="닫기(나중에 정하기)" onClick={dismiss}>×</button></div>
        {failed ? <p role="alert">설정을 저장하지 못했습니다. 다시 시도해 주세요.</p> : null}</div>
    : showCard ? <div className={styles.card} ref={cardNode} data-meta-card="notice" data-ad-cohort={cohort === "new" ? "new" : "existing"}><strong>광고 성과 측정 안내</strong>
        {/* ads-01.1 두 갈래: X에 보내는 브라우저(공지일 뒤 신규 · 시행일 뒤 모두, 서버 답 ad) = 지금 보내는 곳(Meta · X)과 항목,
            아직 아닌 브라우저(공지 기간 기존 · 공지 전 판) = 지금 안내 + 「{시행일}부터 X 추가」. 시행 뒤 지난 예고를 보이지 않는다. */}
        {ad ? <p>{adNewCardNotice}</p> : <><p>광고 성과를 재려고 방문·상품 조회·결제 여부 같은 행동 정보를 Meta에 보냅니다. 이름·이메일·전화번호는 보내지 않습니다. 원하지 않으면 거부를 누르세요. 거부해도 이용에 영향이 없고, 페이지 맨 아래 ‘광고 설정’에서 언제든 바꿀 수 있습니다.</p><p>{adCardNotice}</p></>}
        <div><button disabled={busy} onClick={() => void choose(false)}>거부</button><button disabled={busy} onClick={() => openPanel(false)}>자세히</button><button disabled={busy} className={styles.confirm} onClick={dismiss}>확인</button></div>
        {failed ? <p role="alert">설정을 저장하지 못했습니다. 다시 시도해 주세요.</p> : null}</div> : null}
  </aside>;
}

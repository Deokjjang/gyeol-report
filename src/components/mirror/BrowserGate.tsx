"use client";
/**
 * 주인 화면 인앱 관문(REDESIGN-01 21.4): 친구는 인앱 그대로 답하고(로그인 없음), 주인 화면(/ · /start · /me — 「나도 해 보기」 · 로그인 · 공유가 모두
 * 여기서 시작한다)은 기본 브라우저로 넘긴다. 넘김은 지금 있는 기기 넘김 장치(mirror_handoffs — 3분 · 한 번 · 같은 IP)로 잇는다.
 *  - 카카오톡: 들어오자마자 스킴으로 연다(kakaotalk://web/openExternal). 안 열리면 같은 화면의 「브라우저로 열기」.
 *  - 안드로이드의 다른 앱(인스타 · 페북 …): 「크롬으로 열기」(intent).
 *  - 아이폰의 다른 앱: 메뉴 그림 안내 + 링크 복사. 메뉴의 「외부 브라우저로 열기」는 지금 주소를 그대로 여니 주소에 ?h=토큰을 실어 둔다.
 * 기본 브라우저에서 ?h=로 들어오면 넘김 주소로 바로 보낸다(MirrorApp · MeApp 공통 — 이 관문이 맡는다).
 * 시작 주소의 ?next=(측정 하고 돌아오기 21.14 — 사이트 안 경로만)는 넘김 주소에 실어 기본 브라우저에서도 이어진다(handoffNext).
 * 화면 본체(MirrorApp · MeApp)는 관문을 지난 뒤에만 받아 온다(인앱에서 무거운 묶음을 받지 않게).
 * MAIN-02: 처음 유입(유입 표시 쿠키 — utm_*, 식별자 아님)도 넘김 주소에 실어 기본 브라우저에서 같은 유입으로 센다(서버 carryUtm이 돌아갈 주소에 붙인다).
 * R9 24.1(질문 먼저 · 로그인은 공유할 때): 시작 주소(/ · /start — guestFirst)는 인앱에서도 화면 본체를 그대로 연다 — 예시 기록 · 질문 · 로그인 전 기록은 인앱에서,
 *  로그인(로그인 안내의 「로그인하기」) · 로그인한 사람의 화면만 MirrorApp이 이 BrowserGate를 띄운다(넘김 주소 ?login=1 — 기본 브라우저에서 로그인 화면부터). /me는 지금처럼 들어오자마자.
 */
import { useEffect, useState, type ReactNode } from "react";
import { externalBrowserUrl, IN_APP_MENU, IN_APP_MENU_HINT, inAppBrowser, inAppPlan, type InAppKind, type InAppPlan } from "../../lib/account/inAppBrowser";
import { utmQuery } from "../../lib/analytics/funnel";
import { safeReturnPath } from "../../lib/mirror/returnPath";
import { copyText, mirrorApi } from "./client";
import s from "./mirror.module.css";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
type Gate = { go: string } | { kind: InAppKind; ua: string; plan: InAppPlan } | null;
/** 넘김 뒤 열 주인 화면: 테스트(/mind)면 지금 주소의 ?next=(사이트 안 경로만)를 붙인다. 서버(safeMirrorNext)가 한 번 더 거른다. */
export const handoffNext = (next: "/mind" | "/me", search: string): string => {
  const back = next === "/me" ? null : safeReturnPath(new URLSearchParams(search).get("next"));
  return back ? `${next}?next=${encodeURIComponent(back)}` : next;
};
const UTM_KEYS = ["utm_source", "utm_campaign", "utm_content"] as const;
/** 주소에 처음 유입(utm_*)을 붙인다 — 값은 넘길 때 기억한 유입(query, utmQuery 꼴) 또는 지금 주소의 utm_*. 서버가 한 번 더 거른다. */
export const withUtm = (url: URL, query: string): URL => {
  const from = new URLSearchParams(query);
  for (const k of UTM_KEYS) { const v = from.get(k); if (v) url.searchParams.set(k, v); }
  return url;
};

export default function OwnerGate({ next, guestFirst = false, children }: { next: "/mind" | "/me"; guestFirst?: boolean; children: ReactNode }) {
  const [gate] = useState<Gate>(() => {
    const ua = navigator.userAgent, kind = inAppBrowser(ua), h = new URLSearchParams(location.search).get("h");
    if (kind) return guestFirst ? null : { kind, ua, plan: inAppPlan(kind, ua) };
    return h && TOKEN.test(h) ? { go: withUtm(new URL(`/api/mirror/handoff?t=${h}`, location.origin), location.search).toString() } : null;
  });
  useEffect(() => { if (gate && "go" in gate) location.replace(gate.go); }, [gate]);
  if (!gate) return children;
  if ("go" in gate) return <div className={s.root} />;
  return <BrowserGate {...gate} next={handoffNext(next, location.search)} />;
}

/** 인앱 정보(MirrorApp이 로그인 때 관문을 띄울지 고른다). 인앱이 아니면 null. */
export const inAppGate = (): { kind: InAppKind; ua: string; plan: InAppPlan } | null => {
  const ua = navigator.userAgent, kind = inAppBrowser(ua);
  return kind ? { kind, ua, plan: inAppPlan(kind, ua) } : null;
};

/** onBack(R9): 로그인 안내에서 온 관문 — 「돌아가기」로 보던 화면(로그인 전 기록 · 하늘)에 남는다. */
export function BrowserGate({ kind, ua, plan, next, onBack }: { kind: InAppKind; ua: string; plan: InAppPlan; next: string; onBack?: () => void }) {
  // 넘김 주소(발급 실패면 그 화면 주소 그대로 — 기본 브라우저에서 로그인부터).
  const [url, setUrl] = useState<string | null>(null), [note, setNote] = useState("");
  useEffect(() => {
    let live = true;
    void mirrorApi<{ path: string }>("handoff", { method: "POST", body: { next } }).then(r => {
      if (!live) return;
      const utm = utmQuery(), target = withUtm(new URL(r.ok ? r.data.path : next, location.origin), utm).toString(), t = r.ok ? new URL(target).searchParams.get("t") : null;
      setUrl(target);
      if (plan === "menu" && t) { const u = withUtm(new URL(location.href), utm); u.searchParams.set("h", t); history.replaceState(null, "", u); }
      if (plan === "auto") { const ext = externalBrowserUrl(kind, ua, target); if (ext) location.href = ext; }
    });
    return () => { live = false; };
  }, [kind, ua, plan, next]);
  const open = () => { const ext = url ? externalBrowserUrl(kind, ua, url) : null; if (ext) location.href = ext; };
  // 링크 복사: 메뉴 안내(아이폰)는 지금 주소(?h= 실림) — 메뉴가 여는 주소와 같다. 그 밖은 넘김 주소.
  const copy = async () => setNote(await copyText(plan === "menu" ? location.href : url ?? location.href) ? "복사했어요. 사파리나 크롬 주소 칸에 붙여 넣어 주세요." : "주소를 복사하지 못했습니다");
  const menu = IN_APP_MENU[kind];
  return <div className={s.root} data-browser-gate={kind} data-gate-plan={plan}>
    <section className={s.scene}><div className={s.wrap}>
      <div className={s.gate}>
        <h1>브라우저에서 이어서 할게요</h1>
        <p>이 앱 안에서는 로그인이 되지 않아요. 사파리 · 크롬에서 지금 화면 그대로 이어져요.</p>
        {plan === "menu" ? <>
          <MenuPicture at={menu.at} item={menu.item} />
          <ol className={s.gateSteps}><li>{menu.at === "top" ? "오른쪽 위" : "오른쪽 아래"} ⋯ 누르기</li><li>「{menu.item}」 누르기</li></ol>
          <button className={s.btn2} type="button" onClick={() => void copy()} data-gate-copy>링크 복사</button>
        </> : <>
          <button className={s.cta} type="button" disabled={!url} onClick={open} data-gate-open>{plan === "intent" ? "크롬으로 열기" : "브라우저로 열기"}</button>
          {plan === "auto" ? <p className={s.fine}>열리지 않으면 {IN_APP_MENU_HINT.kakaotalk}</p> : null}
          <button className={s.link} type="button" onClick={() => void copy()} data-gate-copy>링크 복사</button>
        </>}
        {note ? <p className={s.fine} role="status">{note}</p> : null}
        {onBack ? <button className={s.link} type="button" onClick={onBack} data-gate-back>돌아가기</button> : null}
      </div>
    </div></section>
  </div>;
}

/** 메뉴 그림(아이폰): 앱 화면 틀 · 메뉴 단추(⋯) 자리 · 펼친 메뉴에서 누를 항목을 표시한다. 그림이라 읽기 도구에는 숨기고 아래 단계 글이 같은 말을 한다. */
function MenuPicture({ at, item }: { at: "top" | "bottom"; item: string }) {
  return <div className={s.gatePic} data-gate-pic={at} aria-hidden="true">
    <div className={s.gateBar}><i /><b>⋯<em>1</em></b></div>
    <div className={s.gateMenu}><span>링크 복사</span><span className={s.gateItem}>{item}<em>2</em></span><span>공유하기</span></div>
  </div>;
}

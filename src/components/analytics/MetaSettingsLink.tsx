"use client";
import { useSyncExternalStore } from "react";
import { META_AVAILABLE_EVENT, META_SETTINGS_EVENT } from "../../lib/analytics/metaConsent";

const subscribe = (notify: () => void) => { window.addEventListener(META_AVAILABLE_EVENT, notify); return () => window.removeEventListener(META_AVAILABLE_EVENT, notify); };
const available = () => document.documentElement.dataset.metaSettings === "available";
const openSettings = () => window.dispatchEvent(new Event(META_SETTINGS_EVENT));

// Rendered only where the consent panel can actually open (production origin).
export default function MetaSettingsLink({ className }: { className?: string }) {
  if (!useSyncExternalStore(subscribe, available, () => false)) return null;
  return <button type="button" className={className} onClick={openSettings}>광고 설정</button>;
}

/** 개인정보처리방침 맨 위 설정 칸(MAIN-05.2 [4] — 메인 푸터에서 옮김): 칸 전체가 「광고 설정」 단추 — 같은 창(거부 한 번 = Meta · X 모두 멈춤). 창을 열 수 있는 곳에서만 보인다. */
export function MetaSettingsBox({ className }: { className?: string }) {
  if (!useSyncExternalStore(subscribe, available, () => false)) return null;
  return <button type="button" className={className} onClick={openSettings} data-ad-settings-box>광고 설정<span aria-hidden="true">›</span></button>;
}

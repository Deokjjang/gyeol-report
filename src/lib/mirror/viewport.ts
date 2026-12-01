import type { Viewport } from "next";
/**
 * 인앱 폭(REDESIGN-01 5.7): viewport meta는 한 곳(이 값)에서만 낸다 — 「남이 본 나」 화면(/start · /me · /@아이디 · 정식 공개 뒤 "/").
 * 글자 크기 자동 키우기는 화면 쪽(.root { text-size-adjust: 100% })이 막는다. 책 화면은 지금 그대로(Next 기본 viewport).
 */
export const MIRROR_VIEWPORT: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
export const DEFAULT_VIEWPORT: Viewport = { width: "device-width", initialScale: 1 };

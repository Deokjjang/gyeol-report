"use client";
/** 「남이 본 나」 입구("/" — 정식 공개 · "/start" — 숨은 공개, 관문이 열려 있을 때만 그려진다). 화면 본체 · 스타일 · three는 그릴 때만 따로 받아 온다 — 책 · 결제 화면 번들에는 들어가지 않는다. */
import dynamic from "next/dynamic";

const black = () => <div style={{ position: "fixed", inset: 0, zIndex: 50, background: "#000" }} />;
const MirrorApp = dynamic(() => import("./MirrorApp"), { ssr: false, loading: black });
/** 주인 화면 인앱 관문(21.4): ?h= 넘김 토큰이면 넘김 주소로 — 아니면 화면 본체(R9: 인앱도 본체, 로그인 때 관문). */
const OwnerGate = dynamic(() => import("./BrowserGate"), { ssr: false, loading: black });
/** appPath: 이 서비스의 시작 주소("/" 정식 공개 · "/start" 숨은 공개). 로그인 뒤 돌아올 곳 · 주소 정리에 쓴다. */
/** guestFirst(R9 24.1): 인앱에서도 화면 본체(예시 기록 · 질문)를 연다 — 로그인할 때만 MirrorApp이 관문을 띄운다. */
export function MirrorEntry({ appPath = "/" }: { appPath?: "/" | "/start" }) { return <OwnerGate next={appPath} guestFirst><MirrorApp appPath={appPath} /></OwnerGate>; }

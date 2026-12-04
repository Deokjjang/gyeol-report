"use client";
/** 새 내 계정(/me) 입구: 브라우저에서만 그린다(로그인 상태 · 서재 묶음). three는 쓰지 않는다. 인앱이면 기본 브라우저로 넘기는 관문(21.4)을 먼저 지난다. */
import dynamic from "next/dynamic";

const black = () => <div style={{ position: "fixed", inset: 0, zIndex: 50, background: "#000" }} />;
const MeApp = dynamic(() => import("./MeApp"), { ssr: false, loading: black });
const OwnerGate = dynamic(() => import("../BrowserGate"), { ssr: false, loading: black });
export function MeEntry(props: { appPath: "/" | "/start"; ticketShop: boolean }) { return <OwnerGate next="/me"><MeApp {...props} /></OwnerGate>; }

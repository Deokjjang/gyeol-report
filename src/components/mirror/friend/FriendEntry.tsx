"use client";
/** 친구 링크(/@아이디) 입구. 화면 본체는 그릴 때만 따로 받아 온다(책 · 결제 번들에 들어가지 않는다). */
import dynamic from "next/dynamic";
import type { LandingData } from "../../../lib/mirror/landing";

const FriendApp = dynamic(() => import("./FriendApp"), { ssr: false, loading: () => <div style={{ position: "fixed", inset: 0, background: "#000" }} /> });
export function FriendEntry(props: { data: LandingData; appPath: "/mind"; test?: 1 | 2 | 3 | null }) { return <FriendApp {...props} />; }

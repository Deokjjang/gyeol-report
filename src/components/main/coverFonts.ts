/**
 * 표지 글꼴(MAIN-01 §11 · MAIN-05 — next/font로 자체 제공, 라틴만): Archivo Black(ANSWER ME! 글자 · /mind 소개 제목 · 공유 카드 스티커) · Anton(「2027」 깃발 글자) ·
 * VT323(④ TV 화면 구석 「CH 04」 — 셰이더 글자 그림, 첫 화면 아래라 미리 받지 않는다 · MAIN-05.1).
 * 표지(LivingCover)와 /mind 화면이 같은 글꼴 파일을 쓰도록 한곳에서 부른다(next/font 호출은 모듈 맨 위 상수여야 한다).
 */
import { Anton, Archivo_Black, VT323 } from "next/font/google";

export const archivo = Archivo_Black({ weight: "400", subsets: ["latin"], display: "swap" });
export const anton = Anton({ weight: "400", subsets: ["latin"], display: "swap" });
export const vt323 = VT323({ weight: "400", subsets: ["latin"], display: "swap", preload: false });

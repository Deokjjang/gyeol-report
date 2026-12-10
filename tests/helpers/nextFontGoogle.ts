/**
 * 시험용 next/font/google 대역(vitest.config.ts alias). next/font는 Next 컴파일러가 바꿔 넣는 모듈이라 node_modules의 index.js가 비어 있다.
 * 부를 때 준 글꼴 이름으로 className · style.fontFamily만 돌려준다(글꼴 파일은 받지 않는다 — 네트워크 0).
 */
type FontOptions = { weight?: string | string[]; subsets?: string[]; display?: string; variable?: string };
const make = (family: string) => (o: FontOptions = {}) => ({ className: `font-${family.toLowerCase().replace(/\s+/g, "-")}`, style: { fontFamily: `'${family}', '${family} Fallback'` }, variable: o.variable ?? "" });
export const Anton = make("Anton");
export const Archivo_Black = make("Archivo Black");
export const Geist = make("Geist");
export const Geist_Mono = make("Geist Mono");

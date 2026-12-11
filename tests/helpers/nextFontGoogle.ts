/**
 * 시험용 next/font/google. 빌드(SWC)가 글꼴 호출을 바꿔 주지 않는 vitest에서는 그 모듈이 빈 객체라
 * 표지(LivingCover)를 import하는 화면 시험이 「is not a function」으로 멈춘다. 이름만 같은 가짜를 돌려준다.
 */
type FontOptions = { variable?: string };
const font = (family: string) => (options: FontOptions = {}) => ({ className: `font-${family}`, style: { fontFamily: family }, variable: options.variable ?? "" });

export const Anton = font("Anton");
export const Archivo_Black = font("Archivo Black");
export const Geist = font("Geist");
export const Geist_Mono = font("Geist Mono");
export const VT323 = font("VT323");

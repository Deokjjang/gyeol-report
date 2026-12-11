/**
 * ① ANSWER ME!(기자) — 운영 표지 그대로(MAIN-01 §9 · §11). MAIN-05에서 모듈로 옮기기만 했다: 셰이더 · 시간 · 깜빡임 · 글리치 순서 · 텍스처 칸이 예전 LivingCover와 같다
 * (전후 캡처 비교 — 시계를 멈춘 같은 장면이 같은 픽셀).
 */
import { ANSWERME_FS } from "../coverShaders";
import { fit, program, quad, reupload, samplers, texture, uniforms, WIN_POSTER, type CoverDef, type Uniforms } from "./gl";

type S = { U: Uniforms; tx: WebGLTexture | null; blinkAt: number; blinkStart: number };
const unit = 4; // 글자 그림 칸 = 그림 4장 뒤

const def: CoverDef<S> = {
  files: ["cover.webp", "eyes.png", "maps.png", "paper.webp"],
  setup(g, imgs, txt) {
    const pr = program(g, ANSWERME_FS); g.useProgram(pr); quad(g, pr);
    imgs.forEach((im, i) => texture(g, i, im));
    const tx = texture(g, unit, txt);
    const U = uniforms(g, pr, ["uImg", "uEye", "uMap", "uPaper", "uTxt", "uRes", "uPar", "uFit", "uT", "uBlink", "uDrop", "uGlitch", "uBoil"]);
    samplers(g, U, ["uImg", "uEye", "uMap", "uPaper", "uTxt"]);
    const now = performance.now();
    return { U, tx, blinkAt: now + 1500, blinkStart: -1 };
  },
  text(g, s, txt) { reupload(g, unit, s.tx, txt); },
  resize(g, s, w, h) { g.viewport(0, 0, w, h); fit(g, s.U.uFit, WIN_POSTER, w, h); },
  frame(g, s, f) {
    const U = s.U;
    g.uniform2f(U.uRes, f.w, f.h); g.uniform2f(U.uPar, f.cx, f.cy); g.uniform1f(U.uT, f.t);
    g.uniform1f(U.uDrop, f.drop); g.uniform1f(U.uGlitch, f.glitch);
    g.uniform1f(U.uBlink, blink(s, f.now)); g.uniform1f(U.uBoil, Math.floor(f.t * 8));
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  },
};
/** 눈 깜빡임: 2.6~5초마다 0.225초(감기 75ms · 감은 채 40ms · 뜨기 110ms). */
function blink(s: S, now: number) {
  if (s.blinkStart < 0 && now > s.blinkAt) s.blinkStart = now;
  if (s.blinkStart < 0) return 0;
  const e = now - s.blinkStart; const c = e < 75 ? e / 75 : e < 115 ? 1 : e < 225 ? 1 - (e - 115) / 110 : 0;
  if (e >= 225) { s.blinkStart = -1; s.blinkAt = now + 2600 + Math.random() * 2400; }
  return c * c * (3 - 2 * c);
}
export default def;

/**
 * 2027 신년운 — 운영 표지 그대로(MAIN-02 1). 모듈로 옮기기만 했다: 118BPM 박자 · 글리치 · 그림 창(세로를 줄일 때 0.4만큼 내림) · 빈 글자 그림(「2027」은 HTML)이 예전과 같다.
 */
import { Y2027_FS } from "../coverShaders";
import { fit, program, quad, samplers, texture, uniforms, type CoverDef, type Uniforms } from "./gl";

type S = { U: Uniforms };
const WIN = [0.02, 0.127, 0.96, 0.848] as const;
const BPS = 118 / 60;

const def: CoverDef<S> = {
  files: ["cover.webp", "maps.png"],
  setup(g, imgs, txt) {
    const pr = program(g, Y2027_FS); g.useProgram(pr); quad(g, pr);
    imgs.forEach((im, i) => texture(g, i, im));
    texture(g, imgs.length, txt); // 비어 있는 글자 그림(시안과 같음)
    const U = uniforms(g, pr, ["uImg", "uMap", "uTxt", "uRes", "uPar", "uFit", "uT", "uBeat", "uDrop", "uGlitch"]);
    samplers(g, U, ["uImg", "uMap", "uTxt"]);
    return { U };
  },
  resize(g, s, w, h) { g.viewport(0, 0, w, h); fit(g, s.U.uFit, WIN, w, h, 0.4); },
  frame(g, s, f) {
    const U = s.U;
    g.uniform2f(U.uRes, f.w, f.h); g.uniform2f(U.uPar, f.cx, f.cy); g.uniform1f(U.uT, f.t);
    g.uniform1f(U.uDrop, f.drop); g.uniform1f(U.uGlitch, f.glitch);
    g.uniform1f(U.uBeat, Math.pow(1 - ((f.t * BPS) % 1), 3));
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  },
};
export default def;

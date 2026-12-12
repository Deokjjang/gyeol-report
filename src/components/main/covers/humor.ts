/**
 * ③ 내 유머 방식은? — 모나리자 · 원래 사진(MAIN-05.1 [1]: 실크스크린 · 평평한 색면을 버리고 사진 색과 전시실 그대로).
 *  - 효과는 질감만: 고운 필름 입자(약하게, 12fps) · 아주 옅은 포스터 종이 결 · 6~8초마다 대각선 반사광 한 번(조명이 유리를 스치듯) · 따뜻한 가장자리 비네트.
 *  - 움직임: 같은 구도 두 장을 통째로 바꿔 끼우기만(그림을 휘는 움직임 없음). 기본 = 윙크 판(정지 그림 · 움직임 줄이기도 이 판),
 *    약 3초마다 귀에 댄 판으로 0.9초 → 기본(바뀔 때 0.07초 겹침). 누르면 바로 귀에 댄 판.
 *  - 「ANSWER」 · 「ME!」 = 보라(.58, .4, 1 = #9466FF) — 물결 · 망점은 시리즈 그대로, 그림자는 글자에만 짙은 남색으로 살짝(390 폭에서 2~3px) 어긋나게.
 *  - 정지 그림(static.*)은 이 셰이더의 첫 장면(셰이더 시간 0 · 윙크 판 · 입자 · 반사광 없음)을 그대로 찍은 것이다 — 셰이더 시간은 처음 그린 때부터 세어
 *    살아난 첫 장면이 정지 그림과 같다.
 */
import { COMMON, fit, program, quad, reupload, samplers, texture, uniforms, WIN_POSTER, type CoverDef, type Uniforms } from "./gl";

/** 박자(초): 윙크 판 그대로 · 겹침 · 귀에 댄 판. */
export const HOLD = 3.0, CROSS = 0.07, EAR = 0.9;
export const CYCLE = HOLD + CROSS + EAR + CROSS;
/** 반사광: 처음(ms) · 간격(6~8초) · 한 번 지나가는 시간(ms). */
export const SHEEN_FIRST = 4200, SHEEN_GAP: readonly [number, number] = [6000, 8000], SHEEN_MS = 1100;
/** 시간 k(박자 안 초)의 판: 0 = 윙크(기본) · 1 = 귀에 댄 판. */
export function poseAt(k: number): number {
  return k < HOLD ? 0 : k < HOLD + CROSS ? (k - HOLD) / CROSS : k < HOLD + CROSS + EAR ? 1 : Math.max(0, 1 - (k - HOLD - CROSS - EAR) / CROSS);
}

export const HUMOR_FS = `precision highp float;
uniform sampler2D uImg,uImgB,uTxt;uniform vec2 uRes,uPar;uniform vec4 uFit;uniform float uT,uPose,uDrop,uGlitch,uSheen,uGrain;
${COMMON}
const vec3 NAVY=vec3(.075,.09,.22),VIO=vec3(.58,.4,1.);
vec3 im(vec2 Q){return mix(texture2D(uImg,Q/S).rgb,texture2D(uImgB,Q/S).rgb,uPose);}
void main(){
  vec2 v=vec2(gl_FragCoord.x/uRes.x,1.-gl_FragCoord.y/uRes.y);float t=uT;
  float sl=floor(v.y*28.),fr=floor(t*24.);
  vec2 u=uFit.zw+(v+vec2((h(vec2(sl,fr))-.5)*.05*uGlitch*step(.55,h(vec2(sl*3.1,fr))),0.))*uFit.xy;
  u=vec2(.5)+(u-vec2(.5))/(1.+uDrop*.03);
  vec2 P0=u*S,Pt=P0-uPar*vec2(2.,1.5),PF=P0-uPar*vec2(5.,3.5);
  vec3 col=im(P0);
  float pap=vn(P0*.31)*.55+vn(P0*1.17+5.)*.45,fib=vn(vec2(P0.x*.9,P0.y*.045)+3.)*.6+vn(vec2(P0.x*.05,P0.y*.8)+9.)*.4;
  col*=1.+(pap-.5)*.032+(fib-.5)*.018;
  vec2 dv=(v-.5)*vec2(1.,.86);float vg=smoothstep(.3,.78,length(dv));
  col=mix(col,col*vec3(.8,.66,.52),vg*.62);
  vec2 w=vec2(sin(Pt.y*.016+t*1.4)*(6.+uDrop*16.),sin(Pt.x*.011+t*1.1)*(9.+uDrop*16.));
  vec2 wF=vec2(sin(PF.y*.02+t*1.7)*(5.+uDrop*14.),sin(PF.x*.013+t*1.3)*(6.+uDrop*12.));
  float ta=texture2D(uTxt,(Pt+w)/S).r,tm=texture2D(uTxt,(PF+wF)/S).g;
  float sa=texture2D(uTxt,(Pt+w-vec2(7.,9.))/S).r,sm=texture2D(uTxt,(PF+wF-vec2(7.,9.))/S).g;
  col=mix(col,NAVY,max(sa,sm)*.92);
  float dots=.84+.16*smoothstep(.36,.3,length(fract(gl_FragCoord.xy/(uRes.x/90.))-.5));
  col=mix(col,VIO*dots,max(ta,tm));
  if(uSheen>0.&&uSheen<1.){
    float d=(v.x*.62+v.y)/1.62,c=mix(-.28,1.28,uSheen),env=sin(3.14159*uSheen);
    float b=exp(-pow((d-c)/.06,2.))*.2+exp(-pow((d-c+.04)/.011,2.))*.16;
    col+=(vec3(1.,.97,.9)-col)*b*env;
  }
  float L=dot(col,vec3(.3,.59,.11));
  col+=(h(gl_FragCoord.xy*.73+floor(t*12.)*vec2(37.,17.))-.5)*.05*uGrain*(.45+.55*(1.-abs(L-.5)*2.));
  col+=uDrop*vec3(.1,.07,.16);
  gl_FragColor=vec4(col,1.);
}`;

/**
 * t0 = 박자 기준(누르면 옮긴다) · start = 처음 그린 장면의 시각(셰이더 시간 0 — 첫 장면이 정지 그림과 같게) · sheenAt = 다음 반사광(ms).
 * 셋 다 첫 장면에서 정한다: 느린 기기에서는 첫 장면의 시각(rAF)이 준비한 때보다 앞설 수 있어, 준비한 때로 정하면 첫 장면이 귀에 댄 판이 된다.
 */
type S = { U: Uniforms; tx: WebGLTexture | null; t0: number; start: number; sheenAt: number };
const TXT = 2;

const def: CoverDef<S> = {
  // 칸: 0 윙크 · 1 귀에 댄 판 · 2 글자.
  files: ["wink.webp", "ear.webp"],
  setup(g, imgs, txt) {
    const pr = program(g, HUMOR_FS); g.useProgram(pr); quad(g, pr);
    imgs.forEach((im, i) => texture(g, i, im));
    const tx = texture(g, TXT, txt);
    const U = uniforms(g, pr, ["uImg", "uImgB", "uTxt", "uRes", "uPar", "uFit", "uT", "uPose", "uDrop", "uGlitch", "uSheen", "uGrain"]);
    samplers(g, U, ["uImg", "uImgB", "uTxt"]);
    g.uniform1f(U.uGrain, 1);
    return { U, tx, t0: -1, start: -1, sheenAt: 0 };
  },
  text(g, s, txt) { reupload(g, TXT, s.tx, txt); },
  resize(g, s, w, h) { g.viewport(0, 0, w, h); fit(g, s.U.uFit, WIN_POSTER, w, h); },
  hit(s, now) { s.t0 = now / 1000 - HOLD; },
  frame(g, s, f) {
    if (s.start < 0) { s.start = f.t; if (s.t0 < 0) s.t0 = f.t; s.sheenAt = f.now + SHEEN_FIRST; }
    const U = s.U, k = Math.max(0, f.t - s.t0) % CYCLE;
    // 반사광: 정해진 때부터 SHEEN_MS 동안 0 → 1, 끝나면 다음 때(6~8초 뒤)를 정한다. 화면 밖에서 멈췄다 돌아오면 밀린 한 번은 건너뛴다.
    let sheen = -1;
    if (f.now >= s.sheenAt) {
      const p = (f.now - s.sheenAt) / SHEEN_MS;
      if (p < 1) sheen = p; else s.sheenAt = f.now + SHEEN_GAP[0] + Math.random() * (SHEEN_GAP[1] - SHEEN_GAP[0]);
    }
    g.uniform2f(U.uRes, f.w, f.h); g.uniform2f(U.uPar, f.cx, f.cy); g.uniform1f(U.uT, f.t - s.start);
    g.uniform1f(U.uPose, poseAt(k)); g.uniform1f(U.uDrop, f.drop); g.uniform1f(U.uGlitch, f.glitch); g.uniform1f(U.uSheen, sheen);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  },
};
export default def;

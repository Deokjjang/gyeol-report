/**
 * ③ 내 유머 방식은? — 모나리자 · 실크스크린(MAIN-05 2 · 시안 covers-v2 FS2의 구도 · 글자 · 오린 종이 테두리 + 그림자를 두고, 토너를 실크스크린으로 바꿨다).
 *  - 질감: 따뜻한 미색 종이 · 명암을 평평한 잉크 4단계(종이 · 연분홍 · 라일락 · 검정)로 · 단계 경계는 1~2px만 부드럽게 · 점 · 알갱이 잡음 없음 ·
 *    검정 판만 어긋남(약 3px) + 약한 잉크 결(스퀴지 줄 · 드문 작은 빈 구멍) · 헤드셋과 렌즈(README 렌즈 타원)는 라일락 평평한 잉크 + 그림자 · 테만 검정 ·
 *    배경 = 평평한 옅은 색면(BG_PLATE = true면 옅은 전시실 판 — 덕짱이 고를 수 있게 둘 다 그릴 수 있다).
 *  - 움직임: 같은 구도 두 장을 통째로 바꿔 끼우기만(그림을 휘는 움직임 없음). 기본 = 윙크 · 이어컵 든 판(정지 그림 · 움직임 줄이기도 이 판),
 *    약 3초마다 귀에 댄 · 두 눈 뜬 판으로 0.9초 → 기본(바뀔 때 0.07초 겹침). 누르면 바로 귀에 댄 판.
 *  - 「ANSWER」 · 「ME!」 = 보라(.58, .4, 1) — 물결 · 망점 · 그림자는 시리즈 그대로.
 */
import { COMMON, fit, program, quad, reupload, samplers, texture, uniforms, WIN_POSTER, type CoverDef, type Uniforms } from "./gl";

/** 배경: false = 평평한 옅은 색면(기본) · true = 옅은 전시실 판(bg.webp를 더 받는다). */
export const BG_PLATE = false;
/** 박자(초): 윙크 판 그대로 · 겹침 · 귀에 댄 판. */
export const HOLD = 3.0, CROSS = 0.07, EAR = 0.9;
export const CYCLE = HOLD + CROSS + EAR + CROSS;
/** 시간 k(박자 안 초)의 판: 0 = 윙크(기본) · 1 = 귀에 댄 판. */
export function poseAt(k: number): number {
  return k < HOLD ? 0 : k < HOLD + CROSS ? (k - HOLD) / CROSS : k < HOLD + CROSS + EAR ? 1 : Math.max(0, 1 - (k - HOLD - CROSS - EAR) / CROSS);
}

export const HUMOR_FS = `#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform sampler2D uImg,uMap,uImgB,uMapB,uBg,uTxt;uniform vec2 uRes,uPar;uniform vec4 uFit;uniform float uT,uPose,uDrop,uGlitch,uBgPlate;
${COMMON}
const vec3 PAPER=vec3(.962,.94,.893),PINK=vec3(.972,.776,.8),LIL=vec3(.72,.62,.96),INK=vec3(.105,.095,.125);
vec4 mp(vec2 Q){return mix(texture2D(uMap,Q/S),texture2D(uMapB,Q/S),uPose);}
vec3 im(vec2 Q){return mix(texture2D(uImg,Q/S).rgb,texture2D(uImgB,Q/S).rgb,uPose);}
float lum(vec2 Q,float r){vec3 c=im(Q)*.36+(im(Q+vec2(r,.5*r))+im(Q+vec2(-.5*r,r))+im(Q+vec2(-r,-.5*r))+im(Q+vec2(.5*r,-r)))*.16;return dot(c,vec3(.3,.59,.11));}
float up(float L,float t,float w){return smoothstep(t-w,t+w,L);}
float lensD(vec2 Q){return min(length((Q-vec2(355.,637.))/vec2(64.,32.)),length((Q-vec2(520.,628.))/vec2(68.,35.)));}
float lens(vec2 Q){float d=lensD(Q),w=max(fwidth(d),.002);return 1.-smoothstep(1.-w,1.+w,d);}
float rim(vec2 Q,float sp){float d=lensD(Q),w=max(fwidth(d),.002),r=sp*1.5/34.;return 1.-smoothstep(r-w,r+w,abs(d-1.+r));}
void main(){
  vec2 v=vec2(gl_FragCoord.x/uRes.x,1.-gl_FragCoord.y/uRes.y);float t=uT;
  float sl=floor(v.y*28.),fr=floor(t*24.);
  vec2 u=uFit.zw+(v+vec2((h(vec2(sl,fr))-.5)*.05*uGlitch*step(.55,h(vec2(sl*3.1,fr))),0.))*uFit.xy;
  u=vec2(.5)+(u-vec2(.5))/(1.+uDrop*.03);
  vec2 P0=u*S,Pf=P0-uPar*vec2(8.,6.),Pb=P0+uPar*vec2(4.,3.),Pt=P0-uPar*vec2(2.,1.5),PF=P0-uPar*vec2(13.,9.);
  float spx=S.x*uFit.x/uRes.x;
  vec3 col=PAPER*(.988+.012*vn(P0*.0035));
  float inP=step(38.,P0.x)*step(P0.x,986.)*step(58.,P0.y)*step(P0.y,1478.);
  vec3 F0=vec3(.925,.885,.935),F1=mix(F0,LIL,.32),field=F0;
  if(uBgPlate>.5){vec2 c=vec2(512.,768.),Qb=c+rot(Pb-c,.013)+vec2(7.,-5.);float Lb=dot(texture2D(uBg,Qb/S).rgb,vec3(.3,.59,.11));field=mix(F1,F0,up(Lb,.52,max(fwidth(Lb),.004)));}
  col=mix(col,field,inP);
  vec2 w=vec2(sin(Pt.y*.016+t*1.4)*(6.+uDrop*16.),sin(Pt.x*.011+t*1.1)*(9.+uDrop*16.));
  float tb=texture2D(uTxt,(Pt+w)/S).r,tbs=texture2D(uTxt,(Pt+w+vec2(-10.,12.))/S).r;
  vec3 vio=vec3(.58,.4,1.);
  col=mix(col,col*.25,tbs*.7);
  col=mix(col,vio*(.84+.16*smoothstep(.36,.3,length(fract(gl_FragCoord.xy/(uRes.x/90.))-.5))),tb);
  vec2 Q=Pf;vec4 m=mp(Q);
  float sh=0.;for(int k=0;k<6;k++){float a=float(k)*1.0472;sh+=mp(Q-vec2(10.,14.)-vec2(cos(a),sin(a))*7.).g;}sh/=6.;
  col*=1.-.4*sh*(1.-m.g);
  col=mix(col,PAPER*1.012,m.g);
  float fw=ell(Q,vec2(465.,610.),vec2(150.,215.),.4);
  float L=lum(Q,mix(1.6,2.6,fw)),wl=max(fwidth(L)*.85,.0025),Lp=lum(Q,mix(1.6,5.,fw)),wp=max(fwidth(Lp)*.85,.0025);
  vec2 th=mix(vec2(.38,.655),vec2(.315,.765),fw);
  vec3 fig=mix(LIL,PINK,up(L,th.x,wl));
  fig=mix(fig,PAPER,up(Lp,th.y,wp));
  fig=mix(fig,LIL,max(m.b,lens(Q)));
  col=mix(col,fig,m.r);
  vec2 Qk=Q+vec2(2.6,-2.)*(uRes.x/700.)*spx;
  vec4 mk=mp(Qk);float Lk=lum(Qk,2.4),wk=max(fwidth(Lk)*.85,.0025),fwk=ell(Qk,vec2(465.,610.),vec2(150.,215.),.4);
  float tk=mix(mix(mix(.2,.17,fwk),.36,mk.b),.2,lens(Qk));
  float eye=max(ell(Qk,vec2(381.,565.),vec2(46.,20.),.5),ell(Qk,vec2(544.,561.),vec2(48.,20.),.5)),mouth=ell(Qk,vec2(456.,742.),vec2(58.,16.),.5);
  tk=mix(tk,max(tk,.3),eye*(1.-lens(Qk)));tk=mix(tk,max(tk,.27),mouth);
  float K=max((1.-up(Lk,tk,wk))*mk.r,rim(Qk,spx));
  vec2 g=gl_FragCoord.xy/(uRes.x/150.),gi=floor(g),gf=fract(g)-vec2(h(gi+3.1),h(gi+7.7))*.6-.2;
  float hole=step(.988,h(gi+11.3))*(1.-smoothstep(.08,.16,length(gf)));
  float streak=vn(vec2(P0.y*.02,P0.x*.0012)+3.)*.55+vn(vec2(P0.y*.006,1.))*.45;
  K*=1.-hole*.85;
  col=mix(col,INK*(.85+.4*streak),K);
  vec2 wF=vec2(sin(PF.y*.02+t*1.7)*(5.+uDrop*14.),sin(PF.x*.013+t*1.3)*(6.+uDrop*12.));
  float tf=texture2D(uTxt,(PF+wF)/S).g,tfo=texture2D(uTxt,(PF+wF+vec2(8.,10.))/S).g;
  col=mix(col,INK,tfo*.85);col=mix(col,vio,tf);
  col+=uDrop*vec3(.1,.07,.16);
  gl_FragColor=vec4(col,1.);
}`;

type S = { U: Uniforms; tx: WebGLTexture | null; t0: number };
const TXT = 5;

const def: CoverDef<S> = {
  // 칸: 0 윙크 · 1 윙크 지도 · 2 귀에 댄 판 · 3 그 지도 · (4 전시실 판) · 5 글자.
  files: ["wink.webp", "mapB.png", "ear.webp", "mapA.png", ...(BG_PLATE ? ["bg.webp"] : [])],
  setup(g, imgs, txt) {
    if (!g.getExtension("OES_standard_derivatives")) throw new Error("derivatives");
    const pr = program(g, HUMOR_FS); g.useProgram(pr); quad(g, pr);
    imgs.forEach((im, i) => texture(g, i, im));
    const tx = texture(g, TXT, txt);
    const U = uniforms(g, pr, ["uImg", "uMap", "uImgB", "uMapB", "uBg", "uTxt", "uRes", "uPar", "uFit", "uT", "uPose", "uDrop", "uGlitch", "uBgPlate"]);
    samplers(g, U, ["uImg", "uMap", "uImgB", "uMapB", "uBg", "uTxt"]);
    g.uniform1f(U.uBgPlate, BG_PLATE ? 1 : 0);
    return { U, tx, t0: performance.now() / 1000 };
  },
  text(g, s, txt) { reupload(g, TXT, s.tx, txt); },
  resize(g, s, w, h) { g.viewport(0, 0, w, h); fit(g, s.U.uFit, WIN_POSTER, w, h); },
  hit(s, now) { s.t0 = now / 1000 - HOLD; },
  frame(g, s, f) {
    const U = s.U, k = ((f.t - s.t0) % CYCLE + CYCLE) % CYCLE;
    g.uniform2f(U.uRes, f.w, f.h); g.uniform2f(U.uPar, f.cx, f.cy); g.uniform1f(U.uT, f.t);
    g.uniform1f(U.uPose, poseAt(k)); g.uniform1f(U.uDrop, f.drop); g.uniform1f(U.uGlitch, f.glitch);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  },
};
export default def;

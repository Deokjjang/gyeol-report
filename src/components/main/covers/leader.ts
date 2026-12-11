/**
 * ② 나 리더형이야? — 하늘 남자 · 리소 3색(시안 covers-v2 FS3A · FS3B · C3 그대로).
 *  - 2패스: A = 하늘판 + 하늘 물체(이빨 장난감 · 붕어빵 다섯 · 말풍선 구름) + 남자(눈썹 · 손목 — 휘는 움직임은 이 둘만 예외) → FBO,
 *    B = 파랑 · 빨강 · 노랑 잉크로 나눠 망점 · 판 어긋남 · 알갱이. 「ANSWER」 · 「ME!」는 노랑 잉크.
 *  - 초당 12장 계단식(같은 칸이면 다시 그리지 않음) · 3.6초 박자(눈썹 두 번 · 손목 까딱 · 이빨 딱딱 통통 · 말풍선 톡) · 그 사이 붕어빵 헤엄 · 말풍선 둥실.
 *  - 누름 = 박자를 처음부터(「말해봐」 바로).
 */
import { COMMON, bump, fit, program, quad, reupload, texture, uniforms, WIN_POSTER, type CoverDef, type Uniforms } from "./gl";

const FS_A = `precision highp float;
uniform sampler2D uImg,uPlate,uMap;uniform vec2 uRes,uPar;uniform vec4 uFit;uniform float uT,uBrow,uHand,uChat,uHop,uPulse,uDrop;
${COMMON}
vec4 obj(vec2 L,vec4 bb){vec2 q=(L-bb.xy)/bb.zw;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return vec4(0.);return vec4(texture2D(uImg,L/S).rgb,texture2D(uMap,L/S).g);}
vec4 fish(vec2 Po,vec4 bb,float ph){
  vec2 gt=vec2(862.+sin(uT*.6)*9.,728.)+vec2(0.,sin(uT*2.2+ph)*5.);
  vec2 L=(Po-gt)/.85+vec2(856.5,541.);
  L.y+=sin(uT*9.+ph*2.)*4.*smoothstep(bb.x+bb.z*.5,bb.x+bb.z,L.x);
  return obj(L,bb);
}
void main(){
  vec2 v=vec2(gl_FragCoord.x/uRes.x,1.-gl_FragCoord.y/uRes.y);
  vec2 u=uFit.zw+v*uFit.xy;u=vec2(.5)+(u-vec2(.5))/(1.+uDrop*.03);
  vec2 P=u*S,Pp=P+uPar*vec2(4.,3.),Po=P-uPar*vec2(6.,4.),Ph=P-uPar*vec2(9.,7.);
  float inP=step(46.,P.x)*step(P.x,978.)*step(72.,P.y)*step(P.y,1468.);
  vec3 col=texture2D(uPlate,Pp/S).rgb;float fg=0.;vec4 o;
  o=obj((Po-vec2(872.,500.+sin(uT*1.3)*6.))/(.74*(1.+.06*uPulse))+vec2(835.,189.5),vec4(665.,53.,340.,273.));col=mix(col,o.rgb,o.a);fg=max(fg,o.a);
  o=fish(Po,vec4(706.,574.,152.,82.),0.);col=mix(col,o.rgb,o.a);fg=max(fg,o.a);
  o=fish(Po,vec4(745.,451.,104.,74.),1.7);col=mix(col,o.rgb,o.a);fg=max(fg,o.a);
  o=fish(Po,vec4(826.,510.,85.,45.),3.1);col=mix(col,o.rgb,o.a);fg=max(fg,o.a);
  o=fish(Po,vec4(881.,426.,80.,54.),4.4);col=mix(col,o.rgb,o.a);fg=max(fg,o.a);
  o=fish(Po,vec4(924.,485.,83.,46.),5.6);col=mix(col,o.rgb,o.a);fg=max(fg,o.a);
  vec2 L=(Po-vec2(150.,520.-uHop))/.92+vec2(158.,249.);vec2 hg=vec2(92.,236.);
  L=hg+rot(L-hg,-uChat*.17*(1.-smoothstep(224.,240.,L.y)));
  o=obj(L,vec4(58.,155.,200.,188.));col=mix(col,o.rgb,o.a);fg=max(fg,o.a);
  vec2 Q=(Ph-vec2(512.,1536.))/.94+vec2(512.,1536.);
  Q.y+=uBrow*(9.*ell(Q,vec2(412.,486.),vec2(74.,32.),.9)+6.*ell(Q,vec2(582.,490.),vec2(74.,30.),.9));
  vec2 pv=vec2(255.,1165.);Q=pv+rot(Q-pv,-uHand*.11*ell(Q,vec2(200.,990.),vec2(180.,185.),.5)*(1.-smoothstep(1150.,1185.,Q.y)));
  float a=texture2D(uMap,Q/S).r;col=mix(col,texture2D(uImg,Q/S).rgb,a);fg=max(fg,a);
  float Lc=dot(col,vec3(.3,.59,.11));col=clamp(mix(vec3(Lc),col,1.28),0.,1.);
  col=mix(vec3(.955,.93,.86),col,inP);
  gl_FragColor=vec4(col,fg*inP);
}`;

const FS_B = `precision highp float;
uniform sampler2D uComp,uTxt;uniform vec2 uRes,uPar;uniform vec4 uFit;uniform float uT,uBoil,uDrop;uniform mat3 uMinv;
${COMMON}
const vec3 PA=vec3(.955,.93,.86),TB=vec3(.05,.5054,.8721),TR=vec3(.9895,.3376,.4372),TY=vec3(1.,.9785,.05);
vec3 kOf(vec3 c){return clamp(uMinv*log(max(c,vec3(.02))/PA),0.,1.25);}
float scr(float k,float ang,float sd){
  vec2 g=rot(gl_FragCoord.xy,ang)/(uRes.x/172.);float d=length(fract(g)-.5)*1.4142;
  d+=(h(floor(gl_FragCoord.xy/1.3)+sd)-.5)*.2;
  k*=.84+.16*vn(gl_FragCoord.xy*.011+sd*3.1);
  return smoothstep(d-.07,d+.07,sqrt(k)*1.03);
}
void main(){
  vec2 tc=gl_FragCoord.xy/uRes,px=1./uRes;float sc=uRes.x/700.;
  vec2 j=(vec2(h(vec2(uBoil,1.)),h(vec2(uBoil,2.)))-.5)*1.2*sc;
  vec4 c0=texture2D(uComp,tc);
  float kb=kOf(texture2D(uComp,tc+j*px).rgb).x,kr=kOf(texture2D(uComp,tc+(vec2(2.4,-1.8)*sc-j)*px).rgb).y,ky=kOf(texture2D(uComp,tc+vec2(-2.,2.2)*sc*px).rgb).z;
  vec2 v=vec2(tc.x,1.-tc.y);vec2 u=uFit.zw+v*uFit.xy;u=vec2(.5)+(u-vec2(.5))/(1.+uDrop*.03);float t=uT;
  vec2 Pt=u*S-uPar*vec2(2.,1.5),PF=u*S-uPar*vec2(13.,9.);
  vec2 w=vec2(sin(Pt.y*.016+t*1.4)*(6.+uDrop*16.),sin(Pt.x*.011+t*1.1)*(9.+uDrop*16.));
  float tb=texture2D(uTxt,(Pt+w)/S).r,tbs=texture2D(uTxt,(Pt+w+vec2(-10.,12.))/S).r;
  vec2 wF=vec2(sin(PF.y*.02+t*1.7)*(5.+uDrop*14.),sin(PF.x*.013+t*1.3)*(6.+uDrop*12.));
  float tf=texture2D(uTxt,(PF+wF)/S).g,tfo=texture2D(uTxt,(PF+wF+vec2(8.,10.))/S).g;
  float bk=1.-c0.a,A=tb*bk,As=tbs*bk*(1.-tb);
  kb=max(kb*(1.-A),As*.95);kr=max(kr*(1.-A),As*.55);ky=max(ky*(1.-A),A);
  float Fs=tfo*(1.-tf);
  kb=max(kb*(1.-tf),Fs);kr=max(kr*(1.-tf),Fs*.6);ky=max(ky*(1.-tf),tf);
  float sd=uBoil*1.7;
  float iB=scr(kb,.26,sd),iR=scr(kr,1.31,sd+5.),iY=scr(ky,0.,sd+9.);
  vec3 col=PA*(.965+.035*vn(gl_FragCoord.xy*vec2(.02,.5)))*(.99+.01*h(floor(gl_FragCoord.xy/2.)));
  col*=mix(vec3(1.),TB,iB)*mix(vec3(1.),TR,iR)*mix(vec3(1.),TY,iY);
  col+=(h(gl_FragCoord.xy+uBoil*vec2(13.,7.))-.5)*.04;
  gl_FragColor=vec4(col,1.);
}`;

type S = { pa: WebGLProgram; pb: WebGLProgram; UA: Uniforms; UB: Uniforms; comp: WebGLTexture | null; fb: WebGLFramebuffer | null; tx: WebGLTexture | null; t0: number; step: number };
const TXT = 3, COMP = 4;

const def: CoverDef<S> = {
  files: ["cover.webp", "plate.webp", "map.png"],
  setup(g, imgs, txt) {
    const pa = program(g, FS_A), pb = program(g, FS_B);
    g.useProgram(pa); quad(g, pa);
    imgs.forEach((im, i) => texture(g, i, im)); const tx = texture(g, TXT, txt);
    const comp = texture(g, COMP, null), fb = g.createFramebuffer();
    const UA = uniforms(g, pa, ["uImg", "uPlate", "uMap", "uRes", "uPar", "uFit", "uT", "uBrow", "uHand", "uChat", "uHop", "uPulse", "uDrop"]);
    g.uniform1i(UA.uImg, 0); g.uniform1i(UA.uPlate, 1); g.uniform1i(UA.uMap, 2);
    g.useProgram(pb); const UB = uniforms(g, pb, ["uComp", "uTxt", "uRes", "uPar", "uFit", "uT", "uBoil", "uDrop", "uMinv"]);
    g.uniform1i(UB.uComp, COMP); g.uniform1i(UB.uTxt, TXT);
    // 잉크 세 색 → 농도 되돌리기(시안 값 그대로).
    g.uniformMatrix3fv(UB.uMinv, false, new Float32Array([-0.33455, 0.21114, -0.04303, 0.00326, -0.92817, 0.25619, -0.00002, 0.00674, -0.33567]));
    return { pa, pb, UA, UB, comp, fb, tx, t0: performance.now() / 1000 - 2.6, step: -1 };
  },
  text(g, s, txt) { reupload(g, TXT, s.tx, txt); s.step = -1; },
  resize(g, s, w, h) {
    g.activeTexture(g.TEXTURE0 + COMP); g.bindTexture(g.TEXTURE_2D, s.comp); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    g.bindFramebuffer(g.FRAMEBUFFER, s.fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, s.comp, 0); g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.useProgram(s.pa); fit(g, s.UA.uFit, WIN_POSTER, w, h); g.useProgram(s.pb); fit(g, s.UB.uFit, WIN_POSTER, w, h); s.step = -1;
  },
  hit(s, now) { s.t0 = now / 1000; s.step = -1; },
  frame(g, s, f) {
    const step = Math.floor(f.t * 12); if (step === s.step && f.dt) return; s.step = step;
    const T = step / 12, k = (T - s.t0) % 3.6;
    const brow = bump(k, 0, 0.34) + bump(k, 0.42, 0.34), hand = bump(k, 0.05, 0.3) + bump(k, 0.48, 0.3);
    const ch = k < 1.3 ? Math.abs(Math.sin(k * 25)) * (1 - k / 1.3) : 0, hop = k < 1.3 ? Math.abs(Math.sin(k * 12.5)) * 12 * (1 - k / 1.3) : 0;
    const cx = Math.round(f.cx * 6) / 6, cy = Math.round(f.cy * 6) / 6;
    g.viewport(0, 0, f.w, f.h);
    g.bindFramebuffer(g.FRAMEBUFFER, s.fb); g.useProgram(s.pa);
    const A = s.UA; g.uniform2f(A.uRes, f.w, f.h); g.uniform2f(A.uPar, cx, cy); g.uniform1f(A.uT, T);
    g.uniform1f(A.uBrow, brow); g.uniform1f(A.uHand, hand); g.uniform1f(A.uChat, ch); g.uniform1f(A.uHop, hop); g.uniform1f(A.uPulse, bump(k, 0.9, 0.45)); g.uniform1f(A.uDrop, f.drop);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(s.pb);
    const B = s.UB; g.uniform2f(B.uRes, f.w, f.h); g.uniform2f(B.uPar, cx, cy); g.uniform1f(B.uT, T); g.uniform1f(B.uBoil, step % 97); g.uniform1f(B.uDrop, f.drop);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  },
};
export default def;

/**
 * ④ 나만 아는 나 — 고양이 · 심야 브라운관(시안 covers-v2 FS4 + ④ 블록 그대로): 휜 유리 · RGB 격자 · 주사선 · 번짐(전구 빛) · 천천히 내려가는 밝은 띠 ·
 * 가끔 화면 찢김 · 전구 반짝. 눈 깜빡임은 눈 감은 판을 통째로 0.15초(4.5~8초마다 — 휘는 움직임 없음). 누르면 지지직(정전기 · 찢김 · 살짝 커짐) + 「CH 04」 깜빡(HTML).
 * 화면 글자(「CH 04」 · 「JUST ME」 · 커서)는 HTML(VT323)이다. 테이프 라벨은 없다.
 */
import { COMMON, program, quad, samplers, texture, uniforms, type CoverDef, type Uniforms } from "./gl";

const FS = `precision highp float;
uniform sampler2D uImg,uMap,uShut;uniform vec2 uRes;uniform float uT,uBlink,uGlitch,uStatic,uPop;
${COMMON}
vec3 px(vec2 s){vec3 c=mix(texture2D(uImg,s/S).rgb,texture2D(uShut,s/S).rgb,uBlink);vec4 m=texture2D(uMap,s/S);return c+vec3(1.,.82,.5)*m.g*(.32*sin(uT*2.1+m.b*6.283)+.12*sin(uT*6.3+m.b*19.)+.08);}
void main(){
  vec2 v=vec2(gl_FragCoord.x/uRes.x,1.-gl_FragCoord.y/uRes.y);float ar=uRes.x/uRes.y;
  vec2 c=(v-.5)*vec2(ar,1.);float r2=dot(c,c);
  vec2 vd=c*(1.+.1*r2+.05*r2*r2)/vec2(ar,1.)*.955+.5;
  vec2 q=abs(vd-.5)*2.;float scr=1.-smoothstep(.985,1.004,pow(pow(q.x,8.)+pow(q.y,8.),.125));
  float band=floor(vd.y*46.),fr=floor(uT*18.);
  vd.x+=((h(vec2(band,fr))-.5)*.05*step(.62,h(vec2(band*1.3,fr)))+sin(vd.y*120.+uT*40.)*.002)*uGlitch;
  vec2 s=vec2(512.,800.)+(vd-.5)*vec2(1024.,1512.6)/(1.05*(1.+uPop*.015));
  vec2 dir=normalize(c+1e-4)*(2.+9.*r2);
  vec3 col=vec3(px(s+dir).r,px(s).g,px(s-dir).b);
  vec3 bl=vec3(0.);for(int k=0;k<6;k++){float a=float(k)*1.047;bl+=max(px(s+vec2(cos(a),sin(a))*14.)-.62,0.);}col+=bl*.09;
  float L=dot(col,vec3(.3,.59,.11));col=mix(vec3(L),col,1.08);col=pow(max(col,0.),vec3(1.06))*vec3(.97,1.03,1.01)+vec3(0.,.012,.01);
  col*=.8+.2*(.5+.5*cos(vd.y*(uRes.y/3.2)*6.2832));
  float m3=mod(gl_FragCoord.x,3.);col*=mix(vec3(1.),vec3(m3<1.?1.:.84,(m3>=1.&&m3<2.)?1.:.84,m3>=2.?1.:.84),.55);
  col*=1.+.07*exp(-pow((fract(vd.y-uT*.07)-.5)/.07,2.));
  col*=.985+.015*sin(uT*47.);
  col=mix(col,vec3(h(gl_FragCoord.xy*.5+floor(uT*30.)*vec2(17.,9.))),uStatic*.85);
  col+=(h(gl_FragCoord.xy+floor(uT*24.))-.5)*.05;
  col*=1.-.42*pow(r2*1.6,1.4);
  col+=vec3(.06,.08,.08)*smoothstep(.45,0.,length((vd-vec2(.24,.14))*vec2(1.,1.6)));
  gl_FragColor=vec4(mix(vec3(.035,.038,.04)*(1.-.4*length(v-.5)),col,scr),1.);
}`;

type S = { U: Uniforms; blinkAt: number; blinkStart: number; glAt: number; glitch: number; stat: number; pop: number };

const def: CoverDef<S> = {
  files: ["cover.webp", "map.png", "closed.webp"],
  setup(g, imgs) {
    const pr = program(g, FS); g.useProgram(pr); quad(g, pr);
    imgs.forEach((im, i) => texture(g, i, im));
    const U = uniforms(g, pr, ["uImg", "uMap", "uShut", "uRes", "uT", "uBlink", "uGlitch", "uStatic", "uPop"]);
    samplers(g, U, ["uImg", "uMap", "uShut"]);
    const now = performance.now();
    return { U, blinkAt: now + 2500, blinkStart: -1, glAt: now + 5200, glitch: 0, stat: 0, pop: 0 };
  },
  resize(g, _s, w, h) { g.viewport(0, 0, w, h); },
  hit(s, now) { s.stat = 1; s.glitch = 1; s.pop = 1; s.blinkAt = now + 420; },
  frame(g, s, f) {
    const now = f.now; let b = 0;
    if (s.blinkStart < 0 && now > s.blinkAt) s.blinkStart = now;
    if (s.blinkStart >= 0) {
      const e = now - s.blinkStart; b = e < 35 ? e / 35 : e < 95 ? 1 : e < 145 ? 1 - (e - 95) / 50 : 0;
      if (e >= 145) { s.blinkStart = -1; s.blinkAt = now + 4500 + Math.random() * 3500; }
    }
    if (now > s.glAt) { s.glitch = 1; s.glAt = now + 6500 + Math.random() * 4000; }
    s.pop *= Math.exp(-f.dt * 5); s.stat *= Math.exp(-f.dt * 9); s.glitch *= Math.exp(-f.dt * 9);
    const U = s.U;
    g.uniform2f(U.uRes, f.w, f.h); g.uniform1f(U.uT, f.t); g.uniform1f(U.uBlink, b);
    g.uniform1f(U.uGlitch, s.glitch); g.uniform1f(U.uStatic, s.stat); g.uniform1f(U.uPop, s.pop);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  },
};
export default def;

/**
 * ④ 나만 아는 나 — TV 머리 사진 한 장(MAIN-05.1 [1]: solo-tv.png · 고양이 브라운관을 버렸다). 질감 없음, 평소에는 사진 그대로.
 *  - 효과는 TV 화면 안에서만: 네 모서리(원본 1024×1536 px — 그림에서 다시 잡은 안쪽 경계 · 둥근 모서리)로 화면 좌표를 구해(역 쌍선형) 그 안만 칠한다.
 *    가장자리는 안쪽으로 1px만 부드럽게 — 크림색 틀 · 배경으로 새지 않는다.
 *  - 늘: 옅은 주사선 · 화면 빛. 4~7초마다 0.3~0.6초 지지직(가로 찢김 · RGB 어긋남 · 눈보라 노이즈 · 밝기 깜빡) + 그 순간만 화면 구석 「CH 04」(VT323).
 *    지지직 중 1~2장면은 표지 전체(제목 포함)가 가로로 어긋나고 색이 갈라진다 — 그림은 여기서, 제목(HTML)은 틀이 붙이는 data-fx="shift"로.
 *  - 누르면 바로 지지직. 움직임 줄이기 · WebGL 없음 = 정지 그림(같은 사진)과 제목만.
 *  - 텍스처 = 정지 그림 그 파일(static.* — 원본에서 WIN_POSTER 창(정수 px: 20, 46, 983 × 1452)을 잘라 880×1300으로 줄인 사진, 다시 받지 않는다).
 */
import { vt323 } from "../coverFonts";
import { COMMON, program, quad, reupload, samplers, texture, uniforms, type CoverDef, type Uniforms } from "./gl";

/** TV 화면 안쪽 경계(원본 px): 왼위 · 오른위 · 오른아래 · 왼아래, 둥근 모서리 반지름(같은 차례). */
export const TV_CORNERS = [[437.4, 204.1], [593.1, 169.8], [614.5, 291.2], [460.1, 330.8]] as const;
export const TV_RADII = [16, 9, 11, 12] as const;
/** 지지직: 처음(ms) · 간격(4~7초) · 길이(0.3~0.6초). */
/** 표지 전체 어긋남(폭 비율) — main.module.css .cov[data-fx="shift"] .just translateX(-1.8%)와 같다. */
export const SHIFT = 0.018;
export const GLITCH_FIRST = 3200, GLITCH_GAP: readonly [number, number] = [4000, 7000], GLITCH_MS: readonly [number, number] = [300, 600];

const v2 = (p: readonly number[]) => `vec2(${p[0].toFixed(1)},${p[1].toFixed(1)})`;
const FS = `precision highp float;
uniform sampler2D uImg,uCh;uniform vec2 uRes;uniform float uT,uGl,uShift,uSeed;
${COMMON}
const vec2 WO=vec2(20.,46.),WS=vec2(983.,1452.);
const vec2 A=${v2(TV_CORNERS[0])},B=${v2(TV_CORNERS[1])},C=${v2(TV_CORNERS[2])},D=${v2(TV_CORNERS[3])};
const vec4 RR=vec4(${TV_RADII.map(r => r.toFixed(1)).join(",")});
const vec2 SZ=vec2(159.4,126.);
float cr(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
vec2 inv(vec2 p){vec2 e=B-A,f=D-A,g=A-B+C-D,q=p-A;float k2=cr(g,f),k1=cr(e,f)+cr(q,g),k0=cr(q,e);
  float y;if(abs(k2)<1e-3)y=-k0/k1;else{float w=sqrt(max(k1*k1-4.*k0*k2,0.));y=(-k1-w)*.5/k2;if(y<0.||y>1.)y=(-k1+w)*.5/k2;}
  return vec2((q.x-f.x*y)/(e.x+g.x*y),y);}
vec2 fwd(vec2 s){return A+(B-A)*s.x+(D-A)*s.y+(A-B+C-D)*s.x*s.y;}
float box(vec2 q){vec2 c=q-SZ*.5;float r=c.x<0.?(c.y<0.?RR.x:RR.w):(c.y<0.?RR.y:RR.z);vec2 k=abs(c)-SZ*.5+r;return min(max(k.x,k.y),0.)+length(max(k,0.))-r;}
vec3 tx(vec2 P){return texture2D(uImg,(P-WO)/WS).rgb;}
void main(){
  vec2 v=vec2(gl_FragCoord.x/uRes.x,1.-gl_FragCoord.y/uRes.y);
  vec2 P=WO+(v+vec2(uShift,0.))*WS;
  float ps=WS.x/uRes.x;
  vec3 col=uShift!=0.?vec3(tx(P+vec2(ps*3.,0.)).r,tx(P).g,tx(P-vec2(ps*3.,0.)).b):tx(P);
  vec2 s=inv(P);
  float m=clamp(-box(s*SZ)/ps,0.,1.);
  if(m>0.){
    float fr=floor(uT*30.),band=floor(s.y*16.);
    float tear=uGl*((h(vec2(band,fr+uSeed))-.5)*.24*step(.5,h(vec2(band*1.7,fr+uSeed)))+sin(s.y*60.+uT*50.)*.006);
    float sp=uGl*.012;
    vec2 s2=vec2(clamp(s.x+tear,0.,1.),s.y);
    vec3 scr=uGl>0.?vec3(tx(fwd(vec2(clamp(s2.x+sp,0.,1.),s2.y))).r,tx(fwd(s2)).g,tx(fwd(vec2(clamp(s2.x-sp,0.,1.),s2.y))).b):col;
    scr*=1.-.075*(.5+.5*cos(s.y*SZ.y*1.2));
    scr+=vec3(.05,.045,.07)*smoothstep(.75,0.,length((s-.5)*vec2(1.,1.15)));
    scr*=.988+.012*sin(uT*47.);
    float sn=h(floor(gl_FragCoord.xy*.5)+fr*vec2(17.,9.)+uSeed);
    scr=mix(scr,vec3(sn),uGl*(.18+.22*h(vec2(band,fr*3.))));
    scr*=1.+uGl*(h(vec2(fr,uSeed+2.))-.5)*.5;
    vec2 cu=(s-vec2(.07,.07))/vec2(.34,.15);
    if(uGl>0.&&cu.x>0.&&cu.x<1.&&cu.y>0.&&cu.y<1.){float c=texture2D(uCh,cu).r;scr=mix(scr,vec3(.9,1.,.94),c);}
    col=mix(col,scr,m);
  }
  gl_FragColor=vec4(col,1.);
}`;

/** fx = 방금 그린 장면의 표시(틀이 data-fx로 붙인다): on = 지지직 중 · shift = 표지 전체 어긋남 장면 · null = 평소. */
type S = { U: Uniforms; ch: HTMLCanvasElement; chTex: WebGLTexture | null; glAt: number; glEnd: number; seed: number; frames: number; shiftAt: number; shiftN: number; fx: "on" | "shift" | null };
const CH = 1;

/** 「CH 04」 글자 그림(256×112 · 흰 글자 · 빨강 채널). VT323이 늦게 오면 다시 그린다. */
function drawCh(c: HTMLCanvasElement) {
  const x = c.getContext("2d"); if (!x) return;
  x.clearRect(0, 0, c.width, c.height); x.fillStyle = "#fff"; x.textBaseline = "middle";
  x.font = `400 104px ${vt323.style.fontFamily}, ui-monospace, monospace`; x.fillText("CH 04", 4, 58);
}
const rand = (r: readonly [number, number]) => r[0] + Math.random() * (r[1] - r[0]);
/** 지지직 하나를 연다: 길이 · 무늬 씨앗 · 표지 전체 어긋남(그 지지직의 몇째 장면부터 1~2장면 — 왼쪽으로 1.8%, HTML 제목의 .cov[data-fx="shift"]와 같은 값). */
function open(s: S, now: number) {
  s.glEnd = now + rand(GLITCH_MS); s.seed = Math.floor(Math.random() * 97); s.frames = 0;
  s.shiftAt = 1 + Math.floor(Math.random() * 3); s.shiftN = Math.random() < 0.5 ? 1 : 2;
}

const def: CoverDef<S> = {
  files: ["static.webp"],
  setup(g, imgs) {
    const pr = program(g, FS); g.useProgram(pr); quad(g, pr);
    texture(g, 0, imgs[0]);
    const ch = document.createElement("canvas"); ch.width = 256; ch.height = 112; drawCh(ch);
    const chTex = texture(g, CH, ch);
    const U = uniforms(g, pr, ["uImg", "uCh", "uRes", "uT", "uGl", "uShift", "uSeed"]);
    samplers(g, U, ["uImg", "uCh"]);
    const s: S = { U, ch, chTex, glAt: performance.now() + GLITCH_FIRST, glEnd: 0, seed: 0, frames: 0, shiftAt: 0, shiftN: 0, fx: null };
    document.fonts?.load(`400 104px ${vt323.style.fontFamily}`).then(() => { drawCh(ch); if (!g.isContextLost()) reupload(g, CH, chTex, ch); }).catch(() => undefined);
    return s;
  },
  resize(g, _s, w, h) { g.viewport(0, 0, w, h); },
  hit(s, now) { open(s, now); s.glAt = s.glEnd + rand(GLITCH_GAP); },
  fx(s) { return s.fx; },
  frame(g, s, f) {
    const now = f.now;
    if (!s.glEnd && now >= s.glAt) { open(s, now); s.glAt = s.glEnd + rand(GLITCH_GAP); }
    if (s.glEnd && now >= s.glEnd) s.glEnd = 0;
    const on = s.glEnd > 0, shift = on && s.frames >= s.shiftAt && s.frames < s.shiftAt + s.shiftN;
    const U = s.U;
    g.uniform2f(U.uRes, f.w, f.h); g.uniform1f(U.uT, f.t); g.uniform1f(U.uGl, on ? 1 : 0);
    g.uniform1f(U.uShift, shift ? SHIFT : 0); g.uniform1f(U.uSeed, s.seed);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    s.fx = on ? (shift ? "shift" : "on") : null;
    if (on) s.frames++;
  },
};
export default def;

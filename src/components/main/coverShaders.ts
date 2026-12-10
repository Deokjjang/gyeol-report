/**
 * 살아 있는 표지 셰이더(MAIN-01 §9 · §11) — 확인된 시안 ~/Desktop/gyeol-review/mirror-01/assets/{answerme,y2027}/reference.html의 글자 그대로.
 * 바꾸지 않는다(시안과 같은 그림이 나와야 한다). 고칠 일이 생기면 시안을 먼저 고치고 여기로 다시 옮긴다.
 */

export const VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

/** ANSWER ME!: 인물(망점 3색) · 스티커 테두리 끓음 · 머리카락 흔들림 · 눈 깜빡임 · 마이크 · 컵 빛 · 뒤 「ANSWER」 · 앞 「ME!」 · 글리치 · 누름(드롭). */
export const ANSWERME_FS = `precision highp float;
uniform sampler2D uImg,uEye,uMap,uPaper,uTxt;uniform vec2 uRes,uPar;uniform vec4 uFit;uniform float uT,uBlink,uDrop,uGlitch,uBoil;
const vec2 S=vec2(1024.,1536.);
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float eye(vec2 P,vec2 c,vec2 r){return 1.-smoothstep(.7,1.,length((P-c)/r));}
vec3 gmap(float l){vec3 a=vec3(.06,.07,.3),b=vec3(.96,.38,.12),c=vec3(1.,.94,.68);return l<.5?mix(a,b,smoothstep(0.,.5,l)):mix(b,c,smoothstep(.5,1.,l));}
void main(){
  vec2 v=vec2(gl_FragCoord.x/uRes.x,1.-gl_FragCoord.y/uRes.y);float t=uT;
  float sl=floor(v.y*28.),fr=floor(t*24.);
  vec2 u=uFit.zw+(v+vec2((h(vec2(sl,fr))-.5)*.05*uGlitch*step(.55,h(vec2(sl*3.1,fr))),0.))*uFit.xy;
  u=vec2(.5)+(u-vec2(.5))/(1.+uDrop*.03);
  vec2 uf=u-uPar*vec2(8./S.x,6./S.y),ub=u+uPar*vec2(4./S.x,3./S.y),ut=u-uPar*vec2(2./S.x,1.5/S.y),uF=u-uPar*vec2(13./S.x,9./S.y);
  vec2 jb=(vec2(h(vec2(uBoil,1.)),h(vec2(uBoil,2.)))-.5)*2.4/S;
  vec4 m=texture2D(uMap,uf);float A=m.r,O=texture2D(uMap,uf+jb).g;vec2 P=uf*S;
  uf.x+=m.b*(sin(t*1.1+P.y*.010)+.5*sin(t*2.1+P.y*.021))*3./S.x;P=uf*S;
  vec3 src=texture2D(uImg,uf).rgb;
  if(uBlink>.001){
    vec3 cc=texture2D(uEye,clamp((P-vec2(385.,550.))/vec2(190.,65.),0.,1.)).rgb;
    float eL=eye(P,vec2(420.,596.),vec2(27.,15.)),eR=eye(P,vec2(537.,575.),vec2(29.,16.));
    float lL=mix(582.,607.,uBlink),lR=mix(560.,590.,uBlink);
    src=mix(src,cc,clamp(eL*smoothstep(lL+1.4,lL-1.4,P.y)+eR*smoothstep(lR+1.4,lR-1.4,P.y),0.,1.));
  }
  float L=clamp((dot(src,vec3(.299,.587,.114))-.06)/.86,0.,1.);
  float dv=length(fract(gl_FragCoord.xy/(uRes.x/120.))-.5),ht=smoothstep(L*.62+.04,L*.62-.04,dv);
  vec3 fig=gmap(mix(L,ht,.35));
  float mic=1.-smoothstep(.85,1.,length((P-vec2(397.,932.))/vec2(93.,88.))),cup=1.-smoothstep(.85,1.,length((P-vec2(705.,561.))/vec2(55.,96.)));
  fig+=vec3(1.,.98,.9)*(mic+cup)*pow(max(0.,sin(P.x*.011+P.y*.007+uPar.x*2.4+t*.6)),22.)*.65;
  vec3 col=vec3(texture2D(uPaper,ub).r)*vec3(1.,.95,.9);
  vec2 Pt=ut*S,w=vec2(sin(Pt.y*.016+t*1.4)*(6.+uDrop*16.),sin(Pt.x*.011+t*1.1)*(9.+uDrop*16.));
  float tb=texture2D(uTxt,ut+w/S).r,tbs=texture2D(uTxt,ut+(w+vec2(-10.,12.))/S).r;
  vec3 lime=vec3(.8,1.,.2);
  col=mix(col,col*.25,tbs*.7);
  col=mix(col,lime*(.84+.16*smoothstep(.36,.3,length(fract(gl_FragCoord.xy/(uRes.x/90.))-.5))),tb);
  col=mix(col,vec3(.97,.96,.91)*(.93+.07*h(floor(P/3.))),O);
  col=mix(col,fig,A);
  vec2 PF=uF*S,wF=vec2(sin(PF.y*.02+t*1.7)*(5.+uDrop*14.),sin(PF.x*.013+t*1.3)*(6.+uDrop*12.));
  float tf=texture2D(uTxt,uF+wF/S).g,tfo=texture2D(uTxt,uF+(wF+vec2(8.,10.))/S).g;
  col=mix(col,vec3(0.),tfo*.85);col=mix(col,lime,tf);
  col+=(h(gl_FragCoord.xy+fract(t*9.)*vec2(71.,29.))-.5)*.08;
  col*=1.-.25*pow(length(v-vec2(.5,.45)),2.);
  col+=uDrop*vec3(.14,.18,.04);
  gl_FragColor=vec4(col,1.);
}`;

/** 2027: 뒤 글자 자리(시안은 비워 둠 — 「2027」은 HTML) · 레이저 · 렌즈 줄 · 응원봉 · 양 흔들림 · 끈 흔들림 · 글리치 · 118BPM 박자 · 누름(드롭). */
export const Y2027_FS = `precision highp float;
uniform sampler2D uImg,uMap,uTxt;uniform vec2 uRes,uPar;uniform vec4 uFit;uniform float uT,uBeat,uDrop,uGlitch;
const vec2 S=vec2(1024.,1536.);
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ell(vec2 P,vec2 c,vec2 r,float a){vec2 d=P-c;float cs=cos(a),sn=sin(a);d=vec2(cs*d.x+sn*d.y,-sn*d.x+cs*d.y);return length(d/r);}
float beam(vec2 P,vec2 o,float a,float w){vec2 dir=vec2(cos(a),sin(a));vec2 d=P-o;float pr=abs(d.x*dir.y-d.y*dir.x);return step(0.,dot(d,dir))*exp(-pr*pr/(w*w));}
void main(){
  vec2 v=vec2(gl_FragCoord.x/uRes.x,1.-gl_FragCoord.y/uRes.y);float t=uT;
  float sl=floor(v.y*26.),fr=floor(t*24.);
  float gsh=(h(vec2(sl,fr))-.5)*.05*uGlitch*step(.55,h(vec2(sl*3.1,fr)));
  vec2 u=uFit.zw+(v+vec2(gsh,0.))*uFit.xy;
  vec2 c0=vec2(.5,.45);u=c0+(u-c0)/(1.+.01*(.5-.5*cos(t*.3))+uDrop*.035);
  float a0=texture2D(uMap,u).r;
  vec2 uf=u-uPar*mix(-.4,1.,a0)*vec2(9./S.x,6./S.y);
  vec4 m=texture2D(uMap,uf);float A=m.r;vec2 P=uf*S;
  uf.x+=m.g*sin(t*1.7+P.y*.012)*2.4/S.x;
  float sb=m.b,bob=(uBeat*.055+uDrop*.14)*sb,rot=.05*sin(t*2.)*sb;
  vec2 an=vec2(830.,1015.)/S,q=(uf-an)*S;q.y/=1.+bob;q.x/=1.-bob*.35;
  q=vec2(cos(rot)*q.x-sin(rot)*q.y,sin(rot)*q.x+cos(rot)*q.y);uf=an+q/S;P=uf*S;
  float ca=.0011+uGlitch*.006+uDrop*.003;
  vec3 col=vec3(texture2D(uImg,uf+vec2(ca,0.)).r,texture2D(uImg,uf).g,texture2D(uImg,uf-vec2(ca,0.)).b);
  float behind=1.-A;
  vec2 ut=u-uPar*.25*vec2(9./S.x,6./S.y);vec2 Pt=ut*S;
  ut+=vec2(sin(Pt.y*.018+t*1.6)*(3.+uDrop*12.),sin(Pt.x*.012+t*1.2)*(2.+uDrop*7.))/S;
  ut=vec2(.5,.25)+(ut-vec2(.5,.25))/(1.+uDrop*.05+uBeat*.008);
  float tx=texture2D(uTxt,ut).r,shd=texture2D(uTxt,ut-vec2(9.,12.)/S).r;
  float dv=length(fract(gl_FragCoord.xy/(uRes.x/150.))-.5);
  float tone=.55+.45*sin(Pt.y*.006-t*.8),ht=smoothstep(tone*.6+.05,tone*.6-.05,dv);
  vec3 tc=mix(vec3(1.,.16,.52),vec3(1.,.12,.25),.5+.5*sin(t*.4));
  col=mix(col,col*.3,shd*behind*.55);
  col=mix(col,tc*(.72+.5*ht),tx*behind*.94);
  float L=beam(P,vec2(-40.,1300.),-1.05+.18*sin(t*.35),3.2)+beam(P,vec2(1060.,1250.),-2.1+.2*sin(t*.42+1.),3.2)+beam(P,vec2(980.,1150.),-2.6+.25*sin(t*.3+2.),2.4)+beam(P,vec2(40.,1100.),-.6+.22*sin(t*.38+3.),2.4);
  col+=mix(vec3(1.,.12,.32),vec3(.9,.25,1.),.5+.5*sin(t*.7))*L*behind*(.32+.35*uBeat+uDrop*.9);
  float lens=max(1.-smoothstep(.8,1.,ell(P,vec2(397.,627.),vec2(46.,26.),-.26)),1.-smoothstep(.8,1.,ell(P,vec2(530.,600.),vec2(70.,30.),-.28)));
  float bx=mix(320.,650.,fract(t*.19));
  col+=vec3(1.,.78,.88)*lens*exp(-pow((P.x-bx+(P.y-600.)*.6)/9.,2.))*(.85+uDrop);
  float stk=1.-smoothstep(.8,1.,ell(P,vec2(430.,1038.),vec2(34.,160.),.06));
  col+=vec3(1.,.36,.12)*stk*.22*(.5+.5*uBeat+uDrop);
  float rl=exp(-dot(P-vec2(430.,960.),P-vec2(430.,960.))/135200.);
  col*=1.+rl*A*(.1*uBeat+.3*uDrop);
  col+=vec3(1.,.5,.72)*uDrop*.22;
  col+=(h(gl_FragCoord.xy+fract(t*9.)*vec2(71.,29.))-.5)*.07;
  col*=1.-.3*pow(length(v-vec2(.5,.45)),2.);
  gl_FragColor=vec4(col,1.);
}`;

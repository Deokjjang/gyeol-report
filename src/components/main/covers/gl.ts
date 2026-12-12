/**
 * 살아 있는 표지 공용 GL 도우미(MAIN-05 1 — 시안 covers-v2/site/index.html의 program · quad · tex · fitUniform · Living()과 같은 꼴).
 * 표지마다 모듈(covers/*.ts)이 setup · resize · frame · (text · hit)을 갖고, 공통 틀(LivingCover)이 크기 · 화면 안/밖 · 시간 · 누름 · 정지 그림을 맡는다.
 */
export type GL = WebGLRenderingContext;
export type Uniforms = Record<string, WebGLUniformLocation | null>;
/** 한 장면에 넘기는 값: t = 초 · now = ms · dt = 지난 장면부터 초(최대 0.05) · cx/cy = 기울임(-1~1) · drop/glitch = 누름 · 글리치 · w/h = 캔버스 픽셀. */
export type Frame = { t: number; now: number; dt: number; cx: number; cy: number; drop: number; glitch: number; w: number; h: number };
/** 표지 모듈: files = /covers/{종류}/ 아래 텍스처(정지 그림을 받은 뒤 받는다). setup은 실패하면 던진다(정지 그림 그대로). */
export type CoverDef<S = unknown> = {
  files: readonly string[];
  setup(g: GL, imgs: readonly HTMLImageElement[], txt: HTMLCanvasElement): S;
  resize(g: GL, s: S, w: number, h: number): void;
  frame(g: GL, s: S, f: Frame): void;
  /** 글꼴이 늦게 왔을 때 글자 그림(ANSWER · ME!)을 다시 올린다. */
  text?(g: GL, s: S, txt: HTMLCanvasElement): void;
  /** 누름: 그 표지만의 반응(공통 드롭 · 글리치 · 진동은 틀이 한다). */
  hit?(s: S, now: number): void;
  /** 방금 그린 장면에 맞춰 겉 칸(HTML 글자)에 붙일 표시(data-fx) — ④ 지지직(MAIN-05.1): on · shift. 없으면 붙이지 않는다. */
  fx?(s: S): string | null;
};

export const VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

export function program(g: GL, fs: string): WebGLProgram {
  const mk = (ty: number, src: string) => { const sh = g.createShader(ty)!; g.shaderSource(sh, src); g.compileShader(sh); if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) throw new Error("shader"); return sh; };
  const pr = g.createProgram()!; g.attachShader(pr, mk(g.VERTEX_SHADER, VERTEX)); g.attachShader(pr, mk(g.FRAGMENT_SHADER, fs)); g.linkProgram(pr);
  if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error("link");
  return pr;
}
/** 화면 전체 사각형 하나(꼭짓점 4개 · 속성 p). */
export function quad(g: GL, pr: WebGLProgram) {
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
  const loc = g.getAttribLocation(pr, "p"); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
}
/** 텍스처 하나를 칸(unit)에 묶는다. src가 null이면 빈 텍스처(FBO용 — 크기는 resize에서). */
export function texture(g: GL, unit: number, src: TexImageSource | null): WebGLTexture | null {
  const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t);
  if (src) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
  for (const [k, val] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]] as const) g.texParameteri(g.TEXTURE_2D, k, val);
  return t;
}
/** 이미 있는 텍스처에 그림을 다시 올린다(글꼴이 늦게 온 글자 그림). */
export function reupload(g: GL, unit: number, t: WebGLTexture | null, src: TexImageSource) {
  g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
}
export const uniforms = (g: GL, pr: WebGLProgram, names: readonly string[]): Uniforms => Object.fromEntries(names.map(n => [n, g.getUniformLocation(pr, n)]));
export const samplers = (g: GL, U: Uniforms, names: readonly string[], from = 0) => names.forEach((n, i) => g.uniform1i(U[n], from + i));

/**
 * 그림 창(win = 1024×1536 그림 안의 [x, y, 폭, 높이] 비율)을 캔버스 비율에 맞춘다(시안 fitUniform). 캔버스가 더 홀쭉하면 가로를 줄이고 가운데,
 * 더 넓으면 세로를 줄인다 — 세로를 줄일 때 남는 몫을 위에서 얼마나 내릴지가 lower(① · ② · ③ = 0 · 2027 = 0.4).
 */
export function fit(g: GL, loc: WebGLUniformLocation | null, win: readonly [number, number, number, number], w: number, h: number, lower = 0) {
  const wa = win[2] * 1024 / (win[3] * 1536), ca = w / h;
  if (ca < wa) { const sc = win[2] * ca / wa; g.uniform4f(loc, sc, win[3], win[0] + (win[2] - sc) / 2, win[1]); }
  else if (!lower) { const sc = win[3] * wa / ca; g.uniform4f(loc, win[2], sc, win[0], win[1]); }
  else { const sc = win[3] * wa / ca; g.uniform4f(loc, win[2], sc, win[0], win[1] + (win[3] - sc) * lower); }
}
/** 그림 창(시안 README · 운영 ① 그대로). */
export const WIN_POSTER = [0.02, 0.03, 0.96, 0.945] as const;
/**
 * 표지 글자 그림(ANSWER · ME! — LivingCover drawText, 1024×1536 그림 좌표)의 자리 · 크기: 300px Archivo Black를 sx × sy로 늘려 기준선(x, y)에 —
 * ANSWER는 가운데 맞춤, ME!는 오른쪽 맞춤. 공유 카드 내 사진 틀(drawCard frameLayer)이 같은 값을 쓴다(MAIN-06.2).
 */
export const LETTERS = {
  size: 300,
  answer: { text: "ANSWER", x: 512, y: 392, sx: 0.68, sy: 1.5, align: "center" },
  me: { text: "ME!", x: 990, y: 1462, sx: 0.8, sy: 1.25, align: "right" },
} as const;

/** 공용 셰이더 조각(시안 COMMON): 해시 · 값 잡음 · 회전 · 타원. */
export const COMMON = `const vec2 S=vec2(1024.,1536.);
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
float ell(vec2 P,vec2 c,vec2 r,float k){return 1.-smoothstep(1.,1.+k,length((P-c)/r));}
`;
/** ANSWER ME! 시리즈 박자 도우미(시안): 0~1 사이 부드러운 한 번 · 구간 안 사인 한 번. */
export const bump = (x: number, a: number, d: number) => (x > a && x < a + d ? Math.sin(Math.PI * (x - a) / d) : 0);

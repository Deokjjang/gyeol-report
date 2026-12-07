/**
 * 책 무대(Stage)의 순수 부분 — 장면 고르기 · 진단 글. 시험할 수 있게 컴포넌트 밖에 둔다.
 */
import { BOOK_TIER_KO, type BookTier } from "./staging";

export type SceneId = "S1" | "S2" | "S3" | "S4" | "S5" | "S6";
export const SCENES: readonly SceneId[] = ["S1", "S2", "S3", "S4", "S5", "S6"];

export type BookDiag = {
  tier: BookTier; webgl: boolean; fps: number; dpr: number; scene: string;
  firstText: number | null; threeLoad: number | null;
  drops: { t: number; to: BookTier; why: string }[];
  paused: boolean; reduce: boolean; off: string | null; ua: string;
};

export function diagText(d: BookDiag): string {
  const drops = d.drops.map(x => `${x.t.toFixed(1)}s ${BOOK_TIER_KO[x.to]} (${x.why})`).join("\n  ");
  return [
    `등급 ${BOOK_TIER_KO[d.tier]} · WebGL ${d.webgl ? "켬" : "끔"}${d.off ? ` (${d.off})` : ""}`,
    `fps ${d.fps || "-"} · DPR ${d.dpr}`,
    `장면 ${d.scene}${d.paused ? " · 쉼" : ""}${d.reduce ? " · 동작 줄이기" : ""}`,
    `첫 글 ${d.firstText ?? "-"}ms · three ${d.threeLoad ?? "-"}ms`,
    `등급 기록\n  ${drops || "-"}`,
  ].join("\n");
}

/** 20초 입력이 없으면 3D를 멈춘다(3.3). */
export const IDLE_MS = 20000;

/** 화면 가운데 줄이 걸친 구역 = 지금 장면, 그 아래 첫 다른 장면 = 다음 장면(살아 있는 장면은 이 둘뿐). */
export function pickScenes(zones: readonly { scene: string; top: number; bottom: number }[], mid: number): { cur: SceneId | null; next: SceneId | null } {
  const ok = (x: string): x is SceneId => (SCENES as readonly string[]).includes(x);
  const i = zones.findIndex(z => z.top <= mid && z.bottom >= mid);
  const cur = i >= 0 && ok(zones[i].scene) ? zones[i].scene as SceneId : null;
  const from = i >= 0 ? i + 1 : zones.findIndex(z => z.top > mid);
  let next: SceneId | null = null;
  if (from >= 0) for (const z of zones.slice(from)) if (ok(z.scene) && z.scene !== cur) { next = z.scene; break; }
  return { cur, next };
}

/**
 * 3D 항목 등장(R-1.1 D). 3D가 장면을 맡으면(live) 그 장면의 2D 그림은 감춰진다 — 그러니 화면에 한 픽셀이라도 들어온 항목은 그 프레임부터 3D가 그려야 한다.
 * 예전 문턱(고리 · 구슬 top < 0.92H, 기둥 top < 0.9H)은 화면 맨 아래 띠(0.9H~H)의 항목을 「2D는 감춤 · 3D는 0」으로 둬 빈 고리 · 빈 구슬 · 빈 기둥을 만들었다.
 *  - entering: 화면에 들어왔나(top < H 이고 bottom > 0).
 *  - enterStep: 등장 시작 시각(null = 아직). 장면의 첫 프레임에 이미 화면 안에 있던 항목은 다 그린 채로 넘겨받는다(-Infinity) — 2D가 사라지는 동안 3D가 0부터 다시 그려지지 않게.
 *    shown = 그 항목의 2D 틀이 보이나(책 등장 연출이 아직 안 연 틀은 투명 — 3D도 그때 같이 시작해 「틀 없는 3D」가 먼저 뜨지 않게).
 *  - enterK: 등장 진행 0~1(움직임 없으면 들어오는 즉시 1).
 */
export const entering = (top: number, bottom: number, H: number): boolean => top < H && bottom > 0;
export function enterStep(seen: number | null, top: number, bottom: number, H: number, t: number, first: boolean, shown = true): number | null {
  if (seen !== null || !shown || !entering(top, bottom, H)) return seen;
  return first ? -Infinity : t;
}
export function enterK(seen: number | null, t: number, motion: boolean, dur: number): number {
  if (seen === null) return 0;
  if (!motion) return 1;
  const x = Math.min(1, Math.max(0, (t - seen) / dur));
  return 1 - Math.pow(1 - x, 3);
}

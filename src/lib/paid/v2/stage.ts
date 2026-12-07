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

import "server-only";
/**
 * 유료 v2 해석 재료 불러오기(MAT-2a 3) — 서버 전용. 재료(src/data/paid/v2/*.json)는 이 파일만 import한다.
 * 화면 묶음(클라이언트 JS)에는 실리지 않는다: "server-only"가 클라이언트 import를 빌드에서 막고, 시험이 다른 import 경로가 없는지 본다.
 * 고르는 규칙(장마다 쓸 수 · 책 안 되풀이 금지 · 상황 맞춤)은 MAT-3. 여기서는 읽고 검증해 행 · 키별로 내준다.
 */
import { TarotFileSchema, V2FileSchema, type TarotCardV2, type V2Row, type V2Unit } from "@/data/paid/v2/schema";
import p1a from "@/data/paid/v2/p1-ten-god-1.json";
import p1b from "@/data/paid/v2/p1-ten-god-2.json";
import p2 from "@/data/paid/v2/p2-relation.json";
import p3 from "@/data/paid/v2/p3-shinsal.json";
import p4 from "@/data/paid/v2/p4-stage.json";
import p1s from "@/data/paid/v2/p1s-situation.json";
import p1sMoney from "@/data/paid/v2/p1s-money.json";
import p1Period from "@/data/paid/v2/p1-period.json";
import m6a from "@/data/paid/v2/m6-facet-1.json";
import m6b from "@/data/paid/v2/m6-facet-2.json";
import c1a from "@/data/paid/v2/c1-context-1.json";
import c1b from "@/data/paid/v2/c1-context-2.json";
import r1 from "@/data/paid/v2/r1-rest-face.json";
import t1a from "@/data/paid/v2/t1-tarot-1.json";
import t1b from "@/data/paid/v2/t1-tarot-2.json";
import t1c from "@/data/paid/v2/t1-tarot-3.json";
import seedsFile from "@/data/paid/v2/seeds.json";
import tarotArtFile from "@/data/paid/v2/tarot-art.json";

/** 파일 이름 → 내용. 시험이 폴더의 *.json과 같은지 본다. */
export const MATERIAL_FILES: Readonly<Record<string, unknown>> = {
  "p1-ten-god-1": p1a, "p1-ten-god-2": p1b, "p1-period": p1Period, "p2-relation": p2, "p3-shinsal": p3, "p4-stage": p4, "p1s-situation": p1s, "p1s-money": p1sMoney,
  "m6-facet-1": m6a, "m6-facet-2": m6b, "c1-context-1": c1a, "c1-context-2": c1b, "r1-rest-face": r1,
};
export const TAROT_FILES: Readonly<Record<string, unknown>> = { "t1-tarot-1": t1a, "t1-tarot-2": t1b, "t1-tarot-3": t1c };
/** PKG-1 01: 재료 씨앗 — 단위 id → 「무슨 일 · 어디서 · 누구와」 명사구(12~25자 · 원문 뜻 안에서만). 재료 행 파일이 아니라 MATERIAL_FILES에 넣지 않는다(작가 글감만 바꾼다 — 브리프 고르기 · 검사 · 측정은 원문 그대로). */
export const SEED_FILES: Readonly<Record<string, unknown>> = { seeds: seedsFile };
export const SEEDS: Readonly<Record<string, string>> = seedsFile as Record<string, string>;
/** PKG-1 02: 우리 타로 그림 설명(22장 × 정/역) — t1-tarot 그림 상징 칸(라이더-웨이트 그림 설명) 대신 화면이 쓴다. 재료 행 파일이 아니다. 꼴 검사는 tarotText.ts. */
export const ART_FILES: Readonly<Record<string, unknown>> = { "tarot-art": tarotArtFile };

export type Materials = { readonly units: readonly V2Unit[]; readonly byRow: Readonly<Record<V2Row, readonly V2Unit[]>>; readonly tarot: readonly TarotCardV2[] };
let cache: Materials | null = null;

/** 모든 재료를 스키마로 검증해 한 번 읽는다(틀리면 던진다 — 조용히 빠뜨리지 않는다). */
export function materials(): Materials {
  if (cache) return cache;
  const byRow = { P1: [], P2: [], P3: [], P4: [], P1s: [], M6: [], C1: [], R1: [] } as Record<V2Row, V2Unit[]>;
  for (const [name, raw] of Object.entries(MATERIAL_FILES)) {
    const f = V2FileSchema.safeParse(raw);
    if (!f.success) throw new Error(`v2 재료 꼴이 틀림: ${name} — ${f.error.issues[0]?.message}`);
    byRow[f.data.row].push(...f.data.units);
  }
  const tarot: TarotCardV2[] = [];
  for (const [name, raw] of Object.entries(TAROT_FILES)) {
    const f = TarotFileSchema.safeParse(raw);
    if (!f.success) throw new Error(`v2 타로 꼴이 틀림: ${name} — ${f.error.issues[0]?.message}`);
    tarot.push(...f.data.cards);
  }
  tarot.sort((a, b) => a.n - b.n);
  if (tarot.length !== 22 || tarot.some((c, i) => c.n !== i)) throw new Error("v2 타로 카드가 0~21 한 번씩이 아님");
  cache = { units: Object.values(byRow).flat(), byRow, tarot };
  return cache;
}

/** 행 · 키(· 자리 · 영역 · 종류)로 단위 고르기. */
export function unitsOf(row: V2Row, key: string, where: { readonly seat?: string; readonly domain?: string; readonly kind?: string } = {}): readonly V2Unit[] {
  return materials().byRow[row].filter(u => u.key === key && (!where.seat || u.seat === where.seat) && (!where.domain || u.domain === where.domain) && (!where.kind || u.kind === where.kind));
}

/** 카드 번호(0~21)의 DB 본문. */
export function tarotCardV2(n: number): TarotCardV2 {
  const c = materials().tarot[n];
  if (!c) throw new Error(`타로 카드 번호 밖: ${n}`);
  return c;
}

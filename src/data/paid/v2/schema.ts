/**
 * 유료 v2 해석 재료(MAT-2a · MATERIALS-01 §3 · MATERIALS-02 §1) — knowledge-v5/schema.ts 꼴을 따른다(zod · 파일마다 version).
 * 재료는 서버에서만 읽는다: src/lib/paid/v2/materials.ts(import "server-only")만 이 폴더를 불러온다. 화면 묶음에 실리지 않는다.
 *
 * 해석 단위 칸: id · 렌즈 · 값 키 · 자리 · 기간 종류 · 영역 · 상황 조건(relationship · children · job) · 종류 · 글 · 출처 · 확신도.
 * 영역 = knowledge-v5 DOMAINS 7 + condition(컨디션) + change(변화 · 앞날) + common(영역 없음: 뜻 · 쓰는 법 · 맥락 공통).
 * 출처 = source-index의 foundation:<id>[#aspect] · classic:<sourceId>:<위치> · calc:<규칙>, 또는 「현대 해석」. 뜻은 foundation · classic 하나 이상(고전 근거 먼저).
 */
import { z } from "zod";
import { TEN_GODS } from "../../knowledge-v5/schema";

export const PAID_V2_MATERIALS_VERSION = "paid-v2-materials-1";
export const PAID_V2_TAROT_VERSION = "paid-v2-tarot-2";

export const V2_DOMAINS = ["work", "money", "study", "love", "marriage", "relationships", "alone", "condition", "change", "common"] as const;
export type V2Domain = (typeof V2_DOMAINS)[number];
export const V2_DOMAIN_KO: Readonly<Record<V2Domain, string>> = { work: "일", money: "돈", study: "공부", love: "연애", marriage: "결혼", relationships: "관계", alone: "혼자", condition: "컨디션", change: "변화", common: "공통" };
/** 기간 장면 영역 8(MATERIALS-01 §3 「기간 상품은 컨디션을 더한다」) — P1 칸. */
export const PERIOD_DOMAINS_8 = ["work", "money", "study", "love", "marriage", "relationships", "alone", "condition"] as const;

export const V2_KINDS = ["뜻", "이미지", "장면", "강점", "조심", "쓰는 법", "지금 맥락"] as const;
export type V2Kind = (typeof V2_KINDS)[number];
export const V2_LENSES = ["명리·기간", "측정×기간", "지금 맥락"] as const;
/** R1 = 쉬어 갈 신호의 다른 얼굴(위로 한 줄 — MAT-3.1 · SELECT-02 §4): 충 · 형 · 겁재 · 편관 · 12운성 병 · 사 · 묘 · 절 × 2. */
export const V2_ROWS = ["P1", "P2", "P3", "P4", "P1s", "M6", "C1", "R1"] as const;
export type V2Row = (typeof V2_ROWS)[number];
export const V2_SEATS = ["year", "month", "day", "hour"] as const;
export type V2Seat = (typeof V2_SEATS)[number];
/** 기간: 「세운·월운」 = 해 글 · 달 카드 어디에 놓여도 맞는 단위(해 · 달 하나만 가리키는 말 금지 — MATERIALS-03 §2) · 「세운」 = 신년운 해 단위에서만(M6 — 「올해」 가능, MAT-2a.1에서 더함) · 「공통」 = 기간 없음. */
export const V2_PERIODS = ["세운·월운", "세운", "공통"] as const;

/** 상황 조건. job은 신년운 상황 6(annual-situation)과 같은 낱말: 입력 JOB_STATUSES는 self_employed · business_owner → business, homemaker · unemployed · other → other로 모은다(MAT-3). */
export const V2_RELATIONSHIP = ["any", "single", "dating", "married", "unmarried"] as const;
export const V2_CHILDREN = ["any", "has", "none"] as const;
export const V2_JOB = ["any", "employee", "job_seeker", "student", "business", "freelancer", "other"] as const;
export const V2RequiresSchema = z.object({ relationship: z.enum(V2_RELATIONSHIP), children: z.enum(V2_CHILDREN), job: z.enum(V2_JOB) }).strict();
export type V2Requires = z.infer<typeof V2RequiresSchema>;
export const ANY: V2Requires = { relationship: "any", children: "any", job: "any" };

/** 상황 9(annual-situation 키) ↔ 조건. */
export const SITUATIONS = ["status:employee", "status:job_seeker", "status:student", "status:business", "status:freelancer", "status:other", "love:single", "love:dating", "love:married"] as const;
export type Situation = (typeof SITUATIONS)[number];
export function requiresOf(s: Situation): V2Requires {
  const [t, v] = s.split(":");
  return t === "status" ? { ...ANY, job: v as V2Requires["job"] } : { ...ANY, relationship: v as V2Requires["relationship"] };
}
export function situationOf(r: V2Requires): Situation | "공통" | null {
  const job = r.job !== "any", rel = r.relationship !== "any";
  if (!job && !rel && r.children === "any") return "공통";
  if (job && !rel && r.children === "any") return `status:${r.job}` as Situation;
  if (!job && rel && r.children === "any" && r.relationship !== "unmarried") return `love:${r.relationship}` as Situation;
  return null;
}

/** 값 키(엔진 코드 그대로). 같은지는 시험이 엔진 상수와 대조한다. */
export const V2_TEN_GODS = TEN_GODS;
export const V2_GROUPS = ["PEER", "OUTPUT", "WEALTH", "OFFICER", "RESOURCE"] as const;
export const V2_RELATIONS = ["STEM_HAP", "YUKHAP", "SAMHAP", "BANGHAP", "CHUNG", "HYEONG", "PA", "HAE", "WONJIN"] as const;
export const V2_SHINSAL = ["DOHWASAL", "YEOKMASAL", "HWAGAE", "CHEON_EUL_GWIIN", "MUN_CHANG_GWIIN", "HONGYEOMSAL"] as const;
export const V2_STAGES = ["長生", "沐浴", "冠帶", "建祿", "帝旺", "衰", "病", "死", "墓", "絶", "胎", "養"] as const;
export const V2_FACETS = ["soc", "lead", "emp", "trust", "plan", "drive", "imag", "inq", "emo", "worry", "check", "dist", "mood", "cope", "tease", "selfdp", "adapt", "gain", "guard", "sense"] as const;

/** P2 자리 → 장면 영역(MATERIALS-02 §1.2 · fortune.ts SEAT_AREAS와 같은 뜻: 연주 관계·바깥 · 월주 일·환경 · 일지 연애·생활 변화 · 시주 계획·앞날). */
export const SEAT_DOMAINS: Readonly<Record<V2Seat, readonly V2Domain[]>> = { year: ["relationships"], month: ["work"], day: ["love", "change"], hour: ["change"] };
/** P3 신살 → 닿는 영역 2(덕짱 12-08 답 · fortune.ts SHINSAL_AREAS를 재료 영역으로). 사람·관계 = relationships, 일·학업 = work. */
export const SHINSAL_DOMAINS: Readonly<Record<(typeof V2_SHINSAL)[number], readonly [V2Domain, V2Domain]>> = {
  DOHWASAL: ["love", "relationships"], HONGYEOMSAL: ["love", "relationships"], YEOKMASAL: ["change", "work"],
  HWAGAE: ["work", "condition"], CHEON_EUL_GWIIN: ["relationships", "work"], MUN_CHANG_GWIIN: ["work", "relationships"],
};

export const Confidence = z.enum(["통용", "학파차이", "추정"]);
export const SourceRef = z.string().regex(/^(foundation:[a-z_]+:[^\s#]+(#[a-zA-Z]+)?|classic:[a-z0-9_-]+:.+|calc:[\w.-]+|현대 해석)$/, "출처는 foundation: · classic: · calc: · 「현대 해석」");

/** 종류별 길이(knowledge-v5 Scene 20~140 · Meaning · Line을 따름). 지금 맥락은 짧은 구절. */
export const LENGTH: Readonly<Record<V2Kind, readonly [number, number]>> = { 뜻: [30, 220], 이미지: [6, 90], 장면: [20, 140], 강점: [15, 140], 조심: [15, 140], "쓰는 법": [20, 140], "지금 맥락": [8, 90] };

export const V2UnitSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(\.[^\s.]+)+$/, "id = 행.키.….번호"),
  lens: z.enum(V2_LENSES),
  key: z.string().min(1),
  seat: z.enum(V2_SEATS).optional(),
  period: z.enum(V2_PERIODS),
  domain: z.enum(V2_DOMAINS),
  requires: V2RequiresSchema,
  kind: z.enum(V2_KINDS),
  text: z.string().min(6).max(280),
  source: z.array(SourceRef).min(1),
  confidence: Confidence,
}).strict().superRefine((u, ctx) => {
  const [lo, hi] = LENGTH[u.kind];
  if (u.text.length < lo || u.text.length > hi) ctx.addIssue({ code: "custom", message: `${u.kind} 길이 ${u.text.length}자(${lo}~${hi})` });
  if (u.kind === "뜻" && !u.source.some(s => s.startsWith("foundation:") || s.startsWith("classic:"))) ctx.addIssue({ code: "custom", message: "뜻은 고전 근거(foundation · classic) 출처가 하나 이상" });
});
export type V2Unit = z.infer<typeof V2UnitSchema>;

export const V2FileSchema = z.object({ version: z.literal(PAID_V2_MATERIALS_VERSION), row: z.enum(V2_ROWS), note: z.string().min(10), units: z.array(V2UnitSchema).min(1) }).strict();
export type V2File = z.infer<typeof V2FileSchema>;

// ── 타로(T1 · MATERIALS-01 §7 · SELECT-02 §3): 22장 × 정/역 × 9칸 + 이름 한 줄 뜻. 돈 · 컨디션 칸은 MAT-3.1(판 paid-v2-tarot-2) ──
export const TAROT_FIELDS = ["meaning", "symbols", "year", "work", "love", "relationships", "money", "condition", "advice"] as const;
export type TarotField = (typeof TAROT_FIELDS)[number];
export const TAROT_FIELD_KO: Readonly<Record<TarotField, string>> = { meaning: "뜻", symbols: "그림 상징", year: "올해", work: "일", love: "연애", relationships: "관계", money: "돈", condition: "컨디션", advice: "조언" };
export const TAROT_LENGTH: Readonly<Record<TarotField | "nameLine", readonly [number, number]>> = { meaning: [40, 220], symbols: [30, 200], year: [30, 160], work: [30, 160], love: [30, 160], relationships: [30, 160], money: [30, 160], condition: [30, 160], advice: [20, 120], nameLine: [6, 40] };
const tarotText = (f: keyof typeof TAROT_LENGTH) => z.string().min(TAROT_LENGTH[f][0]).max(TAROT_LENGTH[f][1]);
export const TarotSideSchema = z.object({ meaning: tarotText("meaning"), symbols: tarotText("symbols"), year: tarotText("year"), work: tarotText("work"), love: tarotText("love"), relationships: tarotText("relationships"), money: tarotText("money"), condition: tarotText("condition"), advice: tarotText("advice") }).strict();
export const TarotCardSchema = z.object({
  n: z.number().int().min(0).max(21),
  /** 전통 이름(라이더-웨이트 번호) — tarot-major.json과 같아야 한다. 불안 검사에서 빼는 칸은 이것뿐. */
  ko: z.string().min(1).max(12), en: z.string().min(3).max(24), roman: z.string().min(1).max(6),
  nameLine: tarotText("nameLine"),
  upright: TarotSideSchema, reversed: TarotSideSchema,
  source: z.array(z.string().min(2)).min(1),
  confidence: Confidence,
}).strict();
/** 묶음(≤150 단위)마다 파일 하나(t1-tarot-1 · 2 · 3.json) — 합쳐서 22장(0~21 한 번씩)인지는 시험이 본다. */
export const TarotFileSchema = z.object({ version: z.literal(PAID_V2_TAROT_VERSION), note: z.string().min(10), cards: z.array(TarotCardSchema).min(1).max(22) }).strict();
export type TarotCardV2 = z.infer<typeof TarotCardSchema>;
export type TarotFileV2 = z.infer<typeof TarotFileSchema>;

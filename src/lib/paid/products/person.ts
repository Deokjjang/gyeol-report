/**
 * P5 성향 상품(한 사람): 커리어(career_money_study) · 연애(love_marriage_child). 뼈대는 종합과 같고(SPEC §4) 재료 · 질문 · 컨설팅 영역만 다르다(SPEC §5).
 * 엔진 계산은 그대로 — assemblePerson의 상품 갈래(AssembleOpts)로 카드 고르기 · 더할 카드 · 측정 면 · 판정 축만 바꾼다.
 */
import type { loadKnowledge } from "@/lib/brief/knowledge";
import { HIDDEN_STEMS } from "@/lib/saju/constants";
import { getTenGod } from "@/lib/saju/tenGods";
import type { EarthlyBranch, HeavenlyStem } from "@/lib/saju/types";
import { assemblePerson, type PersonMaterial } from "../assemble";
import type { CardDraft, PaidCard } from "../cards/types";
import { planPersonBook, type BookSpec, type ChapterPlan, type PlanOptions } from "../edit";
import type { FacetId } from "../measure/snapshot";
import type { PaidPerson } from "../people";
import { axisFor, groupStatusCard, mbtiSignalCard, palaceCard, TEN_GOD_KO } from "./common";

export type PersonProduct = "career" | "love";
export type ProductBook = { readonly product: string; readonly m: PersonMaterial; readonly plan: readonly ChapterPlan[]; readonly addendum: string; readonly facts: readonly string[] };
const CH_KO: Readonly<Record<string, string>> = Object.fromEntries([..."子丑寅卯辰巳午未申酉戌亥"].map((c, i) => [c, "자축인묘진사오미신유술해"[i]]));

// ── 커리어 ──────────────────────────────────────────
const CAREER_FACETS: readonly FacetId[] = ["plan", "drive", "lead", "inq", "gain", "guard"];
const CAREER_GODS = /^tenGod:(偏官|正官|偏財|正財|食神|傷官)$/;
export const CAREER_SPEC: BookSpec = {
  summary: { title: "한눈에 보는 일하는 나", question: "한 줄로 말하면 어떤 일 · 역할 · 돈 버는 방식이 맞는 사람인가?(`[결론]` 줄 하나만)" },
  titles: { measure: "측정으로 본 일하는 나", myeongri: "명리로 본 일하는 나", ziwei: "자미두수로 본 일하는 나", mbti: "MBTI로 본 일하는 나", cross: "일에서 결이 겹치는 곳, 갈리는 곳" },
  lensQuestions: {
    measure: (_m, has) => ["계획 · 추진 · 주도 · 탐구 가운데 일할 때 가장 뚜렷한 결은?", has(c => c.key === "map:focus") && "얻기와 지키기 지도는 일에서 어떻게 나타나나?", has(c => c.lens === "measureOthers" && c.key.startsWith("facet:")) && "친구들이 본 일하는 당신은 어디가 다른가?"],
    myeongri: (m, has) => ["관성 · 재성 · 식상(책임 · 돈 · 표현)의 자리는 어떤가?(묶음 상태는 카드 그대로)", has(c => c.key.startsWith("dayun:")) && (m.cards.some(c => c.key.startsWith("dayun:next:")) ? "지금 대운이 끝나 가는 결과 다음 대운의 결은 일에서 어떻게 보이나?(두 대운에 비슷한 분량, 전환 날짜는 notes 그대로)" : "지금 대운의 결은 일에서 어떻게 보이나?")],
    ziwei: (_m, has) => [has(c => c.key === "zw:palace:gwanrok") && "관록궁(일하는 방식)은?", has(c => c.key === "zw:palace:jaebaek") && "재백궁(돈 버는 방식)은?", has(c => c.key === "zw:palace:cheoni") && "천이궁(바깥에서 움직이는 당신)은?(deep 글감 없음 — 별의 궁 뜻과 궁 장면만)"],
    mbti: (_m, has) => ["유형의 일하는 결은?", has(c => c.basis.family === "mbtiJobs") && "흔히 맞는 직군(예시로만)은?"],
  },
  consult: [
    { area: "work", title: "일하는 방식: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것" },
    { area: "money", title: "돈 버는 방식: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것" },
    { area: "rel", title: "함께 일하는 사람: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것" },
    { area: "mind", title: "배움과 다음 걸음: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것" },
  ],
};
const CAREER_ADDENDUM = `
# 이 책: 커리어 · 돈 · 공부
- 독자의 직업 · 직급 · 회사는 입력에 없다. 「~하는 일이라면」「일을 맡으면」처럼 가정으로 쓴다. 지금 직업을 단정하거나 이직 · 승진 · 합격 시기를 말하지 않는다.
- 직군 카드의 직업 이름은 「이 결과 맞는 일의 예」로만 쓴다. 「당신은 ○○가 되어야 한다」처럼 추천을 단정하지 않는다.
- 관성 · 재성 · 식상 묶음 상태(있음 · 숨어 있음 · 없음)는 카드 이름 그대로 쓴다. 없음을 「일을 못 한다」「돈을 못 번다」로 쓰지 않는다.`;

export function careerBook(person: PaidPerson, asOf: string, kv: string, dims: ReadonlyMap<string, readonly string[]>, o: PlanOptions = {}): ProductBook {
  const m = assemblePerson(person, asOf, kv, {
    core: c => c.basis.family === "dayMaster" || c.basis.family === "dayPillar" || c.key.startsWith("dayun:") || CAREER_GODS.test(c.key) || /^(paid:)?tenGodBalance:(OFFICER|WEALTH|OUTPUT):/.test(c.key),
    myeongriPick: 7,
    extraMyeongri: ({ saju }) => [groupStatusCard(saju, "OFFICER", "p5:group:OFFICER", "책임의 자리"), groupStatusCard(saju, "WEALTH", "p5:group:WEALTH", "돈의 자리"), groupStatusCard(saju, "OUTPUT", "p5:group:OUTPUT", "표현의 자리")],
    extraZiwei: (chart, zk) => (["gwanrok", "jaebaek", "cheoni"] as const).map((id, i) => palaceCard(chart, zk, id, 2.1 - i * 0.1)).filter((x): x is CardDraft => Boolean(x)),
    extraMbti: (type, k) => [mbtiSignalCard(type, k, "jobs")].filter((x): x is CardDraft => Boolean(x)),
    selfFacets: CAREER_FACETS, maps: ["map:focus"],
    axis: axisFor(["work", "money", "study"], ["plan", "drive", "inq"], dims),
  });
  return { product: "career_money_study", m, plan: planPersonBook(m, dims, CAREER_SPEC, o), addendum: CAREER_ADDENDUM, facts: [] };
}

// ── 연애 · 결혼 · 자녀 ─────────────────────────────────
const LOVE_FACETS: readonly FacetId[] = ["check", "dist", "emp", "emo", "mood", "cope"];
/** K3 · 자녀 별(덕짱 답 2026-12-02): 배우자 별 = 남 재성 · 여 관성, 자녀 별 = 여 식상 · 남 관성. */
export const SPOUSE_GROUP = (g: "MALE" | "FEMALE") => (g === "MALE" ? "WEALTH" : "OFFICER");
export const CHILD_GROUP = (g: "MALE" | "FEMALE") => (g === "MALE" ? "OFFICER" : "OUTPUT");
function spousePalaceCard(m: { saju: PersonMaterial["saju"] }, k: ReturnType<typeof loadKnowledge>): CardDraft {
  const br = m.saju.pillars.day.branch as EarthlyBranch, f = k.features.get(`branch:${br}`) as unknown as { positionNuance?: { day?: string }; name?: string } | undefined;
  const dm = m.saju.pillars.day.stem as HeavenlyStem, main = HIDDEN_STEMS[br].find(h => h.kind === "MAIN")!.stem as HeavenlyStem;
  return { lens: "myeongri", key: "p5:spousePalace", name: `배우자 자리(일지 ${CH_KO[br]})`, where: `일주 지지 ${CH_KO[br]} — 일지는 배우자 자리, 본기는 일간에게 ${TEN_GOD_KO[getTenGod(dm, main)]}`, basis: { family: "spousePalace", branch: br }, tags: {}, strength: "medium", salience: 1.9,
    meaning: f?.positionNuance?.day ?? "", image: null, good: [], overuse: [], scenes: {}, source: { db: "knowledge-v5/myeongri(branch.positionNuance.day)", version: "p5-v1" } };
}
function childPlaceCard(m: { saju: PersonMaterial["saju"] }): CardDraft | null {
  const h = m.saju.pillars.hour; if (!h) return null;
  const dm = m.saju.pillars.day.stem as HeavenlyStem, main = HIDDEN_STEMS[h.branch as EarthlyBranch].find(x => x.kind === "MAIN")!.stem as HeavenlyStem;
  return { lens: "myeongri", key: "p5:childPlace", name: `자녀 자리(시주 ${["갑을병정무기경신임계"["甲乙丙丁戊己庚辛壬癸".indexOf(h.stem)]]}${CH_KO[h.branch]})`, where: `시주 — 천간 ${TEN_GOD_KO[getTenGod(dm, h.stem as HeavenlyStem)]} · 지지 본기 ${TEN_GOD_KO[getTenGod(dm, main)]}`, basis: { family: "childPlace" }, tags: {}, strength: "medium", salience: 1.5, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: { db: "engine(saju)", version: "p5-v1" } };
}
export const LOVE_SPEC: BookSpec = {
  summary: { title: "한눈에 보는 사랑하는 나", question: "한 줄로 말하면 어떤 사람과 어떻게 사랑하는 사람인가?(`[결론]` 줄 하나만)" },
  titles: { measure: "측정으로 본 사랑하는 나", myeongri: "명리로 본 사랑하는 나", ziwei: "자미두수로 본 사랑하는 나", mbti: "MBTI로 본 사랑하는 나", cross: "사랑에서 결이 겹치는 곳, 갈리는 곳" },
  lensQuestions: {
    measure: (_m, has) => [has(c => c.key === "map:attachment") && "가까운 관계 지도는 어디에 찍혔나?(유형 이름은 제목에만, 본문은 장면으로)", "확인 · 거리 · 공감 · 감정 가운데 가까운 사이에서 가장 뚜렷한 결은?", has(c => c.lens === "measureOthers") && "친구들이 본 가까운 사이의 당신은 어디가 다른가?"],
    myeongri: (m, has) => ["배우자 별과 배우자 자리는 어떤가?(남성은 재성 · 여성은 관성 — 카드 그대로)", has(c => /DOHWA|HONGYEOM|NYEONSAL/.test(c.key)) && "끌림의 별(도화 · 홍염)은?", has(c => c.key.startsWith("dayun:")) && "지금 대운에서 사랑하는 방식은 어떻게 보이나?(상대가 나타난다 · 끌린다는 말은 배우자 별 성별 규칙대로만, 시기 단정 없이)"],
    ziwei: (_m, has) => [has(c => c.key === "zw:palace:bucheo") && "부처궁(가까운 사람과의 시간)은?", has(c => c.key === "zw:palace:bokdeok") && "복덕궁(마음이 편한 방식)은?(deep 글감 없음 — 별의 궁 뜻과 궁 장면만)"],
    mbti: (_m, has) => ["유형의 사랑하는 결은?", has(c => c.basis.family === "mbtiLove") && "연애 신호(끌림 · 연락 · 밀고 당김)는?"],
  },
  consult: [
    { area: "love", title: "끌림과 시작: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것" },
    { area: "rel", title: "이어 가기와 다툼: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것" },
    { area: "mind", title: "나를 지키는 사랑: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것" },
  ],
  extra: [
    { id: "consult-together", title: "함께 사는 법(가정)", questions: ["함께 살게 된다면 잘 맞는 생활 방식은?(가정으로)", "부딪히기 쉬운 곳과 풀어 가는 법은?"], cards: m => m.cards.filter(c => c.key === "p5:spousePalace" || c.key === "map:attachment"), notes: ["결혼 여부는 입력에 없다. 「함께 살게 된다면」으로만 쓴다. 결혼 시기를 말하지 않는다."] },
    { id: "consult-child", exclusive: true, title: "아이가 생긴다면(가정)", questions: ["아이를 대하는 당신의 결은?(자녀 별 · 자녀 자리 · 자녀궁 카드 그대로)", "아이와 부딪히기 쉬운 곳과 풀어 가는 법은?"], cards: m => m.cards.filter(c => c.key === "p5:childStatus" || c.key === "p5:childPlace" || c.key === "zw:palace:janyeo"), notes: ["자녀가 있다고 쓰지 않는다. 「아이가 생긴다면」 가정으로만. 자녀 별은 성별로 다르다(여성 식상 · 남성 관성) — 카드 이름 그대로.", "MBTI 양육 글감은 지식 DB에 없다 — MBTI로 양육을 말하지 않는다."] },
  ],
};
const LOVE_ADDENDUM = `
# 이 책: 연애 · 결혼 · 자녀
- 연애 상태 · 결혼 여부 · 자녀 유무는 입력에 없다. 「만나는 사람이 생기면」「함께 살게 된다면」「아이가 생긴다면」처럼 가정으로 쓴다. 「연인에게」「배우자가」「아이가」처럼 있다고 놓고 쓰지 않는다.
- 배우자 별은 남성 재성 · 여성 관성, 자녀 별은 여성 식상 · 남성 관성이다. 카드 이름의 상태(있음 · 숨어 있음 · 없음) 그대로 쓰고, 없음을 「연애 · 결혼 · 출산을 못 한다」로 쓰지 않는다. 인연이 오는 시기 · 결혼 시기 · 상대의 생김새를 말하지 않는다.
- 끌림의 별(도화 · 홍염)은 매력의 결로만 쓰고 바람기 · 문란함으로 쓰지 않는다.`;

export function loveBook(person: PaidPerson, asOf: string, kv: string, dims: ReadonlyMap<string, readonly string[]>, o: PlanOptions = {}): ProductBook {
  const g = person.gender;
  const m = assemblePerson(person, asOf, kv, {
    core: c => c.basis.family === "dayMaster" || c.basis.family === "dayPillar" || c.key.startsWith("dayun:") || /^shinsal:(DOHWASAL|HONGYEOMSAL|TWELVE_NYEONSAL)$/.test(c.key) || c.key === `paid:tenGodBalance:${SPOUSE_GROUP(g)}:NONE`,
    myeongriPick: 7,
    extraMyeongri: ({ saju, k }) => [groupStatusCard(saju, SPOUSE_GROUP(g), "p5:spouseStatus", `배우자 별(${g === "MALE" ? "남성 명조 — 재성" : "여성 명조 — 관성"})`, 2), spousePalaceCard({ saju }, k), groupStatusCard(saju, CHILD_GROUP(g), "p5:childStatus", `자녀 별(${g === "MALE" ? "남성 명조 — 관성" : "여성 명조 — 식상"})`, 1.5), ...[childPlaceCard({ saju })].filter((x): x is CardDraft => Boolean(x))],
    extraZiwei: (chart, zk) => (["bucheo", "bokdeok", "janyeo"] as const).map((id, i) => palaceCard(chart, zk, id, 2.1 - i * 0.2)).filter((x): x is CardDraft => Boolean(x)),
    extraMbti: (type, k) => [mbtiSignalCard(type, k, "love")].filter((x): x is CardDraft => Boolean(x)),
    selfFacets: LOVE_FACETS, maps: ["map:attachment"],
    axis: axisFor(["love", "marriage", "relationships"], ["soc", "emp", "emo", "trust"], dims),
  });
  return { product: "love_marriage_child", m, plan: planPersonBook(m, dims, LOVE_SPEC, o), addendum: LOVE_ADDENDUM, facts: [] };
}
export const isP5Card = (c: PaidCard) => c.key.startsWith("p5:") || c.key.startsWith("zw:palace:") || /:(jobs|love)$/.test(c.key);

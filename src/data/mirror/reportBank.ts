/**
 * 결 보고서 문장 뱅크. 주 출처 = C 창 뱅크 v2(reportBankC.json, 원본 ~/Desktop/gyeol-review/credit-1130/report-bank/bank-v2.json 그대로 복사,
 *  작업 6 끝 2026-11-30 07:48 — 「미정비」 0칸). 고칠 문장은 아래 C_FIX 표에만 둔다.
 *  예외 — MAIN-05 직접 고침 3곳(덕짱 지시 「JSON을 바로 고침」, 맞춤법 쫓 → 좇 · 얻기 면만): facets.gain.high 「더 나아질 기회를 좇음」 ·
 *  facets.gain.bands 「기회를 좇기보다 고르는 쪽에 가까워요.」 · 「더 나아질 기회를 좇는 마음이 확실히 엔진처럼 돌고 있어요.」(「쫓길 수 있어요」 = 쫓기다 — 그대로). 원본과 이 3곳이 다르다.
 * v2는 변형이 객체({text, flags, changed, new, reason, orig})다. flags: friends(친구 언급 · 전제 — 일반 언급까지 잡아서 거르는 데 쓰지 않는다) · opp(반대쪽 전제) ·
 *  dup(같은 칸에서 뜻이 거의 같은 변형 번호, 1부터). 「미정비」 칸이 생기면 flags가 null이고 원문 그대로다.
 * 이 파일에는 C에 없는 칸만 둔다: 영역 표 · 요약 판정(이름이 같을 때 · 혼자) · 이름 한 줄 · 조용한 유머 · 금지 표현. 고르는 규칙은 src/lib/mirror/report.ts.
 */
import type { FacetId } from "./questions";
import bankC from "./reportBankC.json";

export const DOMAINS = [
  { key: "energy", area: "energy", title: "에너지", ask: "어디서 충전하고, 앞에 서나?", facets: ["soc", "lead"] },
  { key: "relation", area: "relation", title: "관계", ask: "사람을 어떻게 대하나?", facets: ["emp", "trust"] },
  { key: "work", area: "work", title: "일", ask: "일을 어떻게 해내나?", facets: ["plan", "drive"] },
  { key: "think", area: "thought", title: "생각", ask: "무엇에 끌리나?", facets: ["imag", "inq"] },
  { key: "mind", area: "mind", title: "마음", ask: "마음이 흔들릴 때는?", facets: ["emo", "worry"] },
] as const satisfies readonly { key: string; area: string; title: string; ask: string; facets: readonly [FacetId, FacetId] }[];
export type DomainKey = typeof DOMAINS[number]["key"];

// ── C 창 뱅크(형태만 적는다) ─────────────────────────────
export type Band5 = "0-19" | "20-39" | "40-59" | "60-79" | "80-100";
/** v2 변형 하나. flags가 null이면 「미정비」(원문 그대로, 지금 규칙으로만 거른다). */
export type Variant = { text: string; flags: { opp: boolean; friends: boolean; dup: readonly number[] } | null; changed?: boolean; new?: boolean; reason?: string; orig?: string };
type List = readonly Variant[];
type GapCell = { conclusion: List; interpret: List; tip: List };
export type BankC = {
  meta: { check: { failed: readonly { slot: string }[] }; v2: { unreviewed: readonly { path: string; why: string }[]; counts: Record<string, number> } };
  facets: Record<string, { name: string; bands: Record<Band5, { conclusion: List; strength: List; direct: List; tip: List }>; gap?: Record<"higher" | "lower", Record<"20-39" | "40+", GapCell>>; agree?: Record<"high" | "low", List> }>;
  areas: Record<string, { combos: Record<"HH" | "HL" | "LH" | "LL", List> }>;
  attach: Record<"secure" | "anxious" | "avoidant" | "fearful", { name: string; self: List; others: List; differ: List }>;
  humor: Record<"mood" | "cope" | "tease" | "selfdp", List>;
  adapt: Record<"high" | "low", List>;
  focus: Record<"aggressive" | "defensive" | "allround" | "easygoing", { name: string; variants: List }>;
  sense: Record<Band5, List>;
  mbti: Record<"EI" | "SN" | "TF" | "JP", Record<"same" | "opposite" | "slight", Record<"self" | "others", List>>>;
  verdict: List;
  johari: Record<"open" | "blind" | "hidden", List>;
};
/** 문장 덮어쓰기(덕짱 2-4 답): 칸 경로 · 변형 번호(1부터) · 바꿀 말 → 새 말. 바꿀 말이 없으면 불러올 때 멈춘다(뱅크를 다시 받으면 확인). */
export const C_FIX: readonly { path: string; n: number; from: string; to: string }[] = [
  { path: "facets.tease.agree.high", n: 2, from: "박제당했을 수 있는 친구들까지 인정한 셈이에요", to: "콕 찌르는 농담을 들어 본 친구들까지 인정한 셈이에요" },
];
function withFixes(raw: unknown): BankC {
  let root = raw as Record<string, unknown>;
  for (const fix of C_FIX) {
    const keys = fix.path.split(".");
    const copy = (node: Record<string, unknown>, i: number): Record<string, unknown> => {
      const k = keys[i], child = node[k];
      if (i < keys.length - 1) return { ...node, [k]: copy(child as Record<string, unknown>, i + 1) };
      const list = child as Variant[], v = list?.[fix.n - 1];
      if (!v?.text.includes(fix.from)) throw new Error(`C_FIX: ${fix.path}#${fix.n}에 「${fix.from}」 없음`);
      return { ...node, [k]: list.map((x, j) => (j === fix.n - 1 ? { ...x, text: x.text.split(fix.from).join(fix.to) } : x)) };
    };
    root = copy(root, 0);
  }
  return root as unknown as BankC;
}
export const C = withFixes(bankC);
/** C 자체 점검에서 떨어진 칸(⚠ 3칸): 쓰지 않는다. */
export const C_DROPPED: ReadonlySet<string> = new Set(C.meta.check.failed.map(f => f.slot));

/** 「미정비」 칸(C 창이 정비하지 못해 원문 그대로인 칸, 경로는 bank-v2 꼴 facets.worry.agree.high): 지금 규칙(거르기)으로만 쓴다. 작업 6 뒤 0칸. */
export const C_UNREVIEWED: readonly string[] = C.meta.v2.unreviewed.map(u => u.path);

// ── C에 없는 칸(내가 쓴 문장) ───────────────────────────
/** 유머 4면이 다 50 아래(C에 없는 칸). */
export const HUMOR_QUIET = { head: "웃기는 쪽보다 웃어 주는 쪽이에요.", strength: "남의 농담에 잘 웃어 주는 사람이라, 말하는 사람이 신나요.", direct: "다만 내 재밌는 면은 친한 사람만 알고 있을 수 있어요." } as const;

/** 요약 판정: 혼자(1호) · 두 이름이 같거나 이름이 아직 없을 때(C의 판정 틀은 두 이름이 다를 때만). */
export const VERDICT: Readonly<Record<"close" | "mixed" | "far", readonly [string, string]>> = {
  close: ["친구들이 나를 거의 그대로 보고 있어요.", "내가 아는 나와 친구들이 아는 나가 거의 겹쳐요."],
  mixed: ["대체로 비슷하게 보지만, 한두 군데는 확실히 다르게 봐요.", "큰 그림은 같은데, 몇 군데에서 친구들이 다른 장면을 봤어요."],
  far: ["나와 친구들이 꽤 다른 사람을 보고 있어요. 어느 쪽이 맞는지보다 왜 다른지가 재밌는 대목이에요.", "친구들 눈에 비친 나는 내가 아는 나와 꽤 달라요. 다른 장면을 봤다는 뜻이에요."],
};
export const SOLO_VERDICT: readonly [string, string] = ["스스로 본 나는 이렇게 생겼어요.", "내가 답한 85개로 그린 나예요."];

/** 보고서 본문에 나오면 안 되는 말(자동 점검). */
export const BANNED: readonly RegExp[] = [
  /검증된\s*심리\s*검사/, /MBTI\s*검사/, /에겐|테토/, /16\s*Personalities/i, /(중재자|옹호자|사색가|논리술사|통솔자|변론가|선도자|활동가|청렴결백|수호자|경영자|집정관|만능재주꾼|모험가|사업가|연예인)/,
  /반드시|무조건\s(?!쓸모)|틀림없이|확실히\s일어/, /우울|불안장애|장애가|정신병|ADHD/, /못생|뚱뚱|머리가 나쁘/, /\b(soc|lead|emp|trust|plan|drive|imag|inq|emo|worry|check|dist|mood|cope|tease|selfdp|adapt|gain|guard|sense)\b/,
  /n\/\(n\+1\)|가중\s*평균|100\s*−|\{이름|\{글자|\{나\}|\{남\}/, /은는|을를|이\(가\)|을\(를\)/,
];
/**
 * 명사 문장(명사 쪽 끝마다 · 균형가). 이름 아래 한 줄(R7 22.2b — report.ts nameLine)은 이 문장의 첫 문장 + 아래 덧붙임(NAME_ADDON)이다.
 * 둘째 문장은 어색한 짝(NAME_LINE_AVOID)일 때만 덧붙임 대신 쓴다. 균형가는 이 두 문장 그대로.
 */
export const NAME_LINE: Readonly<Record<string, string>> = {
  분위기메이커: "사람이 모이면 먼저 켜지는 쪽이에요. 자리가 조용하면 그게 신호예요.",
  관찰자: "말보다 보는 게 먼저인 사람이에요. 모임이 끝나면 누가 무슨 표정이었는지 기억해요.",
  대장: "정해야 할 순간을 오래 두지 않는 사람이에요. 다들 망설일 때 먼저 말이 나와요.",
  조력자: "앞보다 옆이 편한 사람이에요. 누가 빛날 때 그 뒤에는 대개 이런 사람이 있어요.",
  위로꾼: "이유보다 마음이 먼저 보이는 사람이에요. 고민 상담이 자주 들어오는 데는 이유가 있어요.",
  해결사: "고민을 들으면 머릿속에 벌써 방법이 떠오르는 사람이에요.",
  믿음꾼: "사람 말을 먼저 믿어 주는 사람이에요. 같이 일하면 편하다는 말을 들어요.",
  검증가: "믿기 전에 한 번 더 보는 사람이에요. 그래서 잘 속지 않아요.",
  설계자: "시작하기 전에 머릿속에 지도가 먼저 그려지는 사람이에요.",
  즉흥가: "계획보다 그 순간의 감이 빠른 사람이에요. 바뀐 일정에도 금방 올라타요.",
  완주자: "시작한 걸 끝까지 보는 사람이에요. 진 게임은 그냥 못 넘겨요.",
  산책자: "서두르지 않고 내 속도로 가는 사람이에요. 쉬는 날은 제대로 쉬어요.",
  몽상가: "머릿속에서는 세계관을 통째로 짓는 사람이에요. 끌리는 건 '왜'보다 '어떤 느낌'이에요.",
  현실가: "지금 눈앞에 있는 걸 정확히 보는 사람이에요. 쓸모를 먼저 따져요.",
  탐구자: "궁금한 건 끝까지 파야 직성이 풀리는 사람이에요.",
  실전파: "설명보다 손이 먼저 가는 사람이에요. 해 보면서 배워요.",
  "표정 부자": "기분이 얼굴에 바로 나오는 사람이에요. 그래서 거짓말은 잘 못해요.",
  포커페이스: "속이 출렁여도 겉은 잔잔한 사람이에요.",
  예보관: "안 될 경우까지 미리 그려 보는 사람이에요. 그래서 가방이 늘 무거워요.",
  낙천가: "일단 부딪혀 보는 사람이에요. 걱정은 일이 생기면 그때 해요.",
  균형가: "어느 쪽에도 크게 기울지 않는 사람이에요. 그래서 어떤 자리에서도 잘 섞여요.",
};
/**
 * 덧붙임 한 문장(R7 22.2b): 이름의 구절과 같은 면 · 같은 쪽(둘째로 먼 면의 끝)마다 하나 — 10면 × 높은 쪽 · 낮은 쪽 = 20문장, 20자 안팎 해요체.
 * 명사 문장의 첫 문장 뒤에 붙어 「명사 20 × 다른 면 끝 18 = 360」가지 한 줄이 된다. 그 끝의 두 구절(names.ts)과 같은 말을 되풀이하지 않는다.
 * R8 23.4: 같은 장면 · 같은 소재(메뉴 · 약속 · 단톡 · 여행 · 조별 과제 등)도 쓰지 않는다 — 9문장을 바꿨다(lead 둘은 설계 창 문장, report.test 소재 낱말 목록).
 *  바꾼 9문장은 다른 면 구절 · 덧붙임과도 소재가 겹치지 않게 골랐다(나 · 친구 이름 두 줄이 한 화면에 함께 나오므로).
 */
export const NAME_ADDON: Readonly<Partial<Record<FacetId, { high: string; low: string }>>> = {
  soc: { high: "혼자 있는 주말이 오히려 심심해요.", low: "낯선 자리에선 말수가 확 줄어요." },
  lead: { high: "일이 막히면 먼저 \"이렇게 하자\"를 꺼내요.", low: "앞장서기보다 정해진 길을 잘 따라가요." },
  emp: { high: "친구 생일은 잊지 않고 꼭 챙겨요.", low: "슬픈 영화에도 눈물이 잘 안 나요." },
  trust: { high: "처음 만난 사람에게도 경계가 적어요.", low: "친해지는 데 시간이 조금 걸려요." },
  plan: { high: "약속 장소엔 늘 10분 일찍 가 있어요.", low: "책상 정리는 마음먹은 날에만 해요." },
  drive: { high: "목표가 생기면 눈빛부터 달라져요.", low: "쉴 땐 아무것도 안 하고 푹 쉬어요." },
  imag: { high: "노트 귀퉁이는 늘 낙서로 가득해요.", low: "사진은 풍경보다 기록용으로 찍어요." },
  inq: { high: "새로 배운 얘기를 자주 꺼내요.", low: "박물관보다 체험관이 더 재밌어요." },
  emo: { high: "고맙다는 말을 아끼지 않아요.", low: "속얘기는 친한 한두 명에게만 해요." },
  worry: { high: "작은 실수도 자꾸 곱씹는 편이에요.", low: "지난 실수는 금방 털고 다음으로 가요." },
};
/**
 * 어색한 짝(R7 22.2b — NAME_AVOID와 같은 방법): 이 덧붙임(면 · 쪽) + 이 명사(면 · 쪽)가 만나면 덧붙임 대신 그 명사 문장의 둘째 문장을 쓴다.
 *  - 관찰자 「말보다 보는 게 먼저인 사람이에요.」 + 「새로 배운 얘기를 자주 꺼내요.」(뜻이 부딪힘)
 *  - 관찰자 「말보다 보는 게 먼저인 사람이에요.」 + 「일이 막히면 먼저 "이렇게 하자"를 꺼내요.」(뜻이 부딪힘 — R8 23.4 새 덧붙임)
 *  - 분위기메이커 「사람이 모이면 먼저 켜지는 쪽이에요.」 + 「친해지는 데 시간이 조금 걸려요.」(뜻이 부딪힘)
 *  - 즉흥가 「계획보다 그 순간의 감이 빠른 사람이에요.」 + 「앞장서기보다 정해진 길을 잘 따라가요.」(뜻이 부딪힘 — R8 23.4 새 덧붙임)
 *  R8 23.4: R7의 관찰자 + 「좋은 일은 숨기지 못하고 바로 말해요.」는 덧붙임이 「고맙다는 말을 아끼지 않아요.」로 바뀌어 부딪히지 않아 뺐다.
 */
export const NAME_LINE_AVOID: readonly { addon: readonly [FacetId, "high" | "low"]; noun: readonly [FacetId, "high" | "low"] }[] = [
  { addon: ["inq", "high"], noun: ["soc", "low"] },
  { addon: ["lead", "high"], noun: ["soc", "low"] },
  { addon: ["trust", "low"], noun: ["soc", "high"] },
  { addon: ["lead", "low"], noun: ["plan", "low"] },
];

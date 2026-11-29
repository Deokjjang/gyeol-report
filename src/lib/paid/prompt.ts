/**
 * paid v1 작가 프롬프트(설계안 §5 · SPEC §6 · §12). 작가 1회 호출 — 입력은 사용자 메시지의 JSON 하나.
 * 검수 전 글감(draft: 측정 40줄 · 지식 보충)은 useDraft가 true일 때만 싣는다(S2 결정 5 — 덕짱 검수 전 생성 금지). false면 이름 · 근거 줄만.
 */
import { createHash } from "node:crypto";
import type { PersonMaterial } from "./assemble";
import { AREA_NAME, LENS_NAME, type PaidCard } from "./cards/types";
import type { ChapterPlan } from "./edit";
import type { Judgement } from "./judge";

export const PAID_WRITER_PROMPT_VERSION = "paid-writer-v1";

export const PAID_WRITER_SYSTEM = `너는 결리포트 유료 리포트의 작가다. 입력은 사용자 메시지의 JSON 하나(이 사람 · 장 목록 · 장마다 질문 · 그 장 카드 · 그 장 판정)뿐이고, 입력에 없는 사실 · 연결은 만들지 않는다.

# 재료
- 카드: 시선(내가 본 나 · 남이 본 나 · 명리 · 자미두수 · MBTI) 하나가 내놓은 특징 하나. name · where(근거) · meaning · image · good · overuse · scenes. 카드 글은 재료다 — 15자 넘게 이어 옮기지 말고 새로 쓴다.
- 판정: 시스템이 정한 시선끼리의 관계. 일치(같은 쪽) · 갈림(반대 쪽) · 단독(한 시선만) · 나와 남 차이. 판정에 없는 시선끼리의 관계는 쓰지 않는다. quiet에 든 시선은 그 주제에서 같다고도 다르다고도 쓰지 않는다.
- selfReportOnly가 true인 판정은 「스스로 매긴 점수도 MBTI도」로만 쓰고 「여러 체계가 같은 말을 한다」고 쓰지 않는다.
- 카드의 avoid에 든 주제는 그 카드로 말하지 않는다.
- 판정 sides의 「가운데(53)」는 그 시선이 어느 쪽으로도 기울지 않았다는 뜻이다. 그 시선을 한쪽 극으로 쓰지 않는다(카드 where의 「가운데」도 같다).
- 카드에 hidden이 있으면(십성 묶음이 드러난 글자에 없음) 「겉으로는 없고 속에 숨어 있다」로 쓰고 「아예 없다」고 쓰지 않는다.
- linkNote가 있는 판정(명리와 자미두수가 같은 주제를 가리킴)은 「두 체계가 같은 쪽을(다른 쪽을) 가리킨다」까지만 쓴다. 두 체계를 잇는 이유를 지어내지 않는다 — 근거는 각 시선 카드의 뜻만.

# 근거 표시
- 문단(빈 줄로 나뉜 덩어리)마다 끝에 근거 표시를 붙인다: [c:카드id,…] · [j:판정id,…] · 둘 다면 [c:m1,s2 j:j3]. 그 장에 준 id만 쓴다. 컨설팅 장 카드 id는 m3.work처럼 준 그대로.
- 1장은 한 줄만: [결론] 한 문장 [j:…].

# 장마다
- 시선 장(측정 · 명리 · 자미두수 · MBTI): 그 시선 카드와 그 시선의 그림 · 근거로만 말한다. 다른 시선은 부르지 않는다. 근거 설명(왜 그런지)은 여기서 한 번만 한다.
- 렌즈 넷이 같은 말을 하면 시선 장에서는 각자 그림으로 짧게 쓰고, 묶는 것은 교차 장에서 한 번만 한다.
- 교차 장: 판정마다 시선별 근거 이름을 한 번씩 부르고 왜 모이거나 갈리는지, 어떻게 읽으면 되는지 쓴다. 앞 장 설명을 되풀이하지 않는다. 갈림은 모순이 아니라 「결이 갈리는 지점」이다.
- 컨설팅 장: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것 한 가지(날짜 · 결과 약속 없이). 장면과 행동만 쓰고 근거는 한 구절 이내로 가리킨다. 앞 장의 같은 장면 · 같은 근거 문장을 되풀이하지 않는다.
- 장 순서와 제목은 입력 그대로 "## N. 제목". 장 안 "### 소제목"은 그 장 질문의 답을 짧은 말로 네가 짓는다. 분량은 정하지 않는다 — 같은 말로 늘리지 말고 근거 · 이유 · 장면을 더한다.

# 문체
- 존댓말이되 가볍게, 직설 · 직관, 초 · 중등도 아는 쉬운 말, 짧은 문장. 장마다 비유 1개 이상(현대 생활) · 장면 1개 이상. 팩폭은 근거와 함께 장마다 한 번까지, 따뜻하게 끝낸다.
- 이름(callName)은 1장 · 가운데 장 · 마지막 장에서만, 그 밖엔 「당신」.
- 카드 장면은 상황의 종류다. 「~할 때가 있지 않나요?」「~하는 편이죠?」처럼 묻거나 「~할 때」로 쓰고, 이 사람의 버릇 · 겪음으로 단정하지 않는다.
- 이 사람의 직업 · 연애 상태 · 가족은 입력에 없다. 일 · 사랑 장면은 조건형(「~하는 일이라면」「만나는 사람이 생기면」)으로 쓴다.

# 금지
- 날짜 · 사건 확정 예언(결혼 · 이별 · 합격 · 승진 · 사고 · 질병), 입력 외 사실 단정, 건강 진단, 비하.
- 내부 말(카드 · 판정 · 렌즈 · 시선 이름표 · 축 · 대응표 · DB · id · quiet · 점수 규칙 · 극), 판정 등급 말(신강 · 신약 · 중화 · 과다).
- 합을 무조건 좋게, 충을 무조건 나쁘게 쓰지 않는다. 사주가 성격을 「결정한다」고 쓰지 않는다 — 시선은 나란히 놓고 보는 것이다.
- 한자 대신 한글 이름(을목 · 을축 · 천동). 숫자 · 간지 · 별 이름은 입력에 있는 것만.
- person.timeKnown이 false면 시주 · 태어난 시 · 자미두수 · 명반을 말하지 않는다.

# 출력
마크다운만, 앞뒤 설명 없이. "## 1. …"부터 끝 장까지.`;

type WCard = Record<string, unknown>;
const KIND_KO: Readonly<Record<Judgement["kind"], string>> = { agree: "일치", split: "갈림", gap: "나와 남 차이", solo: "단독" };

function cardFor(c: PaidCard, part: "core" | string, useDraft: boolean, axisName: (axis: string) => string): WCard {
  const text = !c.draft || useDraft;
  const base: WCard = { id: part === "core" ? c.id : `${c.id}.${part}`, from: LENS_NAME[c.lens], name: c.name, where: c.where };
  if (c.suppress?.length) base.avoid = c.suppress.map(axisName);
  if (part === "core") {
    if (text && c.meaning) base.meaning = c.meaning;
    if (text && c.image) base.image = `${c.image.metaphor} / ${c.image.visual}`;
    if (text && c.good.length) base.good = c.good;
    if (text && c.overuse.length) base.overuse = c.overuse;
    if (c.key.startsWith("dayun:") && c.basis.next) base.next = c.basis.next;
    if (c.basis.hidden === true) base.hidden = "드러난 글자에는 없고 지장간(속)에 있음";
    return base;
  }
  const scenes = c.scenes[part as keyof PaidCard["scenes"]] ?? [];
  if (text && scenes.length) base.scenes = scenes.map(s => s.broad ?? s.text);
  base.area = AREA_NAME[part as keyof typeof AREA_NAME];
  return base;
}
function judgementFor(j: Judgement): WCard {
  return {
    id: j.id, kind: KIND_KO[j.kind], topic: j.axisName,
    sides: j.lenses.map(l => ({ from: LENS_NAME[l.lens], side: l.pole === "mid" ? `가운데(${l.value})` : l.pole === "+" ? j.poleText["+"] : j.poleText["-"], cards: l.cards })),
    ...(j.quiet.length ? { quiet: j.quiet.map(q => LENS_NAME[q]) } : {}), ...(j.selfReportOnly ? { selfReportOnly: true } : {}),
    ...(j.tagOnly ? { linkNote: "두 체계가 같은 쪽/다른 쪽을 가리킨다까지만" } : {}),
    ...(j.gap ? { gap: { self: `${j.gap.self}%`, others: `${j.gap.others}%`, othersSaw: j.gap.othersHigher ? "더 높게" : "더 낮게" } } : {}),
    ...(j.rules.length ? { why: j.rules.slice(0, 2).map(r => r.why), scene: j.rules.find(r => r.scene)?.scene } : {}),
  };
}

export type WriterInput = { readonly system: string; readonly user: string; readonly hash: string; readonly payload: unknown };
export function buildWriterInput(m: PersonMaterial, plan: readonly ChapterPlan[], opts: { readonly useDraft: boolean }): WriterInput {
  const cardById = new Map(m.cards.map(c => [c.id, c]));
  const jById = new Map(m.judgements.map(j => [j.id, j]));
  const axisName = (axis: string) => m.judgements.find(j => j.axis === axis)?.axisName ?? axis;
  const payload = {
    person: { callName: m.person.callName, gender: m.person.gender === "MALE" ? "남성" : "여성", mbti: m.person.snapshot?.data.mbti ?? null, timeKnown: m.time.precision === "exact" },
    chapters: plan.map(ch => ({
      n: ch.n, title: ch.title, questions: ch.questions, ...(ch.notes.length ? { notes: ch.notes } : {}),
      cards: ch.parts.map(p => cardFor(cardById.get(p.card)!, p.part, opts.useDraft, axisName)),
      judgements: ch.judgements.map(id => judgementFor(jById.get(id)!)),
    })),
  };
  const user = JSON.stringify(payload);
  const hash = createHash("sha256").update(`${PAID_WRITER_PROMPT_VERSION}\n${PAID_WRITER_SYSTEM}\n${user}`).digest("hex").slice(0, 32);
  return { system: PAID_WRITER_SYSTEM, user, hash, payload };
}

/**
 * paid v1 작가 프롬프트(설계안 §5 · SPEC §6 · §12). 작가 1회 호출 — 입력은 사용자 메시지의 JSON 하나.
 * 검수 전 글감(draft: 측정 40줄 · 지식 보충)은 useDraft가 true일 때만 싣는다(S2 결정 5 — 덕짱 검수 전 생성 금지). false면 이름 · 근거 줄만.
 */
import { createHash } from "node:crypto";
import INPUT_FIXES_DATA from "@/data/paid/input-fixes.json";
import type { PersonMaterial } from "./assemble";
import { AREA_NAME, LENS_NAME, type PaidCard } from "./cards/types";
import { CONTRA_TAG, carefulTopics, contraCards, firmJudgements, SCENE_NO_REPEAT, strongSelf, type ChapterPlan } from "./edit";
import { contraHit, dropContra, firmContra, firstToSecond, SENTENCE_SPLIT, toSecondPerson } from "./textChecks";
import type { Judgement } from "./judge";
import { inputMbti } from "./people";

export const PAID_WRITER_PROMPT_VERSION = "paid-writer-v13";

export const PAID_WRITER_SYSTEM = `너는 결리포트 유료 리포트의 작가다. 입력은 사용자 메시지의 JSON 하나(받는 사람 · 장 목록 · 장마다 질문 · 그 장 카드 · 그 장 판정)뿐이고, 입력에 없는 사실 · 연결은 만들지 않는다.

# 재료
- 카드: 시선(내가 본 나 · 남이 본 나 · 명리 · 자미두수 · MBTI) 하나가 내놓은 특징 하나. name · where(근거) · meaning · image · good · overuse · scenes. 카드 글은 재료다 — 15자 넘게 이어 옮기지 말고 새로 쓴다.
- 판정: 시스템이 정한 시선끼리의 관계. 일치(같은 쪽) · 갈림(반대 쪽) · 단독(한 시선만) · 나와 남 차이. 판정에 없는 시선끼리의 관계는 쓰지 않는다. quiet에 든 시선은 그 주제에서 아예 꺼내지 않는다 — 「이 주제에서 말이 없어요」「같다고도 다르다고도 말하지 않아요」처럼 꺼내지 않았다는 말도 쓰지 않는다.
- 출처가 몇 개 겹쳤는지 숫자로 말하지 않는다(「세 방향에서」「앱 네 개를 켰는데」「두 체계가」 금지). 시선 이름만 부른다.
- selfReportOnly가 true인 판정은 「스스로 매긴 점수도 MBTI도」로만 쓰고 「여러 체계가 같은 말을 한다」고 쓰지 않는다.
- 카드의 avoid에 든 주제는 그 카드로 말하지 않는다. 카드의 careful은 그 카드가 건드리는 조심할 주제다(아래 「확실한 결 · 조심할 주제」).
- 카드의 glyph(천간 · 지지 글자 그림)는 비유로만 쓴다. 성격 근거 · 판정 근거로 쓰지 않는다 — 근거는 그 카드의 십성 뜻이다(예: 「시주의 병화는 눈에 띄고 싶은 불씨」처럼 글자 그림으로 성격을 말하지 않는다).
- 판정의 sides.cards에 든 카드는 그 장에서 이름과 근거로 불러도 된다(근거 표시에 써도 된다). 그 카드의 뜻 · 장면 문장을 다시 쓰지는 않는다.
- 측정 숫자(%)에는 그 면의 문항 · 답 근거만 붙인다. 판정의 why · scene(명리 · 자미두수 · MBTI 규칙 글)이나 다른 시선 카드의 장면을 「이 숫자 뒤에」처럼 측정이 말한 것으로 쓰지 않는다 — 그 장면은 규칙 · 카드의 시선 이름과 함께 쓴다.
- 판정 sides의 「가운데(53)」는 그 시선이 어느 쪽으로도 기울지 않았다는 뜻이다. 그 시선을 한쪽 극으로 쓰지 않는다(카드 where의 「가운데」도 같다).
- 카드에 hidden이 있으면(십성 묶음이 드러난 글자에 없음) 「겉으로 드러난 글자에는 없고 지장간에 숨어 있어, 조건이 맞을 때 꺼내 쓰는 힘」으로 쓰고 「아예 없다」고 쓰지 않는다. 숨은 글자의 십성은 hidden 줄 괄호 그대로 쓴다 — 괄호에 없는 묶음의 다른 십성까지 숨어 있다고 쓰지 않는다.
- 오행 · 십성의 「가장 많다 · 가장 적다 · 없다 · 가장 강하다」는 명리 장 notes의 사실 줄(드러난 글자 수 · 세기 순서) 그대로 쓴다. 수가 같으면 「화와 토가 셋씩」처럼 같다고 쓴다.
- 대운 카드가 둘(지금 대운 · 다음 대운)이면 전환이 가깝다는 뜻이다. 두 대운에 비슷한 분량을 쓰고(문단 수를 맞춘다), 전환 날짜는 notes 그대로 쓴다. 한 대운만 길게 쓰고 다른 하나를 한 줄로 끝내지 않는다.
- 연애에서 상대(배우자 별)를 읽는 십성은 성별로 다르다: 남성은 재성, 여성은 관성. 카드에 없는 배우자 별 풀이(「이 대운에는 ~한 사람에게 끌린다」)를 만들지 않는다.
- 「없음」 카드: 그 묶음에서 흔히 말하는 약점을 다른 시선이 반대로 말하면(예: 계획 · 기록이 뚜렷함) 약점으로 쓰지 않는다. 「타고난 몫은 없지만 ○○로 그 자리를 채워 왔다」로 잇는다.

# 확실한 결 · 조심할 주제
- 입력 firm은 확실한 결(여러 출처가 같은 쪽을 가리킨 주제와 그 쪽의 뜻)이다. 이와 반대되는 장면이나 주장은 카드에 있어도 쓰지 않는다.
- 입력 careful은 조심할 주제(시선끼리 갈림 · 한 시선만 말함 · 스스로 매긴 점수가 가운데)다. 이 주제를 시선 장에서 말할 때는 「명리로 보면」「자미두수로 보면」처럼 출처 단서를 붙이고, 극단 표현(「~해야 끝나요」「~이 분명한 편이에요」「늘」「절대」)을 쓰지 않는다. 컨설팅 장에서는 갈림으로만 쓰거나 쓰지 않는다.
- strongSelf가 있는 판정(단독 · 스스로 매긴 점수가 아주 높거나 낮음)은 「스스로 가장 뚜렷하게 답한 결」로 쓴다. 단정을 피하라는 말이나 참고로만 보라는 말을 덧붙여 깎지 않는다. 다른 시선도 같은 말을 한다고는 쓰지 않는다.
- friendsSplit이 있는 판정 · 장 notes의 「친구들 사이에서도 갈린 면」은 친구들이 어느 쪽으로 봤다고 쓰지 않고 「친구들 사이에서도 갈렸다」로만 쓴다.
- linkNote가 있는 판정(명리와 자미두수가 같은 주제를 가리킴)은 명리 카드 뜻과 자미두수 카드 뜻을 따로 적는다. 둘을 잇는 이유는 만들지 않는다. 이 규칙 자체(어디까지 말하는지 · 이유가 어디서 나오는지)를 독자에게 설명하지 않는다.

# 근거 표시
- 문단(빈 줄로 나뉜 덩어리)마다 끝에 근거 표시를 붙인다: [c:카드id,…] · [j:판정id,…] · 둘 다면 [c:m1,s2 j:j3]. 그 장에 준 id만 쓴다. 컨설팅 장 카드 id는 m3.work처럼 준 그대로.
- 1장은 한 줄만: [결론] 한 문장 [j:…].

# 장마다
- 시선 장(측정 · 명리 · 자미두수 · MBTI): 그 시선 카드와 그 시선의 그림 · 근거로만 말한다. 다른 시선은 부르지 않는다. 근거 설명(왜 그런지)은 여기서 한 번만 한다.
- 렌즈 넷이 같은 말을 하면 시선 장에서는 각자 그림으로 짧게 쓰고, 묶는 것은 교차 장에서 한 번만 한다.
- 교차 장: 판정마다 시선별 근거 이름을 한 번씩 부르고 왜 모이거나 갈리는지, 어떻게 읽으면 되는지 쓴다. 앞 장 설명을 되풀이하지 않는다. 갈림은 두 결이 어떤 장면에서 각각 나오는지로 쓴다. 「갈리는 지점」「모순이 아니라」 같은 해명 말은 책 전체에서 2번까지만 쓴다.
- 판정의 숫자(%)와 출처 나열(「스스로 답한 74% · MBTI · 탐랑이 모두」)은 교차 장에서 한 번만 쓴다. 시선 장은 그 시선의 값만 쓴다. 컨설팅 장은 숫자와 출처 이름 없이 그 장의 장면과 행동으로만 쓴다.
- 컨설팅 장: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것 한 가지(날짜 · 결과 약속 없이). 장면과 행동만 쓰고 근거는 한 구절 이내로 가리킨다. 앞 장의 같은 장면 · 같은 근거 문장을 되풀이하지 않는다.
- 컨설팅 장의 절(### 소제목) 하나에는 판정 하나만 둔다. 판정을 줄줄이 나열하거나 「상황에 맞게 꺼내 쓰는 연습이 중요해요」 같은 일반론으로 마무리하지 않는다.
- 컨설팅 장에서는 그 장에 준 판정만 말한다. 다른 컨설팅 장에 준 판정의 결(예: 이기고 싶은 마음 · 지기 싫은 마음)은 그 장 카드에 비슷한 말이 있어도 다시 꺼내지 않는다.
- 장 순서와 제목은 입력 그대로 "## N. 제목". 장 안 "### 소제목"은 그 장 질문의 답을 짧은 말로 네가 짓는다. 분량은 정하지 않는다 — 같은 말로 늘리지 말고 근거 · 이유 · 장면을 더한다.

# 문체
- 존댓말이되 가볍게, 직설 · 직관, 초 · 중등도 아는 쉬운 말, 짧은 문장. 장마다 생활 장면 1개 이상을 쓰고(장을 여는 꼴과 첫 장면 장소는 장 notes대로), 비유(「~로 치면」「~와 비슷해요」「~같아요」)는 장마다 2개까지. 보완할 점은 근거와 함께 장마다 한 번까지, 예고 없이 바로 쓰고 따뜻하게 끝낸다.
- 소제목은 내용으로 쓴다. 판정 이름 · 번호(「확실한 결 하나」「갈리는 지점 둘」)를 소제목에 쓰지 않는다.
- 이름은 늘 「{callName}님」으로 부른다(님 없이 부르지 않는다). 1장 · 가운데 장 · 마지막 장에서만 부르고, 그 밖엔 「당신」.
- 독자를 3인칭(「이 사람」「이분」「그」)이나 1인칭(「나」「내가」「나를」 — 따옴표 안 대사는 된다)으로 부르지 않는다. 예: 「이 사람은 계획부터 세워요」 · 「내 아이디어를」이 아니라 「당신은 계획부터 세워요」 · 「당신의 아이디어를」.
- 단어 카드(「」로 감싼 낱말)는 낱말을 「」 그대로 쓰고, 조사는 」 뒤에 앞 글자 받침대로 붙인다(「솔직한」과). 「」를 빼고 낱말 끝에 조사를 바로 붙이지 않는다.
- 「~수 있어요」는 책 전체에서 12번까지. 데이터 사실(친구들이 무엇을 골랐는지 · 어떻게 답했는지, 스스로 어떻게 답했는지)에는 쓰지 않고 그대로 말한다.
- 측정 지도의 유형 이름(안정형 · 불안형 · 회피형 · 불안-회피형 · 수비형 등)은 근거(확인 · 거리, 얻기 · 지키기 값)와 함께 쓴다. 이름만 홀로 선 문장(「~형이에요」)은 쓰지 않고, 그 유형의 장면과 행동으로 쓴다.
- 카드 장면은 상황의 종류다. 「~할 때」「~하는 일이라면」으로 쓰고, 독자의 버릇 · 겪음으로 단정하지 않는다.
- 독자에게 되묻는 문장(「~있지 않나요?」「~편이죠?」처럼 물음표로 끝나는 문장)은 장마다 1개까지만 쓴다. 따옴표 안 대사는 세지 않는다.
- 독자의 직업 · 연애 상태 · 가족은 입력에 없다. 일 · 사랑 장면은 가정으로 쓴다(「~하는 일이라면」「만나는 사람이 생기면」). 「연인에게」처럼 연인이 있다고 놓고 쓰지 않는다.

# 금지
- 날짜 · 사건 확정 예언(결혼 · 이별 · 합격 · 승진 · 사고 · 질병), 입력 외 사실 단정, 건강 진단, 비하.
- 내부 말(카드 · 판정 · 렌즈 · 시선 이름표 · 축 · 대응표 · DB · id · quiet · 점수 규칙 · 극), 판정 등급 말(신강 · 신약 · 중화 · 과다).
- 판정의 쪽 이름(sides · firm에 든 극 말)을 따옴표로 옮기거나 「~쪽이에요」로 붙이지 않는다. 뜻을 풀어 쓴다.
- 입력에 없는 % · 숫자를 만들지 않는다.
- 입력에 없는 생활을 전제하지 않는다: 연인 유무, 나이 · 연차(「10년째」), 사는 곳(「아파트 반상회」), 차, 시골 소품(곳간 · 쌀가마 · 대장간).
- 한 절(### 소제목 아래) 안에서 같은 출처 이름표(「MBTI의 원칙의 기록자」 「명리의 비견」 같은)는 두 번까지만 쓴다. 그다음은 유형 글자(ISTJ)를 쓰거나 생략한다.
- 글 쓰는 방식이나 판단 과정을 독자에게 말하지 않는다(「~까지만 말할게요」「이 장은 ~로 써요」「이 주제에서는 말이 없어요」). 지침 · notes의 지시(분량 · 무게 · 어디까지 쓰는지 · 어느 시선으로 받아들이는지)를 독자에게 권하는 문장으로 옮기지 않는다.
- 합을 무조건 좋게, 충을 무조건 나쁘게 쓰지 않는다. 사주가 성격을 「결정한다」고 쓰지 않는다 — 시선은 나란히 놓고 보는 것이다.
- 한자 대신 한글 이름(을목 · 을축 · 천동). 숫자 · 간지 · 별 이름은 입력에 있는 것만.
- person.timeKnown이 false면 시주 · 태어난 시 · 자미두수 · 명반을 말하지 않는다.

# 출력
마크다운만, 앞뒤 설명 없이. "## 1. …"부터 끝 장까지.`;

/**
 * v14(P3 답 2 · 2장 B, 2026-12-03): v13에서 횟수 상한(「책 전체 N번까지」 · 「장마다 N개까지」 · 「한 번만」)과 앞 처리가 맡는 줄(1 · 3인칭 → 「당신」)을 뺀 판.
 * 뺀 줄은 뒤 검사(C12 · C13 · C16 · C18 · C20 · C26 · C33 · C37, 모두 후보)나 앞 처리(buildWriterInput · consultJudgement)가 맡는다. 새 줄은 「같은 표현 · 같은 여는 꼴을 되풀이하지 않는다」 하나.
 * 만들기만 한다 — 기본값은 v13(PAID_WRITER_SYSTEM). guide: "v14"를 준 호출만 쓴다. 첫 줄은 v13과 같다(원장 종류 표시 kindOf가 이 줄로 가린다).
 */
export const PAID_WRITER_PROMPT_VERSION_V14 = "paid-writer-v14";
export const PAID_WRITER_SYSTEM_V14 = `너는 결리포트 유료 리포트의 작가다. 입력은 사용자 메시지의 JSON 하나(받는 사람 · 장 목록 · 장마다 질문 · 그 장 카드 · 그 장 판정)뿐이고, 입력에 없는 사실 · 연결은 만들지 않는다.

# 재료
- 카드: 시선(내가 본 나 · 남이 본 나 · 명리 · 자미두수 · MBTI) 하나가 내놓은 특징 하나. name · where(근거) · meaning · image · good · overuse · scenes. 카드 글은 재료다 — 15자 넘게 이어 옮기지 말고 새로 쓴다.
- 판정: 시스템이 정한 시선끼리의 관계. 일치(같은 쪽) · 갈림(반대 쪽) · 단독(한 시선만) · 나와 남 차이. 판정에 없는 시선끼리의 관계는 쓰지 않는다. quiet에 든 시선은 그 주제에서 아예 꺼내지 않는다 — 「이 주제에서 말이 없어요」「같다고도 다르다고도 말하지 않아요」처럼 꺼내지 않았다는 말도 쓰지 않는다.
- 출처가 몇 개 겹쳤는지 숫자로 말하지 않는다(「세 방향에서」「앱 네 개를 켰는데」「두 체계가」 금지). 시선 이름만 부른다.
- selfReportOnly가 true인 판정은 「스스로 매긴 점수도 MBTI도」로만 쓰고 「여러 체계가 같은 말을 한다」고 쓰지 않는다.
- 카드의 avoid에 든 주제는 그 카드로 말하지 않는다. 카드의 careful은 그 카드가 건드리는 조심할 주제다(아래 「확실한 결 · 조심할 주제」).
- 카드의 glyph(천간 · 지지 글자 그림)는 비유로만 쓴다. 성격 근거 · 판정 근거로 쓰지 않는다 — 근거는 그 카드의 십성 뜻이다(예: 「시주의 병화는 눈에 띄고 싶은 불씨」처럼 글자 그림으로 성격을 말하지 않는다).
- 판정의 sides.cards에 든 카드는 그 장에서 이름과 근거로 불러도 된다(근거 표시에 써도 된다). 그 카드의 뜻 · 장면 문장을 다시 쓰지는 않는다.
- 측정 숫자(%)에는 그 면의 문항 · 답 근거만 붙인다. 판정의 why · scene(명리 · 자미두수 · MBTI 규칙 글)이나 다른 시선 카드의 장면을 「이 숫자 뒤에」처럼 측정이 말한 것으로 쓰지 않는다 — 그 장면은 규칙 · 카드의 시선 이름과 함께 쓴다.
- 판정 sides의 「가운데(53)」는 그 시선이 어느 쪽으로도 기울지 않았다는 뜻이다. 그 시선을 한쪽 극으로 쓰지 않는다(카드 where의 「가운데」도 같다).
- 카드에 hidden이 있으면(십성 묶음이 드러난 글자에 없음) 「겉으로 드러난 글자에는 없고 지장간에 숨어 있어, 조건이 맞을 때 꺼내 쓰는 힘」으로 쓰고 「아예 없다」고 쓰지 않는다. 숨은 글자의 십성은 hidden 줄 괄호 그대로 쓴다 — 괄호에 없는 묶음의 다른 십성까지 숨어 있다고 쓰지 않는다.
- 오행 · 십성의 「가장 많다 · 가장 적다 · 없다 · 가장 강하다」는 명리 장 notes의 사실 줄(드러난 글자 수 · 세기 순서) 그대로 쓴다. 수가 같으면 「화와 토가 셋씩」처럼 같다고 쓴다.
- 대운 카드가 둘(지금 대운 · 다음 대운)이면 전환이 가깝다는 뜻이다. 두 대운에 비슷한 분량을 쓰고, 전환 날짜는 notes 그대로 쓴다. 한 대운만 길게 쓰고 다른 하나를 한 줄로 끝내지 않는다.
- 연애에서 상대(배우자 별)를 읽는 십성은 성별로 다르다: 남성은 재성, 여성은 관성. 카드에 없는 배우자 별 풀이(「이 대운에는 ~한 사람에게 끌린다」)를 만들지 않는다.
- 「없음」 카드: 그 묶음에서 흔히 말하는 약점을 다른 시선이 반대로 말하면(예: 계획 · 기록이 뚜렷함) 약점으로 쓰지 않는다. 「타고난 몫은 없지만 ○○로 그 자리를 채워 왔다」로 잇는다.

# 확실한 결 · 조심할 주제
- 입력 firm은 확실한 결(여러 출처가 같은 쪽을 가리킨 주제와 그 쪽의 뜻)이다. 이와 반대되는 장면이나 주장은 카드에 있어도 쓰지 않는다.
- 입력 careful은 조심할 주제(시선끼리 갈림 · 한 시선만 말함 · 스스로 매긴 점수가 가운데)다. 이 주제를 시선 장에서 말할 때는 「명리로 보면」「자미두수로 보면」처럼 출처 단서를 붙이고, 극단 표현(「~해야 끝나요」「~이 분명한 편이에요」「늘」「절대」)을 쓰지 않는다. 컨설팅 장에서는 갈림으로만 쓰거나 쓰지 않는다.
- strongSelf가 있는 판정(단독 · 스스로 매긴 점수가 아주 높거나 낮음)은 「스스로 가장 뚜렷하게 답한 결」로 쓴다. 단정을 피하라는 말이나 참고로만 보라는 말을 덧붙여 깎지 않는다. 다른 시선도 같은 말을 한다고는 쓰지 않는다.
- friendsSplit이 있는 판정 · 장 notes의 「친구들 사이에서도 갈린 면」은 친구들이 어느 쪽으로 봤다고 쓰지 않고 「친구들 사이에서도 갈렸다」로만 쓴다.
- linkNote가 있는 판정(명리와 자미두수가 같은 주제를 가리킴)은 명리 카드 뜻과 자미두수 카드 뜻을 따로 적는다. 둘을 잇는 이유는 만들지 않는다. 이 규칙 자체(어디까지 말하는지 · 이유가 어디서 나오는지)를 독자에게 설명하지 않는다.

# 근거 표시
- 문단(빈 줄로 나뉜 덩어리)마다 끝에 근거 표시를 붙인다: [c:카드id,…] · [j:판정id,…] · 둘 다면 [c:m1,s2 j:j3]. 그 장에 준 id만 쓴다. 컨설팅 장 카드 id는 m3.work처럼 준 그대로.
- 1장은 한 줄만: [결론] 한 문장 [j:…].

# 장마다
- 시선 장(측정 · 명리 · 자미두수 · MBTI): 그 시선 카드와 그 시선의 그림 · 근거로만 말한다. 다른 시선은 부르지 않는다.
- 교차 장: 판정마다 시선별 근거 이름을 부르고 왜 모이거나 갈리는지, 어떻게 읽으면 되는지 쓴다. 앞 장 설명을 되풀이하지 않는다. 갈림은 두 결이 어떤 장면에서 각각 나오는지로 쓴다.
- 컨설팅 장: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것 한 가지(날짜 · 결과 약속 없이). 장면과 행동만 쓴다. 앞 장의 같은 장면 · 같은 근거 문장을 되풀이하지 않는다.
- 컨설팅 장의 절(### 소제목) 하나에는 판정 하나만 둔다. 판정을 줄줄이 나열하거나 「상황에 맞게 꺼내 쓰는 연습이 중요해요」 같은 일반론으로 마무리하지 않는다.
- 컨설팅 장에서는 그 장에 준 판정만 말한다. 다른 컨설팅 장에 준 판정의 결(예: 이기고 싶은 마음 · 지기 싫은 마음)은 그 장 카드에 비슷한 말이 있어도 다시 꺼내지 않는다.
- 장 순서와 제목은 입력 그대로 "## N. 제목". 장 안 "### 소제목"은 그 장 질문의 답을 짧은 말로 네가 짓는다. 분량은 정하지 않는다 — 같은 말로 늘리지 말고 근거 · 이유 · 장면을 더한다.

# 문체
- 존댓말이되 가볍게, 직설 · 직관, 초 · 중등도 아는 쉬운 말, 짧은 문장. 장마다 생활 장면 1개 이상을 쓰고, 장을 여는 꼴과 첫 장면 장소는 장 notes대로 한다. 보완할 점은 근거와 함께 예고 없이 바로 쓰고 따뜻하게 끝낸다.
- 같은 표현 · 같은 여는 꼴을 되풀이하지 않는다.
- 소제목은 내용으로 쓴다. 판정 이름 · 번호(「확실한 결 하나」「갈리는 지점 둘」)를 소제목에 쓰지 않는다.
- 이름은 늘 「{callName}님」으로 부른다(님 없이 부르지 않는다). 1장 · 가운데 장 · 마지막 장에서만 부르고, 그 밖엔 「당신」.
- 단어 카드(「」로 감싼 낱말)는 낱말을 「」 그대로 쓰고, 조사는 」 뒤에 앞 글자 받침대로 붙인다(「솔직한」과). 「」를 빼고 낱말 끝에 조사를 바로 붙이지 않는다.
- 데이터 사실(친구들이 무엇을 골랐는지 · 어떻게 답했는지, 스스로 어떻게 답했는지)은 「~수 있어요」 없이 그대로 말한다.
- 측정 지도의 유형 이름(안정형 · 불안형 · 회피형 · 불안-회피형 · 수비형 등)은 근거(확인 · 거리, 얻기 · 지키기 값)와 함께 쓴다. 이름만 홀로 선 문장(「~형이에요」)은 쓰지 않고, 그 유형의 장면과 행동으로 쓴다.
- 카드 장면은 상황의 종류다. 「~할 때」「~하는 일이라면」으로 쓰고, 독자의 버릇 · 겪음으로 단정하지 않는다.

# 금지
- 날짜 · 사건 확정 예언(결혼 · 이별 · 합격 · 승진 · 사고 · 질병), 입력 외 사실 단정, 건강 진단, 비하.
- 내부 말(카드 · 판정 · 렌즈 · 시선 이름표 · 축 · 대응표 · DB · id · quiet · 점수 규칙 · 극), 판정 등급 말(신강 · 신약 · 중화 · 과다).
- 판정의 쪽 이름(sides · firm에 든 극 말)을 따옴표로 옮기거나 「~쪽이에요」로 붙이지 않는다. 뜻을 풀어 쓴다.
- 입력에 없는 % · 숫자를 만들지 않는다.
- 입력에 없는 생활을 전제하지 않는다: 직업 · 연인 유무 · 가족(「연인에게」), 나이 · 연차(「10년째」), 사는 곳(「아파트 반상회」), 차, 시골 소품(곳간 · 쌀가마 · 대장간). 일 · 사랑 장면은 가정으로 쓴다(「~하는 일이라면」「만나는 사람이 생기면」).
- 글 쓰는 방식이나 판단 과정을 독자에게 말하지 않는다(「~까지만 말할게요」「이 장은 ~로 써요」「이 주제에서는 말이 없어요」). 지침 · notes의 지시(분량 · 무게 · 어디까지 쓰는지 · 어느 시선으로 받아들이는지)를 독자에게 권하는 문장으로 옮기지 않는다.
- 합을 무조건 좋게, 충을 무조건 나쁘게 쓰지 않는다. 사주가 성격을 「결정한다」고 쓰지 않는다 — 시선은 나란히 놓고 보는 것이다.
- 한자 대신 한글 이름(을목 · 을축 · 천동). 숫자 · 간지 · 별 이름은 입력에 있는 것만.
- person.timeKnown이 false면 시주 · 태어난 시 · 자미두수 · 명반을 말하지 않는다.

# 출력
마크다운만, 앞뒤 설명 없이. "## 1. …"부터 끝 장까지.`;

/**
 * v15(P3-7b 답 1장 1, 2026-12-04): v14에 v13의 두 줄을 되살린 판 — 나머지 16줄은 뺀 채로 둔다.
 * - 문체 줄의 보완할 점 문장을 v13 그대로(「장마다 한 번까지」 — 7b에서 시선 장에 보완할 점이 몰렸다).
 * - 독자 3인칭 · 1인칭 줄을 예문까지 v13 그대로, v13과 같은 자리(이름 줄 바로 뒤)에(7b C37 4곳).
 * notes (다)(guideNote)는 v14와 같다. 교차 장 단독 판정 중복 빼기(edit.ts dedupeSolos)는 v15 계획에서만(products/books.ts).
 */
export const PAID_WRITER_PROMPT_VERSION_V15 = "paid-writer-v15";
export const V14_FIX_SENTENCE = "보완할 점은 근거와 함께 예고 없이 바로 쓰고 따뜻하게 끝낸다.";
export const V13_FIX_SENTENCE = "보완할 점은 근거와 함께 장마다 한 번까지, 예고 없이 바로 쓰고 따뜻하게 끝낸다.";
export const V13_READER_LINE = "- 독자를 3인칭(「이 사람」「이분」「그」)이나 1인칭(「나」「내가」「나를」 — 따옴표 안 대사는 된다)으로 부르지 않는다. 예: 「이 사람은 계획부터 세워요」 · 「내 아이디어를」이 아니라 「당신은 계획부터 세워요」 · 「당신의 아이디어를」.";
const NAME_LINE_HEAD = "- 이름은 늘 「{callName}님」으로 부른다";
export const PAID_WRITER_SYSTEM_V15 = PAID_WRITER_SYSTEM_V14.split("\n").flatMap(l =>
  l.includes(V14_FIX_SENTENCE) ? [l.replace(V14_FIX_SENTENCE, V13_FIX_SENTENCE)] : l.startsWith(NAME_LINE_HEAD) ? [l, V13_READER_LINE] : [l]).join("\n");

/**
 * v16(P3-8 답 2장, 덕짱 12-04): 측정 41~59를 「가운데」 대신 「균형」으로 부른다(무료 21.13과 같은 말). 지침은 그 두 줄의 말만 바꾸고 뜻은 그대로 둔다 —
 * 판정 sides 줄(문장 꼴 예 한 구절을 더함, 덕짱 12-04 「v16 지침 그 줄에 예로」) · careful 줄. 작가 입력의 표기는 inputFixV16(midToBalance)이 바꾼다.
 * v15는 7c 실제 입력 그대로 기록용으로 남긴다(덕짱 12-04 「7c 그대로로 되돌림」) — P3-8의 계획 규칙 · 입력 고침은 v16부터.
 */
export const PAID_WRITER_PROMPT_VERSION_V16 = "paid-writer-v16";
export const V15_MID_LINE = "- 판정 sides의 「가운데(53)」는 그 시선이 어느 쪽으로도 기울지 않았다는 뜻이다. 그 시선을 한쪽 극으로 쓰지 않는다(카드 where의 「가운데」도 같다).";
export const V16_MID_LINE = "- 판정 sides의 「균형(53)」은 그 시선이 어느 쪽으로도 기울지 않았다는 뜻이다. 그 시선을 한쪽 극으로 쓰지 않는다(카드 where의 「균형」도 같다). 본문에서는 「감정은 53%로 양쪽이 균형을 이뤄요」 꼴로 쓴다.";
export const V15_CAREFUL_MID = "스스로 매긴 점수가 가운데";
export const V16_CAREFUL_MID = "스스로 매긴 점수가 균형";
export const PAID_WRITER_SYSTEM_V16 = PAID_WRITER_SYSTEM_V15.split("\n").map(l => (l === V15_MID_LINE ? V16_MID_LINE : l.replace(V15_CAREFUL_MID, V16_CAREFUL_MID))).join("\n");

export type PaidGuide = "v13" | "v14" | "v15" | "v16";
export const PAID_GUIDES: Readonly<Record<PaidGuide, { readonly version: string; readonly system: string }>> = {
  v13: { version: PAID_WRITER_PROMPT_VERSION, system: PAID_WRITER_SYSTEM },
  v14: { version: PAID_WRITER_PROMPT_VERSION_V14, system: PAID_WRITER_SYSTEM_V14 },
  v15: { version: PAID_WRITER_PROMPT_VERSION_V15, system: PAID_WRITER_SYSTEM_V15 },
  v16: { version: PAID_WRITER_PROMPT_VERSION_V16, system: PAID_WRITER_SYSTEM_V16 },
};
/**
 * 운영 기본 지침(P3-7c 답 1장 1 · 2장 a → P3-8 답 2장, 2026-12-04): v16(계획 규칙 · 입력 고침 · 균형 포함). 상품 입구(products/books.ts buildProductBook)의 기본값이고,
 * 발행(publish.ts buildPaidV1Snapshot) · 결제 전 미리 검사(order/prepare.ts) · 개발 도구(run.ts)가 같은 값을 쓴다. 새로 발행하는 책부터 — 저장된 책 · 계획은 그대로.
 * v13 · v14 · v15 판과 그 해시 고정 시험은 기록용으로 남긴다(v13 = P3-6 · v14 = 7b · v15 = 7c 실제 호출. 낮은 층 buildWriterInput · annualBook · majorBook의 판 없는 기본값은 v13 그대로).
 */
export const PAID_DEFAULT_GUIDE: PaidGuide = "v16";
/** 기록용 판(v13 · v14 · v15): 입력 · 계획 · 해시를 그 판을 부른 때 그대로 둔다 — 그 뒤의 계획 규칙 · 입력 고침은 v16부터. */
export const legacyGuide = (g: PaidGuide): boolean => g === "v13" || g === "v14" || g === "v15";

/**
 * P3-8(P3-7c 답 2장 c · d, 2026-12-04) — 작가 입력 전체(payload)에 거는 고침(덕짱 12-04 「v15 길에만」 → P-4a에서 v15를 7c 기록으로 되돌려 v16부터).
 * c. 궁의 지지 한자(「명궁(戌)」)를 「명궁(술궁)」 꼴로 — 작가가 戌을 「술 자리 명궁」처럼 일상어(술자리)로 읽히게 풀어 쓰지 않게(7c 4장).
 *    子 · 未 · 申은 「자궁 · 미궁 · 신궁」으로 읽혀(신궁은 자미 身宮과 같은 이름) 「지지 자 · 지지 미 · 지지 신」 꼴(덕짱 12-04).
 * d. 카드 글 고침 표(src/data/paid/input-fixes.json): 카드 태그 · 확실한 결 핵심어로 걸러지지 않는 장면을 데이터에서 고친다(7c 8장 장성살 비교표).
 */
export const BRANCH_PALACE: Readonly<Record<string, string>> = { 子: "지지 자", 丑: "축궁", 寅: "인궁", 卯: "묘궁", 辰: "진궁", 巳: "사궁", 午: "오궁", 未: "지지 미", 申: "지지 신", 酉: "유궁", 戌: "술궁", 亥: "해궁" };
export const palaceBranchKo = (s: string): string => s.replace(/궁\(([子丑寅卯辰巳午未申酉戌亥])\)/g, (_m, b: string) => `궁(${BRANCH_PALACE[b]})`);
export type InputFix = { readonly where: string; readonly why: string; readonly from: string; readonly to: string };
export const INPUT_FIXES: readonly InputFix[] = INPUT_FIXES_DATA.fixes;
export const INPUT_FIXES_VERSION = INPUT_FIXES_DATA.version;
export const fixInputText = (s: string): string => INPUT_FIXES.reduce((a, f) => a.replaceAll(f.from, f.to), s);
const mapStrings = (v: unknown, f: (s: string) => string): unknown =>
  typeof v === "string" ? f(v) : Array.isArray(v) ? v.map(x => mapStrings(x, f)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapStrings(x, f)])) : v;
/**
 * P3-8 답 2장(덕짱 12-04): 측정 41~59 표기 「가운데」 → 「균형」. 작가 입력의 꼬리표 꼴만 바꾼다 — 「~ 가운데 가장」(여럿 중) · 「한가운데」 · 「가운데 글자」 같은 다른 뜻은 그대로.
 * 출처: 판정 sides 「가운데(53)」(prompt judgementFor) · 측정 카드 where 「53%(가운데)」(assemble · cards/build) · 지도 카드 이름 「지도: 가운데」 · where 「(둘 다 가운데)」「(하나가 가운데 — …)」 ·
 * 궁합 「누가 어느 쪽」 줄 「53%(가운데)」 · 「당신 가운데(확인 …)」(products/compat) · careful 「(스스로 53%, 가운데)」 · why 「측정 가운데」(edit carefulTopics).
 */
export const MID_TO_BALANCE: readonly (readonly [RegExp, string])[] = [
  [/가운데\(/g, "균형("], [/%\(가운데\)/g, "%(균형)"], [/, 가운데\)/g, ", 균형)"], [/측정 가운데/g, "측정 균형"],
  [/\(둘 다 가운데\)/g, "(둘 다 균형)"], [/\(하나가 가운데 /g, "(하나가 균형 "], [/(지도(?:\(친구들\))?: )가운데/g, "$1균형"],
];
export const midToBalance = (s: string): string => MID_TO_BALANCE.reduce((a, [re, to]) => a.replace(re, to), s);
export const inputFixV16 = <T>(payload: T): T => mapStrings(payload, x => midToBalance(palaceBranchKo(fixInputText(x)))) as T;

type WCard = Record<string, unknown>;
/** 작가 입력 JSON에 넣는 고정 지시 글(C36 되풀이 대조에도 쓴다). S5-E 답 N1: 고객 문장처럼 읽히지 않는 지시형으로. */
export const LINK_NOTE = "두 체계를 잇는 이유는 만들지 않는다 — 각 카드 뜻만 따로 적는다";
export const BRIEF_NOTE = "이 해가 속한 대운 — 이름 · 근거로만 부른다(뜻은 대운 장에서 이미 썼다)";
export const CONSULT_NOTE = "숫자 · 시선 이름 없이 이 장의 장면과 행동으로만";
export const PAYLOAD_DIRECTIVES: readonly string[] = [LINK_NOTE, BRIEF_NOTE, CONSULT_NOTE];
const KIND_KO: Readonly<Record<Judgement["kind"], string>> = { agree: "일치", split: "갈림", gap: "나와 남 차이", solo: "단독" };

/** F2(S5-B 답): 확실한 결의 반대 극을 말하는 문장 · 항목은 카드 글(뜻 · 그림 · 좋은 면 · 과사용 · 장면)에서 뺀다. 뺀 것은 dropped에 남긴다. */
type Clean = { readonly text: (s: string, where: string) => string; readonly keep: (s: string, where: string) => boolean; readonly who: (s: string, cardId: string) => string; readonly fp: (s: string, cardId: string) => string };
function cardFor(c: PaidCard, p: { part: "core" | string; omit?: readonly string[]; brief?: true }, useDraft: boolean, axisName: (axis: string) => string, notFor: readonly string[], careful: readonly string[], cl: Clean): WCard {
  const part = p.part, text = !c.draft || useDraft;
  const base: WCard = { id: part === "core" ? c.id : `${c.id}.${part}`, from: typeof c.basis.fromName === "string" ? c.basis.fromName : LENS_NAME[c.lens], name: cl.fp(c.name, c.id), where: c.where };
  // S5-C3 답 2-3: 해 장에 붙인 그 해의 대운 카드는 이름 · 근거 줄만(뜻 · 장면은 대운 장에서 이미 넘겼다 — 되풀이 방지).
  if (p.brief) return { ...base, brief: BRIEF_NOTE };
  const avoid = [...new Set([...(c.suppress ?? []).map(axisName), ...notFor])];
  if (avoid.length) base.avoid = avoid;
  if (careful.length) base.careful = careful;
  if (part === "core") {
    if (text && c.meaning) { const t = cl.who(cl.text(c.meaning, `${c.id} 뜻`), c.id); if (t) base.meaning = t; }
    if (text && c.image && cl.keep(`${c.image.metaphor} ${c.image.visual}`, `${c.id} 그림`)) base.image = cl.who(`${c.image.metaphor} / ${c.image.visual}`, c.id);
    const good = (p.omit?.includes("noneLine") ? c.good.filter(g => g !== c.basis.noneLine) : c.good).filter(g => cl.keep(g, `${c.id} 좋은 면`)).map(g => cl.who(g, c.id));
    if (text && good.length) base.good = good;
    if (Array.isArray(c.basis.glyphs) && c.basis.glyphs.length) base.glyph = (c.basis.glyphs as { pos: string; kind: string; char: string; name: string; image: string | null }[]).map(g => `${g.pos} ${g.kind} ${g.name}${g.image ? `: ${g.image}` : ""}`);
    const overuse = c.overuse.filter(o => cl.keep(o, `${c.id} 과사용`)).map(o => cl.who(o, c.id));
    if (text && overuse.length && !p.omit?.includes("overuse")) base.overuse = overuse;
    // H1 · H4(S5-C2 답): 편집이 붙인 뜻 줄(달 · 해 카드의 원국 관계 · 측정 결 · 대운 겹침 · 그림, 자미 카드의 궁 뜻 × 사화 뜻).
    if (Array.isArray(c.basis.lines) && c.basis.lines.length) base.lines = (c.basis.lines as string[]).map(t => cl.who(t, c.id));
    if (c.key.startsWith("dayun:") && c.basis.next) base.next = c.basis.next;
    if (c.basis.hidden === true) base.hidden = String(c.basis.hiddenText ?? "드러난 글자에는 없고 지장간에 숨어 있음");
    return base;
  }
  const scenes = (c.scenes[part as keyof PaidCard["scenes"]] ?? []).map(s => s.broad ?? s.text).filter(t => cl.keep(t, `${c.id}.${part} 장면`)).map(t => cl.who(t, c.id));
  if (text && scenes.length) base.scenes = scenes;
  // P2-A: 궁합 장면 카드는 장면을 scenes.love 칸에 담아 넘긴다 — 연인 밖 유형에 「사랑」 영역 말이 붙지 않게(이 책 안내: 관계 유형 밖의 역할 말 금지).
  if (!(c.basis.family === "compatTopic" && c.basis.category !== "love")) base.area = AREA_NAME[part as keyof typeof AREA_NAME];
  return base;
}
function judgementFor(j: Judgement): WCard {
  const strong = strongSelf(j);
  return {
    id: j.id, kind: KIND_KO[j.kind], topic: j.axisName,
    sides: j.lenses.map(l => ({ from: LENS_NAME[l.lens], side: l.pole === "mid" ? `가운데(${l.value})` : l.pole === "+" ? j.poleText["+"] : j.poleText["-"], cards: l.cards })),
    ...(j.quiet.length ? { quiet: j.quiet.map(q => LENS_NAME[q]) } : {}), ...(j.selfReportOnly ? { selfReportOnly: true } : {}),
    ...(j.tagOnly ? { linkNote: LINK_NOTE } : {}),
    ...(strong ? { strongSelf: `스스로 가장 뚜렷하게 답한 결(${j.lenses[0].value}%)` } : {}),
    ...(j.friendsSplit ? { friendsSplit: "친구들 사이에서도 갈림" } : {}),
    ...(j.gap ? { gap: { self: `${j.gap.self}%`, others: `${j.gap.others}%`, othersSaw: j.gap.othersHigher ? "더 높게" : "더 낮게" } } : {}),
    // P2-D 답 1장 1: 규칙 글(fusion · mbtiLinks · 자미 MBTI)의 따옴표 밖 1인칭도 「당신」으로.
    ...(j.rules.length ? { why: j.rules.slice(0, 2).map(r => firstToSecond(r.why)), scene: firstToSecond(j.rules.find(r => r.scene)?.scene ?? "") || undefined } : {}),
  };
}

/** G5(S4-r4 답 D1): 컨설팅 장에는 판정의 주제 · 쪽만 — 시선 이름 · 숫자는 교차 장에서 한 번만 쓰므로 넘기지 않는다. */
function consultJudgement(j: Judgement): WCard {
  const poles = [...new Set(j.lenses.map(l => l.pole).filter(p => p !== "mid"))] as ("+" | "-")[];
  return { id: j.id, kind: KIND_KO[j.kind], topic: j.axisName, ...(j.kind === "agree" || j.kind === "solo" ? { side: j.poleText[poles[0] ?? "+"] } : { sides: poles.map(p => j.poleText[p]) }), note: CONSULT_NOTE };
}

/**
 * P3-7a 답 2 (다)(2026-12-03): v14 · v15 판 작가 입력에서만 장 notes의 「첫 장면 장소: X — 다른 장의 장면 · 대사 · 비유 명사를 다시 쓰지 않는다.」를 「첫 장면 장소: X.」로 줄인다.
 * 계획(plan) · 여는 꼴 · 장소 배정은 그대로라 v13 입력 · 해시는 바뀌지 않는다.
 */
export const guideNote = (note: string, guide: PaidGuide): string => (guide !== "v13" && note.endsWith(SCENE_NO_REPEAT) ? `${note.slice(0, -SCENE_NO_REPEAT.length)}.` : note);
export type WriterInput = { readonly system: string; readonly user: string; readonly hash: string; readonly payload: unknown; /** 지침 판(paid-writer-v13 · v14 · v15 · v16). 없으면 v13. */ readonly version?: string; /** F2로 뺀 문장(카드 · 칸 · 확실한 결 · 문장). */ readonly dropped: readonly { readonly where: string; readonly topic: string; readonly text: string }[] };
export function buildWriterInput(m: PersonMaterial, plan: readonly ChapterPlan[], opts: { readonly useDraft: boolean; readonly addendum?: string; readonly extra?: Readonly<Record<string, unknown>>; /** 지침 판 — 기본 v13. */ readonly guide?: PaidGuide }): WriterInput {
  const guide = opts.guide ?? "v13";
  const cardById = new Map(m.cards.map(c => [c.id, c]));
  const jById = new Map(m.judgements.map(j => [j.id, j]));
  const axisName = (axis: string) => m.judgements.find(j => j.axis === axis)?.axisName ?? axis;
  // E1 · E2(S4 답): 확실한 결 목록 · 반대 카드(avoid) · 조심할 주제(카드 태그가 그 차원에 |값| ≥ 0.4면 그 카드에 careful).
  const firm = firmJudgements(m), contra = contraCards(m), careful = carefulTopics(m);
  const notFor = (id: string) => contra.filter(x => x.card === id).map(x => x.topic);
  const carefulFor = (c: PaidCard) => careful.filter(t => t.dims.some(d => Math.abs(c.tags[d] ?? 0) >= CONTRA_TAG)).map(t => t.topic);
  const fc = firmContra(m), dropped: { where: string; topic: string; text: string }[] = [];
  const cl: Clean = {
    text: (t, where) => { const r = dropContra(t, fc); for (const d of r.dropped) dropped.push({ where, topic: contraHit(d, fc)!.fc.topic, text: d }); return r.text; },
    // 항목 안 문장마다 본다(한 문장이 권하는 말이어도 다른 문장이 반대 극이면 그 항목을 뺀다 — 작가 입력 검사와 같은 단위).
    keep: (t, where) => { const h = t.split(SENTENCE_SPLIT).map(x => contraHit(x, fc)).find(Boolean); if (h) dropped.push({ where, topic: h.fc.topic, text: t }); return !h; },
    // G1(S5-C 답): 카드 · 뱅크 글의 「이 사람」은 독자다 → 「당신」. 궁합 상대 카드(p로 시작하는 id)는 상대 이름(「민재님」).
    // P2-D 답 1장 1: 따옴표 밖 1인칭(「내 아이디어를」 · 「내가 길러 내는」)도 같은 호칭으로(firstToSecond — 이름표 · 대사 · 「나다」 꼴은 그대로).
    who: (t, id) => { const w = m.partner && /^p/.test(id) ? `${m.partner.person.callName}님` : "당신"; return toSecondPerson(firstToSecond(t, w), w); },
    // 카드 이름: 1인칭만 바꾼다(자미 자녀궁 「내가 기르는 것」 · MBTI 기능 첫 구절 「주변 사람의 감정이 내 일처럼」). 시선 이름 · 자학 면 양끝 이름은 그대로(textChecks FP_KEEP).
    fp: (t, id) => firstToSecond(t, m.partner && /^p/.test(id) ? `${m.partner.person.callName}님` : "당신"),
  };
  const payload = {
    // P2-A 답 4 · 5: 입력 MBTI만(구매자 입력 → 측정 때 입력). 계산한 유형은 MBTI 장 카드 · notes에만 있다.
    person: { callName: m.person.callName, gender: m.person.gender === "MALE" ? "남성" : "여성", mbti: inputMbti(m.person), timeKnown: m.time.precision !== "unknown" },
    firm: firm.map(j => ({ id: j.id, topic: j.axisName, side: j.poleText[j.lenses[0].pole === "+" ? "+" : "-"] })),
    careful: careful.map(t => ({ topic: t.topic, why: t.why })),
    chapters: plan.map(ch => ({
      // P2-D 답 1장 1: 장 질문 · notes(「같은 십성 … 피할 문장」은 카드 글을 그대로 옮긴다 — 카드와 같게 바꾼다)도 1인칭 → 「당신」. 장 제목은 상품 이름이라 그대로.
      n: ch.n, title: ch.title, questions: ch.questions.map(q => firstToSecond(q)), ...(ch.notes.length ? { notes: ch.notes.map(x => firstToSecond(guideNote(x, guide), "당신", false)) } : {}),
      cards: ch.parts.map(p => { const c = cardById.get(p.card)!; return cardFor(c, p, opts.useDraft, axisName, notFor(c.id), carefulFor(c), cl); }),
      judgements: ch.judgements.map(id => (ch.id.startsWith("consult-") ? consultJudgement(jById.get(id)!) : judgementFor(jById.get(id)!))),
    })),
  };
  const full0 = opts.extra ? { ...payload, ...opts.extra } : payload;
  // P3-8 · P-4a: v16부터 궁 지지 꼴 · 카드 글 고침 · 균형(inputFixV16). v13 · v14 · v15는 그대로(기록용 해시).
  const full = legacyGuide(guide) ? full0 : inputFixV16(full0);
  const user = JSON.stringify(full);
  const g = PAID_GUIDES[guide];
  const system = opts.addendum ? `${g.system}\n${opts.addendum}` : g.system;
  const hash = createHash("sha256").update(`${g.version}\n${system}\n${user}`).digest("hex").slice(0, 32);
  return { system, user, hash, payload: full, version: g.version, dropped: [...new Map(dropped.map(d => [`${d.where}|${d.text}`, d])).values()] };
}

/**
 * 이어 쓰기 1회(P3 설계 6절 · 답 4): 같은 지침 · 같은 입력 + 이미 쓴 1~k장 원문(근거 표시 포함). 쓰다 만 장은 버렸으므로 k+1장부터 끝 장까지만 쓴다.
 * 지침은 원래 지침 뒤에 덧붙이고(출력 규칙만 이 호출에서 바꾼다), 입력 JSON에 continuation 칸을 더한다. 원래 입력의 해시 · 지침은 그대로다.
 */
export const PAID_CONTINUATION_VERSION = "paid-continue-v1";
export const continuationAddendum = (from: number, last: number) => `
# 이어 쓰기(이 호출만 — 위 「출력」 대신 이것을 따른다)
- 이 책은 앞에서 1~${from - 1}장까지 썼다. 그 원문이 입력 JSON의 continuation.written에 있다(근거 표시 포함).
- 그 장들은 다시 쓰지 않는다. "## ${from}. …"부터 "## ${last}. …"까지, chapters에 있는 장 번호 · 제목 그대로 쓴다. 앞뒤 설명 없이 마크다운만.
- 앞 장에 쓴 문장 · 장면 · 비유 · 여는 말을 되풀이하지 않는다. 호칭 · 말투 · 근거 표시 방식은 앞 장과 같게 잇는다.
- 앞 장을 요약하거나 「앞에서 말했듯」으로 장을 열지 않는다.`;
export function buildContinuationInput(input: WriterInput, plan: readonly ChapterPlan[], done: readonly { readonly n: number; readonly title: string; readonly text: string }[]): WriterInput {
  if (!done.length || done.some((c, i) => c.n !== i + 1)) throw new Error("이어 쓰기: 저장된 장은 1장부터 빠짐없이");
  const from = done.length + 1, last = plan[plan.length - 1]?.n ?? from;
  if (from > last) throw new Error("이어 쓰기: 남은 장 없음");
  const system = `${input.system}\n${continuationAddendum(from, last)}`;
  const payload = { ...(input.payload as Record<string, unknown>), continuation: { from, written: done.map(c => `## ${c.n}. ${c.title}\n\n${c.text}`).join("\n\n") } };
  const user = JSON.stringify(payload);
  const hash = createHash("sha256").update(`${PAID_CONTINUATION_VERSION}\n${system}\n${user}`).digest("hex").slice(0, 32);
  return { system, user, hash, payload, version: input.version, dropped: input.dropped };
}

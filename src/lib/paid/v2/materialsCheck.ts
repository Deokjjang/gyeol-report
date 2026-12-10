import "server-only";
/**
 * 유료 v2 재료 검사기(MAT-2a 3 → MAT-2a.1 · MATERIALS-02 §1.5 · MATERIALS-03 §1 · §2 · §7). 시험(materials.test · materialsCheck.test)과 도구(tools/paid/v2-materials-check.ts)가 같은 함수를 쓴다.
 *  ① 스키마 · 길이 · 행 꼴(키 · 자리 · 영역 · 종류 · 상황 조건 · 쓰는 법 짝 · M6 기간 「세운」) · 행 모양(장면 수는 장면만 센다)
 *  ② 금지어: 예언 기준(02 §3.3 — annualSlots PROPHECY) · 시안 설명 말(slots DRAFT_WORDS) · 특정 상표 · 성별 단정 · 실존 인물 — 한글 낱말 경계(공유 목록은 그대로, 경계는 여기서)
 *  ③ 4층(쓰지 않는 것, 03 §1): 결과 확정 · 날짜 + 결과 · 보장 말(「불확실」은 됨) · 지금 상황 짐작(입력에 없는 상태 전제 포함) · 다른 사람 마음 단정
 *  ④ 해요체
 *  ⑤ 재료 꼴(03 §2): 장면 안 조언 꼴 · 홀로 서기 첫 낱말 · 기간 말(세운·월운 단위는 해 · 달 한쪽만 가리키는 말 금지, 「올해나 이달」은 됨)
 *     · 「혼자 사는」 전제(입력에 없는 주거 상태 — MAT-3 #3) · 「조용히 · 조용한 · 조용함」 낱말(세기 낱말 「조용」과 헷갈림 — MAT-3 #4, 타로 포함) — MAT-3.1
 *  ⑥ 같은 키 · 종류 안 첫머리 · 장면 겹침, 행 · 종류 안 되풀이 상한(첫 문장 끝 어절 · 마지막 문장 끝 어절 ≤ 25% · 같은 첫 두 어절 ≤ 5, M6은 첫 쉼표 앞 어절 ≤ 25%)
 *  ⑦ 기존 재료(knowledge-v5 · paid/knowledge)와의 유사도
 *  ⑧ 값 · 뜻 일치(값마다 고전 뜻에서 뽑은 표지 낱말 — 1자 표지는 낱말 경계, 활용형은 어간 꼴까지)
 *  ⑨ 출처 칸(foundation id가 source-index에 있는지 · classic 출처 id)
 *  타로(T1): 이름 · 번호 · 금지어 · 4층 · 해요체 · 유사도 · 열쇠말 · 칸마다 3문장 이하 · 이름 한 줄 뜻에 카드 이름 없음 · 연애 칸 두 상황 · 카드 안 되풀이 상한(카드끼리는 세지 않음)
 *     · 돈 칸 투자 지시 없음 · 컨디션 칸 의료 지시 없음 · 두 칸에 시기 말 없음(카드는 각도, 시기는 계산 값 — SELECT-02 §3) — MAT-3.1
 *  R1(쉬어 갈 신호의 다른 얼굴): 렌즈 · 기간 · 키(충 · 형 · 겁재 · 편관 · 병 · 사 · 묘 · 절) · 종류 강점 · 영역 common · 조건 없음 · 표지 낱말 · 되풀이 상한 — MAT-3.1
 * MAT-2a의 경향 말투 검사(TENDENCY)는 뺐다(MATERIALS-03 §7 — 「~기 쉬워요」는 금지가 아니고 되풀이 상한으로 본다).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { PROPHECY } from "./annualSlots";
import { DRAFT_WORDS } from "./slots";
import {
  ANY, LENGTH, PERIOD_DOMAINS_8, SEAT_DOMAINS, SHINSAL_DOMAINS, SITUATIONS, TAROT_FIELDS, TAROT_FIELD_KO, TarotFileSchema, V2FileSchema,
  V2_FACETS, V2_GROUPS, V2_RELATIONS, V2_SHINSAL, V2_STAGES, V2_TEN_GODS, requiresOf, situationOf,
  type Situation, type TarotField, type TarotFileV2, type V2Domain, type V2File, type V2Unit,
} from "@/data/paid/v2/schema";

export type MaterialProblem = { readonly file: string; readonly id: string; readonly check: string; readonly why: string };

// ── 값 이름 · 표지 낱말(⑥) ─────────────────────────────────────
export const TEN_GOD_NAME: Readonly<Record<string, string>> = { 比肩: "비견", 劫財: "겁재", 食神: "식신", 傷官: "상관", 偏財: "편재", 正財: "정재", 偏官: "편관", 正官: "정관", 偏印: "편인", 正印: "정인" };
export const RELATION_NAME: Readonly<Record<string, string>> = { STEM_HAP: "천간합", YUKHAP: "육합", SAMHAP: "삼합", BANGHAP: "방합", CHUNG: "충", HYEONG: "형", PA: "파", HAE: "해", WONJIN: "원진" };
export const SHINSAL_NAME: Readonly<Record<string, string>> = { DOHWASAL: "도화", YEOKMASAL: "역마", HWAGAE: "화개", CHEON_EUL_GWIIN: "천을귀인", MUN_CHANG_GWIIN: "문창", HONGYEOMSAL: "홍염" };
export const STAGE_NAME: Readonly<Record<string, string>> = { 長生: "장생", 沐浴: "목욕", 冠帶: "관대", 建祿: "건록", 帝旺: "제왕", 衰: "쇠", 病: "병", 死: "사", 墓: "묘", 絶: "절", 胎: "태", 養: "양" };
export const GROUP_NAME: Readonly<Record<string, string>> = { PEER: "비겁", OUTPUT: "식상", WEALTH: "재성", OFFICER: "관성", RESOURCE: "인성" };
export const LUCK_NAME: Readonly<Record<string, string>> = { 比肩: "독립·동료운", 劫財: "경쟁·지출운", 食神: "재능·표현운", 傷官: "도전·말솜씨운", 偏財: "기회 재물운", 正財: "안정 재물운", 偏官: "큰일·압박운", 正官: "자리·명예운", 偏印: "직감·전환운", 正印: "공부·도움운" };

/** 값의 고전 뜻에서 뽑은 표지(낱말 앞부분). 장면 · 쓰는 법 · 지금 맥락은 하나 이상을 담는다. */
export const CUES: Readonly<Record<string, readonly string[]>> = {
  比肩: ["내 힘", "혼자", "독립", "동료", "또래", "나란히", "내 방식", "내 몫", "내 속도", "비교", "견주", "내 이름", "자존심", "내 기준", "페이스", "고집", "동기", "같은 목표", "스스로", "내 손으로", "자립", "어깨"],
  劫財: ["경쟁", "지출", "나가", "나눠", "나누", "몰리", "견주", "승부", "내 몫", "같이 쓰", "쓰는 돈", "빌려", "앞지르", "라이벌", "지기 싫", "더치", "앞서", "뺏", "빼앗", "씀씀이", "새어", "쟁탈", "밀리"],
  食神: ["만들", "만든", "표현", "재능", "보여 주", "보여주", "손맛", "즐겁", "즐기", "여유", "먹", "맛", "취미", "콘텐츠", "기록", "작업물", "결과물", "창작", "꾸준히", "실력", "놀", "베풀", "편안", "느긋"],
  傷官: ["말", "틀", "바꾸", "바꿔", "고치", "개선", "기획", "아이디어", "튀", "비판", "새 방식", "의견", "반박", "설득", "발표", "날카", "직설", "규칙", "깨", "새 판", "다르게", "따지"],
  偏財: ["기회", "부업", "외주", "움직", "활동", "수입", "거래", "새 일", "반경", "영업", "단기", "들고 나", "씀씀이", "제안", "사이드", "여기저기", "큰돈", "판을 벌", "돈이 돌", "넓어", "현장", "발로"],
  正財: ["꾸준", "저축", "월급", "고정", "관리", "가계부", "아끼", "안정", "모으", "모아", "성실", "예산", "생활비", "차곡", "통장", "정산", "살림", "알뜰", "정해진", "계획대로", "착실"],
  偏官: ["압박", "책임", "큰일", "무게", "버티", "버틴", "마감", "긴장", "맡", "위기", "도전", "강도", "결단", "통제", "부담", "단련", "시험대", "체력", "몰아", "급한", "어려운 일", "무거"],
  正官: ["평가", "자리", "인정", "규칙", "승진", "공채", "자격", "원칙", "조직", "신뢰", "직함", "기준", "약속", "책임", "체면", "명예", "공식", "절차", "질서", "바른", "격식", "윗사람"],
  偏印: ["직감", "혼자 파", "새 분야", "깊이", "전환", "독학", "몰두", "낯선", "특이", "영감", "연구", "다른 길", "혼자만의", "관심이 바뀌", "엉뚱", "파고", "눈치", "촉", "생각이 많", "골똘"],
  正印: ["배움", "배우", "공부", "자격증", "문서", "도움", "도와", "윗사람", "멘토", "강의", "서류", "보살", "쉬어", "조언", "수업", "책", "준비", "응원", "든든", "챙겨", "기대", "어른", "계약서"],
  STEM_HAP: ["합", "묶", "손잡", "약속", "계약", "함께", "맞춰", "끌리", "끌려", "마음이 맞", "엮", "연결", "짝", "협력", "손발", "가까워", "같이"],
  YUKHAP: ["합", "묶", "손잡", "약속", "계약", "함께", "맞춰", "끌리", "끌려", "마음이 맞", "엮", "연결", "가까워", "정이", "친해", "같이", "어울"],
  SAMHAP: ["모이", "모여", "뭉치", "뭉쳐", "한 방향", "힘을 모", "팀", "같은 목표", "판이 커", "합", "연합", "손잡", "함께", "같이", "힘이 실"],
  BANGHAP: ["같은 방향", "한쪽으로", "쏠리", "쏠려", "모이", "모여", "몰리", "몰려", "한 흐름", "뭉치", "뭉쳐", "한 방향", "기세", "힘이 실", "편이 갈"],
  CHUNG: ["움직", "옮", "비우", "비워", "바뀌", "바꾸", "흔들", "부딪", "이동", "이사", "정리", "새로 짜", "엎", "떠나", "자리를 옮", "변화", "갈아"],
  HYEONG: ["다듬", "조정", "마찰", "고치", "바로잡", "까다", "신경", "긁", "날카", "점검", "손보", "깐깐", "삐걱", "따끔", "어긋", "꼬이", "꼬여"],
  PA: ["틀어", "어긋", "깨", "엎어", "미뤄", "다시 짜", "흐트러", "무너", "바뀌", "뒤집", "새로 맞", "금이 가", "틈"],
  HAE: ["서운", "오해", "섭섭", "엇갈", "말 한마디", "마음이 상", "틈", "거리", "삐치", "눈치", "속상", "서먹"],
  WONJIN: ["애증", "미운 정", "신경 쓰", "거슬", "밀고 당", "미묘", "묘하게", "애틋", "껄끄", "밉", "끌리면서", "마음에 걸", "괜히"],
  DOHWASAL: ["눈에 띄", "매력", "인기", "첫인상", "시선", "반응", "끌", "주목", "호감", "SNS", "꾸미", "소개", "눈길", "관심"],
  HONGYEOMSAL: ["매력", "감성", "끌림", "끌리", "분위기", "설렘", "설레", "낭만", "감정", "호감", "눈길", "마음이 흔들", "관심"],
  YEOKMASAL: ["이동", "출장", "여행", "이사", "바깥", "움직", "해외", "길", "옮", "오가", "멀리", "돌아다", "밖으로", "다니"],
  HWAGAE: ["혼자", "깊이", "몰두", "예술", "정신", "공부", "고요", "생각", "사색", "취향", "명상", "영감", "파고", "내면", "한 우물", "기록"],
  CHEON_EUL_GWIIN: ["도움", "귀인", "손 내밀", "도와", "소개", "연결", "조언", "든든", "기댈", "힘이 되", "윗사람", "덕분", "챙겨", "길을 열"],
  MUN_CHANG_GWIIN: ["글", "공부", "시험", "문서", "기록", "정리", "학습", "자격", "배움", "배우", "표현", "이해", "발표", "읽", "쓰기", "말로"],
  長生: ["시작", "새로", "싹", "자라", "배우", "첫", "돌봄", "오르", "활력", "기대", "새 출발", "움트", "생기"],
  沐浴: ["들뜨", "들떠", "새로운 것", "꾸미", "호기심", "흔들", "감정", "낯선", "시도", "설레", "변덕", "기분", "멋"],
  冠帶: ["자리", "갖추", "자신감", "나서", "인정", "실전", "의욕", "무대", "어엿", "차려", "준비가 된", "제 모습"],
  建祿: ["내 힘", "자립", "안정", "실력", "꾸준", "제 몫", "기반", "손에 익", "든든", "체력", "스스로", "제자리"],
  帝旺: ["정점", "최고", "넘치", "주도", "가장 세", "무리", "과열", "밀어붙", "기세", "절정", "꼭대기", "힘이 세"],
  衰: ["내려오", "힘을 빼", "노련", "여유", "속도를 줄", "경험", "조율", "차분", "한발 물러", "숨을 고르", "완급"],
  病: ["쉬어", "지치", "지쳐", "몸", "회복", "무리", "컨디션", "피로", "돌보", "느려", "쉼", "잠", "기운이 떨"],
  死: ["멈추", "멈춰", "끝", "정리", "내려놓", "쉬어", "한 템포", "마무리", "비우", "비워", "고요"],
  墓: ["저장", "모으", "모아", "정리", "갈무리", "묵히", "쌓", "창고", "담아", "숨 고르", "보관", "거두"],
  絶: ["끊", "새로 시작", "바닥", "리셋", "전환", "비우", "비워", "정리", "멈추", "멈춰", "바뀌", "갈림길", "다시 시작"],
  胎: ["씨앗", "구상", "계획", "준비", "새 생각", "품", "싹", "그려", "아이디어", "시작 전", "밑그림", "움트"],
  養: ["기르", "길러", "준비", "돌보", "키우", "키워", "보살", "기다리", "천천히", "다지", "채우", "채워", "아껴"],
  soc: ["사람", "모임", "혼자", "충전", "만나", "어울", "약속", "자리"],
  lead: ["이끌", "앞에", "앞장", "주도", "받쳐", "뒤에서", "나서", "맡", "정리해 주", "방향"],
  emp: ["마음", "공감", "해결", "감정", "기분", "들어 주", "들어주", "사정"],
  trust: ["믿", "확인", "의심", "신뢰", "검증", "따져"],
  plan: ["계획", "흐름", "일정", "순서", "즉흥", "미리", "표", "목록"],
  drive: ["밀어붙", "끝까지", "여유", "속도", "추진", "마무리", "몰아", "쉬엄"],
  imag: ["상상", "감성", "현실", "감각", "그림", "아이디어", "떠올", "구체"],
  inq: ["원리", "파고", "바로 해", "이해", "이유", "직접 해", "왜", "해 보"],
  emo: ["감정", "드러", "차분", "표정", "표현", "기분", "티"],
  worry: ["걱정", "대비", "부딪", "미리", "불안", "일단", "최악", "준비"],
  check: ["확인", "기다", "연락", "믿고", "답", "묻"],
  dist: ["혼자", "기대", "거리", "가까이", "도움", "부탁", "털어"],
  mood: ["웃", "분위기", "농담", "재미", "띄우", "띄워"],
  cope: ["웃", "진지", "힘들", "회복", "마주", "버티"],
  tease: ["농담", "찌르", "콕", "웃", "말"],
  selfdp: ["나를 낮", "웃", "자학", "농담", "나를 소재", "내 얘기"],
  adapt: ["자리마다", "맞추", "맞춰", "바뀌", "어디서나", "같은 모습", "상황", "모드"],
  gain: ["기회", "더 나아", "쫓", "충분", "욕심", "지금으로", "더 큰", "올라"],
  guard: ["지키", "잃", "다시 하", "안전", "아끼", "아껴", "손해", "지켜"],
  sense: ["자극", "섬세", "예민", "무던", "깊게", "피곤", "소리", "분위기", "쉬", "지치"],
  "status:employee": ["회사", "팀", "회의", "상사", "동료", "업무", "보고", "직장", "연차", "출근", "부서", "사내", "인사", "평가", "프로젝트", "퇴근", "일터"],
  "status:job_seeker": ["지원", "면접", "공고", "자소서", "채용", "서류", "포트폴리오", "취업", "구직", "이력서", "준비", "자기소개", "원서"],
  "status:student": ["공부", "수업", "시험", "과제", "학교", "전공", "학기", "강의", "성적", "동아리", "조별", "캠퍼스", "학원", "방학", "수강"],
  "status:business": ["가게", "손님", "매출", "거래처", "사업", "직원", "운영", "고객", "매장", "납품", "장사", "단골"],
  "status:freelancer": ["의뢰", "클라이언트", "외주", "작업", "단가", "마감", "계약", "프로젝트", "견적", "포트폴리오", "일감"],
  "status:other": ["집", "하루", "생활", "쉬는", "일상", "살림", "시간", "동네", "쉼", "다음 길", "준비", "루틴", "돌봄"],
  "love:single": ["소개", "만남", "새 사람", "혼자", "모임", "첫", "연락", "설레", "썸", "인연", "새로운 사람"],
  "love:dating": ["연인", "만나는 사람", "데이트", "둘", "애인", "커플", "상대", "연애"],
  "love:married": ["배우자", "함께 사는", "집안", "살림", "가족", "부부", "둘", "같이 사", "집"],
};
export const GROUP_TEN_GODS: Readonly<Record<string, readonly string[]>> = { PEER: ["比肩", "劫財"], OUTPUT: ["食神", "傷官"], WEALTH: ["偏財", "正財"], OFFICER: ["偏官", "正官"], RESOURCE: ["偏印", "正印"] };
export const cuesOf = (v: string): readonly string[] => GROUP_TEN_GODS[v] ? GROUP_TEN_GODS[v].flatMap(t => CUES[t]) : (CUES[v] ?? []);
/** 값의 이름(뜻 단위는 이 중 하나를 담는다). */
export function namesOf(v: string): string[] {
  if (TEN_GOD_NAME[v]) return [TEN_GOD_NAME[v], LUCK_NAME[v]];
  if (RELATION_NAME[v]) return v === "STEM_HAP" ? ["천간합", "합"] : v === "YUKHAP" ? ["육합", "합"] : [RELATION_NAME[v]];
  if (SHINSAL_NAME[v]) return [SHINSAL_NAME[v]];
  if (STAGE_NAME[v]) return [STAGE_NAME[v]];
  return [];
}

// ── 낱말 경계 ─────────────────────────────────────────────
const HANGUL = /[가-힣]/;
/** 이름씨 뒤에 붙어도 되는 토씨(없거나 하나). */
const PARTICLE_AFTER = /^(이|가|은|는|을|를|의|에|에서|에게|께|와|과|랑|이랑|도|만|로|으로|처럼|한테|까지|부터|보다|하고|이나|나|요|이에요|예요|이라|라|야|이야)?(?![가-힣])/;
/**
 * re가 맞은 곳 가운데 낱말 경계인 첫 곳: 왼쪽 앞 글자가 한글이 아니어야 한다(거래처가 → 처가 · 깎아내리거나 → 아내 · 희망해 → 망해 · 불확실 → 확실은 빠짐).
 * noun이면 오른쪽도 끝 · 한글 아님 · 토씨 하나만(토스트 → 토스 · 사람인지 → 사람인은 빠짐).
 */
export function boundedMatch(text: string, re: RegExp, noun: boolean): string | null {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  for (const m of text.matchAll(g)) {
    const i = m.index ?? 0, before = text[i - 1] ?? "", after = text.slice(i + m[0].length);
    if (HANGUL.test(m[0][0] ?? "") && HANGUL.test(before)) continue;
    if (noun && HANGUL.test(m[0].at(-1) ?? "") && !PARTICLE_AFTER.test(after)) continue;
    return m[0];
  }
  return null;
}

// ── 금지어(②) ──────────────────────────────────────────────
export const BRANDS = /카카오|카톡|네이버|쿠팡|배민|배달의민족|인스타|유튜브|틱톡|당근마켓|당근에|토스|스타벅스|넷플릭스|삼성|애플|아이폰|갤럭시|페이스북|구글|챗GPT|GPT|링크드인|블라인드 앱|잡코리아|사람인|무신사|올리브영|다이소|노션|슬랙|디스코드|트위터|스레드|맥도날드|에어비앤비|야놀자|원티드|리멤버|번개장터/;
export const GENDER = /남편|아내|여자친구|남자친구|여친|남친|며느리|사위|시댁|처가|시어머니|시아버지|장모|장인어른|(?<![가-힣])(오빠|누나|언니)(?=$|[^가-힣]|가|는|도|의|와|에게|를|랑|한테|처럼)|여자(라서|는|들은|답게)|남자(라서|는|들은|답게)|여성(은|이라서|답게)|남성(은|이라서|답게)/;
const NIM_OK = /^(선생|고객|손|주인|부모|윗사|사람|사장|형|누|언니|오빠|어머|아버|할머|할아버|팀장|부장|과장|대표|교수|원장|선배)$/;
export type Hit = { readonly rule: string; readonly why: string };
/** 예언 기준 종류 → 규칙 이름(4층 셈과 겹치지 않게 공유 목록의 맞음을 4층 칸으로 보낸다). */
const PROPHECY_RULE: Readonly<Record<string, string>> = { date: "4층 결과 확정", guarantee: "4층 보장 말", fear: "금지어 · 공포", directive: "금지어 · 투자/의료/법률 지시", person: "금지어 · 실존 인물" };
export function forbiddenHits(text: string, opts: { skipFear?: boolean } = {}): Hit[] {
  const out: Hit[] = [];
  for (const p of PROPHECY) {
    if (opts.skipFear && p.kind === "fear") continue;
    const m = boundedMatch(text, p.re, false);
    if (m) out.push({ rule: /\d월/.test(m) ? "4층 날짜 + 결과" : PROPHECY_RULE[p.kind], why: `예언 금지 ${p.kind} 「${m}」` });
  }
  for (const m of text.matchAll(/(?<![가-힣])([가-힣]{1,4})님/g)) if (!NIM_OK.test(m[1])) out.push({ rule: "금지어 · 실존 인물", why: `실존 인물 · 사람 이름 「${m[0]}」` });
  for (const m of text.matchAll(/(?<![가-힣])([가-힣]{2,4}) 씨(?=$|[^가-힣]|가|는|도|의|와|에게|께|를|랑|처럼|한테|만)/g)) out.push({ rule: "금지어 · 실존 인물", why: `실존 인물 · 사람 이름 「${m[0]}」` });
  for (const re of DRAFT_WORDS) { const m = boundedMatch(text, re, false); if (m) out.push({ rule: "금지어 · 시안 설명 말", why: `시안 설명 말 「${m}」` }); }
  const b = boundedMatch(text, BRANDS, true); if (b) out.push({ rule: "금지어 · 상표", why: `특정 상표 「${b}」` });
  const g = boundedMatch(text, GENDER, true); if (g) out.push({ rule: "금지어 · 성별 단정", why: `성별 단정 「${g}」` });
  return out;
}
/** 금지어 설명 줄만(시험 · 타로 쓰기 창이 쓰던 꼴). */
export const forbidden = (text: string, opts: { skipFear?: boolean } = {}): string[] => forbiddenHits(text, opts).map(h => h.why);

// ── 4층(③ · MATERIALS-03 §1 「쓰지 않는 것」) ───────────────────────
const OUTCOME_WORD = "합격|승진|당첨|성사|결혼|이별|이혼|임신|출산|취업|이직|계약";
/** 결과 확정: 결과 낱말 + 끝맺는 말(「결혼해요 · 승진하게 돼요 · 계약이 성사돼요」), 헤어져요, 금액. 「결혼 이야기가 나오는 사이라면」처럼 결과가 아닌 말은 안 걸린다. */
export const OUTCOME: readonly RegExp[] = [
  new RegExp(`(${OUTCOME_WORD})(을|를|이|가)?\\s?(해요|하게 돼요|하게 될 거예요|할 거예요|돼요|됩니다|이 정해져요|이 이루어져요|이 이뤄져요|으로 이어져요|로 이어져요|까지 가요|에 성공해요|하고 말아요|이 확정돼요)(?![가-힣])`),
  /계약(을|이)? ?(맺어요|맺게 돼요|따내요|성사돼요|체결해요)(?![가-힣])/,
  /(?<![가-힣])헤어(져요|지게 돼요|질 거예요)(?![가-힣])/,
  /\d[\d,.]*\s?(만|천|백|억)?\s?원(?=$|[^가-힣]|이|을|은|도|만|씩|쯤|짜리|가량)/,
];
/** 날짜 + 결과: 달 이름과 결과가 한 문장에. 날짜 + 운의 성격(「8월은 돈이 움직이는 달」)은 된다. */
export const DATED = new RegExp(`\\d{1,2}월[^.!?]*(${OUTCOME_WORD}|들어와요|생겨요|만나요|만나게 돼요|연락이 와요)`);
/** 보장 말(공유 PROPHECY guarantee와 같은 낱말 — 경계로 「불확실」은 빠진다). */
export const GUARANTEE = /반드시|무조건|틀림없이|100\s?%|확실(히|하게|해요|합니다)/;
/** 지금 상황 짐작: 「요즘 ~하고 있죠」 꼴 · 지난 일 단정. */
export const PRESUME: readonly RegExp[] = [
  /요즘[^.!?]*(죠|지요|잖아요)(?![가-힣])/,
  /(고 있|되고 있|지내고 있)(죠|지요|잖아요|을 거예요|으시죠|겠죠)(?![가-힣])/,
  /(했|였|었|봤|왔|셨)(죠|잖아요)(?![가-힣])/,
  /(이미|벌써|지금쯤) [^.!?]{0,20}(하고 있을|했을|되었을|됐을) 거예요/,
];
/**
 * 입력에 없는 상태 전제: 연애 중 조건에 결혼 준비(결혼 이야기가 오가는 중 · 양가 · 예식 …) · 솔로 조건에 연인 — 같은 문장에 조건(「~라면 · ~다면 · ~면」, 「~면서」는 아님)이 없으면 걸린다.
 * 「결혼 이야기가 오가면 …」 · 「결혼 이야기가 나오는 사이라면 …」은 조건이라 된다. 장면 · 쓰는 법(고객 글)만 본다 — 지금 맥락(C1 구절)은 상황 낱말 목록이라 빼고, 그대로 둔다(MAT-2a.1 명령 「C1은 그대로」).
 */
const WEDDING = /결혼 준비|결혼 이야기|예식|상견례|청첩장|웨딩|혼수|신혼집|식장|양가|동거나 결혼/;
const PARTNER = /연인|애인/;
const IF_CLAUSE = /면(?![가-힣])|라면|다면/;
/** 다른 사람의 마음 단정: 「상대는 당신을 좋아해요」 꼴. 「~기 쉬워요」처럼 단정이 아니면 안 걸린다. */
export const MIND = /(상대|상대방|그 사람|연인|애인|배우자|파트너|상사|동료|친구|가족|부모님?|아이)(는|은|가|이|도) [^.!?]{0,24}(좋아해요|좋아하고 있어요|사랑해요|싫어해요|원해요|바라요|기다리고 있어요|마음이 있어요|관심이 있어요|생각하고 있어요|서운해해요|서운해하고 있어요|미워해요|고마워해요|신경 쓰고 있어요|마음이 식었어요|마음이 없어요)(?![가-힣])/;
const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
/** requires를 주면 입력 상태 전제도 본다(장면 · 쓰는 법만 — textHits). */
export function layer4Hits(text: string, requires?: { readonly relationship: string }): Hit[] {
  const out: Hit[] = [];
  for (const re of OUTCOME) { const m = boundedMatch(text, re, false); if (m) { out.push({ rule: "4층 결과 확정", why: `결과 확정 「${m}」` }); break; } }
  const d = text.match(DATED); if (d) out.push({ rule: "4층 날짜 + 결과", why: `날짜 + 결과 「${d[0].slice(0, 24)}」` });
  const g = boundedMatch(text, GUARANTEE, false); if (g) out.push({ rule: "4층 보장 말", why: `보장 말 「${g}」` });
  for (const re of PRESUME) { const m = text.match(re); if (m) { out.push({ rule: "4층 지금 상황 짐작", why: `지금 상황 짐작 「${m[0].slice(0, 24)}」` }); break; } }
  if (requires) for (const s of sentences(text)) {
    const w = requires.relationship === "dating" ? s.match(WEDDING) : requires.relationship === "single" ? s.match(PARTNER) : null;
    if (w && !IF_CLAUSE.test(s)) { out.push({ rule: "4층 지금 상황 짐작", why: `입력에 없는 상태 전제(${requires.relationship} 조건에 「${w[0]}」 — 「~라면」 조건 없음)` }); break; }
  }
  const mi = text.match(MIND); if (mi) out.push({ rule: "4층 다른 사람 마음", why: `다른 사람 마음 단정 「${mi[0].slice(0, 24)}」` });
  return out;
}

// ── 말투(④) ──────────────────────────────────────────────
/** 해요체: 문장 끝이 「요」(+ . ! ?), 니다체 · 한다체 끝(다.)이 없다. */
export function notHaeyo(t: string): string | null {
  for (const s of sentences(t)) { const e = s.replace(/["'」』)\]]+$/, ""); if (!/(요|죠)[.!?]?$/.test(e)) return `문장 끝이 「요」가 아님 「…${e.slice(-10)}」`; }
  return null;
}

// ── 재료 꼴(⑤ · MATERIALS-03 §2) ─────────────────────────────
/** 장면 안 조언 꼴: 장면은 3층 「모습」만 — 「~면 좋아요 · ~두면 · ~해 보세요 · ~하세요」와 「~하면 덜 지쳐요」 같은 이득 조건은 쓰는 법으로. */
export const ADVICE: readonly RegExp[] = [
  /면 좋(아요|겠어요)/, /두면(?![가-힣])/, /보세요|하세요|세요[.!]?$|세요\.|마세요/, /(?<![가-힣])해 봐요|[가-힣] 봐요[.!]?$/,
  /(게|편이|쪽이) (좋아요|나아요|좋겠어요)/, /해야 해요|챙겨야|잊지 말/,
  /면[^.!?]{0,18}(덜|더) (지쳐요|편해요|가벼워요|수월해요|흔들려요|부딪혀요|서운해요|후회해요|피곤해요)/, /면[^.!?]{0,18}(줄어요|편해요|가벼워져요|수월해져요|오래가요|덜해요|쉬워져요)/,
];
/** 홀로 서기: 앞 글을 가리키는 말로 시작하지 않는다(그 · 이 · 그렇게 · 그때 · 이때 …). */
export const POINTER_START = /^(그|이|저|그런|이런|저런|그렇게|이렇게|그때|이때|그때는|이때는|그때엔|이때엔|그럴|이럴|그럴수록|이럴수록|그래서|그러면|그러니|그러니까|그런데|그래도|그리고|하지만|또|또한|게다가|반면|그걸|이걸|그것|이것|그게|이게|그건|이건|거기서|여기서|거기|여기|그만큼|이만큼|이러면|그러다|그러다가|이렇듯|그렇듯)$/;
export const firstWord = (t: string) => (t.trim().replace(/^["'「『(]+/, "").split(/\s+/)[0] ?? "").replace(/[,.!?·]+$/, "");
/** 기간 말: 세운·월운 단위는 해 · 달 한쪽만 가리키는 말을 쓰지 않는다 — 「~하는 해예요 · ~하는 달이에요 · 올해 · 이달 · ~하는 달이 있어요」와 가까운 꼴. 「올해나 이달」은 된다. */
export const PERIOD_ONE_SIDE: readonly RegExp[] = [
  /(?<![가-힣])올해(?!나 이달)/, /(?<!올해나 )(?<![가-힣])이달/, /(?<![가-힣])이번 (달|해)(?![가-힣])/, /(?<![가-힣])(이|그|올) (해|달)(?=에|엔|는|은|의|가|이|를|도|만|\s|$)/, /(?<![가-힣])한 해(?![가-힣])/,
  /(?<![가-힣])[가-힣]+ (해|달)(예요|이에요|에요|가 있어요|이 있어요|가 돼요|이 돼요|가 와요|이 와요)(?![가-힣])/,
];
export function periodWord(text: string): string | null { for (const re of PERIOD_ONE_SIDE) { const m = text.match(re); if (m) return m[0]; } return null; }
/** 「혼자 사는」 전제: 혼자 산다는 것은 입력에 없다(솔로도 가족과 살 수 있다 — MAT-3 #3). 「~라면」 조건으로 쓰거나 주거 말을 뺀다. */
export const ALONE_HOME = /(?<![가-힣])혼자 (사는|살 집|살)/;
/** 「조용」 꼴: 세기 낱말 「조용」(0점 영역)과 헷갈리는 「조용히 · 조용한 · 조용함」 — 고요 · 차분 · 한적으로(MAT-3 #4). */
export const QUIET_WORD = /조용(히|한|함|해|했)/;
/** 재료 꼴 두 가지(MAT-3.1 6) — 규칙 이름과 까닭. */
export function shapeWordHits(text: string): Hit[] {
  const out: Hit[] = [];
  const a = text.match(ALONE_HOME); if (a) out.push({ rule: "재료 꼴 · 혼자 사는 전제", why: `입력에 없는 주거 상태 「${a[0]}」` });
  const q = text.match(QUIET_WORD); if (q) out.push({ rule: "재료 꼴 · 조용 낱말", why: `세기 낱말과 헷갈리는 「${q[0]}」(고요 · 차분 · 한적으로)` });
  return out;
}

// ── 비슷함(④ · ⑤) ─────────────────────────────────────────
const norm = (t: string) => t.replace(/[\s.,!?·…「」『』()'"“”‘’~\-—:;]/g, "");
export function bigrams(t: string): Set<string> { const s = norm(t), out = new Set<string>(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; }
export function dice(a: Set<string>, b: Set<string>): number { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return (2 * n) / (a.size + b.size); }
/** 첫머리 = 앞 두 어절(문장 부호 뺌). */
export const openingOf = (t: string) => t.replace(/^[\s"'「]+/, "").split(/\s+/).slice(0, 2).join(" ").replace(/[.,!?·]/g, "");

/** 기존 재료 글(knowledge-v5 · paid/knowledge — 한글 15자 이상 문자열). 유사도 비교용 색인. */
export type KnowledgeIndex = { texts: string[]; grams: Set<string>[]; post: Map<string, number[]> };
let cachedIndex: KnowledgeIndex | null = null;
export function knowledgeIndex(root = process.cwd()): KnowledgeIndex {
  if (cachedIndex) return cachedIndex;
  const texts: string[] = [];
  const walkFs = (dir: string) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walkFs(p); else if (f.endsWith(".json") && !/source-index|id-map/.test(f)) walkJ(JSON.parse(readFileSync(p, "utf8"))); } };
  const walkJ = (v: unknown): void => { if (typeof v === "string") { if (v.length >= 15 && /[가-힣]/.test(v)) texts.push(v); } else if (Array.isArray(v)) v.forEach(walkJ); else if (v && typeof v === "object") Object.values(v).forEach(walkJ); };
  walkFs(join(root, "src/data/knowledge-v5")); walkFs(join(root, "src/data/paid/knowledge"));
  const uniq = [...new Set(texts)], grams = uniq.map(bigrams), post = new Map<string, number[]>();
  grams.forEach((g, i) => { for (const x of g) (post.get(x) ?? post.set(x, []).get(x)!).push(i); });
  cachedIndex = { texts: uniq, grams, post };
  return cachedIndex;
}
/** 가장 비슷한 기존 글과 그 점수(dice). */
export function nearestKnowledge(text: string, idx: KnowledgeIndex): { score: number; text: string } {
  const g = bigrams(text), count = new Map<number, number>();
  for (const x of g) { const p = idx.post.get(x); if (!p || p.length > 4000) continue; for (const i of p) count.set(i, (count.get(i) ?? 0) + 1); }
  let best = { score: 0, text: "" };
  const cands = [...count].sort((a, b) => b[1] - a[1]).slice(0, 40);
  for (const [i] of cands) { const s = dice(g, idx.grams[i]); if (s > best.score) best = { score: s, text: idx.texts[i] }; }
  return best;
}
export const SIMILAR_TO_KNOWLEDGE = 0.6;
export const SIMILAR_IN_KEY = 0.55;

// ── 출처(⑦) ───────────────────────────────────────────────
let sourceIds: { foundation: Set<string>; classic: Set<string> } | null = null;
export function sourceIndex(root = process.cwd()) {
  if (sourceIds) return sourceIds;
  const j = JSON.parse(readFileSync(join(root, "src/data/knowledge-v5/source-index.json"), "utf8")) as { foundation: { id: string }[]; classicSources: { id: string }[] };
  sourceIds = { foundation: new Set(j.foundation.map(f => f.id)), classic: new Set([...j.classicSources.map(c => c.id), "completion-sm4"]) };
  return sourceIds;
}
export function badSource(ref: string, root?: string): string | null {
  const s = sourceIndex(root);
  if (ref.startsWith("foundation:")) return s.foundation.has(ref.split("#")[0]) ? null : `source-index에 없는 foundation id 「${ref}」`;
  if (ref.startsWith("classic:")) { const id = ref.split(":")[1]; return s.classic.has(id) ? null : `source-index에 없는 classic 출처 「${id}」`; }
  return null;
}

// ── 값 · 뜻 표지(⑧) ─────────────────────────────────────────
const syll = (ch: string) => { const c = ch.charCodeAt(0) - 0xac00; return c < 0 || c > 11171 ? null : { base: ch.charCodeAt(0) - (c % 28), fin: c % 28 }; };
/** 표지의 활용형(어간 꼴, 두 글자 이상): 끝 글자에 받침이 없으면 ㄴ · ㄹ 받침 꼴(기대 → 기댄 · 기댈), ㄹ 받침이면 받침 뺀 꼴 · ㄴ 꼴(이끌 → 이끄 · 이끈). */
export function cueForms(cue: string): string[] {
  const last = cue.at(-1) ?? "", d = cue.length >= 2 ? syll(last) : null;
  if (!d) return [cue];
  const stem = cue.slice(0, -1), fin = (f: number) => stem + String.fromCharCode(d.base + f);
  return d.fin === 0 ? [cue, fin(4), fin(8)] : d.fin === 8 ? [cue, fin(0), fin(4)] : [cue];
}
/** 글에 표지가 있는지: 1자 한글 표지는 낱말 경계(앞 글자가 한글이 아님 — 주말 → 말은 빠짐), 두 글자 이상은 활용형까지. */
export function hasCue(text: string, cue: string): boolean {
  if (cue.length === 1 && HANGUL.test(cue)) return boundedMatch(text, new RegExp(cue), false) !== null;
  return cueForms(cue).some(f => text.includes(f));
}

// ── 행 꼴(①) ──────────────────────────────────────────────
/** R1 키 = 쉬어 갈 신호 8(fortune.ts REST_KINDS 충 · 형 · REST_LUCKS 겁재 · 편관 · STAGE_REST 병 · 사 · 묘 · 절 — 재료 열쇠 꼴). */
export const R1_KEYS = ["CHUNG", "HYEONG", "劫財", "偏官", "病", "死", "墓", "絶"] as const;
const domainOfSituation = (s: Situation): V2Domain => (s === "status:student" ? "study" : s.startsWith("status:") ? "work" : "love");
/** 장면 · 쓰는 법이 되는 행(MAT-2a.1 — 두 문장 장면의 둘째 문장을 「쓰는 법」 단위로 옮겼다). */
const SCENE_OR_USE = (k: string) => k === "장면" || k === "쓰는 법";
function rowShape(f: V2File, u: V2Unit): string[] {
  const out: string[] = [], tg = V2_TEN_GODS as readonly string[];
  const need = (ok: boolean, why: string) => { if (!ok) out.push(why); };
  const pairIdOk = (row: string) => { if (u.kind === "쓰는 법") need(u.id.endsWith(".use"), `${row} 쓰는 법 id는 「장면 id + .use」`); };
  switch (f.row) {
    case "P1":
      need(u.lens === "명리·기간" && u.period === "세운·월운", "P1 렌즈 · 기간"); need(tg.includes(u.key), `P1 키 「${u.key}」(십성)`);
      // MAT-3.2: 영역 없는(common) 기간 장면 — 큰 흐름 · 달 카드가 옛 장면 자리에 고르는 v2 장면(장면만 · 조건 없음).
      need(SCENE_OR_USE(u.kind), "P1은 장면 · 쓰는 법"); pairIdOk("P1"); need(u.domain === "common" ? u.kind === "장면" && JSON.stringify(u.requires) === JSON.stringify(ANY) : (PERIOD_DOMAINS_8 as readonly string[]).includes(u.domain), `P1 영역 「${u.domain}」(영역 8 · 또는 common 기간 장면 — 장면 · 조건 없음)`); need(!u.seat, "P1 자리 없음"); break;
    case "P2":
      need(u.lens === "명리·기간" && u.period === "세운·월운", "P2 렌즈 · 기간"); need((V2_RELATIONS as readonly string[]).includes(u.key), `P2 키 「${u.key}」`); need(!!u.seat, "P2 자리 필요");
      if (u.kind === "뜻") need(u.domain === "common", "P2 뜻 영역 common"); else { need(SCENE_OR_USE(u.kind), "P2는 뜻 · 장면 · 쓰는 법"); pairIdOk("P2"); if (u.seat) need(SEAT_DOMAINS[u.seat].includes(u.domain), `P2 ${u.seat} ${u.kind} 영역 「${u.domain}」(${SEAT_DOMAINS[u.seat].join(" · ")})`); } break;
    case "P3":
      need(u.lens === "명리·기간" && u.period === "세운·월운", "P3 렌즈 · 기간"); need((V2_SHINSAL as readonly string[]).includes(u.key), `P3 키 「${u.key}」`); need(!u.seat, "P3 자리 없음");
      if (u.kind === "뜻") need(u.domain === "common", "P3 뜻 영역 common"); else { need(SCENE_OR_USE(u.kind), "P3는 뜻 · 장면 · 쓰는 법"); pairIdOk("P3"); need((SHINSAL_DOMAINS[u.key as keyof typeof SHINSAL_DOMAINS] ?? []).includes(u.domain), `P3 ${u.key} ${u.kind} 영역 「${u.domain}」`); } break;
    case "P4":
      need(u.lens === "명리·기간" && u.period === "세운·월운", "P4 렌즈 · 기간"); need((V2_STAGES as readonly string[]).includes(u.key), `P4 키 「${u.key}」`); need(!u.seat, "P4 자리 없음");
      if (u.kind === "뜻") need(u.domain === "common", "P4 뜻 영역 common"); else { need(SCENE_OR_USE(u.kind), "P4는 뜻 · 장면 · 쓰는 법"); pairIdOk("P4"); need(u.domain === "condition" || u.domain === "work", `P4 ${u.kind} 영역 「${u.domain}」(컨디션 · 일)`); } break;
    case "P1s": {
      const [g, s] = u.key.split("@") as [string, Situation];
      need(u.lens === "명리·기간" && u.period === "세운·월운", "P1s 렌즈 · 기간"); need((V2_GROUPS as readonly string[]).includes(g) && (SITUATIONS as readonly string[]).includes(s), `P1s 키 「${u.key}」(묶음@상황)`);
      need(SCENE_OR_USE(u.kind), "P1s는 장면 · 쓰는 법"); pairIdOk("P1s");
      // MAT-3.2: 일 상태 키는 돈(money) 영역도 받는다(4장 돈 카드 · 7장 돈 — 묶음 × 일 상태 돈 장면).
      if ((SITUATIONS as readonly string[]).includes(s)) { need(JSON.stringify(u.requires) === JSON.stringify(requiresOf(s)), `P1s 상황 조건이 ${s}와 다름`); need(u.domain === domainOfSituation(s) || (u.domain === "money" && s.startsWith("status:")), `P1s 영역 「${u.domain}」(${domainOfSituation(s)}${s.startsWith("status:") ? " · money" : ""})`); }
      break;
    }
    case "M6": {
      const m = u.key.match(/^([a-z]+):(high|low)@([A-Z]+)$/);
      need(u.lens === "측정×기간" && u.period === "세운", "M6 렌즈 · 기간(「세운」 — 신년운 6장 해 단위, MATERIALS-03 §2)"); need(!!m && (V2_FACETS as readonly string[]).includes(m[1]) && (V2_GROUPS as readonly string[]).includes(m[3]), `M6 키 「${u.key}」(면:극@묶음)`);
      need(u.kind === "쓰는 법" && u.domain === "common", "M6는 쓰는 법 · common"); break;
    }
    case "R1":
      need(u.lens === "명리·기간" && u.period === "세운·월운", "R1 렌즈 · 기간"); need((R1_KEYS as readonly string[]).includes(u.key), `R1 키 「${u.key}」(쉬어 갈 신호 8)`); need(!u.seat, "R1 자리 없음");
      need(u.kind === "강점" && u.domain === "common", "R1은 강점 · common"); need(JSON.stringify(u.requires) === JSON.stringify(ANY), "R1 조건 없음"); break;
    case "C1":
      need(u.lens === "지금 맥락" && u.period === "공통", "C1 렌즈 · 기간"); need([...tg, ...V2_RELATIONS, ...V2_SHINSAL, ...V2_STAGES].includes(u.key), `C1 개념 「${u.key}」`);
      need(u.kind === "지금 맥락" && u.domain === "common", "C1은 지금 맥락 · common"); need(situationOf(u.requires) !== null, "C1 상황 조건은 공통 또는 상황 9 중 하나"); break;
  }
  return out;
}

/** 단위 하나가 담아야 할 표지 묶음들(⑧). 묶음마다 하나 이상. 쓰는 법도 장면과 같은 묶음. */
export function cueSetsOf(f: V2File, u: V2Unit): { label: string; cues: readonly string[] }[] {
  if (u.kind === "뜻") return [{ label: `${u.key} 이름`, cues: namesOf(u.key) }];
  if (f.row === "P1s") { const [g, s] = u.key.split("@"); return [{ label: `${g} 뜻`, cues: cuesOf(g) }, { label: `${s} 상황`, cues: cuesOf(s) }]; }
  if (f.row === "M6") { const m = u.key.match(/^([a-z]+):(high|low)@([A-Z]+)$/); return m ? [{ label: `${m[3]} 뜻`, cues: cuesOf(m[3]) }, { label: `${m[1]} 면`, cues: cuesOf(m[1]) }] : []; }
  const sets = [{ label: `${u.key} 뜻`, cues: cuesOf(u.key) }];
  if (f.row === "C1") { const s = situationOf(u.requires); if (s && s !== "공통") sets.push({ label: `${s} 상황`, cues: cuesOf(s) }); }
  return sets;
}

/** 단위 하나의 글 검사(②~⑤ · ⑧) — 규칙 이름과 까닭. 행 꼴 · 출처 · 유사도 · 되풀이는 파일 · 행에서 본다. */
export function textHits(f: V2File, u: V2Unit): Hit[] {
  const out: Hit[] = [...forbiddenHits(u.text), ...layer4Hits(u.text, u.kind === "장면" || u.kind === "쓰는 법" ? u.requires : undefined)];
  if (u.kind !== "지금 맥락" && u.kind !== "이미지") { const h = notHaeyo(u.text); if (h) out.push({ rule: "해요체", why: h }); }
  else if (/(니다|한다|이다)[.]?$/.test(u.text.trim())) out.push({ rule: "해요체", why: "구절 끝이 니다 · 한다체" });
  if (u.kind === "장면") for (const re of ADVICE) { const m = u.text.match(re); if (m) { out.push({ rule: "장면 조언 꼴", why: `장면 안 조언 「${m[0]}」 — 쓰는 법으로` }); break; } }
  if (u.kind === "장면" || u.kind === "쓰는 법") { const w = firstWord(u.text); if (POINTER_START.test(w)) out.push({ rule: "홀로 서기", why: `앞을 가리키는 말로 시작 「${w}」` }); }
  if (u.period === "세운·월운") { const w = periodWord(u.text); if (w) out.push({ rule: "기간 말", why: `세운·월운 단위에 해 · 달 한쪽 말 「${w}」(「때 · 시기」 또는 「올해나 이달」)` }); }
  out.push(...shapeWordHits(u.text));
  for (const s of cueSetsOf(f, u)) if (s.cues.length && !s.cues.some(c => hasCue(u.text, c))) out.push({ rule: "값 · 뜻 일치", why: `${s.label} 표지 없음(${s.cues.slice(0, 6).join(" · ")} …)` });
  return out;
}

export function checkMaterialFile(file: string, raw: unknown, opts: { index?: KnowledgeIndex; root?: string } = {}): MaterialProblem[] {
  const out: MaterialProblem[] = [];
  const parsed = V2FileSchema.safeParse(raw);
  if (!parsed.success) {
    for (const i of parsed.error.issues) { const p = i.path; const id = p[0] === "units" && typeof p[1] === "number" ? ((raw as V2File).units?.[p[1]]?.id ?? `#${p[1]}`) : "(파일)"; out.push({ file, id, check: "스키마 · 길이", why: `${p.join(".")}: ${i.message}` }); }
    return out;
  }
  const f = parsed.data, idx = opts.index ?? knowledgeIndex(opts.root);
  const ids = new Set<string>(), byId = new Map(f.units.map(u => [u.id, u] as const));
  for (const u of f.units) {
    const add = (check: string, why: string) => out.push({ file, id: u.id, check, why });
    if (ids.has(u.id)) add("스키마 · 길이", "id 되풀이"); ids.add(u.id);
    if (!u.id.startsWith(f.row.toLowerCase() + ".")) add("스키마 · 길이", `id는 「${f.row.toLowerCase()}.」로 시작`);
    for (const w of rowShape(f, u)) add("행 꼴", w);
    if (u.kind === "쓰는 법" && u.id.endsWith(".use")) {
      const sc = byId.get(u.id.slice(0, -4));
      const same = (k: keyof V2Unit) => JSON.stringify(sc?.[k]) === JSON.stringify(u[k]);
      if (!sc || sc.kind !== "장면") add("쓰는 법 짝", `짝 장면 「${u.id.slice(0, -4)}」이 이 파일에 없음`);
      else for (const k of ["key", "seat", "period", "domain", "requires", "source", "confidence"] as const) if (!same(k)) add("쓰는 법 짝", `짝 장면과 ${k}가 다름`);
    }
    for (const h of textHits(f, u)) add(h.rule, h.why);
    for (const r of u.source) { const b = badSource(r, opts.root); if (b) add("출처", b); }
    if (u.kind !== "뜻" && !u.source.some(r => r === "현대 해석" || r.startsWith("foundation:") || r.startsWith("classic:"))) add("출처", "뜻에서 끌어낸 글은 foundation · classic 또는 「현대 해석」");
    const near = nearestKnowledge(u.text, idx);
    if (near.score >= SIMILAR_TO_KNOWLEDGE) add("기존 재료 유사", `${near.score.toFixed(2)} 「${near.text.slice(0, 40)}」`);
  }
  // 같은 키 · 자리 · 종류 안: 첫머리 · 겹침
  const groups = new Map<string, V2Unit[]>();
  for (const u of f.units) { const k = `${u.key}|${u.seat ?? ""}|${u.kind}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(u); }
  for (const us of groups.values()) {
    const seen = new Map<string, string>();
    for (const u of us) {
      if (u.kind === "뜻") continue;
      const o = openingOf(u.text), prev = seen.get(o);
      if (prev) out.push({ file, id: u.id, check: "첫머리 되풀이", why: `「${o}」 — ${prev}와 같은 첫머리` }); else seen.set(o, u.id);
    }
    for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
      const s = dice(bigrams(us[i].text), bigrams(us[j].text));
      if (s >= SIMILAR_IN_KEY) out.push({ file, id: us[j].id, check: "장면 겹침", why: `${s.toFixed(2)} — ${us[i].id}와 겹침` });
    }
  }
  return out;
}

// ── 되풀이 상한(⑥ · MATERIALS-03 §2) ─────────────────────────
export const REPEAT = { endShare: 0.25, openingMax: 5, clauseShare: 0.25 } as const;
const lastWord = (s: string) => s.replace(/["'」』)\]…]+$/, "").replace(/[.!?]+$/, "").split(/\s+/).at(-1) ?? "";
/** 글의 꼴: 첫 문장 끝 어절 · 마지막 문장 끝 어절 · 첫 두 어절 · 첫 쉼표 앞 어절(없으면 null). */
export function shapeOf(t: string): { firstEnd: string; lastEnd: string; opening: string; clause: string | null } {
  const ss = sentences(t), first = ss[0] ?? t;
  return { firstEnd: lastWord(first), lastEnd: lastWord(ss.at(-1) ?? t), opening: openingOf(t), clause: first.includes(",") ? lastWord(first.split(",")[0]) : null };
}
/** 한 묶음(행 · 종류, 또는 타로 카드 한 장) 안 되풀이: 끝 어절 ≤ 25%(작은 묶음은 최소 1) · 같은 첫 두 어절 ≤ 5 · (clause면) 첫 쉼표 앞 어절 ≤ 25%. 넘는 값마다 문제 하나(그 값을 쓴 첫 단위 id). */
export function repeatProblems(items: readonly { readonly id: string; readonly text: string }[], label: string, file: string, opts: { clause?: boolean } = {}): MaterialProblem[] {
  const out: MaterialProblem[] = [], n = items.length, cap = Math.max(1, Math.floor(n * REPEAT.endShare));
  const tally = (get: (sh: ReturnType<typeof shapeOf>) => string | null, max: number, what: string) => {
    const m = new Map<string, string[]>();
    for (const it of items) { const v = get(shapeOf(it.text)); if (v) m.set(v, [...(m.get(v) ?? []), it.id]); }
    for (const [v, ids] of m) if (ids.length > max) out.push({ file, id: ids[0], check: "되풀이 상한", why: `${label} ${what} 「${v}」 ${ids.length}/${n}(상한 ${max})` });
  };
  tally(sh => sh.firstEnd, cap, "첫 문장 끝 어절");
  tally(sh => sh.lastEnd, cap, "마지막 문장 끝 어절");
  tally(sh => sh.opening, REPEAT.openingMax, "첫 두 어절");
  if (opts.clause) tally(sh => sh.clause, Math.max(1, Math.floor(n * REPEAT.clauseShare)), "첫 쉼표 앞 어절");
  return out;
}
/** 되풀이를 세는 종류: 장면 · 쓰는 법 · 뜻 · 강점(R1, MAT-3.1)(지금 맥락은 구절이라 뺀다 — 대응 표). */
const REPEAT_KINDS: readonly string[] = ["장면", "쓰는 법", "뜻", "강점"];

/** 타로 파일 이름: t1-tarot-*.json. */
export const isTarotFile = (path: string) => /(^|\/)t1-tarot-[^/]*\.json$/.test(path);
/** 타로 연애 칸 두 상황(만나는 사람이 있다면 · 혼자라면). */
const LOVE_WITH = /있다면|있으면|있는 사람|만나는 중|연애 중|함께하는 사람/, LOVE_ALONE = /혼자라면|혼자면|혼자인|없다면|없으면|솔로/;
/** 돈 칸: 투자 지시 · 상품 말 없음. 컨디션 칸: 의료 지시 · 의료 말 없음. 두 칸 모두 시기 말 없음(카드는 각도, 시기는 계산 값 — SELECT-02 §3). */
export const TAROT_FIELD_NO: Readonly<Partial<Record<TarotField, { readonly rule: string; readonly re: RegExp }>>> = {
  money: { rule: "타로 돈 칸 · 투자 지시", re: /투자|주식|코인|가상화폐|비트코인|부동산|대출|매수|매도|펀드|적금을? ?깨|빚을 내|수익률/ },
  condition: { rule: "타로 컨디션 칸 · 의료 지시", re: /병원|약을|약 ?먹|복용|치료|진단|수술|처방|검사를 받|의사|한의원|영양제|진료|약국/ },
};
export const TAROT_NO_TIME = /올해|이달|이번 ?(달|해|주)|\d{1,2}월|상반기|하반기|연말|연초|봄에|여름에|가을에|겨울에/;
export function checkTarotFile(file: string, raw: unknown, majorPath = "src/data/paid/tarot-major.json", root = process.cwd()): MaterialProblem[] {
  const out: MaterialProblem[] = [];
  const parsed = TarotFileSchema.safeParse(raw);
  if (!parsed.success) { for (const i of parsed.error.issues) out.push({ file, id: i.path.slice(0, 2).join("."), check: "스키마 · 길이", why: `${i.path.join(".")}: ${i.message}` }); return out; }
  const t: TarotFileV2 = parsed.data;
  const major = JSON.parse(readFileSync(join(root, majorPath), "utf8")).cards as { n: number; ko: string; en: string; roman: string; upright: string[]; reversed: string[] }[];
  const idx = knowledgeIndex(root);
  t.cards.forEach(c => {
    const id = `t1.${c.n}`, add = (check: string, why: string) => out.push({ file, id, check, why });
    const m = major.find(x => x.n === c.n)!;
    if (c.ko !== m.ko || c.en !== m.en || c.roman !== m.roman) add("이름 · 번호", `전통 이름 · 번호가 tarot-major.json과 다름(${c.n} ${c.ko} ${c.en} ${c.roman})`);
    const texts: [string, string][] = [["nameLine", c.nameLine], ...(["upright", "reversed"] as const).flatMap(side => TAROT_FIELDS.map(f => [`${side}.${f}`, c[side][f]] as [string, string]))];
    for (const [where, text] of texts) {
      for (const h of forbiddenHits(text)) add(h.rule, `${where}: ${h.why}`);
      for (const h of layer4Hits(text)) add(h.rule, `${where}: ${h.why}`);
      if (where !== "nameLine") { const h = notHaeyo(text); if (h) add("해요체", `${where}: ${h}`); if (sentences(text).length > 3) add("타로 3문장", `${where}: ${sentences(text).length}문장(칸마다 3문장 이하)`); }
      const near = nearestKnowledge(text, idx); if (near.score >= SIMILAR_TO_KNOWLEDGE) add("기존 재료 유사", `${where}: ${near.score.toFixed(2)}`);
      for (const h of shapeWordHits(text)) add(h.rule, `${where}: ${h.why}`);
      const field = where.split(".")[1] as TarotField | undefined, no = field ? TAROT_FIELD_NO[field] : undefined;
      if (no) { const m = text.match(no.re); if (m) add(no.rule, `${where}: 「${m[0]}」`); }
      if (field === "money" || field === "condition") { const m = text.match(TAROT_NO_TIME); if (m) add("타로 시기 말", `${where}: 「${m[0]}」(돈 · 컨디션 칸은 카드 뜻만 — 시기는 계산 값)`); }
    }
    if (boundedMatch(c.nameLine, new RegExp(c.ko), true)) add("타로 이름 되풀이", `nameLine에 카드 이름 「${c.ko}」(이름 한 줄 뜻은 이름을 되풀이하지 않음)`);
    for (const side of ["upright", "reversed"] as const) {
      const kws = (side === "upright" ? m.upright : m.reversed).flatMap(k => k.split(/\s+/)).map(w => w.slice(0, 2)).filter(w => w.length === 2);
      if (!kws.some(k => c[side].meaning.includes(k))) add("값 · 뜻 일치", `${side}.meaning에 열쇠말(${(side === "upright" ? m.upright : m.reversed).join(" · ")}) 표지 없음`);
      const love = c[side].love;
      if (!LOVE_WITH.test(love) || !LOVE_ALONE.test(love)) add("타로 연애 두 상황", `${side}.love: 만나는 사람이 있다면 · 혼자라면 둘 다(${LOVE_WITH.test(love) ? "" : "있다면 없음 "}${LOVE_ALONE.test(love) ? "" : "혼자라면 없음"})`);
    }
    const ops = new Map<string, string>();
    for (const [where, text] of texts) { if (where === "nameLine") continue; const o = openingOf(text); if (ops.has(o)) add("첫머리 되풀이", `${where} 「${o}」 — ${ops.get(o)}와 같음`); else ops.set(o, where); }
    for (const p of repeatProblems(texts.filter(([w]) => w !== "nameLine").map(([w, text]) => ({ id: `${id}.${w}`, text })), `카드 ${c.n} ${c.ko}`, file)) out.push({ ...p, id });
    if (!c.source.length) add("출처", "출처 없음");
  });
  return out;
}

/**
 * 폴더 전체(또는 묶음 하나) 검사: 파일마다 checkMaterialFile · checkTarotFile + 행 · 종류 안 되풀이 상한(행이 파일 둘에 걸쳐도 한 행으로) + 행 모양(장면 수).
 * only를 주면 그 단위만 본다(묶음 검사 — 되풀이 상한도 그 단위끼리, 행 모양은 건너뜀).
 */
/** MAT-3.2: P1 180 + 식상생재 돈 2 + 기간 장면 20 = 202 · P1s 90 + 돈 30 = 120. */
export const SCENE_TARGET: Readonly<Record<string, Readonly<Partial<Record<string, number>>>>> = { P1: { 장면: 202 }, P2: { 장면: 108, 뜻: 36 }, P3: { 장면: 48, 뜻: 6 }, P4: { 장면: 48, 뜻: 12 }, P1s: { 장면: 120 }, M6: { "쓰는 법": 200 }, R1: { 강점: 16 } };
export function checkFolder(dir = "src/data/paid/v2", opts: { root?: string; index?: KnowledgeIndex; only?: (id: string) => boolean } = {}): MaterialProblem[] {
  const root = opts.root ?? process.cwd(), idx = opts.index ?? knowledgeIndex(root), only = opts.only;
  const files = readdirSync(join(root, dir)).filter(f => f.endsWith(".json")).sort().map(f => join(dir, f));
  const out: MaterialProblem[] = [], rows = new Map<string, { file: string; u: V2Unit }[]>();
  for (const file of files) {
    const raw = JSON.parse(readFileSync(join(root, file), "utf8"));
    if (isTarotFile(file)) { out.push(...checkTarotFile(file, raw, undefined, root).filter(p => !only || only(p.id))); continue; }
    out.push(...checkMaterialFile(file, raw, { index: idx, root }).filter(p => !only || only(p.id)));
    const f = V2FileSchema.safeParse(raw);
    if (f.success) for (const u of f.data.units) if (!only || only(u.id)) (rows.get(f.data.row) ?? rows.set(f.data.row, []).get(f.data.row)!).push({ file, u });
  }
  for (const [row, us] of rows) for (const kind of REPEAT_KINDS) {
    const items = us.filter(x => x.u.kind === kind);
    if (items.length) out.push(...repeatProblems(items.map(x => ({ id: x.u.id, text: x.u.text })), `${row} ${kind}`, items[0].file, { clause: row === "M6" }));
  }
  if (!only) for (const [row, want] of Object.entries(SCENE_TARGET)) for (const [kind, n] of Object.entries(want)) {
    const have = (rows.get(row) ?? []).filter(x => x.u.kind === kind).length;
    if (have !== n) out.push({ file: dir, id: row, check: "행 모양", why: `${row} ${kind} ${have}개(목표 ${n} — 쓰는 법은 장면으로 세지 않음)` });
  }
  return out;
}

export { TAROT_FIELD_KO, LENGTH };

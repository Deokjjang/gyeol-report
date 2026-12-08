import "server-only";
/**
 * 유료 v2 재료 검사기(MAT-2a 3 · MATERIALS-02 §1.5 기계 검사). 시험(tests/unit/paid/v2/materials.test.ts)과 도구(tools/paid/v2-materials-check.ts)가 같은 함수를 쓴다.
 *  ① 스키마 · 길이 · 행 꼴(키 · 자리 · 영역 · 종류 · 상황 조건)
 *  ② 금지어: 예언 기준(02 §3.3 — annualSlots PROPHECY) · 시안 설명 말(slots DRAFT_WORDS) · 특정 상표 · 성별 단정 · 실존 인물
 *  ③ 해요체(본문) · 경향 표현(장면)
 *  ④ 같은 키 안의 첫머리 되풀이 · 장면끼리 겹침
 *  ⑤ 기존 재료(knowledge-v5 · paid/knowledge)와의 유사도
 *  ⑥ 값 · 뜻 일치(값마다 고전 뜻에서 뽑은 표지 낱말 — 예: 편재 장면에 「기회 · 부업 · 움직임 …」 중 하나)
 *  ⑦ 출처 칸(foundation id가 source-index에 있는지 · classic 출처 id)
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { PROPHECY } from "./annualSlots";
import { DRAFT_WORDS } from "./slots";
import {
  LENGTH, PERIOD_DOMAINS_8, SEAT_DOMAINS, SHINSAL_DOMAINS, SITUATIONS, TAROT_FIELDS, TAROT_FIELD_KO, TarotFileSchema, V2FileSchema,
  V2_FACETS, V2_GROUPS, V2_RELATIONS, V2_SHINSAL, V2_STAGES, V2_TEN_GODS, requiresOf, situationOf,
  type Situation, type TarotFileV2, type V2Domain, type V2File, type V2Unit,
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
  HWAGAE: ["혼자", "깊이", "몰두", "예술", "정신", "공부", "고요", "생각", "사색", "취향", "명상", "영감", "파고", "조용", "내면", "한 우물", "기록"],
  CHEON_EUL_GWIIN: ["도움", "귀인", "손 내밀", "도와", "소개", "연결", "조언", "든든", "기댈", "힘이 되", "윗사람", "덕분", "챙겨", "길을 열"],
  MUN_CHANG_GWIIN: ["글", "공부", "시험", "문서", "기록", "정리", "학습", "자격", "배움", "배우", "표현", "이해", "발표", "읽", "쓰기", "말로"],
  長生: ["시작", "새로", "싹", "자라", "배우", "첫", "돌봄", "오르", "활력", "기대", "새 출발", "움트", "생기"],
  沐浴: ["들뜨", "들떠", "새로운 것", "꾸미", "호기심", "흔들", "감정", "낯선", "시도", "설레", "변덕", "기분", "멋"],
  冠帶: ["자리", "갖추", "자신감", "나서", "인정", "실전", "의욕", "무대", "어엿", "차려", "준비가 된", "제 모습"],
  建祿: ["내 힘", "자립", "안정", "실력", "꾸준", "제 몫", "기반", "손에 익", "든든", "체력", "스스로", "제자리"],
  帝旺: ["정점", "최고", "넘치", "주도", "가장 세", "무리", "과열", "밀어붙", "기세", "절정", "꼭대기", "힘이 세"],
  衰: ["내려오", "힘을 빼", "노련", "여유", "속도를 줄", "경험", "조율", "차분", "한발 물러", "숨을 고르", "완급"],
  病: ["쉬어", "지치", "지쳐", "몸", "회복", "무리", "컨디션", "피로", "돌보", "느려", "쉼", "잠", "기운이 떨"],
  死: ["멈추", "멈춰", "끝", "정리", "내려놓", "쉬어", "조용", "한 템포", "마무리", "비우", "비워", "고요"],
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

// ── 금지어(②) ──────────────────────────────────────────────
export const BRANDS = /카카오|카톡|네이버|쿠팡|배민|배달의민족|인스타|유튜브|틱톡|당근마켓|당근에|토스|스타벅스|넷플릭스|삼성|애플|아이폰|갤럭시|페이스북|구글|챗GPT|GPT|링크드인|블라인드 앱|잡코리아|사람인|무신사|올리브영|다이소|노션|슬랙|디스코드|트위터|스레드|맥도날드|에어비앤비|야놀자|원티드|리멤버|번개장터/;
export const GENDER = /남편|아내|여자친구|남자친구|여친|남친|며느리|사위|시댁|처가|시어머니|시아버지|장모|장인어른|(?<![가-힣])(오빠|누나|언니)(?=$|[^가-힣]|가|는|도|의|와|에게|를|랑|한테|처럼)|여자(라서|는|들은|답게)|남자(라서|는|들은|답게)|여성(은|이라서|답게)|남성(은|이라서|답게)/;
const NIM_OK = /^(선생|고객|손|주인|부모|윗사|사람|사장|형|누|언니|오빠|어머|아버|할머|할아버|팀장|부장|과장|대표|교수|원장|선배)$/;
export function forbidden(text: string, opts: { skipFear?: boolean } = {}): string[] {
  const out: string[] = [];
  for (const p of PROPHECY) { if (opts.skipFear && p.kind === "fear") continue; const m = text.match(p.re); if (m) out.push(`예언 금지 ${p.kind} 「${m[0]}」`); }
  for (const m of text.matchAll(/(?<![가-힣])([가-힣]{1,4})님/g)) if (!NIM_OK.test(m[1])) out.push(`실존 인물 · 사람 이름 「${m[0]}」`);
  for (const m of text.matchAll(/(?<![가-힣])([가-힣]{2,4}) 씨(?=$|[^가-힣]|가|는|도|의|와|에게|께|를|랑|처럼|한테|만)/g)) out.push(`실존 인물 · 사람 이름 「${m[0]}」`);
  for (const re of DRAFT_WORDS) { const m = text.match(re); if (m) out.push(`시안 설명 말 「${m[0]}」`); }
  const b = text.match(BRANDS); if (b) out.push(`특정 상표 「${b[0]}」`);
  const g = text.match(GENDER); if (g) out.push(`성별 단정 「${g[0]}」`);
  return out;
}

// ── 말투(③) ──────────────────────────────────────────────
const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
/** 해요체: 문장 끝이 「요」(+ . ! ?), 니다체 · 한다체 끝(다.)이 없다. */
export function notHaeyo(t: string): string | null {
  for (const s of sentences(t)) { const e = s.replace(/["'」』)\]]+$/, ""); if (!/(요|죠)[.!?]?$/.test(e)) return `문장 끝이 「요」가 아님 「…${e.slice(-10)}」`; }
  return null;
}
/** 장면은 경향으로 쓴다(「~하기 쉬워요 · ~할 때가 있어요」, MATERIALS-02 §1.3). */
export const TENDENCY = /쉬워요|쉬운|있어요|때가|때예요|편이에요|기도 해요|곤 해요|수 있|좋아요|날이|무렵|지기 쉬|늘기|생기기|잦아|잦은|커지기|많아지|많아요|늘어요|늘어나|흐름이에요|때라|쪽이에요|쪽으로|해져요|돼요|지요|보여요|들어요|와요|생겨요|나요/;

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

// ── 행 꼴(①) ──────────────────────────────────────────────
const domainOfSituation = (s: Situation): V2Domain => (s === "status:student" ? "study" : s.startsWith("status:") ? "work" : "love");
function rowShape(f: V2File, u: V2Unit): string[] {
  const out: string[] = [], tg = V2_TEN_GODS as readonly string[];
  const need = (ok: boolean, why: string) => { if (!ok) out.push(why); };
  switch (f.row) {
    case "P1":
      need(u.lens === "명리·기간" && u.period === "세운·월운", "P1 렌즈 · 기간"); need(tg.includes(u.key), `P1 키 「${u.key}」(십성)`);
      need(u.kind === "장면", "P1은 장면"); need((PERIOD_DOMAINS_8 as readonly string[]).includes(u.domain), `P1 영역 「${u.domain}」(영역 8)`); need(!u.seat, "P1 자리 없음"); break;
    case "P2":
      need(u.lens === "명리·기간" && u.period === "세운·월운", "P2 렌즈 · 기간"); need((V2_RELATIONS as readonly string[]).includes(u.key), `P2 키 「${u.key}」`); need(!!u.seat, "P2 자리 필요");
      if (u.kind === "뜻") need(u.domain === "common", "P2 뜻 영역 common"); else { need(u.kind === "장면", "P2는 뜻 · 장면"); if (u.seat) need(SEAT_DOMAINS[u.seat].includes(u.domain), `P2 ${u.seat} 장면 영역 「${u.domain}」(${SEAT_DOMAINS[u.seat].join(" · ")})`); } break;
    case "P3":
      need(u.lens === "명리·기간" && u.period === "세운·월운", "P3 렌즈 · 기간"); need((V2_SHINSAL as readonly string[]).includes(u.key), `P3 키 「${u.key}」`); need(!u.seat, "P3 자리 없음");
      if (u.kind === "뜻") need(u.domain === "common", "P3 뜻 영역 common"); else { need(u.kind === "장면", "P3는 뜻 · 장면"); need((SHINSAL_DOMAINS[u.key as keyof typeof SHINSAL_DOMAINS] ?? []).includes(u.domain), `P3 ${u.key} 장면 영역 「${u.domain}」`); } break;
    case "P4":
      need(u.lens === "명리·기간" && u.period === "세운·월운", "P4 렌즈 · 기간"); need((V2_STAGES as readonly string[]).includes(u.key), `P4 키 「${u.key}」`); need(!u.seat, "P4 자리 없음");
      if (u.kind === "뜻") need(u.domain === "common", "P4 뜻 영역 common"); else { need(u.kind === "장면", "P4는 뜻 · 장면"); need(u.domain === "condition" || u.domain === "work", `P4 장면 영역 「${u.domain}」(컨디션 · 일)`); } break;
    case "P1s": {
      const [g, s] = u.key.split("@") as [string, Situation];
      need(u.lens === "명리·기간" && u.period === "세운·월운", "P1s 렌즈 · 기간"); need((V2_GROUPS as readonly string[]).includes(g) && (SITUATIONS as readonly string[]).includes(s), `P1s 키 「${u.key}」(묶음@상황)`);
      need(u.kind === "장면", "P1s는 장면");
      if ((SITUATIONS as readonly string[]).includes(s)) { need(JSON.stringify(u.requires) === JSON.stringify(requiresOf(s)), `P1s 상황 조건이 ${s}와 다름`); need(u.domain === domainOfSituation(s), `P1s 영역 「${u.domain}」(${domainOfSituation(s)})`); }
      break;
    }
    case "M6": {
      const m = u.key.match(/^([a-z]+):(high|low)@([A-Z]+)$/);
      need(u.lens === "측정×기간", "M6 렌즈"); need(!!m && (V2_FACETS as readonly string[]).includes(m[1]) && (V2_GROUPS as readonly string[]).includes(m[3]), `M6 키 「${u.key}」(면:극@묶음)`);
      need(u.kind === "쓰는 법" && u.domain === "common", "M6는 쓰는 법 · common"); break;
    }
    case "C1":
      need(u.lens === "지금 맥락" && u.period === "공통", "C1 렌즈 · 기간"); need([...tg, ...V2_RELATIONS, ...V2_SHINSAL, ...V2_STAGES].includes(u.key), `C1 개념 「${u.key}」`);
      need(u.kind === "지금 맥락" && u.domain === "common", "C1은 지금 맥락 · common"); need(situationOf(u.requires) !== null, "C1 상황 조건은 공통 또는 상황 9 중 하나"); break;
  }
  return out;
}

/** 단위 하나가 담아야 할 표지 묶음들(⑥). 묶음마다 하나 이상. */
export function cueSetsOf(f: V2File, u: V2Unit): { label: string; cues: readonly string[] }[] {
  if (u.kind === "뜻") return [{ label: `${u.key} 이름`, cues: namesOf(u.key) }];
  if (f.row === "P1s") { const [g, s] = u.key.split("@"); return [{ label: `${g} 뜻`, cues: cuesOf(g) }, { label: `${s} 상황`, cues: cuesOf(s) }]; }
  if (f.row === "M6") { const m = u.key.match(/^([a-z]+):(high|low)@([A-Z]+)$/); return m ? [{ label: `${m[3]} 뜻`, cues: cuesOf(m[3]) }, { label: `${m[1]} 면`, cues: cuesOf(m[1]) }] : []; }
  const sets = [{ label: `${u.key} 뜻`, cues: cuesOf(u.key) }];
  if (f.row === "C1") { const s = situationOf(u.requires); if (s && s !== "공통") sets.push({ label: `${s} 상황`, cues: cuesOf(s) }); }
  return sets;
}

export function checkMaterialFile(file: string, raw: unknown, opts: { index?: KnowledgeIndex; root?: string } = {}): MaterialProblem[] {
  const out: MaterialProblem[] = [];
  const parsed = V2FileSchema.safeParse(raw);
  if (!parsed.success) {
    for (const i of parsed.error.issues) { const p = i.path; const id = p[0] === "units" && typeof p[1] === "number" ? ((raw as V2File).units?.[p[1]]?.id ?? `#${p[1]}`) : "(파일)"; out.push({ file, id, check: "스키마 · 길이", why: `${p.join(".")}: ${i.message}` }); }
    return out;
  }
  const f = parsed.data, idx = opts.index ?? knowledgeIndex(opts.root);
  const ids = new Set<string>();
  for (const u of f.units) {
    const add = (check: string, why: string) => out.push({ file, id: u.id, check, why });
    if (ids.has(u.id)) add("스키마 · 길이", "id 되풀이"); ids.add(u.id);
    if (!u.id.startsWith(f.row.toLowerCase() + ".")) add("스키마 · 길이", `id는 「${f.row.toLowerCase()}.」로 시작`);
    for (const w of rowShape(f, u)) add("행 꼴", w);
    for (const w of forbidden(u.text)) add("금지어", w);
    if (u.kind !== "지금 맥락" && u.kind !== "이미지") { const h = notHaeyo(u.text); if (h) add("해요체", h); }
    else if (/(니다|한다|이다)[.]?$/.test(u.text.trim())) add("해요체", "구절 끝이 니다 · 한다체");
    if (u.kind === "장면" && !TENDENCY.test(u.text)) add("경향 표현", "장면은 경향으로(「~하기 쉬워요 · ~할 때가 있어요」)");
    for (const s of cueSetsOf(f, u)) if (s.cues.length && !s.cues.some(c => u.text.includes(c))) add("값 · 뜻 일치", `${s.label} 표지 없음(${s.cues.slice(0, 6).join(" · ")} …)`);
    for (const r of u.source) { const b = badSource(r, opts.root); if (b) add("출처", b); }
    if (u.kind !== "뜻" && !u.source.some(r => r === "현대 해석" || r.startsWith("foundation:") || r.startsWith("classic:"))) add("출처", "뜻에서 끌어낸 글은 foundation · classic 또는 「현대 해석」");
    const near = nearestKnowledge(u.text, idx);
    if (near.score >= SIMILAR_TO_KNOWLEDGE) add("기존 재료 유사", `${near.score.toFixed(2)} 「${near.text.slice(0, 40)}」`);
  }
  // 같은 키 안: 첫머리 · 장면 겹침
  const groups = new Map<string, V2Unit[]>();
  for (const u of f.units) { const k = `${u.key}|${u.seat ?? ""}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(u); }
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

/** 타로 파일 이름: t1-tarot-*.json. */
export const isTarotFile = (path: string) => /(^|\/)t1-tarot-[^/]*\.json$/.test(path);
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
      for (const w of forbidden(text)) add("금지어", `${where}: ${w}`);
      if (where !== "nameLine") { const h = notHaeyo(text); if (h) add("해요체", `${where}: ${h}`); }
      const near = nearestKnowledge(text, idx); if (near.score >= SIMILAR_TO_KNOWLEDGE) add("기존 재료 유사", `${where}: ${near.score.toFixed(2)}`);
    }
    for (const side of ["upright", "reversed"] as const) {
      const kws = (side === "upright" ? m.upright : m.reversed).flatMap(k => k.split(/\s+/)).map(w => w.slice(0, 2)).filter(w => w.length === 2);
      if (!kws.some(k => c[side].meaning.includes(k))) add("값 · 뜻 일치", `${side}.meaning에 열쇠말(${(side === "upright" ? m.upright : m.reversed).join(" · ")}) 표지 없음`);
    }
    const ops = new Map<string, string>();
    for (const [where, text] of texts) { if (where === "nameLine") continue; const o = openingOf(text); if (ops.has(o)) add("첫머리 되풀이", `${where} 「${o}」 — ${ops.get(o)}와 같음`); else ops.set(o, where); }
    if (!c.source.length) add("출처", "출처 없음");
  });
  return out;
}

export { TAROT_FIELD_KO, LENGTH };

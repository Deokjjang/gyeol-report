/** 프로필 입력 규칙(브라우저 · 서버 공용, SPEC 「가입부터 홈까지」 3). 서버가 다시 확인하고, DB(mirror_save_profile)가 마지막으로 막는다. */

export const HANDLE_PATTERN = /^[a-z0-9._]{3,20}$/;
/** 서비스 주소 · 운영 이름과 겹치는 아이디(다른 사람이 운영자처럼 보이지 않게). */
const RESERVED = new Set(["admin", "administrator", "gyeol", "gyeolreport", "gyeol_report", "gyeol.report", "official", "support", "help", "root", "system", "staff",
  "api", "auth", "dev", "login", "logout", "account", "products", "report", "reports", "free", "gift", "legal", "privacy", "terms", "refund", "null", "undefined", "me", "mine"]);

export type HandleProblem = "length" | "chars" | "dots" | "letters" | "reserved";
/**
 * 아이디 확인 문구(REDESIGN-01 13.2 표 + R4 답): 글자 규칙 위반(글자 · 점 · 글자 없음)은 「영문 소문자 · 숫자 · _ 만 쓸 수 있어요」, 길이는 「3~20자로 정해 주세요」.
 * 「.」은 지금처럼 받지만 문구에는 적지 않는다. 30일은 안내 10.
 */
const FORMAT = "영문 소문자 · 숫자 · _ 만 쓸 수 있어요";
export const HANDLE_MESSAGES: Readonly<Record<HandleProblem | "taken" | "cooldown", string>> = {
  length: "3~20자로 정해 주세요", chars: FORMAT, dots: FORMAT, letters: FORMAT,
  reserved: "이미 있는 아이디예요",
  taken: "이미 있는 아이디예요",
  cooldown: "30일에 한 번 바꿀 수 있어요.",
};

/** 입력 그대로 받아 소문자로 맞춘다(대소문자 무시). 앞뒤 공백 · 맨 앞 @는 뺀다. */
export const normalizeHandle = (value: string): string => value.trim().replace(/^@/, "").toLowerCase();

export function handleProblem(handle: string): HandleProblem | null {
  if (handle.length < 3 || handle.length > 20) return "length";
  if (!HANDLE_PATTERN.test(handle)) return "chars";
  if (handle.startsWith(".") || handle.endsWith(".") || handle.includes("..")) return "dots";
  if (!/[a-z0-9]/.test(handle)) return "letters";
  if (RESERVED.has(handle)) return "reserved";
  return null;
}

/** 이름: 친구에게 보이는 이름 2~10자(제어 문자 · 꺾쇠 제외). */
export const normalizeName = (value: string): string => value.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
export function nameProblem(name: string): string | null {
  const n = [...name].length;
  return n < 2 || n > 10 ? "닉네임은 2~10자예요" : null;
}

/** 생년월일(선택): YYYY-MM-DD, 1900~올해. 출생시간(선택): HH:MM, 생년월일이 있을 때만. */
export function birthProblem(date: string | null, time: string | null, now = new Date()): string | null {
  if (date === null) return time === null ? null : "출생시간은 생년월일과 함께 넣어 주세요.";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return "생년월일을 다시 확인해 주세요.";
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])], dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || y < 1900 || dt.getTime() > now.getTime()) return "생년월일을 다시 확인해 주세요.";
  if (time !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return "출생시간을 다시 확인해 주세요.";
  return null;
}

/** 30일 규칙: 마지막으로 바꾼 시각에서 30일 뒤(처음 만든 아이디는 바꾼 적이 없어 바로 바꿀 수 있다). */
export const HANDLE_COOLDOWN_DAYS = 30;
export function handleChangeAllowedAt(changedAt: string | null): string | null {
  return changedAt ? new Date(Date.parse(changedAt) + HANDLE_COOLDOWN_DAYS * 86_400_000).toISOString() : null;
}

// ── 카드 한마디(SPEC 「공유」): 20자 · 한 줄. 친구 랜딩 제목 · 링크 미리보기에 그대로 보이므로 욕설 · 비하 · 연락처 · 계좌 · 주소 · 이메일 · 주민번호를 거른다(v1 거르기 그대로).
//    친구에게 흔한 말(「미친 듯이 웃었다」 · 「시발점」)은 막지 않는다. 브라우저가 먼저 알려 주고, 서버가 같은 함수로 한 번 더 본다.
export const LINE_MAX = 20;
export const DEFAULT_LINE = "나는 어떤 사람이야?";
export const charCount = (value: string): number => [...value].length;
/** 한마디 정리: 한 줄 · 제어 문자 · 꺾쇠 · 겹친 띄어쓰기를 지운다. */
export const normalizeLine = (value: string): string => value.normalize("NFC").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim();
const LINE_MESSAGES = {
  abuse: "다른 사람이 상처받을 수 있는 말이 있어요. 고운 말로 바꿔 주세요.",
  phone: "전화번호는 빼 주세요.",
  account: "계좌번호처럼 보이는 숫자는 빼 주세요.",
  email: "이메일 주소는 빼 주세요.",
  address: "사는 곳 주소는 빼 주세요.",
  rrn: "주민등록번호처럼 보이는 숫자는 빼 주세요.",
} as const;
/** 욕설 · 비하(공백 · 기호 · 숫자를 지운 글자열에서 찾는다). 흔한 말과 겹치는 낱말은 넣지 않는다. */
const ABUSE = [
  "씨발", "시발", "씨빨", "시빨", "씨바", "시바새", "씨팔", "시팔", "ㅅㅂ", "ㅆㅂ", "ㅅㅂㄹㅁ", "병신", "븅신", "빙신", "ㅂㅅ", "좆", "존나", "졸라", "ㅈㄴ",
  "개새끼", "개새기", "개색기", "개색히", "개세끼", "새끼야", "ㅅㄲ", "지랄", "ㅈㄹ", "닥쳐", "엿먹", "꺼져라", "썅", "쌍놈", "쌍년", "미친놈", "미친년", "또라이", "돌아이",
  "니애미", "느금마", "느금", "니미", "애미", "애비없", "엠창", "앰창", "창녀", "걸레년", "찐따", "한남충", "한남", "김치녀", "된장녀", "틀딱", "급식충", "맘충", "애자", "장애새끼",
  "꼴통", "등신", "멍청한년", "멍청한놈", "죽어버려", "뒤져", "뒈져", "자살해",
];
/** 낱말 속에 욕설 글자가 우연히 들어가는 흔한 말(먼저 지운다). */
const SAFE = ["시발점", "시발역", "시바견", "시바이누", "한남동", "한남대교", "한남역", "애자일", "등신대", "니미츠"];

const stripForAbuse = (text: string) => {
  let t = text.toLowerCase();
  for (const w of SAFE) t = t.split(w).join(" ");
  return t.replace(/[\s\p{P}\p{S}0-9a-z]/gu, "");
};

/** 하이픈으로 이은 숫자 묶음(계좌 꼴) 또는 11자리 이상 이어진 숫자. 날짜(2026.11.27)는 점이라 잡지 않는다. */
const DIGITS = /\d{2,6}\s?[-–]\s?\d{2,6}\s?[-–]\s?\d{2,8}(?:\s?[-–]\s?\d{1,6})?|\d{11,}/g;
const EMAIL = /[A-Za-z0-9._%+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/;
const RRN = /\d{6}\s?[-–]\s?[1-4]\d{6}/;
const PHONE = /(?<!\d)(?:\+?82[\s.-]?)?0?1[016789][\s.\-]?\d{3,4}[\s.\-]?\d{4}|0(?:2|[3-6][1-5])[\s.\-]\d{3,4}[\s.\-]\d{4}|공일공\s?[-–]?/;
/** 도로명 · 지번 · 동호수 주소. 「○○로 12」 「○○길 3-4」 「○○동 123-4」 「101동 1203호」. */
const UNIT = "(?!\\s?(?:번|시|분|초|명|개|살|년|월|일|주|층|등|차|판|잔|권|줄|배|위|점|퍼|%|km|kg|cm))";
const ADDRESS = new RegExp([
  `[가-힣]{1,10}(?:로|길)\\s?\\d{1,4}(?:\\s?[-–]\\s?\\d{1,4})?(?:번길)?${UNIT}(?=\\s|$|[,.)])`,
  "\\d{1,4}\\s?동\\s?\\d{1,5}\\s?호",
  "[가-힣]{1,8}(?:동|읍|면)\\s?\\d{1,5}\\s?[-–]\\s?\\d{1,5}",
  "[가-힣]{1,8}(?:동|읍|면|리)\\s?\\d{1,5}\\s?번지",
  "(?:아파트|빌라|오피스텔)\\s?\\d{1,4}\\s?동",
].join("|"));
/** 계좌: 은행 이름 + 숫자, 또는 하이픈으로 이어진 긴 숫자(10자리 이상). */
const BANKS = /(?:국민|신한|우리|하나|농협|기업|카카오뱅크|카뱅|토스뱅크|케이뱅크|새마을|우체국|수협|부산|대구|광주|전북|경남|제주|씨티|sc제일|산업)(?:은행)?\s?[\d\s-]{8,}/i;

export function lineProblem(text: string): string | null {
  const t = text.normalize("NFC");
  const flat = stripForAbuse(t);
  if (ABUSE.some(w => flat.includes(w))) return LINE_MESSAGES.abuse;
  if (EMAIL.test(t)) return LINE_MESSAGES.email;
  if (RRN.test(t)) return LINE_MESSAGES.rrn;
  if (PHONE.test(t)) return LINE_MESSAGES.phone;
  if (BANKS.test(t) || /계좌/.test(t) && /\d{4,}/.test(t)) return LINE_MESSAGES.account;
  for (const m of t.match(DIGITS) ?? []) if (m.replace(/\D/g, "").length >= 10) return LINE_MESSAGES.account;
  if (ADDRESS.test(t)) return LINE_MESSAGES.address;
  return null;
}

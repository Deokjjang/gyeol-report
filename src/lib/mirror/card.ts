/**
 * 공유 카드 · 링크 미리보기 · 카카오 공유에 들어가는 글자(SPEC 「공유」). 브라우저 카드(2D 캔버스)와 서버 미리보기(next/og)가 같은 값을 쓴다.
 * 단계별(카드 아래 큰 글씨 / 작은 글씨):
 *  - 친구 답 전: 내가 본 나 이름 / 「내가 본 나」
 *  - 친구 답 있음: 68% / 「싱크로율」
 *  - 비교 분석 열린 뒤: 내가 본 나 이름 · 남이 본 나 이름 두 줄 / 「68% 싱크로율」
 * 화면 글자 「일치」는 「싱크로율」로(REDESIGN-01 5.6). 없앤 것: 「?%」 · 「남이 본 나 × 내가 아는 나」 · 「내 별자리에 별 하나 달아 줘」 · 단계 표시.
 */
import { QUESTION_BY_ID, testOf } from "../../data/mirror/questions";
import { normalizeLine } from "./profileRules";
import { fillName } from "./text";

/** 카드 숫자 · 이름(서버가 보고서와 같은 함수로 계산 — report.ts cardState). */
export type CardState = { selfName: string | null; othersName: string | null; agreement: number | null; friends: number };
/** 보고서 장면 공유(꼭지의 비교 장면 하나): 문항 · 친구 다수 쪽 · 그 문항에 답한 친구 n명 중 k명. 3명 원칙을 지난 장면(n 2 이상)만 만든다. */
export type SceneShare = { q: string; side: "a" | "b"; n: number; k: number };
/** 공유 카드가 있는 테스트(① ② ③ — ④는 친구 질문이 없어 카드가 없다). */
export type ShareTest = 1 | 2 | 3;
export const isShareTest = (v: unknown): v is ShareTest => v === 1 || v === 2 || v === 3;

/**
 * 테이프 글(MAIN-06 [2]): 테스트마다 따로 저장한 한 줄, 비우면 그 테스트 질문(「나 회피형이야?」 — 결과 이름은 쓰지 않는다, MAIN-05.2).
 * 공유 카드 · 친구 첫 화면 테이프 · 카톡 카드 설명이 같은 값을 쓴다.
 */
export const tapeText = (line: string | null | undefined, test: ShareTest): string => normalizeLine(line ?? "") || testOf(test).title;

/** 장면 카드 글: 「친구 3명 중 3명」 + 「민지는 모임이 끝나고 나면 아직 텐션이 남아 있다」(친구에게 보인 문장 그대로, 주어 = 주인 이름). */
export function sceneText(share: SceneShare, name: string): { count: string; text: string } | null {
  const q = QUESTION_BY_ID.get(share.q);
  if (!q?.friend || share.n < 2 || share.k < 1 || share.k > share.n) return null;
  return { count: `친구 ${share.n}명 중 ${share.k}명`, text: `${fillName(q.friend.situation, name)} ${fillName(q.friend[share.side], name)}` };
}

/** 「민지는 어떤 사람일까?」 — 링크 미리보기 og:title · 카카오 공유 제목(REDESIGN-01 3장: 한마디 「ㅇㅇ」만 제목으로 나가던 것을 바꿨다). */
export const askTitle = (name: string): string => fillName("{이름:은는} 어떤 사람일까?", name);
/** 친구 첫 화면(FriendApp) 질문 아래 줄(MAIN-03 10 — 짧게: 첫 묶음 약 2분, 이름이 남지 않는다). 링크 미리보기 · 카카오 설명은 테이프 글(tapeText — MAIN-06.1 [4]). */
export const SHARE_DESCRIPTION = "약 2분 · 익명";

/**
 * 카카오톡 공유 피드(21.5 · MAIN-06 [4]): 「○○은 어떤 사람일까?」 · 그 테스트 테이프 글(한 줄 — 비우면 그 테스트 질문, MAIN-06.1 [4]) · 「답하러 가기」 — 카드 · 단추 모두 내 링크.
 * 그림 = 표지 쪽이면 그 테스트 링크 미리보기 그림(1200×630), 내 사진 쪽이면 카카오에 올린 그림(Kakao.Share.uploadImage가 준 주소 · 크기).
 */
export function kakaoFeed(o: { name: string; line: string | null; test: ShareTest; url: string; image: string; width?: number; height?: number }) {
  const link = { mobileWebUrl: o.url, webUrl: o.url };
  return { objectType: "feed" as const, content: { title: askTitle(o.name), description: tapeText(o.line, o.test), imageUrl: o.image, imageWidth: o.width ?? 1200, imageHeight: o.height ?? 630, link }, buttons: [{ title: "답하러 가기", link }] };
}

/**
 * 공유 카드 글자 블록(REDESIGN-01 2장 · MAIN-06 [1], 1080 폭 기준 px — 좌우 여백 72 · 아래 여백 96, 큰 글자는 단계마다 하나만). 카드는 표지 그림 또는 내 사진 위에 이것을 그린다.
 *  - 친구 답 전(self): 「내가 본 나」(26, 흐림) · 이름(56) · 주소(30)
 *  - 싱크로율(sync): 「싱크로율」(26, 흐림) · 71%(168) · 「내가 본 나」 이름(38 — 둘째 줄부터는 이름표 뒤에 맞춘다) · 주소
 *  - 전체 열림(compare): 「내가 본 나」 이름(44) · 「남이 본 나」 이름(44) · 71% 싱크로율(80) · 주소
 *  - 이름 줄 수(NAME_LINES, MAIN-06.1 [1]): 글 칸(CARD_TEXT_W)에서 넘치면 접는다 — 실제 결 이름 721개는 아이폰 글꼴로 모두 두 줄 안.
 *    한글 폭이 넓은 기기 글꼴(1em)에서는 셋째 줄이 필요한 이름이 있어(친구 답 전 22 · 싱크로율 12) 말줄임으로 이름 끝이 잘리지 않게 셋째 줄까지 둔다.
 *  - 위: 왼쪽 = 「친구 수 보이기」를 켰을 때만 친구 수(30 — @아이디는 뺐다, 아래 주소와 겹침), 오른쪽 결리포트 로고(조금 크게).
 *  - 한 줄(예전 「한마디」)은 아래 글자 블록에서 빼고 테이프에 쓴다(tapeText). 장면 카드(보고서 장면)는 근거 줄 · 장면 문장 · 주소.
 */
export type CardTone = "main" | "sub" | "dim";
/** 이름 블록 최대 줄 수(위 「이름 줄 수」). */
export const NAME_LINES = 3;
export type CardBlock = {
  role: "label" | "name" | "sync" | "self" | "count" | "link" | "scene";
  text: string; size: number; tone: CardTone; weight: number; /** 최대 줄 수(넘치면 말줄임). */ lines: number;
  /** 같은 줄 앞에 작은 이름표(「내가 본 나」 이름 한 줄). */ prefix?: { text: string; size: number; tone: CardTone };
  /** 같은 줄 뒤 작은 말(「71% 싱크로율」). */ suffix?: { text: string; size: number; tone: CardTone };
  /** 이 블록 아래 간격(8의 배수). */ gap: number;
};
/** count = 위 왼쪽 친구 수(스위치를 껐거나 친구가 없으면 null). */
export type CardText = { count: string | null; stage: "self" | "sync" | "compare" | "scene"; blocks: CardBlock[] };
export const CARD_MARGIN = { side: 72, bottom: 96, top: 88 } as const;
/**
 * 글 칸 너비(MAIN-06.1 [1], 1080 폭 기준): 표지 오른쪽 아래 「ME!」 글씨(① ② ③ 같은 자리 — 카드 x 548부터, 세로 1451~1750) 앞 28px에서 끊는다(왼쪽 72 → 오른쪽 520).
 * 넘치는 이름은 접는다(글씨 크기는 그대로 — 줄 수는 NAME_LINES). 표지 카드 · 사진 카드 · 미리보기(같은 캔버스) 모두 같은 너비. 맨 아래 주소 줄만 표지 아래 검정 바탕이라 전체 너비.
 */
export const CARD_TEXT_W = 448;
/** 친구 수 줄(MAIN-02: 하늘 · 은하 말 없이 숫자만). */
export const friendsLine = (n: number): string => `친구 ${n}명이 답해 줬어요`;
export function cardText(o: { handle: string; state: CardState; showCount: boolean; host?: string; scene?: { count: string; text: string } | null }): CardText {
  const s = o.state, pct = s.agreement === null ? null : `${s.agreement}%`;
  const link: CardBlock = { role: "link", text: `${o.host ?? "gyeolreport.com"}/@${o.handle}`, size: 30, tone: "sub", weight: 400, lines: 1, gap: 0 };
  const count = o.showCount && s.friends > 0 ? friendsLine(s.friends) : null;
  if (o.scene) return { count, stage: "scene", blocks: [
    { role: "count", text: o.scene.count, size: 30, tone: "sub", weight: 500, lines: 1, gap: 16 },
    { role: "scene", text: o.scene.text, size: 52, tone: "main", weight: 500, lines: 5, gap: 32 }, link] };
  if (s.selfName && s.othersName && pct) return { count, stage: "compare", blocks: [
    { role: "label", text: "내가 본 나", size: 26, tone: "dim", weight: 400, lines: 1, gap: 8 },
    { role: "name", text: s.selfName, size: 44, tone: "main", weight: 500, lines: NAME_LINES, gap: 24 },
    { role: "label", text: "남이 본 나", size: 26, tone: "dim", weight: 400, lines: 1, gap: 8 },
    { role: "name", text: s.othersName, size: 44, tone: "main", weight: 500, lines: NAME_LINES, gap: 24 },
    { role: "sync", text: pct, size: 80, tone: "main", weight: 300, lines: 1, suffix: { text: "싱크로율", size: 30, tone: "sub" }, gap: 24 },
    link] };
  if (pct) return { count, stage: "sync", blocks: [
    { role: "label", text: "싱크로율", size: 26, tone: "dim", weight: 400, lines: 1, gap: 0 },
    { role: "sync", text: pct, size: 168, tone: "main", weight: 300, lines: 1, gap: 16 },
    ...(s.selfName ? [{ role: "self" as const, text: s.selfName, size: 38, tone: "main" as const, weight: 500, lines: NAME_LINES, prefix: { text: "내가 본 나", size: 26, tone: "dim" as const }, gap: 24 }] : []),
    link] };
  return { count, stage: "self", blocks: [
    { role: "label", text: "내가 본 나", size: 26, tone: "dim", weight: 400, lines: 1, gap: 8 },
    { role: "name", text: s.selfName ?? "나의 모든 결", size: 56, tone: "main", weight: 500, lines: NAME_LINES, gap: 24 },
    link] };
}

// ---------- 공유 카드 저장(MAIN-06 [2] · [3] — 테스트마다: 한 줄 · 고른 쪽 · 사진 · 맞춘 자리 · 검사) ----------
/** 사진 맞춘 자리: 카드 가운데에 오는 사진 위 점(x · y = 사진 폭 · 높이에 대한 0~1) · 확대(1 = 카드를 꽉 채우는 크기, 최대 4). 상자 크기와 상관없이 같은 자리 — 카드 · 카톡 · 친구 첫 화면이 같은 값을 쓴다. */
export type PhotoCrop = { x: number; y: number; zoom: number };
export const DEFAULT_CROP: PhotoCrop = { x: 0.5, y: 0.5, zoom: 1 };
export const ZOOM_MAX = 4;
export const validCrop = (c: unknown): c is PhotoCrop => {
  const v = c as PhotoCrop | null;
  return !!v && typeof v === "object" && [v.x, v.y, v.zoom].every(n => typeof n === "number" && Number.isFinite(n)) && v.x >= 0 && v.x <= 1 && v.y >= 0 && v.y <= 1 && v.zoom >= 1 && v.zoom <= ZOOM_MAX;
};
/** 사진 검사 상태: pending = 아직 통과 전(실패 · 5초 넘김 — 카드에는 쓰고 친구 첫 화면은 표지), pass = 통과. 걸린 사진은 저장하지 않는다. */
export type PhotoCheck = "pending" | "pass";
/** 한 테스트의 공유 카드 저장값(주인 화면). photo.url = 짧은 서명 주소(비공개 저장소). */
export type ShareCardView = { line: string | null; mode: "cover" | "photo"; photo: { url: string; crop: PhotoCrop; check: PhotoCheck } | null };
export const EMPTY_CARD: ShareCardView = { line: null, mode: "cover", photo: null };
/** 공유 시트가 받는 값: photo = 「내 사진」을 쓸 수 있는 환경인지(저장소 · 키가 없으면 탭을 숨긴다), blocked = 이번에 다시 검사해 걸린 테스트(「이 사진은 쓸 수 없어요」). */
export type ShareCardsView = { photo: boolean; cards: Record<ShareTest, ShareCardView>; blocked: ShareTest[] };
/** 사진 크기 · 횟수(FREE-01 §6): 폰에서 긴 변 1600px JPEG로 줄여 올림 · 원본 15MB 넘으면 거절 · 서버 2MB · 올리기는 칸마다 하루 3번(내리기는 제한 없음). */
export const PHOTO_RULES = { edge: 1600, sourceMax: 15 * 1024 * 1024, serverMax: 2 * 1024 * 1024, perDay: 3 } as const;
/** 사진 안내(MAIN-06 [3] · MAIN-06.1 [5], 해요체): 검사에 걸림(운영자가 표지로 바꾼 뒤 한 줄도 같은 말) · 원본 15MB 넘음 · 크기 말고 다른 까닭으로 못 엶 · 칸마다 하루 3번 넘음. */
export const PHOTO_BLOCKED = "이 사진은 쓸 수 없어요", PHOTO_TOO_BIG = "사진이 너무 커요", PHOTO_UNREADABLE = "이 사진은 열 수 없어요", PHOTO_DAILY = "하루에 세 번까지 올릴 수 있어요";

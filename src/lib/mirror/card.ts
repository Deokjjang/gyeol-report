/**
 * 공유 카드 · 링크 미리보기 · 카카오 공유에 들어가는 글자(SPEC 「공유」). 브라우저 카드(2D 캔버스)와 서버 미리보기(next/og)가 같은 값을 쓴다.
 * 단계별(카드 아래 큰 글씨 / 작은 글씨):
 *  - 친구 답 전: 내가 본 나 이름 / 「내가 본 나」
 *  - 친구 답 있음: 68% / 「싱크로율」
 *  - 비교 분석 열린 뒤: 내가 본 나 이름 · 남이 본 나 이름 두 줄 / 「68% 싱크로율」
 * 화면 글자 「일치」는 「싱크로율」로(REDESIGN-01 5.6). 없앤 것: 「?%」 · 「남이 본 나 × 내가 아는 나」 · 「내 별자리에 별 하나 달아 줘」 · 단계 표시.
 */
import { QUESTION_BY_ID } from "../../data/mirror/questions";
import { ATTACHMENT_LABEL, attachment, poleOf } from "./measure";
import { DEFAULT_LINE, normalizeLine } from "./profileRules";
import { fillName } from "./text";
import { ANSWER_ME_LABEL } from "./mainLinks";

/** 카드 숫자 · 이름(서버가 보고서와 같은 함수로 계산 — report.ts cardState). */
export type CardState = { selfName: string | null; othersName: string | null; agreement: number | null; friends: number };
/** 보고서 장면 공유(꼭지의 비교 장면 하나): 문항 · 친구 다수 쪽 · 그 문항에 답한 친구 n명 중 k명. 3명 원칙을 지난 장면(n 2 이상)만 만든다. */
export type SceneShare = { q: string; side: "a" | "b"; n: number; k: number };

export type CardFace = {
  handle: string; link: string;
  /** 큰 글씨 줄(이름 두 줄이면 labels가 같은 길이). */ big: string[]; labels: string[] | null;
  small: string; count: string | null; line: string;
  /** 장면 카드면 큰 글씨 대신 근거 줄 + 장면 문장. */ scene: { count: string; text: string } | null;
};

export function cardFace(o: { handle: string; state: CardState; showCount: boolean; line: string | null; host?: string; scene?: { count: string; text: string } | null }): CardFace {
  const s = o.state, full = !!(s.selfName && s.othersName);
  const pct = s.agreement === null ? null : `${s.agreement}%`;
  const big = full ? [s.selfName!, s.othersName!] : pct ? [pct] : [s.selfName ?? "나의 모든 결"];
  return {
    handle: `@${o.handle}`, link: `${o.host ?? "gyeolreport.com"}/@${o.handle}`,
    big, labels: full ? ["내가 본 나", "남이 본 나"] : null,
    small: full ? (pct ? `${pct} 싱크로율` : "") : pct ? "싱크로율" : "내가 본 나",
    count: o.showCount && s.friends > 0 ? `친구 ${s.friends}명이 답해 줬어요` : null,
    line: normalizeLine(o.line ?? "") || DEFAULT_LINE,
    scene: o.scene ?? null,
  };
}

/** 장면 카드 글: 「친구 3명 중 3명」 + 「민지는 모임이 끝나고 나면 아직 텐션이 남아 있다」(친구에게 보인 문장 그대로, 주어 = 주인 이름). */
export function sceneText(share: SceneShare, name: string): { count: string; text: string } | null {
  const q = QUESTION_BY_ID.get(share.q);
  if (!q?.friend || share.n < 2 || share.k < 1 || share.k > share.n) return null;
  return { count: `친구 ${share.n}명 중 ${share.k}명`, text: `${fillName(q.friend.situation, name)} ${fillName(q.friend[share.side], name)}` };
}

/** 「민지는 어떤 사람일까?」 — 링크 미리보기 og:title · 카카오 공유 제목(REDESIGN-01 3장: 한마디 「ㅇㅇ」만 제목으로 나가던 것을 바꿨다). */
export const askTitle = (name: string): string => fillName("{이름:은는} 어떤 사람일까?", name);
/** 친구 첫 화면(FriendApp) · 링크 미리보기 · 카카오 설명 기본값(MAIN-03 10 — 짧게: 첫 묶음 20문항 약 2분, 이름이 남지 않는다). */
export const SHARE_DESCRIPTION = "약 2분 · 익명";
/** og:description · 카카오 설명: 한마디가 있으면 한마디, 없으면 SHARE_DESCRIPTION. */
export const shareDescription = (line: string | null): string => normalizeLine(line ?? "") || SHARE_DESCRIPTION;

/** 카카오톡 공유 피드(21.5): 링크 미리보기(og)와 같은 제목 · 설명 · 그림(1200×630 — ANSWER ME 그림) + 「답하러 가기」 단추 — 둘 다 내 링크로. */
export function kakaoFeed(o: { name: string; line: string | null; url: string; image: string }) {
  const link = { mobileWebUrl: o.url, webUrl: o.url };
  return { objectType: "feed" as const, content: { title: askTitle(o.name), description: shareDescription(o.line), imageUrl: o.image, imageWidth: 1200, imageHeight: 630, link }, buttons: [{ title: "답하러 가기", link }] };
}

/**
 * 공유 카드 글자 블록(REDESIGN-01 2장, 1080 폭 기준 px — 좌우 여백 72 · 아래 여백 96, 큰 글자는 단계마다 하나만). 카드는 표지 그림(MAIN-02) 또는 내 사진 위에 이것을 그린다.
 *  - 친구 답 20개 전(self): 「내가 본 나」(26, 흐림) · 이름(56, 최대 2줄) · 한마디(34) · 주소(26)
 *  - 20개 ~ 전체 열림 전(sync): 「싱크로율」(26, 흐림) · 71%(168) · 「내가 본 나」 이름 한 줄(38) · (친구 수 켜면) 「친구 100명이 답해 줬어요」(30) · 한마디 · 주소
 *  - 전체 열림(compare — 85, 주인이 25를 안 했으면 60): 「내가 본 나」 이름(44) · 「남이 본 나」 이름(44) · 71% 싱크로율(80) · 친구 수 · 한마디 · 주소
 *  - 위: 왼쪽 @아이디(30), 오른쪽 결리포트 로고. 장면 카드(보고서 장면)는 근거 줄 · 장면 문장 · 주소.
 * 링크 미리보기(og) · 카카오 문구는 3장(R2)에서 이 값으로 옮긴다 — 지금은 cardFace를 그대로 쓴다.
 */
export type CardTone = "main" | "sub" | "dim";
export type CardBlock = {
  role: "label" | "name" | "sync" | "self" | "count" | "line" | "link" | "scene";
  text: string; size: number; tone: CardTone; weight: number; /** 최대 줄 수(넘치면 말줄임). */ lines: number;
  /** 같은 줄 앞에 작은 이름표(「내가 본 나」 이름 한 줄). */ prefix?: { text: string; size: number; tone: CardTone };
  /** 같은 줄 뒤 작은 말(「71% 싱크로율」). */ suffix?: { text: string; size: number; tone: CardTone };
  /** 이 블록 아래 간격(8의 배수). */ gap: number;
};
export type CardText = { handle: string; stage: "self" | "sync" | "compare" | "scene"; blocks: CardBlock[] };
export const CARD_MARGIN = { side: 72, bottom: 96, top: 88 } as const;
/** 친구 수 줄(MAIN-02: 하늘 · 은하 말 없이 숫자만). */
export const friendsLine = (n: number): string => `친구 ${n}명이 답해 줬어요`;
/** 두 축이 다 균형일 때 tapeAttach가 돌려주는 이름(기록 지도 이름 「균형」과 같은 말). */
export const TAPE_BALANCED = "균형";
/**
 * 공유 카드 테이프 라벨(MAIN-01 §12 · MAIN-03 7 — 표지 · 사진 카드 둘 다): 「{이름:은는} {애착 이름}일까?」, 결과가 아직 없으면 「나 회피형이야?」.
 * 두 축 다 균형이면 「{이름:은는} 어떤 사람일까?」(MAIN-04 5 — 「균형일까?」는 어색해서).
 */
export const tapeLabel = (name: string, attach: string | null): string =>
  !attach || !name ? ANSWER_ME_LABEL : fillName(attach === TAPE_BALANCED ? "{이름:은는} 어떤 사람일까?" : `{이름:은는} ${attach}일까?`, name);
/**
 * 테이프 라벨의 애착 이름 하나(MAIN-03 7): 기록 이름이 「A · B 사이」(한 축이 균형 띠 41~59)면 그 축 값이 기운 쪽 하나로 — 50 이상이면 높은 쪽(B), 아니면 A.
 * 라벨이 두 줄이 되지 않게. 둘 다 균형이면 TAPE_BALANCED(라벨은 「어떤 사람일까?」), 그 밖에는 기록 이름 그대로. 값은 반올림해서 넘긴다(report.ts와 같게).
 */
export function tapeAttach(check: number, dist: number): string {
  const r = attachment(check, dist);
  if (r.type === null) return TAPE_BALANCED;
  if (!r.alt) return ATTACHMENT_LABEL[r.type];
  const mid = poleOf(check) === "M" ? check : dist;
  return ATTACHMENT_LABEL[mid >= 50 ? r.alt : r.type];
}

export function cardText(o: { handle: string; state: CardState; showCount: boolean; line: string | null; host?: string; scene?: { count: string; text: string } | null }): CardText {
  const s = o.state, pct = s.agreement === null ? null : `${s.agreement}%`, line = normalizeLine(o.line ?? "") || DEFAULT_LINE;
  const link: CardBlock = { role: "link", text: `${o.host ?? "gyeolreport.com"}/@${o.handle}`, size: 26, tone: "sub", weight: 400, lines: 1, gap: 0 };
  const said: CardBlock = { role: "line", text: line, size: 34, tone: "main", weight: 500, lines: 2, gap: 16 };
  const count: CardBlock[] = o.showCount && s.friends > 0 ? [{ role: "count", text: friendsLine(s.friends), size: 30, tone: "sub", weight: 400, lines: 1, gap: 24 }] : [];
  const handle = `@${o.handle}`;
  if (o.scene) return { handle, stage: "scene", blocks: [
    { role: "count", text: o.scene.count, size: 30, tone: "sub", weight: 500, lines: 1, gap: 16 },
    { role: "scene", text: o.scene.text, size: 52, tone: "main", weight: 500, lines: 5, gap: 32 }, link] };
  if (s.selfName && s.othersName && pct) return { handle, stage: "compare", blocks: [
    { role: "label", text: "내가 본 나", size: 26, tone: "dim", weight: 400, lines: 1, gap: 8 },
    { role: "name", text: s.selfName, size: 44, tone: "main", weight: 500, lines: 2, gap: 24 },
    { role: "label", text: "남이 본 나", size: 26, tone: "dim", weight: 400, lines: 1, gap: 8 },
    { role: "name", text: s.othersName, size: 44, tone: "main", weight: 500, lines: 2, gap: 24 },
    { role: "sync", text: pct, size: 80, tone: "main", weight: 300, lines: 1, suffix: { text: "싱크로율", size: 30, tone: "sub" }, gap: 24 },
    ...count, said, link] };
  if (pct) return { handle, stage: "sync", blocks: [
    { role: "label", text: "싱크로율", size: 26, tone: "dim", weight: 400, lines: 1, gap: 0 },
    { role: "sync", text: pct, size: 168, tone: "main", weight: 300, lines: 1, gap: 16 },
    ...(s.selfName ? [{ role: "self" as const, text: s.selfName, size: 38, tone: "main" as const, weight: 500, lines: 1, prefix: { text: "내가 본 나", size: 26, tone: "dim" as const }, gap: 24 }] : []),
    ...count, said, link] };
  return { handle, stage: "self", blocks: [
    { role: "label", text: "내가 본 나", size: 26, tone: "dim", weight: 400, lines: 1, gap: 8 },
    { role: "name", text: s.selfName ?? "나의 모든 결", size: 56, tone: "main", weight: 500, lines: 2, gap: 24 },
    said, link] };
}

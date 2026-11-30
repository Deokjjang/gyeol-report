/**
 * 공유 카드 · 링크 미리보기 · 카카오 공유에 들어가는 글자(SPEC 「공유」). 브라우저 카드(2D 캔버스)와 서버 미리보기(next/og)가 같은 값을 쓴다.
 * 단계별(카드 아래 큰 글씨 / 작은 글씨):
 *  - 친구 답 전: 내가 본 나 이름 / 「내가 본 나」
 *  - 친구 답 있음: 68% / 「일치」
 *  - 비교 분석 열린 뒤: 내가 본 나 이름 · 남이 본 나 이름 두 줄 / 「68% 일치」
 * 없앤 것: 「?%」 · 「남이 본 나 × 내가 아는 나」 · 「내 별자리에 별 하나 달아 줘」 · 단계 표시 · 「싱크로율」.
 */
import { QUESTION_BY_ID } from "../../data/mirror/questions";
import { hash32 } from "./hash";
import { DEFAULT_LINE, normalizeLine } from "./profileRules";
import { fillName } from "./text";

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
    small: full ? (pct ? `${pct} 일치` : "") : pct ? "일치" : "내가 본 나",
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

/** 「민지는 어떤 사람일까?」(카카오 공유 제목 · 한마디가 없을 때 랜딩 · 미리보기 제목). */
export const askTitle = (name: string): string => fillName("{이름:은는} 어떤 사람일까?", name);
/** 랜딩 · 미리보기 제목: 한마디가 있으면 그것. */
export const shareTitle = (name: string, line: string | null): string => normalizeLine(line ?? "") || askTitle(name);
export const SHARE_DESCRIPTION = "질문 17개 · 2분 · 이름은 남지 않아요";

/** 미리보기 그림을 바꾸면 올린다(같은 주소를 메신저가 다시 받게). */
export const PREVIEW_DRAW_VERSION = 3;
/**
 * og:image 주소 꼬리(?v=…): 미리보기에 보이는 값(이름 · % · 친구 수 · 한마디 · 친구 수 스위치 · 답 받기)의 해시. 값이 바뀌면 주소가 바뀌어
 * 카카오 · 인스타 · 문자 앱이 새로 받는다(덕짱 3 답). 서버(랜딩 메타)와 화면(카카오 공유)이 같은 함수로 만든다.
 */
export function previewVersion(o: { state: CardState; line: string | null; showCount: boolean; receiving: boolean }): string {
  const s = o.state, line = normalizeLine(o.line ?? "") || null;
  const key = o.receiving ? [PREVIEW_DRAW_VERSION, s.selfName, s.othersName, s.agreement, o.showCount ? s.friends : null, line, o.showCount] : [PREVIEW_DRAW_VERSION, "off"];
  return hash32(JSON.stringify(key)).toString(36);
}
export const previewPath = (handle: string, version: string): string => `/api/mirror/og/${handle}?v=${version}`;

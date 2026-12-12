// 공유 카드 글: 카드 글자 블록(REDESIGN-01 2장 — render.test에서 옮김) · 카카오 피드 · 친구 수는 숫자만 · 테이프 = 그 테스트 한 줄(비면 질문, MAIN-06 [2]) · 카드 모양(MAIN-06 [1]).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import * as card from "../../../src/lib/mirror/card";
import { CARD_MARGIN, CARD_TEXT_W, cardText, DEFAULT_CROP, friendsLine, kakaoFeed, NAME_LINES, PHOTO_BLOCKED, PHOTO_DAILY, PHOTO_RULES, PHOTO_TOO_BIG, PHOTO_UNREADABLE, SHARE_DESCRIPTION, tapeText } from "../../../src/lib/mirror/card";
import { COVER_LABELS } from "../../../src/lib/mirror/mainLinks";
import { TEST_OG } from "../../../src/lib/mirror/meta";
import { buildFrame, COVER_H, COVER_TOP, coverMap, cropAt, drawCard, drawKakaoPhoto, FRAME_STYLE, FRAME_TIME, KAKAO_H, KAKAO_W, moveCrop, photoRect, SHADE_END, SHADE_SLOPE, SHADE_STRIP, shadeAt, TAPE_Y, tapeYOnCover, wrap } from "../../../src/components/mirror/share/drawCard";
import { LETTERS, WIN_POSTER } from "../../../src/components/main/covers/gl";

const read = (f: string) => readFileSync(f, "utf8");
/** 캔버스 대역: 부른 그리기 명령만 적어 둔다(글자 폭은 글자 수 × 20 — sized면 지금 글꼴 크기로: 한글 1em · 빈칸 0.25em · 그 밖 0.6em, 넓은 기기 글꼴 가정). */
const sizedWidth = (x: string, font: string) => { const px = Number(/(\d+)px/.exec(font)?.[1] ?? 10); return [...x].reduce((a, ch) => a + px * (/[가-힣]/.test(ch) ? 1 : ch === " " ? 0.25 : 0.6), 0); };
function fakeCtx(sized = false) {
  const calls: { m: string; a: unknown[] }[] = [], t: Record<string, unknown> = { font: "10px x" }, fonts: string[] = [];
  const ctx = new Proxy(t, {
    get(_, k: string) {
      if (k in t) return t[k];
      if (k === "measureText") return (x: string) => ({ width: sized ? sizedWidth(x, String(t.font)) : x.length * 20 });
      if (k === "createLinearGradient") return () => ({ addColorStop() {} });
      if (k === "getImageData") return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
      return (...a: unknown[]) => { calls.push({ m: k, a: k === "fillText" ? [...a, t.font] : a }); };
    },
    set(_, k: string, v) { t[k] = v; if (k === "font") fonts.push(String(v)); return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, fonts };
}
const NONE = { selfName: null, othersName: null, agreement: null, friends: 0 };
const PHOTO = { image: {} as CanvasImageSource, width: 1000, height: 1000, crop: DEFAULT_CROP };
const COVER = { image: {} as CanvasImageSource, width: 880, height: 1300 };

describe("공유 카드 글(MAIN-02 · MAIN-06)", () => {
  it("친구 수 줄은 하늘 · 은하 말 없이 숫자만", () => {
    expect(friendsLine(3)).toBe("친구 3명이 답해 줬어요");
    expect(friendsLine(3)).not.toMatch(/하늘|은하|별/);
  });
  it("MAIN-06 [2]: 테이프 = 그 테스트의 한 줄(비면 그 테스트 질문) — 카드는 고른 테스트 표지 · 사진 카드 스티커는 그 테스트 색 · 「한마디」 칸은 없다", () => {
    expect(COVER_LABELS).toMatchObject({ 1: "나 회피형이야?", 2: "나 리더형이야?", 3: "내 유머 방식은?" });
    expect([tapeText(null, 1), tapeText("", 2), tapeText("   ", 3), tapeText("  나  진짜?  ", 1)]).toEqual(["나 회피형이야?", "나 리더형이야?", "내 유머 방식은?", "나 진짜?"]);
    expect(Object.keys(card)).not.toContain("tapeLabel"); expect(Object.keys(card)).not.toContain("cardFace"); expect(Object.keys(card)).not.toContain("DEFAULT_LINE");
    const sheet = read("src/components/mirror/share/ShareSheet.tsx");
    expect(sheet).toContain("const label = tapeText(draftNorm !== null && !draftErr ? draftNorm : line, t);");
    expect(sheet).toContain("frame: { font: archivo.style.fontFamily, label, test: t }");
    // ② 카드는 576 정지 그림이 아니라 질감 원본에서 뽑은 880 그림(흐리지 않게). ① · ③은 그대로.
    expect(sheet).toContain('t === 2 ? "/covers/leader/card.jpg" : `/covers/${COVER_DIR[t]}/static.jpg`');
    expect(sheet).not.toMatch(/한마디|data-share-line-edit|cardFace/);
    expect(read("src/components/mirror/MirrorApp.tsx")).not.toMatch(/tapeLabel|tapeAttach|\btag=/);
    const text = cardText({ handle: "minji", state: NONE, showCount: false });
    // 테이프 글은 그 테스트의 한 줄(사진 카드도 같은 자리에 같은 글).
    const x = fakeCtx(); drawCard(x.ctx, { text, photo: PHOTO, frame: { font: "Archivo", label: tapeText(null, 2), test: 2 } });
    expect(x.calls.some(c => c.m === "fillText" && c.a[0] === "나 리더형이야?")).toBe(true);
  });
  it("MAIN-06 [1] · MAIN-06.2 [1]: 사진 카드 테이프는 표지 카드와 같은 자리(표지 60% 높이 · 오른쪽) — 작은 「ANSWER ME!」 스티커는 없다 · 연필 자리(tape)를 돌려준다", () => {
    const text = cardText({ handle: "minji", state: { ...NONE, selfName: "쉬는 날도 바쁜 대장" }, showCount: false });
    const label = COVER_LABELS[1];
    const a = fakeCtx(), outA = drawCard(a.ctx, { text, cover: COVER, frame: { font: "Archivo", label, test: 1 } });
    expect(a.calls.some(c => c.m === "fillText" && c.a[0] === label)).toBe(true);
    expect(a.calls.some(c => c.m === "strokeText" && c.a[0] === "ANSWER")).toBe(false);
    expect(COVER_H).toBe(Math.round(1300 * (1080 / 880)));
    expect(TAPE_Y).toBe(tapeYOnCover(COVER_H));
    expect(a.calls.some(c => c.m === "translate" && c.a[1] === TAPE_Y)).toBe(true);
    expect(TAPE_Y).toBeLessThan(1920 * 0.62); // 아래 글자 블록보다 위
    const b = fakeCtx(); drawCard(b.ctx, { text, cover: COVER });
    expect(b.calls.some(c => c.m === "fillText" && c.a[0] === label)).toBe(false);
    const c = fakeCtx(), outC = drawCard(c.ctx, { text, photo: PHOTO, frame: { font: "Archivo", label, test: 1 } });
    expect(c.calls.some(x => x.m === "strokeText")).toBe(false); // 왼쪽 위 작은 스티커(흰 테두리 글자)는 없다
    expect(c.calls.some(x => x.m === "translate" && x.a[1] === TAPE_Y)).toBe(true);
    expect(outA.tape).toEqual(outC.tape);
    expect(outC.tape).toMatchObject({ cy: TAPE_Y, angle: 5 });
    expect(outC.tape!.cx + outC.tape!.w / 2).toBeLessThanOrEqual(1080 - 72);
    // 연필 · ×는 화면 위에만(저장 그림 = 캔버스에는 없다).
    const sheet = read("src/components/mirror/share/ShareSheet.tsx");
    expect(sheet).toMatch(/data-share-tape-edit/); expect(sheet).toMatch(/data-share-photo-remove/);
    expect(read("src/components/mirror/share/drawCard.ts")).not.toMatch(/pencil|연필 그리|remove/);
  });
  it("MAIN-06 [1]: 위 줄 — 왼쪽 @아이디는 없고 「친구 수 보이기」를 켰을 때만 친구 수 · 로고는 조금 크게(46 · 17) · 주소는 맨 아래", () => {
    const state = { selfName: "몽상가", othersName: null, agreement: 71, friends: 3 };
    const on = fakeCtx(); drawCard(on.ctx, { text: cardText({ handle: "minji.k", state, showCount: true }), cover: COVER });
    const top = on.calls.filter(c => c.m === "fillText" && (c.a[2] as number) < 200);
    expect(top.map(c => c.a[0])).toEqual(["친구 3명이 답해 줬어요", "결리포트", ..."GYEOL REPORT"]);
    expect(top[0].a[1]).toBe(72);
    expect(top[1].a[3]).toMatch(/^800 46px/);
    expect(on.fonts.some(f => f.startsWith("500 17px"))).toBe(true);
    expect(on.calls.some(c => c.m === "fillText" && /@minji\.k$/.test(String(c.a[0])) && !String(c.a[0]).includes("/"))).toBe(false);
    const off = fakeCtx(); drawCard(off.ctx, { text: cardText({ handle: "minji.k", state, showCount: false }), cover: COVER });
    expect(off.calls.filter(c => c.m === "fillText" && (c.a[2] as number) < 200).map(c => c.a[0])[0]).toBe("결리포트");
    // 맨 아래 줄 = 주소(30).
    const texts = on.calls.filter(c => c.m === "fillText"), last = texts.at(-1)!;
    expect(last.a[0]).toBe("gyeolreport.com/@minji.k"); expect(last.a[3]).toMatch(/^400 30px/);
    expect(Math.max(...texts.map(c => c.a[2] as number))).toBe(last.a[2]);
  });
  it("MAIN-06 [1]: 글자 밑 그림자는 글자 줄 밑에만 — 짧은 줄 옆은 완만히, 글자 덩어리 끝 뒤는 옆으로 옅어져 표지 오른쪽 아래 「ME!」(x 600~1050 · y 1448~1718)는 어둡게 하지 않는다", () => {
    // 비교 단계 실제 자리(아래 여백 96 · 줄 높이 34 · 58 · 80 · 40)와 실제 글자 폭에 가까운 줄 끝(이름 10자 44px ≈ 400 · 주소 30px ≈ 405).
    const rows = [{ top: 1432, bottom: 1466, right: 202 }, { top: 1474, bottom: 1532, right: 472 }, { top: 1556, bottom: 1590, right: 202 }, { top: 1598, bottom: 1656, right: 472 }, { top: 1680, bottom: 1760, right: 343 }, { top: 1784, bottom: 1824, right: 477 }];
    // 글자 덩어리 끝(가장 긴 줄 477 + 40 = 517) 뒤 80px 안에서 옅어져 「ME!」 자리(x 600~)에는 없다.
    for (let x = 600; x <= 1050; x += SHADE_STRIP) expect(shadeAt(rows, x).weight, String(x)).toBe(0);
    expect(shadeAt(rows, 557).weight).toBeCloseTo(0.5);
    expect(shadeAt(rows, 100)).toEqual({ top: 1432, weight: 1 }); // 글자 아래는 첫 줄부터
    // 짧은 줄(이름표 202) 옆은 완만히: 이웃 띠 사이 위 끝 차이가 띠 폭 × SHADE_SLOPE 이하 — 세로 선이 생기지 않는다.
    for (let x = 0; x < 1080; x += SHADE_STRIP) expect(Math.abs(shadeAt(rows, x + SHADE_STRIP).top - shadeAt(rows, x).top), String(x)).toBeLessThanOrEqual(SHADE_STRIP * SHADE_SLOPE + 1e-9);
    // 카드: 그림자 띠(폭 12)는 글자가 있는 왼쪽에서만 위로 올라온다 — 표지 · 사진 둘 다.
    for (const bg of [{ cover: COVER }, { photo: PHOTO }]) {
      const x = fakeCtx(); drawCard(x.ctx, { text: cardText({ handle: "minji.k", state: { selfName: "몽상가", othersName: "산책자", agreement: 71, friends: 3 }, showCount: false }), ...bg });
      const strips = x.calls.filter(c => c.m === "fillRect" && c.a[2] === SHADE_STRIP);
      expect(strips.length).toBeGreaterThan(20);
      expect(strips.find(c => c.a[0] === 0)!.a[1]).toBeLessThan(1432); // 왼쪽(글자 아래)은 첫 줄 위부터
      expect(strips.filter(c => (c.a[0] as number) >= 900).every(c => (c.a[1] as number) >= 1718)).toBe(true); // 오른쪽은 「ME!」 아래에서만(또는 없음)
    }
  });
  it("MAIN-06 [3]: 사진 맞춘 자리 = 사진 위 점 + 확대 — 상자가 달라도 같은 점이 가운데, 사진 밖은 비지 않게 막는다 · 카톡은 카드 가운데 2:1(800×400)", () => {
    const p = { width: 1600, height: 1200 };
    const r = photoRect({ ...p, crop: DEFAULT_CROP });
    expect([r.w / r.h, r.h]).toEqual([1600 / 1200, 1920]);
    expect(r.x + r.w / 2).toBeCloseTo(540);
    // 끝까지 끌면 사진 가장자리에서 멈춘다.
    const left = moveCrop(p, DEFAULT_CROP, 5000, 0);
    expect(photoRect({ ...p, crop: left }).x).toBe(0);
    const zoomed = moveCrop(p, DEFAULT_CROP, 0, 0, 9);
    expect(zoomed.zoom).toBe(4);
    expect(cropAt(p, photoRect({ ...p, crop: { x: 0.3, y: 0.5, zoom: 2 } }), 2)).toEqual({ x: 0.3, y: 0.5, zoom: 2 });
    // 친구 첫 화면(880×1300) · 카톡 띠도 같은 점을 가운데에.
    const crop = { x: 0.4, y: 0.5, zoom: 2 }, f = photoRect({ ...p, crop }, 880, 1300);
    expect((440 - f.x) / f.w).toBeCloseTo(0.4);
    // 카톡 그림 = 다 그린 사진 카드(1080×1920)의 가운데 2:1 띠(y 690~1230)를 800×400으로(MAIN-06.2 [1]).
    const k = fakeCtx(), cardImg = {} as CanvasImageSource; drawKakaoPhoto(k.ctx, cardImg);
    expect([KAKAO_W, KAKAO_H]).toEqual([800, 400]);
    expect(k.calls.find(c => c.m === "drawImage")!.a).toEqual([cardImg, 0, 690, 1080, 540, 0, 0, 800, 400]);
    expect(COVER_TOP).toBe(184);
    expect(PHOTO_RULES).toEqual({ edge: 1600, sourceMax: 15 * 1024 * 1024, serverMax: 2 * 1024 * 1024, perDay: 3 });
  });
});

describe("공유 카드 글자(REDESIGN-01 2장 · MAIN-06)", () => {
  it("카카오톡 공유: 「○○은 어떤 사람일까?」 · 한 줄(비면 그 테스트 질문 — 테이프와 같은 규칙, MAIN-06.1 [4]) · 「답하러 가기」 — 표지 쪽은 그 테스트 미리보기 그림 1200×630, 사진 쪽은 카카오에 올린 그림 크기", () => {
    const url = "https://gyeolreport.com/@minji.k", image = "https://gyeolreport.com/og/og-answerme-1200x630.jpg";
    const f = kakaoFeed({ name: "민지", line: null, test: 1, url, image });
    expect(f.content.title).toBe("민지는 어떤 사람일까?"); expect(f.content.description).toBe("나 회피형이야?");
    expect(([1, 2, 3] as const).map(test => kakaoFeed({ name: "민지", line: "   ", test, url, image }).content.description)).toEqual(["나 회피형이야?", "나 리더형이야?", "내 유머 방식은?"]);
    for (const test of [1, 2, 3] as const) for (const line of [null, "", "  나  진짜?  "]) expect(kakaoFeed({ name: "민지", line, test, url, image }).content.description).toBe(tapeText(line, test));
    expect(SHARE_DESCRIPTION).toBe("약 2분 · 익명"); // 친구 첫 화면 질문 아래 줄은 그대로
    expect(Object.keys(card)).not.toContain("shareDescription");
    expect([f.content.imageUrl, f.content.imageWidth, f.content.imageHeight]).toEqual([image, 1200, 630]);
    expect(f.buttons).toEqual([{ title: "답하러 가기", link: { mobileWebUrl: url, webUrl: url } }]); expect(f.content.link.webUrl).toBe(url);
    expect(kakaoFeed({ name: "덕민", line: "  나는 어떤 사람이야?  ", test: 2, url, image }).content).toMatchObject({ title: "덕민은 어떤 사람일까?", description: "나는 어떤 사람이야?" });
    expect(kakaoFeed({ name: "민지", line: null, test: 3, url, image: "https://k.kakaocdn.net/x.jpg", width: 800, height: 400 }).content).toMatchObject({ imageWidth: 800, imageHeight: 400 });
    // 링크 미리보기(og:description)도 같은 규칙 — 그 테스트 한 줄, 비면 그 테스트 질문(/@아이디는 ①).
    expect(read("src/app/u/[handle]/page.tsx")).toContain('description = on ? tapeText(d.cards[test ?? 1].line, test ?? 1) : "나의 모든 결"');
    // 카톡 단추는 그 테스트를 넘긴다(표지 · 사진 둘 다).
    expect(read("src/components/mirror/share/ShareSheet.tsx").match(/kakaoFeed\(\{ name: p\.name, line: feedLine, test, url,/g)).toHaveLength(2);
    expect(TEST_OG[2]).toMatchObject({ url: "/og/og-leader-1200x630.jpg", width: 1200, height: 630 });
    expect(TEST_OG[3]).toMatchObject({ url: "/og/og-humor-1200x630.jpg", width: 1200, height: 630 });
    const sheet = read("src/components/mirror/share/ShareSheet.tsx");
    expect(sheet).toContain("const og = TEST_OG[t];");
    expect(sheet).toMatch(/kakao\.uploadImage\(\{ file: dt\.files \}\)/);
    expect(sheet).toMatch(/jpeg\.size > 5 \* 1024 \* 1024/);
  });
  it("MAIN-06 [4]: 아래 버튼 셋 — 카카오톡(키 · 운영만) · 공유(폰 공유 목록, 없으면 「링크 복사됨」) · 사진 저장(끝났을 때만 「사진 저장됨」) · 인스타 버튼 없음", () => {
    const sheet = read("src/components/mirror/share/ShareSheet.tsx");
    expect(sheet).toContain('env.kakao ? ["kakao", "share", "save"] : ["share", "save"]');
    expect(sheet).toContain('LINK_COPIED = "링크 복사됨", PHOTO_SAVED = "사진 저장됨"');
    expect(sheet).toMatch(/navigator\.share\(\{ url \}\)/);
    expect(sheet).toMatch(/navigator\.share\(\{ files: \[f0\] \}\)\.then\(\(\) => p\.say\(PHOTO_SAVED\)/);
    expect(sheet).not.toMatch(/instagram|인스타/i);
    expect(sheet).toMatch(/kakao: !!kakaoKey && !onTrialHost\(location\.hostname\)/);
    // 원본 15MB 넘으면 받지 않는다(「사진이 너무 커요」) · 그 밖에 못 엶 = 「이 사진은 열 수 없어요」(MAIN-06.1 [5]) · 긴 변 1600 JPEG · 2MB 이하.
    expect(sheet).toContain("if (f0.size > PHOTO_RULES.sourceMax) { p.say(PHOTO_TOO_BIG); return; }");
    expect(sheet).toContain('catch (e) { p.say((e as Error)?.message === "TOO_LARGE" ? PHOTO_TOO_BIG : PHOTO_UNREADABLE); return; }');
    expect(sheet).not.toMatch(/OPEN_FAIL|사진을 열지 못했습니다/);
    expect([PHOTO_TOO_BIG, PHOTO_UNREADABLE, PHOTO_DAILY, PHOTO_BLOCKED]).toEqual(["사진이 너무 커요", "이 사진은 열 수 없어요", "하루에 세 번까지 올릴 수 있어요", "이 사진은 쓸 수 없어요"]);
    expect(read("src/lib/mirror/api.ts")).toContain('json({ code: "PHOTO_LIMIT", error: PHOTO_DAILY }, 429)');
    expect(sheet).toContain("PHOTO_RULES.edge / Math.max(src.width, src.height)");
    expect(sheet).toContain("b.size <= PHOTO_RULES.serverMax");
  });
  const base = { handle: "minji.k", showCount: true };
  it("친구 답 전: 「내가 본 나」(26, 흐림) · 이름(56, 넘치면 접음) · 주소(30) — 한 줄은 테이프로 옮겨 아래 블록에 없다", () => {
    const t = cardText({ ...base, state: { selfName: "설명은 세 줄까지만 듣는 몽상가", othersName: null, agreement: null, friends: 0 } });
    expect(t.stage).toBe("self");
    expect(t.blocks.map(b => [b.role, b.size, b.tone])).toEqual([["label", 26, "dim"], ["name", 56, "main"], ["link", 30, "sub"]]);
    expect(t.blocks[1].lines).toBe(NAME_LINES);
    expect(t.blocks.at(-1)!.text).toBe("gyeolreport.com/@minji.k");
    expect(t.count).toBeNull(); // 친구가 없으면 스위치를 켜도 없음
  });
  it("싱크로율: 「싱크로율」(26) · 71%(168, 큰 글자 하나) · 「내가 본 나」 이름(38, 넘치면 접음) · 주소 — 친구 수는 위 줄(스위치)", () => {
    const t = cardText({ ...base, state: { selfName: "몽상가", othersName: null, agreement: 71, friends: 100 } });
    expect(t.stage).toBe("sync");
    expect(t.blocks.map(b => [b.role, b.size])).toEqual([["label", 26], ["sync", 168], ["self", 38], ["link", 30]]);
    expect(t.blocks[0].text).toBe("싱크로율"); expect(t.blocks[1].text).toBe("71%"); expect(t.blocks[2].lines).toBe(NAME_LINES); expect(t.blocks[2].prefix?.text).toBe("내가 본 나");
    expect(t.count).toBe(friendsLine(100)); expect(friendsLine(100)).toBe("친구 100명이 답해 줬어요");
    expect(t.blocks.filter(b => b.size >= 80)).toHaveLength(1);
  });
  it("비교 열림: 내가 본 나 이름(44) · 남이 본 나 이름(44) · 71% 싱크로율(80) · 주소, 스위치 끄면 친구 수 없음", () => {
    const t = cardText({ ...base, showCount: false, state: { selfName: "몽상가", othersName: "산책자", agreement: 71, friends: 3 } });
    expect(t.stage).toBe("compare");
    expect(t.blocks.map(b => [b.role, b.size, b.text])).toEqual([["label", 26, "내가 본 나"], ["name", 44, "몽상가"], ["label", 26, "남이 본 나"], ["name", 44, "산책자"], ["sync", 80, "71%"], ["link", 30, "gyeolreport.com/@minji.k"]]);
    expect(t.blocks[4].suffix?.text).toBe("싱크로율");
    expect(t.blocks.every(b => b.gap % 8 === 0)).toBe(true);
    expect(t.count).toBeNull();
  });
  // MAIN-06.1 [1]: 실제 결 이름 중 가장 넓은 것(선물도 쓸모로 고르는 분위기메이커 · 15자) · 14자 예 · 띄어쓰기 없는 14자.
  const LONG = ["선물도 쓸모로 고르는 분위기메이커", "샤워 중 세계관 짜는 분위기메이커", "가나다라마바사아자차카타파하"];
  it("MAIN-06.1 [1]: 긴 이름 — 글 칸은 표지 「ME!」(x 548~) 앞 520에서 끊고 넘치면 접는다(말줄임 없음 · 글씨 크기 그대로) · 주소 줄만 전체 너비 · 표지 · 사진 카드 같은 규칙", () => {
    expect(CARD_MARGIN.side + CARD_TEXT_W).toBe(520); expect(SHADE_END).toBe(520);
    const states = [{ ...NONE, selfName: LONG[0] }, { ...NONE, selfName: LONG[1], agreement: 71, friends: 3 }, { selfName: LONG[0], othersName: LONG[1], agreement: 71, friends: 3 }, { ...NONE, selfName: LONG[2] }];
    for (const state of states) for (const bg of [{ cover: COVER }, { photo: PHOTO, frame: { font: "Archivo", label: "나 회피형이야?", test: 1 as const } }]) {
      const x = fakeCtx(true), text = cardText({ handle: "minji.kim.2026", state, showCount: false });
      drawCard(x.ctx, { text, ...bg });
      const body = x.calls.filter(c => c.m === "fillText" && (c.a[2] as number) > 1000 && c.a[0] !== "나 회피형이야?"), link = body.at(-1)!;
      expect(link.a[0]).toBe("gyeolreport.com/@minji.kim.2026"); // 주소는 글 칸보다 넓어도 그대로(표지 아래 검정)
      expect(sizedWidth(String(link.a[0]), String(link.a[3]))).toBeGreaterThan(CARD_TEXT_W);
      for (const c of body.slice(0, -1)) expect((c.a[1] as number) + sizedWidth(String(c.a[0]), String(c.a[3])), String(c.a[0])).toBeLessThanOrEqual(520);
      expect(body.some(c => String(c.a[0]).includes("…"))).toBe(false);
      // 이름 줄을 이으면 원래 이름(빈칸 차이만) — 이름 글씨는 단계 크기 그대로.
      const names = text.blocks.filter(b => b.role === "name" || b.role === "self"), rows = body.filter(c => String(c.a[3]).startsWith(`500 ${names[0].size}px`));
      expect(new Set(names.map(b => b.size)).size).toBe(1);
      expect(rows.length).toBeGreaterThanOrEqual(2 * names.length); expect(rows.length).toBeLessThanOrEqual(NAME_LINES * names.length);
      expect(rows.map(c => c.a[0]).join("").replace(/\s/g, "")).toBe(names.map(b => b.text).join("").replace(/\s/g, ""));
    }
    // 싱크로율 단계: 「내가 본 나」 이름표는 첫 줄에만, 둘째 줄은 이름표 뒤 자리에 맞춘다.
    const y = fakeCtx(true); drawCard(y.ctx, { text: cardText({ handle: "minji.k", state: { ...NONE, selfName: LONG[1], agreement: 71, friends: 3 }, showCount: false }), cover: COVER });
    const self = y.calls.filter(c => c.m === "fillText" && String(c.a[3]).startsWith("500 38px"));
    expect(y.calls.filter(c => c.m === "fillText" && c.a[0] === "내가 본 나")).toHaveLength(1);
    expect(self.length).toBeGreaterThanOrEqual(2); expect(new Set(self.map(c => c.a[1])).size).toBe(1); expect(self[0].a[1]).toBeGreaterThan(72);
  });
  it("MAIN-06.1 [1]: 실제 결 이름은 아이폰 글꼴 기준 두 줄 안(브라우저 측정은 보고서) — 넓은 글꼴(한글 1em)에서도 NAME_LINES 안, 글 칸 그늘은 520 뒤로 옅어져 「ME!」(x 600~)에 없다", () => {
    const sized = (px: number) => ({ measureText: (x: string) => ({ width: sizedWidth(x, `${px}px`) }) });
    for (const n of LONG) {
      expect(wrap(sized(56), n, CARD_TEXT_W).length).toBeLessThanOrEqual(NAME_LINES);
      expect(wrap(sized(44), n, CARD_TEXT_W).length).toBeLessThanOrEqual(NAME_LINES);
    }
    // 긴 주소 줄(글 칸 밖으로 긴 줄)도 그늘 끝을 「ME!」 쪽으로 밀지 않는다.
    const rows = [{ top: 1316, bottom: 1374, right: 516 }, { top: 1784, bottom: 1824, right: 980 }];
    expect(shadeAt(rows, 520).weight).toBe(1);
    for (let x = 600; x <= 1050; x += SHADE_STRIP) expect(shadeAt(rows, x).weight, String(x)).toBe(0);
  });
});

describe("내 사진 카드 = 표지 카드와 같은 틀(MAIN-06.2 [1])", () => {
  /** 칸 대역: 그림 칸마다 같은 그리기 명령 기록(브라우저 밖에서도 buildFrame을 돌려 본다). */
  function canvases() {
    const all: ReturnType<typeof fakeCtx>[] = [];
    const mk = (w: number, h: number) => { const c = fakeCtx(); all.push(c); return { width: w, height: h, getContext: () => c.ctx } as unknown as HTMLCanvasElement; };
    return { mk, all };
  }
  it("표지 글자 자리는 표지 셰이더 글자 그림(LETTERS)을 표지가 놓이는 자리(카드 폭 · 위 줄 아래)로 옮긴 값 — ANSWER는 카드 가운데 · ME!는 오른쪽 끝", () => {
    const m = coverMap();
    expect(m.sx).toBeCloseTo(1.0988, 3); expect(m.sy).toBeCloseTo(1.0988, 3);
    const at = (x: number, y: number) => [x * m.sx + m.x, y * m.sy + m.y];
    expect(at(LETTERS.answer.x, LETTERS.answer.y)[0]).toBeCloseTo(540, 0); // ANSWER 가운데 = 카드 가운데
    expect(at(LETTERS.me.x, LETTERS.me.y)[0]).toBeCloseTo(1065, 0); // ME! 오른쪽 끝
    expect(at(0, WIN_POSTER[1] * 1536)[1]).toBeCloseTo(COVER_TOP, 5); // 그림 창 위 = 표지 위
    expect(at(0, (WIN_POSTER[1] + WIN_POSTER[3]) * 1536)[1]).toBeCloseTo(COVER_TOP + COVER_H, 0); // 그림 창 아래 = 표지 아래
    // 메인 표지(LivingCover)가 같은 LETTERS로 글자 그림을 그린다 — 두 곳이 어긋나지 않는다.
    const living = read("src/components/main/LivingCover.tsx");
    expect(living).toContain("LETTERS"); expect(living).not.toMatch(/translate\(512, 392\)|translate\(990, 1462\)/);
  });
  it("buildFrame: ANSWER(위 가득) 다음 ME!(아래) — 글꼴 300px · 같은 이동 · 늘리기 · 맞춤을 그림 좌표 변환 안에서(표지와 같은 모양)", () => {
    for (const test of [1, 2, 3] as const) {
      const { mk, all } = canvases();
      expect(buildFrame(test, "Archivo", mk)).not.toBeNull();
      const calls = all.flatMap(c => c.calls);
      const texts = calls.filter(c => c.m === "fillText");
      expect(texts.map(c => c.a[0])).toEqual(["ANSWER", "ME!"]);
      expect(texts.every(c => String(c.a[3]).startsWith("400 300px Archivo"))).toBe(true);
      const m = coverMap();
      expect(calls.filter(c => c.m === "setTransform").map(c => c.a)).toEqual([[m.sx, 0, 0, m.sy, m.x, m.y], [m.sx, 0, 0, m.sy, m.x, m.y]]);
      expect(calls.filter(c => c.m === "translate").map(c => c.a)).toEqual([[LETTERS.answer.x, LETTERS.answer.y], [LETTERS.me.x, LETTERS.me.y]]);
      expect(calls.filter(c => c.m === "scale").map(c => c.a)).toEqual([[LETTERS.answer.sx, LETTERS.answer.sy], [LETTERS.me.sx, LETTERS.me.sy]]);
    }
    // 브라우저 밖(그림 칸을 못 만들 때)은 틀 없이 그린다 — 오류 없음.
    expect(buildFrame(1, "Archivo", () => null)).toBeNull();
  });
  it("테스트마다 글자 색 · 그림자 · 망점이 표지 그대로 — ① 연두 ② 노랑 ③ 보라(강조색), ① ANSWER · ③ 둘 다 망점, ② 꽉 찬 색, 그림자 방향 표지 그대로", () => {
    expect(FRAME_STYLE[1].answer.fill).toBe("#CCFF33"); expect(FRAME_STYLE[1].me.fill).toBe("#CCFF33");
    expect(FRAME_STYLE[2].answer.fill).toBe("#FFFA0D"); expect(FRAME_STYLE[3].answer.fill).toBe("#9466FF");
    expect([1, 2, 3].map(t => [FRAME_STYLE[t as 1].answer.dots, FRAME_STYLE[t as 1].me.dots])).toEqual([[true, false], [false, false], [true, true]]);
    // ANSWER = 오른쪽 위(① ②) · ME! = 왼쪽 위(① ②) · ③ = 둘 다 오른쪽 아래.
    expect([FRAME_STYLE[1].answer, FRAME_STYLE[2].answer].every(p => p.dx > 0 && p.dy < 0)).toBe(true);
    expect([FRAME_STYLE[1].me, FRAME_STYLE[2].me].every(p => p.dx < 0 && p.dy < 0)).toBe(true);
    expect([FRAME_STYLE[3].answer, FRAME_STYLE[3].me].every(p => p.dx > 0 && p.dy > 0)).toBe(true);
    expect(FRAME_TIME).toEqual({ 1: 0, 2: 121 / 12, 3: 0 });
    // 망점 무늬: 표지 셰이더 90칸(카드 폭 1080 → 칸 12px).
    const { mk, all } = canvases(); buildFrame(3, "Archivo", mk);
    expect(all.some(c => c.calls.some(x => x.m === "arc"))).toBe(true);
    const { mk: mk2, all: all2 } = canvases(); buildFrame(2, "Archivo", mk2);
    expect(all2.some(c => c.calls.some(x => x.m === "arc"))).toBe(false);
  });
  it("그림자 · 하단 글자 그림자 규칙은 표지 카드와 같다(ME! 쪽 SHADE_FADE) · 사진 카드 위 글자 블록은 그대로", () => {
    const code = read("src/components/mirror/share/drawCard.ts").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).not.toContain("SHADE_FADE_PHOTO");
    expect(code).toMatch(/textShade\(ctx, rows, gradientAlpha\(luma \?\? 0\.5\)\);/);
    expect(code).toMatch(/textShade\(ctx, rows, 0\.88\);/);
  });
});

describe("MAIN-06.2 [2] [3] [4]: 시험 사진 · 해요체 안내 · 옛 숫자", () => {
  const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  it("시험 사진은 저장소 안에서 만든 중립 그림(그러데이션 + 사람 모양) — 표지 그림을 쓰지 않는다", () => {
    const svg = read("tests/fixtures/mirror/test-photo.svg");
    expect(svg).toContain("linearGradient"); expect(svg).toContain("<ellipse");
    expect(svg).not.toMatch(/<image|href=|covers\/|\.jpg|\.webp|\.png/);
  });
  it("공유 시트 안내 넷(링크 복사 실패 · 연결 끊김 · 저장 실패 · 준비 중)은 해요체 — 시트 · 클라이언트 · 서버 모두", () => {
    const sheet = read("src/components/mirror/share/ShareSheet.tsx");
    expect(sheet).toContain('COPY_FAIL = "링크를 복사하지 못했어요"'); expect(sheet).toContain('OFFLINE = "연결이 끊겼어요. 다시 시도해 주세요."');
    expect(read("src/components/mirror/client.ts")).toContain('error: "연결이 끊겼어요. 다시 시도해 주세요."');
    expect(read("src/lib/mirror/api.ts")).toContain('error: "저장하지 못했어요. 다시 시도해 주세요."');
    expect(read("src/lib/mirror/api.ts")).toContain('error: "준비 중이에요. 잠시 후 다시 시도해 주세요."');
    for (const f of ["src/components/mirror/share/ShareSheet.tsx", "src/components/mirror/client.ts", "src/lib/mirror/api.ts", "src/lib/mirror/friend.ts", "src/components/mirror/MirrorApp.tsx", "src/components/mirror/account/MeApp.tsx", "src/components/mirror/screens.tsx"]) {
      const c = code(f);
      for (const old of ["링크를 복사하지 못했습니다", "연결이 끊겼습니다. 다시 시도해 주세요.", "준비 중입니다. 잠시 후 다시 시도해 주세요."]) expect(c, `${f} ${old}`).not.toContain(old);
      expect(c.match(/(?<!동의를 )저장하지 못했습니다\. 다시 시도해 주세요\./g), f).toBeNull();
    }
  });
  it("/me 다시 하기 · 인터뷰 줄에는 옛 문항 수 · 개수 · 시간이 없다", () => {
    const me = code("src/components/mirror/account/MeApp.tsx");
    expect(me).not.toMatch(/(60|85|15|100)\s*(문항|개)|약 8분/);
    expect(me).toContain("필수 질문 다시 하기"); expect(me).toContain("<span>나만 아는 나</span>"); expect(me).toContain("필수 질문을 처음부터 다시 답해요.");
  });
});

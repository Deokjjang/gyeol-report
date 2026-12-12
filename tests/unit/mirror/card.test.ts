// 공유 카드 글: 카드 글자 블록(REDESIGN-01 2장 — render.test에서 옮김) · 카카오 피드 · 친구 수는 숫자만 · 테이프 = 그 테스트 한 줄(비면 질문, MAIN-06 [2]) · 카드 모양(MAIN-06 [1]).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import * as card from "../../../src/lib/mirror/card";
import { cardText, DEFAULT_CROP, friendsLine, kakaoFeed, PHOTO_RULES, tapeText } from "../../../src/lib/mirror/card";
import { COVER_LABELS } from "../../../src/lib/mirror/mainLinks";
import { TEST_OG } from "../../../src/lib/mirror/meta";
import { COVER_H, COVER_TOP, cropAt, drawCard, drawKakaoPhoto, KAKAO_H, KAKAO_W, moveCrop, photoRect, SHADE_SLOPE, SHADE_STRIP, shadeAt, TAPE_Y, tapeYOnCover } from "../../../src/components/mirror/share/drawCard";

const read = (f: string) => readFileSync(f, "utf8");
/** 캔버스 대역: 부른 그리기 명령만 적어 둔다(글자 폭은 글자 수 × 20). */
function fakeCtx() {
  const calls: { m: string; a: unknown[] }[] = [], t: Record<string, unknown> = { font: "10px x" }, fonts: string[] = [];
  const ctx = new Proxy(t, {
    get(_, k: string) {
      if (k in t) return t[k];
      if (k === "measureText") return (x: string) => ({ width: x.length * 20 });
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
    expect(sheet).toContain("sticker: { font: archivo.style.fontFamily, label, color: ACCENT[t] }");
    // ② 카드는 576 정지 그림이 아니라 질감 원본에서 뽑은 880 그림(흐리지 않게). ① · ③은 그대로.
    expect(sheet).toContain('t === 2 ? "/covers/leader/card.jpg" : `/covers/${COVER_DIR[t]}/static.jpg`');
    expect(sheet).not.toMatch(/한마디|data-share-line-edit|cardFace/);
    expect(read("src/components/mirror/MirrorApp.tsx")).not.toMatch(/tapeLabel|tapeAttach|\btag=/);
    const text = cardText({ handle: "minji", state: NONE, showCount: false });
    const fills = (color?: string) => { const x = fakeCtx(), seen: unknown[] = []; const ctx = new Proxy(x.ctx as object, { set(o, k, v) { if (k === "fillStyle") seen.push(v); (o as Record<string, unknown>)[k as string] = v; return true; } }) as CanvasRenderingContext2D;
      drawCard(ctx, { text, photo: PHOTO, sticker: { font: "Archivo", label: tapeText(null, 2), color } }); return { seen, calls: x.calls }; };
    const two = fills("#FFFA0D");
    expect(two.seen).toContain("#FFFA0D"); expect(two.seen).not.toContain("#CCFF33");
    expect(two.calls.some(c => c.m === "fillText" && c.a[0] === "나 리더형이야?")).toBe(true);
    expect(fills().seen).toContain("#CCFF33"); // 색을 안 주면 ① 연두
  });
  it("MAIN-06 [1]: 사진 카드 테이프는 표지 카드와 같은 자리(표지 60% 높이 · 오른쪽) — 「ANSWER ME!」 스티커는 사진 카드만 · 연필 자리(tape)를 돌려준다", () => {
    const text = cardText({ handle: "minji", state: { ...NONE, selfName: "쉬는 날도 바쁜 대장" }, showCount: false });
    const label = COVER_LABELS[1];
    const a = fakeCtx(), outA = drawCard(a.ctx, { text, cover: COVER, sticker: { font: "Archivo", label } });
    expect(a.calls.some(c => c.m === "fillText" && c.a[0] === label)).toBe(true);
    expect(a.calls.some(c => c.m === "strokeText" && c.a[0] === "ANSWER")).toBe(false);
    expect(COVER_H).toBe(Math.round(1300 * (1080 / 880)));
    expect(TAPE_Y).toBe(tapeYOnCover(COVER_H));
    expect(a.calls.some(c => c.m === "translate" && c.a[1] === TAPE_Y)).toBe(true);
    expect(TAPE_Y).toBeLessThan(1920 * 0.62); // 아래 글자 블록보다 위
    const b = fakeCtx(); drawCard(b.ctx, { text, cover: COVER });
    expect(b.calls.some(c => c.m === "fillText" && c.a[0] === label)).toBe(false);
    const c = fakeCtx(), outC = drawCard(c.ctx, { text, photo: PHOTO, sticker: { font: "Archivo", label } });
    expect(c.calls.some(x => x.m === "strokeText" && x.a[0] === "ANSWER")).toBe(true);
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
    const k = fakeCtx(); drawKakaoPhoto(k.ctx, { ...p, image: {} as CanvasImageSource, crop });
    const d = k.calls.find(c => c.m === "drawImage")!.a as number[], cr = photoRect({ ...p, crop });
    expect([KAKAO_W, KAKAO_H]).toEqual([800, 400]);
    expect(d[1]).toBeCloseTo(cr.x * 800 / 1080); expect(d[2]).toBeCloseTo((cr.y - (1920 - 540) / 2) * 800 / 1080);
    expect(COVER_TOP).toBe(184);
    expect(PHOTO_RULES).toEqual({ edge: 1600, sourceMax: 15 * 1024 * 1024, serverMax: 2 * 1024 * 1024, perDay: 3 });
  });
});

describe("공유 카드 글자(REDESIGN-01 2장 · MAIN-06)", () => {
  it("카카오톡 공유: 「○○은 어떤 사람일까?」 · 한 줄(비면 「약 2분 · 익명」) · 「답하러 가기」 — 표지 쪽은 그 테스트 미리보기 그림 1200×630, 사진 쪽은 카카오에 올린 그림 크기", () => {
    const url = "https://gyeolreport.com/@minji.k", image = "https://gyeolreport.com/og/og-answerme-1200x630.jpg";
    const f = kakaoFeed({ name: "민지", line: null, url, image });
    expect(f.content.title).toBe("민지는 어떤 사람일까?"); expect(f.content.description).toBe("약 2분 · 익명");
    expect([f.content.imageUrl, f.content.imageWidth, f.content.imageHeight]).toEqual([image, 1200, 630]);
    expect(f.buttons).toEqual([{ title: "답하러 가기", link: { mobileWebUrl: url, webUrl: url } }]); expect(f.content.link.webUrl).toBe(url);
    expect(kakaoFeed({ name: "덕민", line: "  나는 어떤 사람이야?  ", url, image }).content).toMatchObject({ title: "덕민은 어떤 사람일까?", description: "나는 어떤 사람이야?" });
    expect(kakaoFeed({ name: "민지", line: null, url, image: "https://k.kakaocdn.net/x.jpg", width: 800, height: 400 }).content).toMatchObject({ imageWidth: 800, imageHeight: 400 });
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
    // 원본 15MB 넘으면 받지 않는다 · 긴 변 1600 JPEG · 2MB 이하.
    expect(sheet).toContain("if (f0.size > PHOTO_RULES.sourceMax) { p.say(OPEN_FAIL); return; }");
    expect(sheet).toContain("PHOTO_RULES.edge / Math.max(src.width, src.height)");
    expect(sheet).toContain("b.size <= PHOTO_RULES.serverMax");
  });
  const base = { handle: "minji.k", showCount: true };
  it("친구 답 전: 「내가 본 나」(26, 흐림) · 이름(56, 2줄) · 주소(30) — 한 줄은 테이프로 옮겨 아래 블록에 없다", () => {
    const t = cardText({ ...base, state: { selfName: "설명은 세 줄까지만 듣는 몽상가", othersName: null, agreement: null, friends: 0 } });
    expect(t.stage).toBe("self");
    expect(t.blocks.map(b => [b.role, b.size, b.tone])).toEqual([["label", 26, "dim"], ["name", 56, "main"], ["link", 30, "sub"]]);
    expect(t.blocks[1].lines).toBe(2);
    expect(t.blocks.at(-1)!.text).toBe("gyeolreport.com/@minji.k");
    expect(t.count).toBeNull(); // 친구가 없으면 스위치를 켜도 없음
  });
  it("싱크로율: 「싱크로율」(26) · 71%(168, 큰 글자 하나) · 「내가 본 나」 이름 한 줄(38) · 주소 — 친구 수는 위 줄(스위치)", () => {
    const t = cardText({ ...base, state: { selfName: "몽상가", othersName: null, agreement: 71, friends: 100 } });
    expect(t.stage).toBe("sync");
    expect(t.blocks.map(b => [b.role, b.size])).toEqual([["label", 26], ["sync", 168], ["self", 38], ["link", 30]]);
    expect(t.blocks[0].text).toBe("싱크로율"); expect(t.blocks[1].text).toBe("71%"); expect(t.blocks[2].lines).toBe(1); expect(t.blocks[2].prefix?.text).toBe("내가 본 나");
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
});

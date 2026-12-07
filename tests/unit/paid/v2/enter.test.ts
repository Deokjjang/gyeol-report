// R-1.1 D: 화면에 들어온 3D 항목은 늘 그려져 있다(stage.ts entering · enterStep · enterK) + 장면 코드 지킴(옛 문턱 · F 박의 반복 줄).
// 3D가 장면을 맡으면(live) 그 장면의 2D 그림은 감춰지므로, 화면에 한 픽셀이라도 들어온 항목은 그 프레임부터 등장(그리기)이 시작돼 있어야 한다.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { enterK, enterStep, entering } from "../../../../src/lib/paid/v2/stage";

const H = 844, DT = 1 / 60, DUR = 1.4;
type Frame = { top: number; t: number; seen: number | null; k: number };
/** 항목 하나(높이 h)를 화면 아래 밖(startTop)에서 위 밖까지 step px씩 올리며 프레임을 돌린다. 화면 안 프레임만 돌려준다. */
/** revealAt: 책 등장 연출이 틀을 여는 top(Stage IntersectionObserver rootMargin −8% = 0.92H). 한 번 열리면 계속 열림. 없으면 늘 열림(동작 줄이기). */
function sweep(h: number, motion: boolean, { startTop = H + 40, step = 1, first = false, revealAt = Infinity } = {}): (Frame & { shown: boolean })[] {
  let seen: number | null = null, t = 0, shown = false;
  const out: (Frame & { shown: boolean })[] = [];
  for (let top = startTop, i = 0; top > -h - 40; top -= step, i++) {
    t += DT;
    shown ||= top < revealAt;
    seen = enterStep(seen, top, top + h, H, t, first && i === 0, shown);
    const k = enterK(seen, t, motion, DUR);
    if (top < H && top + h > 0) out.push({ top, t, seen, k, shown });
  }
  return out;
}

describe("등장 문턱 = 화면 안", () => {
  it("entering: 한 픽셀이라도 화면 안이면 참", () => {
    expect(entering(H - 1, H + 87, H)).toBe(true);
    expect(entering(H, H + 88, H)).toBe(false);
    expect(entering(-87, 1, H)).toBe(true);
    expect(entering(-88, 0, H)).toBe(false);
  });
  it("화면 안 모든 프레임에서 등장이 시작돼 있다(고리 88 · 구슬 56 · 기둥 300px, 천천히 · 빠르게)", () => {
    for (const h of [88, 56, 300]) for (const step of [1, 7, 40]) for (const motion of [true, false]) {
      expect(sweep(h, motion, { step }).filter(f => f.seen === null), `h${h} step${step} motion${motion}`).toEqual([]);
    }
  });
  it("움직임 없음(하 · 동작 줄이기): 화면 안이면 늘 다 그려짐(k = 1)", () => {
    for (const h of [88, 56, 300]) expect(sweep(h, false).filter(f => f.k < 1)).toEqual([]);
  });
  it("움직임 있음: 들어온 뒤 1.4초면 다 그려짐 · 그 사이 줄지 않는다", () => {
    const fs = sweep(88, true, { step: 0.25 });
    for (const f of fs) if (f.t - (f.seen ?? Infinity) >= DUR) expect(f.k).toBe(1);
    for (let i = 1; i < fs.length; i++) expect(fs[i].k).toBeGreaterThanOrEqual(fs[i - 1].k);
  });
  it("장면 첫 프레임에 이미 화면 안에 있던 항목은 다 그린 채로 넘겨받는다(2D가 사라지는 동안 0부터 다시 그리지 않게)", () => {
    const fs = sweep(88, true, { startTop: 400, first: true });
    expect(fs[0].k).toBe(1);
    expect(fs.every(f => f.k === 1)).toBe(true);
  });
  it("틀이 보일 때 같이 시작: 등장 연출 전(투명한 틀)에는 3D도 0, 틀이 열린 프레임부터 시작 — 열린 뒤 화면 안 프레임은 모두 시작돼 있다", () => {
    for (const motion of [true, false]) {
      const fs = sweep(88, motion, { revealAt: 0.92 * H });
      expect(fs.filter(f => !f.shown).every(f => f.seen === null && f.k === 0)).toBe(true);
      expect(fs.filter(f => f.shown).every(f => f.seen !== null)).toBe(true);
      expect(fs.some(f => !f.shown)).toBe(true);
    }
  });
  it("옛 문턱(top < 0.92H)이면 맨 아래 띠에서 「2D 감춤 · 3D 0」 프레임이 생겼다(R-1 빈 고리 · 빈 구슬)", () => {
    const old = sweep(88, true).filter(f => f.top >= 0.92 * H);
    expect(old.length).toBeGreaterThan(0);
  });
});

describe("장면 코드 지킴(scenes.ts)", () => {
  const src = readFileSync("src/components/paid/v2/engine/scenes.ts", "utf8");
  const section = (from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to));
  it("D: 화면 높이 비율 문턱(top < f.H * 0.9x)이 없다 — 등장은 enterStep으로만", () => {
    expect(src).not.toMatch(/\.top\s*<\s*f\.H\s*\*/);
    expect(src.match(/enterStep\(/g)?.length).toBe(3); // 고리 · 구슬 · 기둥
  });
  it("E: 호는 앞면만(DoubleSide 없음) · 빛 띠 · 길은 각도로 그려진 호와 안 겹친다", () => {
    const s3 = section("/* ---------- S3 계기판", "/* ---------- S4 만세력");
    expect(s3).not.toMatch(/DoubleSide/);
    expect(s3).toMatch(/RING_GOLD_HDR/);
    expect(s3).toMatch(/if \(ang\(vP\) < uArc \* uDraw\) discard/); // 길: 그려진 호 밑 비움
    expect(s3).toMatch(/if \(d < uIn\) discard/); // 빛 띠: 관 위 비움
  });
  it("F: 박은 띠 하나 — 반복(sin · fract) · 반짝이(glint) · 시간 줄무늬 없음", () => {
    const holo = section("const HOLO_FS", "function cardFace");
    expect(holo).not.toMatch(/sin\(|fract\(|glint|uTime/);
    expect(holo.match(/exp\(/g)?.length).toBe(1);
  });
});

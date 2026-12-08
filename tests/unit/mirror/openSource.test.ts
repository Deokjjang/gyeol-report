/** 오픈소스 고지(REDESIGN-01 23.7 — 유료와 같은 꼴): 배포 의존성 전부 · 원문이 node_modules와 같음 · 유료 iztro 묶음 없음 · 가는 길(설정 푸터 · 법률 메뉴). */
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import licenses from "@/data/licenses/open-source.json";

type Pkg = { name: string; version: string; license: string; text: string };
const { packages, data } = licenses as { packages: Pkg[]; data: unknown[] };
const dirOf = (name: string) => realpathSync([join("node_modules", name), join("node_modules/.pnpm/node_modules", name)].find(existsSync)!);
const deps = Object.keys((JSON.parse(readFileSync("package.json", "utf8")) as { dependencies: Record<string, string> }).dependencies);

describe("오픈소스 고지(R8 23.7)", () => {
  it("package.json 실행 의존성이 모두 있고, 그 밖의 것(유료 iztro 실행 의존성 · 공개 자료)은 없다", () => {
    expect(packages.map(p => p.name).sort()).toEqual([...deps].sort());
    for (const extra of ["iztro", "dayjs", "i18next", "@babel/runtime", "lunar-lite", "lunar-typescript"]) expect(packages.some(p => p.name === extra), extra).toBe(false);
    expect(data).toEqual([]);
  });
  it("버전 · 원문이 node_modules와 같다", () => {
    for (const p of packages) {
      const dir = dirOf(p.name);
      expect(JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version, p.name).toBe(p.version);
      const file = readdirSync(dir).find(f => /^licen[cs]e(\.md|\.txt)?$/i.test(f));
      if (file) expect(readFileSync(join(dir, file), "utf8").trim(), p.name).toBe(p.text);
    }
    expect(packages.find(p => p.name === "three")?.text).toContain("three.js authors");
  });
  it("가는 길: 법률 메뉴 · 설정 화면 푸터(첫 화면 푸터에는 없음)", () => {
    expect(readFileSync("src/components/legal/LegalPageLayout.tsx", "utf8")).toContain('"/legal/open-source"');
    const footer = readFileSync("src/components/mirror/Footer.tsx", "utf8");
    expect(footer).toMatch(/kind === "links" \? <div className=\{s\.footerSub\}><a className=\{s\.footerAd\} href="\/legal\/open-source"[^>]*>오픈소스 고지<\/a>/);
    expect(existsSync("src/app/legal/open-source/page.tsx")).toBe(true);
  });
});

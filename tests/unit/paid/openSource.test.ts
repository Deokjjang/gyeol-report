/** 오픈소스 · 자료 고지(S2 결정 8): 배포 의존성 전부 · 원문이 node_modules와 같음 · GeoNames 출처 · 라이선스 링크 · 가공함. */
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import licenses from "@/data/licenses/open-source.json";

type Pkg = { name: string; version: string; license: string; text: string };
const { packages, data } = licenses as { packages: Pkg[]; data: { name: string; license: string; licenseUrl: string; modified: string }[] };
const dirOf = (name: string) => realpathSync([join("node_modules", name), join("node_modules/.pnpm/node_modules", name)].find(existsSync)!);

describe("오픈소스 고지", () => {
  it("package.json 실행 의존성이 모두 있다", () => {
    const deps = Object.keys((JSON.parse(readFileSync("package.json", "utf8")) as { dependencies: Record<string, string> }).dependencies);
    expect(deps.filter(d => !packages.some(p => p.name === d))).toEqual([]);
  });
  it("버전 · 원문이 node_modules와 같다", () => {
    for (const p of packages) {
      const dir = dirOf(p.name);
      expect(JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version, p.name).toBe(p.version);
      const file = readdirSync(dir).find(f => /^licen[cs]e(\.md|\.txt)?$/i.test(f));
      if (file) expect(readFileSync(join(dir, file), "utf8").trim(), p.name).toBe(p.text);
    }
  });
  it("GeoNames: CC BY 4.0 · 라이선스 링크 · 가공함", () => {
    const g = data.find(d => d.name === "GeoNames")!;
    expect(g.license).toBe("CC BY 4.0");
    expect(g.licenseUrl).toBe("https://creativecommons.org/licenses/by/4.0/");
    expect(g.modified).toContain("가공함");
  });
  it("고지 쪽 링크가 법률 메뉴에 있다", () => expect(readFileSync("src/components/legal/LegalPageLayout.tsx", "utf8")).toContain('"/legal/open-source"'));
});

/** 오픈소스 고지(REDESIGN-01 23.7 → 24.6 이용약관 마지막 장): 배포 의존성 전부 · 원문이 node_modules와 같음(파일 없는 패키지 = 저장소 LICENSE 예외) · 유료 iztro 묶음 없음 · 약관 장 · 예전 주소 보냄. */
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import licenses from "@/data/licenses/open-source.json";
import { openSourceTermsBodyKo, termsPolicySections } from "@/lib/legal/termsPolicy";

type Pkg = { name: string; version: string; license: string; text: string; textFrom?: string };
const { packages, data } = licenses as { packages: Pkg[]; data: unknown[] };
const dirOf = (name: string) => realpathSync([join("node_modules", name), join("node_modules/.pnpm/node_modules", name)].find(existsSync)!);
const GENERATOR = readFileSync("tools/mirror/build_licenses.ts", "utf8");
const deps = Object.keys((JSON.parse(readFileSync("package.json", "utf8")) as { dependencies: Record<string, string> }).dependencies);

describe("오픈소스 고지(R8 23.7 → R9 24.6)", () => {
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
      // R8 제안 9 · 24.6: 라이선스 파일이 없는 패키지는 생성 도구 예외(REPO_LICENSE — 저장소 LICENSE 원문)만 쓰고, 어디서 왔는지(textFrom)를 남긴다.
      //   (생성 도구는 불러오면 바로 파일을 쓰므로 소스 글로만 확인한다.)
      else {
        expect(p.textFrom, p.name).toMatch(/^https:\/\/github\.com\/.+\/LICENSE$/);
        expect(GENERATOR, p.name).toContain(`"${p.name}": { from: "${p.textFrom}"`);
      }
      expect(p.text.length, p.name).toBeGreaterThan(200);
    }
    expect(packages.find(p => p.name === "three")).toBeUndefined(); // MAIN-02: 은하(three.js)를 뺐다
    expect(packages.find(p => p.name === "@supabase/supabase-js")?.text).toMatch(/^MIT License\s+Copyright \(c\) 2020 Supabase/);
  });
  it("이용약관 마지막 장 「오픈소스 고지」: 패키지마다 이름 · 판 · 라이선스 줄과 원문(줄바꿈만 한 칸으로) · 문단 글이 겹치지 않음", () => {
    const last = termsPolicySections.at(-1)!;
    expect(last.titleKo).toBe("오픈소스 고지");
    expect(last.bodyKo).toBe(openSourceTermsBodyKo);
    const one = (t: string) => t.replace(/\s+/g, " ").trim();
    for (const p of packages) {
      expect(last.bodyKo.some(b => b.startsWith(`${p.name} ${p.version} · ${p.license}`)), p.name).toBe(true);
      expect(last.bodyKo, p.name).toContain(`${p.name} 라이선스 원문: ${one(p.text)}`);
    }
    // 약관 화면(v5 Book LegalDocument)은 문단 글을 React key로 쓴다 — 같은 MIT 문장이 여러 패키지에 있어도 문단은 모두 달라야 한다.
    expect(new Set(last.bodyKo).size).toBe(last.bodyKo.length);
  });
  it("가는 길: 설정 푸터 · 법률 메뉴의 따로 있던 줄은 뺐고, 예전 주소는 약관의 그 장으로 보낸다", () => {
    expect(readFileSync("src/components/legal/LegalPageLayout.tsx", "utf8")).not.toContain('"/legal/open-source"');
    const footer = readFileSync("src/components/mirror/Footer.tsx", "utf8");
    expect(footer).not.toContain("/legal/open-source");
    expect(footer).not.toContain("data-open-source-link");
    const page = readFileSync("src/app/legal/open-source/page.tsx", "utf8");
    expect(page).toContain('redirect(OPEN_SOURCE_TERMS_PATH)');
    expect(page).toContain('`/terms#:~:text=${encodeURIComponent("오픈소스 고지")}`');
  });
});

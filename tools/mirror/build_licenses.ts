/**
 * 「남이 본 나」(무료) 오픈소스 고지 데이터(REDESIGN-01 23.7). 배포되는 직접 의존성(package.json dependencies)의 라이선스 원문을
 * node_modules에서 읽어 src/data/licenses/open-source.json으로 쓴다. 꼴은 유료(tools/paid/build_licenses.ts)와 같다 —
 * 유료의 iztro 실행 의존성 묶음 · 공개 자료(GeoNames)는 무료에 없어서 뺐다(data는 빈 목록).
 * 의존성을 바꾸면 다시 돌린다. 유료와 합칠 때는 합친 package.json으로 생성 도구를 다시 돌려 open-source.json 충돌을 푼다.
 * 패키지에 라이선스 파일이 없으면(R8 제안 9 · R9 24.6) 그 패키지 저장소의 LICENSE 원문을 아래 REPO_LICENSE 예외로 넣는다(textFrom = 원문 주소).
 * R9 24.6: 이 데이터는 이용약관의 마지막 장 「오픈소스 고지」(src/lib/legal/termsPolicy.ts)가 그린다(따로 있던 /legal/open-source 화면은 약관으로 보낸다).
 *   pnpm exec tsx tools/mirror/build_licenses.ts
 */
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const MIT_SUPABASE = `MIT License

Copyright (c) 2020 Supabase

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;
/** 라이선스 파일이 없는 패키지 → 저장소 LICENSE 원문(2026-12-08 확인). */
export const REPO_LICENSE: Readonly<Record<string, { from: string; text: string }>> = {
  "@supabase/supabase-js": { from: "https://github.com/supabase/supabase-js/blob/master/LICENSE", text: MIT_SUPABASE },
};
const deps = Object.keys((JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { dependencies: Record<string, string> }).dependencies);
const dirOf = (name: string) => [join(ROOT, "node_modules", name), join(ROOT, "node_modules/.pnpm/node_modules", name)].find(existsSync)!;
const packages = deps.map(name => {
  const dir = realpathSync(dirOf(name));
  const pj = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { version: string; license?: string; homepage?: string; repository?: string | { url?: string } };
  const file = readdirSync(dir).find(f => /^licen[cs]e(\.md|\.txt)?$/i.test(f));
  const repo = typeof pj.repository === "string" ? pj.repository : pj.repository?.url;
  const repoText = file ? null : REPO_LICENSE[name] ?? null;
  return {
    name, version: pj.version, license: pj.license ?? "UNKNOWN", homepage: pj.homepage ?? repo ?? null,
    text: file ? readFileSync(join(dir, file), "utf8").trim() : repoText?.text ?? `(패키지에 라이선스 파일이 없다 — package.json license: ${pj.license ?? "없음"})`,
    ...(repoText ? { textFrom: repoText.from } : {}),
  };
});
writeFileSync(join(ROOT, "src/data/licenses/open-source.json"), JSON.stringify({ version: "mirror-free-2026-12-08.1", note: "mirror/02(무료): 배포되는 직접 의존성 라이선스 원문(node_modules와 같아야 한다 — 라이선스 파일이 없는 패키지는 저장소 LICENSE(textFrom) — tests/unit/mirror/openSource.test.ts). 이용약관 마지막 장 「오픈소스 고지」가 그린다. 유료와 합칠 때 tools/mirror · tools/paid 생성 도구를 다시 돌려 맞춘다.", packages, data: [] }, null, 1) + "\n");
console.log(packages.map(p => `${p.name}@${p.version} ${p.license}`).join("\n"));

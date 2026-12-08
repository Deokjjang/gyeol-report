/**
 * 「남이 본 나」(무료) 오픈소스 고지 데이터(REDESIGN-01 23.7). 배포되는 직접 의존성(package.json dependencies)의 라이선스 원문을
 * node_modules에서 읽어 src/data/licenses/open-source.json으로 쓴다. 꼴은 유료(tools/paid/build_licenses.ts)와 같다 —
 * 유료의 iztro 실행 의존성 묶음 · 공개 자료(GeoNames)는 무료에 없어서 뺐다(data는 빈 목록).
 * 의존성을 바꾸면 다시 돌린다. 유료와 합칠 때는 합친 package.json으로 생성 도구를 다시 돌려 open-source.json 충돌을 푼다.
 *   pnpm exec tsx tools/mirror/build_licenses.ts
 */
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const deps = Object.keys((JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { dependencies: Record<string, string> }).dependencies);
const dirOf = (name: string) => [join(ROOT, "node_modules", name), join(ROOT, "node_modules/.pnpm/node_modules", name)].find(existsSync)!;
const packages = deps.map(name => {
  const dir = realpathSync(dirOf(name));
  const pj = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { version: string; license?: string; homepage?: string; repository?: string | { url?: string } };
  const file = readdirSync(dir).find(f => /^licen[cs]e(\.md|\.txt)?$/i.test(f));
  const repo = typeof pj.repository === "string" ? pj.repository : pj.repository?.url;
  return { name, version: pj.version, license: pj.license ?? "UNKNOWN", homepage: pj.homepage ?? repo ?? null, text: file ? readFileSync(join(dir, file), "utf8").trim() : `(패키지에 라이선스 파일이 없다 — package.json license: ${pj.license ?? "없음"})` };
});
writeFileSync(join(ROOT, "src/data/licenses/open-source.json"), JSON.stringify({ version: "mirror-free-2026-12-08", note: "mirror/02(무료): 배포되는 직접 의존성 라이선스 원문(node_modules와 같아야 한다 — tests/unit/mirror/openSource.test.ts). 유료와 합칠 때 tools/mirror · tools/paid 생성 도구를 다시 돌려 맞춘다.", packages, data: [] }, null, 1) + "\n");
console.log(packages.map(p => `${p.name}@${p.version} ${p.license}`).join("\n"));

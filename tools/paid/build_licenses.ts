/**
 * paid v1 오픈소스 · 자료 고지 데이터(S2 결정 8). 배포되는 직접 의존성 + 자미 계산 라이브러리(iztro)의 실행 의존성 라이선스 원문을
 * node_modules에서 읽어 src/data/licenses/open-source.json으로 쓴다. 자료(GeoNames)는 출처 · 라이선스 링크 · 「가공함」을 함께 둔다.
 *   pnpm exec tsx tools/paid/build_licenses.ts
 */
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const deps = Object.keys((JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { dependencies: Record<string, string> }).dependencies);
const IZTRO_RUNTIME = ["dayjs", "i18next", "@babel/runtime", "lunar-lite", "lunar-typescript"];
const dirOf = (name: string) => [join(ROOT, "node_modules", name), join(ROOT, "node_modules/.pnpm/node_modules", name)].find(existsSync)!;
const packages = [...deps, ...IZTRO_RUNTIME].map(name => {
  const dir = realpathSync(dirOf(name));
  const pj = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { version: string; license?: string; homepage?: string; repository?: string | { url?: string } };
  const file = readdirSync(dir).find(f => /^licen[cs]e(\.md|\.txt)?$/i.test(f));
  const repo = typeof pj.repository === "string" ? pj.repository : pj.repository?.url;
  return { name, version: pj.version, license: pj.license ?? "UNKNOWN", homepage: pj.homepage ?? repo ?? null, text: file ? readFileSync(join(dir, file), "utf8").trim() : `(패키지에 라이선스 파일이 없다 — package.json license: ${pj.license ?? "없음"})` };
});
const data = [{
  name: "GeoNames", what: "출생지 경도 · 시간대(국내 시·군 167곳, 해외 도시 6,030곳)", license: "CC BY 4.0",
  url: "https://www.geonames.org/", licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  modified: "가공함: 시·군과 한글 이름이 있는 도시만 고르고, 좌표를 소수 넷째 자리로 줄이고, 옛 이름 별칭을 더했다(tools/paid/build_places.py).",
}];
writeFileSync(join(ROOT, "src/data/licenses/open-source.json"), JSON.stringify({ version: "paid-v1-2026-11-30", note: "paid/01: 배포되는 직접 의존성 + iztro 실행 의존성 라이선스 원문(node_modules와 같아야 한다 — tests/unit/paid/openSource.test.ts) · 자료 출처.", packages, data }, null, 1) + "\n");
console.log(packages.map(p => `${p.name}@${p.version} ${p.license}`).join("\n"));

import LegalPageLayout from "../../../components/legal/LegalPageLayout";
import licenses from "../../../data/licenses/open-source.json";

/**
 * 오픈소스 고지(REDESIGN-01 23.7 — 유료 /legal/open-source와 같은 꼴): 배포되는 오픈소스 패키지와 라이선스 원문.
 * 데이터는 tools/mirror/build_licenses.ts가 만든다(원문은 node_modules와 같아야 한다 — tests/unit/mirror/openSource.test.ts).
 * 공개 자료(data)는 무료에 없어서 비어 있으면 그 칸을 그리지 않는다. 유료와 합칠 때 생성 도구를 다시 돌려 맞춘다.
 */
export const metadata = { title: "오픈소스 고지" }; // 뒤 「| 결리포트」는 루트 title.template이 붙인다.
type Pkg = { name: string; version: string; license: string; homepage?: string | null; text: string };
type Data = { name: string; what: string; license: string; url: string; licenseUrl: string; modified: string };
const clean = (u: string) => u.replace(/^git\+/, "").replace(/\.git$/, "");

export default function OpenSourcePage() {
  const { packages, data } = licenses as { packages: Pkg[]; data: Data[] };
  return (
    <LegalPageLayout titleKo="오픈소스 고지" descriptionKo="결리포트가 쓰는 오픈소스 소프트웨어와 그 라이선스입니다." currentPath="/legal/open-source">
      {data.length ? (
        <section aria-label="공개 자료">
          <h2>공개 자료</h2>
          <ul>{data.map(d => (
            <li key={d.name}><b>{d.name}</b> (<a href={d.url}>{d.url}</a>) — {d.what}. 라이선스 <a href={d.licenseUrl}>{d.license}</a>. {d.modified}</li>
          ))}</ul>
        </section>
      ) : null}
      <section aria-label="패키지 목록">
        <h2>오픈소스 소프트웨어</h2>
        <ul>{packages.map(p => <li key={p.name}><b>{p.name}</b> {p.version} · {p.license}{p.homepage ? <> · <span>{clean(String(p.homepage))}</span></> : null}</li>)}</ul>
      </section>
      {packages.map(p => (
        <section key={p.name} aria-label={`${p.name} 라이선스`}>
          <h2>{p.name} {p.version}</h2>
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 12, lineHeight: 1.6 }}>{p.text}</pre>
        </section>
      ))}
    </LegalPageLayout>
  );
}

import LegalPageLayout from "../../../components/legal/LegalPageLayout";
import licenses from "../../../data/licenses/open-source.json";

/**
 * 오픈소스 · 자료 고지(ZW-2 4부 꼴 + paid v1 S2 결정 8): 배포되는 오픈소스 패키지와 라이선스 원문, 쓰는 공개 자료의 출처 · 라이선스 · 가공 여부.
 * 계산 라이브러리 이름은 이 고지에만 나오고 상품 · 본문 · 마케팅에는 쓰지 않는다. 원문은 node_modules와 같아야 한다(tests/unit/paid/openSource.test.ts).
 * paid/01 브랜치에만 있다(운영 배포 없음).
 */
export const metadata = { title: "오픈소스 고지 | 결리포트" };
type Pkg = { name: string; version: string; license: string; homepage?: string | null; text: string };
type Data = { name: string; what: string; license: string; url: string; licenseUrl: string; modified: string };
const clean = (u: string) => u.replace(/^git\+/, "").replace(/\.git$/, "");

export default function OpenSourcePage() {
  const { packages, data } = licenses as { packages: Pkg[]; data: Data[] };
  return (
    <LegalPageLayout titleKo="오픈소스 고지" descriptionKo="결리포트가 쓰는 공개 자료와 오픈소스 소프트웨어, 그 라이선스입니다." currentPath="/legal/open-source">
      <section aria-label="공개 자료">
        <h2>공개 자료</h2>
        <ul>{data.map(d => (
          <li key={d.name}><b>{d.name}</b> (<a href={d.url}>{d.url}</a>) — {d.what}. 라이선스 <a href={d.licenseUrl}>{d.license}</a>. {d.modified}</li>
        ))}</ul>
      </section>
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

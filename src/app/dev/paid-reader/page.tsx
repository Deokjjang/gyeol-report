import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
/**
 * P-4e 캡처용(개발 전용): 로컬 paid 발행본 꼴 파일(.cache/paid/reader/<book>.json — tools/paid/reader-fixtures.ts)을 운영과 같은 열람 화면(StoredBookReport)으로 연다.
 * 운영 경로 · DB · 호출은 쓰지 않는다. ?book이 없으면 있는 파일 목록.
 */
export default async function LocalPaidReader({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { book } = await searchParams;
  const { readdir, readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const dir = join(process.cwd(), ".cache/paid/reader");
  if (!book || !/^[a-z0-9-]{1,80}$/i.test(book)) {
    const files = (await readdir(dir).catch(() => [] as string[])).filter(f => f.endsWith(".json")).map(f => f.slice(0, -5)).sort();
    return <ul>{files.map(f => <li key={f}><a href={`/dev/paid-reader?book=${f}`}>{f}</a></li>)}</ul>;
  }
  const snapshot = JSON.parse(await readFile(join(dir, `${book}.json`), "utf8").catch(() => "null")) as { reportId?: string } | null;
  if (!snapshot) return <p>로컬 paid 책 파일이 없습니다: {book}</p>;
  const { StoredBookReport } = await import("../../../lib/book/storedReport");
  return <StoredBookReport snapshot={snapshot} home="/dev/paid-reader" saveToLibrary={{ reportId: snapshot.reportId ?? book, local: true }} />;
}

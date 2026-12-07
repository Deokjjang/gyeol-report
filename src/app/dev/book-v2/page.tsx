/**
 * /dev/book-v2 — 유료 책 새 틀 모션 시안(R-1, PAID-REDESIGN-01). 종합 한 권(유나 p37c)을 시안 글 고정값으로 그린다(호출 0 · DB 0 · API 0).
 * 열리는 곳: 로컬 개발(next dev) 또는 책 시험 모드(pnpm paid:trial — PAID_BOOK_TRIAL=1 · 로컬 Supabase · Vercel 아님, src/lib/paid/v2/trial.ts).
 * 그 밖(Vercel · 그냥 next start)은 proxy가 먼저 404, 여기서도 한 번 더 notFound. Vercel 빌드는 deploy-strip이 이 파일을 뺀다.
 * 자료: .cache/paid/reader/p37c.json(책) · .cache/paid/v2/p37c-slots.json(칸 글) — 커밋하지 않는 로컬 파일.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { bookV2Open } from "../../../lib/paid/v2/trial";
import { buildBookV2View, type StoredBookLike } from "../../../lib/paid/v2/view";
import type { BookSlots } from "../../../lib/paid/v2/slots";
import { BookV2 } from "../../../components/paid/v2/BookV2";

export const dynamic = "force-dynamic";
export const metadata = { title: "결리포트 · 책 시안", robots: { index: false, follow: false } };

const BOOK = ".cache/paid/reader/p37c.json", SLOTS = ".cache/paid/v2/p37c-slots.json";

/** 로컬 .cache 파일(경로 고정 · 빌드 추적 밖 — turbopackIgnore). 없으면 null. */
async function readJson<T>(rel: typeof BOOK | typeof SLOTS): Promise<T | null> {
  try { return JSON.parse(await readFile(join(/*turbopackIgnore: true*/ process.cwd(), rel), "utf8")) as T; } catch { return null; }
}

export default async function Page() {
  if (!bookV2Open()) notFound();
  const [book, slots] = await Promise.all([readJson<StoredBookLike>(BOOK), readJson<BookSlots>(SLOTS)]);
  if (!book || !slots) {
    return <main style={{ padding: 24, color: "#F2F2F2", background: "#000", minHeight: "100dvh", fontSize: 15 }}>시안 자료가 없어요: {!book ? BOOK : ""} {!slots ? SLOTS : ""}</main>;
  }
  return <BookV2 v={buildBookV2View(book, slots)} />;
}

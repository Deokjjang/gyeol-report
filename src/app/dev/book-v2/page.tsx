/**
 * /dev/book-v2 — 유료 책 새 틀 모션 시안(R-1 · R-1.3). 시안 글 고정값으로 그린다(호출 0 · DB 0 · API 0). 상품은 주소 값으로 고른다:
 *  - (기본) 종합 한 권(유나 p37c, PAID-REDESIGN-01) — .cache/paid/reader/p37c.json · .cache/paid/v2/p37c-slots.json
 *  - ?product=annual 신년운 2027(유나, PAID-REDESIGN-02 §5 · R-1.3) — .cache/paid/reader/r13-annual-P1-2027.json(reader-fixtures --mock) · .cache/paid/v2/r13-annual-P1-2027-slots.json
 *    · 운명 카드 .cache/paid/v2/r13-annual-P1-2027-tarot.json(MAT-2a — tools/paid/v2-tarot-draw.ts가 서버 난수로 한 번 뽑아 저장, 화면은 그 카드만 읽는다)
 *    · MAT-3: 칸은 시안 두 권 파일(.cache/paid/v2/mat3-annual-P1-2027-slots.json)이 있으면 그것을, 없으면 R-1.3 칸 파일을 읽는다.
 *  - ?product=annual&person=P2 신년운 2027(민재, MAT-3 둘째 시안) — .cache/paid/reader/c3-annual-P2-2027.json · .cache/paid/v2/mat3-annual-P2-2027-slots.json · mat3-annual-P2-2027-tarot.json
 * 열리는 곳: 로컬 개발(next dev) 또는 책 시험 모드(pnpm paid:trial — PAID_BOOK_TRIAL=1 · 로컬 Supabase · Vercel 아님, src/lib/paid/v2/trial.ts).
 * 그 밖(Vercel · 그냥 next start)은 proxy가 먼저 404, 여기서도 한 번 더 notFound. Vercel 빌드는 deploy-strip이 이 파일을 뺀다.
 * 자료는 모두 커밋하지 않는 로컬 .cache 파일이다.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { bookV2Open } from "../../../lib/paid/v2/trial";
import { buildBookV2View, type StoredBookLike } from "../../../lib/paid/v2/view";
import { buildAnnualView, type AnnualBookLike } from "../../../lib/paid/v2/annualView";
import type { BookSlots } from "../../../lib/paid/v2/slots";
import type { AnnualSlots } from "../../../lib/paid/v2/annualSlots";
import { isTarotDraw, type TarotDraw } from "../../../lib/paid/v2/tarot";
import { BookV2 } from "../../../components/paid/v2/BookV2";
import { AnnualV2 } from "../../../components/paid/v2/AnnualV2";

export const dynamic = "force-dynamic";
export const metadata = { title: "결리포트 · 책 시안", robots: { index: false, follow: false } };

const FILES = {
  book: ".cache/paid/reader/p37c.json", slots: ".cache/paid/v2/p37c-slots.json",
  annual: ".cache/paid/reader/r13-annual-P1-2027.json", annualSlotsMat3: ".cache/paid/v2/mat3-annual-P1-2027-slots.json", annualSlots: ".cache/paid/v2/r13-annual-P1-2027-slots.json", annualTarot: ".cache/paid/v2/r13-annual-P1-2027-tarot.json",
  annualP2: ".cache/paid/reader/c3-annual-P2-2027.json", annualP2Slots: ".cache/paid/v2/mat3-annual-P2-2027-slots.json", annualP2Tarot: ".cache/paid/v2/mat3-annual-P2-2027-tarot.json",
} as const;
type Rel = (typeof FILES)[keyof typeof FILES];
/** 신년운 시안 사람별 파일 — 칸은 앞 파일부터 있는 것을 읽는다. */
const ANNUAL: Readonly<Record<"P1" | "P2", { readonly book: Rel; readonly slots: readonly Rel[]; readonly tarot: Rel }>> = {
  P1: { book: FILES.annual, slots: [FILES.annualSlotsMat3, FILES.annualSlots], tarot: FILES.annualTarot },
  P2: { book: FILES.annualP2, slots: [FILES.annualP2Slots], tarot: FILES.annualP2Tarot },
};

/** 로컬 .cache 파일(경로 고정 · 빌드 추적 밖 — turbopackIgnore). 없으면 null. */
async function readJson<T>(rel: Rel): Promise<T | null> {
  try { return JSON.parse(await readFile(join(/*turbopackIgnore: true*/ process.cwd(), rel), "utf8")) as T; } catch { return null; }
}
async function firstJson<T>(rels: readonly Rel[]): Promise<T | null> {
  for (const rel of rels) { const x = await readJson<T>(rel); if (x) return x; }
  return null;
}
const Missing = ({ files }: { files: readonly string[] }) => (
  <main style={{ padding: 24, color: "#F2F2F2", background: "#000", minHeight: "100dvh", fontSize: 15 }}>시안 자료가 없어요: {files.join(" ")}</main>
);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!bookV2Open()) notFound();
  const q = await searchParams;
  if (q.product === "annual") {
    const f = ANNUAL[q.person === "P2" ? "P2" : "P1"];
    const [book, slots, drawn] = await Promise.all([readJson<AnnualBookLike>(f.book), firstJson<AnnualSlots>(f.slots), readJson<TarotDraw>(f.tarot)]);
    const tarot = isTarotDraw(drawn) ? drawn : null;
    if (!book || !slots || !tarot) return <Missing files={[!book ? f.book : "", !slots ? f.slots.join(" 또는 ") : "", !tarot ? f.tarot : ""].filter(Boolean)} />;
    return <AnnualV2 v={buildAnnualView(book, slots, tarot)} />;
  }
  const [book, slots] = await Promise.all([readJson<StoredBookLike>(FILES.book), readJson<BookSlots>(FILES.slots)]);
  if (!book || !slots) return <Missing files={[!book ? FILES.book : "", !slots ? FILES.slots : ""]} />;
  return <BookV2 v={buildBookV2View(book, slots)} />;
}

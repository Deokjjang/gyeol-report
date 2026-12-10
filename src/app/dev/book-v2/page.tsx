/**
 * /dev/book-v2 — 유료 책 새 틀 모션 시안(R-1 · R-1.3). 시안 글 고정값으로 그린다(호출 0 · DB 0 · API 0). 상품은 주소 값으로 고른다:
 *  - (기본) 종합 한 권(유나 p37c, PAID-REDESIGN-01) — .cache/paid/reader/p37c.json · .cache/paid/v2/p37c-slots.json
 *  - ?product=annual 신년운 2027(유나, MAT-3.1 시안) — .cache/paid/reader/r13-annual-P1-2027.json(reader-fixtures --mock) · 칸 .cache/paid/v2/mat31-annual-P1-2027-slots.json(칸 v2)
 *    · 입력 .cache/paid/v2/mat31-annual-P1-2027-input.json(상황 · 나의 한 줄 — 주문서 화면은 R-3, 이번에는 시안 입력 파일) — parseAnnualInput을 지나야 그린다.
 *    · 운명 카드 .cache/paid/v2/r13-annual-P1-2027-tarot.json(MAT-2a — tools/paid/v2-tarot-draw.ts가 서버 난수로 한 번 뽑아 저장, 화면은 그 카드만 읽는다)
 *  - ?product=annual&person=P2 신년운 2027(민재, MAT-3.1 둘째 시안) — .cache/paid/reader/c3-annual-P2-2027.json · mat31-annual-P2-2027-slots.json · mat31-annual-P2-2027-input.json · mat3-annual-P2-2027-tarot.json
 *  - ?product=annual&cards=all 운명 카드 22장 모음(MAT-3.2 애시드 카드 확인용 — &rev=1이면 역방향) — 자료 파일 없이 tarot-major.json만.
 *  주소 값은 product · person · cards · rev만 읽는다(나의 한 줄은 주소 · 로그로 다니지 않는다 — 입력 파일에서만 읽고, 오류 화면에도 글을 찍지 않는다).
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
import { parseAnnualInput } from "../../../lib/paid/v2/annualInput";
import { isTarotDraw, TAROT, type TarotDraw } from "../../../lib/paid/v2/tarot";
import { rootStyleOf } from "../../../lib/paid/v2/tokens";
import { BookV2 } from "../../../components/paid/v2/BookV2";
import { AnnualV2 } from "../../../components/paid/v2/AnnualV2";
import { AcidCardFace } from "../../../components/paid/v2/AcidCard";
import type { CSSProperties } from "react";

export const dynamic = "force-dynamic";
export const metadata = { title: "결리포트 · 책 시안", robots: { index: false, follow: false } };

const FILES = {
  book: ".cache/paid/reader/p37c.json", slots: ".cache/paid/v2/p37c-slots.json",
  annual: ".cache/paid/reader/r13-annual-P1-2027.json", annualSlots: ".cache/paid/v2/mat31-annual-P1-2027-slots.json", annualInput: ".cache/paid/v2/mat31-annual-P1-2027-input.json", annualTarot: ".cache/paid/v2/r13-annual-P1-2027-tarot.json",
  annualP2: ".cache/paid/reader/c3-annual-P2-2027.json", annualP2Slots: ".cache/paid/v2/mat31-annual-P2-2027-slots.json", annualP2Input: ".cache/paid/v2/mat31-annual-P2-2027-input.json", annualP2Tarot: ".cache/paid/v2/mat3-annual-P2-2027-tarot.json",
} as const;
type Rel = (typeof FILES)[keyof typeof FILES];
/** 신년운 시안 사람별 파일(MAT-3.1 — 칸 v2만 읽는다. 칸 v1 파일은 7장 꼴이 달라 그리지 않는다). */
const ANNUAL: Readonly<Record<"P1" | "P2", { readonly book: Rel; readonly slots: Rel; readonly input: Rel; readonly tarot: Rel }>> = {
  P1: { book: FILES.annual, slots: FILES.annualSlots, input: FILES.annualInput, tarot: FILES.annualTarot },
  P2: { book: FILES.annualP2, slots: FILES.annualP2Slots, input: FILES.annualP2Input, tarot: FILES.annualP2Tarot },
};

/** 로컬 .cache 파일(경로 고정 · 빌드 추적 밖 — turbopackIgnore). 없으면 null. */
async function readJson<T>(rel: Rel): Promise<T | null> {
  try { return JSON.parse(await readFile(join(/*turbopackIgnore: true*/ process.cwd(), rel), "utf8")) as T; } catch { return null; }
}
const Missing = ({ files }: { files: readonly string[] }) => (
  <main style={{ padding: 24, color: "#F2F2F2", background: "#000", minHeight: "100dvh", fontSize: 15 }}>시안 자료가 없어요: {files.join(" ")}</main>
);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!bookV2Open()) notFound();
  const q = await searchParams;
  if (q.product === "annual" && q.cards === "all") {
    const rev = q.rev === "1";
    return (
      <main style={{ ...(rootStyleOf("annual") as CSSProperties), background: "#000", minHeight: "100dvh", padding: 12 }} data-acid-sheet={TAROT.length}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
          {TAROT.map(c => <AcidCardFace key={c.n} card={c} reversed={rev} uid={`sheet-${c.n}`} />)}
        </div>
      </main>
    );
  }
  if (q.product === "annual") {
    const f = ANNUAL[q.person === "P2" ? "P2" : "P1"];
    const [book, rawSlots, rawInput, drawn] = await Promise.all([readJson<AnnualBookLike>(f.book), readJson<AnnualSlots>(f.slots), readJson<unknown>(f.input), readJson<TarotDraw>(f.tarot)]);
    const tarot = isTarotDraw(drawn) ? drawn : null, slots = rawSlots?.v === 2 ? rawSlots : null;
    /** 입력 검증(상황 필수 · 나의 한 줄 거르기). 오류면 칸 이름만 찍는다(한 줄 글은 찍지 않는다). */
    const parsed = rawInput ? parseAnnualInput(rawInput) : null;
    const inputBad = !parsed ? f.input : !parsed.ok ? `${f.input}(입력 오류: ${parsed.errors.map(e => e.field).join(" · ")})` : "";
    if (!book || !slots || !tarot || !parsed?.ok) return <Missing files={[!book ? f.book : "", !slots ? `${f.slots}(칸 v2)` : "", inputBad, !tarot ? f.tarot : ""].filter(Boolean)} />;
    return <AnnualV2 v={buildAnnualView(book, slots, tarot, parsed.input.line)} />;
  }
  const [book, slots] = await Promise.all([readJson<StoredBookLike>(FILES.book), readJson<BookSlots>(FILES.slots)]);
  if (!book || !slots) return <Missing files={[!book ? FILES.book : "", !slots ? FILES.slots : ""]} />;
  return <BookV2 v={buildBookV2View(book, slots)} />;
}

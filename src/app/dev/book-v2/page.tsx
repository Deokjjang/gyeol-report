/**
 * /dev/book-v2 — 유료 책 새 틀 모션 시안(R-1 · R-1.3). 시안 글 고정값으로 그린다(호출 0 · DB 0 · API 0). 상품은 주소 값으로 고른다:
 *  - (기본) 종합 한 권(유나 p37c, PAID-REDESIGN-01) — .cache/paid/reader/p37c.json · .cache/paid/v2/p37c-slots.json
 *  - ?product=annual 신년운 2027(유나, MAT-3.1 시안) — .cache/paid/reader/r13-annual-P1-2027.json(reader-fixtures --mock) · 칸 .cache/paid/v2/mat31-annual-P1-2027-slots.json(칸 v2)
 *    · 입력 .cache/paid/v2/mat31-annual-P1-2027-input.json(상황 · 나의 한 줄 — 주문서 화면은 R-3, 이번에는 시안 입력 파일) — parseAnnualInput을 지나야 그린다.
 *    · 타로(PKG-1 02): 읽는 중 고르는 순간 서버 함수(tarotAction.ts — 운영 API와 같은 tarotServer · 메모리 저장소)가 뽑아 저장. 책 열쇠 = 사람 · 덱(?deck=값 — 바꾸면 새 책처럼 처음부터).
 *  - ?product=annual&person=P2 신년운 2027(민재, MAT-3.1 둘째 시안) — .cache/paid/reader/c3-annual-P2-2027.json · mat31-annual-P2-2027-slots.json · mat31-annual-P2-2027-input.json
 *  - ?product=annual&person=P1t0 신년운 2027(유나에서 출생 시간만 뺀 한 권, INT-2) — .cache/paid/reader/int2-annual-P1t0-2027.json · int2-annual-P1t0-2027-slots.json · 입력은 유나 것
 *  - 신년운 자미 값(INT-2 3장): .cache/paid/v2/<책>-ziwei.json(tools/paid/v2-ziwei-fix.ts가 엔진으로 한 번 계산해 저장 — 화면은 그 값만 읽는다, isAnnualZiwei를 지나야 그린다)
 *  - 신년운 명리 값(INT-3 2장): .cache/paid/v2/<책>-myeongri.json(tools/paid/v2-myeongri-fix.ts — 결과지 대운과 엔진이 같을 때만 저장, isAnnualMyeongri를 지나야 그린다)
 *  - ?product=annual&person=P1x 신년운 2027(유나에서 성향 기록 · MBTI만 뺀 한 권, INT-5 「기록 없음 · MBTI 없음」 갈래) — .cache/paid/reader/int5-annual-P1x-2027.json · int5-annual-P1x-2027-slots.json · 입력 · 자미 · 명리는 유나 것
 *  - 신년운 성향 렌즈(INT-5 9 · 10 · 12장): .cache/paid/v2/<책>-lens.json(tools/paid/v2-lens-fix.ts가 결과지 측정 줄로 한 번 저장 — 화면은 그 값만 읽는다, isAnnualLens를 지나야 그린다)
 *  - ?product=annual&cards=all 우리 타로 그림 22장 + 뒷면 보기(PKG-1 02 — &rev=1이면 역방향) — public/paid/tarot 그림 · tarot-major.json 이름만.
 *  - ?product=annual&person=R2C · R2A — R-2 작가 품질 시험 두 권(신년 작가 글 · .cache/paid/v2/r2-annual-{C,A}-2027-slots.json)
 *  - ?product=annual&person=R21C · R21F — R-2.1 작가 v18 두 권(.cache/paid/v2/r21-annual-{C,F}-2027-slots.json · 파일은 tools/paid/v2-brief.ts MAT31_BOOKS와 같다)
 *  - ?product=annual&person=R23C · R23F — R-2.3 작가 v19 두 권(R21C · R21F 입력 그대로 · 칸 .cache/paid/v2/r23-annual-{C,F}-2027-slots.json)
 *  - ?product=annual&person=R24C · R24F — PKG-1 04 작가 v20 두 권(R21C · R21F 입력 그대로 · 칸 .cache/paid/v2/r24-annual-{C,F}-2027-slots.json)
 *  주소 값은 product · person(P2 · P1t0 · P1x · R2C · R2A · R21C · R21F · R23C · R23F · R24C · R24F) · cards · rev · deck만 읽는다(나의 한 줄은 주소 · 로그로 다니지 않는다 — 입력 파일에서만 읽고, 오류 화면에도 글을 찍지 않는다).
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
import { TAROT } from "../../../lib/paid/v2/tarot";
import { CARD_BACK, cardImage } from "../../../lib/paid/v2/tarotSpread";
import { devTarotDraw, devTarotList } from "./tarotAction";
import { isAnnualZiwei } from "../../../lib/paid/v2/ziwei";
import { isAnnualMyeongri } from "../../../lib/paid/v2/myeongri";
import { isAnnualLens } from "../../../lib/paid/v2/lens";
import { rootStyleOf } from "../../../lib/paid/v2/tokens";
import { BookV2 } from "../../../components/paid/v2/BookV2";
import { AnnualV2 } from "../../../components/paid/v2/AnnualV2";
import type { CSSProperties } from "react";

export const dynamic = "force-dynamic";
export const metadata = { title: "결리포트 · 책 시안", robots: { index: false, follow: false } };

const FILES = {
  book: ".cache/paid/reader/p37c.json", slots: ".cache/paid/v2/p37c-slots.json",
  annual: ".cache/paid/reader/r13-annual-P1-2027.json", annualSlots: ".cache/paid/v2/mat31-annual-P1-2027-slots.json", annualInput: ".cache/paid/v2/mat31-annual-P1-2027-input.json",
  annualP2: ".cache/paid/reader/c3-annual-P2-2027.json", annualP2Slots: ".cache/paid/v2/mat31-annual-P2-2027-slots.json", annualP2Input: ".cache/paid/v2/mat31-annual-P2-2027-input.json",
  annualZiwei: ".cache/paid/v2/r13-annual-P1-2027-ziwei.json", annualP2Ziwei: ".cache/paid/v2/c3-annual-P2-2027-ziwei.json",
  annualP1t0: ".cache/paid/reader/int2-annual-P1t0-2027.json", annualP1t0Slots: ".cache/paid/v2/int2-annual-P1t0-2027-slots.json", annualP1t0Ziwei: ".cache/paid/v2/int2-annual-P1t0-2027-ziwei.json",
  annualMyeongri: ".cache/paid/v2/r13-annual-P1-2027-myeongri.json", annualP2Myeongri: ".cache/paid/v2/c3-annual-P2-2027-myeongri.json", annualP1t0Myeongri: ".cache/paid/v2/int2-annual-P1t0-2027-myeongri.json",
  annualP1x: ".cache/paid/reader/int5-annual-P1x-2027.json", annualP1xSlots: ".cache/paid/v2/int5-annual-P1x-2027-slots.json",
  annualLens: ".cache/paid/v2/r13-annual-P1-2027-lens.json", annualP2Lens: ".cache/paid/v2/c3-annual-P2-2027-lens.json", annualP1t0Lens: ".cache/paid/v2/int2-annual-P1t0-2027-lens.json", annualP1xLens: ".cache/paid/v2/int5-annual-P1x-2027-lens.json",
  annualR2C: ".cache/paid/reader/r2-annual-C-2027.json", annualR2CSlots: ".cache/paid/v2/r2-annual-C-2027-slots.json", annualR2CLens: ".cache/paid/v2/r2-annual-C-2027-lens.json",
  annualR2A: ".cache/paid/reader/r2-annual-A-2027.json", annualR2ASlots: ".cache/paid/v2/r2-annual-A-2027-slots.json", annualR2ALens: ".cache/paid/v2/r2-annual-A-2027-lens.json",
  annualR2AZiwei: ".cache/paid/v2/r2-annual-A-2027-ziwei.json", annualR2AMyeongri: ".cache/paid/v2/r2-annual-A-2027-myeongri.json",
  annualR21CSlots: ".cache/paid/v2/r21-annual-C-2027-slots.json",
  annualR21F: ".cache/paid/reader/r21-annual-F-2027.json", annualR21FSlots: ".cache/paid/v2/r21-annual-F-2027-slots.json", annualR21FLens: ".cache/paid/v2/r21-annual-F-2027-lens.json",
  annualR23CSlots: ".cache/paid/v2/r23-annual-C-2027-slots.json", annualR23FSlots: ".cache/paid/v2/r23-annual-F-2027-slots.json",
  annualR24CSlots: ".cache/paid/v2/r24-annual-C-2027-slots.json", annualR24FSlots: ".cache/paid/v2/r24-annual-F-2027-slots.json",
} as const;
type Rel = (typeof FILES)[keyof typeof FILES];
/** 신년운 시안 사람별 파일(MAT-3.1 — 칸 v2만 읽는다. 칸 v1 파일은 7장 꼴이 달라 그리지 않는다). INT-2: 자미 값 · 시간 없음 유나(P1t0). INT-3: 명리 값(2장 해석 사슬). INT-5: 성향 렌즈 · 기록 없음 유나(P1x). */
const ANNUAL: Readonly<Record<"P1" | "P2" | "P1t0" | "P1x" | "R2C" | "R2A" | "R21C" | "R21F" | "R23C" | "R23F" | "R24C" | "R24F", { readonly book: Rel; readonly slots: Rel; readonly input: Rel; readonly ziwei: Rel; readonly myeongri: Rel; readonly lens: Rel }>> = {
  P1: { book: FILES.annual, slots: FILES.annualSlots, input: FILES.annualInput, ziwei: FILES.annualZiwei, myeongri: FILES.annualMyeongri, lens: FILES.annualLens },
  P2: { book: FILES.annualP2, slots: FILES.annualP2Slots, input: FILES.annualP2Input, ziwei: FILES.annualP2Ziwei, myeongri: FILES.annualP2Myeongri, lens: FILES.annualP2Lens },
  P1t0: { book: FILES.annualP1t0, slots: FILES.annualP1t0Slots, input: FILES.annualInput, ziwei: FILES.annualP1t0Ziwei, myeongri: FILES.annualP1t0Myeongri, lens: FILES.annualP1t0Lens },
  P1x: { book: FILES.annualP1x, slots: FILES.annualP1xSlots, input: FILES.annualInput, ziwei: FILES.annualZiwei, myeongri: FILES.annualMyeongri, lens: FILES.annualP1xLens },
  /** R-2 작가 품질 시험 두 권(칸 = 신년 작가 글 · tools/paid/r2-writer.ts): C 유나 + MEASURE-01 기록 · A 민재 − 시간 − MBTI − 기록. */
  R2C: { book: FILES.annualR2C, slots: FILES.annualR2CSlots, input: FILES.annualInput, ziwei: FILES.annualZiwei, myeongri: FILES.annualMyeongri, lens: FILES.annualR2CLens },
  R2A: { book: FILES.annualR2A, slots: FILES.annualR2ASlots, input: FILES.annualP2Input, ziwei: FILES.annualR2AZiwei, myeongri: FILES.annualR2AMyeongri, lens: FILES.annualR2ALens },
  /** R-2.1 작가 v18 두 권: C 유나(R2C 책 · 렌즈 그대로 · 칸만 따로) · F 민재(P2 원국 · 프리랜서 · 기혼 · 기록 ①②③ · 친구 7명). */
  R21C: { book: FILES.annualR2C, slots: FILES.annualR21CSlots, input: FILES.annualInput, ziwei: FILES.annualZiwei, myeongri: FILES.annualMyeongri, lens: FILES.annualR2CLens },
  R21F: { book: FILES.annualR21F, slots: FILES.annualR21FSlots, input: FILES.annualP2Input, ziwei: FILES.annualP2Ziwei, myeongri: FILES.annualP2Myeongri, lens: FILES.annualR21FLens },
  /** R-2.3 작가 v19 두 권: R21C · R21F와 같은 입력 · 칸만 따로. */
  R23C: { book: FILES.annualR2C, slots: FILES.annualR23CSlots, input: FILES.annualInput, ziwei: FILES.annualZiwei, myeongri: FILES.annualMyeongri, lens: FILES.annualR2CLens },
  R23F: { book: FILES.annualR21F, slots: FILES.annualR23FSlots, input: FILES.annualP2Input, ziwei: FILES.annualP2Ziwei, myeongri: FILES.annualP2Myeongri, lens: FILES.annualR21FLens },
  /** PKG-1 04 작가 v20 두 권: R21C · R21F와 같은 입력 · 칸만 따로. */
  R24C: { book: FILES.annualR2C, slots: FILES.annualR24CSlots, input: FILES.annualInput, ziwei: FILES.annualZiwei, myeongri: FILES.annualMyeongri, lens: FILES.annualR2CLens },
  R24F: { book: FILES.annualR21F, slots: FILES.annualR24FSlots, input: FILES.annualP2Input, ziwei: FILES.annualP2Ziwei, myeongri: FILES.annualP2Myeongri, lens: FILES.annualR21FLens },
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
      <main style={{ ...(rootStyleOf("annual") as CSSProperties), background: "#000", minHeight: "100dvh", padding: 12, color: "#F2F2F2" }} data-tarot-sheet={TAROT.length}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
          {TAROT.map(c => (
            <figure key={c.n} style={{ margin: 0, display: "grid", gap: 4, fontSize: 11, textAlign: "center" }} data-tarot-card={c.n}>
              {/* eslint-disable-next-line @next/next/no-img-element -- 개발 시트: 원본 그림 그대로(최적화 거치지 않음) */}
              <img src={cardImage(c.n)} alt={`${c.ko} 카드`} loading="lazy" style={{ width: "100%", borderRadius: 6, transform: rev ? "rotate(180deg)" : undefined }} />
              <figcaption>{c.roman} {c.ko}</figcaption>
            </figure>
          ))}
          <figure style={{ margin: 0, display: "grid", gap: 4, fontSize: 11, textAlign: "center" }} data-tarot-back="">
            {/* eslint-disable-next-line @next/next/no-img-element -- 개발 시트 */}
            <img src={CARD_BACK} alt="카드 뒷면" loading="lazy" style={{ width: "100%", borderRadius: 6, transform: rev ? "rotate(180deg)" : undefined }} />
            <figcaption>뒷면</figcaption>
          </figure>
        </div>
      </main>
    );
  }
  if (q.product === "annual") {
    const person = q.person === "P2" || q.person === "P1t0" || q.person === "P1x" || q.person === "R2C" || q.person === "R2A" || q.person === "R21C" || q.person === "R21F" || q.person === "R23C" || q.person === "R23F" || q.person === "R24C" || q.person === "R24F" ? q.person : "P1", f = ANNUAL[person];
    const [book, rawSlots, rawInput, rawZiwei, rawMyeongri, rawLens] = await Promise.all([readJson<AnnualBookLike>(f.book), readJson<AnnualSlots>(f.slots), readJson<unknown>(f.input), readJson<unknown>(f.ziwei), readJson<unknown>(f.myeongri), readJson<unknown>(f.lens)]);
    /** INT-5: 칸 계약이 바뀌어(10장 use) 옛 칸 파일은 그리지 않는다. */
    const slots = rawSlots?.v === 2 && rawSlots.flow?.steps && rawSlots.use?.areas ? rawSlots : null, ziwei = isAnnualZiwei(rawZiwei) ? rawZiwei : null, myeongri = isAnnualMyeongri(rawMyeongri) ? rawMyeongri : null, lens = isAnnualLens(rawLens) ? rawLens : null;
    /** 입력 검증(상황 필수 · 나의 한 줄 거르기). 오류면 칸 이름만 찍는다(한 줄 글은 찍지 않는다). */
    const parsed = rawInput ? parseAnnualInput(rawInput) : null;
    const inputBad = !parsed ? f.input : !parsed.ok ? `${f.input}(입력 오류: ${parsed.errors.map(e => e.field).join(" · ")})` : "";
    if (!book || !slots || !parsed?.ok || !ziwei || !myeongri || !lens) return <Missing files={[!book ? f.book : "", !slots ? `${f.slots}(칸 v2 · 2장 단계 칸 · 10장 쓰는 법 칸)` : "", inputBad, !ziwei ? `${f.ziwei}(자미 값)` : "", !myeongri ? `${f.myeongri}(명리 값)` : "", !lens ? `${f.lens}(성향 렌즈)` : ""].filter(Boolean)} />;
    /** 타로(PKG-1 02): 책 열쇠 = 사람 · 덱. 저장값을 읽어 다시 열기(연출 없음), 뽑기는 서버 함수(같은 열쇠로 묶음). */
    const deck = typeof q.deck === "string" && /^[a-z0-9]{1,16}$/.test(q.deck) ? q.deck : "a", key = `dev:${person}:${deck}`;
    return <AnnualV2 v={buildAnnualView(book, slots, parsed.input.line, ziwei, myeongri, lens)} tarot={{ picks: await devTarotList(key), draw: devTarotDraw.bind(null, key) }} />;
  }
  const [book, slots] = await Promise.all([readJson<StoredBookLike>(FILES.book), readJson<BookSlots>(FILES.slots)]);
  if (!book || !slots) return <Missing files={[!book ? FILES.book : "", !slots ? FILES.slots : ""]} />;
  return <BookV2 v={buildBookV2View(book, slots)} />;
}

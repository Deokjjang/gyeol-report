/**
 * 유료 책 v2 시안(R-1) 책 시험 모드(pnpm paid:trial). 무료 mirrorTrialMode(src/lib/mirror/trial.ts)와 같은 세 조건이다.
 *   (a) PAID_BOOK_TRIAL=1 (b) Supabase 주소가 로컬(127.0.0.1 · localhost) (c) Vercel 위가 아님(VERCEL · VERCEL_ENV 없음)
 * 켜졌을 때 여는 것은 /dev/book-v2 하나뿐이다(src/proxy.ts 예외 한 줄 · 페이지 가드). DB · 외부 API는 쓰지 않는다.
 * Vercel(Production · Preview)은 VERCEL을 늘 넣어서 어떤 값을 넣어도 켜지지 않는다(tests/unit/paid/v2/route.test.ts).
 */
type Env = Readonly<Record<string, string | undefined>>;
/** 무료 trial.ts의 LOCAL_SUPABASE와 같은 꼴(내보내지 않는 상수라 옮겨 적고, 같은 입력에 같은 답인지 시험으로 본다). */
const LOCAL_SUPABASE = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/;

export function bookTrialMode(env: Env = process.env): boolean {
  return env.PAID_BOOK_TRIAL === "1" && LOCAL_SUPABASE.test(env.NEXT_PUBLIC_SUPABASE_URL ?? "") && env.VERCEL === undefined && env.VERCEL_ENV === undefined;
}

/** /dev/book-v2가 열리는 때는 둘뿐: 개발 모드(next dev) · 책 시험 모드. 그 밖에는 notFound. */
export function bookV2Open(env: Env = process.env): boolean {
  return env.NODE_ENV === "development" || bookTrialMode(env);
}

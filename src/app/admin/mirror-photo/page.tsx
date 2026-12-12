import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "../admin.module.css";
import { adminPageGate } from "../../../lib/ops/admin/access";
import { mirrorRoutesEnabled } from "../../../lib/mirror/gate";
import { AdminShell, ExpiredView } from "../orders/ui";
import { PhotoResetForm } from "./PhotoResetForm";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

/** 공유 카드 사진 → 표지(MAIN-06 [3]). 관리자 전용 · 공개 관문(숨은 공개) 뒤. 신고 버튼은 없다 — 운영자가 아이디로 직접 바꾼다. */
export default async function Page() {
  if (!mirrorRoutesEnabled()) notFound();
  if ((await adminPageGate()).kind === "expired") return <ExpiredView />;
  return (
    <AdminShell>
      <p className={styles.eyebrow}>ADMIN · 남이 본 나</p>
      <h1>공유 카드 사진</h1>
      <nav className={styles.tabs} aria-label="관리 메뉴"><Link href="/admin/orders">주문 관리</Link><Link href="/admin/mirror-items">문항 통계</Link><Link href="/admin/mirror-photo" aria-current="page">공유 카드 사진</Link></nav>
      <PhotoResetForm />
    </AdminShell>
  );
}

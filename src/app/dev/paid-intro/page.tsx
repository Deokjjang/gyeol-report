import { notFound } from "next/navigation";
import { BookInputRoute } from "../../../components/book/BookRoutes";
import { reportProductTypes } from "../../../lib/payment/reportProductTypes";
export const dynamic = "force-dynamic";
/** P-4a 캡처용(개발 전용): 6종을 paid로 연 것처럼 입력 0단계를 보인다(?product=<slug>). 운영 스위치(PAID_V1_PRODUCTS)는 건드리지 않는다. */
export default function LocalPaidIntro() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <BookInputRoute internal paidProducts={reportProductTypes} />;
}

/**
 * paid v1 판매 스위치(P3 설계 2절 · P3 답 「갈림 열쇠」): 이 목록에 든 상품만 결제 준비가 「paid-v1」 묶음 주문을 만든다.
 * 코드 상수다 — 운영 env를 읽지 않는다(AM2-14 방식). P-6까지 빈 배열, P-7에서 연다. 비어 있으면 결제 · 워커 · 열람 모두 지금과 같다(시험으로 고정).
 */
export const PAID_V1_PRODUCTS: readonly string[] = [];
/** 결제 준비가 묻는다. products는 시험 · 로컬 배관 도구 주입 전용(운영 경로는 넘기지 않는다). */
export const isPaidV1Product = (product: string, products: readonly string[] = PAID_V1_PRODUCTS): boolean => products.includes(product);
/** 주문 묶음 판(inputSnapshot.bookGeneration.version). 워커는 이 값으로만 paid 빌더로 간다. */
export const PAID_V1_BINDING = "paid-v1";
/**
 * P-4a(P4-design 2절, 무료 19.10): paid가 열렸나 — 진열대 · 무료 COMING SOON 배너가 묻는 스위치 하나. PAID_V1_PRODUCTS에 하나라도 있으면 열림.
 * 배너 연결(mirror/02 Record.tsx · MeApp.tsx)은 무료가 master에 들어간 뒤 paid를 올릴 때(P4-design 7절) 넣는다. products는 시험 전용.
 */
export const paidV1Open = (products: readonly string[] = PAID_V1_PRODUCTS): boolean => products.length > 0;
/**
 * P-4b: paid 입력 화면이 부르는 조회(측정 상태 · 해외 도시 찾기)를 받는가 — paid가 열렸거나 로컬 개발(next dev)일 때만. 닫혀 있으면 404(운영 화면은 부르지 않는다).
 * mirror/02 gate.ts와 같은 방식(로컬 개발은 열림 · 배포 빌드는 상수만). products는 시험 전용.
 */
export const paidRoutesEnabled = (products: readonly string[] = PAID_V1_PRODUCTS): boolean => paidV1Open(products) || process.env.NODE_ENV === "development";

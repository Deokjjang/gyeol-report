import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function readAppFile(relativePath: string): string {
  return readFileSync(join(process.cwd(), relativePath), "utf8");
}

const policyPageSources = [
  readAppFile("src/app/terms/page.tsx"),
  readAppFile("src/app/privacy/page.tsx"),
  readAppFile("src/app/refund/page.tsx"),
] as const;

describe("policy page sources", () => {
  it("terms page contains finalized paid-service terms markers", () => {
    const source = [
      readAppFile("src/app/terms/page.tsx"),
      readAppFile("src/app/legal/terms/page.tsx"),
      readAppFile("src/lib/legal/termsPolicy.ts"),
      readAppFile("src/lib/legal/refundPolicy.ts"),
      readAppFile("src/lib/legal/businessInfo.ts"),
      readAppFile("src/components/legal/LegalPageLayout.tsx"),
    ].join("\n");
    const expectedMarkers = [
      "이용약관",
      "목적",
      "사업자 정보",
      "서비스의 성격",
      "상품 및 제공 방식",
      "회원 또는 이용자 입력정보",
      "결제 및 유료 서비스",
      "이용권",
      "리포트 생성 및 열람",
      "청약철회 및 환불",
      "미성년자 이용",
      "만 14세 미만 이용 제한",
      "개인정보 처리",
      "저작권 및 이용범위",
      "금지행위",
      "서비스 변경·중단",
      "면책 및 책임 제한",
      "고객 문의 및 분쟁 처리",
      "약관 변경",
      "시행일",
      "GYEOL_BUSINESS_INFO.businessName",
      'businessName: "DVEM"',
      "사주×MBTI 종합 리포트",
      "궁합 리포트는 연애, 결혼, 부모·자식, 직장 동료, 상사·부하, 사업/협업, 친구/인간관계 카테고리를 포함합니다.",
      "입력값 기반 자동 생성 디지털 리포트",
      "결제 금액: 상품 페이지와 결제 화면에 표시된 금액",
      "서비스 제공기간: 결제 완료 후 보통 몇 분 안에 제공하며, 30분 안에 제공하지 못하면 이용자가 요청하지 않아도 자동으로 전액 환불합니다",
      "열람 가능 기간: v5부터 발행한 리포트는 회원 탈퇴, 삭제 요청, 서비스 종료 시까지 / v5 이전에 발행한 리포트는 처음 발행일로부터 90일",
      "결제 후 온라인 열람",
      "의료·법률·투자 자문을 제공하지 않습니다",
      "리포트 생성 전에는 결제일로부터 7일 이내 취소 및 환불을 요청할 수 있습니다",
      "회사의 고의 또는 중대한 과실",
      "termsPolicyEffectiveDateKo = POLICY_EFFECTIVE_DATE_KO",
      "support@gyeolreport.com",
      "홈으로 돌아가기",
      'href="/"',
    ];

    for (const marker of expectedMarkers) {
      expect(source).toContain(marker);
    }
  });

  it("privacy page contains required policy placeholder markers", () => {
    const source = [
      readAppFile("src/app/privacy/page.tsx"),
      readAppFile("src/lib/legal/privacyPolicy.ts"),
      readAppFile("src/lib/legal/businessInfo.ts"),
      readAppFile("src/components/legal/LegalPageLayout.tsx"),
    ].join("\n");
    const expectedMarkers = [
      "개인정보처리방침",
      // v5 최종3: 법정 필수 항목(번호 붙은 절)과 실제 쓰는 외부 서비스·버전별 보유 기간.
      "1. 개인정보의 처리 목적",
      "2. 처리하는 개인정보 항목",
      "3. 개인정보의 보유 기간",
      "4. 개인정보의 파기 절차와 방법",
      "5. 개인정보의 제3자 제공",
      "6. 개인정보 처리 위탁",
      "7. 개인정보의 국외 이전",
      "8. 정보주체의 권리와 행사 방법",
      "10. 자동 수집 장치(쿠키 등)의 설치·운영과 거부",
      "11. 개인정보의 안전성 확보 조치",
      "12. 개인정보 보호책임자",
      "14. 권익침해 구제 방법",
      "16. 「남이 본 나」에서 친구 답을 다루는 방식",
      "17. 방침의 변경과 시행일",
      "개인정보 문의처",
      "이름 또는 닉네임",
      "생년월일",
      "출생시간",
      "성별",
      "MBTI",
      "처음 발행일로부터 90일",
      "회원 탈퇴, 삭제 요청, 서비스 종료 시까지",
      "토스페이먼츠",
      "Supabase",
      "Anthropic",
      "Vercel Inc.",
      "회사는 주민등록번호를 수집하지 않습니다",
      "만 14세 미만은 서비스를 이용할 수 없습니다",
      "만 19세 미만 미성년자는 결제 시 법정대리인 동의가 필요하며",
      "회사는 건강정보, 질병정보, 정신질환 정보",
      "고객센터",
      "050-6664-8562",
      "support@gyeolreport.com",
      "홈으로 돌아가기",
      'href="/"',
    ];

    for (const marker of expectedMarkers) {
      expect(source).toContain(marker);
    }
  });

  it("privacy and pre-payment copy avoids unsafe product claims", () => {
    const source = [
      readAppFile("src/app/privacy/page.tsx"),
      readAppFile("src/lib/legal/privacyPolicy.ts"),
      readAppFile("src/components/payment/DevTossCheckoutLauncher.tsx"),
      readAppFile("src/components/legal/LegalPageLayout.tsx"),
    ].join("\n");
    const blockedMarkers = [
      "적중률",
      "100% 맞춤",
      "보장",
      "반드시 성공",
      "운명 확정",
      "정신질환 분석",
      "우울증 분석",
      "불안장애 분석",
      "투자 추천",
    ];

    for (const marker of blockedMarkers) {
      expect(source).not.toContain(marker);
    }
  });

  it("refund page contains required policy placeholder markers", () => {
    const source = [
      readAppFile("src/app/refund/page.tsx"),
      readAppFile("src/lib/legal/businessInfo.ts"),
      readAppFile("src/lib/legal/refundPolicy.ts"),
      readAppFile("src/components/legal/LegalPageLayout.tsx"),
    ].join("\n");
    const expectedMarkers = [
      "환불정책",
      "환불 가능 시점",
      "문의 방법",
      "처리 기준",
      "리포트 생성 전에는 결제일로부터 7일 이내 취소 및 환불을 요청할 수 있습니다",
      "리포트 생성이 시작되거나 결과가 제공된 이후에는 디지털 콘텐츠 특성상 단순 변심 환불(청약철회)은 되지 않습니다",
      "이용권으로 만든 리포트는 환불하지 않으며, 30분 안에 제공하지 못하면 이용권을 자동으로 돌려드리고, 오류가 확인되면 다시 만들어 드리거나 이용권을 다시 드립니다",
      "결제 완료 후 30분 안에 리포트를 제공하지 못하면 요청하지 않아도 자동으로 전액 환불합니다. 중복결제, 시스템 오류, 회사 귀책 오류가 확인되는 경우 환불 또는 재제공을 진행합니다",
      "환불 또는 재생성 요청 시 결제일시, 결제금액, 입력한 이름 또는 닉네임, 오류 내용을 함께 보내주세요",
      "050-6664-8562",
      "support@gyeolreport.com",
      "홈으로 돌아가기",
      'href="/"',
    ];

    for (const marker of expectedMarkers) {
      expect(source).toContain(marker);
    }
  });

  it("refund and pre-payment policy copy avoids absolute no-refund wording", () => {
    const source = [
      readAppFile("src/app/refund/page.tsx"),
      readAppFile("src/lib/legal/refundPolicy.ts"),
      readAppFile("src/components/payment/DevTossCheckoutLauncher.tsx"),
      readAppFile("src/components/legal/LegalPageLayout.tsx"),
    ].join("\n");
    const blockedMarkers = [
      "어떠한 경우에도 환불 불가",
      "무조건 환불 불가",
      "전액 환불 불가",
      "회사는 책임지지 않습니다",
      "진단",
      "치료",
      "적중률",
      "100%",
      "보장",
      "반드시",
      "운명 확정",
    ];

    for (const marker of blockedMarkers) {
      expect(source).not.toContain(marker);
    }
  });

  it("policy pages avoid final legal wording", () => {
    const blockedMarkers = [
      "초안",
      "사전 안내용",
      "최종 약관이 아닙니다",
      "결제 기능 공개 전에",
      "추후 정리",
      "별도 안내로 정리됩니다",
      "어떠한 경우에도 환불 불가",
      "무조건 환불 불가",
      "회사는 책임지지 않습니다",
      "최종 확정",
      "법률 자문",
      "보장합니다",
    ];

    for (const source of policyPageSources) {
      for (const marker of blockedMarkers) {
        expect(source).not.toContain(marker);
      }
    }
  });

  it("policy pages do not include payment implementation markers", () => {
    const blockedMarkers = [
      "createPayment",
      "confirmPayment",
      "TossPayments",
      "Paddle",
      "fetch(",
      "process.env",
    ];

    for (const source of policyPageSources) {
      for (const marker of blockedMarkers) {
        expect(source).not.toContain(marker);
      }
    }
  });
});

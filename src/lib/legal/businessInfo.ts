export type GyeolBusinessInfo = {
  readonly serviceNameKo: string;
  readonly businessName: string;
  readonly representativeKo: string;
  readonly businessRegistrationNumber: string;
  readonly postalCode: string;
  readonly businessAddressKo: string;
  readonly officialContactEmail: string;
  readonly supportContactEmail: string;
  readonly domain: string;
  readonly mailOrderSalesRegistrationNumber: string;
  readonly customerServicePhone: string;
  readonly privacyOfficerName: string;
  readonly privacyOfficerEmail: string;
  readonly hostingProvider: string;
};

const SUPPORT_EMAIL = "support@gyeolreport.com";

export const GYEOL_BUSINESS_INFO = {
  serviceNameKo: "결리포트",
  businessName: "DVEM",
  representativeKo: "장덕민",
  businessRegistrationNumber: "184-27-02002",
  postalCode: "22009",
  businessAddressKo:
    "인천광역시 연수구 인천타워대로 185, 10층 1001호 V206",
  officialContactEmail: SUPPORT_EMAIL,
  supportContactEmail: SUPPORT_EMAIL,
  domain: "https://www.gyeolreport.com",
  mailOrderSalesRegistrationNumber: "2026-인천연수구-2118",
  customerServicePhone: "050-6664-8562",
  privacyOfficerName: "장덕민",
  privacyOfficerEmail: SUPPORT_EMAIL,
  hostingProvider: "Vercel Inc.",
} as const satisfies GyeolBusinessInfo;

/**
 * 공정거래위원회 사업자정보 공개페이지(전자상거래법 시행규칙 제7조② — 표시한 사업자 정보의 진위를 확인할 수 있게 초기 화면에 연결). MAIN-06 [6].
 * 주소 꼴은 ftc.go.kr의 사업자등록번호(숫자 10자리) 조회 주소.
 */
export const FTC_BUSINESS_INFO_URL = `https://www.ftc.go.kr/bizCommPop.do?wrkr_no=${GYEOL_BUSINESS_INFO.businessRegistrationNumber.replace(/-/g, "")}`;

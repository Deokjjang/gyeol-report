import { describe, expect, it } from "vitest";

import { CHECKOUT_POLICY_VERSIONS, META_OPTOUT_POLICY_EFFECTIVE_DATE, OPS_Q_POLICY_EFFECTIVE_DATE, POLICY_EFFECTIVE_DATE, POLICY_EFFECTIVE_DATES_KO, POLICY_HISTORY } from "../../../src/lib/legal/policyVersions";
import { termsPolicySections } from "../../../src/lib/legal/termsPolicy";
import { META_DEFAULT_FROM, adApplyKo } from "../../../src/lib/analytics/metaConsent";
import { privacyPolicySections } from "../../../src/lib/legal/privacyPolicy";
import {
  prePaymentRefundNoticeKo,
  refundPolicyHistoryLinesKo,
  refundPolicyRequiredNotices,
  refundPolicyStateRows,
  refundPolicyStates,
  refundPolicySupportRequestGuidanceKo,
} from "../../../src/lib/legal/refundPolicy";

describe("refund policy constants", () => {
  it("defines the state-based refund policy model", () => {
    expect(refundPolicyStates).toEqual([
      "before_payment",
      "paid_before_generation",
      "generation_started",
      "generated",
      "generation_failed",
      "duplicate_payment",
      "system_error",
      "wrong_input",
      "minor_cancellation",
      "company_fault",
      "ticket_report",
    ]);
    expect(refundPolicyStateRows.map((row) => row.statusKo)).toEqual([
      "결제 전",
      "결제 완료 후, 생성 시작 전",
      "생성 시작 후",
      "결과 생성 완료",
      "결과 미제공",
      "중복결제",
      "시스템 장애",
      "잘못된 입력값",
      "미성년자 법정 취소",
      "회사 귀책 오류",
      "이용권으로 만든 리포트",
    ]);
  });

  it("contains required refund and support notices", () => {
    expect(refundPolicyRequiredNotices).toContain(
      "리포트 생성 전에는 결제일로부터 7일 이내 취소 및 환불을 요청할 수 있습니다.",
    );
    expect(refundPolicyRequiredNotices).toContain(
      "리포트 생성이 시작되거나 결과가 제공된 이후에는 디지털 콘텐츠 특성상 단순 변심 환불(청약철회)은 되지 않습니다.",
    );
    expect(refundPolicyRequiredNotices).toContain(
      "결제 완료 후 30분 안에 리포트를 제공하지 못하면 요청하지 않아도 자동으로 전액 환불합니다. 중복결제, 시스템 오류, 회사 귀책 오류가 확인되는 경우 환불 또는 재제공을 진행합니다.",
    );
    expect(refundPolicyRequiredNotices).toContain(
      "환불이 확정된 경우 관련 법령에 따라 환급 절차를 진행합니다.",
    );
    expect(refundPolicyRequiredNotices).toContain(
      "미성년자가 법정대리인 동의 없이 결제한 경우 본인 또는 법정대리인이 계약 취소를 요청할 수 있습니다.",
    );
    expect(refundPolicyRequiredNotices).toContain(
      "이용권으로 만든 리포트는 환불하지 않으며, 30분 안에 제공하지 못하면 이용권을 자동으로 돌려드리고, 오류가 확인되면 다시 만들어 드리거나 이용권을 다시 드립니다.",
    );
    expect(refundPolicySupportRequestGuidanceKo).toBe(
      "환불 또는 재생성 요청 시 결제일시, 결제금액, 입력한 이름 또는 닉네임, 오류 내용을 함께 보내주세요. 이용권으로 만든 리포트는 리포트 주소를 함께 보내주세요.",
    );
    expect(prePaymentRefundNoticeKo).toBe(
      "리포트 생성 전에는 결제일로부터 7일 이내 환불 가능하며, 생성이 시작되면 디지털 콘텐츠 특성상 단순 변심 환불은 되지 않습니다. 30분 안에 만들지 못하면 요청하지 않아도 자동으로 전액 환불하고, 중복결제·시스템 오류는 환불 또는 재제공합니다. 이용권으로 만든 리포트는 환불 대신, 30분 안에 만들지 못하면 이용권을 자동으로 돌려드리고 오류가 있으면 다시 만들어 드리거나 이용권을 다시 드립니다.",
    );
    // W3 P2: 결과 미제공·시스템 장애는 요청하지 않아도 자동 전액 환불(재처리·재생성 안내 없음). 입력 오류 조항은 그대로.
    const handling = Object.fromEntries(refundPolicyStateRows.map(r => [r.id, r.handlingKo]));
    expect(handling.generation_failed).toBe("결제 완료 후 30분 안에 결과를 제공하지 못하면 요청하지 않아도 자동으로 전액 환불합니다.");
    expect(handling.system_error).toBe("시스템 장애가 있어도 결제 완료 후 30분 안에 결과를 제공하지 못하면 자동으로 전액 환불합니다. 따로 요청하지 않아도 됩니다.");
    expect(handling.company_fault).toContain("결제 완료 후 30분이 지나면 요청하지 않아도 자동으로 전액 환불합니다.");
    expect(handling.wrong_input).toBe("결제 전 확인 화면에서 수정할 수 있습니다. 생성 시작 후 입력 오류로 인한 단순 재생성 또는 환불은 제한될 수 있습니다.");
    expect(handling.ticket_report).toContain("이용권 사용 후 30분 안에 결과를 제공하지 못하면 요청하지 않아도 이용권을 자동으로 돌려드립니다.");
    expect(Object.values(handling).join("\n")).not.toMatch(/재처리|24시간|임시본/);
  });

  it("2026-12-03.1(「남이 본 나」 출시): 약관·방침 동의 버전을 올림(회원 재동의), 환불정책 2026-11-07.1 그대로, 13번 광고 측정 변경은 12월 10일 시행 그대로, 변경 이력은 최신이 먼저", () => {
    expect(CHECKOUT_POLICY_VERSIONS).toEqual({ terms: "2026-12-03.1", privacy: "2026-12-03.1", refund: "2026-11-07.1" });
    expect(POLICY_EFFECTIVE_DATE).toBe("2026-12-03");
    expect(OPS_Q_POLICY_EFFECTIVE_DATE).toBe("2026-11-07");
    // 결정 A 13번 시행일 = 2026-12-10(덕짱님 결정: 30일 공지 뒤, 코드 동작 시각 META_DEFAULT_FROM과 같은 날).
    expect(META_OPTOUT_POLICY_EFFECTIVE_DATE).toBe("2026-12-10"); expect(META_DEFAULT_FROM!.slice(0, 10)).toBe(META_OPTOUT_POLICY_EFFECTIVE_DATE);
    const optOut = "2026년 12월 10일";
    expect(POLICY_EFFECTIVE_DATES_KO).toEqual({ terms: "2026년 12월 3일", privacy: "2026년 12월 3일", refund: "2026년 11월 7일" });
    // 약관: 2026-12-03.1(현재) → AM 문서 개정 → 결제 증정 이용권 기한 정정 → F 문서 개정 → 2026-11-06.1 → 2026-11-05.1.
    expect(POLICY_HISTORY.terms[0]).toMatch(/^2026년 12월 3일 시행\(현재, 문서 버전 2026-12-03\.1 — 회원은 다음에 서비스를 열 때 다시 동의합니다\): 무료 서비스 「남이 본 나」 조항을 더함/);
    expect(POLICY_HISTORY.terms[0]).toContain("2026년 11월 30일에 끝난 결제 1건마다 이용권 1장 증정 이벤트의 기간 문구를 빼고");
    expect(POLICY_HISTORY.terms[1]).toMatch(/^2026년 12월 1일 개정\(문서 개정 — 동의 버전 2026-11-06\.1 그대로, 새 상품·새 혜택이라 다시 동의하지 않아도 됩니다\): 판매 상품에 대운 리포트/);
    expect(POLICY_HISTORY.terms[2]).toMatch(/^2026년 11월 \d{1,2}일 개정\(문서 개정 — 동의 버전 2026-11-06\.1 그대로, 이용자에게 유리한 변경이라 다시 동의하지 않아도 됩니다\): 결제 1건마다 증정하는 이용권의 기한을 「2026년 11월 30일 23:59:59까지」에서 「받은 날부터 30일」로 늘림/);
    expect(POLICY_HISTORY.terms[3]).toMatch(/^2026년 11월 \d{1,2}일 개정\(문서 개정 — 동의 버전 2026-11-06\.1 그대로, 이용자에게 유리한 변경이라 다시 동의하지 않아도 됩니다\): 이용권 조항에 「가입 이용권」/);
    expect(POLICY_HISTORY.terms[4]).toMatch(/^2026년 11월 6일 시행\(문서 버전 2026-11-06\.1\)/);
    expect(POLICY_HISTORY.terms[5]).toMatch(/^2026년 11월 6일 시행\(문서 버전 2026-11-05\.1\)/);
    expect(POLICY_HISTORY.terms.filter(line => line.includes("(현재,"))).toHaveLength(1);
    // R9 24.6: 마지막 장은 「오픈소스 고지」 — 시행일은 그 앞 장.
    expect(termsPolicySections.find(s => s.titleKo === "시행일")!.bodyKo[0]).toBe("시행일: 2026년 12월 3일");
    // 환불정책: 2026-11-07.1(현재) → 2026-11-06.1 → 2026-11-05.1.
    expect(POLICY_HISTORY.refund[0]).toMatch(/^2026년 11월 7일 시행\(현재, 문서 버전 2026-11-07\.1\)/);
    // 개인정보처리방침(합친 뒤): ads-01(2027-01-12 시행, 12-12부터 공지) → 2026-12-03.1(「남이 본 나」) → AM 문서 개정 → F 문서 개정 → 결정 A(12월 10일 시행) → 11월 7일 문서 개정(Telegram) → 2026-11-06.1 → 2026-11-05.1.
    // ads-01: 그 앞에 X 추가·무료 이벤트·광고 클릭 식별자(2027-01-12 시행, 2026-12-12부터 공지, 동의 버전 그대로) 한 줄 — 아래 번호가 하나씩 밀린다.
    // ads-01.1: 적용 대상(새 방침 게시 뒤 처음 이용하는 분은 게시일부터, 그 전부터 이용하던 분은 시행일부터)과 X 받는 자 두 회사.
    expect(POLICY_HISTORY.privacy[0].startsWith("2027년 1월 12일 시행(2026년 12월 12일부터 공지, 문서 개정 — 동의 버전 2026-11-06.1 그대로라 다시 동의하지 않아도 됩니다. 새 방침 게시 뒤 처음 이용하는 분에게는 게시일(2026년 12월 12일)부터, 그 전부터 이용하던 분(게시 전에 방문했거나 가입한 적이 있는 이용자)에게는 시행일부터 적용): 광고 성과 측정의 받는 자에 X Corp.(미국)·X Asia Pacific Internet Pte. Ltd.(싱가포르)를 더함")).toBe(true);
    expect(POLICY_HISTORY.privacy[1]).toMatch(/^2026년 12월 3일 시행\(문서 버전 2026-12-03\.1 — 회원은 다음에 서비스를 열 때 다시 동의합니다\): 「남이 본 나」에서 처리하는 정보를 더함/);
    expect(POLICY_HISTORY.privacy[2]).toMatch(/^2026년 12월 1일 개정\(문서 개정 — 동의 버전 2026-11-06\.1 그대로\): 리포트 입력 항목에 세운 리포트의/);
    expect(POLICY_HISTORY.privacy[3]).toMatch(/^2026년 11월 \d{1,2}일 개정\(문서 개정 — 동의 버전 2026-11-06\.1 그대로\): 가입 이용권 중복 지급을 막는 기록/);
    expect(POLICY_HISTORY.privacy[4].startsWith(`${optOut} 시행(2026년 11월 9일부터 공지, 문서 개정 — 동의 버전 2026-11-06.1 그대로라 다시 동의하지 않아도 됩니다)`)).toBe(true);
    expect(POLICY_HISTORY.privacy[4]).toContain("「광고 설정」에서 거부할 수 있음");
    expect(POLICY_HISTORY.privacy[5]).toMatch(/^2026년 11월 7일 시행\(문서 개정 — 동의 버전 2026-11-06\.1 그대로\)/);
    expect(POLICY_HISTORY.privacy[5]).toContain("Telegram Messenger Inc.");
    expect(POLICY_HISTORY.privacy.join("\n")).not.toContain("2026-11-07.1");
    for (const [kind, from] of [["privacy", 6], ["refund", 1]] as const) {
      const lines = POLICY_HISTORY[kind];
      expect(lines[from]).toMatch(/^2026년 11월 6일 시행\(문서 버전 2026-11-06\.1\)/);
      expect(lines[from + 1]).toMatch(/^2026년 11월 6일 시행\(문서 버전 2026-11-05\.1\)/);
      // 처리방침은 시행일 앞뒤에 모두 맞게 「현재」를 붙이지 않는다(13번 변경이 12월 10일 시행 — 시각에 따라 틀려짐).
      expect(lines.filter(line => line.includes("(현재,"))).toHaveLength(kind === "privacy" ? 0 : 1);
    }
    expect(POLICY_HISTORY.refund[0]).toContain("맨 위에 요약 세 줄");
    const privacyEnd = privacyPolicySections.at(-1)!.blocks[0];
    // ads-01: 변경 이력 첫 줄이 X 추가(2027년 1월 12일)가 되어 「첫 줄」 대신 두 시행일을 적는다. R6 20.2: 다시 동의 버전 → 동의한 때부터 적용.
    expect(privacyEnd.kind === "p" && privacyEnd.text).toBe(`이 방침은 2026년 12월 3일부터 시행합니다. 다만 13번 광고 성과 측정의 변경은 아래 변경 이력에 적은 날(${optOut}, 2027년 1월 12일)부터 시행합니다. 2027년 1월 12일 변경은 ${adApplyKo} 내용이 바뀌면 시행 7일 전(이용자에게 불리한 변경은 30일 전)부터 서비스 화면에 알립니다. 다시 동의를 받는 변경은 이용자가 동의한 때부터 적용합니다.`);
    // 시행일 문장이 가리키는 변경 이력 줄이 실제로 있다.
    expect(POLICY_HISTORY.privacy.filter(line => line.startsWith(`${optOut} 시행(`))).toHaveLength(1);
    expect(POLICY_HISTORY.privacy.filter(line => line.startsWith("2027년 1월 12일 시행("))).toHaveLength(1);
    expect(refundPolicyHistoryLinesKo[0]).toBe("시행일: 2026년 11월 7일");
    expect(refundPolicyHistoryLinesKo.slice(1)).toEqual(POLICY_HISTORY.refund.map(line => `변경 이력: ${line}`));
  });

  it("avoids unsafe absolute no-refund and risk copy", () => {
    const policyCopy = [
      ...refundPolicyStateRows.flatMap((row) => [
        row.statusKo,
        row.handlingKo,
      ]),
      ...refundPolicyRequiredNotices,
      refundPolicySupportRequestGuidanceKo,
      prePaymentRefundNoticeKo,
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
      expect(policyCopy).not.toContain(marker);
    }
  });
});

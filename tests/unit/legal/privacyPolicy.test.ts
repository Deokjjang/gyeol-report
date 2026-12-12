import { describe, expect, it } from "vitest";

import {
  policyText,
  prePaymentPrivacyNoticeKo,
  privacyPolicyCollectionItems,
  privacyPolicyCollectionRows,
  privacyPolicyCookieRows,
  privacyPolicyDestructionItems,
  privacyPolicyMinorNoticeKo,
  privacyPolicyNoResidentRegistrationNumberKo,
  privacyPolicyOverseasHead,
  privacyPolicyOverseasRows,
  privacyPolicyPaymentNoticeKo,
  privacyPolicyProcessorRows,
  privacyPolicyPurposeItems,
  privacyPolicyMirrorPhotoItems,
  privacyPolicyRetentionRows,
  privacyPolicySections,
  privacyPolicySensitiveInfoLimitKo,
  privacyPolicyUnder14Ko,
  privacyPolicyAdChangeKo,
  privacyPolicyAdMetaTransferKo,
} from "../../../src/lib/legal/privacyPolicy";
import { META_DEFAULT_FROM, metaChangeRows, metaOptInNotice, metaOptInTransferNotice, metaTrackingNotice, metaTransferNotice, adTrackingNotice, xTransferNotice } from "../../../src/lib/analytics/metaConsent";

const copy = policyText(privacyPolicySections).join("\n");

describe("privacy policy (v5 최종3)", () => {
  it("법정 필수 항목을 모두 갖춘다", () => {
    expect(privacyPolicySections.map(s => s.titleKo.replace(/^\d+\. /, ""))).toEqual([
      "개인정보의 처리 목적", "처리하는 개인정보 항목", "개인정보의 보유 기간", "개인정보의 파기 절차와 방법", "개인정보의 제3자 제공",
      "개인정보 처리 위탁", "개인정보의 국외 이전", "정보주체의 권리와 행사 방법", "만 14세 미만 아동과 미성년자",
      "자동 수집 장치(쿠키 등)의 설치·운영과 거부", "개인정보의 안전성 확보 조치", "개인정보 보호책임자", "행태정보와 광고 성과 측정(Meta · X)",
      "권익침해 구제 방법", "자동화된 결정", "「남이 본 나」에서 친구 답을 다루는 방식", "방침의 변경과 시행일",
    ]);
    // 번호는 1부터 차례로(「아래 13번」 같은 안내가 그대로 맞게 — 「남이 본 나」는 16번, 변경과 시행일은 17번).
    expect(privacyPolicySections.map(s => Number(s.titleKo.split(".")[0]))).toEqual(privacyPolicySections.map((_, i) => i + 1));
    expect(copy).toContain("개인정보 보호책임자: 장덕민(대표) · 이메일 support@gyeolreport.com · 전화 050-6664-8562");
    expect(copy).toContain("10일 안에 처리");
    for (const body of ["1833-6972", "118", "182"]) expect(copy).toContain(body);
    expect(copy).toMatch(/이 방침은 .+부터 시행합니다/);
  });

  it("수집 항목·목적: 이메일·로그인 식별자·현재 하는 일·연애 상태·궁합·선물·이용권·혜택 알림", () => {
    const items = privacyPolicyCollectionItems.join("\n");
    for (const item of ["이메일(필수 동의)", "로그인 식별자", "현재 하는 일", "연애 상태", "상대방의 이름", "선물을 보낸·받은 계정", "이용권 증정·사용·만료 기록", "혜택 알림 동의 여부"]) expect(items).toContain(item);
    expect(privacyPolicyCollectionRows.map(([source]) => source)).toContain("궁합 리포트 입력");
    for (const purpose of ["이용권 관리", "서비스 공지와 긴급 안내", "같은 사람의 이전 리포트 참조", "혜택 알림 보내기(새 책·이벤트·할인 소식, 따로 동의한 회원만)"]) expect(privacyPolicyPurposeItems.join("\n")).toContain(purpose);
  });

  it("보유 기간: 법정 기간과 리포트 버전별 열람", () => {
    const rows = Object.fromEntries(privacyPolicyRetentionRows.map(([k, v]) => [k, v]));
    expect(rows["계약 또는 청약철회 등에 관한 기록"]).toMatch(/^5년/);
    expect(rows["대금 결제 및 재화 등의 공급에 관한 기록"]).toMatch(/^5년/);
    expect(rows["소비자의 불만 또는 분쟁 처리에 관한 기록(문의·환불·재생성 요청)"]).toMatch(/^3년/);
    expect(rows["로그인 기록"]).toBe("3개월(통신비밀보호법)");
    expect(rows["리포트와 리포트 입력정보 — v5부터 발행한 리포트"]).toBe("회원 탈퇴, 삭제 요청, 서비스 종료 시까지");
    expect(rows["리포트와 리포트 입력정보 — v5 이전에 발행한 리포트"]).toBe("처음 발행일로부터 90일");
    expect(rows["회원 정보(로그인 식별자, 이름, 이메일, 휴대폰 번호, 카카오톡 채널 추가 상태, 혜택 알림 동의 여부)"]).toMatch(/^회원 탈퇴 시까지/);
  });

  it("P 추가(2026-11-06): 비회원 결제 항목·구매 연결 쿠키 없음, v5 이전 리포트 만료 뒤 법정 최소 기록 5년, 결제수단 토스페이·카카오페이", () => {
    expect(copy).not.toContain("비회원");
    expect(privacyPolicyCollectionRows.map(([source]) => source)).toContain("결제");
    expect(privacyPolicyCookieRows.map(([kind]) => kind)).not.toContain("비회원 구매 연결");
    const destruction = privacyPolicyDestructionItems.join("\n");
    expect(destruction).toContain("v5 이전 리포트는 열람 기간(90일)이 끝나면 원고와 입력정보(주문할 때 적은 이름 또는 닉네임, 생년월일, 출생시간 등)를 자동으로 지웁니다.");
    expect(destruction).toContain("주문번호·상품·결제 금액·결제 일시·처리 상태만 남겨 5년 동안 따로 보관하며, 이 기록은 서비스 화면에 보이지 않습니다.");
    expect(privacyPolicyPaymentNoticeKo).toContain("토스페이먼츠의 결제창에서 토스페이(주식회사 비바리퍼블리카) 또는 카카오페이(주식회사 카카오페이)로 합니다.");
    expect(privacyPolicyPaymentNoticeKo).toContain("회사는 결제수단 상세 정보를 저장하지 않습니다.");
    expect(privacyPolicyPaymentNoticeKo).not.toContain("카드번호");
    expect(copy).toContain("로그인하지 않고 예전에 산 리포트 포함");
  });

  // W3 P2(30분 결론, 덕짱님 결정 2026-11-14): 대체 작가(OpenAI 임시본)가 없어져 위탁·국외 이전에서 뺐다. 30분 안에 못 만들면 자동 전액 환불·이용권 반환.
  it("외부 서비스는 실제 쓰는 것만(대체 작가 OpenAI 없음), 국외 이전은 업체별 6칸", () => {
    // 운영 Q(2026-11-07 개정): 운영자 주문 알림 봇 Telegram이 위탁·국외 이전 끝에 한 줄씩.
    // MAIN-06 [6]: 「남이 본 나」 공유 카드 사진 검사(모더레이션)로 OpenAI가 다시 들어온다 — 리포트 작성(대체 작가)이 아니라 사진 검사만.
    expect(privacyPolicyProcessorRows.map(([name]) => name)).toEqual(["토스페이먼츠(주)", "Supabase", "Anthropic", "Vercel Inc.", "OpenAI", "Telegram Messenger Inc."]);
    expect(privacyPolicyOverseasHead).toEqual(["이전받는 자 · 국가 · 연락처", "이전 항목", "이전 시기와 방법", "이용 목적", "보유·이용 기간", "거부 방법과 효과"]);
    expect(privacyPolicyOverseasRows.map(r => r[0].split(" · ")[0])).toEqual(["Anthropic, PBC", "Supabase Pte. Ltd.", "Vercel Inc.", "OpenAI, LLC", "Telegram Messenger Inc."]);
    for (const row of privacyPolicyOverseasRows) { expect(row).toHaveLength(6); for (const cell of row) expect(cell.length).toBeGreaterThan(5); }
    expect(privacyPolicyOverseasRows[1][0]).toContain("대한민국 서울");
    // 지난 판 변경 이력(기록으로 남긴 줄)을 빼면 임시 리포트는 본문 어디에도 없고, OpenAI 행은 사진 검사만 한다(리포트 입력정보를 보내지 않음).
    expect([...privacyPolicyProcessorRows.flat(), ...privacyPolicyOverseasRows.flat()].join("\n")).not.toMatch(/임시/);
    const openai = privacyPolicyOverseasRows.find(r => r[0].startsWith("OpenAI, LLC · 미국 · "))!;
    expect(openai[1]).toBe("「남이 본 나」 공유 카드에 고른 사진(긴 변 1600px로 줄인 JPEG)");
    // MAIN-06.1 [6]: 사진이 쓰이는 곳 = 카드 · 카카오톡 · 친구 첫 화면 셋만 — 목적 줄에 셋, 사진 절 · 목적 · 항목에 기록 링크 · 기록 화면 없음.
    expect(privacyPolicyPurposeItems.join("\n")).toContain("공유 카드에 고른 사진(선택)을 카드·카카오톡·친구 첫 화면에 보여 주고 올릴 때 검사하기");
    expect([...privacyPolicyPurposeItems, ...privacyPolicyCollectionRows.flat(), ...privacyPolicyMirrorPhotoItems].filter(line => line.includes("사진") && /기록 (링크|화면)/.test(line))).toEqual([]);
    for (const absent of ["생년월일", "리포트", "이름"]) expect(openai[1]).not.toContain(absent);
    expect(copy.split("\n").filter(line => !line.includes("문서 버전 2026-11-05.1")).join("\n")).not.toMatch(/임시 리포트|임시본/);
    // OpenAI가 나오는 줄은 지난 판 변경 이력과 사진 검사(위탁·국외 이전·사진 항목)뿐이다.
    const openaiCells = new Set<string>([...openai, ...privacyPolicyProcessorRows.find(([name]) => name === "OpenAI")!]);
    expect(copy.split("\n").filter(line => line.includes("OpenAI") && !line.includes("문서 버전 2026-11-05.1") && !openaiCells.has(line)).filter(line => !line.includes("사진"))).toEqual([]);
    // Meta 문구·버전은 승인 항목이라 그대로 싣는다.
    expect(copy).toContain(metaTrackingNotice);
    expect(copy).toContain(metaTransferNotice);
  });

  it("시행일(덕짱님 결정 2026-11-09): 13번은 「12월 9일까지(지금 문구 그대로)」와 「12월 10일부터」 두 판 + 변경 안내 표(시행일·바뀌는 점·보내는 항목·목적·받는 자·거부 방법), 그리는 시각과 무관", () => {
    expect(META_DEFAULT_FROM).toBe("2026-12-10T00:00:00+09:00");
    const s13 = privacyPolicySections.find(s => s.titleKo.startsWith("13. "))!;
    const texts = s13.blocks.map(b => b.kind === "p" ? b.text : b.kind === "table" ? b.table.captionKo : "");
    expect(texts[0]).toMatch(/^광고 성과 측정 방식이 2026년 12월 10일 0시\(한국 시간\)부터 바뀝니다\. 2026년 12월 9일까지는 아래 「2026년 12월 9일까지」대로 동의한 경우에만 보내고, 2026년 12월 10일부터는 「2026년 12월 10일부터」대로 거부하지 않으면 기본으로 보냅니다\. 2026년 11월 9일부터 서비스 화면/);
    expect(texts.slice(1)).toEqual(["광고 성과 측정 변경 안내(2026년 12월 10일 시행)", `[2026년 12월 9일까지] ${metaOptInNotice}`, `[2026년 12월 9일까지 · Meta 제공·국외 이전] ${metaOptInTransferNotice}`,
      `[2026년 12월 10일부터] ${metaTrackingNotice}`, "2026년 12월 10일부터 광고 성과 측정으로 보내는 행태정보", `[2026년 12월 10일부터 · Meta 제공·국외 이전] ${metaTransferNotice}`,
      // ads-01: 12월 10일 판 뒤에 X 추가(2027년 1월 12일 시행) 판을 같은 꼴로 잇는다 — 위 여섯 블록은 그대로.
      privacyPolicyAdChangeKo, "광고 성과 측정 변경 안내(2027년 1월 12일 시행)", `[2027년 1월 12일부터] ${adTrackingNotice}`, "2027년 1월 12일부터 광고 성과 측정으로 보내는 행태정보",
      `[2027년 1월 12일부터 · Meta 제공·국외 이전] ${privacyPolicyAdMetaTransferKo}`, `[2027년 1월 12일부터 · X 제공·국외 이전] ${xTransferNotice}`]);
    expect(metaChangeRows.map(([k]) => k)).toEqual(["시행일", "바뀌는 점", "보내는 항목", "목적", "받는 자", "거부 방법"]);
    expect(metaChangeRows[0][1]).toBe("2026년 12월 10일(목) 0시(한국 시간)부터. 2026년 11월 9일부터 미리 알립니다.");
    expect(metaChangeRows[5][1]).toContain("지금 거부해 두면 12월 10일(목) 뒤에도 보내지 않습니다.");
    // 「12월 9일까지」 문구는 지금 운영 문구 그대로(v5/main dc5dc158) — 동의한 경우에만.
    expect(metaOptInNotice.startsWith("광고 성과 측정은 선택 사항입니다. 허용하면 ")).toBe(true);
    expect(metaOptInTransferNotice).toContain("위 측정 항목은 동의 후 이벤트 발생 시");
    // 정적으로 만든 화면이 시행일 앞뒤에 틀리지 않게: 「(현재」「예정」「지금은」처럼 시각에 따라 틀려지는 말을 13·16번에 쓰지 않는다(「현재 하는 일」 같은 항목 이름은 괜찮음).
    const end = privacyPolicySections.find(s => s.titleKo.endsWith("방침의 변경과 시행일"))!;
    for (const block of [...s13.blocks, ...end.blocks]) expect(JSON.stringify(block)).not.toMatch(/\(현재|확정 전|시행 예정|변경 예정|지금은/);
  });

  // 「남이 본 나」 출시 R5(REDESIGN-01 16.1, REDESIGN-03 5장): 실제 저장 항목(mirror_core.sql)과 표시 규칙(report.ts)만 적는다.
  it("2026-12-03.1: 「남이 본 나」 — 수집 항목(회원·친구·기기), 보유 기간, 쿠키, 3명·반영 규칙, 답 받기, 친구가 지우는 방법, 탈퇴 때 지움·익명으로 남음", () => {
    const sources = privacyPolicyCollectionRows.map(([source]) => source);
    for (const source of ["「남이 본 나」 가입·프로필", "「남이 본 나」 내 답", "「남이 본 나」 친구 답(공개 링크로 답한 사람)", "「남이 본 나」 기기·남용 방지"]) expect(sources).toContain(source);
    const items = privacyPolicyCollectionItems.join("\n");
    for (const item of ["MBTI(선택)", "만 14세 이상 확인 일시", "테스트 질문의 답과 답한 시각", "다시 하기 이력(이전 답 포함)", "단어 3개", "친밀도(아는 사이·친구·가까운 사이 중 하나)", "브라우저 식별값(되돌릴 수 없게 바꾼 값)", "IP 주소 원래 값은 저장하지 않음"]) expect(items).toContain(item);
    const rows = Object.fromEntries(privacyPolicyRetentionRows.map(([k, v]) => [k, v]));
    expect(rows["「남이 본 나」 요청 수를 세는 값"]).toMatch(/^하루가 지나면 지움/);
    expect(rows["「남이 본 나」 탈퇴한 회원의 아이디(글자만, 계정과 연결 없음)"]).toMatch(/^계속 보관/);
    expect(privacyPolicyCookieRows.find(([kind]) => kind === "「남이 본 나」 브라우저 식별값")?.[2]).toBe("400일");
    const s16 = privacyPolicySections.find(s => s.titleKo.startsWith("16. "))!;
    expect(s16.titleKo).toBe("16. 「남이 본 나」에서 친구 답을 다루는 방식");
    const s16Text = policyText([s16]).join("\n");
    for (const marker of [
      "친구는 로그인하지 않고 답하며, 회사는 친구의 이름이나 연락처를 받지 않습니다.",
      "회원에게 친구의 이름, 답한 시각, 친구 한 사람이 어떤 질문에 어떻게 답했는지는 보이지 않습니다.",
      "3명 규칙: 질문별로 친구들이 어떻게 답했는지(분포)는 그 질문에 친구 3명 이상이 답했을 때만 보입니다.",
      "반영 규칙: 새 친구 답은 마지막으로 결과에 반영한 뒤 서로 다른 친구 2명 이상의 새 답이 모였을 때 한꺼번에 반영합니다.",
      "다만 지금까지 답한 친구가 1명뿐이면 그 답을 바로 반영합니다.",
      "고르지 않아도 끝낸 답은 셉니다.",
      "「답 받기」를 끌 수 있습니다. 끄면 그때부터 링크로 새 답을 받지 않고",
      "「다시 하기」가 보입니다. 누르면 그 회원에게 남긴 답과 단어를 지우고",
      "탈퇴한 회원이 다른 회원의 링크에 친구로 남긴 답은 그 회원의 결과에 익명으로 남습니다.",
      "누구도 다시 쓰지 못하게 합니다.",
    ]) expect(s16Text).toContain(marker);
    expect(copy).toContain("「남이 본 나」는 가입 첫 화면에서 만 14세 이상임을 확인하고, 확인한 일시를 기록합니다.");
  });

  // REDESIGN-01 20.6(R6): 문장을 실제 동작대로 — 「잘 모르겠어요」 없음(21.2 d) · 반영 사본 · 다시 하기가 보이는 때 · 친구별 싱크로율 · 로컬 저장소 · 이 화면의 광고 설정.
  it("R6 20.6: 「남이 본 나」 문장이 실제 동작과 같다", () => {
    const all = [...privacyPolicyCollectionRows.flat(), ...privacyPolicyRetentionRows.flat(), ...privacyPolicyCookieRows.flat(), ...policyText(privacyPolicySections)].join("\n");
    expect(all).not.toContain("잘 모르겠어요");
    expect(all).toContain("질문 답(네 칸 중 하나)과 답한 시각");
    const rows = Object.fromEntries(privacyPolicyRetentionRows.map(([k, v]) => [k, v]));
    expect(rows["「남이 본 나」 친구로 남긴 답(친밀도·단어·브라우저 식별값 포함)"]).toContain("회원의 결과 기록에 함께 남은 사본은 답을 받은 회원이 탈퇴할 때 지움");
    expect(privacyPolicyCookieRows.find(([kind]) => kind === "브라우저 저장소(로컬)")?.[1]).toContain("(한 묶음을 다 답해 보내거나 「다시 하기」를 누르면 지움), 처음 공유했을 때의 친구 수 기억");
    const s16Text = policyText([privacyPolicySections.find(s => s.titleKo.startsWith("16. "))!]).join("\n");
    for (const marker of [
      "(한 묶음의 답이 문항당 평균 0.5초보다 빨리 들어온 경우 — 20개 묶음은 10초, 25개 묶음은 12.5초 안)", // MAIN-03 9
      "설정 화면(가입한 경우) 맨 아래 또는 개인정보처리방침 맨 위 「광고 설정」을 이용해 주세요.", // R7 22.8-5 설정 푸터 + MAIN-06 [6] 방침 맨 위 칸.
      "같은 브라우저에서 답하다가 중간에 나간 뒤 다시 열면 「다시 하기」가 보입니다.",
      "한 묶음을 다 보낸 뒤 다시 열었을 때는 화면에 「다시 하기」가 없습니다.",
      "친구 답은 한 묶음을 끝까지 답한 단위로 셉니다.",
      "한 묶음을 다 답하기 전의 답은 그 브라우저 안에만 임시로 두고", // MAIN-06.1 [3]: 묶음 크기 숫자를 뺐다
    ]) expect(s16Text).toContain(marker);
    expect(s16Text).not.toContain("쿠키를 지우기 전에 「다시 하기」로 지워 주세요");
  });

  // REDESIGN-01 23.1(R8): 기록 링크 — 2번 항목 · 공개 링크 항목 · 보유 · 탈퇴(방침 버전은 배포 때 올린다).
  it("R8 23.1: 기록 링크 — 링크를 가진 사람은 기록을 봄 · 친구 3명 전에는 친구 부분 숨김 · 탈퇴하면 지움", () => {
    const rows = Object.fromEntries(privacyPolicyCollectionRows.map(([k, v]) => [k, v]));
    // R9 24.7: 기록을 처음 열 때 미리 만든다(23.1 「처음 누를 때」를 바꿈) — 남에게 가는 것은 여전히 회원이 보낼 때뿐.
    expect(rows["「남이 본 나」 내 답"]).toContain("기록 링크 값(회원이 기록을 처음 열 때 무작위로 만든 값)");
    expect(privacyPolicyRetentionRows.some(([k, v]) => k.includes("기록 링크") && v.startsWith("회원 탈퇴 시까지"))).toBe(true);
    const s16Text = policyText([privacyPolicySections.find(s => s.titleKo.startsWith("16. "))!]).join("\n");
    for (const marker of [
      "회원이 기록 화면을 처음 열 때(공유 창을 기다림 없이 열 수 있게 미리) 회사가 추측할 수 없는 주소를 하나 만들고",
      "이 주소는 회원이 기록 화면 오른쪽 위 공유 단추로 보낼 때만 다른 사람에게 갑니다.",
      "회원이 보낸 이 링크를 가진 사람은 누구나 로그인 없이 회원의 기록(결과지)을 볼 수 있습니다.",
      "결과에 반영된 친구가 3명이 되기 전에는 친구 답에서 나온 부분(싱크로율, 친구들이 본 대표 결, 나와 친구 비교, 친구들만 고른 단어)을 숨깁니다.",
      "따로 끄는 스위치는 없고 회원이 탈퇴하면 지웁니다.",
      "기록 링크, 공유 카드 설정과 사진, 내 링크로 받은 친구 답, 로그인한 기기 기록을 바로 지우고 공개 링크와 기록 링크를 닫습니다.", // MAIN-06 [3] 탈퇴하면 사진도 지움
    ]) expect(s16Text).toContain(marker);
  });

  // REDESIGN-01 24.3(R9): 로그인 전 답 — 무엇을(2번) · 얼마나 · 언제 지우는지(3번) · 쿠키/저장소(10번) · 흐름(16번). 방침 버전은 배포 때 올린다.
  it("R9 24.3: 로그인 전 답 — 항목 · 7일 · 매일 정리 · 로그인하면 옮기고 지움 · 다시 하기 · 넘김 · 로그인 전엔 공유 없음", () => {
    expect(privacyPolicyPurposeItems.join("\n")).toContain("로그인 전 답 임시 보관과 로그인 뒤 계정에 붙이기");
    const items = Object.fromEntries(privacyPolicyCollectionRows.map(([k, v]) => [k, v]));
    expect(items["「남이 본 나」 로그인 전 답"]).toBe("로그인하기 전에 답한 테스트 질문의 답과 답한 시각, 나를 나타내는 단어 3개, 질문 순서 값·화면 표시용 값(무작위로 만든 값), 처음·마지막으로 답한 시각, 그 브라우저의 식별값(되돌릴 수 없게 바꾼 값). 이름·연락처·계정 정보는 받지 않음");
    const keep = Object.fromEntries(privacyPolicyRetentionRows.map(([k, v]) => [k, v]));
    expect(keep["「남이 본 나」 로그인 전 답"]).toMatch(/^마지막으로 답한 때부터 7일\. 7일 안에 로그인하면 그 계정의 내 답으로 옮기고\(이미 측정을 끝낸 계정은 새 「다시 하기」로\) 로그인 전 기록은 바로 지움\. 로그인하지 않으면 7일이 지난 뒤로는 쓰지 않고 매일 한 번 정리할 때 지움/);
    expect(privacyPolicyCookieRows.find(([kind]) => kind === "「남이 본 나」 브라우저 식별값")?.[1]).toContain("로그인 전 답을 그 브라우저에 묶어 두기");
    expect(privacyPolicyCookieRows.find(([kind]) => kind === "브라우저 저장소(로컬)")?.[1]).toContain("「로그인하기」를 누른 시각(로그인 뒤 로그인 전 답을 이 계정에 붙일지 확인하는 데 1시간 안에만 쓰고, 붙이면 지움)");
    // MAIN-02: 은하 · 하늘 화면을 뺐다 — 하늘 그림 새로 고침 표시 · 은하 모양 값 · 친구 은하 누르기는 방침에서도 빠진다(저장 칸은 표시용 · 순서 값으로 그대로).
    const legacy = [privacyPolicyPurposeItems.join("\n"), ...privacyPolicyCollectionRows.flat(), ...privacyPolicyCookieRows.flat(), ...policyText(privacyPolicySections)].join("\n");
    for (const gone of ["은하", "하늘 그림", "하늘 화면", "질문 85개", "질문 17개", "답 17개", "8초", "성향마다 1개", "한 번의 질문"]) expect(legacy).not.toContain(gone); // MAIN-03 8 · 9: 묶음 · 묶음별 무효
    for (const gone of ["질문 60개", "질문 25개", "질문 15개", "질문 20개"]) expect(legacy).not.toContain(gone); // MAIN-06.1 [3]: 옛 숫자(MEASURE-01 테스트 넷 전)
    const s16 = privacyPolicySections.find(s => s.titleKo.startsWith("16. "))!;
    const s16Text = policyText([s16]).join("\n");
    for (const marker of [
      "로그인 전 답",
      "이때 답은 그 브라우저의 식별값(아래, 되돌릴 수 없게 바꾼 값)에 묶어 서버에 임시로 두며, 이름·연락처·계정 정보는 받지 않습니다.",
      "마지막으로 답한 때부터 7일 안에 로그인하지 않으면 그 답은 더 쓰지 않고, 매일 한 번 정리할 때 지웁니다(길어도 하루 안).",
      "이미 측정을 끝낸 계정이면 새 「다시 하기」로 붙이고, 이전 기록은 그대로 남습니다.",
      "기본 브라우저로 넘어가면, 로그인 전 답도 넘어간 브라우저로 옮깁니다.",
      "로그인하기 전에는 공유, 친구 답 받기, 기록 링크를 쓸 수 없습니다.",
    ]) expect(s16Text).toContain(marker);
    // 로그인 전 답 문단이 16번 소개 바로 뒤(친구 답 앞)에 온다.
    expect(s16.blocks.findIndex(b => b.kind === "p" && b.text === "로그인 전 답")).toBe(1);
  });

  it("운영 Q(2026-11-07 개정): Telegram 행 — 목적·항목·보유·이전받는 자·국가·이전 방법(공식 문서 telegram.org/privacy·faq만)", () => {
    expect(privacyPolicyProcessorRows.at(-1)).toEqual(["Telegram Messenger Inc.", "운영자 주문 알림·문의 처리", "국외(아래 7번)"]);
    const [who, items, how, purpose, keep] = privacyPolicyOverseasRows.at(-1)!;
    expect(who).toMatch(/^Telegram Messenger Inc\. · 아랍에미리트\(두바이, 개발팀 소재\) 및 여러 나라의 데이터센터 · /);
    expect(items).toBe("주문코드, 상품, 금액, 결제 시각, 결제수단, 기기 정보");
    expect(how).toBe("알림이 생길 때 텔레그램 봇 API(HTTPS)로 전송");
    expect(purpose).toBe("운영자 주문 알림·문의 처리");
    expect(keep).toBe("처리 후 메시지 정리");
    // 리포트 입력정보(생년월일 등)·이름·연락처는 보내지 않는다(항목에 없음).
    for (const absent of ["생년월일", "이름", "이메일", "휴대폰"]) expect(items).not.toContain(absent);
  });

  it("「현재 버전에서」 같은 임시 문구가 없고, 나이·민감정보 안내는 그대로", () => {
    expect(copy).not.toContain("현재 버전에서");
    expect(privacyPolicyUnder14Ko).toBe("만 14세 미만은 서비스를 이용할 수 없습니다.");
    expect(privacyPolicyMinorNoticeKo).toContain("만 19세 미만 미성년자는 결제 시 법정대리인 동의가 필요하며");
    expect(privacyPolicySensitiveInfoLimitKo).toContain("건강정보, 질병정보, 정신질환 정보");
    expect(privacyPolicyNoResidentRegistrationNumberKo).toBe("회사는 주민등록번호를 수집하지 않습니다.");
    expect(prePaymentPrivacyNoticeKo).toBe("리포트 생성을 위해 이름 또는 닉네임, 생년월일, 출생시간, 성별, MBTI가 처리됩니다.");
  });

  it("does not use unsafe product claim wording", () => {
    for (const marker of ["적중률", "100% 맞춤", "보장", "반드시 성공", "운명 확정", "정신질환 분석", "우울증 분석", "불안장애 분석", "투자 추천"]) expect(copy).not.toContain(marker);
  });
});

// MAT-3.1 8: paid:trial 출력 거르개 — 비밀번호 값 줄만 가리고, 완료 · 상태 줄(「6/6」 등)은 남긴다.
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { maskTrialLine, pipeTrialOutput, MASK } from "../../../../tools/paid/trial-output-filter";

const PW = "Zx9_k-2QmP4a7bLc";
/** paid-trial.ts가 내는 줄 꼴(주소 · 비밀번호는 가짜 값). */
const OUT = [
  "1/6 가드: 로컬 Supabase · Vercel 아님",
  "2/6 빌드: .next 있음",
  "3/6 터널: 준비됨",
  "4/6 서버: 3470",
  "5/6 도구: 3472 (진단 기록)",
  "6/6 프록시: 비밀번호 없이 401 · 401 · 401 (모두 401이어야 함) · 비밀번호로 200",
  "중단: 비밀번호 확인이 기대와 달라요.",
  "",
  "────────────────────────────────────────",
  " 주소      https://example.invalid/dev/book-v2?diag=1",
  " 아이디    gyeol",
  ` 비밀번호  ${PW}   (모든 경로 — 이 창에만 보여요. 다시 켜면 새 주소 · 새 비밀번호)`,
  " 진단 기록  .cache/paid/v2/diag/<UTC 날짜>.jsonl (10초마다 한 줄)",
  " 끄기: 이 창에서 Ctrl+C (맥이 잠자기에 들어가면 연결이 끊겨요)",
];

describe("paid:trial 출력 거르개", () => {
  it("비밀번호 값 줄만 가린다 — 설명 꼬리는 남는다", () => {
    expect(maskTrialLine(` 비밀번호  ${PW}   (모든 경로 — 이 창에만 보여요.)`)).toBe(` 비밀번호  ${MASK}   (모든 경로 — 이 창에만 보여요.)`);
  });
  it("상태 줄(1/6 ~ 6/6) · 중단 줄 · 주소 · 아이디 · 진단 기록 · 끄기 줄은 그대로", () => {
    for (const l of OUT.filter(l => !l.includes(PW))) expect(maskTrialLine(l), l).toBe(l);
  });
  it("흐름: 줄 수 · 차례가 같고 비밀번호 값은 0, 6/6 줄은 남는다", async () => {
    const input = new PassThrough(), output = new PassThrough();
    let got = "";
    output.on("data", c => { got += String(c); });
    const done = pipeTrialOutput(input, output);
    // 덩어리 경계가 줄 가운데여도 줄 단위로 거른다.
    const all = `${OUT.join("\n")}\n`, cut = all.indexOf(PW) + 4;
    input.write(all.slice(0, cut)); input.end(all.slice(cut));
    await done;
    const lines = got.split("\n").slice(0, -1);
    expect(lines.length).toBe(OUT.length);
    expect(got).not.toContain(PW);
    expect(lines.filter(l => /^\d\/6 /.test(l))).toEqual(OUT.filter(l => /^\d\/6 /.test(l)));
    expect(lines.filter((l, i) => l !== OUT[i])).toEqual([OUT.find(l => l.includes(PW))!.replace(PW, MASK)]);
  });
});

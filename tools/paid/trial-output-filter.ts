/**
 * paid:trial 출력 거르개(MAT-3.1 8) — 표준 입력 → 표준 출력, 줄 단위. 비밀번호 값 줄만 「(가림)」으로 바꾸고 나머지는 그대로 둔다:
 * 1/6 ~ 6/6 상태 줄(「6/6 프록시: 비밀번호 없이 … · 비밀번호로 200」 포함) · 중단 줄 · 주소 · 아이디 · 진단 기록 · 끄기 줄.
 * scripts/dev는 지킬 트리(해시 고정)라 고치지 않고 파이프로 붙인다(도구 기록 · 세션 기록에 비밀번호가 남지 않게):
 *   pnpm paid:trial 2>&1 | NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/trial-output-filter.ts
 * 폰 시험용 비밀번호는 덕짱님 터미널에서 거르개 없이 켠 창에만 보인다.
 */
import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";

/** 「 비밀번호  <값>   (설명)」 꼴 — 낱말 뒤 빈칸 둘 이상 + 값. 상태 줄(「6/6 프록시: 비밀번호 없이」) · 「중단: 비밀번호 확인이」는 걸리지 않는다. */
export const PASSWORD_LINE = /^(\s*비밀번호\s{2,})\S+(.*)$/;
export const MASK = "(가림)";

export function maskTrialLine(line: string): string {
  const m = PASSWORD_LINE.exec(line);
  return m ? `${m[1]}${MASK}${m[2]}` : line;
}

/** 입력 흐름을 줄마다 걸러 출력 흐름에 쓴다. 입력이 끝나면 끝난다. */
export function pipeTrialOutput(input: Readable, output: Writable): Promise<void> {
  const rl = createInterface({ input, crlfDelay: Infinity });
  rl.on("line", line => { output.write(`${maskTrialLine(line)}\n`); });
  return new Promise(resolve => rl.on("close", () => resolve()));
}

if (process.argv[1]?.endsWith("trial-output-filter.ts")) void pipeTrialOutput(process.stdin, process.stdout);

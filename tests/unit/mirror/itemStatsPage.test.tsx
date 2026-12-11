// 「남이 본 나」 문항 통계(/admin/mirror-items): 공개 관문이 닫혀 있으면 404(로그인 확인 · DB 읽기 없음), 열려 있어도 관리자만. 본문은 빈 상태 · 데이터 상태를 그린다.
// MEASURE-01: 154문항 · 테스트마다 완주(data-funnel-test).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("server-only", () => ({}));

const ADMIN = "11111111-1111-4111-8111-111111111111", MEMBER = "22222222-2222-4222-8222-222222222222";
const h = vi.hoisted(() => ({ user: null as null | { id: string; lastSignInAt?: string | null }, ports: 0, loads: 0 }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ cookie: "sb=1" }) }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); }, useRouter: () => ({ refresh() {} }) }));
vi.mock("@/lib/account/supabase", () => ({ createAccountPort: () => { h.ports++; return { currentUser: async () => h.user, finish: (r: unknown) => r }; } }));
vi.mock("@/lib/ops/store", () => ({ OPS_RPC_TIMEOUT_MS: 1000, createOpsStores: () => ({ db: null }) }));
vi.mock("@/lib/mirror/itemStatsStore", () => ({ loadItemStatsInput: async () => { h.loads++; return { ok: false, code: "NO_TABLES" }; } }));

import Page from "@/app/admin/mirror-items/page";
import { ItemStatsView } from "@/app/admin/mirror-items/ui";
import { QUESTIONS } from "@/data/mirror/questions";

beforeEach(() => { h.user = null; h.ports = 0; h.loads = 0; vi.stubEnv("ADMIN_USER_IDS", ADMIN); });
afterEach(() => { vi.unstubAllEnvs(); });
const empty = { profiles: 0, attempts: [], self: [], sessions: [], answers: [], devices: [], voids: [] };

describe("문항 통계 화면 접근", () => {
  it("공개 관문이 닫혀 있으면(배포 빌드) 관리자여도 404 — 로그인 확인 · DB 읽기 없음", async () => {
    vi.stubEnv("NODE_ENV", "production");
    h.user = { id: ADMIN, lastSignInAt: new Date().toISOString() };
    await expect(Page()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.ports).toBe(0);
    expect(h.loads).toBe(0);
  });
  it("관문이 열려도 관리자가 아니면 404, DB를 읽지 않는다", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await expect(Page()).rejects.toThrow("NEXT_NOT_FOUND");
    h.user = { id: MEMBER, lastSignInAt: new Date().toISOString() };
    await expect(Page()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.loads).toBe(0);
  });
  it("관리자는 열리고 읽기 한 번", async () => {
    vi.stubEnv("NODE_ENV", "development");
    h.user = { id: ADMIN, lastSignInAt: new Date().toISOString() };
    await expect(Page()).resolves.toBeTruthy();
    expect(h.loads).toBe(1);
  });
});

describe("문항 통계 본문", () => {
  it("데이터가 없으면 「아직 데이터 없음」", () => {
    expect(renderToStaticMarkup(<ItemStatsView input={empty} capped={false} />)).toContain("아직 데이터 없음");
  });
  it("데이터가 있으면 일곱 점검 · 154문항 전체 · 테스트마다 완주(data-funnel-test)를 그린다(MEASURE-01)", () => {
    // 40명이 모든 문항에 레벨 3 — ① 내 답 100%로 154문항 모두 점검, ② · ⑤는 모두 같은 답이라 계산하지 않음.
    const self = Array.from({ length: 40 }, (_, u) => QUESTIONS.map(q => ({ userId: `u${u}`, attemptNo: 1, questionId: q.id, version: q.version, level: 3 }))).flat();
    const attempts = Array.from({ length: 40 }, (_, u) => ({ userId: `u${u}`, attemptNo: 1, completed: true }));
    const html = renderToStaticMarkup(<ItemStatsView input={{ ...empty, profiles: 41, attempts, self }} capped />);
    expect(QUESTIONS).toHaveLength(154);
    for (const t of ["⑦ 테스트마다 완주율(첫 시도 — 그 테스트 문항을 다 답한 사람)", "① 한쪽으로 85% 넘게 쏠린 문항", "② 같은 면의 다른 문항과 따로 노는 문항",
      "④ 면끼리 상관 0.7 초과", "⑤ 면별 신뢰도", "⑥ 먼저 점검할 겹침", "93번 지키기", "55번 확인", "119번 갈등", "150번 시선", "145번 기준", "154문항 전체", "앞부분(표마다 20만 행)만",
      "① 나 회피형이야? 다 답함", "② 나 리더형이야? 다 답함", "③ 내 유머 방식은? 다 답함", "나만 아는 나 다 답함"]) expect(html).toContain(t);
    // 옛 필수 60 · 나만 아는 15 · 100문항 글은 없다.
    for (const t of ["필수 60", "나만 아는 15", "100문항 전체"]) expect(html).not.toContain(t);
    // ⑦ 테스트마다 한 칸: 완주율 · 그만둔 자리(다 답한 성향 수) · 친구 첫 묶음(① · ② · ③만).
    const funnel = [...html.matchAll(/<li[^>]*data-funnel-test="(\d)"[^>]*>(.*?)<\/li>/g)].map(m => [Number(m[1]), m[2]] as const);
    expect(funnel.map(([t]) => t)).toEqual([1, 2, 3, 4]);
    const head = ["① 나 회피형이야? 100% · 40/40명", "② 나 리더형이야? 100% · 40/40명", "③ 내 유머 방식은? 100% · 40/40명", "나만 아는 나 100% · 40/40명"];
    const drops = [7, 6, 5, 5].map(n => Array.from({ length: n }, (_, k) => `${k}/${n}성향 0명`).join(" · "));
    funnel.forEach(([t, li], i) => {
      expect(li).toContain(head[i]);
      expect(li).toContain(`그만둔 자리(다 답한 성향 수): ${drops[i]}`);
      if (t === 4) expect(li).not.toContain("친구 첫 묶음");
      else expect(li).toContain("친구 첫 묶음 다 답한 세션 0/0");
    });
    // 「잘 모르겠어요」 지표는 뺐다(REDESIGN-01 4장 — 친구 답에서 모르겠어요를 없앴다).
    expect(html).not.toContain("③ 친구의 「잘 모르겠어요」");
    expect(html.match(/data-flag-item=/g)?.length).toBe(154);
    expect(html.match(/data-item=/g)?.length).toBe(154);
    expect(html.match(/data-humor-item=/g)?.length).toBe(10);
    // ⑥ 겹침: 옛 10개 + 새 성향(갈등 8 · 시선 5 · 기준 5).
    expect(html.match(/data-overlap=/g)?.length).toBe(28);
    expect(html).toContain("모두 같은 답");
  });
});

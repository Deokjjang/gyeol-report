/**
 * P3-1 로컬 DB 적용 확인(로컬 Supabase만 — scripts/dev/local.ts 가드: 주소가 localhost가 아니면 중단). 호출 0.
 *   pnpm exec tsx tools/paid/p3-local-db.ts [--out <json>]
 * 순서: v5-db 흐름으로 빠진 마이그레이션 적용(paid_v1_core) → 확인 → 되돌림(사본 + drop 2줄) → 확인 → 다시 적용 → 확인.
 * 측정 표(mirror_snapshots)는 mirror/02 마이그레이션이 이 로컬 DB에 이미 있다(P3 답 7 — 커밋하지 않음). 그 객체 목록이 origin/mirror/02 파일과 같은지도 본다.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { localSupabase, psql, ROOT } from "../../scripts/dev/local";
import { prepareLocalDb } from "../../scripts/dev/v5-db";

const MIG = "supabase/migrations/20261204100000_paid_v1_core.sql", ROLLBACK = "docs/paid/rollback/report_access_by_version.before-20261204100000.sql";
const state = () => {
  const q = (sql: string) => psql(sql);
  return {
    table: q("select to_regclass('public.paid_partner_invites') is not null;") === "t",
    rpc: q("select to_regprocedure('public.paid_invite(text,jsonb)') is not null;") === "t",
    rls: q("select coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.paid_partner_invites')), false);") === "t",
    anonSelect: q("select case when to_regclass('public.paid_partner_invites') is null then null else has_table_privilege('anon','public.paid_partner_invites','select') end;"),
    triggerPaidV1: q("select pg_get_functiondef('public.report_access_by_version()'::regprocedure) like '%''paid-v1''%';") === "t",
  };
};

async function main() {
  localSupabase(); // 로컬 가드
  const out = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : null;
  const mirrorFile = execFileSync("git", ["show", "origin/mirror/02:supabase/migrations/20261127120000_mirror_core.sql"], { cwd: ROOT, encoding: "utf8" });
  const want = [...new Set([...mirrorFile.matchAll(/create (?:table|or replace function|function) public\.([a-z_]+)/g)].map(m => m[1]))].sort();
  const have = psql("select tablename from pg_tables where schemaname='public' and tablename like 'mirror%' union select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where nspname='public' and proname like 'mirror%' order by 1;").split("\n").filter(Boolean);
  const mirror = { objects: want.length, same: JSON.stringify(want) === JSON.stringify(have), snapshots: Number(psql("select count(*) from public.mirror_snapshots;")) };
  const db = await prepareLocalDb();
  const applied = state();
  psql(`${readFileSync(join(ROOT, ROLLBACK), "utf8")}\nbegin; drop function public.paid_invite(text, jsonb); drop table public.paid_partner_invites; commit;`, { quiet: true });
  const rolledBack = state();
  psql(readFileSync(join(ROOT, MIG), "utf8"), { quiet: true });
  const reapplied = state();
  const r = { at: new Date().toISOString(), appliedNow: db.appliedNow, totalApplied: db.totalApplied, mirror, applied, rolledBack, reapplied };
  console.log(JSON.stringify(r, null, 1));
  if (out) writeFileSync(out, JSON.stringify(r, null, 1));
  const ok = mirror.same && applied.table && applied.rpc && applied.rls && applied.anonSelect === "f" && applied.triggerPaidV1 && !rolledBack.table && !rolledBack.rpc && !rolledBack.triggerPaidV1 && reapplied.table && reapplied.triggerPaidV1;
  process.exit(ok ? 0 : 1);
}
main().catch(e => { console.error(String(e instanceof Error ? e.message : e)); process.exit(1); });

/**
 * P3-2 측정 읽기 — 로컬 Supabase의 mirror_snapshots 행 전부를 운영 코드(loadMeasureSnapshot · latestMeasureSnapshot)로 읽어 본다. 호출 0.
 *   pnpm exec tsx tools/paid/p3-measure-local.ts [--out <json>]
 * 로컬 가드: 주소가 localhost가 아니면 중단(scripts/dev/local.ts). 키 값은 출력하지 않는다.
 */
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { localSupabase, psql } from "../../scripts/dev/local";
import { latestMeasureSnapshot, loadMeasureSnapshot } from "../../src/lib/paid/measure/store";

async function main() {
  const s = localSupabase();
  const db = createClient(s.API_URL, s.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const rows = psql("select id||','||user_id||','||schema_version from public.mirror_snapshots order by created_at;").split("\n").filter(Boolean).map(l => { const [id, user, schema] = l.split(","); return { id, user, schema: Number(schema) }; });
  const by: Record<string, number> = {};
  for (const r of rows) { const x = await loadMeasureSnapshot(db, { snapshotId: r.id, userId: r.user }); const k = `schema ${r.schema} → ${x.ok ? "ok" : x.code}`; by[k] = (by[k] ?? 0) + 1; }
  const owner = rows[0] ? await loadMeasureSnapshot(db, { snapshotId: rows[0].id, userId: "00000000-0000-4000-8000-000000000000" }) : null;
  const missing = await loadMeasureSnapshot(db, { snapshotId: "00000000-0000-4000-8000-000000000001", userId: rows[0]?.user ?? "" });
  const users = [...new Set(rows.map(r => r.user))];
  let latestOk = 0;
  for (const u of users) { const l = await latestMeasureSnapshot(db, u); const want = [...rows].reverse().find(r => r.user === u); if (l && want && l.snapshotId === want.id && l.schema === want.schema) latestOk++; }
  const r = { rows: rows.length, users: users.length, byResult: by, wrongOwner: owner && (owner.ok ? "ok" : owner.code), missing: missing.ok ? "ok" : missing.code, latestMatches: `${latestOk}/${users.length}` };
  console.log(JSON.stringify(r, null, 1));
  const i = process.argv.indexOf("--out"); if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(r, null, 1));
}
main().catch(e => { console.error(String(e instanceof Error ? e.message : e)); process.exit(1); });

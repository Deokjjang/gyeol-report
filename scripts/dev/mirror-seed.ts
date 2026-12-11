/**
 * 「남이 본 나」 v2 로컬 시험용 가짜 친구. 로컬 Supabase에서만 돈다 — DB · API 주소가 localhost가 아니면 실행을 거부한다(scripts/dev/local.ts 가드).
 *   pnpm exec tsx scripts/dev/mirror-seed.ts --as t5 --owner-ready trial.f5 --friends 0 --reset   # 주인 프로필 · 네 테스트 154문항 · 단어(① ② ③ 3개씩)
 *   pnpm exec tsx scripts/dev/mirror-seed.ts --as t5 --friends 5                                  # 친구 5명(한 번~다섯 번, 덜 답한 문항부터)
 *   pnpm exec tsx scripts/dev/mirror-seed.ts --as cust --wipe                                     # 그 계정의 이 기능 데이터 전부 지움
 * 옵션: --closeness mix|1|2|3 · --rounds mix|1~5(묶음 차례 ① 32 · ① 24 · ② 24 · ② 24 · ③ 25 — MEASURE-01 6) · --skip 0(기본, 옛 빈 답 재현용) · --seed N · --arrive K(마지막 K명은 하늘을 본 뒤 도착)
 * MEASURE-01: 단어 9개 · question_id 음수 없음 등 새 칸 규칙은 migration(20261212120000_mirror_measure01.sql)을 로컬에 적용한 뒤에만 들어간다.
 */
import { randomUUID } from "node:crypto";
import { FRIEND_TEST_IDS, HIDDEN_QUESTIONS, MAIN_QUESTIONS, testOf, type FacetId } from "../../src/data/mirror/questions";
import { wordsOfTest } from "../../src/data/mirror/names";
import { sessionSeed } from "../../src/lib/mirror/friend";
import { hash32, seededRandom } from "../../src/lib/mirror/hash";
import { answerCounts, friendRounds, pickRound, type Answer, type Closeness, type FriendSession, type Level } from "../../src/lib/mirror/measure";
import { assertEnvFileLocal, assertLocal, localSupabase, psql } from "./local";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const flag = (name: string) => args.includes(`--${name}`);
const q = (v: string) => `'${v.replace(/'/g, "''")}'`;

for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL", "LOCAL_DB_URL", "DATABASE_URL"]) if (process.env[key]) assertLocal(process.env[key]!, key);
assertEnvFileLocal();
const local = localSupabase();

/** 친구 눈에 잘 보이는 면일수록 주인 답 근처로 답한다(밖에서 보이는 행동 · 속마음). */
const VISIBLE: Partial<Record<FacetId, number>> = { soc: .85, lead: .8, emp: .75, trust: .6, clash: .7, plan: .8, drive: .72, imag: .55, inq: .62, emo: .55, worry: .5, check: .55, dist: .6, mood: .82, cope: .6, tease: .75, selfdp: .72, adapt: .5 };
/** 친구 묶음 차례(MEASURE-01 6): ① 두 묶음 → ② 두 묶음 → ③ 한 묶음. */
const ROUND_TESTS = FRIEND_TEST_IDS.flatMap(t => testOf(t).rounds.map(() => t));
/** 테스트마다 단어 3개(그 테스트 묶음에서). */
const pickWords = (rand: () => number, tests: readonly (1 | 2 | 3)[]) => tests.flatMap(t => { const pool = wordsOfTest(t), got = new Set<number>(); while (got.size < 3) got.add(pool[Math.floor(rand() * pool.length)]); return [...got]; });

function main() {
  const rand = seededRandom(Number(opt("seed") ?? Date.now() % 1e9));
  const email = `p6e-${opt("as") ?? "dev"}@gyeol.local`;
  const owner = psql(`select id from auth.users where email=${q(email)};`);
  if (!/^[0-9a-f-]{36}$/.test(owner)) throw new Error(`로컬 계정이 없어요: ${email}`);
  if (flag("wipe")) { psql(`select public.mirror_withdraw(${q(owner)});`); psql(`delete from public.mirror_retired_handles where handle like 'trial.%';`); console.log(JSON.stringify({ owner: email, wiped: true })); return; }
  if (opt("owner-ready")) {
    const handle = opt("owner-ready")!;
    psql(`delete from public.mirror_retired_handles where handle=${q(handle)};`);
    const saved = psql(`select public.mirror_save_profile(${q(owner)}, '시험 주인', ${q(handle)}, 'INFP', true);`);
    if (!saved.includes('"ok": true')) throw new Error(`프로필 저장 실패: ${saved}`);
    // R8 23.6: 지금 판으로 — 옛 판(그 문항 내 문장이 바뀌기 전) 답은 지우고 새로 넣는다. 시험 주인이 「바뀐 질문」 없이 바로 하늘로 간다.
    //  가장 최근 시도에 넣는다(비교용 = 가장 최근에 끝낸 시도). 문장이 그대로인 답은 그대로 둔다(on conflict do nothing).
    const att = Number(psql(`select coalesce(max(attempt_no), 1) from public.mirror_attempts where user_id=${q(owner)};`));
    const stale = [...MAIN_QUESTIONS, ...HIDDEN_QUESTIONS].filter(x => x.selfFrom > 1).map(x => `(question_id=${q(x.id)} and question_version<${x.selfFrom})`).join(" or ");
    if (stale) psql(`delete from public.mirror_self_answers where user_id=${q(owner)} and (${stale});`);
    const levels = (list: typeof MAIN_QUESTIONS) => list.map(x => `(${q(owner)},${att},${q(x.id)},${x.version},${Math.floor(rand() * 4)})`).join(",");
    psql(`insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ${levels(MAIN_QUESTIONS)},${levels(HIDDEN_QUESTIONS)} on conflict do nothing;`);
    psql(`update public.mirror_attempts set main_completed_at=coalesce(main_completed_at, now()), words=coalesce(words, '{${pickWords(rand, [1, 2, 3]).join(",")}}') where user_id=${q(owner)} and attempt_no=${att};`);
  }
  if (flag("reset")) psql(`delete from public.mirror_friend_sessions where owner_id=${q(owner)}; update public.mirror_profiles set sky_seen_at=null where user_id=${q(owner)};`);
  const friends = Number(opt("friends") ?? 0);
  if (!Number.isInteger(friends) || friends < 0 || friends > 400) throw new Error("--friends는 0~400");
  if (!friends) { console.log(JSON.stringify({ owner: email, ready: true })); return; }

  const self = new Map(psql(`select question_id||':'||level from public.mirror_self_answers where user_id=${q(owner)} and attempt_no=(select max(attempt_no) from public.mirror_attempts where user_id=${q(owner)});`)
    .split("\n").filter(Boolean).map(r => { const [id, l] = r.split(":"); return [id, Number(l) as Level]; }));
  if (self.size < MAIN_QUESTIONS.length) throw new Error(`주인이 ① ② ③ ${MAIN_QUESTIONS.length}문항을 아직 다 답하지 않았어요(--owner-ready <아이디>).`);
  const existing: FriendSession[] = [];
  const closenessOpt = opt("closeness") ?? "mix", roundsOpt = opt("rounds") ?? "mix", skip = Number(opt("skip") ?? 0) /* R6: 기본 0(빈 답 없음) — --skip은 옛 데이터 재현용 */, arrive = Number(opt("arrive") ?? 0);
  const rows: string[] = [], answerRows: string[] = [];
  const seenAt = Date.now() - 3_600_000;
  for (let k = 0; k < friends; k++) {
    const closeness = (closenessOpt === "mix" ? (() => { const r = rand(); return r < .3 ? 3 : r < .75 ? 2 : 1; })() : Number(closenessOpt)) as Closeness;
    const rounds = Math.min(ROUND_TESTS.length, roundsOpt === "mix" ? (() => { const r = rand(); return r < .08 ? 5 : r < .25 ? 2 : 1; })() : Number(roundsOpt));
    const id = randomUUID(), device = hash32(`${id}:d`).toString(16).padStart(8, "0").repeat(8), asked = new Set<string>(), answers: Answer[] = [];
    const skill = (rand() - .5) * .2;
    for (let r = 0; r < rounds; r++) for (const x of pickRound({ test: ROUND_TESTS[r], asked, counts: answerCounts([...existing, { id, closeness, answers }]), seed: id })) {
      asked.add(x.id);
      const mine = self.get(x.id)!, near = rand() < Math.min(.97, (VISIBLE[x.facet] ?? .6) + skill);
      const level = rand() < skip ? null : (near ? Math.max(0, Math.min(3, mine + (rand() < .5 ? 0 : rand() < .5 ? 1 : -1))) : 3 - mine) as Level;
      answers.push({ questionId: x.id, version: x.version, level });
    }
    existing.push({ id, closeness, answers });
    const seed = sessionSeed(owner, device);
    const end = k >= friends - arrive ? seenAt + 60_000 * (k + 1) : seenAt - 3_600_000 * (friends - k) * (1 + rand());
    const start = new Date(end - answers.length * 6000).toISOString(), words = `{${pickWords(rand, [...new Set(ROUND_TESTS.slice(0, rounds))] as (1 | 2 | 3)[]).join(",")}}`;
    rows.push(`(${q(id)},${q(owner)},${closeness},${q(device)},${seed},${friendRounds(asked)},${q(words)},${q(start)},${q(new Date(end).toISOString())})`);
    answers.forEach((a, i) => answerRows.push(`(${q(id)},${q(a.questionId)},${a.version},${a.level === null ? "null" : a.level},${q(new Date(Date.parse(start) + i * 6000).toISOString())})`));
  }
  for (let i = 0; i < rows.length; i += 200) psql(`insert into public.mirror_friend_sessions(id,owner_id,closeness,device_hash,galaxy_seed,rounds,words,started_at,ended_at) values ${rows.slice(i, i + 200).join(",")};`);
  for (let i = 0; i < answerRows.length; i += 2000) psql(`insert into public.mirror_friend_answers(session_id,question_id,question_version,level,answered_at) values ${answerRows.slice(i, i + 2000).join(",")};`);
  if (arrive) psql(`update public.mirror_profiles set sky_seen_at=${q(new Date(seenAt).toISOString())} where user_id=${q(owner)};`);
  console.log(JSON.stringify({ owner: email, added: friends, answers: answerRows.length, sessionsNow: Number(psql(`select count(*) from public.mirror_friend_sessions where owner_id=${q(owner)};`)), db: new URL(local.DB_URL).host }));
}

try { main(); } catch (e) { console.error(String(e instanceof Error ? e.message : e)); process.exit(1); }

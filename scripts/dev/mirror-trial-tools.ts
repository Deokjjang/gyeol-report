/**
 * 「남이 본 나」 단계 건너뛰기 도구(REDESIGN-01 16.4) — 시험 서버 전용. Next 앱 밖(이 스크립트)에만 있어서 배포 빌드에는 코드째 없다.
 * pnpm mirror:trial이 함께 띄우고, 프록시(Caddy)가 /__trial 경로만 이리로 보낸다 — 주인 쪽이라 시험 서버 비밀번호를 거친다.
 * 따로 써 보기(개발 서버 옆): pnpm exec tsx scripts/dev/mirror-trial-tools.ts → 개발 서버(localhost:3100)에서 로그인한 브라우저로 http://localhost:3462/__trial
 * 누구인지: 들어온 쿠키 그대로 앱의 /api/mirror/session을 불러 @아이디를 받는다(로그인 확인은 앱이 한다) → 로컬 DB에서 계정을 찾는다.
 * 가짜 친구: 기기 해시가 fa4e00으로 시작하는 세션. 버튼마다 앞 가짜를 지우고 그 모양으로 다시 넣는다. 진짜 친구 답은 그대로 둔다.
 * 답은 주인 답 근처로(scripts/dev/mirror-seed.ts와 같은 방식), 답 사이 6초.
 * 묶음은 친구 화면과 같이 테스트마다 성향 단위(MEASURE-01 6): ① 32 + 24 → ② 24 + 24 → ③ 25. 주인이 다 답한 친구 테스트만(① → ② → ③ 차례).
 */
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import { sessionSeed } from "../../src/lib/mirror/friend";
import { hash32, seededRandom } from "../../src/lib/mirror/hash";
import { FRIEND_TEST_IDS, testQuestions } from "../../src/data/mirror/questions";
import { wordsOfTest } from "../../src/data/mirror/names";
import { answerCounts, friendRounds, pickRound, type Answer, type Closeness, type FriendSession, type Level } from "../../src/lib/mirror/measure";
import { psql } from "./local";
import { handleDiag, proxyPage } from "./mirror-trial-diag";

export const TRIAL_TOOL_PATH = "/__trial";
/** 기기 진단 기록(21.1): 기록기 = {경로}.js, 기록 = POST {경로}. 비밀번호 없이 열린다. */
export const TRIAL_DIAG_PATH = `${TRIAL_TOOL_PATH}/diag`;
export const FAKE_PREFIX = "fa4e00";
/** 버튼(16.4): 숫자 = 친구 1명이 답한 수(MEASURE-01 6 — 묶음 끝: ① 32 · 56, ② 더해 80 · 104, ③ 더해 129). */
export const TRIAL_PRESETS: readonly { key: string; label: string; counts: readonly number[] }[] = [
  { key: "solo", label: "혼자", counts: [] }, { key: "s32", label: "32", counts: [32] }, { key: "s56", label: "56", counts: [56] }, { key: "s104", label: "104", counts: [104] },
  { key: "s129", label: "129", counts: [129] }, { key: "f3", label: "친구 3명", counts: [32, 32, 32] }, { key: "f9", label: "친구 9명", counts: [32, 56, 104, 129, 129, 32, 56, 32, 104] },
];

export type FakeSession = { id: string; closeness: Closeness; device: string; seed: number; rounds: number; words: number[]; start: number; end: number; answers: (Answer & { at: number })[] };
/** 가짜 친구 만들기(DB 없이 — 시험용). self = 주인 답(없으면 무작위), seeds = 이미 있는 은하 시드(겹치지 않게 고른다). */
export function fakeFriends(o: { ownerId: string; ownerSeed: number; self: ReadonlyMap<string, Level>; seeds: readonly number[]; counts: readonly number[]; now: number; rand?: () => number }): FakeSession[] {
  const rand = o.rand ?? seededRandom(hash32(`${o.ownerId}:${o.now}`)), seeds = [...o.seeds], made: FriendSession[] = [], out: FakeSession[] = [];
  // 친구에게 열린 테스트(ownerTests와 같은 규칙): 주인이 그 테스트 문항을 다 답한 ① · ② · ③. 단어는 그 테스트마다 3개(그 테스트 묶음에서).
  const tests = FRIEND_TEST_IDS.filter(t => testQuestions(t).every(q => o.self.has(q.id)));
  o.counts.forEach((count, k) => {
    const id = randomUUID(), device = (FAKE_PREFIX + hash32(`${id}:a`).toString(16).padStart(8, "0") + hash32(`${id}:b`).toString(16).padStart(8, "0")).padEnd(64, "0");
    const closeness = ([3, 2, 1, 2, 3, 1, 2, 2, 1][k % 9]) as Closeness, asked = new Set<string>(), list: Answer[] = [], touched: number[] = [];
    for (const test of tests) while (list.length < count) {
      const round = pickRound({ test, asked, counts: answerCounts([...made, { id, closeness, answers: list }]), seed: id });
      if (!round.length) break;
      if (!touched.includes(test)) touched.push(test);
      for (const q of round) {
        asked.add(q.id);
        const mine = o.self.get(q.id);
        // R6(21.2 d · e): 「잘 모르겠어요」(빈 답)는 없다 — 넣은 수(85)가 그대로 답 수 · 단계(85 = 거대 은하)다.
        if (list.length >= count) break;
        const level = (mine === undefined ? Math.floor(rand() * 4) : rand() < 0.75 ? Math.max(0, Math.min(3, mine + (rand() < 0.5 ? 0 : rand() < 0.5 ? 1 : -1))) : 3 - mine) as Level;
        list.push({ questionId: q.id, version: q.version, level });
      }
    }
    made.push({ id, closeness, answers: list });
    const seed = sessionSeed(o.ownerId, device);
    seeds.push(seed);
    // 10분 간격 > 가장 긴 세션(85 × 6초) → 시작 순서 = 버튼 순서
    const end = o.now - (o.counts.length - k) * 600_000, start = end - list.length * 6000, words: number[] = [];
    for (const t of touched) { const pool = wordsOfTest(t as 1 | 2 | 3), got = new Set<number>(); while (got.size < 3) got.add(pool[Math.floor(rand() * pool.length)]); words.push(...got); }
    out.push({ id, closeness, device, seed, rounds: friendRounds(asked), words, start, end, answers: list.map((a, i) => ({ ...a, at: start + i * 6000 })) });
  });
  return out;
}

const q = (v: string) => `'${v.replace(/'/g, "''")}'`, iso = (t: number) => q(new Date(t).toISOString());
const fakeCounts = (owner: string) => psql(`select count(a.question_id) from public.mirror_friend_sessions s left join public.mirror_friend_answers a on a.session_id=s.id where s.owner_id=${q(owner)} and s.device_hash like '${FAKE_PREFIX}%' group by s.id, s.started_at order by s.started_at;`).split("\n").filter(Boolean).map(Number);
function replaceFakes(owner: string, ownerSeed: number, self: ReadonlyMap<string, Level>, counts: readonly number[]) {
  psql(`delete from public.mirror_friend_sessions where owner_id=${q(owner)} and device_hash like '${FAKE_PREFIX}%';`);
  if (!counts.length) return;
  const seeds = psql(`select galaxy_seed from public.mirror_friend_sessions where owner_id=${q(owner)} order by started_at;`).split("\n").filter(Boolean).map(Number);
  const list = fakeFriends({ ownerId: owner, ownerSeed, self, seeds, counts, now: Date.now() });
  psql(`insert into public.mirror_friend_sessions(id,owner_id,closeness,device_hash,galaxy_seed,rounds,words,started_at,ended_at) values ${list.map(s => `(${q(s.id)},${q(owner)},${s.closeness},${q(s.device)},${s.seed},${s.rounds},'{${s.words.join(",")}}',${iso(s.start)},${iso(s.end)})`).join(",")};`);
  psql(`insert into public.mirror_friend_answers(session_id,question_id,question_version,level,answered_at) values ${list.flatMap(s => s.answers.map(a => `(${q(s.id)},${q(a.questionId)},${a.version},${a.level ?? "null"},${iso(a.at)})`)).join(",")};`);
}

type Who = { owner: string; seed: number; self: Map<string, Level> } | { status: number; error: string };
/** 쿠키 그대로 앱에 물어 지금 로그인한 주인을 찾는다. */
async function who(req: IncomingMessage, app: string): Promise<Who> {
  const r = await fetch(`${app}/api/mirror/session`, { headers: { cookie: req.headers.cookie ?? "" } }).catch(() => null);
  if (!r?.ok) return { status: 502, error: "앱에 닿지 못했어요." };
  const j = await r.json() as { account?: string; profile?: { handle: string; galaxySeed: number } | null; self?: { answers?: Record<string, Level> } };
  if (j.account === "guest") return { status: 401, error: "먼저 시험 서버에서 로그인해 주세요." };
  if (!j.profile) return { status: 409, error: "가입을 먼저 끝내 주세요." };
  const owner = psql(`select user_id from public.mirror_profiles where handle=${q(j.profile.handle)};`).trim();
  if (!/^[0-9a-f-]{36}$/.test(owner)) return { status: 404, error: "계정을 찾지 못했어요." };
  return { owner, seed: j.profile.galaxySeed, self: new Map(Object.entries(j.self?.answers ?? {})) };
}

const send = (res: ServerResponse, status: number, body: string | object) => {
  res.writeHead(status, { "content-type": typeof body === "string" ? "text/html; charset=utf-8" : "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};
async function handle(req: IncomingMessage, res: ServerResponse, o: { app: string; origin: string; home: string }) {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  // 기기 진단(21.1): 기록기 · 기록은 여기서, 화면 요청(프록시가 보낸 HTML)은 앱으로 넘기며 기록기를 넣는다.
  if (path === TRIAL_DIAG_PATH || path === `${TRIAL_DIAG_PATH}.js`) return handleDiag(req, res, path, TRIAL_DIAG_PATH);
  if (path !== TRIAL_TOOL_PATH && !path.startsWith(`${TRIAL_TOOL_PATH}/`)) return proxyPage(req, res, { app: o.app, origin: o.origin, src: TRIAL_DIAG_PATH });
  if (req.method === "GET" && (path === TRIAL_TOOL_PATH || path === `${TRIAL_TOOL_PATH}/`)) return send(res, 200, page(o.home));
  if (path !== `${TRIAL_TOOL_PATH}/api`) return send(res, 404, { error: "없는 주소예요." });
  if (req.method === "POST" && req.headers.origin !== o.origin) return send(res, 403, { error: "요청을 다시 확인해 주세요." });
  const w = await who(req, o.app);
  if ("error" in w) return send(res, w.status, { error: w.error });
  if (req.method === "GET") return send(res, 200, { fake: fakeCounts(w.owner) });
  if (req.method !== "POST") return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
  let raw = ""; for await (const chunk of req) { raw += chunk; if (raw.length > 1000) break; }
  const preset = TRIAL_PRESETS.find(p => p.key === (JSON.parse(raw || "{}") as { preset?: string }).preset);
  if (!preset) return send(res, 400, { error: "모르는 버튼이에요." });
  replaceFakes(w.owner, w.seed, w.self, preset.counts);
  return send(res, 200, { fake: fakeCounts(w.owner) });
}
/** 도구 서버(맥 안에서만 듣는다). app = 앱 주소(서버끼리), origin = 브라우저가 보는 주소(POST 출처 확인), home = 「하늘에서 보기」 주소(시험 서버는 같은 주소의 /). */
export function startTrialTools(o: { port: number; app: string; origin: string; home?: string }): Server {
  const server = createServer((req, res) => { handle(req, res, { ...o, home: o.home ?? "/" }).catch(e => { console.error("시험 도구 오류:", e instanceof Error ? e.message.slice(0, 400) : e); send(res, 500, { error: "도구가 멈췄어요. 다시 눌러 주세요." }); }); });
  // 포트가 이미 쓰이면 도구만 못 뜨고 시험 서버는 계속 돈다
  server.on("error", e => console.error(`시험 도구를 못 띄웠어요(${o.port}):`, e instanceof Error ? e.message : e));
  server.listen(o.port, "127.0.0.1");
  return server;
}

const page = (home: string) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>시험 도구</title>
<style>body{margin:0;background:#000;color:#f2f2f2;font:15px/1.6 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}main{max-width:480px;margin:0 auto;padding:32px 24px}
h1{font-size:22px;font-weight:600;margin:0 0 8px}p{margin:0 0 12px;color:rgba(255,255,255,.62)}#state{color:#f2f2f2}.row{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0 28px}
button{height:44px;padding:0 18px;border:1px solid rgba(255,255,255,.2);border-radius:999px;background:transparent;color:#f2f2f2;font:inherit;font-weight:500}button[disabled]{opacity:.38}
a{color:#f2f2f2;text-decoration:none;font-weight:500}#msg{min-height:24px}</style></head><body><main>
<h1>시험 도구</h1><p>시험 서버에만 있어요. 지금 로그인한 계정에 가짜 친구 답을 넣고 빼요(숫자 = 친구 1명이 답한 수). 누를 때마다 앞에 넣은 가짜는 지우고 새로 넣어요. 진짜 친구 답은 그대로예요.</p>
<p id="state">불러오는 중</p><div class="row">${TRIAL_PRESETS.map(p => `<button type="button" data-preset="${p.key}">${p.label}</button>`).join("")}</div>
<p id="msg" role="status"></p><a href="${home}" data-trial-sky>하늘에서 보기 ›</a></main>
<script>
const state=document.getElementById("state"),msg=document.getElementById("msg"),buttons=[...document.querySelectorAll("[data-preset]")];
const show=f=>{state.textContent=f.length?"지금 가짜 친구 "+f.length+"명 · 답 "+f.join(" · ")+"개":"지금 가짜 친구 없음"};
const call=async(init)=>{const r=await fetch("${TRIAL_TOOL_PATH}/api",init);const j=await r.json().catch(()=>({error:"응답을 읽지 못했어요."}));if(!r.ok)throw new Error(j.error||"실패");return j};
call().then(j=>show(j.fake)).catch(e=>{state.textContent=e.message});
for(const b of buttons)b.onclick=async()=>{buttons.forEach(x=>x.disabled=true);msg.textContent="바꾸는 중…";
try{const j=await call({method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({preset:b.dataset.preset})});show(j.fake);msg.textContent=j.fake.length?"가짜 친구 "+j.fake.length+"명을 넣었어요":"가짜 친구를 모두 뺐어요"}catch(e){msg.textContent=e.message}
buttons.forEach(x=>x.disabled=false)};
</script></body></html>`;

// 따로 실행: 개발 서버(3100) 옆에서 써 보기.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.env.PORT ?? 3462);
  const app = process.env.APP ?? "http://localhost:3100";
  startTrialTools({ port, app, origin: process.env.ORIGIN ?? `http://localhost:${port}`, home: `${app}/` });
  console.log(`시험 도구: http://localhost:${port}${TRIAL_TOOL_PATH}  (개발 서버에서 로그인한 브라우저로)`);
}

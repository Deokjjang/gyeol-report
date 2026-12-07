/**
 * 유료 책 시안 시험 서버: pnpm paid:trial  (다시 빌드만 강제: pnpm paid:trial --build)
 * 이 worktree의 배포 빌드(next build → next start, .next)를 Cloudflare 빠른 터널(https — 아이폰 기울기 센서는 https에서만) + Caddy 기본 인증(모든 경로, 켤 때마다 새 비밀번호)으로 연다.
 * 순서: 가드(로컬 Supabase 주소 · Vercel 아님) → (필요하면) 빌드 → 터널 → 서버 → 도구(진단 기록) → 프록시 → 확인 → 주소 · 비밀번호를 터미널에 한 번만.
 * 하지 않는 것: DB 준비 · migration · 시험 계정 · 지우기(책 시안은 .cache 파일만 읽는다) · 비밀번호 · 터널 주소를 파일에 쓰기(Caddy에는 bcrypt 해시만, 임시 폴더 — 끌 때 지움).
 * 무료 시험 서버(포트 3460~3462)와 같이 켜도 된다: 포트 3470~3472 · 빌드 표시 .next/paid-trial-stamp · 임시 폴더 paid-trial-*.
 * Ctrl+C 한 번에 터널 · 프록시 · 서버 · 도구를 모두 끈다.
 */
import { execFileSync, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertEnvFileLocal, assertLocal, readEnvFile, ROOT } from "./local";
import { APP_PORT, BOOK_DIAG_DIR, BOOK_PATH, bookCaddyfile, BUILD_STAMP, handleTool, PROXY_PORT, TOOL_PORT, trialEnv, USER } from "./paid-trial-lib";

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const children: ChildProcess[] = [];
let tmp = "", stopping = false;
let tool: ReturnType<typeof createServer> | null = null;
function stopAll(code = 0): never {
  stopping = true;
  for (const c of children.reverse()) if (c.pid && c.exitCode === null) { try { process.kill(-c.pid, "SIGTERM"); } catch { /* 이미 끝남 */ } }
  tool?.close();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  process.exit(code);
}
process.on("SIGINT", () => { console.log("\n끕니다: 터널 · 프록시 · 서버 · 도구"); stopAll(0); });
process.on("SIGTERM", () => stopAll(0));
function run(cmd: string, args: string[], env: NodeJS.ProcessEnv, label: string, onLine?: (line: string) => void): ChildProcess {
  const c = spawn(cmd, args, { cwd: ROOT, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  children.push(c);
  const tail: string[] = [];
  for (const s of [c.stdout!, c.stderr!]) s.on("data", (b: Buffer) => { for (const line of b.toString().split("\n").filter(Boolean)) { onLine?.(line); tail.push(line); if (tail.length > 6) tail.shift(); } });
  c.on("exit", code => {
    if (stopping) return;
    console.error(`중단: ${label}이(가) 끝났어요(코드 ${code}). 나머지도 끕니다.`);
    // 마지막 줄을 보이되 터널 주소 꼴은 가린다(주소는 위 안내에 한 번만).
    for (const line of tail) console.error(`  [${label}] ${line.replace(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/g, "https://…trycloudflare.com").slice(0, 300)}`);
    if (label === "터널" && tail.some(l => /429|Too Many Requests/i.test(l))) console.error("  → 빠른 터널 429(너무 자주 만듦): 10분쯤 기다렸다가 한 번만 다시 켜 주세요.");
    stopAll(1);
  });
  return c;
}
const has = (bin: string) => spawnSync("which", [bin], { stdio: "ignore" }).status === 0;

async function main() {
  // 1) 가드: 로컬 Supabase 주소(.env.development.local)만 · Vercel 아님. DB는 켜지도 만지지도 않는다.
  assertEnvFileLocal();
  const file = readEnvFile();
  const env = trialEnv(process.env, file);
  for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"]) { if (!env[k]) { console.error(`중단: ${k}가 없어요(.env.development.local).`); process.exit(2); } assertLocal(env[k]!, k); }
  for (const bin of ["cloudflared", "caddy"]) if (!has(bin)) { console.error(`중단: ${bin}이 없어요(brew install ${bin}).`); process.exit(2); }
  for (const f of [".cache/paid/reader/p37c.json", ".cache/paid/v2/p37c-slots.json"]) if (!existsSync(join(ROOT, f))) { console.error(`중단: 시안 자료가 없어요 ${f}`); process.exit(2); }
  console.log("1/6 가드: 로컬 Supabase 주소 · Vercel 아님 · 시안 자료 있음 (DB는 만지지 않아요)");

  // 2) 빌드: 빌드에 들어가는 파일이 그대로이고 이 시험 환경으로 만든 빌드가 있으면 다시 만들지 않는다.
  tmp = mkdtempSync(join(tmpdir(), "paid-trial-"));
  const IN = ["src", "public", "package.json", "pnpm-lock.yaml", "next.config.ts", "tsconfig.json", "postcss.config.mjs"];
  const git = (...a: string[]) => execFileSync("git", a, { cwd: ROOT });
  const stampHash = createHash("sha256").update("paid-trial").update(git("ls-tree", "-r", "HEAD", "--", ...IN)).update(git("diff", "HEAD", "--", ...IN)).update(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  for (const f of execFileSync("git", ["ls-files", "--others", "--exclude-standard", "--", ...IN], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean)) stampHash.update(f).update(readFileSync(join(ROOT, f)));
  const stamp = stampHash.digest("hex");
  if (process.argv.includes("--build") || !existsSync(BUILD_STAMP) || readFileSync(BUILD_STAMP, "utf8") !== stamp) {
    console.log("2/6 배포 빌드를 만듭니다(몇 분 걸려요)…");
    const r = spawnSync("pnpm", ["exec", "next", "build"], { cwd: ROOT, env: { ...env, NODE_ENV: "production", NODE_OPTIONS: "--max-old-space-size=8192" }, stdio: ["ignore", "ignore", "inherit"] });
    if (r.status !== 0) { console.error("중단: 빌드 실패"); stopAll(1); }
    writeFileSync(BUILD_STAMP, stamp);
  } else console.log("2/6 빌드: 지금 코드 그대로라 다시 만들지 않아요");

  // 3) 터널: 프록시 포트로 빠른 터널을 열고 주소를 받는다.
  let origin = "";
  run("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${PROXY_PORT}`], env, "터널", line => { const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(line); if (m && !origin) origin = m[0]; });
  for (let i = 0; i < 60 && !origin; i++) await sleep(500);
  if (!origin) { console.error("중단: 터널 주소를 받지 못했어요"); stopAll(1); }
  console.log("3/6 터널: 받음(주소는 맨 아래에 한 번)");

  // 4) 서버(next start, 맥 안에서만 듣는다).
  run("pnpm", ["exec", "next", "start", "-p", String(APP_PORT), "-H", "127.0.0.1"], { ...env, NODE_ENV: "production" }, "서버");
  let appOk = 0;
  for (let i = 0; i < 120 && !appOk; i++) { try { const s = (await fetch(`http://127.0.0.1:${APP_PORT}${BOOK_PATH}`, { redirect: "manual" })).status; if (s < 500) appOk = s; } catch { /* 아직 */ } if (!appOk) await sleep(500); }
  console.log(`4/6 서버: 127.0.0.1:${APP_PORT} (${BOOK_PATH} ${appOk || "응답 없음"})`);
  if (appOk !== 200) { console.error("중단: 책 시안이 200으로 열리지 않아요."); stopAll(1); }

  // 5) 도구: 화면 HTML에 진단 기록기를 넣고, 기록을 .cache/paid/v2/diag/에 쌓는다(앱 밖).
  tool = createServer((req, res) => { void handleTool(req, res, { app: `http://127.0.0.1:${APP_PORT}`, origin }); });
  await new Promise<void>(r => tool!.listen(TOOL_PORT, "127.0.0.1", () => r()));
  console.log(`5/6 도구: 127.0.0.1:${TOOL_PORT} (진단 기록 ${BOOK_DIAG_DIR.replace(`${ROOT}/`, "")}/)`);

  // 6) 프록시: 모든 경로 기본 인증(비밀번호 1개, bcrypt 해시만 임시 파일에).
  const password = randomBytes(9).toString("base64url");
  const hash = execFileSync("caddy", ["hash-password", "--plaintext", password], { encoding: "utf8" }).trim();
  writeFileSync(join(tmp, "Caddyfile"), bookCaddyfile({ hash, origin }), { mode: 0o600 });
  run("caddy", ["run", "--config", join(tmp, "Caddyfile"), "--adapter", "caddyfile"], { ...process.env, HOME: tmp, XDG_DATA_HOME: tmp, XDG_CONFIG_HOME: tmp }, "프록시");
  const auth = `Basic ${Buffer.from(`${USER}:${password}`).toString("base64")}`;
  let ok = false;
  for (let i = 0; i < 90 && !ok; i++) { try { ok = (await fetch(`${origin}${BOOK_PATH}`, { headers: { authorization: auth }, redirect: "manual" })).status === 200; } catch { /* DNS 전파 중 */ } if (!ok) await sleep(1000); }
  const locked = await Promise.all([BOOK_PATH, "/", "/_next/static/x.js", "/__book-diag.js"].map(p => fetch(`${origin}${p}`, { redirect: "manual" }).then(r => r.status).catch(() => 0)));
  console.log(`6/6 프록시: 비밀번호 없이 ${locked.join(" · ")} (모두 401이어야 함) · 비밀번호로 ${ok ? 200 : "확인 못 함"}`);
  if (!ok || locked.some(s => s !== 401)) { console.error("중단: 비밀번호 확인이 기대와 달라요."); stopAll(1); }

  console.log(`\n────────────────────────────────────────
 주소      ${origin}${BOOK_PATH}?diag=1
 아이디    ${USER}
 비밀번호  ${password}   (모든 경로 — 이 창에만 보여요. 다시 켜면 새 주소 · 새 비밀번호)
 진단 기록  ${BOOK_DIAG_DIR.replace(`${ROOT}/`, "")}/<UTC 날짜>.jsonl (10초마다 한 줄)
 끄기: 이 창에서 Ctrl+C (맥이 잠자기에 들어가면 연결이 끊겨요)
────────────────────────────────────────`);
  await new Promise(() => { /* Ctrl+C까지 */ });
}
main().catch(e => { console.error(String(e instanceof Error ? e.message : e)); stopAll(1); });

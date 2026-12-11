/**
 * 보호 경로 검사(INT-3 할 일 0 · INTERP-01 §20 「보호 경로 검사 방식」). 호출 0 · git만 읽는다.
 *  - 트리 해시 11곳: INT-1 표(HEAD abff28ae)의 앞 12자와 같고, 작업 트리에 그 경로 변경이 없어야(git status 0줄).
 *  - src/data/paid(재료): 「기존 파일 sha 불변 + 새 파일은 설계서 허용 목록」 — 기준 커밋(abff28ae)에 있던 파일은 작업 트리 blob sha가 같아야 하고(지워지면 문제),
 *    새 파일은 ALLOWED_NEW(INT-2 v2/ziwei/principle.json · INT-3 v2/myeongri/*.json · INT-5.2 v2/how/tags.json)만. 그래서 트리 해시는 새 파일만큼 바뀐다(검사하지 않음 — 보고에만).
 *    INT-5.2 예외(INTERP-01 §28 덕짱 결정): 「좇다」 뜻의 「쫓」 철자 고침만 허용하는 기존 파일(SPELLING_FIX) — 고친 구절을 되돌리면 기준 blob과 같아야 하고(다른 바뀜 0), 고친 곳이 하나 이상.
 *  - 엔진(사주 · 자미 · fortune · 시간 · 대운): --since 커밋(기본 INT-3 시작 170e2277)부터 HEAD + 작업 트리 변경 0.
 * 실행: pnpm exec tsx tools/paid/protected-paths.ts [--since <커밋>] [--json <파일>]  → 문제가 있으면 종료 코드 1.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

export const TREE_BASE = "abff28ae";
/** INT-1 보고 §7 표(앞 12자). src/data/paid는 아래 파일 단위 검사로 바꿈. */
export const TREE_TABLE: Readonly<Record<string, string>> = {
  "src/lib/saju": "e51c05693a2e",
  "src/lib/writer": "7541d7280195",
  "src/data/knowledge-v5": "9ec30ffb96c4",
  "src/data/mirror": "409641ffa483",
  "src/lib/mirror": "35bc38fa7c76",
  "src/components/mirror": "a8ad0541d97f",
  "src/lib/paid/knowledge": "d6e50b7c1338",
  "src/data/paid/tarot-major.json": "4501a71228f3",
  "src/lib/paid/v2/slots.ts": "200d65979161",
  "scripts/dev": "8b3228d47ece",
  "src/lib/paid/v2/fortune.ts": "b9857c376c56",
};
export const DATA_DIR = "src/data/paid";
/** 설계서가 허용한 새 파일(INT-2 결정 · INT-3 지시 0). 패턴은 그 폴더 바로 아래 .json만. */
export const ALLOWED_NEW: readonly { readonly re: RegExp; readonly why: string }[] = [
  { re: /^src\/data\/paid\/v2\/ziwei\/principle\.json$/, why: "INT-2 자미 원리 사전 보충(INTERP-01 §20)" },
  { re: /^src\/data\/paid\/v2\/myeongri\/[^/]+\.json$/, why: "INT-3 명리 사전(이미지 2027 · 원리 보충)" },
  { re: /^src\/data\/paid\/v2\/how\/tags\.json$/, why: "INT-5.2 성격 꼬리표 보충(INTERP-01 §28 — 꼬리표만, 재료 글 그대로)" },
];
/** INT-5.2 철자 고침만 허용(INTERP-01 §28): [지금 구절, 기준 구절] — 지금 파일에서 지금 구절을 기준 구절로 되돌리면 기준 blob과 같아야 한다. 「마감에 쫓기며 · 쫓기는」(쫓기다)은 그대로라 목록에 없다. */
export const SPELLING_FIX: readonly { readonly path: string; readonly pairs: readonly (readonly [string, string])[] }[] = [
  { path: "src/data/paid/measure-lines.json", pairs: [["더 나아질 기회를 좇음", "더 나아질 기회를 쫓음"], ["더 나아질 기회를 좇는", "더 나아질 기회를 쫓는"]] },
  { path: "src/data/paid/v2/m6-facet-2.json", pairs: [["더 나아질 기회를 좇는", "더 나아질 기회를 쫓는"]] },
  { path: "src/data/paid/v2/p4-stage.json", pairs: [["기록을 좇기보다", "기록을 쫓기보다"]] },
];
export const ENGINE_PATHS = ["src/lib/saju", "src/lib/ziwei", "src/lib/paid/v2/fortune.ts", "src/lib/paid/time"] as const;

const git = (...a: string[]): string => execFileSync("git", a, { encoding: "utf8", maxBuffer: 64 << 20 }).trim();
const lines = (s: string): string[] => s.split("\n").map(x => x.trim()).filter(Boolean);
/** 작업 트리 파일의 git blob sha(hash-object와 같은 값 — 줄끝 변환 없는 저장소 기준). */
const blobOf = (path: string): string => {
  const b = readFileSync(path);
  return createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex");
};

export type ProtectedReport = {
  readonly head: string; readonly since: string;
  readonly trees: readonly { readonly path: string; readonly want: string; readonly got: string; readonly dirty: number; readonly ok: boolean }[];
  readonly data: { readonly base: string; readonly existing: number; readonly changed: readonly string[]; readonly deleted: readonly string[]; readonly added: readonly { readonly path: string; readonly allowed: string | null }[]; readonly spelling: readonly { readonly path: string; readonly fixes: number; readonly ok: boolean }[]; readonly treeNow: string; readonly treeBase: string };
  readonly engine: readonly { readonly path: string; readonly committed: readonly string[]; readonly dirty: readonly string[] }[];
  readonly problems: readonly string[];
};

export function checkProtected(since = "170e2277"): ProtectedReport {
  const problems: string[] = [];
  const trees = Object.entries(TREE_TABLE).map(([path, want]) => {
    const got = git("rev-parse", `HEAD:${path}`).slice(0, 12);
    const dirty = lines(git("status", "--porcelain", "--", path)).length;
    const ok = got === want && dirty === 0;
    if (!ok) problems.push(`트리 ${path}: ${got} ≠ ${want}${dirty ? ` · 작업 트리 변경 ${dirty}` : ""}`);
    return { path, want, got, dirty, ok };
  });
  const baseFiles = lines(git("ls-tree", "-r", TREE_BASE, "--", DATA_DIR)).map(l => { const [meta, path] = l.split("\t"); return { path, sha: meta.split(/\s+/)[2] }; });
  const changed: string[] = [], deleted: string[] = [];
  for (const f of baseFiles) {
    if (!existsSync(f.path)) { deleted.push(f.path); continue; }
    if (blobOf(f.path) !== f.sha) changed.push(f.path);
  }
  const baseSet = new Set(baseFiles.map(f => f.path));
  const nowFiles = [...new Set([...lines(git("ls-files", "--", DATA_DIR)), ...lines(git("ls-files", "--others", "--exclude-standard", "--", DATA_DIR))])].filter(p => existsSync(p));
  const added = nowFiles.filter(p => !baseSet.has(p)).sort().map(path => ({ path, allowed: ALLOWED_NEW.find(a => a.re.test(path))?.why ?? null }));
  // 철자 고침 예외: 고친 구절을 되돌린 글의 blob = 기준 blob이고 고친 곳이 하나 이상이면 문제 아님.
  const shaOf = new Map(baseFiles.map(f => [f.path, f.sha] as const)), spelling: { path: string; fixes: number; ok: boolean }[] = [];
  for (const sf of SPELLING_FIX) {
    if (!changed.includes(sf.path)) continue;
    let txt = readFileSync(sf.path, "utf8"), fixes = 0;
    for (const [now, was] of sf.pairs) { fixes += txt.split(now).length - 1; txt = txt.split(now).join(was); }
    const b = Buffer.from(txt, "utf8"), back = createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex");
    spelling.push({ path: sf.path, fixes, ok: fixes > 0 && back === shaOf.get(sf.path) });
  }
  for (const p of changed) if (!spelling.some(x => x.path === p && x.ok)) problems.push(`재료 기존 파일 바뀜: ${p}${spelling.some(x => x.path === p) ? "(철자 고침 밖의 바뀜이 있음)" : ""}`);
  for (const p of deleted) problems.push(`재료 기존 파일 지워짐: ${p}`);
  for (const a of added) if (!a.allowed) problems.push(`재료 새 파일이 허용 목록 밖: ${a.path}`);
  const engine = ENGINE_PATHS.map(path => {
    const committed = lines(git("diff", "--name-only", `${since}..HEAD`, "--", path));
    const dirty = lines(git("status", "--porcelain", "--", path));
    if (committed.length || dirty.length) problems.push(`엔진 ${path} 변경: ${[...committed, ...dirty].join(", ")}`);
    return { path, committed, dirty };
  });
  return {
    head: git("rev-parse", "HEAD"), since, trees,
    data: { base: TREE_BASE, existing: baseFiles.length, changed, deleted, added, spelling, treeNow: git("rev-parse", `HEAD:${DATA_DIR}`).slice(0, 12), treeBase: git("rev-parse", `${TREE_BASE}:${DATA_DIR}`).slice(0, 12) },
    engine, problems,
  };
}

export function protectedMarkdown(r: ProtectedReport): string {
  const L = [`# 보호 경로 — HEAD ${r.head.slice(0, 8)} + 작업 트리 · 엔진 기준 ${r.since}`, "", "| 경로 | 기대(INT-1) | 지금 | 작업 트리 변경 | 판정 |", "| --- | --- | --- | --- | --- |"];
  for (const t of r.trees) L.push(`| ${t.path} | ${t.want} | ${t.got} | ${t.dirty} | ${t.ok ? "같음" : "**다름**"} |`);
  L.push("", `## ${DATA_DIR}(재료) — 기존 파일 sha 불변 + 새 파일 허용 목록`, "",
    `- 기준 ${r.data.base}의 기존 파일 ${r.data.existing}개: 바뀜 ${r.data.changed.length}(철자 고침만 ${r.data.spelling.filter(x => x.ok).length}) · 지워짐 ${r.data.deleted.length}`,
    ...r.data.spelling.map(x => `  - 철자 고침(INT-5.2 예외) ${x.path}: 고친 곳 ${x.fixes} · 되돌리면 기준과 같음 ${x.ok ? "예" : "**아니요**"}`),
    `- 새 파일 ${r.data.added.length}개(트리 해시 ${r.data.treeBase} → ${r.data.treeNow}은 이 새 파일만큼 바뀜 — 커밋된 것 기준):`,
    ...r.data.added.map(a => `  - ${a.path} — ${a.allowed ?? "**허용 목록 밖**"}`),
    "", `## 엔진 — ${r.since}..HEAD + 작업 트리`, "", ...r.engine.map(e => `- ${e.path}: 커밋 변경 ${e.committed.length} · 작업 트리 변경 ${e.dirty.length}`),
    "", `판정: ${r.problems.length ? `문제 ${r.problems.length}\n${r.problems.map(p => `- ${p}`).join("\n")}` : "문제 0"}`);
  return L.join("\n") + "\n";
}

if (process.argv[1]?.endsWith("protected-paths.ts")) {
  const a = process.argv.slice(2), opt = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const r = checkProtected(opt("--since") ?? "170e2277");
  const md = protectedMarkdown(r);
  process.stdout.write(md);
  const out = opt("--json");
  if (out) writeFileSync(out, JSON.stringify(r, null, 2) + "\n");
  const mdOut = opt("--out");
  if (mdOut) writeFileSync(mdOut, md);
  process.exit(r.problems.length ? 1 : 0);
}

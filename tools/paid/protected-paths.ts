/**
 * 보호 경로 검사(INT-3 할 일 0 · INTERP-01 §20 「보호 경로 검사 방식」). 호출 0 · git만 읽는다.
 *  - 트리 해시 11곳: INT-1 표(HEAD abff28ae)의 앞 12자와 같고, 작업 트리에 그 경로 변경이 없어야(git status 0줄).
 *  - src/data/paid(재료): 「기존 파일 sha 불변 + 새 파일은 설계서 허용 목록」 — 기준 커밋(abff28ae)에 있던 파일은 작업 트리 blob sha가 같아야 하고(지워지면 문제),
 *    새 파일은 ALLOWED_NEW(INT-2 v2/ziwei/principle.json · INT-3 v2/myeongri/*.json · INT-5.2 v2/how/tags.json)만. 그래서 트리 해시는 새 파일만큼 바뀐다(검사하지 않음 — 보고에만).
 *    INT-5.2 예외(INTERP-01 §28 덕짱 결정): 「좇다」 뜻의 「쫓」 철자 고침만 허용하는 기존 파일(SPELLING_FIX) — 고친 구절을 되돌리면 기준 blob과 같아야 하고(다른 바뀜 0), 고친 곳이 하나 이상.
 *  - INT-5.3 예외(INTERP-01 §29 덕짱 승인): knowledge-v5는 ESTP WEALTH 둘째 줄 「쫓기」 → 「좇기」 한 글자만(KNOWLEDGE_FIX) — 트리 해시가 달라도
 *    기준 트리와 다른 파일이 그 파일 하나 · 새 파일 0 · 그 구절을 되돌리면 기준 blob과 같고 고친 곳이 정확히 하나면 통과. knowledge-v5에 다른 변경이 있으면 실패.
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
  { re: /^src\/data\/paid\/v2\/how\/looks\.json$/, why: "INT-5.3 9장 모습 줄(INTERP-01 §29 — 9장 모습 칸에만)" },
  { re: /^src\/data\/paid\/v2\/seeds\.json$/, why: "PKG-1 01 재료 씨앗(단위 id → 무슨 일 · 어디서 · 누구와 짧은 말 — 원문 뜻 안에서만, 작가 글감만 바꿈)" },
  { re: /^src\/data\/paid\/v2\/tarot-art\.json$/, why: "PKG-1 02 우리 타로 그림 설명(22장 × 정/역 — t1-tarot 그림 상징 칸은 라이더-웨이트 그림 설명이라 화면은 이 파일을 쓴다 · 기존 파일 그대로)" },
  { re: /^src\/data\/paid\/annual-glossary\.json$/, why: "PKG-1 03 근거 낱말 한 줄 뜻 · 오행 안내(GLOSSARY-draft · 지식 DB 사전 · 운 규칙표에서 옮김 — tools/paid/build-glossary.ts가 만든다, 새로 쓴 뜻 없음)" },
];
/** INT-5.3 knowledge-v5 한 줄 예외(덕짱 승인): [지금 구절, 기준 구절] · 고친 곳은 정확히 fixes개. */
export const KNOWLEDGE_FIX = {
  tree: "src/data/knowledge-v5", path: "src/data/knowledge-v5/deep/annual-mbti.json",
  pairs: [["긴 계획 없이 눈앞 기회만 좇기 쉬움", "긴 계획 없이 눈앞 기회만 쫓기 쉬움"]] as readonly (readonly [string, string])[], fixes: 1,
} as const;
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
  readonly trees: readonly { readonly path: string; readonly want: string; readonly got: string; readonly dirty: number; readonly ok: boolean; readonly fix?: string }[];
  /** INT-5.3 knowledge-v5 한 줄 예외 판정(트리 해시가 기준과 다를 때만). */
  readonly knowledge: { readonly files: readonly string[]; readonly untracked: readonly string[]; readonly fixes: number; readonly back: boolean; readonly ok: boolean } | null;
  readonly data: { readonly base: string; readonly existing: number; readonly changed: readonly string[]; readonly deleted: readonly string[]; readonly added: readonly { readonly path: string; readonly allowed: string | null }[]; readonly spelling: readonly { readonly path: string; readonly fixes: number; readonly ok: boolean }[]; readonly treeNow: string; readonly treeBase: string };
  readonly engine: readonly { readonly path: string; readonly committed: readonly string[]; readonly dirty: readonly string[] }[];
  readonly problems: readonly string[];
};

/** knowledge-v5 한 줄 예외: 기준 트리(TREE_BASE)와 작업 트리가 다른 파일이 KNOWLEDGE_FIX.path 하나 · 새 파일 0 · 되돌리면 기준 blob · 고친 곳 = fixes. */
/** 판정만(시험용 — git 없이): 다른 파일 · 새 파일 · 지금 글 · 기준 blob sha. */
export function judgeKnowledgeFix(x: { readonly files: readonly string[]; readonly untracked: readonly string[]; readonly text: string; readonly baseSha: string }, F: { readonly path: string; readonly pairs: readonly (readonly [string, string])[]; readonly fixes: number } = KNOWLEDGE_FIX): NonNullable<ProtectedReport["knowledge"]> {
  let txt = x.text, fixes = 0;
  for (const [now, was] of F.pairs) { fixes += txt.split(now).length - 1; txt = txt.split(now).join(was); }
  const b = Buffer.from(txt, "utf8"), back = createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex") === x.baseSha;
  return { files: x.files, untracked: x.untracked, fixes, back, ok: x.files.length === 1 && x.files[0] === F.path && !x.untracked.length && fixes === F.fixes && back };
}
export function knowledgeFix(): NonNullable<ProtectedReport["knowledge"]> {
  const F = KNOWLEDGE_FIX;
  return judgeKnowledgeFix({
    files: lines(git("diff", "--name-only", TREE_BASE, "--", F.tree)), untracked: lines(git("ls-files", "--others", "--exclude-standard", "--", F.tree)),
    text: existsSync(F.path) ? readFileSync(F.path, "utf8") : "", baseSha: git("rev-parse", `${TREE_BASE}:${F.path}`),
  });
}
export function checkProtected(since = "170e2277"): ProtectedReport {
  const problems: string[] = [];
  let knowledge: ProtectedReport["knowledge"] = null;
  const trees = Object.entries(TREE_TABLE).map(([path, want]) => {
    const got = git("rev-parse", `HEAD:${path}`).slice(0, 12);
    const dirty = lines(git("status", "--porcelain", "--", path)).length;
    let ok = got === want && dirty === 0, fix: string | undefined;
    if (!ok && path === KNOWLEDGE_FIX.tree) {
      knowledge = knowledgeFix();
      if (knowledge.ok) { ok = true; fix = `INT-5.3 한 줄 예외(${KNOWLEDGE_FIX.path} 고친 곳 ${knowledge.fixes} · 되돌리면 기준과 같음)`; }
      else problems.push(`knowledge-v5 한 줄 예외 밖의 변경: 다른 파일 ${knowledge.files.filter(f => f !== KNOWLEDGE_FIX.path).join(", ") || "0"} · 새 파일 ${knowledge.untracked.length} · 고친 곳 ${knowledge.fixes} · 되돌리면 기준과 같음 ${knowledge.back ? "예" : "아니요"}`);
    }
    if (!ok && path !== KNOWLEDGE_FIX.tree) problems.push(`트리 ${path}: ${got} ≠ ${want}${dirty ? ` · 작업 트리 변경 ${dirty}` : ""}`);
    return { path, want, got, dirty, ok, ...(fix ? { fix } : {}) };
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
    head: git("rev-parse", "HEAD"), since, trees, knowledge,
    data: { base: TREE_BASE, existing: baseFiles.length, changed, deleted, added, spelling, treeNow: git("rev-parse", `HEAD:${DATA_DIR}`).slice(0, 12), treeBase: git("rev-parse", `${TREE_BASE}:${DATA_DIR}`).slice(0, 12) },
    engine, problems,
  };
}

export function protectedMarkdown(r: ProtectedReport): string {
  const L = [`# 보호 경로 — HEAD ${r.head.slice(0, 8)} + 작업 트리 · 엔진 기준 ${r.since}`, "", "| 경로 | 기대(INT-1) | 지금 | 작업 트리 변경 | 판정 |", "| --- | --- | --- | --- | --- |"];
  for (const t of r.trees) L.push(`| ${t.path} | ${t.want} | ${t.got} | ${t.dirty} | ${t.fix ? `예외 통과 — ${t.fix}` : t.ok ? "같음" : "**다름**"} |`);
  if (r.knowledge) L.push("", `knowledge-v5 한 줄 예외(INT-5.3): 기준 ${TREE_BASE}와 다른 파일 ${r.knowledge.files.length}(${r.knowledge.files.join(", ")}) · 새 파일 ${r.knowledge.untracked.length} · 고친 곳 ${r.knowledge.fixes}/${KNOWLEDGE_FIX.fixes} · 되돌리면 기준 blob과 같음 ${r.knowledge.back ? "예" : "**아니요**"} → ${r.knowledge.ok ? "통과" : "**실패**"}`);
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

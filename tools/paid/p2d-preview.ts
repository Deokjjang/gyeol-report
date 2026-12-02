/**
 * P2-D 판독본(P2-C2 답 3장 2, 호출 0): K1nm × P1 B를 고친 코드로 다시 엮어 바뀐 주제 넷 · 「한쪽 / 다른 쪽」이 남는 장면 줄 수를 보이고,
 * 상사-팀원 P4 × P2 B(와 받는 사람을 바꾼 A)에 역할 이름이 들어갔는지 보인다. 부모-자녀 나이 태그 표 · 장면별 역할 표 · 작가 입력이 바뀐 책도 싣는다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/p2d-preview.ts <기준일> <출력 md> <전 스냅 json> <후 스냅 json>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { AGE_TAGS, ROLE_ROWS } from "@/lib/paid/products/compat";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { writerKnowledge } from "@/lib/writer/publish";
import SCENES from "@/data/knowledge-v5/compat/scenes.json";

const [asOf, out, beforePath, afterPath] = process.argv.slice(2);
if (!asOf || !out || !beforePath || !afterPath) throw new Error("usage: p2d-preview.ts <기준일> <출력 md> <전 스냅> <후 스냅>");
type Snap = Record<string, { hash: string; chapters: string[]; system: string; user: string }>;
const before = JSON.parse(readFileSync(beforePath, "utf8")) as Snap, after = JSON.parse(readFileSync(afterPath, "utf8")) as Snap;
const k = loadKnowledge(), kv = writerKnowledge().version, dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
type PCard = { id: string; name: string; scenes?: string[] };
type Pay = { chapters: { n: number; title: string; cards: PCard[] }[] };
const SIDE = /한쪽|다른 쪽/, ROLE = /(?<![가-힣])(부모|자녀|상사|팀원|팀장)/;
/** 상담 장(장면 카드가 있는 장)의 주제 · 장면 줄. */
const consult = (user: string) => (JSON.parse(user) as Pay).chapters.flatMap(ch => ch.cards.filter(c => c.id.startsWith("q") && c.scenes?.length).map(c => ({ n: ch.n, title: ch.title.replace(/:.*$/, ""), lines: c.scenes! })));
const DB = (SCENES as unknown as { types: { type: string; topics: { key: string; label: string; scenes: { text: string; broad?: string }[] }[] }[] }).types;
const esc = (s: string) => s.replace(/\|/g, "/");
const BAND_KO: Readonly<Record<string, string>> = { adult: "19세 이상", minor: "18세 이하", all: "모두" };

const L: string[] = [`# P2-D 판독본 (호출 0, 기준일 ${asOf})`, "", "P2-C2 답 3장 2. 작가에게 실제로 가는 입력(run.ts와 같은 buildProductBook)을 고치기 전 코드(67e32202) 스냅과 맞댔다.", ""];

// 1. 궁합 두 권(+ 받는 사람 A)
const scene = (spec: string, who: string) => {
  const a = after[spec] ? consult(after[spec].user) : [], b = before[spec] ? consult(before[spec].user) : [];
  const count = (xs: typeof a) => ({ lines: xs.flatMap(x => x.lines).length, side: xs.flatMap(x => x.lines).filter(t => SIDE.test(t)).length, role: xs.flatMap(x => x.lines).filter(t => ROLE.test(t)).length, named: xs.flatMap(x => x.lines).filter(t => t.includes(who) || t.includes("당신")).length });
  const ca = count(a), cb = count(b);
  const R = [`- 장면 줄: 전 ${b.length ? `${cb.lines}줄 — 「한쪽 · 다른 쪽」 ${cb.side} · 역할 말(부모 · 자녀 · 상사 · 팀원) ${cb.role} · 이름(「${who}」 · 「당신」) ${cb.named}` : "(스냅 없음)"} → 후 ${ca.lines}줄 — 「한쪽 · 다른 쪽」 **${ca.side}** · 역할 말 ${ca.role} · 이름 ${ca.named}`, ""];
  if (b.length) R.push("| 장 | 전 주제 | 후 주제 |", "| --- | --- | --- |", ...Array.from({ length: Math.max(a.length, b.length) }, (_, i) => `| ${a[i]?.n ?? b[i]?.n} | ${b[i]?.title ?? ""} | ${a[i]?.title ?? ""}${a[i] && b[i] && a[i].title !== b[i].title ? " **(바뀜)**" : ""} |`), "");
  R.push("후 장면 줄(작가가 받는 글 그대로):", "");
  for (const x of a) R.push(`- ${x.n}. ${x.title}`, ...x.lines.map(t => `  - ${t}${SIDE.test(t) ? " **← 한쪽 · 다른 쪽**" : ""}`));
  if (b.length) { R.push("", "전 장면 줄:", ""); for (const x of b) R.push(`- ${x.n}. ${x.title}`, ...x.lines.map(t => `  - ${t}${SIDE.test(t) ? " ← 한쪽 · 다른 쪽" : ""}`)); }
  const sysA = after[spec]?.system.split("\n").filter(l => /역할이 정해진|누가 어느 쪽|한쪽/.test(l)) ?? [], sysB = before[spec]?.system.split("\n").filter(l => /역할이 정해진|누가 어느 쪽|한쪽/.test(l)) ?? [];
  R.push("", ...(before[spec] ? ["지침 줄(이 책 안내, 전 → 후):", "", ...sysB.filter(l => !sysA.includes(l)).map(l => `- 뺌: ${l}`), ...sysA.filter(l => !sysB.includes(l)).map(l => `- 넣음: ${l}`)] : ["지침 줄(이 책 안내, 후 — 전 스냅 없음):", "", ...sysA.filter(l => /역할이 정해진|누가 어느 쪽 」|어긋나면/.test(l)).map(l => `- ${l}`)]), "");
  return R;
};
const k1 = buildProductBook(parseProductSpec("compat-parentChild:K1nm:P1:B"), asOf, kv, dims);
L.push("## 1. 궁합 부모-자녀 K1nm × P1 B (미경 = 부모 · 측정 없음, 유나 = 자녀 · 받는 사람 · 27세)", "",
  "### 상담 주제 순위(후 — 자녀 19세 이상 주제만)", "", "| 순위 | 주제 | 나이 태그 | 근거 점수 | 글자 축 | 원국 관계 | DB 순서 | 고름 |", "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...(k1.topicRank ?? []).map((x, i) => `| ${i + 1} | ${x.label}(${x.key}) | ${BAND_KO[AGE_TAGS[x.key]?.band ?? ""] ?? "없음"} | ${x.score} | ${x.axes.join(" · ") || "—"} | ${x.relations.join(" · ") || "—"} | ${x.db} | ${x.picked ? "**고름**" : ""} |`),
  "", `- 빠진 주제(자녀 나이에 안 맞음): ${DB.find(t => t.type === "parentChild")!.topics.filter(t => !(k1.topicRank ?? []).some(x => x.key === t.key)).map(t => `${t.label}(${t.key}, ${BAND_KO[AGE_TAGS[t.key].band]})`).join(" · ")}`, "",
  "### 장면 줄", "", ...scene("compat-parentChild:K1nm:P1:B", "미경님"));
L.push("## 2. 궁합 상사-팀원 P4 × P2 B (태오 = 상사, 민재 = 팀원 · 받는 사람)", "", ...scene("compat-managerReport:P4:P2:B", "태오님"));
L.push("## 3. (참고) 상사-팀원 P4 × P2 A (받는 사람 = 상사 태오 — 「당신」이 상사 쪽으로 가는지)", "", ...scene("compat-managerReport:P4:P2:A", "민재님"));
L.push("## 4. (참고) 궁합 부모-자녀 K1 × P1 B (미경 측정 있음)", "", ...scene("compat-parentChild:K1:P1:B", "미경님"));

// 5. 나이 태그 표
const pc = DB.find(t => t.type === "parentChild")!.topics;
L.push("## 5. 부모-자녀 나이 태그 표 (Q1 — 주제 + 장면, AskUserQuestion 답)", "",
  "규칙: 자녀(B)의 기준일 만 나이 18세 이하 = 18세 이하, 19세 이상 = 19세 이상. 주제 태그가 그 나이(또는 모두)이고 그 나이(또는 모두) 장면이 2개 이상인 주제만 쓴다. 장면도 그 나이(또는 모두)만 쓴다. 태그가 없는 주제 · 장면은 쓰지 않는다. 데이터 `src/data/paid/compat-scenes.json` age.", "",
  "| 주제 | 주제 태그 | 장 이름(19세 이상 / 18세 이하) | 19세 이상 장면 | 18세 이하 장면 | 까닭 |", "| --- | --- | --- | --- | --- | --- |",
  ...pc.map(t => { const a = AGE_TAGS[t.key], fit = (b: string) => a.scenes.map((s, i) => (s === "all" || s === b ? i : -1)).filter(i => i >= 0); const ok = (b: "adult" | "minor") => a.band === "all" || a.band === b;
    return `| ${t.label}(${t.key}) | ${BAND_KO[a.band]} | ${ok("adult") ? a.label?.adult ?? t.label : "—"} / ${ok("minor") ? a.label?.minor ?? t.label : "—"} | ${ok("adult") ? fit("adult").join(" · ") : "—"} | ${ok("minor") ? fit("minor").join(" · ") : "—"} | ${(a as unknown as { why: string }).why} |`; }), "",
  "장면 번호별 태그(DB 구체 글):", "");
for (const t of pc) L.push(`- ${t.label}(${t.key}): ${t.scenes.map((s, i) => `${i} ${BAND_KO[AGE_TAGS[t.key].scenes[i]]} 「${s.text.slice(0, 34)}…」`).join(" / ")}`);
L.push("", "- 답의 「휴대폰 · 친구」(18세 이하)는 DB에 따로 된 주제가 없다 — 집 규칙 1(휴대폰 사용 시간) · 2(친구를 데려와 자고 가기) 장면에 있다. 새 장면은 만들지 않았다.", "");

// 6. 역할 표
L.push("## 6. 장면별 역할 표 (Q2 — AskUserQuestion 답 「장면별 역할 표」)", "",
  "같은 장면의 구체 글(text)에서 누가 무엇을 하는지 읽어, DB 일반화 글(broad)의 「한쪽 · 다른 쪽」을 역할 말로 바꿨다. 편집 단계에서 역할 말을 이름으로 바꿔 넘긴다. 역할 말이 처음부터 있는 부모-자녀 21줄은 표에 없다(역할 말만 이름으로).", "");
for (const cat of ["parentChild", "managerReport"] as const) {
  const rows = Object.entries(ROLE_ROWS[cat]!).flatMap(([topic, rs]) => rs.map(r => ({ topic, ...r })));
  L.push(`### ${cat === "parentChild" ? "부모-자녀" : "상사-팀원"} ${rows.length}줄`, "", "| 장면 | 구체 글(DB text) | 일반화 글(DB broad) | 역할 표(to) |", "| --- | --- | --- | --- |",
    ...rows.map(r => `| ${r.topic}[${r.i}] | ${esc(DB.find(t => t.type === cat)!.topics.find(t => t.key === r.topic)!.scenes[r.i].text)} | ${esc(r.from)} | ${esc(r.to)} |`), "");
}

// 7. 작가 입력이 바뀐 책
L.push("## 7. 작가 입력이 바뀐 책 (전 스냅 → 후 스냅, 같은 명세)", "", "| 명세 | 재료(user) | 지침(system) | 장 목록 | 까닭 |", "| --- | --- | --- | --- | --- |");
for (const s of Object.keys(before)) {
  const x = before[s], y = after[s]; if (!y) continue;
  const u = x.user !== y.user, sy = x.system !== y.system, ch = JSON.stringify(x.chapters) !== JSON.stringify(y.chapters);
  if (!u && !sy && !ch) continue;
  const why = s.startsWith("compat-parentChild") ? "나이 태그 · 역할 이름 · 지침 줄" : s.startsWith("compat-managerReport") ? "역할 이름 · 지침 줄" : "측정 카드 1인칭 정리";
  L.push(`| \`${s}\` | ${u ? "바뀜" : "같음"} | ${sy ? "바뀜" : "같음"} | ${ch ? "바뀜" : "같음"} | ${why} |`);
}
L.push("", `- 바뀌지 않은 책: ${Object.keys(before).filter(s => after[s] && before[s].user === after[s].user && before[s].system === after[s].system).length}권(지침 판 v11 → v12는 입력 해시에만 들어간다).`, "");
writeFileSync(out, L.join("\n") + "\n");
console.log(`→ ${out}`);

/**
 * S5-A 검수 목록(호출 0): ① period 편인 초안 + 검수 안 된 5개(비견 · 겁재 · 식신 · 편재 · 정재) ② K6 · D6로 새로 쓰는 지도 뱅크 문장 ③ K3 성별 조건 목록.
 * 데이터 파일에서 그대로 뽑는다. 검수 결과는 src/data/paid/reviewed.json에 키로 넣는다(paid:period:<십성> · bank:<칸>).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/s5a-review-list.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import PERIOD from "@/data/paid/knowledge/period.json";
import GENDER from "@/data/paid/gender-love.json";
import LINES from "@/data/paid/measure-lines.json";
import { REVIEWED_KEYS } from "@/lib/paid/review";

const OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01", "S5-A");
mkdirSync(OUT, { recursive: true });
const KO: Record<string, string> = { 比肩: "비견", 劫財: "겁재", 食神: "식신", 傷官: "상관", 偏財: "편재", 正財: "정재", 偏官: "편관", 正官: "정관", 偏印: "편인", 正印: "정인" };
const DOM: Record<string, string> = { work: "일", money: "돈", study: "공부", love: "연애", marriage: "결혼", relationships: "관계", alone: "혼자" };
const REQ = (r: { relationship: string }) => (r.relationship === "any" ? "" : r.relationship === "married" ? " (기혼만)" : " (미혼만)");
const gender = new Map((GENDER as { items: { text: string; gender: string }[] }).items.map(x => [x.text, x.gender]));
type Layer = { periodShadow: string; periodScenes: Record<string, { text: string; requires: { relationship: string } }[]> };
const items = (PERIOD as unknown as { items: { tenGod: string; major: Layer; annual: Layer }[] }).items;
const L = ["# S5-A 검수 목록 (호출 0)", "", "검수 통과분은 `src/data/paid/reviewed.json`에 키로 넣는다. 넣기 전까지 작가에게는 그 카드의 이름 · 근거 줄만 간다.", "",
  "## ① period(대운 · 세운 층) — 편인 초안 + 검수 안 된 5개", "", "- 편인은 이 창에서 쓴 초안(API 아님)이다. 나머지 5개는 credit-1130 초안 그대로다.", "- 「성별」 표시 줄은 K3로 그 성별에게만 간다(관성 = 여성 · 재성 = 남성 명조에서 상대 별).", ""];
for (const it of items.filter(x => !REVIEWED_KEYS.has(`paid:period:${x.tenGod}`))) {
  L.push(`### ${KO[it.tenGod]}(${it.tenGod}) — 키 \`paid:period:${it.tenGod}\`${it.tenGod === "偏印" ? " · **새 초안**" : ""}`, "");
  for (const [layer, name] of [["major", "대운 층"], ["annual", "세운 층"]] as const) {
    const l = it[layer];
    L.push(`**${name}**`, "", `- 그림자: ${l.periodShadow}`);
    for (const [d, list] of Object.entries(l.periodScenes)) for (const s of list) L.push(`- ${DOM[d] ?? d}${REQ(s.requires)}: ${s.text}${gender.has(s.text) ? ` **[성별: ${gender.get(s.text) === "FEMALE" ? "여성만" : "남성만"}]**` : ""}`);
    L.push("");
  }
}
L.push("## ② 지도 뱅크 문장(K6 · D6로 새로 씀)", "", "- 「하나가 가운데」일 때 전에는 「~에 가까워요」(유형 이름만 선 문장)를 만들었다. 이제 그 유형의 뱅크 장면 문장을 쓴다 — 지금 P1 · P2 · P4가 쓰는 칸.", "");
const focus = (LINES as unknown as { maps: { focus: Record<string, { name: string; text: { text: string; from: string } | null }> } }).maps.focus;
for (const k of ["aggressive", "defensive"]) { const f = focus[k]; if (f.text) L.push(`- \`bank:${f.text.from}\` — ${f.name}: ${f.text.text}`); }
L.push("", "## ③ K3 성별 조건 목록 — `src/data/paid/gender-love.json` 13건", "", "후보 찾기: `python3 tools/paid/k3-gender-scan.py` — 관성 · 재성 항목의 연애 글 68건 중 상대(끌림 · 인연 · 배우자)를 읽는 13건을 골랐다. 나머지 55건은 「연애할 때 나는 어떻다」 자기 성향 장면이라 성별과 상관없다.", "", "| 성별 | 묶음 | 출처 | 글 |", "| --- | --- | --- | --- |",
  ...(GENDER as { items: { text: string; gender: string; group: string; source: string }[] }).items.map(x => `| ${x.gender === "FEMALE" ? "여성만" : "남성만"} | ${x.group} | ${x.source} | ${x.text} |`), "");
writeFileSync(join(OUT, "review-list.md"), L.join("\n"));
console.log(L.length, "lines");

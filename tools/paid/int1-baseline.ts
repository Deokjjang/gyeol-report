/**
 * INT-1 기준선(호출 0) — 시안 두 권(유나 P1 · 민재 P2)의 해석 원칙 검사 수를 장마다 적는다. 관문이 아니다(INT-4 · R-2 뒤 관문으로 올림).
 *  - 글 검사: tools/paid/v2-mat31-check.ts mat31Book(annualCheck → interpRules — 브리프 · 코드 글 포함).
 *  - 글 / 그림 비율: tools/paid/int1-ratio.ts가 남긴 <폴더>/ratio.json이 있으면 장마다 붙인다(없으면 빈칸).
 *  - 패턴 조사: 처방 패턴 표(PRESCRIPTION)를 재료 전체에 돌려 「쓰는 법 · 조언」 잡힘 비율과 그 밖 종류에서 걸린 수(오탐 후보)를 낸다.
 * LAY-1: 차례 v2(그리지 않는 장 3 · 5 · 7은 표에서 뺌) · 소제목 수 · 장마다 본문 시각 자료 수(ratio.json — 1개 넘으면 오류를 문제 목록에 더함) · 글 안 점 기호 · 결론 줄 CSS 굵게(화면 굵기) 열.
 *  ratio.json이 INT-1 판(시각 자료 · 소제목 · 굵기 값 없음)이면 그 열은 빈칸.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/int1-baseline.ts --out <폴더> [--label LAY-1]   →   <폴더>/baseline.json · <폴더>/baseline.md
 * 고객의 한 줄은 출력하지 않는다(annualCheck가 한 줄 들어간 칸의 문장을 뗀다 — 시안 칸에는 한 줄이 없다).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { mat31Book } from "./v2-mat31-check";
import { materials } from "@/lib/paid/v2/materials";
import { HEDGE_CAP, PRESCRIPTION, prescriptionHits, sentencesOf, visualProblems, type ChapterMetrics, type InterpProblem } from "@/lib/paid/v2/interpRules";
import type { RatioRow } from "./int1-ratio";

const PEOPLE = { P1: "유나(직장인 · 솔로)", P2: "민재(프리랜서 · 기혼)" } as const;
type Person = keyof typeof PEOPLE;
const pct = (v: number | undefined | null) => (v === undefined || v === null ? "—" : `${(v * 100).toFixed(1)}%`);

function corpus() {
  const m = materials(), rows: { kind: string; n: number; hard: number; soft: number }[] = [], fp: { id: string; kind: string; pat: string; text: string }[] = [];
  const kinds = [...new Set(m.units.map(u => u.kind))];
  for (const k of kinds) {
    const us = m.units.filter(u => u.kind === k);
    let hard = 0, soft = 0;
    for (const u of us) {
      const hs = sentencesOf(u.text).flatMap(prescriptionHits);
      if (hs.some(h => h.grade === "오류")) hard++; else if (hs.length) soft++;
      if (k !== "쓰는 법" && hs.length) fp.push({ id: u.id, kind: k, pat: [...new Set(hs.map(h => h.id))].join(" · "), text: u.text });
    }
    rows.push({ kind: k, n: us.length, hard, soft });
  }
  // 타로: 조언 칸(쓰는 법) · 그 밖 칸.
  let advN = 0, advHard = 0, advSoft = 0, othN = 0, othHit = 0;
  const tfp: { id: string; pat: string; text: string }[] = [];
  for (const c of m.tarot) for (const side of ["upright", "reversed"] as const) for (const [f, t] of Object.entries(c[side])) {
    const hs = sentencesOf(t).flatMap(prescriptionHits);
    if (f === "advice") { advN++; if (hs.some(h => h.grade === "오류")) advHard++; else if (hs.length) advSoft++; }
    else { othN++; if (hs.length) { othHit++; tfp.push({ id: `t1.${c.n}.${side}.${f}`, pat: [...new Set(hs.map(h => h.id))].join(" · "), text: t }); } }
  }
  const byPat = PRESCRIPTION.map(p => ({ id: p.id, grade: p.grade, use: m.units.filter(u => u.kind === "쓰는 법" && sentencesOf(u.text).some(s => prescriptionHits(s).some(h => h.id === p.id))).length, other: fp.filter(x => x.pat.split(" · ").includes(p.id)).length }));
  return { rows, fp, tarot: { advN, advHard, advSoft, othN, othHit, fp: tfp }, byPat };
}

function main() {
  const a = process.argv.slice(2), out = a.includes("--out") ? a[a.indexOf("--out") + 1] : null, label = a.includes("--label") ? a[a.indexOf("--label") + 1] : "INT-1";
  if (!out) throw new Error("--out <폴더>");
  const ratioFile = join(out, "ratio.json");
  const ratio = existsSync(ratioFile) ? (JSON.parse(readFileSync(ratioFile, "utf8")) as { at: string; viewport: string; rows: Record<Person, RatioRow[]> }) : null;
  const head = execSync("git rev-parse --short=8 HEAD").toString().trim();
  const books = Object.fromEntries((Object.keys(PEOPLE) as Person[]).map(p => {
    const x = mat31Book(p), r = ratio?.rows[p] ?? [];
    const chapters = x.interp.chapters.filter(c => c.drawn).map(c => { const z = r.find(y => y.n === c.n) ?? null; return { ...c, visuals: z?.dom.visuals ?? null, ratio: z }; });
    // 시각 자료 수는 화면 측정(ratio.json)에서 — 1개 넘는 장은 오류로 문제 목록에 더한다(INT-1 판 ratio.json에는 값이 없다).
    const vis = r.some(z => z.dom.visuals !== undefined) ? visualProblems(r.map(z => ({ n: z.n, visuals: z.dom.visuals ?? 0 }))) : [];
    return [p, { chars: x.chars, gate: x.problems.length + x.brief.length, problems: [...x.interp.problems, ...vis], chapters }];
  })) as Record<Person, { chars: number; gate: number; problems: readonly InterpProblem[]; chapters: (ChapterMetrics & { ratio: RatioRow | null })[] }>;
  const cp = corpus();
  writeFileSync(join(out, "baseline.json"), JSON.stringify({ at: new Date().toISOString(), label, head, hedgeCap: HEDGE_CAP, ratioAt: ratio?.at ?? null, viewport: ratio?.viewport ?? null, books, corpus: cp }, null, 2));

  const L: string[] = [];
  L.push(`# ${label} 기준선 — 시안 두 권 · ${head} (호출 0)`, "", `- 관문 아님(INT-4 · R-2 뒤 관문으로 올림). 기존 관문(칸 · 사실 · 4층 · 책 안 규칙 · 고객 글 분리 · 브리프) 문제 수: ${(Object.keys(PEOPLE) as Person[]).map(p => `${PEOPLE[p]} ${books[p].gate}`).join(" · ")}`, `- 비율: ${ratio ? `${ratio.viewport} · ${ratio.at}` : "ratio.json 없음"}`, "");
  for (const p of Object.keys(PEOPLE) as Person[]) {
    const b = books[p], g = (k: string) => b.problems.filter(q => q.grade === k).length;
    const groups = [...new Set(b.problems.map(q => q.group))].map(k => `${k} ${b.problems.filter(q => q.group === k && q.grade === "오류").length}/${b.problems.filter(q => q.group === k && q.grade === "경고").length}`).join(" · ");
    L.push(`## ${p} ${PEOPLE[p]} — 생성 글 ${b.chars.toLocaleString()}자 · 오류 ${g("오류")} · 경고 ${g("경고")}`, "", `묶음별(오류/경고): ${groups}`, "");
    L.push("| 장 | 구간 | 글자 | 문장 | 니다 · 해요 · 밖 | 니다 비율 | 처방 문장(오류+경고) | 해 볼 것 칸 | 굵게(검사) · 화면 strong · 밑줄 | 결론 줄 · CSS 굵게 | 소제목 | 시각 자료 | 점 기호 | ~일 수도 · ~기 쉬워요 | 좋은 면 · 그늘 | 고른 쓰는 법 | 글 ÷ 장 | 글+그림 안 글 | 글 ÷ 내용 | 그림 ÷ 장 | 코드 글 니다 · 밖 |",
      "| --- | --- | ---: | ---: | --- | ---: | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |");
    for (const c of b.chapters) {
      const r = c.ratio, s = c.sentences, d = r?.dom;
      L.push(`| ${c.n} ${c.name} | ${c.section} | ${c.chars} | ${s} | ${c.nida} · ${c.haeyo} · ${c.other} | ${s ? pct(c.nida / s) : "—"} | ${c.prescription}+${c.prescriptionSoft} | ${c.tipSlots} | ${c.bold} · ${d?.strong ?? "—"} · ${c.under} | ${d?.leads ?? "—"} · ${d ? d.leadsBold ?? d.leads : "—"} | ${d?.subs ?? "—"} | ${c.visuals ?? "—"} | ${c.dots} | ${c.hedge} | ${c.light ?? "—"} · ${c.shade ?? "—"} | ${c.pickedUse ?? "—"} | ${pct(r?.text)}${r?.inTarget === false ? " ✗" : r?.inTarget ? " ✓" : ""} | ${pct(r?.textInner)} | ${pct(r?.ofContent)} | ${pct(r?.figure)} | ${c.fixedNida} · ${c.fixedOther} |`);
    }
    const sum = (k: keyof ChapterMetrics) => b.chapters.reduce((n, c) => n + (Number(c[k]) || 0), 0);
    L.push(`| 합 | | ${sum("chars")} | ${sum("sentences")} | ${sum("nida")} · ${sum("haeyo")} · ${sum("other")} | ${pct(sum("nida") / Math.max(1, sum("sentences")))} | ${sum("prescription")}+${sum("prescriptionSoft")} | ${sum("tipSlots")} | ${sum("bold")} · · ${sum("under")} | | | ${sum("visuals")} | ${sum("dots")} | ${sum("hedge")} | | ${sum("pickedUse")} | | | | | ${sum("fixedNida")} · ${sum("fixedOther")} |`, "");
    L.push(`<details><summary>${p} 문제 목록(오류 · 경고)</summary>`, "");
    for (const q of b.problems) L.push(`- ${q.grade} · ${q.group} · ${q.rule} · ch${q.ch} · \`${q.path}\` · ${q.why}${q.sentence ? ` | ${q.sentence}` : ""}`);
    L.push("", "</details>", "");
  }
  L.push("## 패턴 조사 — 재료 전체에 처방 패턴 표를 돌림", "", "| 재료 종류 | 단위 | 오류 패턴 걸림 | 경고 패턴만 | 걸린 비율 |", "| --- | ---: | ---: | ---: | ---: |");
  for (const r of cp.rows) L.push(`| ${r.kind} | ${r.n} | ${r.hard} | ${r.soft} | ${pct((r.hard + r.soft) / r.n)} |`);
  L.push(`| 타로 조언 칸 | ${cp.tarot.advN} | ${cp.tarot.advHard} | ${cp.tarot.advSoft} | ${pct((cp.tarot.advHard + cp.tarot.advSoft) / cp.tarot.advN)} |`, `| 타로 그 밖 칸 | ${cp.tarot.othN} | ${cp.tarot.othHit} | — | ${pct(cp.tarot.othHit / cp.tarot.othN)} |`, "");
  L.push("| 패턴 | 등급 | 쓰는 법에서 잡음 | 그 밖 종류에서 걸림 |", "| --- | --- | ---: | ---: |", ...cp.byPat.map(p => `| ${p.id} | ${p.grade} | ${p.use} | ${p.other} |`), "");
  L.push("<details><summary>쓰는 법 밖 종류에서 걸린 단위(오탐 후보 · 재료 꼴 위반 후보)</summary>", "", ...cp.fp.map(x => `- ${x.kind} · \`${x.id}\` · ${x.pat} | ${x.text}`), ...cp.tarot.fp.map(x => `- 타로 · \`${x.id}\` · ${x.pat} | ${x.text}`), "", "</details>", "");
  writeFileSync(join(out, "baseline.md"), L.join("\n"));
  console.log(L.slice(0, 60).join("\n"));
}
if (process.argv[1]?.endsWith("int1-baseline.ts")) main();

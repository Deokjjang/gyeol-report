/**
 * P-2 판독본(호출 0, S5-E 답 3장 · PAID-PLAN v2 「P-2 경우 목록」): 가상 인물 변형으로 경우마다 작가 입력을 풀어 쓰고,
 * 기준 책과 무엇이 바뀌는지(장 · 안내 줄 · 카드 · 판정 · 결과지 줄) 맞대어 보인다. 작가는 부르지 않는다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/p2-preview.ts [기준일 2026-12-02] [보고 폴더 P2-A | P2-B] [전 스냅 json]
 * 쓰기: ~/Desktop/gyeol-review/paid-01/<보고 폴더>/preview/*.md — 경우마다 한 파일 + README(경우 표) + 궁합 7유형 표.
 * P2-B(P2-A 답 「다음」 1): 경우 넷(연애 P3 · 부모-자녀 K1 측정 없음 × P1 B · 연인 P1 × P2nm · 종합 P1nm) + 궁합 상담 주제 순위 표.
 *   전 스냅(book-snap.ts로 코드 고치기 전에 뜬 것)을 넘기면 경우마다 「P2-A → P2-B」(같은 명세, 코드 전후) 차이가 붙는다.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadKnowledge } from "@/lib/brief/knowledge";
import type { CompatCategory } from "@/lib/compat/score";
import { SETTINGS } from "@/lib/paid/book";
import { checkBook } from "@/lib/paid/check";
import { carefulTopics, firmJudgements } from "@/lib/paid/edit";
import { ALL_PEOPLE, findPerson, type PaidPerson } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec, type ProductBook } from "@/lib/paid/products/books";
import { COMPAT_TYPE_KO } from "@/lib/paid/products/compat";
import { PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { firmContra, inputChecks } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";
import { worstCost } from "../llm/budget";
import { renderPreview } from "./preview-render";
import { mockManuscript } from "./run";

const asOf = process.argv[2] ?? "2026-12-02";
const STAGE = process.argv[3] ?? "P2-A", OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01", STAGE, "preview");
mkdirSync(OUT, { recursive: true });
const k = loadKnowledge(), kv = writerKnowledge().version;
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));

// 도구 안 변형(맞대기 기준용 — 상품 명세 인물 목록에는 넣지 않는다).
const P = (id: string) => findPerson(id)!;
const LOCAL: readonly PaidPerson[] = [
  { ...P("P3"), id: "P3t", birth: { ...P("P3").birth, time: "12:00" }, note: "P3 서윤 · 맞대기 기준: 시간 12:00을 넣은 경우" },
  { ...P("P4"), id: "P4kr", birth: { ...P("P4").birth, place: P("P1").birth.place }, note: "P4 태오 · 맞대기 기준: 같은 날 · 시각을 서울 출생으로" },
];
const find = (id: string) => LOCAL.find(p => p.id === id) ?? findPerson(id);
const cache = new Map<string, ProductBook>();
const book = (spec: string) => { let b = cache.get(spec); if (!b) { b = buildProductBook(parseProductSpec(spec, find), asOf, kv, dims, find); cache.set(spec, b); } return b; };

const ROMANCE = /애정|데이트|연애|연인|설렘|스킨십|기념일|사랑|고백|커플|애인|남자친구|여자친구/g;
const ROLE = ["연인", "부부", "배우자", "남편", "아내", "부모", "자녀", "엄마", "아빠", "딸", "아들", "동료", "상사", "팀원", "후배", "선배", "사업", "동업", "파트너", "친구", "가족"] as const;
const clip = (s: string, n = 180) => (s.length > n ? `${s.slice(0, n)}…` : s);
const payloadOf = (b: ProductBook) => b.input.payload as { chapters: { n: number; title: string; questions: string[]; notes?: string[]; cards: Record<string, unknown>[]; judgements: unknown[] }[] };
const addendumOf = (b: ProductBook) => b.input.system.slice(PAID_WRITER_SYSTEM.length);
const setDiff = <T>(a: readonly T[], b: readonly T[]) => { const B = new Set(b); return a.filter(x => !B.has(x)); };
const keyGroup = (key: string) => key.replace(/:[^:]*$/, ":…");
const groupCount = (keys: readonly string[]) => [...keys.reduce((m, x) => m.set(keyGroup(x), (m.get(keyGroup(x)) ?? 0) + 1), new Map<string, number>())].map(([g, n]) => (n > 1 ? `${g}×${n}` : keys.find(x => keyGroup(x) === g)!)).join(" · ");
const worst = (b: ProductBook) => worstCost({ provider: "anthropic", model: SETTINGS.C4.model, system: b.input.system, user: b.input.user, maxOutputTokens: b.maxTokens });

type Scan = { readonly label: string; readonly re: RegExp };
type Case = { readonly file: string; readonly group: string; readonly title: string; readonly spec: string; readonly base?: string; readonly scans?: readonly Scan[]; readonly show?: (b: ProductBook) => string[] };

/** 빈 재료: 장에 카드도 판정도 없거나, 넘어가는 카드가 모두 이름 · 근거 줄뿐(검수 전 · brief)인 장. */
function emptyMaterial(b: ProductBook): string[] {
  const out: string[] = [];
  for (const ch of payloadOf(b).chapters) {
    const rich = ch.cards.filter(c => ["meaning", "good", "scenes", "lines", "overuse", "image", "hidden", "glyph"].some(f => f in c));
    if (!ch.cards.length && !ch.judgements.length) out.push(`${ch.n}장 「${ch.title}」 카드 0 · 판정 0`);
    else if (ch.cards.length && !rich.length && !ch.judgements.length) out.push(`${ch.n}장 「${ch.title}」 카드 ${ch.cards.length}개가 모두 이름 · 근거 줄뿐`);
  }
  return out;
}
function blockCandidates(b: ProductBook, c: Case): string[] {
  const pre = inputChecks(b.input.payload, firmContra(b.m)), mock = checkBook(mockManuscript(b.plan), b.m, b.plan);
  const pl = JSON.stringify(b.input.payload), add = addendumOf(b);
  const L = [`- 작가 입력 검사(C24 · C25 · F3): ${pre.length ? pre.map(f => `${f.id} ${f.path} ${clip(f.detail, 120)}`).join(" / ") : "0"}`,
    `- 가짜 원고 차단 후보: ${mock.blocking}${Object.keys(mock.byId).length ? ` ${JSON.stringify(mock.byId)}` : ""}`,
    `- 빈 재료: ${emptyMaterial(b).join(" / ") || "없음"}`,
    `- 검수 전 글감(이름 · 근거 줄만 감): ${b.m.cards.filter(x => x.draft).map(x => `${x.key}(${x.name})`).join(" · ") || "없음"}`];
  for (const s of c.scans ?? []) {
    const hits = [...pl.matchAll(new RegExp(s.re.source, "g"))].map(m => clip(pl.slice(Math.max(0, m.index! - 40), m.index! + m[0].length + 40).replace(/\\"/g, "\""), 130));
    const addHits = [...add.matchAll(new RegExp(s.re.source, "g"))].length;
    L.push(`- 찾기 「${s.label}」: 재료 ${hits.length}${hits.length ? ` — ${hits.slice(0, 6).map(h => `「${h}」`).join(" / ")}${hits.length > 6 ? " …" : ""}` : ""} · 이 책 안내(덧붙임) ${addHits}`);
  }
  return L;
}
function diffLines(base: ProductBook, b: ProductBook): string[] {
  const chT = (x: ProductBook) => x.plan.map(p => p.title), notes = (x: ProductBook) => x.plan.flatMap(p => [...p.questions.map(q => `[${p.id}] 질문: ${q}`), ...p.notes.map(n => `[${p.id}] ${n}`)]);
  const sys = (x: ProductBook) => x.input.system.split("\n").filter(l => l.trim()), sheet = (x: ProductBook) => x.sheet.join("\n").split("\n").filter(l => l.trim());
  const keys = (x: ProductBook) => x.m.cards.map(c => c.key), jd = (x: ProductBook) => x.m.judgements.map(j => `${j.kind} ${j.axisName}`);
  const L = [`- 장: ${base.plan.length} → ${b.plan.length}${setDiff(chT(base), chT(b)).length ? ` · 빠지는 장: ${setDiff(chT(base), chT(b)).join(" / ")}` : ""}${setDiff(chT(b), chT(base)).length ? ` · 더해지는 장: ${setDiff(chT(b), chT(base)).join(" / ")}` : ""}`,
    `- 카드: ${base.m.cards.length} → ${b.m.cards.length}(검수 전 ${base.m.cards.filter(c => c.draft).length} → ${b.m.cards.filter(c => c.draft).length})${setDiff(keys(base), keys(b)).length ? ` · 빠지는 카드: ${groupCount(setDiff(keys(base), keys(b)))}` : ""}${setDiff(keys(b), keys(base)).length ? ` · 더해지는 카드: ${groupCount(setDiff(keys(b), keys(base)))}` : ""}`,
    `- 판정: ${base.m.judgements.length} → ${b.m.judgements.length}${setDiff(jd(base), jd(b)).length ? ` · 빠짐: ${setDiff(jd(base), jd(b)).join(" · ")}` : ""}${setDiff(jd(b), jd(base)).length ? ` · 더해짐: ${setDiff(jd(b), jd(base)).join(" · ")}` : ""}`,
    `- 확실한 결: ${firmJudgements(base.m).map(j => j.axisName).join(" · ") || "없음"} → ${firmJudgements(b.m).map(j => j.axisName).join(" · ") || "없음"} · 조심할 주제 수 ${carefulTopics(base.m).length} → ${carefulTopics(b.m).length}`,
    `- 작가 입력: 지침 ${base.input.system.length.toLocaleString()} → ${b.input.system.length.toLocaleString()}자 · 재료 ${base.input.user.length.toLocaleString()} → ${b.input.user.length.toLocaleString()}자 · 권당 최악 $${worst(base).toFixed(3)} → $${worst(b).toFixed(3)}`];
  const block = (label: string, minus: readonly string[], plus: readonly string[]) => { if (!minus.length && !plus.length) return; L.push("", `**${label}** (− 기준에만 · + 이 경우에만)`, "", ...minus.map(x => `- − ${clip(x, 240)}`), ...plus.map(x => `- + ${clip(x, 240)}`)); };
  block("지침 줄", setDiff(sys(base), sys(b)), setDiff(sys(b), sys(base)));
  // 장마다 돌려 배정하는 줄(여는 꼴 · 첫 장면 장소)은 장이 하나 빠지면 뒤가 다 밀린다 — 수만 적는다.
  const ROT = /^\[[^\]]+\] (여는 꼴|첫 장면 장소):/, nm = setDiff(notes(base), notes(b)), np = setDiff(notes(b), notes(base));
  block("장 질문 · 노트", nm.filter(x => !ROT.test(x)), np.filter(x => !ROT.test(x)));
  const rot = nm.filter(x => ROT.test(x)).length + np.filter(x => ROT.test(x)).length;
  if (rot) L.push("", `- (여는 꼴 · 첫 장면 장소 배정 줄 ${rot}개가 장 순서 따라 바뀜 — 목록 생략)`);
  block("결과지 줄", setDiff(sheet(base), sheet(b)), setDiff(sheet(b), sheet(base)));
  return L;
}

/** 경계 줄이 6종 결과지에 모두 같은 자리(원국 아래)로 가는지. */
const boundaryLines = (id: string) => [`comprehensive:${id}`, `career:${id}`, `love:${id}`, `compat-love:${id}:P2:A`, `annual:${id}:2027`, `major:${id}`].map(s => { const x = book(s); return `- ${s}: 원국 아래 줄 ${x.m.time.chartLines.length ? x.m.time.chartLines.map(l => `「${l}」`).join(" ") : "없음"} · 결과지에 ${x.m.time.chartLines.every(l => x.sheet.join("\n").includes(l)) ? "있음" : "없음"} · 작가 입력에 「경계」 ${(JSON.stringify(x.input.payload).match(/경계/g) ?? []).length}`; });
const PAIR_SCAN: Scan = { label: "애정 · 데이트 말", re: ROMANCE };
const P2A_CASES: Case[] = [
  ...([["marriage", "P1", "P2", "A"], ["parentChild", "K1", "P1", "B"], ["coworker", "P1", "P2", "A"], ["managerReport", "P4", "P2", "B"], ["businessPartner", "P2", "P4", "A"], ["friendship", "P1", "P2", "A"]] as const).map(([cat, a, b, r], i): Case => ({
    file: `1${"abcdef"[i]}-궁합-${cat}.md`, group: "궁합 연인 외 6유형", title: `궁합(${COMPAT_TYPE_KO[cat as CompatCategory]}) ${a}×${b} 받는 사람 ${r}`, spec: `compat-${cat}:${a}:${b}:${r}`, base: `compat-love:${a}:${b}:${r}`,
    scans: cat === "marriage" ? [] : [PAIR_SCAN] })),
  ...["comprehensive", "career", "love", "compat-friendship", "annual", "major"].map((kind, i): Case => {
    const spec = kind === "compat-friendship" ? "compat-friendship:P3:P1:A" : kind === "annual" ? "annual:P3:2027" : `${kind}:P3`;
    return { file: `2${"abcdef"[i]}-시간모름-${kind}-P3.md`, group: "시간 모름(P3)", title: `${kind} · P3 서윤 시간 모름`, spec, base: spec.replace(/P3/, "P3t"),
      scans: [{ label: "시주 · 태어난 시", re: /시주|태어난 시|출생 시|시간대|시진/ }, { label: "자미 · 명궁 · 명반", re: /자미|명궁|명반|[가-힣]{1,3}궁\b/ }] };
  }),
  { file: "3-여성연애-love-P1.md", group: "여성 연애(배우자 별 = 관성)", title: "연애 · 결혼 · 자녀 · P1 유나(여성)", spec: "love:P1", base: "love:P2",
    show: b => b.m.cards.filter(c => /^p5:(spouse|child)/.test(c.key)).map(c => `- ${c.key}: ${c.name} — ${clip(c.where, 200)}`),
    scans: [{ label: "재성을 배우자 별로", re: /배우자 별[^"]{0,30}재성|재성[^"]{0,10}배우자 별/ }] },
  { file: "4a-출생지모름-P1u.md", group: "출생지", title: "종합 · P1 유나 출생지 모름(127.5° 기본)", spec: "comprehensive:P1u", base: "comprehensive:P1",
    show: b => [...b.m.time.chartLines.map(l => `- 원국 아래 줄: ${l}`), ...b.m.time.notes.map(l => `- 시간 노트: ${l}`)], scans: [{ label: "서울 · 출생지 단정", re: /서울|출생지|태어난 곳/ }] },
  { file: "4b-해외출생-P4.md", group: "출생지", title: "종합 · P4 태오 해외 출생(로스앤젤레스)", spec: "comprehensive:P4", base: "comprehensive:P4kr",
    show: b => [...b.m.time.chartLines.map(l => `- 원국 아래 줄: ${l}`), ...b.m.time.notes.map(l => `- 시간 노트: ${l}`)], scans: [{ label: "한국 · 서울 단정", re: /서울|한국 시각|한국에서 태어/ }] },
  { file: "5a-친구답0-P1f0.md", group: "측정", title: "종합 · P1 유나 친구 답 0", spec: "comprehensive:P1f0", base: "comprehensive:P1",
    scans: [{ label: "친구 · 남이 본 말", re: /친구들|남이 본|친구 \d+명|다른 사람이 본|서로 본/ }] },
  { file: "5b-친구답부족-P1few.md", group: "측정", title: "종합 · P1 유나 친구 1명 · 면마다 답 2개", spec: "comprehensive:P1few", base: "comprehensive:P1",
    scans: [{ label: "친구 · 남이 본 말", re: /친구들|남이 본|친구 \d+명|다른 사람이 본/ }] },
  { file: "5c-시진경계-시주-P1b.md", group: "측정 · 시진 경계", title: "종합 · P1 유나 09:05(시주만 갈리는 경계)", spec: "comprehensive:P1b", base: "comprehensive:P1",
    show: () => boundaryLines("P1b"), scans: [{ label: "경계 · 시주가 다를 수 있음", re: /경계|다르게 나올 수/ }] },
  { file: "5d-시진경계-일주-P2b.md", group: "측정 · 시진 경계", title: "종합 · P2 민재 23:20(일주 · 시주가 갈리는 경계)", spec: "comprehensive:P2b", base: "comprehensive:P2",
    show: () => boundaryLines("P2b"), scans: [{ label: "경계 · 일주가 다를 수 있음", re: /경계|다르게 나올 수/ }] },
  { file: "6-상대측정없음-P2nm.md", group: "궁합 상대 측정 없음(결정 2)", title: "궁합(연인) P1 유나 받음 · 상대 P2 민재 측정 없음", spec: "compat-love:P1:P2nm:A", base: "compat-love:P1:P2:A",
    scans: [{ label: "상대 측정 % · 상대 MBTI", re: /민재님[^"]{0,30}\d+%|ISTJ/ }] },
  { file: "7-MBTI없음-P1nm.md", group: "MBTI 없음(결정 7)", title: "종합 · P1 유나 MBTI 입력 없음", spec: "comprehensive:P1nm", base: "comprehensive:P1",
    scans: [{ label: "MBTI 유형 · 글자", re: /ENFP|MBTI|[EI][NS][FT][JP]/ }] },
];

// ── P2-B ──
/** 뽑힌 주제보다 위인데 안 뽑힌 주제: 근거가 어느 뽑힌 주제 안에 다 드는지(compat.ts 건너뛰기 규칙과 같은 셈). */
function skipWhy(r: NonNullable<ProductBook["topicRank"]>, i: number): string {
  const ev = (x: (typeof r)[number]) => [...x.axes, ...x.relations], inside = (x: (typeof r)[number], y: (typeof r)[number]) => ev(x).length > 0 && ev(x).every(f => ev(y).includes(f));
  const first: (typeof r)[number][] = [];
  // P2-B 답 2장 2 (가): 유형 필수 주제는 건너뛰지 않는다(compat.ts와 같은 셈).
  for (const x of r) { if (first.length >= 4) break; if (x.must || !first.some(y => inside(x, y))) first.push(x); }
  const x = r[i], host = first.find(y => r.indexOf(y) < i && inside(x, y));
  if (x.picked) return first.includes(x) ? "**뽑힘**" : `**뽑힘(채움)** — 근거가 「${host?.label}」 안에 다 들어 첫 회에 건너뛰었다가 4개를 채우려 순위대로 넣음`;
  return host && i < r.reduce((a, y, j) => (y.picked ? j : a), -1) ? `건너뜀(근거가 「${host.label}」 안에 다 듦)` : "";
}
/** 궁합 상담 주제 순위(판독용 — 작가 입력에는 없음). */
function rankLines(b: ProductBook): string[] {
  const r = b.topicRank ?? [];
  if (!r.length) return [];
  const measured = r[0].measured;
  return [
    measured ? "두 사람 모두 측정 — 유형 필수(지도 두 면이 다 있을 때) → 측정 차이(점수 = 축 % 차이 합) → 장면 차원 겹침 → 장면 DB 순서." : "한 사람이라도 측정 없음 — 근거 점수(다른 MBTI 글자 축 수 + 이어진 원국 관계 수) → 유형 필수 → 장면 DB 순서. 영문 키 순은 없다.",
    "뽑을 때 근거(축 · 관계)가 이미 뽑힌 주제 하나 안에 다 드는 주제는 건너뛴다(같은 차이를 두 장에서 되풀이하지 않게). 그래서 4개가 안 차면 건너뛴 주제를 순위대로 채운다.", "",
    `| 순위 | 주제 | 점수 | ${measured ? "장면 겹침 | 주제 축" : "다른 글자 축 | 이어진 원국 관계"} | 유형 필수 | DB 순서 | 뽑힘 |`, "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...r.map((x, i) => `| ${i + 1} | ${x.label} \`${x.key}\` | ${x.score} | ${measured ? `${x.hit} | ${x.axes.join(" · ") || "—"}` : `${x.axes.join(" · ") || "—"} | ${x.relations.join(" · ") || "—"}`} | ${x.must ? "필수" : ""} | ${x.db} | ${skipWhy(r, i)} |`),
  ];
}
type Snap = { readonly hash: string; readonly chapters: readonly string[]; readonly cards: number; readonly judgements: number; readonly sheet: readonly string[]; readonly facts: readonly string[]; readonly system: string; readonly user: string };
const PREV: Readonly<Record<string, Snap>> | null = process.argv[4] ? JSON.parse(readFileSync(process.argv[4], "utf8")) : null;
type PayloadCh = { title: string; questions: string[]; notes?: string[]; cards: { name?: string; where?: string }[]; judgements: { topic?: string }[] };
/** 재료를 줄로 — 장마다 질문 · 노트 · 카드 이름 — 근거 줄. 장 번호는 빼고 장 제목으로 묶는다(장이 빠져 번호가 밀려도 같은 줄로 맞대게). */
const payloadLines = (user: string) => { const p = JSON.parse(user) as { person?: unknown; chapters: PayloadCh[] }; return [`사람: ${JSON.stringify(p.person)}`, ...p.chapters.flatMap(ch => [...ch.questions.map(q => `[${ch.title}] 질문: ${q}`), ...(ch.notes ?? []).map(x => `[${ch.title}] ${x}`), ...ch.cards.map(c => `[${ch.title}] 카드 ${c.name ?? ""}${c.where ? ` — ${c.where}` : ""}`), ...ch.judgements.map(j => `[${ch.title}] 판정 ${j.topic ?? JSON.stringify(j)}`)])]; };
function prevLines(spec: string, b: ProductBook): string[] {
  if (!PREV) return [];
  const a = PREV[spec];
  if (!a) return ["- P2-A 스냅에 없는 명세(이번에 새로 생긴 경우) — 위 「바뀌는 것」의 기준 책과 맞댄다."];
  const chs = b.plan.map(c => `${c.n}. ${c.id} ${c.title}`), strip = (x: string) => x.replace(/^\d+\. /, "");
  const L = [`- 작가 입력 해시: ${a.hash === b.input.hash ? "같음" : `${a.hash.slice(0, 12)} → ${b.input.hash.slice(0, 12)}`}`,
    `- 장: ${a.chapters.length} → ${chs.length}${setDiff(a.chapters.map(strip), chs.map(strip)).length ? ` · 빠짐: ${setDiff(a.chapters.map(strip), chs.map(strip)).join(" / ")}` : ""}${setDiff(chs.map(strip), a.chapters.map(strip)).length ? ` · 더해짐: ${setDiff(chs.map(strip), a.chapters.map(strip)).join(" / ")}` : ""}`,
    `- 카드 ${a.cards} → ${b.m.cards.length} · 판정 ${a.judgements} → ${b.m.judgements.length} · 지침 ${a.system.length.toLocaleString()} → ${b.input.system.length.toLocaleString()}자 · 재료 ${a.user.length.toLocaleString()} → ${b.input.user.length.toLocaleString()}자`];
  const block = (label: string, minus: readonly string[], plus: readonly string[]) => { if (!minus.length && !plus.length) return; L.push("", `**${label}** (− P2-A에만 · + P2-B에만)`, "", ...minus.map(x => `- − ${clip(x, 260)}`), ...plus.map(x => `- + ${clip(x, 260)}`)); };
  const sys = (x: string) => x.split("\n").filter(l => l.trim()), lines = (x: readonly string[]) => x.join("\n").split("\n").filter(l => l.trim());
  block("지침 줄", setDiff(sys(a.system), sys(b.input.system)), setDiff(sys(b.input.system), sys(a.system)));
  const ROT = /\] (여는 꼴|첫 장면 장소):/, pa = payloadLines(a.user), pb = payloadLines(b.input.user), mi = setDiff(pa, pb), pl = setDiff(pb, pa);
  block("재료 줄(장 질문 · 노트 · 카드 · 판정)", mi.filter(x => !ROT.test(x)), pl.filter(x => !ROT.test(x)));
  const rot = mi.filter(x => ROT.test(x)).length + pl.filter(x => ROT.test(x)).length;
  if (rot) L.push("", `- (여는 꼴 · 첫 장면 장소 배정 줄 ${rot}개 바뀜 — 아래 「이 경우에서 볼 줄」에 장마다 적음)`);
  block("결과지 줄", setDiff(lines(a.sheet), lines(b.sheet)), setDiff(lines(b.sheet), lines(a.sheet)));
  block("장 사실 표 줄", setDiff(lines(a.facts), lines(b.facts)), setDiff(lines(b.facts), lines(a.facts)));
  return L;
}
/** 장마다 첫 장면 장소 · 여는 꼴(노트에서). */
const placeLines = (b: ProductBook) => b.plan.map(ch => { const pick = (re: RegExp) => ch.notes.find(x => re.test(x))?.replace(re, "").trim(); return `- ${ch.n}. ${clip(ch.title, 50)} — 첫 장면 장소: ${pick(/^첫 장면 장소:/) ?? "—"} · 여는 꼴: ${clip(pick(/^여는 꼴:/) ?? "—", 60)}`; });
const mbtiLines = (b: ProductBook) => [`- 결과지 MBTI 줄: ${b.sheet.join("\n").split("\n").filter(l => /MBTI/.test(l)).map(l => `「${clip(l, 120)}」`).join(" ") || "없음"}`,
  ...b.m.cards.filter(c => c.lens === "mbti" || /mbti/.test(c.key)).map(c => `- 카드 ${c.key}: ${c.name} — ${clip(c.where, 160)}${(c.basis as { computed?: boolean }).computed ? " · basis.computed" : ""} · 장: ${b.plan.filter(ch => ch.parts.some(p => p.card === c.id)).map(ch => `${ch.n}.${ch.id}`).join(" · ") || "없음"}`),
  ...b.plan.flatMap(ch => ch.notes.filter(x => /MBTI|계산한 유형/.test(x)).map(x => `- ${ch.n}.${ch.id} 노트: ${clip(x, 200)}`)),
  `- 판정 렌즈 MBTI: ${b.m.judgements.filter(j => JSON.stringify(j).includes("\"mbti\"")).length}개`];
const P2B_CASES: Case[] = [
  { file: "1-연애-P3-시간모름.md", group: "답 2 · 8(빈 장 빼기 · 시간 모름 표기)", title: "연애 · P3 서윤 시간 모름", spec: "love:P3", base: "love:P3t",
    show: b => ["**장 목록**", "", ...b.plan.map(ch => `- ${ch.n}. ${ch.id} ${ch.title} — 카드 ${ch.parts.length} · 판정 ${ch.judgements.length}`), "", "**대운 · 시간 모름 줄(결과지)**", "", ...b.sheet.join("\n").split("\n").filter(l => /대운|태어난 시간/.test(l)).map(l => `- ${clip(l, 200)}`)],
    scans: [{ label: "시주 · 태어난 시", re: /시주|태어난 시|출생 시|시간대|시진/ }, { label: "날짜 범위(일 단위)", re: /\d{4}\.\d{2}\.\d{2}[–~-]|\d{1,2}일 사이/ }] },
  { file: "2-궁합부모자녀-K1nm-P1-B.md", group: "답 3 · 4(배우자 자리 · 장소 · 측정 없음 · 주제 순위)", title: "궁합(부모-자녀) 상대 K1 미경 측정 없음(MBTI 입력 ESFJ) × P1 유나 받음", spec: "compat-parentChild:K1nm:P1:B", base: "compat-parentChild:K1:P1:B",
    show: b => ["**상담 주제 순위**", "", ...rankLines(b), "", "**장마다 장소 · 여는 꼴**", "", ...placeLines(b), "", "**MBTI**", "", ...mbtiLines(b)],
    scans: [{ label: "배우자 · 남편 · 아내 · 연인", re: /(?<![가-힣])(배우자|남편|아내|연인|애인)/ }, PAIR_SCAN, { label: "상대 측정 %", re: /미경님[^"]{0,30}\d+%/ }, { label: "상대 MBTI", re: /ESFJ/ }] },
  { file: "3-궁합연인-P1-P2nm.md", group: "답 4(측정 없음 상대 · MBTI 칸 · 주제 순위)", title: "궁합(연인) P1 유나 받음 · 상대 P2 민재 측정 없음(MBTI 입력 ISTJ)", spec: "compat-love:P1:P2nm:A", base: "compat-love:P1:P2:A",
    show: b => ["**상담 주제 순위**", "", ...rankLines(b), "", "**장마다 장소 · 여는 꼴**", "", ...placeLines(b), "", "**MBTI**", "", ...mbtiLines(b)],
    scans: [{ label: "상대 측정 %", re: /민재님[^"]{0,30}\d+%/ }, { label: "상대 MBTI", re: /ISTJ/ }] },
  { file: "4-종합-P1nm-MBTI없음.md", group: "답 5(내 답으로 계산한 유형)", title: "종합 · P1 유나 MBTI 입력 없음", spec: "comprehensive:P1nm", base: "comprehensive:P1",
    show: b => ["**MBTI**", "", ...mbtiLines(b)],
    scans: [{ label: "MBTI 유형 · 글자", re: /ENFP|MBTI|[EI][NS][FT][JP]/ }, { label: "계산한 유형 밝힘", re: /계산한 유형|공식 MBTI 검사/ }] },
];
const CASES: Case[] = STAGE === "P2-B" ? P2B_CASES : P2A_CASES;

const index: string[] = [`# ${STAGE} · P-2 판독본 (호출 0)`, "", `기준일 ${asOf}. 경우마다 작가에게 실제로 가는 입력(지침 · 재료)을 풀어 쓰고, 「바뀌는 것」은 기준 책과 맞댄 차이다(P3t · P4kr은 이 도구 안에서만 쓰는 맞대기 기준).${PREV ? ` 「P2-A → ${STAGE}」는 같은 명세를 코드 고치기 전(전 스냅 \`${process.argv[4]!.split("/").pop()}\`)과 맞댄 차이다.` : ""}`, "",
  `| 파일 | 경우 | 명세 | 기준 | 장 | 카드(검수 전) | 판정 | 입력 검사 | 가짜 원고 차단 | 빈 재료 | 권당 최악 |${PREV ? " P2-A 전 → 지금(장 · 카드 · 판정 · 입력 해시) |" : ""}`, `| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |${PREV ? " --- |" : ""}`];
for (const c of CASES) {
  const b = book(c.spec), base = c.base ? book(c.base) : null;
  const pre = inputChecks(b.input.payload, firmContra(b.m)), mock = checkBook(mockManuscript(b.plan), b.m, b.plan);
  const head = [`> 경우: ${c.group} · 명세 \`${c.spec}\`${c.base ? ` · 기준 \`${c.base}\`` : ""}`, "",
    ...(PREV ? [`## P2-A → ${STAGE} (같은 명세, 코드 전후)`, "", ...prevLines(c.spec, b), ""] : []),
    ...(base ? [`## 바뀌는 것 (기준 \`${c.base}\`과 맞대기)`, "", ...diffLines(base, b), ""] : []),
    ...(c.show ? ["## 이 경우에서 볼 줄", "", ...c.show(b), ""] : []),
    "## 차단 후보(자동)", "", ...blockCandidates(b, c), "", "---", ""];
  const facts = [...b.sheet, ...(b.facts.length ? ["", "### 장 사실 표", "", ...b.facts] : [])];
  writeFileSync(join(OUT, c.file), head.join("\n") + renderPreview(c.title, b.m, b.plan, b.input, facts, b.maxTokens, asOf));
  index.push(`| ${c.file} | ${c.group} | \`${c.spec}\` | ${c.base ? `\`${c.base}\`` : "—"} | ${base ? `${base.plan.length}→` : ""}${b.plan.length} | ${base ? `${base.m.cards.length}→` : ""}${b.m.cards.length}(${b.m.cards.filter(x => x.draft).length}) | ${base ? `${base.m.judgements.length}→` : ""}${b.m.judgements.length} | ${pre.length} | ${mock.blocking} | ${emptyMaterial(b).length} | $${worst(b).toFixed(3)} |${PREV ? ` ${PREV[c.spec] ? `${PREV[c.spec].chapters.length}→${b.plan.length} · ${PREV[c.spec].cards}→${b.m.cards.length} · ${PREV[c.spec].judgements}→${b.m.judgements.length} · ${PREV[c.spec].hash === b.input.hash ? "같음" : "바뀜"}` : "새 명세"} |` : ""}`);
}

// 궁합 7유형: 장마다 주제 · 역할 말 · 애정 말 · 카드 area.
const SEVEN: readonly (readonly [string, string, string, string])[] = [["love", "P1", "P2", "A"], ...(STAGE === "P2-B" ? [["love", "P1", "P2nm", "A"] as const] : []), ["marriage", "P1", "P2", "A"], ["parentChild", "K1", "P1", "B"], ...(STAGE === "P2-B" ? [["parentChild", "K1nm", "P1", "B"] as const] : []), ["coworker", "P1", "P2", "A"], ["managerReport", "P4", "P2", "B"], ["businessPartner", "P2", "P4", "A"], ["friendship", "P1", "P2", "A"], ...(STAGE === "P2-B" ? [["friendship", "P3", "P1", "A"] as const] : [])];
const T = ["# 궁합 7유형 — 장마다 주제 · 역할 말 (호출 0)", "", "역할 말 · 애정 말은 작가에게 가는 재료(장 제목 · 질문 · 노트 · 카드 글)에서 센 수다. 「이 책 안내」는 지침 덧붙임(궁합 공통 줄 + 유형 이름).", ""];
const summary = ["| 유형 | 쌍 | 장 | 상담 주제 | 재료 애정 말 | 이 책 안내 애정 말 | 카드 area 값 |", "| --- | --- | --- | --- | --- | --- | --- |"];
for (const [cat, a, b2, r] of SEVEN) {
  const bk = book(`compat-${cat}:${a}:${b2}:${r}`), pl = payloadOf(bk);
  const romance = (s: string) => s.match(ROMANCE) ?? [];
  const areas = [...new Set(pl.chapters.flatMap(ch => ch.cards.map(c => c.area).filter((x): x is string => typeof x === "string")))];
  const consult = bk.plan.filter(p => p.id.startsWith("consult-")).map(p => p.title.split(":")[0]);
  summary.push(`| ${COMPAT_TYPE_KO[cat as CompatCategory]} | ${a}×${b2} ${r} | ${bk.plan.length} | ${consult.join(" · ")} | ${romance(JSON.stringify(pl)).length}${romance(JSON.stringify(pl)).length ? `(${[...new Set(romance(JSON.stringify(pl)))].join(" · ")})` : ""} | ${romance(addendumOf(bk)).length} | ${areas.join(" · ") || "—"} |`);
  T.push(`## ${COMPAT_TYPE_KO[cat as CompatCategory]} (${a}×${b2}, 받는 사람 ${r})`, "", "| 장 | 주제 · 질문 | 역할 말(수) | 애정 말 |", "| --- | --- | --- | --- |");
  for (const ch of pl.chapters) {
    // 낱말 앞이 한글이 아닐 때만 센다(「찾아내는」의 「아내」 같은 것은 빼고).
    const txt = JSON.stringify(ch), roles = ROLE.map(w => [w, (txt.match(new RegExp(`(?<![가-힣])${w}`, "g")) ?? []).length] as const).filter(([, n]) => n > 0);
    const rom = romance(txt);
    T.push(`| ${ch.n}. ${clip(ch.title, 60)} | ${clip(ch.questions.join(" / "), 120)} | ${roles.map(([w, n]) => `${w} ${n}`).join(" · ") || "—"} | ${rom.length ? `${rom.length}(${[...new Set(rom)].join(" · ")})` : "0"} |`);
  }
  T.push("");
}
writeFileSync(join(OUT, "8-궁합-7유형.md"), [...T.slice(0, 4), ...summary, "", ...T.slice(4)].join("\n") + "\n");
index.push("", "- 8-궁합-7유형.md: 7유형 장마다 주제 · 역할 말 · 애정 말 · 카드 area 표", `- 사람: ${ALL_PEOPLE.map(p => `${p.id} ${p.callName}`).join(" · ")} + 맞대기 기준 ${LOCAL.map(p => p.id).join(" · ")}`);
writeFileSync(join(OUT, "README.md"), index.join("\n") + "\n");
console.log(index.join("\n"));
console.log(summary.join("\n"));

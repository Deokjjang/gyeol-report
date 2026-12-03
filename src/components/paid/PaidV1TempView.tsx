/**
 * paid-v1 책 임시 보기(P3 설계 P3-5 — 화면은 P-4). 책 제목 · 장 번호와 제목 · 본문만 그린다(소제목 「### 」은 소제목으로, 빈 줄로 문단을 나눈다).
 * 근거 표시는 발행 때 이미 뺐다(readableText). 공유는 없고(paid-v1은 공유 대상이 아니다), 서재 담기만 v5 책과 같은 버튼을 쓴다.
 */
import { SaveToLibrary } from "../account/SaveToLibrary";
import type { PaidV1Draft } from "../../lib/paid/snapshot";

type Block = { readonly kind: "h3" | "p"; readonly text: string };
export function paidV1Blocks(text: string): Block[] {
  const out: Block[] = [];
  for (const chunk of text.split(/\n{2,}/)) {
    const lines = chunk.split("\n").map(l => l.trim()).filter(Boolean);
    let para: string[] = [];
    const flush = () => { if (para.length) out.push({ kind: "p", text: para.join("\n") }); para = []; };
    for (const l of lines) { if (l.startsWith("### ")) { flush(); out.push({ kind: "h3", text: l.slice(4).trim() }); } else para.push(l); }
    flush();
  }
  return out;
}

export function PaidV1TempView({ draft, saveToLibrary }: { draft: PaidV1Draft; saveToLibrary?: { reportId: string; local?: boolean } }) {
  return (
    <main data-paid-view="temp" style={{ maxWidth: 680, margin: "0 auto", padding: "32px 20px 64px", lineHeight: 1.75 }}>
      <h1 style={{ fontSize: 24, marginBottom: 24 }}>{draft.title}</h1>
      <nav aria-label="차례" style={{ marginBottom: 32 }}>
        <ol style={{ paddingLeft: 20 }}>{draft.chapters.map(c => <li key={c.n} value={c.n}><a href={`#ch-${c.n}`}>{c.title}</a></li>)}</ol>
      </nav>
      {draft.chapters.map(c => (
        <section key={c.n} id={`ch-${c.n}`} data-chapter={c.n} style={{ marginBottom: 40 }}>
          <h2 style={{ fontSize: 20, marginBottom: 16 }}>{c.n}. {c.title}</h2>
          {paidV1Blocks(c.text).map((b, i) => b.kind === "h3"
            ? <h3 key={i} style={{ fontSize: 17, margin: "24px 0 8px" }}>{b.text}</h3>
            : <p key={i} style={{ whiteSpace: "pre-line", margin: "0 0 14px" }}>{b.text}</p>)}
        </section>
      ))}
      {saveToLibrary ? <SaveToLibrary {...saveToLibrary} /> : null}
    </main>
  );
}

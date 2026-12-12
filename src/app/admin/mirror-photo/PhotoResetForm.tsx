"use client";
import { useState } from "react";
import styles from "../admin.module.css";

/** 아이디 하나 → 그 사람의 공유 카드 사진(①②③)을 모두 표지로. 주인은 다음 접속 때 한 줄로 안다. */
export function PhotoResetForm() {
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !handle.trim()) return;
    setBusy(true); setResult(null);
    try {
      const res = await fetch("/api/admin/mirror-photo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ handle }) });
      const body = await res.json().catch(() => ({})) as { ok?: boolean; handle?: string; cards?: number; message?: string };
      setResult(body.ok ? { ok: true, text: `@${body.handle} — 사진 ${body.cards ?? 0}장을 표지로 바꿨어요.` } : { ok: false, text: body.message ?? "바꾸지 못했어요." });
    } catch { setResult({ ok: false, text: "바꾸지 못했어요." }); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} data-admin-photo-reset>
      <label className={styles.note} htmlFor="photo-handle">아이디</label>
      <input id="photo-handle" className={styles.input} value={handle} onChange={e => setHandle(e.target.value)} placeholder="@아이디" autoComplete="off" maxLength={40} />
      <p><button type="submit" className={styles.primary} disabled={busy || !handle.trim()}>사진을 표지로 바꾸기</button></p>
      {result ? <p className={result.ok ? styles.note : styles.error} role={result.ok ? "status" : "alert"}>{result.text}</p> : null}
    </form>
  );
}

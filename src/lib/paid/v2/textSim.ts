/**
 * 문장 비슷함(글자 두 개 묶음 · Dice) — 서버 전용 재료 검사(materialsCheck)와 화면 쪽 해석 검사(interpRules — 원리 한 줄 수)가 같은 셈을 쓴다(INT-3에서 materialsCheck에서 옮김 · 값 그대로).
 */
const norm = (t: string) => t.replace(/[\s.,!?·…「」『』()'"“”‘’~\-—:;]/g, "");
export function bigrams(t: string): Set<string> { const s = norm(t), out = new Set<string>(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; }
export function dice(a: Set<string>, b: Set<string>): number { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return (2 * n) / (a.size + b.size); }

"use client";
/**
 * 명반 다이얼(PAID-REDESIGN-01 3.2 S4): 12궁을 지지 자리(子 위 · 시계 방향 — 명반 네모 판을 원으로 편 꼴)에 놓는다.
 * 누르면 그 궁이 위로 돌아오고, 가운데와 아래 줄에 그 궁의 쉬운 이름 · 주성 · 사화를 한 줄로 보인다.
 * 2D 그림(svg): 원판 · 12칸 · 삼방사정 보라 선(명궁 · +4 · +8 세모와 맞은편 +6) · 사화 별. 3D(S4)가 켜져도 2D 그림은 그대로 두고(R-1.2 B — 3D는 덧입힌다),
 * 3D는 같은 자리(세모 꼭짓점 반지름 data-tri-r · 사화 별 반지름 data-rim-r, 각도 = 궁 data-a + 지금 회전)에 빛줄기 · 별빛만 더한다.
 */
import { useState, type CSSProperties } from "react";
import s from "./book.module.css";
import type { Palace } from "../../../lib/paid/v2/view";

const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const C = 160, R = 122, TRI_R = R - 26, RIM_R = 150;

export function angleOf(branch: string): number {
  const i = BRANCHES.indexOf(branch);
  return i < 0 ? 0 : i * 30;
}

/** 지금 각도에서 목표 각도로 가장 짧게 도는 다음 회전값(도). */
export function nextRotation(current: number, target: number): number {
  const d = ((target - current) % 360 + 540) % 360 - 180;
  return current + d;
}

function point(a: number, r: number): readonly [number, number] {
  const t = (a * Math.PI) / 180;
  // 서버(Node)와 브라우저의 sin · cos 끝자리가 달라 하이드레이션이 어긋나지 않게 0.01px로 자른다.
  return [Math.round((C + r * Math.sin(t)) * 100) / 100, Math.round((C - r * Math.cos(t)) * 100) / 100];
}

function sayOf(p: Palace): string {
  const stars = p.stars || "주성 없음";
  return `${p.name} · ${p.easy} — ${stars}${p.hwa ? ` · ${p.hwa.label}` : ""}${p.body ? " · 신궁" : ""}`;
}

export function PalaceDial({ palaces, life }: { palaces: readonly Palace[]; life: { stars: string; note: string } | null }) {
  const lifeP = palaces.find(p => p.role === "life") ?? palaces[0];
  const [sel, setSel] = useState<string | undefined>(lifeP?.id);
  const [rot, setRot] = useState(() => (lifeP ? nextRotation(0, -angleOf(lifeP.branch)) : 0));
  if (!lifeP) return null;
  const cur = palaces.find(p => p.id === sel) ?? lifeP;

  const la = angleOf(lifeP.branch);
  const tri = [0, 4, 8].map(k => point(la + k * 30, TRI_R));
  const opp = point(la + 180, TRI_R);
  const lp = point(la, TRI_R);

  const pick = (p: Palace) => { setSel(p.id); setRot(r => nextRotation(r, -angleOf(p.branch))); };

  return (
    <>
      <div className={s.dialWrap} data-gl="s4-dial" data-tri-r={TRI_R} data-rim-r={RIM_R} data-rot={rot} data-sel={cur.id} style={{ "--rot": rot } as CSSProperties}>
        <div className={s.dial}>
          <svg viewBox="0 0 320 320" aria-hidden="true">
            <circle cx={C} cy={C} r={150} fill="none" stroke="var(--line)" />
            <circle cx={C} cy={C} r={96} fill="none" stroke="var(--line)" />
            {BRANCHES.map((_, i) => {
              const [x1, y1] = point(i * 30 + 15, 96), [x2, y2] = point(i * 30 + 15, 150);
              return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--line)" />;
            })}
            <polygon points={tri.map(p => p.join(",")).join(" ")} fill="color-mix(in srgb, var(--violet) 8%, transparent)" stroke="var(--violet)" strokeWidth={1.4} strokeOpacity={0.8} />
            <line x1={lp[0]} y1={lp[1]} x2={opp[0]} y2={opp[1]} stroke="var(--violet)" strokeWidth={1.2} strokeOpacity={0.6} strokeDasharray="4 5" />
            {palaces.filter(p => p.hwa).map(p => {
              const [x, y] = point(angleOf(p.branch), RIM_R);
              return <path key={p.id} className={s.hwaStar} data-k={p.hwa?.kind} d={[[0, -6], [1.6, -1.6], [6, 0], [1.6, 1.6], [0, 6], [-1.6, 1.6], [-6, 0], [-1.6, -1.6]].map(([dx, dy], i) => `${i ? "L" : "M"}${(x + dx).toFixed(2)} ${(y + dy).toFixed(2)}`).join(" ") + "Z"} />;
            })}
          </svg>
          {palaces.map(p => (
            <button key={p.id} type="button" className={s.palace} style={{ "--a": angleOf(p.branch) } as CSSProperties}
              data-role={p.role} data-hwa={p.hwa?.kind} data-p={p.id} data-a={angleOf(p.branch)} aria-pressed={p.id === cur.id} aria-label={sayOf(p)} onClick={() => pick(p)}>
              <b>{p.name}</b>
              <span>{p.easy}</span>
              {p.hwa ? <i className={s.hwa} data-k={p.hwa.kind}>{p.hwa.label.split(" · ")[0]}</i> : null}
            </button>
          ))}
        </div>
        <div className={s.dialCore} aria-live="polite">
          <span>{cur.name}{cur.id === lifeP.id ? "" : ` · ${cur.easy}`}</span>
          <b>{cur.id === lifeP.id && life ? life.stars : cur.stars || "주성 없음"}</b>
          {cur.id === lifeP.id && life ? <span>{life.note}</span> : cur.hwa ? <span>{cur.hwa.label}</span> : null}
        </div>
      </div>
      <p className={s.dialSay}>{sayOf(cur)}</p>
    </>
  );
}

import { NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * P-4b(P4-design 3절 ②): 해외 출생지 찾기 — 해외 6,030도시 표는 화면 묶음에 넣지 않고 여기서 찾는다(places.ts findAbroadPlaces, 최대 10곳). 쓰기 없음.
 * 화면은 고른 도시의 id만 json.paid로 보낸다(좌표 · 시간대는 결제 준비가 표에서 다시 채운다). 경도 · 시간대는 시진 칸 표시에만 쓴다.
 * paid가 닫혀 있으면(로컬 개발 아님) 404.
 */
const H = { "cache-control": "no-store" };
export async function GET(request: Request) {
  const { paidRoutesEnabled } = await import("../../../../lib/paid/flags");
  if (!paidRoutesEnabled()) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404, headers: H });
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  if (!q) return NextResponse.json({ ok: true, places: [] }, { headers: H });
  const { findAbroadPlaces } = await import("../../../../lib/paid/places");
  const places = (await findAbroadPlaces(q, 10)).flatMap(p => (p.kind === "abroad" ? [{ id: p.id, name: p.name, country: p.country, lon: p.lon, zone: p.zone }] : []));
  return NextResponse.json({ ok: true, places }, { headers: H });
}

import "server-only";
/**
 * paid v1 출생지 찾기(S2 결정 8). 자료: GeoNames(CC BY 4.0, 가공함 — src/data/paid/*.json `_source`, 만드는 도구 tools/paid/build_places.py).
 * - 국내 167곳(특별·광역·특별자치시 8 + 시·군 159, 옛 이름 별칭)은 작아서 바로 읽는다.
 * - 해외 6,030도시(728KB)는 해외를 찾을 때만 동적 import로 불러온다 — 첫 화면 번들에 넣지 않는다(정적 import 금지, 시험이 지킨다).
 */
import KR from "@/data/paid/places-kr.json";
import type { BirthPlace } from "./time/policy";

type KrRow = { code: string; sido: string; name: string; lat: number; lon: number; geonameId: number; aliases?: string[] };
type AbroadRow = { id: number; name: string; alt?: string[]; en: string; country: string; lat: number; lon: number; zone: string };

const KR_ROWS = (KR as { places: KrRow[] }).places;
const stem = (s: string) => s.replace(/\s+/g, "").replace(/(특별자치시|특별자치도|특별시|광역시|시|군)$/, "");
const toKr = (r: KrRow): BirthPlace => ({ kind: "kr", code: r.code, sido: r.sido, name: r.name, lat: r.lat, lon: r.lon });

export const krPlaceCount = () => KR_ROWS.length;
/** P-3 주문 입력: 화면은 고른 곳의 코드(국내) · id(해외)만 보낸다. 좌표 · 시간대는 서버가 표에서 채운다(화면 값을 믿지 않는다). */
export const krPlaceByCode = (code: string): BirthPlace | null => { const r = KR_ROWS.find(x => x.code === code); return r ? toKr(r) : null; };

/** 국내: 이름 · 옛 이름 · 줄기(「부산」「화성군」→ 화성시)로 찾는다. 같은 줄기가 여럿이면(광주광역시 · 경기 광주시) 모두 돌려준다. */
export function findKrPlaces(query: string): BirthPlace[] {
  const q = query.replace(/\s+/g, "");
  if (!q) return [];
  const exact = KR_ROWS.filter(r => r.name === q || (r.aliases ?? []).some(a => a.replace(/\s+/g, "") === q));
  if (exact.length) return exact.map(toKr);
  const s = stem(q);
  return KR_ROWS.filter(r => stem(r.name) === s || (r.aliases ?? []).some(a => stem(a) === s)).map(toKr);
}

let abroadCache: AbroadRow[] | null = null;
async function abroadRows(): Promise<AbroadRow[]> {
  if (!abroadCache) abroadCache = ((await import("@/data/paid/places-abroad.json")).default as { places: AbroadRow[] }).places;
  return abroadCache;
}

export async function abroadPlaceById(id: number): Promise<BirthPlace | null> {
  const r = (await abroadRows()).find(x => x.id === id);
  return r ? { kind: "abroad", id: r.id, country: r.country, name: r.name, lat: r.lat, lon: r.lon, zone: r.zone } : null;
}

/** 해외: 한글 이름 · 다른 한글 이름 · 영문 이름(대소문자 무시)으로 찾는다. 인구 큰 순(자료 순서), 최대 limit개. */
export async function findAbroadPlaces(query: string, limit = 10): Promise<BirthPlace[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const rows = await abroadRows();
  const hit = rows.filter(r => r.name === q || (r.alt ?? []).includes(q) || r.en.toLowerCase() === q);
  const pre = hit.length ? hit : rows.filter(r => r.name.startsWith(q) || r.en.toLowerCase().startsWith(q));
  return pre.slice(0, limit).map(r => ({ kind: "abroad", id: r.id, country: r.country, name: r.name, lat: r.lat, lon: r.lon, zone: r.zone }));
}

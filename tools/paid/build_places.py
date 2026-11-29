"""paid v1 출생지 표 만들기(P2, S2 결정 8). GeoNames(CC BY 4.0, https://www.geonames.org/) 덤프를 가공한다.

  python3 -I tools/paid/build_places.py <KR.txt> <cities15000.txt> <출력 폴더(src/data/paid)>

- 국내: 특별·광역·특별자치시 8곳은 도시 점(PPLC/PPLA), 시·군은 2단계 행정구역 점(ADM2). 옛 이름은 별칭으로 지금 시·군에 잇는다.
- 해외: cities15000(인구 1.5만 이상) 중 한글 이름이 있는 도시. IANA 시간대 그대로.
- 원자료는 저장소에 넣지 않는다(받은 날짜를 _source에 적는다).
"""
import json, re, sys, datetime

kr_path, cities_path, out_dir = sys.argv[1:4]
HANG = re.compile(r"^[가-힣 ]+$")
A1 = {"01": "제주", "03": "전북", "05": "충북", "06": "강원", "10": "부산", "11": "서울", "12": "인천", "13": "경기", "14": "경북",
      "15": "대구", "16": "전남", "17": "충남", "18": "광주", "19": "대전", "20": "경남", "21": "울산", "22": "세종"}
METRO = {"1835848": ("11", "서울", "서울특별시"), "1838524": ("21", "부산", "부산광역시"), "1835329": ("22", "대구", "대구광역시"),
         "1843564": ("23", "인천", "인천광역시"), "1841811": ("24", "광주", "광주광역시"), "1835235": ("25", "대전", "대전광역시"),
         "1833747": ("26", "울산", "울산광역시"), "11523293": ("29", "세종", "세종특별자치시")}
# 옛 이름 → 지금 시·군(이름 줄기가 같은 「○○군 → ○○시」는 검색이 이미 잡으므로 줄기가 다른 것만).
ALIASES = {
    "창원시": ["마산", "마산시", "진해", "진해시", "의창군", "창원군"], "청주시": ["청원", "청원군"], "여수시": ["여천", "여천시", "여천군"],
    "사천시": ["삼천포", "삼천포시"], "통영시": ["충무", "충무시"], "거제시": ["장승포", "장승포시"], "평택시": ["송탄", "송탄시"],
    "아산시": ["온양", "온양시"], "천안시": ["천원군"], "포항시": ["영일군"], "경주시": ["월성군"], "구미시": ["선산군"], "김천시": ["금릉군"],
    "문경시": ["점촌", "점촌시"], "영주시": ["영풍군"], "진주시": ["진양군"], "보령시": ["대천", "대천시"], "익산시": ["이리", "이리시"],
    "정읍시": ["정주", "정주시"], "군산시": ["옥구군"], "광양시": ["동광양", "동광양시"], "순천시": ["승주군"], "나주시": ["금성시"],
    "춘천시": ["춘성군"], "원주시": ["원성군"], "강릉시": ["명주군"], "충주시": ["중원군"], "제천시": ["제원군"], "남양주시": ["미금", "미금시"],
    "제주시": ["북제주", "북제주군"], "서귀포시": ["남제주", "남제주군"], "세종특별자치시": ["연기", "연기군", "조치원"],
    "대전광역시": ["대덕군"], "광주광역시": ["송정", "송정시", "광산군"], "부산광역시": ["동래군"], "울산광역시": ["울산군"],
}

kr, abroad, adm2 = [], [], []
pts = {}
for line in open(kr_path, encoding="utf-8"):
    f = line.rstrip("\n").split("\t")
    if len(f) < 19:
        continue
    if f[0] in METRO:
        pts[f[0]] = (float(f[4]), float(f[5]))
    if f[7] == "ADM2":
        ko = [a for a in f[3].split(",") if HANG.match(a) and re.search(r"(시|군|구)$", a)]
        if not ko:
            continue
        name = sorted(ko, key=len)[0]
        if name[-1] in "시군":
            adm2.append({"code": f[11], "sido": A1.get(f[10], f[10]), "name": name, "lat": round(float(f[4]), 4), "lon": round(float(f[5]), 4), "geonameId": int(f[0])})
for gid, (code, sido, name) in METRO.items():
    lat, lon = pts[gid]
    kr.append({"code": code, "sido": sido, "name": name, "lat": round(lat, 4), "lon": round(lon, 4), "geonameId": int(gid)})
kr += adm2
for x in kr:
    a = list(ALIASES.get(x["name"], []))
    if x["name"] == "군위군":
        a.append("대구 군위군")  # 2023-07 대구광역시로 편입
    if a:
        x["aliases"] = a
missing = [k for k in ALIASES if k not in {x["name"] for x in kr}]
assert not missing, missing

for line in open(cities_path, encoding="utf-8"):
    f = line.rstrip("\n").split("\t")
    if f[8] == "KR":
        continue
    ko = sorted({a for a in f[3].split(",") if HANG.match(a)}, key=len)
    if not ko:
        continue
    abroad.append({"id": int(f[0]), "name": ko[0], "alt": ko[1:4], "en": f[1], "country": f[8], "lat": round(float(f[4]), 4), "lon": round(float(f[5]), 4), "zone": f[17], "pop": int(f[14] or 0)})
abroad.sort(key=lambda r: -r["pop"])
for r in abroad:
    if not r["alt"]:
        del r["alt"]
    del r["pop"]

src = {"source": "GeoNames (https://www.geonames.org/), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)", "modified": "가공함: 시·군 · 한글 이름 도시만 고르고, 좌표를 소수 넷째 자리로 줄이고, 옛 이름 별칭을 더함",
       "downloaded": datetime.date.today().isoformat()}
json.dump({"_source": src, "places": kr}, open(f"{out_dir}/places-kr.json", "w"), ensure_ascii=False, separators=(",", ":"))
json.dump({"_source": src, "places": abroad}, open(f"{out_dir}/places-abroad.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(kr), len(abroad))

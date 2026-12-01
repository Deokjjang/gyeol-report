# K3 후보 찾기(호출 0, S4-r4 답): 지식 파일에서 관성 · 재성 항목의 연애 글 중 상대(끌림 · 인연 · 배우자)를 말하는 것. 사용: python3 tools/paid/k3-gender-scan.py <출력.json>
import json,glob,re,sys
OFF={'偏官','正官','OFFICER','편관','정관','관성'}; WEA={'偏財','正財','WEALTH','편재','정재','재성'}
LOVEPATH=re.compile(r'(love|marriage|crush|contact|pushPull|attract|romance|spouse|partner|date|confess|연애|사랑)',re.I)
ATTR=re.compile(r'(마음이 가|마음이 기울|사람에게|사람을 만나|인연|끌리|끌림|끌려|끌어당|이성|배우자|남편|아내|남자|여자|인연|만남|애인|연인|상대가 (나타|생기|들어|다가)|사람이 (들어|다가|나타|생기)|짝)')
out=[]
def ident(o):
  if isinstance(o,dict):
    for k in ('tenGod','id','key','group','code','name'):
      v=o.get(k)
      if isinstance(v,str): return v
  return None
def walk(o,path,owner,f):
  if isinstance(o,dict):
    own=ident(o) or owner
    for k,v in o.items(): walk(v,path+[k],own,f)
  elif isinstance(o,list):
    for i,v in enumerate(o): walk(v,path+[str(i)],owner,f)
  elif isinstance(o,str):
    p='.'.join(path)
    if not LOVEPATH.search(p) and not re.search(r'(연애|사랑|만나는 사람|좋아하는 사람)',o): return
    who=owner or ''
    g=None
    if any(x in who for x in OFF): g='관성'
    elif any(x in who for x in WEA): g='재성'
    else:
      if re.search(r'(편관|정관|관성)',o) and ATTR.search(o): g='관성(글 안)'
      elif re.search(r'(편재|정재|재성)',o) and ATTR.search(o): g='재성(글 안)'
    if g and ATTR.search(o): out.append((f,who,p,g,o))
for f in sorted(glob.glob('src/data/knowledge-v5/**/*.json',recursive=True)+glob.glob('src/data/paid/**/*.json',recursive=True)):
  try: d=json.load(open(f))
  except Exception: continue
  walk(d,[],None,f)
print(len(out))
from collections import Counter
print(Counter(x[0] for x in out).most_common(30))
json.dump([{'file':a,'owner':b,'path':c,'group':g,'text':t} for a,b,c,g,t in out],open(sys.argv[1],'w'),ensure_ascii=False,indent=1)

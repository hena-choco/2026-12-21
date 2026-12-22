"""Join the 2009 roll to the public 21st-term constituency list.
Usage: python3 scripts/build_senate_locations.py ECL021_HTML
"""
from pathlib import Path
import re,json,unicodedata,html,sys
root=Path(__file__).resolve().parents[1]
s=Path(sys.argv[1]).read_bytes().decode('cp932')
aliases={'北澤':'北沢','柳澤':'柳沢','福島みずほ':'福島瑞穂','惠':'恵','澤':'沢','櫻':'桜','濱':'浜','眞':'真','ツルネンマルテイ':'ツルネン・マルテイ',
 '広野ただし':'広野允士','牧山ひろえ':'牧山弘恵','森ゆうこ':'森裕子',
 '牧野たかお':'牧野京夫','森まさこ':'森雅子','浮島とも子':'浮島智子'}
def norm(n):
    for a,b in aliases.items():n=n.replace(a,b)
    return unicodedata.normalize('NFKC',html.unescape(n))
area='';loc={}
for m in re.finditer(r'<div class="sc0">(.*?)</div>|<div class="sc2"><a[^>]*>(.*?)</a></div>',s):
    if m[1] is not None:area=re.sub(r'<[^>]*>','',m[1]).replace('※','')
    elif m[2] is not None:loc[norm(m[2])]=area
p=root/'data/senateMembers2009.json';data=json.loads(p.read_text())
for c in data:
    area=loc.get(norm(c['name']))
    c['location']=('参院比例区' if any(t in area for t in ['党','クラブ','会','無所属']) else '参院'+area+'選挙区') if area else '参院・選挙区未収録'
p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')

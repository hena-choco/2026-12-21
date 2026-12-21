from html.parser import HTMLParser
from pathlib import Path
class Parser(HTMLParser):
 def __init__(self):
  super().__init__();self.party=None;self.caption=False;self.cap='';self.row=None;self.cell=None;self.rows=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='caption' and a.get('id','').startswith('Party'):
   self.party=a['id'];self.caption=True;self.cap=''
  if tag=='img' and self.cell and self.cell[0]=='name':
   glyph=re.search(r'/moji/U([0-9A-Fa-f]+)\.gif',a.get('src',''))
   if glyph:self.cell[1]+=chr(int(glyph.group(1),16))
  if tag=='tr':self.row=[]
  if tag=='td' and self.row is not None:self.cell=[a.get('class',''),'']
 def handle_data(self,s):
  if self.caption:self.cap+=s
  if self.cell:self.cell[1]+=s
 def handle_endtag(self,tag):
  if tag=='caption':self.caption=False
  if tag=='td' and self.cell:
   self.row.append(self.cell);self.cell=None
  if tag=='tr':
   if self.party and self.row and any(c[0]=='name' for c in self.row):self.rows.append((self.party,self.cap,self.row))
   self.row=None

import json, re, unicodedata, sys
root=Path(__file__).resolve().parents[1]
folder=Path(sys.argv[1])
# Asahi uses simplified spellings for these names. Match the same people
# to the existing district records without changing their display names.
aliases={'荻生和敏':'萩生和敏','三ツ林隆志':'三ッ林隆志','斎藤健':'齋藤健',
 '吉田六左エ門':'吉田六左ェ門','斉藤斗志二':'齊藤斗志二',
 '江崎鉄磨':'江﨑鐵磨','西野あきら':'西野陽','山口壮':'山口壯','西村真悟':'西村眞悟',
 '宮沢洋一':'宮澤洋一','国場幸之助':'國場幸之助','高木義明':'髙木義明'}
def norm(s):return re.sub(r'\s+','',unicodedata.normalize('NFKC',s))
districts=json.loads((root/'data/constituencies.json').read_text())
byname={}
for d in districts:
 for c in d['candidates']:byname.setdefault(norm(c['name']),[]).append((d,c))
blocks=json.loads((root/'data/blocks.json').read_text())
codes={'Party01':'ldp','Party02':'dpj','Party03':'komei','Party04':'jcp','Party05':'sdp',
       'Party06':'pnp','Party07':'your','Party08':'other','Party09':'daichi','Party10':'nippon',
       'Party11':'hrp','Party12':'other'}
out={};unmatched=[]
for i,block in enumerate(blocks,1):
 parser=Parser();parser.feed((folder/f'O{i:02}.html').read_bytes().decode('euc_jp'))
 parties={}
 for code,caption,row in parser.rows:
  cells={k:v.strip() for k,v in row}
  name=norm(cells['name']);rank=int(cells['num']);area=norm(cells.get('area',''))
  party=codes[code]
  lookup=norm(aliases.get(name,name))
  matches=[(d,c) for d,c in byname.get(lookup,[]) if (c['party']==party or party=='other' and c['party'] in ('ind','reform')) and d['proportionalBlock']==block['id']]
  if area and len(matches)>1:matches=[(d,c) for d,c in matches if d['proportionalBlock']==block['id']]
  candidateId=matches[0][1]['id'] if area and len(matches)==1 else None
  if area and not candidateId:unmatched.append((i,party,name,area))
  entry={'name':name,'rank':rank,'candidateId':candidateId,'dual':bool(area),'status':cells.get('Status','新')}
  parties.setdefault(party,[]).append(entry)
 out[block['id']]=parties
 print(block['id'],sum(map(len,parties.values())))
print('unmatched',len(unmatched),unmatched[:40])
(root/'data/proportionalLists.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')

"""Fetch public Asahi 2009 index/profile pages and retain factual structured fields only.

Usage: python3 scripts/build_candidate_profiles.py CACHE_DIRECTORY
The cache contains source HTML and should stay outside the published repository.
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from pathlib import Path
import json, re, sys, time, unicodedata, urllib.request

ROOT=Path(__file__).resolve().parents[1]
CACHE=Path(sys.argv[1]); CACHE.mkdir(parents=True,exist_ok=True)
BASE='https://www.asahi.com/senkyo2009/'
def fetch(path):
    target=CACHE / path.replace('/','_')
    if target.exists():return target.read_bytes().decode('euc_jp',errors='replace')
    for attempt in range(3):
        try:
            time.sleep(.12*(attempt+1))
            with urllib.request.urlopen(BASE+path,timeout=25) as r: raw=r.read()
            target.write_bytes(raw)
            return raw.decode('euc_jp',errors='replace')
        except Exception as e:
            if attempt==2:print('FAILED',path,str(e),flush=True)
    return ''
class Rows(HTMLParser):
    def __init__(self):
        super().__init__();self.rows=[];self.row=None;self.cell=None;self.party=None
    def handle_starttag(self,t,attrs):
        a=dict(attrs)
        if t=='caption' and a.get('id','').startswith('Party'):self.party=a['id']
        if t=='tr':self.row=[]
        if t=='td' and self.row is not None:self.cell=[a.get('class',''),'',None]
        if t=='a' and self.cell and '/carta/' in a.get('href',''):self.cell[2]=a['href'].split('/')[-1]
        if t=='img' and self.cell and self.cell[0]=='name':
            m=re.search(r'/moji/U([0-9A-Fa-f]+)\.gif',a.get('src',''))
            if m:self.cell[1]+=chr(int(m[1],16))
    def handle_data(self,s):
        if self.cell:self.cell[1]+=s
    def handle_endtag(self,t):
        if t=='td' and self.cell:
            self.row.append(self.cell);self.cell=None
        if t=='tr':
            if self.row:
                name=next((c for c in self.row if c[0]=='name' and c[2]),None)
                if name:self.rows.append((self.party,name[1].strip(),name[2]))
            self.row=None
class Fields(HTMLParser):
    def __init__(self):super().__init__();self.key=None;self.tag=None;self.buf='';self.fields={}
    def handle_starttag(self,t,a):
        if t in ('dt','dd'):self.tag=t;self.buf=''
    def handle_data(self,s):
        if self.tag:self.buf+=s
    def handle_endtag(self,t):
        if t==self.tag:
            v=self.buf.strip()
            if t=='dt':self.key=v
            elif self.key:self.fields[self.key]=v;self.key=None
            self.tag=None

def norm(s):
    s=unicodedata.normalize('NFKC',s)
    return re.sub(r'\s+','',s).translate(str.maketrans({'髙':'高','﨑':'崎','澤':'沢','齋':'斉','齊':'斉','斎':'斉','國':'国','壯':'壮','眞':'真','鐵':'鉄','邊':'辺','邉':'辺','惠':'恵','德':'徳','ッ':'ツ','ェ':'エ'}))
def parallel(paths,fn):
    out={}
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures={pool.submit(fn,p):p for p in paths}
        for f in as_completed(futures):out[futures[f]]=f.result()
    return out
districts=json.loads((ROOT/'data/constituencies.json').read_text())
prefs={p['name']:int(p['code']) for p in json.loads((ROOT/'data/prefectures.json').read_text())}
blocks=json.loads((ROOT/'data/blocks.json').read_text())
lists=json.loads((ROOT/'data/proportionalLists.json').read_text())
paths={d['districtId']:f'kaihyo/A{prefs[d["prefecture"]]:02}{d["number"]:03}.html' for d in districts}
indexes=parallel(sorted(set(paths.values())|{f'kaihyo/O{i:02}.html' for i in range(1,12)}),fetch)
links={};missing=[]
# Alternate spellings and image-rendered glyphs in the Asahi index.
ALIASES={'hokkaido-6-3':'A01006003.html','gunma-2-2':'A10002001.html',
 'tokyo-2-4':'A13002005.html','tokyo-19-4':'A13019005.html',
 'tokyo-22-4':'A13022004.html','osaka-13-1':'A27013002.html',
 'kagoshima-2-3':'A46002003.html'}
for d in districts:
    parser=Rows();parser.feed(indexes[paths[d['districtId']]])
    source={norm(n):link for _,n,link in parser.rows}
    for c in d['candidates']:
        link=source.get(norm(c['name'])) or ALIASES.get(c['id'])
        if link:links[c['id']]=link
        else:missing.append((c['id'],c['name']))
codes={'Party01':'ldp','Party02':'dpj','Party03':'komei','Party04':'jcp','Party05':'sdp','Party06':'pnp',
       'Party07':'your','Party08':'other','Party09':'daichi','Party10':'nippon','Party11':'hrp','Party12':'other'}
for i,b in enumerate(blocks,1):
    parser=Rows();parser.feed(indexes[f'kaihyo/O{i:02}.html'])
    sources={(codes.get(p),norm(n)):link for p,n,link in parser.rows}
    for party,entries in lists[b['id']].items():
        for j,c in enumerate(entries):
            if c['dual']:continue
            link=sources.get((party,norm(c['name'])))
            if link:links[f'pr-{b["id"]}-{party}-{j}']=link
            else:missing.append((f'pr-{b["id"]}-{party}-{j}',c['name']))
print('Index links',len(links),'unmatched',len(missing),missing[:50],flush=True)
pages=parallel(sorted(set(links.values())),lambda link:fetch('carta/'+link))
# Categories are short factual descriptors, not copies of the source biography.
terms=['官房長官','外相','財務相','文部科学相','厚生相','自治相','農水相','経産相','法相','参院議員','衆院議員','医療法人理事長','薬品会社長','団体職員','会社長','町長','村長','市議会議員','県議会議員','陸上自衛隊員','自衛隊員','党職員','団体役員','議員秘書','出版社勤務','自営業','薬剤師','看護師','建築士','大学院生','地方公務員','公務員','会社社員','団体職員','党副代表','党地区委員長','政策委員長','衆院副議長','衆院議長','参院副議長','参院議長','国務大臣','政務次官','副大臣','政務官','知事','市長',
       '県議','市議','区議','町議','村議','地方議員','弁護士','医師','歯科医師','教授','大学教員','教諭',
       '記者','アナウンサー','会社役員','会社員','会社社長','労組役員','労働組合','官僚','秘書','農業',
       '党代表','幹事長','政党職員','公認会計士','税理士','行政書士','司法書士']
unis=['東大','北大','京大','阪大','東北大','九大','中大','法大','明大','早大','慶大','立大','同大','昭和薬大','北海道大','東北大','東京大','京都大','大阪大','名古屋大','九州大','筑波大','神戸大','広島大',
      '早稲田大','慶応大','慶應大','明治大','中央大','法政大','立教大','青山学院大','日本大','同志社大','立命館大','関西大','関西学院大']
out={}
for ident,link in links.items():
    parser=Fields();parser.feed(pages[link])
    f=parser.fields;count=re.search(r'[0-9０-９]+',f.get('衆院当選回数',''))
    bio=unicodedata.normalize('NFKC',f.get('略歴',''))
    roles=[t for t in terms if t in bio]
    roles=[t for t in roles if not any(t!=u and t in u for u in roles)]
    schools=[u for u in unis if u in bio]
    out[ident]={'houseWins':int(unicodedata.normalize('NFKC',count[0])) if count else None,
                'career':roles[:3], 'education':schools[:2], 'source':BASE+'carta/'+link}
(ROOT/'data/candidateProfiles2009.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('Saved',len(out),'profiles; missing',len(missing),flush=True)

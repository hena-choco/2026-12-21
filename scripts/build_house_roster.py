"""Extract factual 44th House roster fields from a saved 国会議員白書 erl044.html."""
import html, json, re, sys
from pathlib import Path

PARTIES = {'民主党':'dpj','自由民主党':'ldp','公明党':'komei','日本共産党':'jcp',
           '社会民主党':'sdp','国民新党':'pnp','新党大地':'daichi','新党日本':'nippon',
           'みんなの党':'your','幸福実現党':'hrp'}
source = 'https://kokkai.sugawarataku.net/giin/'
text = Path(sys.argv[1]).read_bytes().decode('cp932')
pattern = r'<div class="sc0(?:0)?">((?:(?!</div>).)*)</div><div class="sc1">(.*?)</div><div class="sc2">(.*?)</div><div class="sc3">(.*?)</div><div class="sc4">(.*?)</div><div class="sc5">(.*?)</div>|<h3>(.*?)</h3>'
result, block = [], ''
for match in re.finditer(pattern, text):
    loc, rank, link, party, wins, extra, heading = match.groups()
    if heading:
        block = html.unescape(re.sub('<[^>]+>', '', heading))
        continue
    href = re.search(r'href="([^"#]+)', link)
    name = html.unescape(re.sub('<[^>]+>', '', link)).strip()
    loc = html.unescape(re.sub('<[^>]+>', '', loc)).strip()
    party = html.unescape(re.sub('<[^>]+>', '', party)).strip()
    count = re.search(r'当(\d+)', wins)
    location = loc if re.search(r'\d+区$', loc) else block + '比例区'
    if name and href:
        result.append({'name':name,'party':PARTIES.get(party,'other'),'partyName':party,
                       'location':location,'houseWins':int(count.group(1)) if count else None,
                       'source':source+href.group(1),'chamber':'衆議院'})
out = Path(__file__).resolve().parent.parent / 'data' / 'houseRoster44.json'
out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(len(result), out)

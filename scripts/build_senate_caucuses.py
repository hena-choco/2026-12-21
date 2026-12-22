"""Attach caucus names from pdftotext output of the 2009-09-16 Senate vote."""
from pathlib import Path
import json, re, sys, unicodedata

ALIASES = {'北澤':'北沢','柳澤':'柳沢','福島みずほ':'福島瑞穂','惠':'恵',
           '澤':'沢','櫻':'桜','濱':'浜','眞':'真','広野ただし':'広野允士',
           '牧山ひろえ':'牧山弘恵','森ゆうこ':'森裕子','牧野たかお':'牧野京夫',
           '森まさこ':'森雅子','浮島とも子':'浮島智子'}

def normalize(value):
    value = re.sub(r'[\s・]', '', unicodedata.normalize('NFKC', value))
    for old, new in ALIASES.items():
        value = value.replace(old, new)
    return value

text = Path(sys.argv[1]).read_text()
headers = list(re.finditer(r'（([^（）]+?)\s+([０-９0-9]+)票）', text))
groups = {}
for i, header in enumerate(headers):
    section = text[header.end():headers[i+1].start() if i+1 < len(headers) else len(text)]
    section = re.split(r'\n[^\n]*君に投票した者の氏名|\n白票|\n[12]/2', section)[0]
    groups.setdefault(header[1], []).append(normalize(section))
path = Path(__file__).resolve().parents[1] / 'data/senateMembers2009.json'
members = json.loads(path.read_text())
for member in members:
    matches = [name for name, sections in groups.items()
               if any(normalize(member['name']) in section for section in sections)]
    if len(matches) != 1:
        raise ValueError(f"会派を特定できません: {member['name']}: {matches}")
    member['caucus'] = matches[0]
path.write_text(json.dumps(members, ensure_ascii=False, indent=2) + '\n')
print(len(members), 'members updated')

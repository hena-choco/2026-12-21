"""Usage: python3 scripts/build_district_winners_2005.py hr96-26.csv"""
import csv
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
with open(sys.argv[1], encoding='utf-8-sig', newline='') as f:
    winners = [r for r in csv.DictReader(f) if r['year'] == '2005' and r['wl'] == '1']
lookup = {(r['pref'], int(r['kun'])): r['seito'] for r in winners}
codes = {'自民': 'ldp', '民主': 'dpj', '無所': 'other', '公明': 'komei',
         '国民新党': 'pnp', '社民': 'sdp'}
districts = json.loads((root / 'data/constituencies.json').read_text())
assert len(winners) == len(lookup) == len(districts) == 300
result = {'year': 2005, 'source': 'https://asanoucla.github.io/hr96-26.csv',
          'districts': {d['districtId']: codes[lookup[d['prefecture'], d['number']]] for d in districts}}
(root / 'data/districtWinners2005.json').write_text(
    json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

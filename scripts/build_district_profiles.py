"""Build game indices from 300-district census aggregates and municipality listings.

Usage: python3 scripts/build_district_profiles.py CENSUS_ZIP PREFPAGES_DIR
The input page files are 01.html through 47.html. See README for sources.
"""
import csv
import html
import io
import json
import math
import re
import sys
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
archive, pages = Path(sys.argv[1]), Path(sys.argv[2])


def read_table(z, number):
    name = next(n for n in z.namelist() if f'_{number:02}' in n)
    rows = list(csv.reader(io.StringIO(z.read(name).decode('cp932'))))
    start = next(i for i, row in enumerate(rows) if row[0] == 'ID') + 1
    return {(int(row[2]), int(row[3])): row for row in rows[start:]
            if len(row) > 4 and row[2].isdigit() and row[3].isdigit()}


def numeric(row, i):
    try:
        return float(row[i])
    except (ValueError, IndexError):
        raise ValueError(f'数値欠損: {row[:4]} column {i}')


def clip(x):
    return max(0, min(1, x))


def unique_hundredths(items):
    """Keep the raw ordering, minimizing squared adjustment on the 0–100 grid."""
    ordered = sorted(items, key=lambda x: (x['rawUrban'], x['density'], x['number']))
    # dp[i][v] is the minimum cost for the first i+1 rows ending at v.
    previous = [float('inf')] * 101
    parents = []
    for i, item in enumerate(ordered):
        current, links = [], []
        best, best_index = float('inf'), -1
        for v in range(101):
            if i and v:
                if previous[v - 1] < best:
                    best, best_index = previous[v - 1], v - 1
            cost = (v - 100 * item['rawUrban']) ** 2
            current.append(cost + (best if i else 0))
            links.append(best_index)
        parents.append(links)
        previous = current
    v = min(range(101), key=lambda k: previous[k])
    for i in range(len(ordered) - 1, -1, -1):
        ordered[i]['urbanIndex'] = v / 100
        v = parents[i][v]


def needs_percent(values):
    scaled = [10000 * x / sum(values) for x in values]
    cents = [math.floor(x) for x in scaled]
    for i in sorted(range(3), key=lambda k: scaled[k] - cents[k], reverse=True)[:10000-sum(cents)]:
        cents[i] += 1
    return dict(zip(('economy', 'welfare', 'regional'), (c / 100 for c in cents)))


with ZipFile(archive) as z:
    population, ages, housing, industry = (read_table(z, n) for n in (1, 3, 8, 12))
municipalities = {}
for code in range(1, 48):
    page = (pages / f'{code:02}.html').read_text(encoding='utf-8')
    for section in re.findall(r'<section class="m_senkyo_block">(.*?)</section>', page, re.S):
        title = re.search(r'm_senkyo_block_ttl.*?<a[^>]*>(.*?)</a>', section, re.S)
        number = int(re.search(r'(\d+)区$', html.unescape(title.group(1))).group(1))
        labels = [html.unescape(s) for s in re.findall(r'<span>(.*?)</span>', section, re.S)]
        cities = set()
        towns = 0
        for label in labels:
            if label.endswith('市'):
                cities.add(label)
            elif '市' in label and label.endswith('区'):
                cities.add(re.match(r'(.+市).+区$', label).group(1))
            elif code == 13 and label.endswith('区'):
                cities.add(label)
            elif label.endswith(('町', '村')):
                towns += 1
        municipalities[code, number] = (len(cities), towns)

districts = json.loads((ROOT / 'data/constituencies.json').read_text())
prefs = json.loads((ROOT / 'data/prefectures.json').read_text())
codes = {p['name']: int(p['code']) for p in prefs}
groups = {}
for d in districts:
    key = codes[d['prefecture']], d['number']
    pop, age, house, ind = (table[key] for table in (population, ages, housing, industry))
    city_count, town_count = municipalities[key]
    density = numeric(pop, 11)
    apartment = clip(numeric(house, 7) / max(1, numeric(house, 4)))
    primary = clip((numeric(ind, 5) + numeric(ind, 7)) / max(1, numeric(ind, 4)))
    elderly = clip(numeric(age, 29) / max(1, numeric(age, 4)))
    density_index = clip(math.log(max(1, density) / 20) / math.log(15000 / 20))
    # City presence is a small additional term; large merged cities can still be rural.
    urban = clip(.52 * density_index + .28 * apartment + .14 * (1-primary) + .06 * bool(city_count))
    needs = needs_percent([
        1 + .8 * apartment + 1.8 * primary,
        1 + 3 * elderly,
        1 + 2.2 * (1-density_index) + .35 * bool(town_count)
    ])
    item = dict(id=d['districtId'], number=d['number'], rawUrban=urban, density=density,
                cityCount=city_count, townVillageCount=town_count,
                apartmentShare=round(apartment, 4), primaryIndustryShare=round(primary, 4),
                age65Share=round(elderly, 4), policyNeeds=needs)
    groups.setdefault(d['prefecture'], []).append(item)

result = {}
for items in groups.values():
    unique_hundredths(items)
    for item in items:
        urban = item['urbanIndex']
        needs = item['policyNeeds']
        # Default cabinet policy scores in state.js. Runtime scores use current cabinet.
        fit = math.floor(sum(round(needs[k] * 100) * v for k, v in
            {'economy': 53, 'welfare': 78, 'regional': 65}.items()) / 100 + .5) / 100
        result[item['id']] = dict(urbanIndex=urban, ruralIndex=round(1-urban, 2),
            policyFit=fit, policyNeeds=needs, cityCount=item['cityCount'],
            townVillageCount=item['townVillageCount'], populationDensity=round(item['density'], 2),
            apartmentShare=item['apartmentShare'], primaryIndustryShare=item['primaryIndustryShare'],
            age65Share=item['age65Share'])
assert len(result) == 300
(ROOT / 'data/districtProfiles.json').write_text(
    json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

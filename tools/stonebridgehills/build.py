"""Build Stonebridge Ranch's Hills nines (data/stonebridgehills-chisholm|cimarron.json) from OpenStreetMap.
Run from tools/:  python3 stonebridgehills/build.py
OSM's holes 1-9 are Chisholm and 10-18 Cimarron (renumbered 1-9 here). Each nine gets its holes and the shapes
whose nearest hole line is one of its holes (ponds also go to every nine with a hole line within 40 m); then
build_course.py, trim_far.py (counting the other nine's holes) and add_ob.py. Trees, bunker check and soften after.
Scorecard: GolfPass's nine-hole cards (3154 Chisholm, 12723 Cimarron); they give no ratings."""
import json, os, subprocess, sys
from shapely.geometry import LineString
from shapely.ops import unary_union, polygonize
run = lambda *a: subprocess.run([sys.executable, *a], check=True)
NINES = {
  'chisholm': dict(name='Chisholm', refs=range(1, 10), par=[4,3,5,4,4,4,5,3,4], hcp=[2,14,10,6,8,16,4,18,12],
    tees={'Black': [410,211,510,429,451,388,570,168,441], 'Blue': [382,181,495,394,420,369,528,160,423],
          'White': [357,173,471,365,387,340,509,147,396], 'Gold': [318,141,429,346,362,302,476,130,328],
          'Green': [289,133,412,294,297,256,432,112,309]}),
  'cimarron': dict(name='Cimarron', refs=range(10, 19), par=[4,3,4,5,4,3,5,4,4], hcp=[5,13,15,9,3,17,1,7,11],
    tees={'Black': [398,175,387,580,452,188,543,312,476], 'Blue': [383,157,364,543,438,172,527,296,446],
          'White': [354,145,332,523,391,155,510,281,405], 'Gold': [333,118,299,494,371,132,453,244,383],
          'Green': [302,77,270,441,328,118,384,203,351]}),
}
SHIFT = json.load(open('stonebridgehills/shift.json')) if os.path.exists('stonebridgehills/shift.json') else {}
DROP = json.load(open('stonebridgehills/drop.json')) if os.path.exists('stonebridgehills/drop.json') else []
els = json.load(open('stonebridgehills.osm.json'))['elements']
xy = lambda p: (p['lon'] * 93250, p['lat'] * 110900)
def shape(e):
    if e.get('tags', {}).get('golf') == 'hole': return LineString([xy(p) for p in e['geometry']])
    ws = [e['geometry']] if e['type'] == 'way' else [m['geometry'] for m in e['members'] if m.get('role', 'outer') in ('outer', '')]
    return unary_union(list(polygonize(unary_union([LineString([xy(p) for p in w]) for w in ws if len(w) >= 2])))).buffer(0)
owner = {r: k for k, n in NINES.items() for r in n['refs']}
holes = {int(e['tags']['ref']): e for e in els if e.get('tags', {}).get('golf') == 'hole'}
lines = [(owner[r], shape(e)) for r, e in holes.items()]
for key, n in NINES.items():
    mine = []
    for i, r in enumerate(n['refs']):
        h = json.loads(json.dumps(holes[r])); h['tags']['ref'] = str(i + 1); h['tags'].pop('par', None); mine.append(h)
    for e in els:
        if e.get('tags', {}).get('golf') == 'hole': continue
        s = shape(e)
        if s.is_empty: continue
        near = min(lines, key=lambda l: l[1].distance(s.centroid))[0]
        water = e['tags'].get('golf') in ('water_hazard', 'lateral_water_hazard') or e['tags'].get('natural') == 'water'
        if near == key or (water and any(k == key and l.distance(s) < 40 for k, l in lines)): mine.append(e)
    json.dump({'elements': mine}, open(f'stonebridgehills/{key}.osm.json', 'w'), separators=(',', ':'))
    cfg = {'id': f'stonebridgehills-{key}', 'name': f"Stonebridge Ranch Country Club – Hills {n['name']}", 'location': 'McKinney, TX',
           'par': n['par'], 'hcp': n['hcp'], 'shift': SHIFT, 'drop': DROP,
           'tees': [{'name': t, 'rating': None, 'slope': None, 'yards': y} for t, y in n['tees'].items()]}
    json.dump(cfg, open(f'stonebridgehills/{key}.config.json', 'w'), indent=1)
    run('build_course.py', f'stonebridgehills/{key}.osm.json', f'stonebridgehills/{key}.config.json', f'../data/stonebridgehills-{key}.json')
for key in NINES:
    other = [f'../data/stonebridgehills-{k}.json' for k in NINES if k != key]
    run('trim_far.py', f'../data/stonebridgehills-{key}.json', '15', '45', '-', *other)
for key in NINES:
    run('add_ob.py', 'stonebridgehills.boundary.osm.json', 'stonebridgehills.roads_houses.osm.json',
        f'stonebridgehills/{key}.config.json', f'../data/stonebridgehills-{key}.json')

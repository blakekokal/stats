#!/usr/bin/env python3
"""Turn an OpenStreetMap API export (api/0.6/map.json for a bbox round the course)
into the Overpass "out geom" files the shared scripts read.

Usage: osm_to_geom.py map.json   (writes ../southernoaks.osm.json, ../southernoaks.boundary.osm.json,
                                   ../southernoaks.roads_houses.osm.json, ../southernoaks.paths.osm.json)
Southern Oaks Golf Club (Burleson): OpenStreetMap has all 18 hole lines (with par) in three unnamed boundary
ways (1215810307, 1216594148, 1216594149), joined here and widened 35 m round #9, whose tee is just outside them. Only shapes and hole lines inside them are kept.
"""
import json, sys, os
from shapely.geometry import LineString
from shapely.ops import unary_union, polygonize
here = os.path.dirname(os.path.abspath(__file__))
NAME, WAYS = 'southernoaks', (1215810307, 1216594148, 1216594149)
els = json.load(open(sys.argv[1]))['elements']
nodes = {e['id']: {'lat': e['lat'], 'lon': e['lon']} for e in els if e['type'] == 'node'}
ways = {e['id']: e for e in els if e['type'] == 'way'}
def geom(w): return [nodes[n] for n in w['nodes'] if n in nodes]
def as_way(w): return {'type': 'way', 'id': w['id'], 'tags': w.get('tags', {}), 'geometry': geom(w)}
def as_rel(r):
    return {'type': 'relation', 'id': r['id'], 'tags': r.get('tags', {}), 'members': [
        {'type': 'way', 'ref': m['ref'], 'role': m['role'], 'geometry': geom(ways[m['ref']])}
        for m in r['members'] if m['type'] == 'way' and m['ref'] in ways]}
conv = lambda e: as_way(e) if e['type'] == 'way' else as_rel(e)
def area_of(e):
    ws = [e] if e['type'] == 'way' else [ways[m['ref']] for m in e['members'] if m['type'] == 'way' and m['ref'] in ways and m.get('role', 'outer') in ('outer', '')]
    lines = [LineString([(p['lon'], p['lat']) for p in geom(w)]) for w in ws if len(geom(w)) >= 2]
    return unary_union(list(polygonize(unary_union(lines)))).buffer(0)
A = unary_union([area_of(ways[w]) for w in WAYS]).buffer(0)
# #9's tee is just outside the mapped boundary (in the gap between two of its ways): take in 35 m round that hole
ext = [LineString([(p['lon'], p['lat']) for p in geom(e)]).buffer(0.00035) for e in els
       if e['type'] == 'way' and e.get('tags', {}).get('golf') == 'hole' and e['tags'].get('ref') == '9']
A = unary_union([A] + ext).buffer(0)
parts = list(A.geoms) if A.geom_type == 'MultiPolygon' else [A]
bound = [{'type': 'relation', 'id': 0, 'tags': {'leisure': 'golf_course', 'name': 'Southern Oaks Golf Club'},
          'members': [{'type': 'way', 'ref': i, 'role': 'outer', 'geometry': [{'lat': round(y, 7), 'lon': round(x, 7)} for x, y in g.exterior.coords]}
                      for i, g in enumerate(parts)]}]  # add_ob.py reads one boundary
feat, roads, paths = [], [], []
for e in els:
    t = e.get('tags', {})
    if e['type'] == 'node': continue
    if t.get('golf') == 'hole':
        l = LineString([(p['lon'], p['lat']) for p in geom(e)])
        if A.intersection(l).length > 0.5 * l.length: feat.append(as_way(e))
        continue
    if (t.get('golf') or t.get('natural') == 'water') and t.get('golf') not in ('cartpath', 'clubhouse', 'rough', 'driving_range', 'path'):
        a = area_of(e)
        if not a.is_empty and A.contains(a.representative_point()): feat.append(conv(e))
    if e['type'] == 'way' and (t.get('highway') or t.get('building')): roads.append(as_way(e))
    if e['type'] == 'way' and (t.get('golf') == 'cartpath' or t.get('highway') in ('path', 'footway', 'service', 'track')): paths.append(as_way(e))
dump = lambda name, x: json.dump({'elements': x}, open(os.path.join(here, '..', name), 'w'), separators=(',', ':'))
dump(f'{NAME}.osm.json', feat); dump(f'{NAME}.boundary.osm.json', bound); dump(f'{NAME}.roads_houses.osm.json', roads); dump(f'{NAME}.paths.osm.json', paths)
from collections import Counter
print(Counter(f['tags'].get('golf') or 'water' for f in feat), sorted(int(f['tags'].get('ref')) for f in feat if f['tags'].get('golf') == 'hole'))

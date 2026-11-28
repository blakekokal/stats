#!/usr/bin/env python3
"""Turn an OpenStreetMap API export (api/0.6/map.json for a bbox round the course)
into the Overpass "out geom" files the shared scripts read.

Usage: osm_to_geom.py map.json   (writes ../trophyclub.osm.json, ../trophyclub.boundary.osm.json,
                                   ../trophyclub.roads_houses.osm.json, ../trophyclub.paths.osm.json)
Trophy Club Country Club's Hogan course. OpenStreetMap has 17 of its hole lines (pars and lengths fit the club's
Hogan card): #1-#9 in relation 9601799 (unnamed), #10-#17 in relation 12045880 ("Trophy Club Country Club Golf
Course", which also holds the Whitworth course, not mapped hole by hole). #9 and #17 are tagged ref "No 9"/"No 17"
with par "9"/"17": refs fixed, pars from the card. #18 is added from its mapped tee box (way 709315844, 124 m from
#17's green) round the lake to its green, which OSM lacks (grown from the imagery after the build). The two boundaries are joined.
"""
import json, sys, os
from shapely.geometry import LineString
from shapely.ops import unary_union, polygonize
here = os.path.dirname(os.path.abspath(__file__))
NAME, RELS = 'trophyclub', (9601799, 12045880)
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
rels = [next(e for e in els if e['type'] == 'relation' and e['id'] == r) for r in RELS]
A = unary_union([area_of(r) for r in rels]).buffer(0)
bound = [{'type': 'relation', 'id': 0, 'tags': {'leisure': 'golf_course', 'name': 'Trophy Club Country Club'},
          'members': [m for r in rels for m in as_rel(r)['members'] if m['role'] in ('outer', '')]}]  # add_ob.py reads one boundary
feat, roads, paths = [], [], []
for e in els:
    t = e.get('tags', {})
    if e['type'] == 'node': continue
    if t.get('golf') == 'hole':
        l = LineString([(p['lon'], p['lat']) for p in geom(e)])
        if A.intersection(l).length > 0.5 * l.length:
            w = as_way(e); ref = t.get('ref', '').replace('No ', '')
            w['tags'] = {**t, 'ref': ref}; w['tags'].pop('par', None); feat.append(w)
        continue
    if (t.get('golf') or t.get('natural') == 'water') and t.get('golf') not in ('cartpath', 'clubhouse', 'rough', 'driving_range', 'path'):
        a = area_of(e)
        if not a.is_empty and A.contains(a.representative_point()): feat.append(conv(e))
    if e['type'] == 'way' and (t.get('highway') or t.get('building')): roads.append(as_way(e))
    if e['type'] == 'way' and (t.get('golf') == 'cartpath' or t.get('highway') in ('path', 'footway', 'service', 'track')): paths.append(as_way(e))
c = lambda w: (lambda P: {'lat': P.centroid.y, 'lon': P.centroid.x})(area_of(ways[w]))
# #18's green isn't mapped: the line runs from its tee round the lake's south end to the green the imagery shows
# (green_from_seed.py grows it there after the build); points before the config's shift
pt = lambda la, lo: {'lat': la - 1.3 / 111320, 'lon': lo + 0.9 / 93360}
feat.append({'type': 'way', 'id': -18, 'tags': {'golf': 'hole', 'ref': '18'},
             'geometry': [c(709315844), pt(32.999272, -97.18811), pt(32.999966, -97.187352), pt(33.000772, -97.187108)]})
dump = lambda name, x: json.dump({'elements': x}, open(os.path.join(here, '..', name), 'w'), separators=(',', ':'))
dump(f'{NAME}.osm.json', feat); dump(f'{NAME}.boundary.osm.json', bound); dump(f'{NAME}.roads_houses.osm.json', roads); dump(f'{NAME}.paths.osm.json', paths)
from collections import Counter
print(Counter(f['tags'].get('golf') or 'water' for f in feat), sorted(int(f['tags']['ref']) for f in feat if f['tags'].get('golf') == 'hole'))

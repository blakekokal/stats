"""Build Prairie Lakes – Blue (data/prairielakes-blue.json) from the owner's yardage book.
Run from tools/:  python3 prairielakes/blue/build.py
Needs prairielakes/m19.png (see ../README.md, step 1); Blue's half of it is cut out first, as the
whole mosaic runs the build out of memory. Then build_from_book.py, ponds only (the lake is OB),
add_ob.py and soften_shapes.py."""
import json, os, subprocess, sys
from PIL import Image
from shapely.geometry import Polygon
from shapely.ops import unary_union
run = lambda *a, **k: subprocess.run([sys.executable, *a], check=True, **k)
img, meta = 'prairielakes/m19blue.png', 'prairielakes/m19.png.meta'
if not os.path.exists(img):  # the south part, 13 tiles down
    Image.open('prairielakes/m19.png').crop((0, 3328, 5120, 6656)).save(img)
    z, x, y = open(meta).read().split(); open(img + '.meta', 'w').write(f'{z} {x} {int(y) + 13}')
out = '../data/prairielakes-blue.json'
run('build_from_book.py', 'prairielakes/blue', 'prairielakes/blue/yardage-book.pdf', img, out)
# the book's water reaches past its pages: keep the ponds on the course, not the lake (OB)
xy = lambda p: (p[1] * 93600, p[0] * 110900)
B = unary_union([Polygon([xy([p['lat'], p['lon']]) for p in e['geometry']]).buffer(0)
                 for e in json.load(open('prairielakes.boundary.osm.json'))['elements'] if e['type'] == 'way'])
d = json.load(open(out))
def pond(f):
    P = Polygon([xy(p) for p in f['p'][0]]).buffer(0); return P.intersection(B).area >= 0.5 * P.area
d['features'] = [f for f in d['features'] if f['t'] != 'water' or pond(f)]
d['attribution'] = 'Course outlines from the course yardage book, lined up on Esri World Imagery; course boundary © OpenStreetMap contributors (ODbL)'
json.dump(d, open(out, 'w'), separators=(',', ':'))
run('add_ob.py', 'prairielakes.boundary.osm.json', 'prairielakes.roads_houses.osm.json', 'prairielakes/ob.config.json', out)
run('tools/soften_shapes.py', 'data/prairielakes-blue.json', cwd='..')

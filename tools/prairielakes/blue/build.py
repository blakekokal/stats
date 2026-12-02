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
# Each set of tees plays from the box nearest its card yardage, measured from the pin back along
# the hole's line (the app measures from the tee forward, which misreads forward tees past a
# bend). Where the book has no box within 20 yd (Red and Green on 5, Red on 7), one goes on the
# line at the card's yardage. Saved as teeAt, so the app doesn't guess.
YD = 1.09361
def loc(p): return (p[1] * 93530 * YD, p[0] * 110900 * YD)  # yards, near enough here
def from_pin(h, p):  # yards from the pin back along the line to p's foot, plus how far off it p is
    L = [loc(q) for q in h['line']][::-1]; P = loc(p); best, run_ = None, 0
    for a, b in zip(L, L[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]; l2 = dx * dx + dy * dy or 1
        t = max(0, min(1, ((P[0] - a[0]) * dx + (P[1] - a[1]) * dy) / l2))
        f = (a[0] + t * dx, a[1] + t * dy); off = ((P[0] - f[0]) ** 2 + (P[1] - f[1]) ** 2) ** 0.5
        if best is None or off < best[1]: best = (run_ + t * l2 ** 0.5, off)
        run_ += l2 ** 0.5
    return best[0]
def at_yards(h, y):  # the point on the line y yards from the pin, and the line's heading there
    L = h['line'][::-1]; run_ = 0
    for a, b in zip(L, L[1:]):
        A, B_ = loc(a), loc(b); l = ((B_[0] - A[0]) ** 2 + (B_[1] - A[1]) ** 2) ** 0.5
        if run_ + l >= y or b is L[-1]:
            t = (y - run_) / l; return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], ((B_[0] - A[0]) / l, (B_[1] - A[1]) / l)
        run_ += l
def centre(f):
    r = f['p'][0][:-1]; return [sum(q[0] for q in r) / len(r), sum(q[1] for q in r) / len(r)]
for h in d['holes']:
    boxes = [f for f in d['features'] if f['t'] == 'tee' and f.get('h') == h['n']]
    h['teeAt'] = {}
    for t in d['tees']:
        want = t['yards'][h['n'] - 1]
        f = min(boxes, key=lambda f: abs(from_pin(h, centre(f)) - want))
        if abs(from_pin(h, centre(f)) - want) > 20:  # a 9 x 6 yd box on the line
            c, (ux, uy) = at_yards(h, want); C = loc(c)
            pts = [(C[0] + ux * a + uy * b, C[1] + uy * a - ux * b) for a, b in ((-4.5, -3), (4.5, -3), (4.5, 3), (-4.5, 3))]
            ring = [[round(y / 110900 / YD, 6), round(x / 93530 / YD, 6)] for x, y in pts]
            f = {'t': 'tee', 'p': [ring + [ring[0]]], 'h': h['n']}; d['features'].append(f); boxes.append(f)
            print('hole', h['n'], t['name'], want, 'yd: no box in the book, one added on the line')
        h['teeAt'][t['name']] = [round(v, 6) for v in centre(f)]
        print('hole', h['n'], t['name'], want, '->', round(from_pin(h, centre(f))))
json.dump(d, open(out, 'w'), separators=(',', ':'))
run('add_ob.py', 'prairielakes.boundary.osm.json', 'prairielakes.roads_houses.osm.json', 'prairielakes/ob.config.json', out)
run('tools/soften_shapes.py', 'data/prairielakes-blue.json', cwd='..')

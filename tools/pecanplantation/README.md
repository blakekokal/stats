# Pecan Plantation Country Club (Granbury, TX; private)

OpenStreetMap ("Pecan Plantation Country Club", way 1568768688) has all 18 hole lines with par, greens, fairways
(multipolygons), tee boxes, bunkers and ponds. The outlines fit the Esri imagery as they are (bunker fit; the
green fit's 10 m is spurious, checked by eye), and every bunker is on sand (the sand check's finds were roofs and
yards). `trim_far.py` drops the practice greens.

Scorecard from GolfPass (2965); its pars match OSM's (par 72), and OSM's hole lengths are within a few yards of
the Gold tees. Its tee table (Back, Middle, Front, Forward) rates other lengths, except Middle, which matches
Gold/Black within 10 yards; the other tees have no rating.

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-97.6930,32.3460,-97.6750,32.3690" -o map.json`
2. `python3 tools/pecanplantation/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 build_course.py pecanplantation.osm.json pecanplantation.config.json ../data/pecanplantation.json`
   - `python3 trim_far.py ../data/pecanplantation.json`
   - `python3 fetch_tiles.py 19 32.3465 -97.6925 32.3685 -97.6755 pecanplantation/m19.png`
   - `python3 add_ob.py pecanplantation.boundary.osm.json pecanplantation.roads_houses.osm.json pecanplantation.config.json ../data/pecanplantation.json`
   - `python3 trees_from_imagery.py ../data/pecanplantation.json pecanplantation/m19.png ../data/pecanplantation.json`
   - from the repo root: `python3 tools/soften_shapes.py data/pecanplantation.json` and `python3 tools/elevation.py pecanplantation`

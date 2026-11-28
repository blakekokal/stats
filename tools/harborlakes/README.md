# Harbor Lakes Golf Club (Granbury, TX)

OpenStreetMap (relation 9435723, unnamed) has all 18 hole lines with par, greens, fairways (multipolygons), tee
boxes, bunkers and ponds. The outlines sit 1.3 m east and 1.5 m south of the Esri imagery (fitted to the greens:
the orange-tan sand is too dull for the bunker fit) and are shifted onto it. The sand check flags 18 bunkers, but
14 are tan sand by eye; the other 4, on grass, are dropped (`drop`). `trim_far.py` drops the practice greens.

Scorecard from GolfPass (14923); its pars match OSM's (par 72). Men's ratings, matched by total yards.

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-97.7730,32.4170,-97.7565,32.4395" -o map.json`
2. `python3 tools/harborlakes/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 build_course.py harborlakes.osm.json harborlakes.config.json ../data/harborlakes.json`
   - `python3 trim_far.py ../data/harborlakes.json`
   - `python3 fetch_tiles.py 19 32.4175 -97.7725 32.4390 -97.7570 harborlakes/m19.png`
   - `python3 add_ob.py harborlakes.boundary.osm.json harborlakes.roads_houses.osm.json harborlakes.config.json ../data/harborlakes.json`
   - `python3 trees_from_imagery.py ../data/harborlakes.json harborlakes/m19.png ../data/harborlakes.json`
   - from the repo root: `python3 tools/soften_shapes.py data/harborlakes.json` and `python3 tools/elevation.py harborlakes`

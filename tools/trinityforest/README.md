# Trinity Forest Golf Club (Dallas, TX; private)

OpenStreetMap ("Trinity Forest Golf Club", relation 13643297) has all 18 hole lines with par, greens, fairways
(mostly multipolygons), bunkers and the pond; no tee boxes (`fill_from_imagery.py --tees` adds one per hole). The
outlines sit 2 m west and 6.5 m south of the Esri imagery, judged by eye on greens and bunkers (the tan sand
defeats the bunker fit, the green fit only finds part of it), and are shifted onto it. Twenty small OSM "bunkers"
in the native grass, with no sand, are dropped (`drop`); the others are tan sand, kept.

Scorecard from GolfPass (35906), with its nines swapped back: the club's #1 is the short par 5, #9 the 505-yard
par 4, #14 the 630-yard par 5 and #18 a par 4, as in OSM. The card is par 72; OSM tags #11 par 4 (the Byron Nelson
played it at par 71). Men's ratings for Blue, White and Red, whose tee-table lengths are within 30 yards.

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-96.7265,32.7030,-96.7075,32.7135" -o map.json`
2. `python3 tools/trinityforest/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 build_course.py trinityforest.osm.json trinityforest.config.json ../data/trinityforest.json`
   - `python3 trim_far.py ../data/trinityforest.json`
   - `python3 fetch_tiles.py 19 32.7035 -96.7260 32.7130 -96.7080 trinityforest/m19.png`
   - `python3 fill_from_imagery.py ../data/trinityforest.json trinityforest/m19.png ../data/trinityforest.json --tees --paths trinityforest.paths.osm.json`
   - `python3 add_ob.py trinityforest.boundary.osm.json trinityforest.roads_houses.osm.json trinityforest.config.json ../data/trinityforest.json`
   - `python3 trees_from_imagery.py ../data/trinityforest.json trinityforest/m19.png ../data/trinityforest.json`
   - from the repo root: `python3 tools/soften_shapes.py data/trinityforest.json` and `python3 tools/elevation.py trinityforest`

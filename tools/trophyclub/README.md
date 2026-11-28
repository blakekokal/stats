# Trophy Club Country Club – Hogan (Trophy Club, TX; private)

OpenStreetMap has 17 of the Hogan course's hole lines (their pars and lengths fit the club's Hogan card): #1-#9 in
relation 9601799 (unnamed), #10-#17 in relation 12045880 ("Trophy Club Country Club Golf Course", which also holds
the Whitworth course, not mapped hole by hole, so not built). `osm_to_geom.py` joins the two boundaries, fixes #9's
and #17's refs (tagged "No 9"/"No 17" with par "9"/"17") and adds #18: from its mapped tee box round the lake's
south end to its green, which OSM lacks (grown from the imagery with `green_from_seed.py --auto --hull`; OSM's
#18 fairway is kept). The outlines sit 0.9 m east and 1.3 m south of the Esri imagery (bunker and green fits agree)
and are shifted onto it. Every OSM bunker is on sand. `trim_far.py` drops Whitworth's shapes and the practice greens.

Scorecard from GolfPass (3365, Hogan Course), par 72. Its tee table rates other lengths than the card's tees, so no
ratings are given.

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-97.2080,32.9880,-97.1650,33.0130" -o map.json`
2. `python3 tools/trophyclub/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 build_course.py trophyclub.osm.json trophyclub.config.json ../data/trophyclub.json`
   - `python3 fetch_tiles.py 19 32.9900 -97.2060 33.0110 -97.1690 trophyclub/m19.png`
   - `python3 green_from_seed.py ../data/trophyclub.json trophyclub/m19.png ../data/trophyclub.json 33.000772,-97.187108 --auto --hull`
   - `python3 trim_far.py ../data/trophyclub.json`
   - `python3 add_ob.py trophyclub.boundary.osm.json trophyclub.roads_houses.osm.json trophyclub.config.json ../data/trophyclub.json`
   - `python3 trees_from_imagery.py ../data/trophyclub.json trophyclub/m19.png ../data/trophyclub.json`
   - from the repo root: `python3 tools/soften_shapes.py data/trophyclub.json` and `python3 tools/elevation.py trophyclub`

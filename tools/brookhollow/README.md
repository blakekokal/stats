# Brook Hollow Golf Club (Dallas, TX; private)

OpenStreetMap ("Brook Hollow Golf Club", way 27111495) has the 18 hole lines (no par tags), fairways, ponds and
greens, but its greens are small blobs a few metres off the real ones and it has no tee boxes or bunkers. The
winter imagery shows the overseeded greens and white sand clearly against dormant grass, so:

- greens: all 18 grown from the imagery at OSM's pins (`green_from_seed.py --auto --hull`; #8, #9, #10, #13 and
  #15 with `--tol 16 --hull`), OSM's dropped; the pins move to them;
- tee boxes: `fill_from_imagery.py --tees` (one per hole, at the line's start);
- bunkers: `fill_from_imagery.py --bunkers` twice, with the default sand thresholds and with `--sand 170,60,6`
  (which traces the duller parts too), judged by eye (roofs, range strips, the rocky creek bed and water edges
  left out) and overlapping pieces merged: 100 bunkers. A few in shade are missed.

OSM's hole lines and fairways are kept with no shift (the fairways can't be checked against dormant grass).

Scorecard from GolfPass (2862), par 70. Its tee table (par 71, other tee names and lengths) is from an older card,
so no ratings are given.

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-96.8735,32.8250,-96.8600,32.8380" -o map.json`
2. `python3 tools/brookhollow/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 build_course.py brookhollow.osm.json brookhollow.config.json ../data/brookhollow.json`
   - `python3 trim_far.py ../data/brookhollow.json`
   - `python3 fetch_tiles.py 19 32.8255 -96.8730 32.8375 -96.8605 brookhollow/m19.png`
   - greens as above (drop the course's greens first), then
     `python3 fill_from_imagery.py ../data/brookhollow.json brookhollow/m19.png ../data/brookhollow.json --tees --paths brookhollow.paths.osm.json`
   - `python3 add_ob.py brookhollow.boundary.osm.json brookhollow.roads_houses.osm.json brookhollow.config.json ../data/brookhollow.json`
   - bunkers as above, then `python3 trees_from_imagery.py ../data/brookhollow.json brookhollow/m19.png ../data/brookhollow.json`
   - from the repo root: `python3 tools/soften_shapes.py data/brookhollow.json` and `python3 tools/elevation.py brookhollow`

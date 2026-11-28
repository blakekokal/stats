# Country View Golf Club (Lancaster, TX)

OpenStreetMap ("Country View Golf Club", way 671879541) has the 18 hole lines (par tag on #8 only), greens and
ponds; no tee boxes, fairways or bunkers. The greens fit the Esri imagery as they are (no shift).
`fill_from_imagery.py --fairways missing --tees` adds a tee box per hole and traces the fairways from dormant
winter imagery (approximate: worth tidying in the editor); `--bunkers` finds no sand in it, so the course has
none here.

Scorecard from GolfPass (3088), par 70. Men's ratings; Red's is the women's.

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-96.7735,32.5715,-96.7565,32.5860" -o map.json`
2. `python3 tools/countryview/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 build_course.py countryview.osm.json countryview.config.json ../data/countryview.json`
   - `python3 trim_far.py ../data/countryview.json`
   - `python3 fetch_tiles.py 19 32.5720 -96.7730 32.5855 -96.7570 countryview/m19.png`
   - `python3 fill_from_imagery.py ../data/countryview.json countryview/m19.png ../data/countryview.json --fairways missing --tees --paths countryview.paths.osm.json`
   - `python3 add_ob.py countryview.boundary.osm.json countryview.roads_houses.osm.json countryview.config.json ../data/countryview.json`
   - `python3 trees_from_imagery.py ../data/countryview.json countryview/m19.png ../data/countryview.json`
   - from the repo root: `python3 tools/soften_shapes.py data/countryview.json` and `python3 tools/elevation.py countryview`

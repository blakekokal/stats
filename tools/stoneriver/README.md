# Stone River Golf Club (Royse City, TX)

OpenStreetMap ("Stone River Golf Club", way 1097057989) has the 18 hole lines with par, 17 greens, one tee box per
hole and the ponds; no fairways or bunkers (the imagery shows no sand on the course). #14's missing green is grown
from the imagery (`green_from_seed.py --auto --hull`) and the fairways are traced from it
(`fill_from_imagery.py --fairways missing`; approximate, #15's couldn't be told from the rough: worth tidying in
the editor). The outlines sit 1.8 m east and 0.5 m south of the Esri imagery (green fit) and are shifted onto it.

Scorecard from GolfPass (22808; formerly Aaki Ranch); its pars match OSM's (par 72). Ratings as its tee table
gives them (Red's is likely the women's: the table doesn't say).

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-96.3195,32.9505,-96.3045,32.9630" -o map.json`
2. `python3 tools/stoneriver/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 build_course.py stoneriver.osm.json stoneriver.config.json ../data/stoneriver.json`
   - `python3 trim_far.py ../data/stoneriver.json`
   - `python3 fetch_tiles.py 19 32.9510 -96.3190 32.9625 -96.3050 stoneriver/m19.png`
   - `python3 green_from_seed.py ../data/stoneriver.json stoneriver/m19.png ../data/stoneriver.json 32.952750,-96.317610 --auto --hull`
   - `python3 fill_from_imagery.py ../data/stoneriver.json stoneriver/m19.png ../data/stoneriver.json --fairways missing --tees --paths stoneriver.paths.osm.json`
   - `python3 add_ob.py stoneriver.boundary.osm.json stoneriver.roads_houses.osm.json stoneriver.config.json ../data/stoneriver.json`
   - `python3 trees_from_imagery.py ../data/stoneriver.json stoneriver/m19.png ../data/stoneriver.json`
   - from the repo root: `python3 tools/soften_shapes.py data/stoneriver.json` and `python3 tools/elevation.py stoneriver`

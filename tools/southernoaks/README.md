# Southern Oaks Golf Club (Burleson, TX)

OpenStreetMap has all 18 hole lines with par, greens, fairways (multipolygons), tee boxes, bunkers and ponds, in
three unnamed boundary ways (1215810307, 1216594148, 1216594149; #6-#8 are in the southern two). `osm_to_geom.py`
joins them and widens the boundary 35 m round #9, whose tee is just outside it. The outlines sit 0.4 m east and
1.2 m south of the Esri imagery (bunker and green fits agree) and are shifted onto it. Two OSM bunkers on grass are
dropped (`drop`) and one the imagery shows is added (`keep_found_bunkers.py`). `trim_far.py` drops the practice greens.

Scorecard from GolfPass (2802, Southern Oaks Golf & Tennis Club); its pars match OSM's (par 72). Ratings matched
by total yards (White's length is 140 yards off the tee table's, so it has none); Red's is the women's.

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-97.3060,32.5380,-97.2825,32.5630" -o map.json`
2. `python3 tools/southernoaks/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 build_course.py southernoaks.osm.json southernoaks.config.json ../data/southernoaks.json`
   - `python3 trim_far.py ../data/southernoaks.json`
   - `python3 fetch_tiles.py 19 32.5460 -97.3050 32.5615 -97.2838 southernoaks/m19.png`
   - `python3 hazards_from_imagery.py ../data/southernoaks.json southernoaks/m19.png haz.json`,
     `python3 bunkers_from_imagery.py ../data/southernoaks.json haz.json southernoaks/m19.png chk.json`, then
     `python3 keep_found_bunkers.py ../data/southernoaks.json chk.json ../data/southernoaks.json 32.557844,-97.290151`
   - `python3 add_ob.py southernoaks.boundary.osm.json southernoaks.roads_houses.osm.json southernoaks.config.json ../data/southernoaks.json`
   - `python3 trees_from_imagery.py ../data/southernoaks.json southernoaks/m19.png ../data/southernoaks.json`
   - from the repo root: `python3 tools/soften_shapes.py data/southernoaks.json` and `python3 tools/elevation.py southernoaks`

# Hidden Creek Golf Club (Burleson, TX)

OpenStreetMap ("Hidden Creek Golf Course", way 667757954) has all 18 hole lines with par, but only 6 greens, a few
tee boxes, fairways and bunkers, and the ponds. From the (winter) Esri imagery:

- the 12 missing greens grown at the hole lines' ends (`green_from_seed.py --auto --hull`; the overseeded greens
  stand out against the dormant grass);
- fairways and tee boxes: `fill_from_imagery.py --fairways missing --tees` (approximate from dormant grass: worth
  tidying in the editor);
- bunkers: `fill_from_imagery.py --bunkers` finds 19 white-sand bunkers OSM lacks, all real by eye; OSM's 10 are on
  sand too.

The outlines fit the imagery as they are (green fit), so no shift.

Scorecard from GolfPass (2801); its pars match OSM's (par 72). Ratings as its tee table gives them (it marks no
women's tee; Silver has none).

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-97.3195,32.5245,-97.3080,32.5410" -o map.json`
2. `python3 tools/hiddencreek/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 build_course.py hiddencreek.osm.json hiddencreek.config.json ../data/hiddencreek.json`
   - `python3 fetch_tiles.py 19 32.5250 -97.3190 32.5405 -97.3085 hiddencreek/m19.png`
   - `python3 green_from_seed.py ../data/hiddencreek.json hiddencreek/m19.png ../data/hiddencreek.json <the 12 hole-line ends with no green> --auto --hull`
   - `python3 fill_from_imagery.py ../data/hiddencreek.json hiddencreek/m19.png ../data/hiddencreek.json --fairways missing --tees --paths hiddencreek.paths.osm.json`
   - `python3 add_ob.py hiddencreek.boundary.osm.json hiddencreek.roads_houses.osm.json hiddencreek.config.json ../data/hiddencreek.json`
   - `python3 fill_from_imagery.py ../data/hiddencreek.json hiddencreek/m19.png ../data/hiddencreek.json --bunkers --paths hiddencreek.paths.osm.json`
   - `python3 trees_from_imagery.py ../data/hiddencreek.json hiddencreek/m19.png ../data/hiddencreek.json`
   - from the repo root: `python3 tools/soften_shapes.py data/hiddencreek.json` and `python3 tools/elevation.py hiddencreek`

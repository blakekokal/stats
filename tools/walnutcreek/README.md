# Walnut Creek Country Club – Pecan (Mansfield, TX; private)

OpenStreetMap has the Pecan course's 18 hole lines (no par tags; their lengths are within a few yards of the card's
Gold tees), the ponds and the course boundary (relation 9232829), nothing else. The Oak course next door has only
#1-#3 and #18 mapped, so it isn't built; `osm_to_geom.py` keeps the Pecan hole lines by way id.

Everything else comes from the dormant winter Esri imagery, so it's approximate (worth tidying in the editor):
- Greens: grown at each hole line's end with `green_from_seed.py` (`--auto --hull`, with `--open 2` and `--open 3`,
  and `--tol 12 --hull --open 2`), keeping for each hole the trace closest to a typical 480 m² green, checked by
  eye. #14's traces all failed: it has a round 450 m² placeholder at the line's end.
- Fairways and tee boxes: `fill_from_imagery.py --fairways missing --tees`.
- Bunkers: `fill_from_imagery.py --bunkers` (after `add_ob.py`): 26 kept by eye (a bridge and a parking lot left out).
No shift (the hole lines end on the greens).

Scorecard from GolfPass (3133, Pecan at Walnut Creek Country Club), par 70. Ratings matched by total yards: White's
is the men's, Red's the women's; the other tees' lengths differ from the tee table's.

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-97.1500,32.5700,-97.1150,32.5950" -o map.json`
2. `python3 tools/walnutcreek/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 build_course.py walnutcreek.osm.json walnutcreek.config.json ../data/walnutcreek.json`
   - `python3 fetch_tiles.py 19 32.5760 -97.1285 32.5970 -97.1175 walnutcreek/m19.png`
   - greens as above, then
     `python3 fill_from_imagery.py ../data/walnutcreek.json walnutcreek/m19.png ../data/walnutcreek.json --fairways missing --tees --paths walnutcreek.paths.osm.json`
   - `python3 add_ob.py walnutcreek.boundary.osm.json walnutcreek.roads_houses.osm.json walnutcreek.config.json ../data/walnutcreek.json`
   - `python3 fill_from_imagery.py ../data/walnutcreek.json walnutcreek/m19.png found.json --bunkers --paths walnutcreek.paths.osm.json`,
     then `python3 keep_found_bunkers.py ../data/walnutcreek.json found.json ../data/walnutcreek.json <the real ones>`
   - `python3 trees_from_imagery.py ../data/walnutcreek.json walnutcreek/m19.png ../data/walnutcreek.json`
   - from the repo root: `python3 tools/soften_shapes.py data/walnutcreek.json` and `python3 tools/elevation.py walnutcreek`

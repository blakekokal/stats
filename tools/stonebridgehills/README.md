# Stonebridge Ranch Country Club – Hills (McKinney, TX; private): Chisholm and Cimarron nines

The Hills is three nines (Chisholm, Cimarron, Saddleback). OpenStreetMap has 18 hole lines with par, numbered 1-18
in four unnamed boundary ways (518438371, 518438372, 518438378, 518438380): 1-9 are Chisholm and 10-18 Cimarron,
by par and length against the club's nine-hole cards. Saddleback isn't mapped, so only the two nines are built,
played together as 18 (`nines: 'stonebridgehills'` in `js/app.js`).

- `osm_to_geom.py` joins the four boundary ways; `build.py` splits holes and shapes into the two nines (each shape
  to the nine of its nearest hole line), renumbers Cimarron 1-9, then runs `build_course.py`, `trim_far.py`
  (practice greens; counting the other nine's holes) and `add_ob.py`.
- No shift: the outlines fit the Esri imagery (Chisholm's bunker fit is within a metre).
- Bunkers: Chisholm's all sit on sand. Cimarron's were redone since OSM was mapped: its 24 OSM bunkers on grass
  are swapped for the 15 the imagery shows (`bunkers_from_imagery.py`, roofs and debris left out, then
  `swap_bunkers.py`, which cut sand out of 2 greens).
- Scorecard: GolfPass's nine-hole cards (3154 Chisholm, 12723 Cimarron); they give no ratings.

1. `curl -A course-builder "https://api.openstreetmap.org/api/0.6/map.json?bbox=-96.6960,33.1745,-96.6755,33.1975" -o map.json`
2. `python3 tools/stonebridgehills/osm_to_geom.py map.json`
3. From `tools/`:
   - `python3 stonebridgehills/build.py`
   - `python3 fetch_tiles.py 19 33.1755 -96.6945 33.1965 -96.6765 stonebridgehills/m19.png`
   - Cimarron's bunkers: `hazards_from_imagery.py` + `bunkers_from_imagery.py ... chk.json`, drop the false finds,
     `python3 swap_bunkers.py ../data/stonebridgehills-cimarron.json chk.json ../data/stonebridgehills-cimarron.json`
   - `python3 trees_from_imagery.py ../data/stonebridgehills-<nine>.json stonebridgehills/m19.png ../data/stonebridgehills-<nine>.json`
   - from the repo root: `python3 tools/soften_shapes.py data/stonebridgehills-<nine>.json` and `python3 tools/elevation.py stonebridgehills-<nine>`

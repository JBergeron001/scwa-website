# 3D Watershed Map Library: adding counties

These scripts build the data behind `watershed-maps.html` (the gallery) and `watershed-map.html` (the 3D viewer).

## Add a county

```
pip install shapely pyshp numpy pillow playwright
python3 tools/watershed-maps/build_county.py <county GEOID> watershed-maps/data/<county GEOID> [--with=<GEOID>,...]
python3 -m http.server 8765            # in another terminal, from the site folder
python3 tools/watershed-maps/thumbs.py http://localhost:8765 . <county GEOID>
python3 tools/watershed-maps/build_manifest.py .
```

- The county GEOID is the 5-digit state + county FIPS code (St. Louis County, Missouri is 29189).
- `--with` adds another area inside the same map with a pink outline. St. Louis County uses `--with=29510` for the City of St. Louis.
- `build_manifest.py` refreshes the gallery list and the Midwest locator map. Counties in its `EXCLUDE` list
  (St. Charles County, 29183) never appear in the library.
- Downloads are cached in `tools/watershed-maps/raw/`, which is not committed.

## Data sources (public domain or open data)

- Elevation: Terrain Tiles on AWS Open Data (U.S. Geological Survey 3D Elevation Program in the U.S.)
- Watersheds (10-digit) and subwatersheds (12-digit): U.S. Geological Survey Watershed Boundary Dataset
- County, place, area water, linear water and roads: U.S. Census Bureau cartographic boundary files and TIGER/Line 2023
- Parks, schools, colleges, hospitals, fire stations and city halls: OpenStreetMap (ODbL, credit "© OpenStreetMap contributors")
- Each county folder has a notes.json: add your own text for the county, a watershed or a subwatershed and it shows under the About text.

## Town names and city limits

After building a county, run `python3 tools/watershed-maps/patch_places.py watershed-maps/data <GEOID>`. It replaces town labels and city-limit lines using the Census Bureau 2025 place list: only active incorporated places get city limits, labels add large census-designated communities (25+ sq km), and inactive or dissolved places (like Toonsville or Pinhook, MO) are never shown.

## Paved surface (land cover)

Run `python3 tools/watershed-maps/add_impervious.py watershed-maps/data <GEOID>` after building a county. It adds the National Land Cover Database 2021 impervious-surface layer (percent paved or roofed) to each map file. The viewer uses it for the Paved % button, the built-up breakdown in the side panel, and rain travel speeds.

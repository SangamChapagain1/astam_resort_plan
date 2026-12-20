# Astam Resort 3D

Run `npm run dev` and open [the walkthrough](http://127.0.0.1:5173/) in a browser with WebGL 2 and hardware acceleration. See the [project README](../README.md) for local setup, scripts, and deployment.

For offline use, run `npm run offline` with Python 3 and open **Astam Resort 3D.html** directly in a desktop browser. The page contains the code, elevation grids, imagery, characters, textures, skies and audio. Loading the assets and compiling the shaders can take a few seconds.

Start inside the [villa](http://127.0.0.1:5173/#suite) or [Round Block lobby](http://127.0.0.1:5173/#lobby). Open the [pool terrace](http://127.0.0.1:5173/#pool), [swing garden](http://127.0.0.1:5173/#play), [Round Block](http://127.0.0.1:5173/#round), [first villa](http://127.0.0.1:5173/#villa) or [hillside cottage](http://127.0.0.1:5173/#cottage) directly. These same fragments work at the end of the hosted address.

## Start at the pool

- **Walk** with W and S or the up and down arrows. Use A and D or the left and right arrows to turn. Hold Shift to jog. Drag to look around. Scroll to move the third-person camera closer or farther away.
- **Press V** for first person, **H** to hide the controls and **P** to save a JPEG of the rendered view. The sun button switches between daylight and golden hour. The speaker button enables ambient birds. Touch devices have movement controls.
- **Places → Buildings** lists all 16 enterable structures. Pick one to face its door, then walk forward or press **E**. The camera switches to eye level. Press **E** inside to step outside again. The same actions are available as on-screen buttons.
- **Upstairs** is available in the Round Block, restaurant, apartment and view tower. Walk up the two flights, turning at the landing, or press **R** to cycle through levels. On the minimap, gold dots mark entrances and a gold outline marks the stairwell.
- **Places → Proposals** keeps the eight proposed areas together. The pool water is a visual feature. The pool edge blocks walking.
- **Places → View neighborhood** shows the nearby village. Scroll down in Places to toggle the neighborhood, or switch off just the extra satellite estimates. The surrounding buildings are exterior scenery.
- **Guided walk** follows an illustrative 257 m route from the arrival court through the gardens and past the villas. Use movement keys or Escape to end it.
- **Site** shows the parcel and its surroundings. Select an object or choose a place to inspect the mapped dimensions. Choose **At the door** or **Go inside** for buildings. **Walk here** takes you to outdoor features. The layer switches in Places control the mapped structures, proposals and path.
- **Site → Parcel plan** opens the [north-up plan](data/parcel-plan.svg). Select the drawing to magnify it or save the vector file. The numbered shapes follow the supplied proposal IDs. The rust line is the original parcel, including the portions that cross existing structures.
- **Site → Field terraces** shows a west-to-east section of the fields. Move over the chart to follow the grade in 3D. The dashed trace interpolates the 8 m terrain data. The gold trace uses the same surface as the walker. The optional contours are 1 m apart.
- **Site → Road & parking** follows the approach to the parking plot. Use **Proposals** to compare the original structures with the proposed buildings, drop-off and parking. Graded ground remains visible in both views. The concept footpath has its own switch under **Places**.
- **Region** shows the terrain surrounding Astam with a site marker. Drag to orbit and scroll to zoom in both aerial views.

Earlier design previews, before the terrain update — [Round Block](previews/Round%20Block%20atrium.jpg) · [Reading gallery](previews/Reading%20gallery.jpg) · [Cottage](previews/Cottage%20bedroom.jpg) · [Dining hall](previews/Dining%20hall.jpg) · [Observation deck](previews/Observation%20deck.jpg) · [Neighborhood](previews/Astam%20neighborhood.jpg)

[Pool terrace](previews/Pool%20terrace.jpg) · [Golden hour](previews/Golden%20hour.jpg) · [Villa interior](previews/Villa%20interior.jpg) · [Pool and lodge](previews/Pool%20and%20lodge.jpg) · [Regional terrain](previews/Regional%20terrain.jpg)

## What the model represents

The scene is centred at **28.29370° N, 83.90727° E**, in Thulikuwa, Machhapuchhre Ward 6, Gandaki, Nepal. East is +X, south is +Z and vertical scale is 1:1. The two supplied shapefiles share a local metre grid after reprojection. `Resort_Complete` in WGS 84 supplies the parcel and 13 site features. `resort-proposed-areas` in WGS 84 / UTM zone 44N supplies 12 polygons for eight proposals, including three 6 × 8 m villas and a 15 × 6 m pool within the 21 × 16 m terrace. The water area is included in the terrace area. The original mapped features' Area field is displayed as supplied because its units are unconfirmed.

The supplied Land polygon has a horizontal area of **9,904.9 m²** in local east and north metres. The saved Area value of **11,291** has unconfirmed units. The model preserves the original line. The Round Block, GateHouse, Hall Extension and View Tower partially cross it. All 12 proposal outlines fit to the millimetre rounding of the stored coordinates. The trail touches the southeast edge. These are checks on the drawings, not a cadastral determination.

### Children’s nature play

Proposal 3 defines a 20 × 16 m area. The new two-seat swing sits about 3.6 m from its previous position so that the four stone footings and wood-chip bed share a single terrace. A side path joins the walking route, and ten stone steps connect the higher field. The equipment, paths, shade trees and planting are design choices within the model. The underlying terrain and mapped proposal outline are unchanged.

### Local relief and access

[NepalDTM v2.1](https://doi.org/10.5281/zenodo.24483836) by Achyut Paudel, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), supplies the 8 m bare-earth estimates. The model uses tile E0192N3120 in UTM 45N with EGM2008 heights. All 154 native pixel centres inside the parcel carry the adjusted High Mountain Asia stereo flag. Their heights range from 1,503.49 to 1,524.12 m. Auxiliary expected errors range from 0.6 to 2.7 m with median 1.3 m. Those are the dataset's estimates for grid cells. They do not measure the accuracy of individual banks or structures.

The site surface ranges from roughly **1,502 to 1,525 m** when sampled over the full polygon, including the narrow tips between source cells. The ground was reprojected, interpolated and modified. We used the annotated image and [Google Maps satellite view](https://www.google.com/maps/@28.29413,83.90757,307m/data=!3m1!1e3) to interpret the bends of the western fields and check alignment at the Round Block and hall. Bank geometry is approximate. Obscured ends and fields farther south and east are illustrative. Each strip samples toward its middle to retain its natural lengthwise slope. The bank adjustment is limited to 1.35 m per side before smoothing. Additional estimated grading applies at structures, the lane and parking bay. The median absolute difference from the interpolated ground inside the parcel is approximately 0.15 m. That difference describes the modeling edits alone.

The [entrance from Dhital Astam Path](https://www.openstreetmap.org/way/1178033578) joins the [older track](https://www.openstreetmap.org/way/232100620) south of the Round Block. The earlier context export clipped the track at the property. The viewer restores it and smooths the line around the two building footprints. The retained entrance and track are attributed to [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The mapped track predates this project, and parts run outside the supplied line. The Round Block's inferred entrance uses its west-facing wall so the steps stay off the road.

The marked clearing overlaps the swimming terrace. The 3D study keeps the original 12 × 18 m parking polygon, fits five west-facing bays along one edge, and places a proposed 6.6 × 2.55 m unloading bay beside the lane. The short spur, striped spaces and unloading bay are design suggestions. The 10 m stretches with the greatest grade in this model reach about **22% on the lane** and **17% on the spur**. These are preliminary estimates from modified terrain. The visualization does not establish safe vehicle operation. Check access rights, usable widths, gradients, retaining work, drainage and vehicle turning space on site.

[Copernicus DEM GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) supplies surface heights at approximately 30 m spacing, referenced to EGM2008. Buildings and vegetation may affect these readings.

| View | Ground coverage | Mesh spacing |
| --- | ---: | ---: |
| Property and fields | 264 m square | 0.5 m modeled |
| Around the property | 960 m square | 3 m interpolated, blended at the edge |
| Village | 1.536 km square | 6 m interpolated |
| Valley | 16.128 km square | 48 m |
| Horizon | 92.16 km square | 192 m |

The mountains are 3D geometry. [Sentinel-2 Level-2A true-colour imagery](https://registry.opendata.aws/sentinel-2-l2a-cogs/) from 3 February 2025 was reprojected into the terrain grid. The valley uses 10 m imagery and the broader region uses a 22.5 m resampling. The southernmost 5.76 km and gaps outside the optical swath use a blended vegetation colour. Close to the resort the ground uses detailed textures, grass and planting.

**Design assumptions.** The GIS data gives horizontal outlines. The floor levels, steps, retaining walls, roofs, interiors, planting, furniture, access paths and lighting are one proposed interpretation. The site location has not been checked against field control. A measured topographic survey and architectural drawings are needed for design levels, drainage, exact views and construction. The sky photographs, guest, bird flight and ambient sound are illustrative. Light presets are artistic and do not simulate solar position on a particular date.

## Buildings and neighborhood

The 12 enclosed buildings and roofed structures in the original layer, the three proposed villas and the proposed pool service building have navigable floors. The thirteenth original feature is an outdoor campfire. The timberwork, shutters, brass signs, window boxes, entrance locations, furniture, internal partitions and upper levels are illustrative. A few structures such as the lookout extend beyond the parcel line in the source material, so the line is a visual reference and does not block access.

The surrounding layer covers a 1.5 × 1.5 km square. Features are expressed in the same local metres as the resort. The supplied footprints take priority. No live network requests are needed to display the data. Choose **Controls and sources → Map data** to download the local geometry and attribution from the standalone file.

- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The [local map](https://www.openstreetmap.org/#map=17/28.29370/83.90727) supplied 342 building outlines and 7,863 m of roads, tracks and footpaths after clipping. There are 25 sections of 23 ways. Building way edits in this extract range from 2013 to February 2022. Road way edits extend to May 2025. These dates describe map edits and do not establish construction dates or present-day occupancy.
- [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), [CDLA Permissive 2.0](vendor/LICENSE-CDLA-Permissive-2.0.txt). A separate layer shows 37 satellite detections with a reported confidence of at least 0.95, after removing small features, overlaps and detections close to mapped roads, the resort and other buildings. The Nepal tile 123130331 was uploaded on 23 February 2026. Acquisition dates for individual images are unknown. These are possible additional structures. Use the **Satellite-only estimates** switch to compare.
- Neither source confirms the current appearance of each home. Roof shape, color, balconies, number of floors, windows and lighting are illustrative. Road widths and surface treatments use estimates where tags are missing. Recent changes and small structures can be absent.

## Walkthrough lighting

The walkable scene uses AgX tone mapping, live shadows, filtered floor reflections and a mirror across the water. The pool shader refracts the view onto tiled walls and a floor at an illustrative depth of 1.29 m. In the atrium, the planter, timber brackets, gallery joinery and warm lighting are design studies. Borders and crop stems follow the existing terrain. Crop height and colour are illustrative.

The browser downloads a compressed light map of about 6.9 MiB in `data/art/illumination.bin`. Its 25 cm samples store sky access, nearby occlusion, indirect daylight and lamp light. Separate maps at 4 cm spacing add contact shadows on 22 floors and deck surfaces. The sky and moving sun respond to the light switch. Both presets reuse the precomputed geometry and indirect daylight, so some reflections and bounced light differ from a full Cycles render. A browser without gzip stream support falls back to the live sky, shadows and lights.

The checked-in light map works with the normal web and offline builds. To refresh it after moving furniture, walls, terrain or lamps, run the following from `astam-3d/` with Node 22 and a C++17 compiler. Set `CXX` if the compiler executable has a different name from `c++`.

```sh
node tools/bake.mjs
npm test
```

The optional bake builds the scene from the local meshes and room definitions, traces the static geometry and approximates nearby tree canopies. It writes the packed light map and removes its temporary compiler output. Include the regenerated binary in the same commit as the geometry changes. Rebuild the offline file if you use it.

## Blender models and villa render

The seven original models in `data/art/astam_fittings.glb` are the entrance carving, copper lantern, basket pendant, turned bedside lamp, bedding, fringed rug and swing assembly. The viewer reuses the same meshes across the site. Vertex colours carry the shadows of small creases and joints. The swing frame animates the two seats independently about their hinges. The rugs share an original weave pattern in `data/art/astam_wool.jpg`. The architectural details and furnishings are illustrative.

The following optional commands run from `astam-3d/` with Blender 4.5 and Node 22. Adjust the executable path to match your installation. The first command regenerates the GLB, rug texture and editable fittings sheet. Skip it to render the villa with the existing models.

```sh
BLENDER="/Applications/Blender.app/Contents/MacOS/Blender"
"$BLENDER" -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/build_details.py
node tools/export_villa.mjs
"$BLENDER" -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/render_villa.py
```

The exporter reads the same geometry, material palette and terrain sampler as the walkthrough. It places the first villa at the local origin and writes `../outputs/villa-scene.json` for the renderer. Blender writes `Astam Fittings.blend`, `Astam Villa.blend` and `Astam Villa.jpg` in that output folder. Append `-- --draft` to the last command for a quick preview. The still uses Cycles lighting and simplified surrounding buildings and vegetation. The browser uses real-time lighting. Keep generated files private as they can contain location data.

## Source and checks

Run these commands from this directory or the project root. The last command serves the generated `dist/` at [the production preview](http://127.0.0.1:4173/). Press Ctrl+C to stop it.

```sh
npm test
npm run build
npm run preview
```

The navigation check samples the route, pool approaches, both swing approaches, all entrances and every stair flight. It checks the swing footings, seat clearance and fit inside proposal 3. It checks for terrain intruding into floors, blocked landing points and paths from the pool to each door. It also verifies the neighborhood data and the separate estimate switch. The web check validates imports, terrain grids and art files. The model tests load the GLB, check placement and distance culling, and sample moving seat clearance. Run `npm run offline` to refresh the standalone HTML after edits. Its bundle check compares every embedded asset with its source and verifies the bundled module graph.

The following optional data regeneration commands run from `astam-3d/`. Scripts that read the original survey layers require the separate private GIS folders in the parent directory. Routine npm builds use the precomputed data.

Rebuild the neighborhood from the [OSM XML extract](https://api.openstreetmap.org/api/0.6/map?bbox=83.8968,28.284,83.9178,28.3034) and the [Microsoft Nepal tile](https://minedbuildings.z5.web.core.windows.net/global-buildings/2026-02-03/global-buildings.geojsonl/RegionName=Nepal/quadkey=123130331/part-00196-4feead82-d499-422b-94cb-c036c212127a.c000.csv.gz) using `python3 tools/build_neighborhood.py area.osm nepal.geojsonl.gz`. A fresh extract may differ from this snapshot. Review changes in counts and update the snapshot tests and source notes when refreshing.

To rebuild the regional terrain, use NumPy and Pillow and the [Copernicus GLO-30 tiles](https://registry.opendata.aws/copernicus-dem/) named below. To regenerate the imagery, also install pyproj and use the TCI.tif files from the [western Sentinel tile](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/44/R/QS/2025/2/S2B_44RQS_20250203_0_L2A/TCI.tif) and [eastern Sentinel tile](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/45/R/TM/2025/2/S2B_45RTM_20250203_0_L2A/TCI.tif). The files are already built.

```sh
python3 tools/build_world.py N28_E083.tif --horizon N28_E084.tif N27_E083.tif N27_E084.tif
python3 tools/build_fields.py
python3 tools/build_plan.py
python3 tools/check_land.py
python3 tools/build_satellite.py 44RQS.tif 45RTM.tif
```

The local terrain and plan builders use NumPy, SciPy, pyproj, Shapely and contourpy. The GIS check also uses Pillow. To rebuild just the property, run the three field, plan and land-check commands above against the existing regional grids, then run the navigation and bundle checks. The native 143 × 143 cutout in `tools/fieldwork/E0192N3120-astam.npz` preserves the original elevation and auxiliary pixels. The separate `landform.json` records the interpreted banks and access assumptions. To refresh the cutout, install rasterio and use `python3 tools/build_fields.py --tiles E0192N3120_dtm.tif E0192N3120_aux.tif` with the [DTM](https://nepaldtm-data.achyutpdl.com/v2/out_v2/E0192N3120_dtm.tif) and [auxiliary](https://nepaldtm-data.achyutpdl.com/v2/out_v2/E0192N3120_aux.tif) files. Regenerate the plan and bundle after any terrain change.

## Credits

- Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved. Contains modified Copernicus Sentinel data (2025).
- Three.js and [EZ Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck are used under the included MIT licences. The walking rigs are adapted from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox). See the licence files in `vendor`.
- [Poly Haven](https://polyhaven.com/license) provides CC0 materials, the [day sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), [sunset sky](https://polyhaven.com/a/qwantani_sunset_puresky), [ferns](https://polyhaven.com/a/fern_02) and [shrubs](https://polyhaven.com/a/shrub_02). The plant cutouts use the matching 1K alpha maps. `tools/pack_plants.py` embeds model buffers and textures into binary glTF.
- The optional soundtrack uses an excerpt of [Park ambiences by Thimras](https://opengameart.org/content/park-ambiences), CC0.

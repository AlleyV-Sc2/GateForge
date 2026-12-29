# GateForge

A browser-based map editor for **Baldur's Gate 1 and 2** (Infinity Engine: BG:EE, BG2:EE, EET, IWD:EE and compatible games) that builds areas with the art of other classic games: **Lionheart: Legacy of the Crusader** (its proprietary **MDL16** and **FRM16** formats) and **Pool of Radiance: Ruins of Myth Drannor** (its rooms and 3D objects).

*Formerly **Lionheart Map Editor**. GateForge v1 is where the old v45 left off; the version numbers start again.*

It decodes Lionheart sprites and models directly in the browser — no pre-conversion, no external tools — and lets you paint layered terrain with a Photoshop-style brush engine, place MDL16 objects with their shadows, and export either a PNG or a **complete Infinity Engine area** (ARE, WED, TIS, MOS, search/height/light maps and a WeiDU installer), plus individual models as **BAM** files.

## NWN2 RENDER DOWNLOAD 
https://github.com/AlleyV-Sc2/NWN2-Renders
---

## What it is for

- Browsing and previewing Lionheart assets (`.mdl16`, `.frm16`, `.seq16`) without decompiling anything.
- Composing static maps: layered painted terrain + hand-placed objects.
- Exporting the result as a high-resolution PNG, or as a ready-to-install IE area (ZIP with a WeiDU `.tp2`).
- Exporting individual models as **BAM V1** files ready for the IE toolchain (DLTCEP, NearInfinity, WeiDU).
- Serving as a reference MDL16/FRM16 decoder; the format spec (Python) is downloadable from the UI.

The area export covers what a static area needs (picture, walls, search/height/light maps, entrances, exits, weather, music). Actors, containers, doors and scripts are still added with NearInfinity / DLTCEP / WeiDU as usual.

## What it does

**Lionheart format decoding (native, in the browser)**
- **FRM16**: 36-byte header, up to 5 layers per frame, 3-case RLE (SKIP / LITERAL / RUN) over RGB565, per-row offset tables. Handles frames embedded in MDL16 (`01 32 10`) and standalone FRM16 (`32 10`), both RAW (terrain textures) and compressed.
- **MDL16**: multi-frame composition exactly like the game — object (slot 0) + silhouette/shadow (slot 4 with its alpha in slot 3) — with blending derived from engine decompiles (linear alpha `a·v/255`, shadows as `Blend_Black_Bias` ≈ multiply, baked as translucent black so object and shadow stay merged).

**Terrain**
- Layers like an image editor: texture, solid colour, **curb** or the imported Lionheart ground; visibility, lock, opacity, **15 blend modes**, drag to reorder, duplicate, rename (double-click), undo of every change.
- Per-layer texture **scale, rotation and offset**, and colour adjustments (brightness, contrast, saturation, hue, tint).
- **Full-resolution masks** (1 mask px = 1 map px; 2 px above 8192 px), stored in 256-px tiles allocated only where needed. Mask tools: fill, clear, invert, soften, procedural patches (noise).
- **Brush engine**: flow builds up, opacity caps the stroke (as in Photoshop); size, hardness, spacing, angle, roundness, scatter, size/angle/flow jitter, follow-stroke, grain texture, lazy-mouse stabilizer, pen pressure. Tools: brush, eraser, soften, linear/radial gradient, layer picker (Alt+click); Shift+click straight lines.
- **Curb brush (v5)**: a curb layer (➕ Curb or **K**) draws 3D curbs point by point — click, Shift+click for a sharp corner, double-click / Enter to finish, click the first point to close. Each curb is a step: level with the pavement on one side, dropping to the road on the other (bevel, face and shadow only there; **F** flips it). Same camera and light as the NWN2 renders (48.6°, 40 px/m, sun from the upper left). 11 stone tones (grey, limestone, marble, sandstone, ochre, reddish, brick, dark granite, basalt, slate, mossy) or any colour; width, height, stone length, variation, grain, shadow, lowered ends. Part of the terrain: under the objects, in the minimap and the export, saved with the map.
- **Brush library**: 14 presets (hard/soft round, airbrush, chalk, rough edge, clouds, splatter, grass, gravel, leaves, noise, cracks, dry brush) and **import** of PNG/JPG/WebP images and **Photoshop `.abr`** files (sampled brushes, v1, v2 and v6–v10); imported brushes are kept in the browser.
- **One renderer** for screen, minimap and export: what you see is exactly what is exported, always opaque (map background colour underneath).
- **Develop** (final colour grade): blacks/whites, exposure, midtones, contrast, warmth, saturation, *Auto* — previewed live and baked into the export.
- Shortcuts: `B E R G I` tools, `X` brush/eraser, `[ ]` size, `Shift+[ ]` hardness, `1…0` opacity, `Shift+1…0` flow.

**MDL16 objects**
- Placement, movement, scaling, H/V flipping.
- Multi-selection: Ctrl+click, Shift+drag marquee, group move, Del, Ctrl+C/X/V/A; layers panel with draggable folders.
- **Align to target** (⌖ / `A`): click a reference object, then align the selection (edges, centers, both axes, or base).
- **Light and colour of each object (v14.1)** (☀ / `L`): brightness, light and dark areas, contrast, colour, warmth and shadow, with *Match the rest* and *Match another…*; without touching the files (`objects/obj_light.js`).
- **The light of the map (v16)** (💡 / `Shift+L`): moods for interiors and outdoors, lamps found by themselves (NWN tiles and objects, Lionheart torches, NWN2 street lamps) or put by hand, soft shadows of furniture and walls, dark corners; on the screen, the PNG and the area (`map/lighting.js`).
- **Shade between objects (v14.2)**: the shadow baked in the NWN2 and NWN renders also darkens the objects that stand in it (`objects/obj_shade.js`); on by default, off in *View* or for one object.
- `,` / `.` change a model's state (Idle, Open, Closed…); `D` prints its sequence table.

**Infinity Engine area — 🏰 mode and 📦 export**
- Search map (SR, 16 materials), height map (HT) and light map (LM) painted on the engine's 16×12 px grid, with brush, bucket and fill.
- **Wall polygons**: drawn by hand (first edge = baseline) or **built automatically from the objects' silhouettes**, with the baseline at each object's foot (the Lionheart hotspot for imported maps).
- Entrances (with orientation) and exits (travel regions with target area and entrance).
- Area settings: name (6 chars), type flags, rain/snow/lightning, day/night music, optional **night version** (N files).
- Export: ZIP with `ARE V1.0`, `WED V1.3`, `TIS V1` (256 colours per tile), `MOS V1` minimap, `SR`/`HT`/`LM` BMPs (+ `N.TIS`, `N.WED`, `N.MOS`, `LN.BMP`), reference PNGs, a WeiDU `.tp2` and instructions. Layouts follow IESDP and real BG2 EE files; every file is checked by independent parsers.
- **BG scale**: new maps are exported at a scale (10–150 %) because Lionheart is drawn bigger than BG; a BG reference character (default: a 27×63 BG1 template) is drawn at its exported size and can be dragged next to Lionheart characters or doors to set the scale by eye. Picture (halving-step reduction), walls + baselines, exits, entrances and the SR/HT/LM grids all follow; the on-screen grid shows the real BG 16×12 cells.
- **Dependencies (v12.2)**: the Infinity Engine game is required (marked on the start screen and in Dependencias); Lionheart, Pool of Radiance, ToEE, Planescape, NWN and the NWN2 renders are optional; **Carpeta propia** is a folder of your own (outside GateForge, kept across updates) with Texturas/ (paint the ground), Objetos/ (pictures to place) and Música/ (the start screen's music). A game's tool (the .zax import, Pool of Radiance, ToEE…) loads its game from the remembered folder when you use it (v12.3).
- **✂ Crop to BG size (v12.1)**: a frame up to BG1's largest area (5120×3840 px at the export scale) dragged over the map; the picture, objects, search / height / light maps, walls, exits, entrances and records are cut to it in one undoable step (Area mode bar, or Herramientas).
- **Every Pool of Radiance map (v12)**: besides the dungeon rooms, the maps the game draws as one picture (the outdoors of Myth Drannor with its nine game maps, the castle caves, the tower, the interiors, the House by the Speculum Grounds, the shrine, the cave, the tutorial) open from 🏰 Part of a game map, and ⚙️ Automatic makes their search map (grass / stone outdoors) and walls from the game's own collision (one mesh per map, several floor levels).
- **Heavy maps (v11.2)**: big pictures are drawn from smaller copies that match the zoom (full size at 100 % and in exports) and pictures off screen are skipped, so a town of NWN2 buildings moves smoothly; Dependencias can load only the games the opened map uses (default), all of them on start, or none.
- **Recolour a creature (v11)**: pick a BG1/BG2/IWD animation (or a creature by name), tint its colour groups (or choose the CRE colours of a recolourable one), keep variations and export them as new animations: WeiDU mod with a free slot or override, as a new palette (new_palette BMP) or new BAMs.
- **Neverwinter Nights: EE → 2D maps (v10)**: the game folder as a dependency (read where it is); 👁 pick a module and an area, and it is drawn in 3D from the game's files with the BG camera (orthographic, 48.6°, 40 px/m, sun from the upper left, shadows) into a new map's ground or a PNG; search map, light map, walls, exits, entrances and map notes come from its walk meshes and transitions (v10.1).
- **Your mod's prefix (v12.7)**: asked in «Nuevo mapa» and remembered; areas are named with it and a number (AV0001…), skipping the game's own areas.
- **Random dungeons (v14)**: nine styles made with Lionheart's own pieces (brick sewers, crypts, iron fortress, Inquisition prison, shrine, desert temple, druid refuge, caves, goblin lair), by size, layout, complexity, decoration and seed: doors, arches, stairs, ways in and out, prison cells, pillars, pools, lakes, torches with their light, and whole furnished scenes like those of the original maps (menu Games ▸ Lionheart).
- **NWN furniture and objects (v13.4)**: some 1 200 placeables of Neverwinter Nights as loose objects to decorate the interior pieces or any map, in 8 turns, with their shadow and texture styles; also those of your own haks.
- **Your NWN content (v12.6)**: your Neverwinter Nights folder (Documents) as a dependency: modules made with the Aurora Toolset (.mod or a module folder like temp0) turned into maps with their haks; your override, development folder and haks used as the game does; custom tilesets in «NWN · Interiores» (★) and custom textures in the styles.
- **NWN texture styles (v12.5)**: named sets of texture changes (another NWN texture or a picture of Mi carpeta, and/or hue · saturation · brightness) for NWN interior pieces (E) and NWN areas turned into maps; editing a style redraws everything that carries it; kept in the browser and inside the map.
- **Maps built with NWN tilesets (v15)**: any tileset of Neverwinter Nights or of your haks, outdoors or indoors, painted on the map by the rules of its .set file (`nwn/nwn_tiles.js`, `nwn/nwn_builder.js`): terrain, heights, roads, walls and buildings, seen with the Baldur's Gate camera, with automatic search map, walls and exits. Its buildings are also loose objects for any other map.
- **Layers over the objects (v14.4)**: a texture or colour layer can be painted over the pieces and objects to cover what is left over (**⬛ Cover** makes a black one), and the **⬠ Shape** tool (F) fills a shape by its corners.
- **NWN from the corner (v14.3)**: NWN's interiors, loose pieces or whole areas, seen as Baldur's Gate shows its rooms, with the walls along the diagonals. **C** turns a whole map from one view to the other with its furniture, exits and search map; **W** has walls «as in BG» (no arches, the front walls only a black edge).
- **NWN interiors as loose pieces (v12.4)**: the tiles of NWN:EE's interior tilesets (10 kinds, 1,730 tiles) as objects to place on any ground, drawn from the game. Floor (F): by itself (caves and sunken tiles keep it; houses leave it out, deeper parts always stay), kept or left out. Front wall (W): half height, whole or taken away. 4 turns with «,» «.» or R. They fit together by themselves (10 m = 400 × 300 px).
- **Neverwinter Nights 2 renders (v9)**: the NWN2-Renders folder as a dependency; Files → NWN2 lists one entry per group by kind; on the map «,» / «.» change the variation and R / Shift+R turn it 45°, keeping its foot; drawn by its foot, picked on its picture.
- **Interface (v8)**: menu bar (Archivo · Editar · Ver · Juegos · Herramientas · Ayuda) with every command and its shortcut; toolbar in named sections, with the games shown by the icon of their .exe (green dot = loaded, ▾ = its options); Guardar / Guardar como / Abrir / Recientes with the browser's file dialog; autosave and recovery; new map window with ready sizes; zoom up to 400 %, grid, side panels (Tab); status bar; right-click menu on the map; Ctrl+D.
- **Start screen and dependencies (v7)**: full-screen start screen (BG backgrounds, languages, new map / open map / open a game area) and the **Dependencias** panel: the five games GateForge reads (Infinity Engine game, Lionheart, Pool of Radiance, ToEE, Planescape: Torment) with their folders remembered and loaded on start (Chrome / Edge), a search that finds them inside a folder of games, and the target game (EET recommended; BG2 EE, BG2, BGT, Tutu with a warning).
- **Menu music**: only under the start screen, low, no controls — your own copy in `assets/music/menu.ogg` (or `.mp3` / `.wav`, or `menu1.wav`, `menu2.wav`…); see `assets/music/LEEME.txt`. No game music is shipped.
- **Planescape: Torment (v6)**: 🌀 loads PST:EE (game folder or NearInfinity export) apart from the BG game; its areas open as new maps (PST tiles, kept by reference) and export at BG size with «Escala BG» 0.67: TIS, WED, ARE, MOS, SR/HT/LM, doors (tiles, polygons, outlines, blocked cells), walls, exits (destination cleared), entrances, info points with PST's texts, containers, notes, sounds and area animations (their BAMs scaled); creatures, items and scripts only if asked.
- **PST creatures → BG2 EE (v6)**: 🐉 Creature → BAM lists PST's creature animations and turns one into Test Your Mettle!'s 13 split BAMs at the same scale (5 → 9 directions, BG walk pace, INI values and sounds), with a BG2 palette: fixed colours, or BG's recolourable ranges + mixes (false_color=1) with PST's colour groups assigned to metal / minor / major / skin / leather / armor / hair and the CRE colours that look like PST.
- **The Temple of Elemental Evil maps (v2)**: the temple button reads the game's `.dat` archives where they are; pick one of its 118 maps, mark a part of its picture and open it as a new map (ground drawn 1:1 from the game's JPEG squares, kept by reference); **⚙️ Automatic** makes the search map from the game's walking tiles and floor materials and the walls from its clipping meshes, with baselines on the floor line.
- **ToEE water, loose scenery and model list (v4)**: the water of rivers, ponds, moats and swamps is drawn into the ground (with its transparency, hidden under bridges and docks); signs and other loose meshes come in as objects; Objects → 🏛 ToEE lists the game's trees, chests, barrels, doors… to drag onto any map, **R / Shift+R** turn them.
- **ToEE objects (v3)**: the trees, furniture, doors, chests… the game draws in 3D come in with the map as movable objects, drawn with the game's camera where they stand and covered by the walls in front; Automatic makes them block walking and gives the tall ones walls.
- **Pool of Radiance objects one by one**: all 191 object models of the game in Files → Pool of Radiance · Objetos, by kind; drag one onto the map and it stands where it is dropped (drawn for that spot, in the folder of its room); every PoR2 object moves freely (sorted by the floor under it, regrouped into the room it is left in), **R / Shift+R** turn it, **PgUp / PgDn** raise it onto a table or a wall; skinned models and CNK textures are read too.
- **Pool of Radiance objects and doors**: every room brings its objects (pillars, arches, bookcases, rocks, tables, lamps…) where the game puts them, drawn from their 3D models with the game's camera, covered by the walls in front of them (room depth) and lit by the floor they stand on; a room and its objects live in one layers folder and move / delete together; doors with an opening animation become BG doors (picture open and closed, door tiles, WED/ARE doors); the Automatic uses the objects as blockers and gives them wall polygons.
- **Pool of Radiance rooms**: 🏰 loads *Pool of Radiance: Ruins of Myth Drannor*'s Data folder; its 464 joinable rooms (1664×1280 each) go in Files → Pool of Radiance and snap to their grid; seams are coloured (fits / cut / corridor into a wall); new empty map, random dungeon like the game's (units + border) or any part of a game map; **⚙️ Automatic** builds the search map and the wall polygons (baselines on the floor line) from each room's depth buffer and collision mesh.
- **WeiDU files in order**: every export writes its actions as a macro in a `.tph` (`INCLUDE` + `LAM ~GF_…~`; the old `LHME_…` names still work) and every text in `.tra` files (`tra/spanish`, `tra/english`); a new area's `.tp2` only installs (languages, component, include and launch).
- **Area editor window**: DLTCEP's tabs in DLTCEP's order (General, Actors, Regions, Spawns, Entrances, Containers, Ambients, Doors, Animations, Variables & notes, Maps, Projectile traps), the same for new and game areas, docked right / bottom or floating; pop-ups for Edit WED (wall flags, WED doors, water), songs, rest and view; new areas carry every ARE record (creatures, regions, containers + items, sounds, spawns, traps, variables, notes, BG animations, door options) with new texts installed through `SAY`; a «…» chooser lists the loaded game's files with names, icons / BAM pictures and WAV playback. Spanish / English.
- **Shortcuts window**: toolbar button, F1 or ?; every shortcut by mode in tabs, search, «only new» filter with version badges, printable.
- **Walk test**: 🚶 / P — the BG-sized reference character walks the search map (A* on the 16×12 grid, closed doors block), tinted by the light map (or the night one), covered by the walls it passes behind, showing the footstep material and the exit it steps on; clicking a ticked door toggles it.
- **Quick exits**: ⬆ ➡ ⬇ ⬅ make a travel region on the walkable stretch nearest that edge plus an inward-facing entrance, named BG-style (`Tran0700` → AR0700 arriving at `Exit9900`; `Exit0700` to come back), so areas made this way link up; «From Lionheart» turns the map's spawn points into entrances and its transition polygons into exits.
- **Doors**: models with Open / Closed states (Lionheart `CDoorAI` doors ticked by default) become BG doors: the map is drawn open and closed, changed tiles go to the TIS as primary (open) / alternate (closed) tiles, WED doors with their tiles and per-state wall polygons, ARE doors with outlines, cursor, open points and the search-map cells the moving part blocks while closed (frame cells keep blocking).
- **Automatic lights**: 🤖 fills LM from the picture's own brightness around each cell plus every light source found on the map (torches, lanterns, candles, braziers, fires, «Lite» / «Light Flicker» parts, amplify-light glows; colour sampled from the glow, BG-sized radius). The night version keeps warm pools of the day picture around each source and a matching LN.
- **Automatic search map**: 🤖 fills SR from the ground texture under each cell (Lionheart plasma ground / painted layers / ground polygons → grass, stone, echoing stone indoors, wood, dirt, water, deep water; black = void) and blocks what Lionheart blocks: each collideable object's footprint polygon (the models' `POLY2D`, placed/scaled/mirrored like the object) and the map's `CFreeRangePoly` collision outlines; tall blockers hide sight (0), low ones don't (8).
- **Animated objects**: on export, every animated model part (torches, flickering lights, fire pits, banners, water…) leaves the baked picture and becomes a BAM V1 + an ARE animation entry, at the BG scale, mirrored/scaled like the object, resampled to the engine's 15 fps, with up to 4 phase-shifted cycles so copies don't move in step. A panel lists them (⟳ = Lionheart plays it by itself, ticked by default).
- **Test Your Mettle!'s animation system**: the creature converter can write a `7xxx.ini` template + a WeiDU snippet that claims a free «monster» slot on install (`FIND_FREE_ANIMATION_SLOT`, Argent77's public-domain `lib/a7#anim_slots.tph`, shipped), with TYM's folder layout, BAMC files, empty unused cycles, 5-character resources and INI sounds; slots follow the engine (G1 = combat stance, G12 = idle, G14 also holds the dead pose).
- **🐉 Creature → BAM**: Lionheart creature (.mdl16 with rotations, or .png frames) → BG creature animation type 7000 `[monster]` `split_bams=1`: 13 BAMs (`G1`, `G11`–`G15` with 54 cycles, `G2`, `G21`–`G26` with 63), 9 directions per action (S → N through the west), palette index 1 = shadow, `<ID>.INI` and an `ANIMATE.IDS` WeiDU snippet; actions matched by name with fallbacks, rotation→direction mapping, scale, animated preview next to the reference character.
- **World map editor**: 🗺️ opens the game's WMP (EET + BP-BGT-Worldmap) with picture, icons, names and links; place / move areas, pick icons or import PNG icons, connect areas (edge, destination, entrance where the party appears picked on the destination's minimap, hours, encounters), undo/redo, and export BP-BGT-Worldmap's mod files (areas/links .tbl, worldmap.tra, icon BAM V2 + PVRZ, ADD_WORLDMAP_TBL / ADD_MAP_ICONS_EE and a ready .tpa) or the whole WMP to test.
- **MDL16 → BAM browser**: the 🎞️ tool browses the loaded Data folder (folder tree, model cards with picture and picture count, «animated only», search), plays the chosen model with a strip of all its pictures, lets you pick which animation to export, then generates the BAM.
- **MDL16 → BAM V1**: every animation frame as one cycle, optional shadow baking, automatic and adjustable (0,0) anchor, palette alpha for EE (or classic threshold mode), 256-color median-cut palette and RLE — byte layout replicated from DLTCEP's writer and validated with a lossless round-trip. Reachable from the toolbar or straight from the content viewer.

**Game areas — 🏯 open BG1 EE / BG2 EE / EET / IWD EE areas**
- Reads the game folder (`chitin.key`, BIFF / BIFC / BIF V1.0 archives, `override`, `dialog.tlk`) or an exported folder, with the engine's priority (override > loose > BIF), and lists the areas by name.
- Draws the area from its WED/TIS tiles (EE PVRZ DXT1/DXT5 or palette tiles), with water overlays, door tile states and the night version.
- Search/height/light maps, wall polygons, exits, entrances and area settings become editable 🏰 data; actors, triggers, info points, containers + items, doors, animations, ambients, spawn points, notes, traps, rest encounters, songs and variables are shown with switches and a click inspector (texts resolved from dialog.tlk).
- **Editing**: every ARE record and field — select, drag, outline points (Shift+click adds, Alt+click removes), use/launch/door points, 🎯 pick-on-map, add, duplicate, copy/paste, delete, undo — in a roomy tabbed inspector (🔍 Object · 📚 List · 👁 View · ⚙ Area) with named options, schedule grid, resource checks and dialog.tlk texts. The right panel is resizable.
- **Tiles, WED doors and maps**: 🧩 tiles tool (number, tileset browser, eyedropper, water/lava mask, import a picture as new tiles), new doors from tiles with their alternative pictures, WED door walls, blocked search-map cells (read, drawn, marked, calculated), night light map painting, WED water/lava tilesets.
- **Saving**: 💾 writes the area as loose override files into a folder the user picks (ZIP fallback): ARE always; WED (+N), SR/HT/LM/LN, TIS (+N) with new DXT1 PVRZ pages and the MOS only when they changed. Records start from their original bytes (lossless); new texts go to a WeiDU `SAY` snippet. Round-trip checked on six real areas.

**Original maps (`.zax`)**
- Imports the game's own maps with their assets: every object shows the sequence it is in (and that sequence's shadow), at the engine's position (`Position − sprite hotspot`, raised by `Rendering Height`), in the engine's order (ground layer with shadows and on-ground sequences first, then `Position Y` + sequence sorting offset), grouped into folders.
- Rebuilds the original ground (`Plasma Ground`) exactly as the engine draws it — plasma-fractal texture selector, `Blending` crossfades, `Light Overlay` — verified bit-for-bit against `Lionheart.exe`. Ground polygons (floors, water, shadows) are drawn approximately.
- Composite models: each sequence chains the next one to render (buildings = several parts + shadow); every part and every cutting-line strip is sorted on its own, at Position Y + the model's own sort offset + the sequence/strip offset.
- «,» / «.» change an object's state (Idle, Open, Closed…); «D» prints its sequence table.
- Sequence blenders as in the engine's 16-bit path: *Blend Black Bias* / *Test Light* / shadow sequences draw with plain alpha (shadow frames are black + alpha), *Blend Amplify Light* brightens (`dst·(1+src)`).
- Maps found in `Data/Levels` are listed in the import dialog; a loose `.zax` works too.
- Import report (📜 › 🩺): missing files, unreadable models, missing sequences, special blenders and caught errors, copyable as text.

**Map & project**
- No size cap: maps keep their real pixel size (Lionheart maps reach 7500×4000 and more). Configurable grid (128 px tiles by default), seamless full-resolution PNG export, hi-res chunked terrain view, minimap, content viewer, bilingual UI (EN/ES), themes (five presets + custom, persisted), diagnostics hotkey `D` for per-file frame tables.
- Save/open as JSON (`format: "lionheart-map"`, version 9, opens v1–v8 too) preserving the full per-object state, every terrain layer with its full-resolution mask, the develop settings and the IE area data.

## Installation

No install, no build. Static files running locally.

1. Download or clone the repository.
2. Open `index.html` in a modern browser (Chrome / Edge / Firefox).
3. Use the load button to select your Lionheart `Cache` folder (the one containing `Textures`, `Models`, `Environments`, …).
   - **Terrain mode** lists `Textures`; **Objects mode** lists `Models` / `Environments`.

> Folder loading uses the browser's `webkitdirectory` API. Everything is processed locally; nothing is uploaded anywhere.

Optional local server:

```bash
python -m http.server 8000   # then open http://localhost:8000
```

## Project layout

```
index.html        skeleton + script loading order
styles/           CSS
core/             state, i18n (EN/ES), constants
loader/           Cache folder loading + file tree; my own folder (custom_folder.js)
decoder/          FRM16, image cache, Python spec of the decoder
objects/          MDL16: sequences (mdl_seq.js), sprites + shadows, render loop; smaller copies of big pictures (img_mips.js)
terrain/          masks.js (tiled masks) · terrain.js (layers, panel) ·
                  terrain_view.js (shared renderer) · brushes.js (library,
                  PNG/ABR import) · brush_engine.js (strokes, tools) ·
                  develop.js (colour grade) · lh_ground.js (original ground)
ui/               minimap, mouse, drag-drop, layers panel, modes, panel resize,
                  modals, viewer, keyboard, settings, init · start_screen.js (start
                  screen, dependencies) · menu_music.js (music under the start screen)
                  · menubar.js (menu bar, toolbar sections, game buttons, right-click
                  menu, new shortcuts) · document.js (save / save as / open / recent /
                  autosave) · new_map.js (new map window) · view.js (zoom, grid,
                  panels, status bar)
assets/           icons · start/ (start-screen backgrounds, game icons) · fonts/
                  (Cinzel, SIL OFL) · music/ (your own menu music, not committed)
map/              undo, new/save/open, crop to BG size (crop.js), .zax parser + import + report, PNG export,
                  area.js (IE area mode, BG scale) · ref_char.js (BG reference
                  character) · ie_writers.js (TIS/WED/ARE/MOS/BMP/ZIP)
ie/               ie_formats.js (KEY/BIF/TLK/ARE/WED/TIS/PVRZ/MOS/BMP readers) ·
                  ie_res.js (game / exported folder index) · ie_tiles.js (tile
                  ground layer) · ie_area.js (open dialog, overlay, inspector) ·
                  ie_save.js (ARE/WED/TIS/PVRZ/BMP writers) · ie_save_ui.js (save dialog)
                  · ie_wmp.js (WMP / icon BAM read-write) · ie_worldmap.js (🗺️ world
                  map editor) · bpbgt_lib.js (BP-BGT-Worldmap's WeiDU functions)
por2/             Pool of Radiance: por2_formats.js (MCZ/WMC/WMD/INK/Rand readers) ·
                  por2_auto.js (walkable map, search map, wall polygons, seams) ·
                  por2_world.js (the maps drawn as one picture: world camera, collision levels, search map, walls) ·
                  por2_objects.js (NAT models, INK textures, CNB/NAB animations,
                  LMM/MRK objects, renderer) · por2.js (folder, rooms on the grid,
                  objects and doors, dialog, Automatic)
toee/             The Temple of Elemental Evil: toee_dat.js (Troika .dat archives) ·
                  toee_formats.js (map list, map.prp, sectors, clipping meshes, camera) ·
                  toee_auto.js (search map, walls) · toee_fields.js (object fields) ·
                  toee_models.js (objects, prototypes, SKM/MDF/TGA, 3D drawing) ·
                  toee.js (folder, dialog, ground layer «toeeground», objects, Automatic)
nwn/              Neverwinter Nights: EE: nwn_formats.js (KEY/BIF, ERF, GFF, 2DA, SET, TLK) ·
                  nwn_res.js (the game folder, modules, haks, override, lookup order) ·
                  nwn_mdl.js (binary / text MDL) · nwn_tex.js (DDS, TGA, PLT, TXI) ·
                  nwn_scene.js (an area as a 3D scene: tiles, placeables, doors) ·
                  nwn_render.js (WebGL, BG camera, sun and shadow map) ·
                  nwn.js (dependency, 👁 dialog, ground layer «nwnground», PNG)
nwn2/             Neverwinter Nights 2 renders: nwn2.js (folder, groups / variations / turns, Files
                  entries, «,» «.» and R, drop, drawing order, picking)
tools/cre_recolor.js  Recolour a creature: game animations (INI, BAMs, palettes), colour groups,
                  CRE gradients, variations, export (mod with free slot / override; new_palette or new BAMs)
pst/              Planescape: Torment: pst.js (PST folder, area list, area → new map at BG
                  scale, door data, PST BAMs scaled on export)
tools/            MDL16 tools, disk save, shift adjuster, extractor,
                  recolor, resize/move, BAM exporter, creature_bam.js (creature
                  → 13 split BAMs + INI) · pst_creature.js (PST creature source,
                  colour groups, BG2 false-colour palette) · a7_anim_slots.js
                  (Argent77's slot finder for WeiDU, public domain)
```

See `CHANGELOG.md` for version history.

## Credits & license

- FRM16 specification based on format reverse engineering (Edheldil's RLE notes as a starting point) and engine decompiles.
- BAM V1 writer layout replicated from DLTCEP's `bam.cpp`.
- IE area formats from [IESDP](https://gibberlings3.github.io/iesdp/) and real BG2 EE areas ([BG-Database](https://github.com/AlleyV-Sc2/BG-Database)); wall polygon semantics cross-checked with GemRB. ABR parsing follows GIMP's loader; tested with a real Photoshop file from Krita's test data.
- `.zax` structure and sprite hotspot convention: documentation of [LionheartModTools](https://github.com/EricHype/LionheartModTools) (vkays, MIT). The ground renderer was rebuilt from the executable and verified against it.
- Environment sprites as "one frame per state and shadow": notes in [LionheartFixt](https://github.com/EricHype/LionheartFixt); the sequence layout itself was read from the executable.

*Lionheart: Legacy of the Crusader* belongs to its respective owners. Game data is read from your local copy.

The toolbar icons (`assets/icons/`) are cut from *Baldur's Gate: Enhanced Edition* game files (interface BAMs GUIBTACT, GUILS10, GUIDIFFS, GUIOSW, GUISTBBC, GUIMAPWC and a few item icons; the shortcuts button uses GUIBTACT's scroll), © Beamdog / Wizards of the Coast. The start-screen backgrounds (`assets/start/fondo1-4.jpg`) are renders of BG / BG2 / Icewind Dale areas (BG2300N, AR0700N, BG0100N, IW1000), and its game icons (`assets/start/dep_*.png`) come from each game's own executable (Baldur.exe, Lionheart.exe, Pool_II.exe, ToEE.exe, Torment.exe), © their owners. Font: Cinzel by Natanael Gama, SIL Open Font License (`assets/fonts/Cinzel-OFL.txt`). Add your license of choice for the editor code (e.g. MIT).

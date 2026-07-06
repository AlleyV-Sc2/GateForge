# Lionheart Map Editor

A browser-based map editor that reuses **Lionheart: Legacy of the Crusader** assets (the proprietary **MDL16** and **FRM16** formats) to build static maps for the **Infinity Engine** (BG:EE, BG2:EE, IWD:EE, EET and compatible games).

It decodes Lionheart sprites and models directly in the browser — no pre-conversion, no external tools — and lets you paint layered terrain, place MDL16 objects with their shadows, export the whole map as a single PNG, and convert individual models to Infinity Engine **BAM** files.

---

## What it is for

- Browsing and previewing Lionheart assets (`.mdl16`, `.frm16`, `.seq16`) without decompiling anything.
- Composing static maps: layered painted terrain + hand-placed objects.
- Exporting the result as a high-resolution PNG, the base image for an Infinity Engine area.
- Exporting individual models as **BAM V1** files ready for the IE toolchain (DLTCEP, NearInfinity, WeiDU).
- Serving as a reference MDL16/FRM16 decoder; the format spec (Python) is downloadable from the UI.

It is not an IE area editor itself (it does not generate `.are`/`.tis`/`.wed`): it produces the **map image** and **BAM assets**, which you then assemble with DLTCEP / NearInfinity / WeiDU like any custom area.

## What it does

**Lionheart format decoding (native, in the browser)**
- **FRM16**: 36-byte header, up to 5 layers per frame, 3-case RLE (SKIP / LITERAL / RUN) over RGB565, per-row offset tables. Handles frames embedded in MDL16 (`01 32 10`) and standalone FRM16 (`32 10`), both RAW (terrain textures) and compressed.
- **MDL16**: multi-frame composition exactly like the game — object (slot 0) + silhouette/shadow (slot 4 with its alpha in slot 3) — with blending derived from engine decompiles (linear alpha `a·v/255`, shadows as `Blend_Black_Bias` ≈ multiply, baked as translucent black so object and shadow stay merged).

**Terrain**
- Splatmap layer system: each layer is a repeated texture masked by a paint map, reorderable with ▲/▼.
- Brush library: circle, square, diamond, spray and chalk grain (size, flow, hardness); every shape works as an eraser; per-layer opacity/visibility, fill/clear, undo.
- Shortcuts: `[` / `]` brush size, `B` / `E` brush/eraser.

**MDL16 objects**
- Placement, movement, scaling, H/V flipping.
- Multi-selection: Ctrl+click, Shift+drag marquee, group move, Del, Ctrl+C/X/V/A; layers panel with draggable folders.
- **Align to target** (⌖ / `A`): click a reference object, then align the selection (edges, centers, both axes, or base).
- Layer mode (`,` / `.`): step through a model's frames or view them merged; shift mode (`S`) for live row-shift adjustment.

**Infinity Engine export**
- **MDL16 → BAM V1**: every animation frame as one cycle, optional shadow baking, automatic and adjustable (0,0) anchor, palette alpha for EE (or classic threshold mode), 256-color median-cut palette and RLE — byte layout replicated from DLTCEP's writer and validated with a lossless round-trip. Reachable from the toolbar or straight from the content viewer.

**Map & project**
- Configurable grid (128 px tiles by default), `.zax` import, seamless PNG export, minimap, content viewer, bilingual UI (EN/ES), themes (five presets + custom, persisted), diagnostics hotkey `D` for per-file frame tables.
- Save/open as JSON (`format: "lionheart-map"`, version 4, backward compatible) preserving the full per-object state: position, size, flips, folder, visibility and the chosen layer/shift.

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
loader/           Cache folder loading + file tree
decoder/          FRM16, image cache, Python spec of the decoder
objects/          MDL16: layers, shift, shadow, render loop
terrain/          splatmaps and brushes
ui/               minimap, mouse, drag-drop, layers panel, modes,
                  modals, viewer, keyboard, settings, init
map/              undo, new/save/open, .zax import, PNG export
tools/            MDL16 tools, disk save, shift adjuster, extractor,
                  recolor, resize/move, BAM exporter
```

See `CHANGELOG.md` for version history.

## Credits & license

- FRM16 specification based on format reverse engineering (Edheldil's RLE notes as a starting point) and engine decompiles.
- BAM V1 writer layout replicated from DLTCEP's `bam.cpp`.

*Lionheart: Legacy of the Crusader* belongs to its respective owners. This tool ships no game assets; it only reads them from your local copy. Add your license of choice for the editor code (e.g. MIT).

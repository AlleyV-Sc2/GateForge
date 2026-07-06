# Changelog

## v16
- Static sidebar layout: the file tree scrolls inside its own pane (search and expand/collapse buttons stay put), and the preview pane no longer resizes with the image — fixed 300 px box, images and decoded canvases letterboxed inside.
- New welcome screen using the game cover: instructions and the folder-select button (with hover/pressed art) rendered inside the frame, with fantasy step icons. Assets live in `assets/`.
- Layers panel: folders now have ❌ "delete folder AND contents" (with confirmation) next to 🗑 "ungroup, keep images".
- Removed obsolete tools: MDL16 Shift Adjuster and the Extractor/Converter (the viewer's PNG export covers it). `cropCanvas` moved to `tools/mdl16_tools.js`.

## v15
- Taller preview pane; expand/collapse-all buttons for the file tree.
- New **Information** panel (ℹ️) gathering language, keyboard shortcuts, credits and **themes**: five presets (Dark, Light, Midnight, Forest, Parchment) plus a fully user-editable custom theme; theme and language persist in localStorage.
- **Align to target** (⌖ or `A`): pick a reference object by clicking it, then align the selection — left/center/right, top/middle/bottom, both axes, or base (bottom-center).
- Content viewer can send the currently viewed MDL16/FRM16 straight to the **MDL16 → BAM** converter.
- MDL16 → BAM toolbar button is icon-only with a tooltip; removed the version badge and the brush-bar hint line.
- Whole codebase translated to English (comments, folder and file names); project-specific references removed.

## v14
- Procedural brush library: circle, square, diamond (distance fields with the classic falloff), spray and chalk grain; every shape doubles as an eraser; shape-aware cursor.
- Save format v4: per-object **layer** and **shift** now persist (backward compatible with v3).

## v13
- Object multi-selection: Ctrl+click toggle, Shift+drag marquee, group move, Del, Ctrl+C/X/V/A; multi-aware layers panel with draggable folders; terrain layers reorderable with ▲/▼.
- **MDL16 → BAM** exporter (BAM V1 as written by DLTCEP): all animation frames as one cycle, optional shadow baking, automatic and adjustable (0,0) anchor, EE palette alpha or classic mode, 256-color median-cut palette, DLTCEP RLE. Validated with an independent parser (lossless round-trip).

## v12
- Silhouette alpha (slot 3): RUN spans consume **one shared alpha byte per operation** — validated 363/363 rows against real row tables. Fixes shadow rippling and opaque black streaks on foliage-heavy sprites.
- Shadow frames honor their real slot-3 alpha (residual near-invisible frames no longer render as black specks).

## v11
- Shadows baked into the object canvas as translucent black (exactly equivalent to the engine's Blend_Black_Bias multiply for greys), so object+shadow stay merged everywhere including PNG export.
- Row-table validation rejects pseudo-frames whose `01 32 10` signature lands inside pixel data; duplicate animation variants are detected structurally and not stacked.

## v10 and earlier
- Engine-faithful FRM16/MDL16 decoding (36-byte header, 5 slots, per-row offset tables), shadow classification, main-frame selection, layer-based terrain painting, importer/exporters, and the modular split of the original single-file editor.

# Changelog — GateForge

## v16.6

- **✂ Recortar un mapa recién abierto.** Si se recortaba un mapa de NWN o de El Templo del Mal Elemental mientras todavía se estaba dibujando la sala, el suelo y las paredes no salían nunca, y al exportar se quedaba parado. Arreglado.

## v16.5

- **🌑 Penumbra: un solo cuarto con poca luz.** En *💡 Iluminación* (Mayús + L), botón **Poner penumbra**, al lado de *Poner una luz*. Pincha en el centro de la sala y se oscurece esa sala, sin salirse de sus paredes. Las velas y los fuegos se siguen viendo, y destacan más.
- Se le cambia la fuerza y el alcance, se mueve arrastrando la bolita y se quita con *Supr*, como cualquier luz. Se guarda con el mapa y sale igual en el juego.

## v16.4

- **🚪 Cuartos de NWN a los que no se podía entrar.** Al exportar, el paso de algunas puertas se quedaba corto si la pared de delante tapaba mucho suelo (cocinas, despensas y cuartos con pared de piedra): la puerta se abría, pero no se podía cruzar. Ahora el paso llega siempre hasta el suelo libre de los dos lados.
- En los mapas ya exportados hay que volver a exportar. El `.json` no hace falta tocarlo.

## v16.3

- **🐉 Criatura → BAM, más fiel al juego.** Los archivos llevan los huecos rellenos igual que los de las criaturas originales de BG2 EE (un cuadro vacío por cada uno de la acción que va en otro archivo), en vez de dejarlos sin nada.
- **Planescape: Torment**: algunos colores que se pueden teñir no se reconocían y se quedaban en turquesa (el matón grande). Ya se tiñen.
- Las criaturas que no traen postura de «quieto» (el glabrezu, el gronk…) daban error: ahora usan la de guardia.
- Probado convirtiendo todas las criaturas de Planescape de una tirada.

## v16.2

- **🧱 Los muebles, columnas y edificios de NWN2 ya cierran el suelo.** Antes *Automático* no los contaba y en el juego se podía andar a través de ellos.
  - Se cierra solo lo que ocupan de verdad: el pie de la columna y no el capitel, los muros de una casa, el tronco de un árbol. Por debajo de un arco se pasa.
  - Alfombras, papeles por el suelo, muelles, puentes y escaleras se siguen pisando. Los cuadros no cierran nada.
- **Tapan mejor a la gente.** Cada mueble se parte por sus esquinas, y quien está delante de uno puesto en diagonal ya no queda medio escondido.
- Vale en interiores montados con piezas de NWN y en cualquier otro mapa: 🚶 mapa de búsqueda y 🧱 muros, en el modo Área. Hay que tener cargada la carpeta de renders de NWN2.
- Los mapas ya hechos no cambian solos: vuelve a darle a **Automático**.

## v16.1

- **🚪 Las puertas de los mapas montados con piezas de NWN se abren y se cierran en el juego.** Antes salían pintadas y cerradas, y no se podía pasar.
  - Al exportar se dibuja cada puerta abierta y cerrada (con la postura que trae el modelo del juego). Tienen su contorno, su muro en cada posición y las casillas que bloquean cerradas.
  - El suelo que tapa la hoja y el paso de un lado a otro quedan libres con la puerta abierta.
  - Están en el editor de área, pestaña **Puertas**: nombre, cerradura, llave, trampa y script. Botones nuevos: que empiece abierta y **que abra hacia el otro lado**. Se guardan con el mapa.
  - En interiores salen todas marcadas. En exteriores no: allí la puerta es la entrada a la casa.
- Una puerta entre dos salas se dibujaba dos veces, una encima de otra. Ahora, una.

## v16.0.2

- **La ventana de salas y piezas de NWN se puede volver a abrir.** Al cerrarla queda un botón arriba a la izquierda del mapa: 🧱 *Salas y piezas* (en exteriores, *Terreno y edificios*). También con **Mayús+B**, en *Ver* y en el menú de Neverwinter Nights (*Seguir montando este mapa*).
- Si abres 💡 Iluminación mientras montas, al cerrarla vuelve la ventana de salas.
- Si NWN no está cargado al abrir la ventana, se carga primero.

## v16.0.1

- **Mazmorras de los castillos de NWN** (*Castle Interior*): ya no se ven cadenas, argollas y ganchos flotando sobre el suelo. En el juego cuelgan de un techo que en el mapa no se dibuja. Las cadenas de las paredes se quedan.
- Al montar un mapa propio con piezas de NWN no se aplicaba del todo la limpieza de la v15.1 (piezas de ayuda y relleno blanco entre salas). Corregido.
- Los mapas ya hechos se arreglan solos al abrirlos.

## v16 — The light of the map
- **💡 Lighting** (button of the toolbar, *View*, **Shift+L**): the maps came out flat, every place as bright as the next one. Now the whole map gets one light, worked out in 3D, as in the interiors of Baldur's Gate: dark, warm, with a pool of light around each candle and dusk in the corners.
- **Eleven moods with one click**: house, tavern, palace, temple, library, dungeon, crypt and cave; and day, dusk and night for outdoors.
- **The lamps are found by themselves**: the candles, fires and room lights that NWN keeps in its tiles and objects, the torches of Lionheart, the street lamps of NWN2. Each one lights what faces it, falls with the distance, and is stopped by furniture and walls.
- **Corners and contact**: the furniture weighs on the floor, the walls have volume and the edges of the room go dark.
- **To your taste**: general light, room lights, candles and fires, reach, corners, cold ↔ warm. With the panel open the lights are dots on the map: click one to change its strength, reach or colour, or to put it out. **➕ Put a light** adds your own, which you can drag.
- It works with pieces of any game, on the same map. Inside a room, NWN's pieces are drawn without their sun.
- It goes into the PNG and the area (also into the light map that tints the characters and into the banners that wave). It is saved in the map, Ctrl+Z works, and turning it off leaves the map as it was.

## v15.1 — Doors and objects of Neverwinter Nights without their hidden parts
- **Doors with a grey sheet in front**: every door of NWN carries an invisible sheet, the one that glows blue under the mouse. It was drawn as part of the door. Now the door is seen: wood, bars or cloth.
- **Objects with white patches**: pots, broken barrels, goblets, windows, statues… carry hidden boxes to click on them or to cast a simple shadow. They are no longer drawn.
- **Fort Interior**: the empty part between rooms came out white. It is black, as in the other tilesets.
- **Textures the game itself does not bring**: the same one of a sister tileset is used (the gold of the caves, a dragon's bones). If there is none, a dull stone colour instead of white.
- It holds for maps built with a tileset, loose pieces, furniture, buildings and whole areas. Maps already made are right as soon as they are opened; export their picture again.

## v15 — Any kind of map with Neverwinter Nights: outdoors, indoors and your own tilesets
- **🧱 Build a map with a tileset** (*Games ▸ Neverwinter Nights*): choose any tileset of the game or of your haks (★) and paint the map as in the Aurora Toolset. The city, the countryside, forest, desert, snow, tropics, the Underdark, castles, taverns, crypts, caves…
  - **Terrain, heights, roads, rivers and walls** with the brush or in rectangles. The right tile is chosen by itself, and what is around is joined.
  - **Buildings and features**, with their picture and a search box: click to put one, **R** turns it, and it is seen on the map before it is put. **Remove** and **Vary** change what is there.
  - Seen from the corner, as Baldur's Gate, and the map is a full rectangle without black corners. One single picture: the shadow of a house falls on the street.
  - **⚙️ Automatic** makes the search map, the walls, and an exit and an entrance at each door that is seen. NWN's furniture placed on it counts too.
  - Ctrl+Z undoes each stroke. It is saved in the map, and you can go on building another day.
- **Open an area of a module to change it**: new button in *Turn an area into a 2D map*. It brings its tiles, not its furniture or people.
- **Files ▸ NWN · Buildings**: some 900 houses, temples, towers, bridges and gardens of the outdoor tilesets as loose objects, without their ground, to put on any map. In 8 turns, with their shadow, doors, walls and blocked cells.
- **Files ▸ NWN · Outdoors (tiles)**: the outdoor tiles one by one, as the indoor ones.

## v14.4 — Layers over the pieces, to cover what is left over
- **⬛ Cover** (Terrain mode): a black layer that goes **over** the pieces and objects. Paint on it and what is under it is covered: floor that shows outside a wall, lava, water, the edge of a tile…
- **Any texture or colour layer can go over**: choose the layer and tick «Over the pieces and objects». In the list, a line says where the pieces are.
- **⬠ Shape (F)**: click the corners and it is filled whole, with a clean edge. Enter, double click or the first corner close it; with Ctrl, it erases. For covering straight walls, and for any other layer too.
- It goes into the picture and into the area, and Ctrl+Z works as always. What is covered in black counts as an obstacle in the automatic search map.

## v14.3.1 — The automatic understands rooms made with NWN pieces
- **Automatic walls**: in a map made with NWN's interior pieces, each piece came out as one wall that covered its whole floor, so in the game the party would have been hidden. Now the rooms and the NWN furniture are seen in 3D, and only what really hides someone makes a wall.
- **Automatic search map**: in those maps it uses the walking meshes of the game: the floor of each room, blocked by walls and furniture, and nothing outside.
- Furniture of NWN areas always blocks the way. A few chairs and benches did not.
- If your map already has automatic walls made with NWN pieces, make them again.

## v14.3 — Neverwinter Nights seen as Baldur's Gate shows it
- **The NWN maps came out too straight on**: walls level with the screen, as if seen from the front and above. In Baldur's Gate the camera is just as high, but it looks at the rooms from their corner. Now NWN can be drawn like that: walls along the diagonals.
- **Interiors as loose pieces**: new pieces come seen from the corner, and they fit together in diamonds. The arrow keys move them to the next place along the diagonals.
- **Turn a map you already have: choose a piece and press C** (or *Games ▸ Neverwinter Nights ▸ Change the view of the map*). The rooms, the furniture of NWN and NWN2, the exits, the entrances and the search map turn together, and Ctrl+Z puts it back. The walls of the area mode are taken away: make them again with 🤖 Walls from objects. Objects of other games change place but cannot be turned.
- **Walls «as in BG»** (first choice of **W**): without arches or anything else that covers the room, and the front walls are only a black edge. For rooms on a black map; for a room on a ground of your own, use the others.
- **Whole areas**: new choice «View» in *Turn an area into a 2D map*. Interiors come from the corner by themselves. Outdoors it stays straight on unless you change it, as the areas are square and their four corners come out black. The search map, walls, exits and entrances turn too.
- Maps already saved open as they were.

## v14.2.1 — Cropping also moves the use point of the exits
- **✂ Crop to BG size**: the exits kept their use point (the place the party walks to) where it was before the cut, so in a cropped map it fell in another place or outside. Now it moves with the exit. Maps cropped before: open the exit and set its use point again.

## v14.2 — The shadow of a building, also over what stands in it
- **The shadows of NWN2 and NWN darken the other objects**: a tree, a cart or a lamp that stands in the shade of a building is no longer drawn in full sun. The shade is worked out from the real direction of the light of those renders, so a tall object can have its foot in the shade and its top in the sun. What is burning (braziers, lamps) stays lit.
- It goes into the PNG and the area. Moving an object works out again only that one and its neighbours.
- **View ▸ Shadow of some objects over others** turns it off for the map; the button «Shaded by others» of Light and colour, for one object.
- The models of Lionheart receive it but do not give it (their sun is another one). Interior pieces, rooms of Pool of Radiance and ToEE do not change.

## v14.1 — Light and colour of each object
- **Choose an object and the panel «Light and colour» comes under the list**: brightness, light areas, dark areas, contrast, colour, cold / warm and its shadow. For those that shine too much next to the others.
- **✨ Match the rest** measures the light of the other objects of the map and gives it a similar one, with one click. **🎯 Match another…**: click the object that has the light you want.
- With several objects chosen it changes all of them. **To the N alike**: every object of the same model, whatever its turn. Copy / Paste the adjustment, Remove, and 👁 Original (hold) to compare.
- Works with every kind of object (NWN2, NWN, Lionheart, Pool of Radiance, ToEE, your own pictures). The files are not touched; it is saved with the map, can be undone, and goes into the PNG, the area and its animations.
- Black stays black, and the shadow on the ground is not lit up with the building. The adjusted objects have a ☀ in the list.
- Button ☀ in the toolbar, menu Edit, right click, or **L**.

## v14 — Random dungeons, rebuilt from the original maps
- The generator was made again after studying the 200 maps of Lionheart: how their walls, doors, lights, floors and **decoration** are placed.
- **Nine styles**, chosen by picture: brick sewers, crypts, iron fortress, Inquisition prison, shrine, desert temple, druid refuge, caves and goblin lair.
- **More complex plans**: rooms in L, T, cross and ring shapes, cut corners, corridors that turn, shortcuts, rooms that share a wall, small treasure rooms, a main room, and rows of cells with bars in the prison. New choices: size (up to huge), layout (big rooms / mixed / maze) and complexity.
- **Doors, arches, secret doors, gates and stairs**, each with the exact gap it needs. The way in and the way out are placed and ready for the area mode («From Lionheart»).
- **Whole scenes instead of loose things**: a table with its rug, chairs and candles, coffins with their tombstones, goblin camps with fire and tents, torture rooms… some 1 100 groups learnt from the original maps, each against the side of the wall it was made for. Every room gets those that suit it.
- Each room has a use of its own (store with barrels and crates, den with tables, camp, torture room, treasure…). The goods of the harbour and the furniture of the houses are used too, where the original dungeons were rather empty.
- Pillars, round pools, stepped pits, cave lakes, tapestries. **Torches evenly spaced**, with animated flames and warm light on the floor.
- The floor ends exactly at the walls, and each room has its own.
- Nothing blocks the way: a scene that would cut off a room is not placed.
- Doors, columns and water, torches, and fire can be left out. The pieces come in folders: walls · doors, arches and stairs · torches · decoration · fire.
- A seed of v13.5 gives a different dungeon now.

## v13.5 — Random dungeons with Lionheart's pieces
- **Menu Games ▸ Lionheart ▸ 🎲 Random dungeon…**: rooms and corridors made with the game's own walls, floors, torches and decoration. Two styles: **brick sewers / dungeon** and **crypts**.
- Choose size, shape (big rooms, or corridors and small rooms), how much decoration, and a seed: the same number always gives the same dungeon. The plan is drawn before you make it, with the way in marked in green.
- The walls join at the exact distances of the game's own 200 maps (measured on them), in their 8 directions and with cut corners.
- The result is a normal map with loose pieces, in two folders (walls · torches and decoration): move, delete or add what you like, and do the search map, walls and export as with any Lionheart map. The entrance «Start Here» comes already placed.
- No doors, stairs or exits yet: add them by hand.

## v13.4 — NWN1's furniture and scenery as loose objects
- **Files → NWN · Objetos**: some 1 200 placeables of Neverwinter Nights (tables, beds, barrels, rugs, lamps, books, tombs, trees, wagons…), in folders by kind and with the names of the game. Also those of your own NWN folder (haks, override), under «★ Míos». Menu Games ▸ NWN ▸ Furniture and loose objects.
- To decorate the **interior pieces** or any other map: same camera, scale and light, each with its shadow. «,» «.» or R turn it 45° · E texture styles, as the pieces.
- **Rugs** lie on the floor, under everything else. **Small things** (mugs, candles, books…) dropped on a table or a chest stay on top of it.
- Rest the pointer on one, in Files or on the map: a sheet with its 8 turns.
- Fix: maps with interiors of six more tilesets of the game (seaside caves, fort, castle 2, city 2…) asked for your own NWN folder without needing it.
- Fix: loading Lionheart after NWN took the NWN interior pieces out of Files.

## v13.3 — NWN2: see every variation before placing it
- **Rest the pointer on a NWN2 model** in Files and a sheet shows a picture of each of its variations, numbered in the order of «,» and «.». In gold: the one that comes when you drop it.
- Also on the map (rest it a little longer): in gold, the variation the object has now. «,» and «.» keep working with the sheet open.

## v13.2 — BG's fighter on his own feet, and a party of six
- **Fix: the character used for the scale stood on the tip of his shadow**, 13 px above his real place. He now stands on the point the game itself uses (the centre of the BAM, between his feet), marked with BG's green circle.
- With the BG game loaded he is **the game's human male fighter in plate** (CHMF4…, read from your game, with real colours), in Escala BG, in the walk test and in the preview of the creature tool. Nothing of the game is shipped.
- **Walk test**: he turns to the 16 directions and moves his legs, at the pace of the game. New choice in the bar: **1 character / party of 6**. The six have different colours, each finds his own way and they stop in formation, apart from each other, only where they can get to.
- The height in the scale note is now from the feet to the head (without the shadow).
- Fix: Esc stops the walk (it did nothing).

## v13.1 — In front and behind, as you want
- **«+» / «-»** put the chosen objects in front of / behind the next one they touch: a crate on a city wall, a barrel on a dock. **Shift** with them: in front of / behind everything they touch. **0**: back to the automatic order.
- For every kind of object (NWN2, NWN, Pool of Radiance, ToEE, Lionheart, own pictures) and several at once. Also in the Edit menu and the right-click menu.
- The change goes with the object when it is moved, and it is saved with the map and used in the export.
- Fix: Ctrl+A chooses everything also when nothing was chosen before.

## v13 — The editor's own dragging
- **Dragging from Files to the map no longer uses the browser's drag and drop**: the editor does it itself with the mouse. The browser's could get stuck so that nothing could be dropped any more, even after closing and opening the editor. A label follows the mouse and the map lights up where it can be dropped. Esc cancels.
- **Double click** on an object in Files places it in the middle of the view, without dragging.

## v12.9 — Objects dropped are always seen, or you are told why not
- **Fix: Lionheart objects and own pictures dropped after a piece of another game (NWN2, NWN, Pool of Radiance, ToEE) could end up drawn under the rest**, as if they had not been added, also after saving and opening. They now go over what they are dropped on. Maps already saved are fixed when opened.
- A drop that adds nothing now says why (its file can't be read, its folder is not loaded). It used to fail in silence.
- A drop that is added but stands completely behind another object now says so.
- A Pool of Radiance object dropped in a room whose folder is hidden is now seen.

## v12.8 — Help with Chrome's «contains system files»
- Dependencias now explains the message Chrome and Edge show for folders like Program Files or Windows («contiene archivos del sistema»): copy the game's folder (or just its Data) somewhere else, e.g. E:\Juegos, and pick the copy. GateForge only reads it.
- GateForge is made and tested for **Chrome and Edge**. In Firefox the remembered folders do not exist, and the ground painting does not show the textures.

## v12.7 — Your mod's prefix
- **Nuevo mapa** now asks for **your mod's prefix** (2 to 4 letters or digits, e.g. AV) next to the size. It is remembered for the next maps.
- The prefix gives the **area's name**, 6 characters like BG's: AV0001, AV0002… (AVX → AVX001). Every file of the area starts with it: AV0001.ARE, .WED, .TIS, AV0001SR.BMP, its animations…
  - You can write a name of your own. The next map goes after it.
  - With the IE game loaded, names its areas already have are skipped, or warned about if you write one.
- The **area panel** shows **Prefijo** above the name. A new prefix there gives the area its next name and is remembered.
- Maps made another way (imports from Lionheart, Pool of Radiance, ToEE, NWN…) also take the remembered prefix.

## v12.6 — Your own NWN content: editor modules, haks, override
- **Neverwinter Nights · tu carpeta**, a new folder in Dependencias next to NWN: the Neverwinter Nights folder in Documents. It is remembered like the games, and «Buscar en una carpeta» finds it. Only `modules`, `hak`, `override`, `development` and `tlk` are read, not saves or downloads.
- **Your modules from the Aurora Toolset** appear first in the NWN window, under «★ Tus módulos». That includes the saved `.mod` files and a module kept as a folder (like the toolset's `temp0`, the module open in the editor right now).
  - Their areas become maps like the game's, with their haks.
  - If a hak is missing, the window names it.
  - A module's own TLK (Mod_CustomTlk) is read too.
- **Your custom content** is used as the game does: development › the module's haks › the module › your override › the game.
  - A texture you put in a hak or override wins over the game's, even as TGA over the game's DDS.
  - Custom tilesets in your haks show in «NWN · Interiores», marked ★.
  - Custom textures in your haks can be chosen in the texture styles.
- Interior pieces look the same whatever module is open: they use the game, your override and your haks, not one module's changes.
- A map made from your module, or with pieces of your tilesets, asks for your NWN folder when it opens.

## v12.5 — NWN texture styles
- **Estilos de texturas** for Neverwinter Nights: a named set of changes, one per texture of the game. Each change can be:
  - **another texture**: one of NWN's (scenery only by default: tiles and placeables, no icons or portraits; untick to search all 31,000) or a picture of your **Mi carpeta / Texturas**;
  - **a colour change** for that part: hue, saturation, brightness;
  - or both.
- **Interior pieces**: E (or 🎨 in the preview) opens the window. «Poner este estilo a las piezas elegidas» puts it on them, and «Quitar el estilo» takes it off. With nothing chosen, the next pieces you drop carry it. The preview in Files also has a style list.
- **Areas turned into maps**: the NWN window has **Estilo de texturas** with 🎨 Estilos…. An open NWN map changes style from Juegos ▸ NWN ▸ Estilos de texturas….
- Change a style later and every piece and NWN map that carries it is drawn again by itself.
- The window lists the textures to change: those of the chosen pieces, of a kind of interior, or of the area. Each one shows original → with the style, and a sample is drawn with the style.
- A changed texture keeps how the game draws that part (see-through, glowing…).
- Styles are kept in the browser for every map, and inside each map that uses them, so the map opens the same on another computer. A map whose style takes pictures from Mi carpeta needs it (Dependencias).

## v12.4 — NWN interiors as loose pieces
- **Neverwinter Nights → «Interiores como piezas sueltas»**: every tile of NWN:EE's interior tilesets becomes an object to place on any ground. That is 10 kinds and 1,730 tiles: city interior, castle, crypt, dungeon, mines and caverns, ruins, sewers, beholder caves, drow and illithid.
  - In Files under **NWN · Interiores**, one folder per kind. Each tile is drawn from the game when you look at it or place it, with the same camera and light as the NWN maps and the NWN2 renders.
  - The **black fill** around the walls is left out.
  - **Floor (F)**: *automático*, *puesto* or *quitado*.
    - *Automático*: caves (mines and caverns, beholder caves, illithid) and sunken tiles (a lava pit, a sewer channel) keep their ground, because they are the depths. A house or a castle leaves it out and only the shadows on it stay.
    - What lies deeper than the floor (a stair down, a cellar hole) always stays.
  - **Front wall (W)**: at half height, whole or taken away, so it does not hide the room.
  - **4 turns** with «,» «.» or R, about the tile's centre.
  - Pieces fit together by themselves, 10 m = 400 × 300 px apart. The arrow keys move them a whole tile (Shift: 1 px).
  - They are drawn before the other objects (they are the room) and are not mirrored, because the shadow would fall the wrong way.
  - The preview in Files has the turn, wall and floor controls. The next piece you drop comes with the last ones you used.
- A saved map keeps each piece by its tile, turn, wall and floor, and draws it again from the game when it opens (it needs NWN).
- The left panel no longer grows wider than it is when a preview is wide, so the file counts show again.

## v12.3 — A game's tool loads its game
- **Fix: «Importar un mapa .zax…» found no maps, and the .zax came in without its pieces.** Since v11.2 GateForge loads at start only what a map uses, so Lionheart was not loaded when the .zax import opened.
  - Now the click loads it from the remembered folder first (the browser may ask once). Then the dialog lists the maps of Data/Levels, and they come in with their pieces.
  - If Lionheart is not set up, a message says so and the dialog still opens. The pieces appear as soon as Lionheart is loaded.
- The same for the other games' tools: Pool of Radiance (rooms), ToEE (maps), Planescape (areas, creatures → BAM), NWN (areas), NWN2 (renders) and the Infinity Engine tools (game area, world map, creature recolour).
- If a game is not remembered, its tool asks for the folder as before.

## v12.2 — Required BG game, «Carpeta propia», menu music that survives updates
- **The Infinity Engine game is marked required**: GateForge makes BG areas.
  - On the start screen, its chip says **OBLIGATORIO**. Until it is loaded, a framed line under the buttons says it is required and the rest optional.
  - In **Dependencias** the cards are split into **Obligatoria** (the IE game, with its badge and why it is needed), **Opcionales** (Lionheart, Pool of Radiance, ToEE, Planescape, NWN, NWN2 renders) and **Carpeta propia**.
  - A note says that **painting the ground** needs Lionheart's textures or your own.
- **Carpeta propia** (my own folder), a new dependency: a folder of yours, chosen and remembered like the games, outside GateForge, so nothing is lost when you update. Inside it:
  - **Texturas/**: pictures to paint the ground (PNG, JPG, WebP…). They show in Terrain mode.
  - **Objetos/**: pictures to place on the map (PNG with transparency). They show in Objects and Area mode. Loose pictures elsewhere in the folder count as objects too.
  - **Música/**: the start screen's music (OGG, MP3, WAV…). Any names, played in name order, looped.
  - Sub-folders are kept.
  - In Files it shows as **★ Mi carpeta · <name>**. Its card explains what goes where and counts what it found (textures, objects, music tracks).
  - In an empty folder, **📁 Crear las carpetas** makes the three folders and a LEEME.txt.
  - It is loaded when GateForge opens (if the browser allows it; otherwise at the first click). Maps that use its pictures load it when opened.
  - Also in **Juegos ▸ Mi carpeta (texturas, objetos, música)…**.
- **Menu music**: GateForge ships no game music, and `assets/music/` comes back empty with every new version, so the start screen was silent after an update. The music now comes first from **Mi carpeta → Música**; `assets/music/` still works. As before, browsers only let it start after the first click or key.
- Loading Lionheart no longer drops the NWN2 renders' entries (nor my folder's) from Files.
- The empty Files messages say where pieces and textures come from.

## v12.1 — ✂ Crop the map to BG size
- **New tool, «Recortar a tamaño BG»**: a button in Area mode's bar and *Herramientas → Recortar el mapa al tamaño BG…*. Maps from other games (Lionheart, Pool of Radiance, ToEE, Neverwinter Nights…) are far bigger than any BG area.
  - **The frame**: it starts at the largest size BG1 has, **5120 × 3840 px (80 × 60 tiles)**, counted at the size the area is exported («Escala BG»; a Pool of Radiance map at 70 % lets 7314 × 5486 px of the original in), or the whole map if it is smaller.
  - **Moving and resizing**: drag the frame to move it; drag its edges and corners to make it smaller; it never grows past the largest. **⤢ Máximo** puts it back at the largest size. The view moves when you drag outside it.
  - **Snapping**: its corner sits on a cell of the search map and its size is whole BG tiles.
  - **Keys**: Enter crops, Esc cancels.
- **Everything is cut to it**:
  - the picture: paint layers and their masks, curbs, and the grounds of Lionheart, ToEE and NWN, which keep their picture and show it from the new corner;
  - the objects (those left outside go);
  - the search, height and light maps, moved by whole cells, exactly as they were;
  - walls and exits (cut at the edge) and entrances;
  - the area's records (creatures, regions, containers, animations, sounds, spawns, notes…);
  - Lionheart's polygons and starting points.
- **After cropping**:
  - **⚙️ Automático** still works on the cropped map. Pool of Radiance rooms keep their grid, ToEE keeps where its ground starts, and NWN keeps where its picture starts.
  - **One Ctrl+Z** brings the whole map back.
  - Saved maps keep it.
- Not for game areas (already BG size), nor for Infinity Engine / Planescape tile maps: their tiles and doors are tied to their grid, and at BG size they already fit.
- Pool of Radiance outdoors, **fixed**:
  - A zone's collision file can hold a floor plane under its whole zone that is not the ground the picture shows elsewhere. An example is the House of Gems' plaza under part of Windrider Glade, which made a large part of the glade unwalkable. Each file now keeps its own levels, and only the surfaces the pictures show count.
  - Windrider Glade's courtyard and the meadows by the ruined tower are walkable now.

## v12 — Pool of Radiance: every map of the game, with its collision
- Besides the dungeon rooms, GateForge now reads **the maps the game draws as one picture**: **the outdoors of Myth Drannor** (one 14 × 9 picture shared by nine game maps: Castle Cormanthor, Windrider Glade, Nightingale Court, Speculum Grounds, Sullymarsh, and `drannor`, `druins`, `ruins`, `hog`), **the castle caves** (cc1–cc3), **the tower** (three floors), **the interiors** `hgint1` and `hgint2`, **the House by the Speculum Grounds** (`how`), **the shrine**, **the cave** (`pcav`), **the tutorial** outside and its two rooms. 194 more pieces, in Files → Pool of Radiance → **Mapas del juego**, a folder per map.
- **🏰 Parte de un mapa del juego** lists them in their own group, with the game's names. Choosing a surface map marks the part of the surface it is; small maps are marked whole. They open as outdoor areas (the surface), caves or indoor areas.
- **⚙️ Automatic** on them works from the game's own data, as with the rooms:
  - **Search map**: walkable wherever a character's feet would stand on the game's walkable ground, including the ground just behind walls, trees and houses. Bridges, castle wall walks and platforms (the game's upper floor levels) count. Outdoors, **grass** where the ground is green and **stone** elsewhere.
  - **Walls**: everything that hides a person standing on walkable ground behind it (trees, towers, pillars, cave rims, houses). Each wall has a straight baseline at its foot; specks are left out.
  - Rooms and pieces of these maps can share a map: each goes through its own pass.
- How it works: these pictures keep one depth for the whole map (not one per room), and each map has one collision mesh in world units with a list of triangles per floor level. The small maps were drawn where they stand in the world. Each one's place there was found by matching its pictures with its collision, and every map was checked that way.
- Not yet: exits and entrances (the game keeps them in scripts not read yet) and the few objects these maps place apart from their picture (torches). Add them by hand as in any new area.

## v11.2 — Heavy maps move smoothly; only the games a map uses are loaded
- **Moving the camera on a heavy map no longer freezes** (a town of NWN2 buildings like Berdusk: 80 renders, 525 Mpx of pictures, the biggest 6510 × 4958). Each move took about 4 s at 15–30 % zoom and the GPU was at 100 %; now 10–30 ms.
  - Big pictures (over 600 px) are drawn from **smaller copies** made in the background after they load: the copy matching the zoom, only of the part of the picture that has something in it (NWN2 renders are often half empty). At 100 % and in exports the full picture is used, pixel for pixel.
  - **Pictures off screen are not drawn** (it was already so for Lionheart models; now for every picture).
  - The minimap and clicking a NWN2 building use the small copies too.
- **Dependencias → «Cargar los juegos»**, three choices:
  - **Solo los que usa el mapa que abres** (new, recommended, the default): nothing loads on start; opening a map loads only the games it uses (its NWN2 buildings, Lionheart models, ToEE, Pool of Radiance, IE or PST tiles, NWN area…), the rest stay out. If a folder needs permission again, a notice says which one.
  - **Todos, al abrir GateForge** (as before).
  - **Ninguno**: you load them; opening a map says which games it needs.
- Fixed: with NWN2 renders loaded, Lionheart showed as loaded.

## v11.1 — Recolour a creature: the list with pictures
- The animation list shows **a picture of each creature** (standing, facing the camera, with the colours the game shows: its own palette, the variant's palette — the blue Elminster is blue — or, for recolourable ones, the colours of a creature that uses it), so there is no need to know its name: scroll and pick. Pictures load as the rows come into view.
- The whole list is shown (no 300 limit); the search box is now an optional filter; choosing one keeps the list where it was.

## v11 — Recolour a creature (new animations from BG1, BG2, IWD1, IWD2)
- **New tool, «Recolorear criatura»** (Herramientas, and in the game's menu): new creature animations made from the game's own with other colours — a green Elminster, a blue cyclops, a purple slime… Load the game (EET) first.
- **Pick the animation** from the list (its ANIMATE.IDS name, its ID, resource and type) or **search by creature**: the game's CREs are read in the background, so «Arghain» finds HALF_OGRE. Every BAM of the animation comes in (resource + the suffixes of its type: G1, G1E, 1A2E, WKE…); an item icon or another animation with the same first letters is left out.
- **Fixed palette** (Elminster, slimes, IWD monsters…): its colours are sorted into **groups** by hue (the biggest first, how many is up to you); click a group — or click the creature — and **tint** it with a quick colour or any colour (it keeps its light and shade), turn its **hue**, change **saturation** and **brightness**; the same for the whole creature. Transparent and shadow never change. A game variant (the green slime, the blue Elminster) starts from its own palette.
- **Recolourable** (false_color=1: the half-ogre, townsfolk…): choose its **7 CRE colours** from the game's gradients (RANGES12), starting with the creature's own; the new animation keeps them fixed.
- **Original and new side by side**, animated, any BAM and cycle of the animation.
- **Variations**: ＋ makes a copy of the current one; each has its name, ANIMATE.IDS symbol and resource; all are exported together.
- **Export, like «Criatura → BAM» / the PST converter**: a WeiDU mod that claims a free slot of the same type when installed (Argent77's FIND_FREE_ANIMATION_SLOT) or loose override files with free fixed IDs. The colours travel as a **new palette** (the original BAMs + a 256-colour BMP named in the INI with new_palette, as the game does with its own variants — tiny) or as **new BAMs** (every BAM copied with the new palette under a new resource; automatic when its BAMs don't share one palette, as the IWD cyclops). INI, .tph, a7#anim_slots.tph and LEEME included; ZIP or straight into a folder.
- Toolbar: one more button; the mode names hide below 1680 px so the bar stays in one row.

## v10.1 — Neverwinter Nights: search map, walls and exits from the game
- **When an NWN area is opened** (option «Mapa de búsqueda, muros y salidas», ticked by default) and with **⚙️ Automático** in Area mode (the search map and walls buttons), everything comes from the game:
  - **Search map**: the walk meshes of the tiles, the furniture (.pwk) and the closed doors (.dwk), each spot with the floor under it seen from the BG camera (on a bridge, the bridge), its NWN surface made a BG material — stone, grass, wood, sand, water, deep water; walls, holes, the inside of buildings and the void as obstacles; rocks, lava and the like as obstacles you can see over.
  - **Light map**: darker where a character would stand in shadow (the same sun and shadows as the picture), slightly blue in the shade.
  - **Walls**: wherever the picture is nearer the camera than a floor someone can stand on (a street behind a roof, the ground behind a fence, a tree or a tombstone), with the baseline at the foot of what covers it. Deep water and the inside of buildings are left out: nobody stands there.
  - **Exits**: the area's transition triggers (their own shape) and transition doors (the doorway), named by their tag, keeping where they led in NWN (the BG destination is for you to fill).
  - **Entrances**: the waypoints and doors that the module's transitions lead to, in front of the door, facing away from it.
  - **Map notes** from the waypoints that have one (in Spanish when the game is), as new texts.
- Doors stay drawn closed in the picture (they block the search map); real BG doors come later.

## v10 — Neverwinter Nights: Enhanced Edition → 2D maps
- **NWN:EE as a dependency** (seventh game, with the game's eye emblem): choose the game folder (the one with `data`, `lang` and `ovr`). Nothing is copied: only what is needed is read where it is — the keys and BIFs, the campaigns (`data/nwm`), the premium modules (`data/mod`), their haks, `ovr` and the texts of your language. Dependencias remembers it and «Buscar en una carpeta» recognises it.
- **👁 Convertir un área en mapa 2D**: pick a module (with its own name: *Chapter One*…) and one of its areas (🌲 outdoor / 🏠 indoor, with its size); a small picture of it; then **Abrir como mapa nuevo** or **Guardar PNG**.
- **The BG camera**: the area is drawn in 3D from the game's own files — tiles, the area's furniture and doors — with an orthographic camera at 48.6°, **40 px per metre** (BG size, the same camera and sun as the NWN2 renders and the curbs), the sun 45° high from the upper left and soft shadows. A 16 × 12 tile area makes a 6400 × 3600 px picture. Options: 40 / 30 / 20 px per metre, shadows, furniture and doors, low walls indoors (as NWN shows them), and whether to show what rises above the north edge (by default the picture ends there, as in BG).
- **The new map**: its ground is the area's picture (a locked layer «👁 name»), the map exactly the picture's size, the area flags set from the game (outdoor, indoor, underground, natural). The map file keeps only which area and which options: the picture is drawn again from the game when the map is opened (load NWN first).
- Read from the game's formats: KEY/BIF, ERF (MOD/NWM/HAK), GFF (ARE, GIT, IFO), 2DA, SET, TLK, binary and text MDL, the game's DDS (DXT1/DXT5), TGA, PLT, TXI.
- Not yet: grass, water movement and fog are left out; the search map, walls, doors and exits from the game come in a later tool.

## v9 — Neverwinter Nights 2 renders
- **NWN2 as a dependency** (sixth game, with the icon of `nwloader.exe`): load the folder of renders (the NWN2-Renders repository: one folder per group, each model in 8 pictures `_00`…`_07`, turned 45° at a time). Dependencias remembers it, and «Buscar en una carpeta» recognises it.
- **Files → NWN2**, sorted by kind (city buildings, village and country buildings, walls and fences, doors and gates, city objects, nature, snow, world-map miniatures…): **one entry per group** — its first model, first turn — with how many variations it has (`HouseRW (14)`); the preview shows the group, its variations and turns. 18 374 pictures make ~700 rows.
- **On the map**: **«,» / «.»** previous / next variation of the group, **R / Shift+R** turn it 45°. The object keeps its foot where it is (the renders put the centre of the model's base in the centre of every picture) and its size if you resized it. The next one dragged from the list comes with the last variation and turn used.
- Drawn in order by its foot, so it goes behind or in front of other objects; a click picks it only on its picture (not on its wide transparent margins), the one in front when several overlap. Not mirrored with H / V: its shadow would fall the other way (turn it with R). Layers named by model (`HouseRW03`); status bar: model · variation · turn.
- Saved in the map like any object (path `NWN2\<model>_<turn>`), baked into the exported area like the rest.

## v8.1 — Less lag with a lot of data
- **Files list**: it drew every file of every folder, hidden or not — with Lionheart's 23 000 files the page kept ~90 000 elements, and every change of mode or search rebuilt them all (0.35–0.5 s each; everything else got slower too). Now it draws only what you see: a folder's rows are made when it opens, big folders show 300 at a time (**Mostrar más**), a search draws at most 400 matches (with a note to type more) and waits for the last key, «open all» opens level by level while the list stays small. The page stays at ~700 elements; changing mode takes ~0.03 s.
- **Saving**: the PNG of every painted terrain mask is made by the browser in the background, one after another, instead of freezing the page (5 painted layers: one 1.25 s freeze → pieces of 0.15 s at most). The file format doesn't change.
- **Autosave** keeps the masks as they are (no PNG), so it no longer freezes the page while you paint; **Recuperar** brings the painting back exactly.
- **Games remembered in Dependencias** load one after another (all five at once fought for the page), a moment after the start screen shows; their files are read 64 at a time, letting the page breathe, and the start screen shows how many it has read («Cargando… 4 300 / 23 000»).

## v8 — The editor's interface reorganised
- **Menu bar** (new, at the top): **Archivo · Editar · Ver · Juegos · Herramientas · Ayuda** — every command with its shortcut, so nothing hides behind an icon. The keyboard works in the menus (↑ ↓ Intro, ← → to the next menu, Esc). On the left, **GateForge** goes back to the start screen; then the name of the map (with a dot while it has unsaved changes, also in the window title); on the right, the **target game** (opens Dependencias).
- **Toolbar in sections**, each with its name under it: **Archivo** (new, open, save · export PNG, export area) · **Edición** · **Objeto** · **Modo** (Terreno / Objetos / Área IE, with names) · **Juegos** · **Herramientas** (viewer, MDL16 → BAM, creature → BAM, world map, recolour) · **Ayuda**. Buttons that can't do anything right now look off (undo with nothing to undo, copy with nothing selected…). On narrow windows what is also in the menus leaves first, so the bar stays in one row.
- **Juegos**: the five games with **the icon of their own .exe**, apart from the file buttons. A green dot when the game is loaded. A click does what it did before (open a game area, load Lionheart's Data, Pool of Radiance, ToEE, Planescape); its **▾** opens its menu: its state, its options (e.g. Lionheart: import a .zax; Planescape: its creatures → BAM), load / change its folder, Dependencias. **Dependencias** now opens over the editor too.
- **Saving like in any editor**: **Guardar** (Ctrl+S) writes on the same .json once the map has one; the first time it asks where (Chrome / Edge). **Guardar como…** (Ctrl+Shift+S). **Abrir** (Ctrl+O) with the file dialog. **Recientes** in the Archivo menu and on the start screen. (Firefox: download and file input, as before.)
- **Autosave**: while there are unsaved changes the map is kept in this browser every minute or so (and when the tab goes to the background). If the page closes or breaks, the start screen offers **Recuperar** / **Descartar**. Leaving the page with unsaved changes asks first. Selecting an object (a click without moving it) is no longer a change and adds no undo step.
- **New map window** instead of the old «ancho x alto» box: a name and the size in cells, with ready sizes (small interior 16 × 12, large interior 25 × 18, BG exterior 40 × 30, large map 64 × 48) and what it is in pixels and in BG tiles of 64 px.
- **View**: zoom from 5 % up to **400 %** (it stopped at 100 %; above 100 % the pixels show sharp) — **Ctrl++ / Ctrl+-**, **Ctrl+1** 100 %, **Ctrl+0** fit, the wheel; **grid** on / off (Ctrl+', remembered); **side panels** (Tab) to give the map the whole width; full screen; background dark / checkerboard / light.
- **Status bar** under the editor: size, cell, selection · what the current mode does · grid, background, panels, fit, − zoom % +. Messages (toasts) now show at the bottom instead of over the toolbar.
- **Right-click on the map** (Objetos): cut, copy, **paste here**, duplicate, delete, flip, align, zoom. **Ctrl+D** duplicates the selection without touching the clipboard.
- Small fixes: the «Área» block of the area window looks like the cards under it; text boxes in windows share one look; a few messages and tips that were only in Spanish are translated; the shortcuts window lists the new keys (✨ v8).

## v7 — Start screen and dependencies
- **New full-screen start screen**: GateForge opens on its own screen, with nothing of the editor behind — slow cross-fading BG / IWD backgrounds (the Friendly Arm Inn, Waukeen's Promenade, the city of Baldur's Gate, Easthaven), Español / English at the top, and the three ways in: **Nuevo mapa**, **Abrir mapa…**, **Abrir un área del juego…** (asks for an Infinity Engine game first if there is none). Fonts: Cinzel (SIL OFL, `assets/fonts/`).
- **Dependencies**: the games GateForge takes its pieces from, each with the icon of its own .exe — Infinity Engine game, Lionheart, Pool of Radiance, ToEE and now **Planescape: Torment** — shown at the bottom with a dot (green = loaded) and in the **Dependencias** panel, one card each: choose its folder, change it, remove it.
  - With Chrome / Edge the folders are **remembered** and, with «Cargar los juegos al abrir GateForge» (on by default), **loaded again on start**. The browser asks once for each folder; choose «Allow on every visit» and it doesn't ask again. Firefox: each game is picked with its folder dialog, as before.
  - **Buscar en una carpeta…** looks inside a folder of games (Steam, GOG…, up to Steam's `steamapps/common`) and recognises them by their files: `chitin.key` (and `Torment.exe` → Planescape), NearInfinity exports (ARE/WED/TIS folders), Lionheart's `Data` with `Cache`, `Pool_II.exe` + `Data`, `ToEE.exe` / `toee1.dat`. **Usar los encontrados** loads them all.
  - **Juego de destino**: EET (recommended), BG2 EE, classic BG2, BGT or Tutu, remembered. GateForge is made and tested for EET: with any other, a warning to check the area in the game before releasing the mod.
- **Menu music without controls**: it plays only under the start screen (never in the editor), low (15 %), fading in and out. GateForge ships no game music: put your own copy in `assets/music/` as `menu.ogg` (or `.mp3` / `.wav`), or in WAV parts `menu1.wav`, `menu2.wav`… played in order and looped — e.g. Icewind Dale's theme, `music/theme/themea`…`themed` exported to WAV with NearInfinity (`assets/music/LEEME.txt`). Those files are never committed (`.gitignore`). A file picked with v6.3 is still used. The v6.3 ♪ box is gone.
- The old cover behind the editor (when no map is open) has a **Pantalla de inicio** button back to the start screen. `?nostart` in the address skips the start screen (tests).

## v6.3 — Menu music
- Music under the start screen, low (15 % by default, slider up to 40 %), fading in and out: **♪** at the bottom right picks your own copy of the theme (mp3, ogg, wav, flac — e.g. Icewind Dale's: its parts `themea`…`themed` from the game's `music/theme/`, exported to WAV with NearInfinity, or the soundtrack). Several files play one after another and loop. Kept in this browser; 🔊 / 🔇 mutes it (remembered); **…** changes it.
- It plays only on the start screen and stops when a map opens. Browsers let sound start only after a click or a key, so it may wait for the first one. No game music is shipped with GateForge.

## v6.2 — PST creatures follow PoR2 Map Studio's BG table
- Directions as AlleyV's PoR2 Map Studio («BAM set BG»): each in-between BG direction repeats the one before it — S S SW SW W W NW NW N (before: S SW SW W W W NW NW N).
- Checked against the same tool: **G14 is the two-animation file** — «get hit» in cycles 27-35 and «die» in 36-44 — plus the lying pose in 45-53; G15 is the lying pose (one frame, the last of «die»); G13 «get hit».

## v6.1 — PST creatures: shadow and position checked
- The shadow of PST's pre-rendered creatures (C…: Abishai…) is a pure black colour of their palette, not index 1 as in the D… ones: it now becomes BG's see-through shadow (index 1) instead of a solid black stain.
- Checked: the BAM centre (the cross, at the creature's feet) stays where PST has it, scaled — 3,888 frames of four creatures (townsman, Abishai, Nameless One), every action and direction: the body keeps its place around the cross within 1 px (up to 3 px on thin tips such as a raised weapon).

## v6 — Planescape: Torment: its areas and its creatures at BG size
- **🌀 Planescape: Torment** (new toolbar button, Morte): loads PST:EE — its game folder (chitin.key + BIFs) or a NearInfinity export such as PSTDATA — into its own index, apart from the BG game (`PSTRES`, the same reader as `IERES`).
- **Its areas as new maps**: a list of every area with its minimap picture; one click opens it as a **new map** drawn from PST's own tiles (a tile ground layer that reads from PST, kept by reference: saved maps load it again from the PST folder) at PST size, with **«Escala BG» 0.67** (PST people are about 1.5× BG people; adjustable in the list). On export (📦) everything comes out at BG size: TIS, WED (walls with their baselines, doors), ARE, MOS, search / height / light maps.
- What comes along: walls, exits (their shape; the PST destination is cleared because AR0xxx are BG2 names too — the README lists them), entrances, info points and triggers with PST's texts as new texts (WeiDU `SAY`), containers, map notes, ambient sounds, variables and **doors**: their open / closed tiles from PST, WED polygons per state, outlines and blocked cells, listed in the doors panel like any other door. Area type and flags translated (Hive / Clerk's Ward / Lower Ward → city, outdoors).
- **Area animations**: their PST BAMs are converted on export — every frame scaled to BG size, palette made again — with new names (`<area>A0`…) so they never clash with BG files.
- Only if asked (PST's files don't exist in BG): creatures, items and keys, scripts.
- **🐉 Creature → BAM reads PST creatures**: a list of PST:EE's creature animations (INI F000… `[monster_planescape]`); pick one and its BAMs become the 13 BAMs of type 7000 `split_bams=1` (Test Your Mettle!'s system, as with Lionheart creatures), at the same 0.67 scale: stand, stance → combat stance, walk, get hit, die (+ dead pose), attacks, spells; PST's 5 directions become BG's 9 (the in-between ones take the closest), walk / run at BG pace (1 frame in 2, with the INI speed to match), ellipse, personal space, blood colour and sounds from PST's INI.
- **BG2 EE palette with selectable colours**: PST's recolourable creatures keep 32-shade placeholder gradients; BG2 recolours the whole palette from the CRE's 7 colours (indices 4-87 = 7 ranges × 12, 88-255 = their 21 mixes × 8, as the engine builds them). Every colour of the creature is sorted into groups (PST's gradients by their placeholder colour — red → hair, teal → minor cloth, blue → major cloth, yellow → skin — and the fixed colours by hue) and each group goes to a BG range; every pixel becomes «range + shade» (or a mix at the edges between ranges). **Fixed** (false_color=0, looks as in PST) or **selectable** (false_color=1, the CRE colours change it in game; default for PST's recolourable creatures). Each range starts with the BG colour (RANGES12.BMP of the loaded BG game) that looks most like PST; the numbers go in the README with a ready `WRITE_BYTE` line for the CRE. Groups and colours can be changed by hand.

## v5 — Curb brush
- New kind of terrain layer: **🧱 Curb** (➕ Curb in the terrain layers, or **K** from any mode; **Shift+K** makes another curb layer). Curbs are drawn point by point and look 3D: each one is a **step** — the pavement side is level with the stone (only a fine joint), the road side drops: its bevel and face show and it casts the shadow. Nothing on the pavement side, so it never looks like a wall.
- Drawn with the camera and light of the NWN2 renders (orthographic, 48.6°, 40 px per metre, sun 45° high from the upper left, cold fill light), so it sits with those buildings. Stones of a set length with joints between them, a little tone change from stone to stone and a grain; the ends of an open curb are lowered to the ground.
- Drawing: **click** adds a point, **Shift+click** a sharp corner (curved otherwise), **double-click** or **Enter** finishes, **click the first point** (green) closes the shape, **Backspace** removes the last point, **Esc** finishes. **F** flips the road side (amber arrows show it; a closed shape has the road outside), **C** closes / opens. Drag a point to move it, drag the line to move the whole curb; **Shift+click** on a point switches sharp ↔ curved; **Delete** removes the curb; **Ctrl+click** starts a new one over an existing curb. Every step can be undone.
- **11 stone tones**: grey stone, pale limestone, marble, sandstone, ochre, reddish stone, brick (short stones), dark granite, basalt, bluish slate, mossy stone — or any colour. Sliders: width, height, length of each stone, variation between stones, grain, shadow, soft shadow, lowered ends. One tone per layer: another stone, another layer.
- Part of the terrain: drawn under the objects, with its layer's opacity and blend mode, in the minimap, the PNG / area export and the low-res view; saved with the map (older versions open the layer empty). Alt+click picks a curb layer only on a curb.
- Shortcuts window: K and the curb keys in Terrain (and K in General), Spanish and English.

## v4 — ToEE water, loose scenery and the model list
- **Water**: rivers, ponds, moats, the swamp of Nulb and lava now show. ToEE draws them as loose 3D meshes on top of the map picture (`maps/<map>/gmesh.gmf` + `gmesh.gmi`: water planes with a see-through texture); they are drawn **into the ground squares** of the map, blended with the texture's own transparency and hidden under what the clipping meshes put in front (bridges, docks, walkways), as in the game. They are part of the ground: exported with the picture, nothing to move by hand.
- **Loose scenery**: the rest of those meshes (the signs of Hommlet…) come in with the other objects of the map.
- **🏛 ToEE list**: with the ToEE folder loaded, Objects → **🏛 ToEE** lists the game's loose models by kind — trees and plants, chests and barrels, doors, secret doors, misc (233). Click one to see it drawn with the game's camera; drag it onto **any** map (ToEE, Lionheart, new): its foot stands where it is dropped.
- ToEE objects now work on any map: drawn, moved, saved and exported like the others (on non-ToEE maps without clipping meshes); **R / Shift+R** turn them 45° about their foot; on non-ToEE maps the Automatic search map blocks the floor under them (their shape at knee height).
- Loading the Lionheart Data folder afterwards keeps the ToEE list.

## v3 — The Temple of Elemental Evil objects: trees, furniture, doors, chests
- ToEE draws its trees, furniture, doors, chests, the mill wheel, crops… live in 3D on top of the map picture (the picture only has their shadows). Now they come in with the map: opening a part of a ToEE map puts **every object the game draws there** as an editor object, in a layers folder «🌳 Objetos de ToEE». Each one is drawn with the game's camera, turn and size where it stands, and the walls of the map in front of it cover it as in the game.
- They read like the game: the static objects at the end of each sector and the mobile ones (`.mob`), with their prototype (`rules/protos.tab`) and model (`art/meshes/*.skm` + `.mdf` + `.tga`). What the game does not draw is left out: destroyed, off, «don't draw» or invisible objects and the exit markers (only a highlight). See-through textures (leaves, grilles) blend.
- They **move** like any object (mouse, arrows, copy / paste, undo): moved, an object is drawn again for its new place and sorted by the floor point under it. They can't be stretched or mirrored. The status bar names the selected one («OakTree-1 · ToEE»).
- **⚙️ Automatic** with objects: a solid object blocks the floor under it (its shape at knee height; grass and cabbages the game lets you walk through don't), and tall ones (trees, the mill, furniture) make **walls** from their outline, baseline at their foot, so BG characters walk behind them.
- The export and «Export PNG» draw them. Saved maps keep only where each object comes from (no pictures inside).
- The ToEE window has a tick «With the game objects» (on by default). A ToEE map opened with v2 gets a button there to put its objects in.
- Not yet: doors as BG doors (open / closed), the night pictures, lights from the map's own lamps.

## v2 — The Temple of Elemental Evil maps
- New toolbar button (a temple window): pick the folder of *The Temple of Elemental Evil* and its `.dat` archives are read where they are — nothing to extract (`toee/toee_dat.js`: the file table at the end of each archive, zlib-compressed files inflated in the browser; the game's own order, `modules\ToEE.dat` first).
- 🏛 dialog: the game's maps by name (`rules/MapList.mes` + `mes/map_names.mes`, 118 of them: Hommlet, the moathouse, Nulb, every level of the temple, the elemental nodes…), a small picture of the chosen one and a grid of its 256-px squares; drag over what you want and **open it** as a new map. Its ground is that part of the map's picture, drawn 1:1 from the game's JPEG squares (terrain layer «toeeground», like the tiles of a game area: saved maps keep only where it comes from and load the picture again from the ToEE folder).
- **⚙️ Automatic** (the 🤖 buttons of the search map and the walls do the same): the **search map** comes from the game's walking tiles (every tile has 3 × 3 sub-tiles, blocked / fly-over / free, and a floor material: dirt, grass, water, wood, stone… → BG materials), and the **walls** from its clipping meshes — the invisible 3D shapes the game draws in front of the characters — laid on the picture with the game's camera: a spot is a wall where walkable floor hides behind it up to a person's height, cut in strips with their baseline on the floor line (as in Pool of Radiance). One undo step.
- New ToEE areas start as dungeons or outdoor areas as the game says, at **120 % BG scale** (a ToEE person is about 52 px tall, a BG one about 63).
- Readers in `toee/toee_formats.js` (map list, map properties, sectors with their tiles and lights, clipping meshes, the camera) and the automatic pass in `toee/toee_auto.js` work in the browser and in Node; checked against an independent Python reader (the same 71 084 files, byte for byte) and by laying the walking tiles and the clipping meshes over the pictures.
- Not yet: the 3D objects ToEE draws live on the maps (doors, chests, furniture), the night pictures, lights from the map's own lamps.

## v1 — GateForge: the new name
- The tool is now **GateForge**, a map editor for *Baldur's Gate* 1 and 2 (Infinity Engine) that builds areas with the art of other classic games (*Lionheart*, *Pool of Radiance*…). It was called *Lionheart Map Editor*; GateForge v1 is its v45 with the new name, and the version numbers start again.
- Saved settings (language, theme, brush, panel sizes, area window, reference character, .zax options, «every room brings its objects») and the imported brushes move to the new name by themselves the first time it opens.
- WeiDU: the macros are now `GF_<name>` (`LAM ~GF_AR1234~`, `LAM ~GF_mapamundi~`…). Every `.tph` also keeps the old name `LHME_<name>`, which calls the new one, so a mod that still does `LAM ~LHME_…~` keeps installing.
- Saved maps, .zax imports, game areas and Pool of Radiance folders open as before. The shortcuts window marks with ✨ what is new from GateForge v1 on.

---

# Before: Lionheart Map Editor (v1–v45)

## v45 — Pool of Radiance objects one by one: the whole catalogue
- Every object model of the game (191 of them) is in Files → **Pool of Radiance · Objetos**, in folders by kind: doors, pillars and arches, bookcases and shelves, furniture, rugs / tapestries / screens, lights, chests / coffins / boxes, water and wells, rocks and nature, stairs / bridges / platforms, gems and crystals, glyphs and runes, traps, statues / idols / altars. Clicking one shows it in the preview, drawn with the game's camera (doors say so).
- **Drag one onto the map** and it stands where it is dropped: drawn for that spot (the walls in front cover it, the floor lights it) and put in the folder of the room under it. Doors dropped this way are BG doors like the ones the rooms bring.
- Any Pool of Radiance object (dropped or brought by a room) now **moves freely**: dragged with the mouse or the arrow keys it is drawn in front of / behind the others by the floor point under it, and when let go it goes into the folder of the room it stands in (folders made by hand are left alone). Copy / paste works too. They can't be stretched or mirrored (they are drawn in 3D).
- **R / Shift+R turn** an object 15° at a time; **PgUp / PgDn raise / lower** it 10 units (with Shift, 1) to put it on a table or on a wall. It keeps standing over the same point of the floor and is redrawn; the status bar shows its turn and height. One undo step per key press.
- New in the model reader: **skinned models** (vertices hanging from several bones with turns: the flag, the portal, the egg, the ice rocks, the orrery…) and textures kept inside **CNK** files (the flag, the portal). Flames and glows (animated `.avi` / `.ifl` textures) are not drawn as grey squares any more: they wait for the animated lights. Hanging models (the flag) are dropped with their lowest point on the floor.
- Left out of the list: markers the player never sees (`dummy*`, `trns*`, `soulhole`…), the flames and glows, and the few models whose textures are not in the game's Data (they would come out grey).
- Objects are sorted by the floor point under them, and something raised onto another object (a lamp on a table, a box on a crate) is drawn after it — the rooms' own objects too. `sedoor`, `specdoor`, `specgate` and `theatrdr` are doors as well.

## v44 — Pool of Radiance objects and doors
- PoR2 draws its objects live in 3D on top of the rooms, so the room pictures don't have them. Now **every room brings its objects**: pillars, arches, bookcases, rocks and rubble, tables, beds, crates, rugs, obelisks, lamps, fountains… placed exactly where the game puts them (the map's `LMM` for rooms of a game map, `Rand/MRK/UnitNNNN.mrk` for the random rooms), turned as in the game.
- They are drawn with the game's camera from their 3D models (`Anims/Objects/*.nat`, textures from `INK`), every pixel tested against the room's depth so the walls in front of them cover them, and lit with the light of the floor they stand on. Objects inside rock or under a black roof come out empty.
- They are normal editor objects (move, delete, hide); each room and its objects go in one folder of the layers panel, and moving (mouse or arrow keys) or deleting a room takes its objects along. When moved, an object is redrawn for its new place. Option in the 🏰 dialog: «Every room brings its objects» (on by default).
- **Doors** (door models with an «open» animation, `*_open.nab` inside the `CNB` files): placed closed and turned into BG doors by the area export — the picture is drawn with every door closed and open (the leaves swing as in the game's animation), the changed tiles go to the TIS as door tiles, WED + ARE doors with their walls in each state and the search-map cells they block. They show in the Doors tab and open / close in the walk test. Doors buried in rock are left out.
- ⚙️ Automatic now uses the objects too: they block walking (their 3D shape cut at knee and chest height, filled) and get their own wall polygons (their outline as drawn, baseline at their foot). Doors are left walkable: the BG door blocks its cells while closed.
- Export draws every object into the picture. Saved maps keep the objects (and each door's state).
- Readers in `por2/por2_objects.js` (NAT models and bones, INK textures, CNB / NAB animations, LMM / MRK object records, the renderer) work in the browser and in Node; checked against an independent Python renderer.
- Not yet: animated flames and lights (drawn still for now), chests and coffins as containers.

## v43 — Pool of Radiance rooms: build maps with them, «Automatic» does the rest
- New toolbar button (a Pool of Radiance room): pick the **Data folder of *Pool of Radiance: Ruins of Myth Drannor*** and its 464 rooms that can be joined (same camera, floor at the same height, their own collision: dwarf and elf levels, castle, hideout, lizard tunnels, traps, barrow, the random-dungeon rooms and borders) appear in Files → **Pool of Radiance**, in folders by level.
- A room is 1664×1280 px and always sits on that grid: dropped, dragged with the mouse or moved with the arrow keys, it goes from cell to cell and can't be resized. Rooms stay loaded when the Lionheart folder is loaded too; saved maps keep them by name.
- **Seams** between rooms are coloured in Objects mode: green = fits, amber = something is cut, red = a corridor runs into a wall (checked along the seam with each room's depth; 94 % of the joins in the game's own maps come out green).
- Dialog: **🧱 new empty map** of N×M rooms, **🎲 random dungeon like the game** (its «unit» rooms with their weights from `unit.nfo`, inside the border frame) and **🏰 part of a game map**: pick the map, drag over its picture grid what you want (the giant dungeons come out in parts of 3×3 or 4×4 rooms). New PoR2 maps are dungeon areas (no weather) at 70 % BG scale.
- **⚙️ Automatic** (the 🤖 buttons of the search map and the walls do the same on these maps): the search map and the wall polygons come from the game's own data — each room's depth buffer (what is floor, what hides it) and its collision walls (`WMC`). Walkable = floor seen in the picture, grown under walls and through doorways, stopped by the collision and by big rock tops (rooms under a black roof stay shut). Walls = every pixel that hides walkable floor behind it up to a person's height, cut in strips where the foot of the wall bends, each with its baseline on the floor line (over a doorway, the floor line of the wall, not the lintel). One undo step.
- The minimap shows the rooms' pictures.
- Readers in `por2/por2_formats.js` (MCZ picture / depth / edges, WMC, WMD, INK, randmap, unit.nfo) and the automatic pass in `por2/por2_auto.js` work in the browser and in Node; checked against an independent Python version (same walkable map within 0.02 %, same wall mask within 0.03 %).
- Not yet: the objects PoR2 draws live on top of the rooms (doors, arches, lamps, pillars, rocks, bookcases…) are not in the pictures; doors and exits are added by hand as in any new area.

## v42 — WeiDU installers in order: .tph for the actions, .tra for the texts
- **New area export**: the `.tp2` only installs (BACKUP, VERSION, LANGUAGE Castellano / English, the component and `INCLUDE` + `LAM`). What it does is in `lib/<AREA>.tph`, a macro `LHME_<AREA>` that copies `area/` to override and gives the new texts their string numbers with `SAY … @n`. The texts are in `tra/spanish/<AREA>.tra` (with a copy in `tra/english/` to translate) and the component name in `tra/<language>/setup.tra`. The macro loads its own .tra (`WITH_TRA ~%MOD_FOLDER%/tra/%LANGUAGE%/<AREA>.tra~`), so the .tph + .tra pair can be moved into any mod: `INCLUDE ~%MOD_FOLDER%/lib/<AREA>.tph~` and `LAM ~LHME_<AREA>~`.
- **Game area save**: instead of `<AREA>_textos_nuevos.tpa` (with the texts inside and a path to fix), `<AREA>.tph` (macro `LHME_<AREA>`, `COPY_EXISTING` of the ARE after your mod copies it) and `<AREA>.tra` with the texts.
- **World map export**: `lib/worldmap_instalar.tph` (libraries included at the top, macro `LHME_mapamundi`) and the names in `tra/spanish/worldmap.tra` + `tra/english/worldmap.tra` (`path_to_trans` points at `tra/%LANGUAGE%/`).
- **Creature animations**: `lib/<folder>_animacion.tph` (macro `LHME_<folder>`; override mode: `<RES>_animacion.tph`).
- The BP-BGT-Worldmap and Argent77 libraries are copied unchanged with their own names.

## v41 — «Area editor» window, DLTCEP style
- The 🏰 Area panel is now one **Area editor** window with DLTCEP's tabs, in DLTCEP's order: General, Creatures (Actors), Regions, Spawns, Entrances, Containers, Ambient sounds, Doors, Animations, Variables & notes, Maps and Projectile traps (each tab's tooltip gives DLTCEP's name). The same window for new areas and game areas; every label in Spanish and English.
- The window docks right (as before), at the bottom, or floats (drag it by its title, resize it from the corner; double-click the title to switch floating / docked). It remembers where it was. ✕ hides it; the 🏰 Area button brings it back. Title bar: 💾 save / export, 🧱 WED, 👁 what is shown, 🚶 walk test.
- Each tab: «➕ Add…» buttons, the list of what the area has, and the selected record's fields. Clicking something on the map opens its tab.
- Pop-ups (movable, Esc closes the one you are typing in): **Edit WED** (every wall polygon with DLTCEP's flags — wall, semi-transparent, hovering, cover animations, door — base line, reverse, centre, delete; game areas also list the WED doors and the water / lava layers), **Songs and ambience**, **Rest interruptions**, **What is shown**. A wall picked on the map shows its options at the top of the window; with the 🧩 tiles tool (game areas) the chosen tiles do too, so nothing covers the map.
- **New areas get every record a game area has**: creatures, triggers / info points / travel regions, containers with their items, ambient sounds, spawn points, projectile traps, variables, map notes, BG animations (besides the automatic Lionheart ones), neighbouring areas, rest encounters and songs — written in the ARE at the export scale. New texts (info point text, notes, lock text…) go in the .tp2 with `SAY` so they get real string numbers when installed.
- Lionheart doors of a new area get their BG options in the Doors tab: name, hit points, armour, cursor, lock and key, trap, secret door, open / close sounds, script, dialogue… (exported into their ARE door).
- **«…» file chooser** next to every file field (CRE, WAV, ITM, BAM, VVC, SPL, PRO, ARE…): searches the files of the loaded game folder and shows the creature / item / spell name from dialog.tlk, the item icon or the BAM picture, and ▶ plays WAV sounds. Without a game folder it offers to load one.
- BAM animations (Animations tab, any map): flag names corrected to IESDP (bit 2 = not self-illuminated, bit 3 = partial animation, bit 7 = disabled on slow machines) and the three Enhanced Edition flags added (WBM video, stenciled, PVRZ).
- Fix: a field that lost focus while the window redrew could throw an error.
- Not yet: animated water layers (WED overlays) for new areas; the WED pop-up says so.

## v40 — keyboard shortcuts window
- New toolbar button (a BG scroll icon, GUIBTACT) and **F1** or **?** from anywhere open a full shortcuts window; Esc or the same key closes it. Still reachable from ℹ️ Information.
- Every shortcut of the editor, checked against the code, in tabs: General, Objects, Terrain, New area, Game area and World map, plus «All» in two columns. It opens on the tab of the mode you are in (World map when that window is open).
- Search box (keys or words, every tab, Spanish / English key names), «✨ Only new» filter and a version badge on each shortcut that arrived lately (✨ from v34). 🖨 prints it (or saves a PDF) with every section.
- While it is open, keys don't reach the map behind it.

## v39 — walk test in the editor
- 🏰 Area → **🚶 walk test** (key P): the BG reference character, at its exported size, appears at the first entrance (or at the one you pick in «Appear at») and walks where you click along the search map: A* on the 16×12 BG grid, 8 directions without cutting corners, obstacles 0 / 8 / 10 / 12 / 13 and closed doors blocking their cells. Clicking an unwalkable spot goes to the nearest walkable cell; Esc stops it. About BG's walking speed.
- What it shows: the path, the footstep material under its feet (👣 Stone…), the exit it steps on and where it leads (🗺 Tran0700 → AR0700 (Exit9900)), the light-map colour on the character (and the night light map with «🌙 At night»), and walls it goes behind covering it (dithered, as in the engine).
- Clicking a ticked door (outside an exit) opens / closes it — the object's state, with undo.
- Fixes: switching a model's state with , and . keeps it in place after it has been moved or mirrored; exported door frames / posts keep blocking the search map while the door is open.

## v38 — quick exits on the map edges, exits and arrival points from Lionheart
- 🏰 Area → 🗺 exits tool: a **Destination** box and four buttons ⬆ ➡ ⬇ ⬅. Each one makes, on that edge, a travel region over the walkable stretch nearest to it (from the search map: the first 3-line band from the edge with a walkable run, the longest within the next lines; without a search map, the middle third of the edge) and an entrance a few cells inside, on walkable ground, facing into the area.
- Names follow BG's habit so two areas made this way link up by themselves: exit `Tran0700` → AR0700, arriving at AR0700's entrance `Exit9900` (this area), and entrance `Exit0700` here for whoever comes back from AR0700. More exits to the same area get b, c… Without a destination: `TranN` / `ExitN`… and the exit shows ? in the list until you set it.
- **🦁 From Lionheart**: the map's arrival points (`Editor/Spawn Point`: «Start Here», «From Camp»…, now read on import and saved) become entrances with their names, and its transition polygons («transition poly to Retreat of Souls») become exits (`TranRetreatOfSouls`) with the original name as a tooltip; set their destination. Running it again adds only what is missing. One undo step.

## v37 — doors in new areas
- 🏰 Area panel → **🚪 Doors**: every object whose model has an «Open» and a «Closed» state. Doors of the Lionheart map (its `CDoorAI`, now kept on import and saved) and models with door / gate / puerta / portcullis… in their path come ticked; chests, coffins, switches… only if you tick them. 🔍 shows each one on the map; it starts as the editor shows it (change it with , and .).
- Export: the picture is drawn with every ticked door open and again closed. The 64×64 tiles that change go into the TIS twice — open = primary tile, closed = alternate tile, as the engine reads them (IESDP) — in the day and night TIS alike.
- **WED**: one door per object with its tiles, its state and its wall polygons in each state (its silhouette, baseline at the foot, door-wall flag); the object's own automatic walls give way to them. Doors whose changed tiles overlap become one door (the engine gives each tile to one door).
- **ARE**: each door with its outlines open / closed (where you click), its box, the cursor, the point it starts open or closed, two points to stand on to open it and the **search-map cells it blocks while closed**: the cells of the model's footprint under its moving part (the columns that change between open and closed); footprint cells under the frame or posts keep blocking in both states. The door's own cells stay walkable in the search map (the engine blocks them only while closed).
- Placed models now switch state keeping their entity position even after being moved or mirrored.
- Writers: WED with doors, door tile cells and alternate tiles; ARE with the doors section (0xC8 each) and their outlines / blocked cells in the vertex list.

## v36 — automatic lights (light map + lit night)
- 🏰 Area → 💡 light map → **🤖 Automatic** fills the whole light map (how characters are lit), one undo step:
  - **ambient** from the picture itself: each cell as bright as the map around it (dark crypt floor → dim, sunny grass → full; never pitch black), with a hint of its colour;
  - **light sources** found on the map: objects or parts named torch, lantern, lamp, candle, brazier, campfire, sconce, fire, flame, glow, «Lite», «Light Flicker»… (Spanish too: antorcha, farol, vela, fuego…; not lightning / highlight / moonlight) and parts drawn with «blend amplify light». Each sits on its glowing part, takes its colour from that part's pixels (warm firelight otherwise) and lights a BG-sized radius (candle 70, lantern 120, torch 130, brazier / campfire 170 BG px), squashed like BG's perspective. While the 💡 tool is on, the sources are shown as rings.
- **Night version**: new option «💡 The map's lights light up the night» (on by default). The night picture keeps pools of the day picture, warmed by each light's colour, around every source; the night light map (LN) keeps them lit too. Plain darkening everywhere else, as before.
- Animated light parts (v34) are exported as self-illuminated: they don't darken at night.

## v35 — automatic search map (where you can walk + footstep sounds)
- 🏰 Area → 🟫 search map → **🤖 Automatic** fills the whole BG grid in one go (one undo step):
  - **material = the ground under each cell**: the Lionheart ground texture there (same plasma selector as the render) or the top painted terrain layer, read from the texture name (English or Spanish): grass, stone (echoing stone in dungeons / indoor areas), wood, dirt/sand/snow, water, deep water/lava; «Black» ground = void (obstacle). Unknown names use the area's default. Lionheart ground polygons over it (water, floors; «Black» polygons = void) count when they cover half a cell.
  - **obstacles = what Lionheart itself blocks**: every collideable object's **footprint polygon** (read from the model: «POLY2D», in all 4 835 models; trees, rocks, barrels, fences, walls…), placed, scaled and mirrored like the object (it follows moves), and the map's own **collision polygons** (`CFreeRangePoly` with Collideable=1: cliff and wall outlines, buildings). A quarter of a cell is enough. Tall things (≥ 100 BG px) block sight (0 Obstacle); low ones don't (8 Obstacle, see-through). Cells outside the map are obstacles.
- The .zax import now keeps each object's «Collideable» and the map's free polygons (also the trigger ones, e.g. «transition poly to …» exits, for later); both are saved with the map. Maps imported before v35: import the .zax again to use the collision polygons (the footprints work anyway).
- Heights (HT) are not generated: Lionheart maps have no height data («Elevations» are the ground texture selectors).

## v34 — animated objects become real area animations
- New maps (🏰 → 📦): objects whose model plays an animation (torches, lantern flicker, fire pits, banners, water…) are no longer frozen in the picture. Each animated **part** of a model leaves the baked background and is exported as a **BAM V1** (same BG scale, mirroring and object size; EE palette alpha for translucent glows) plus one **ARE animation** per object, so it moves in the game.
- Panel «✨ Animated objects»: every animated model part on the map with its frame count, how many copies, and ⟳ when Lionheart plays it by itself. Those are ticked by default; the rest (doors, chests, explosions, one-off effects) stay still unless you tick them. One switch turns the whole thing off. Saved with the map, with undo.
- Speed: the engine plays area animations at 15 frames a second; frames are repeated or skipped so each loop keeps Lionheart's speed. Each BAM holds up to 4 cycles = the same loop started at another frame; every object picks one, so copies don't flicker in step (parts of one object share it).
- ARE entries follow the game's own areas: position = bottom centre of the part, height = down to the object's base line (wall covering), shown all day and in combat, lit by the area (non-self-illuminated); parts lying on the ground are drawn as background; «blend amplify light» parts use black-is-transparent blending. Shadows stay in the picture.
- BAM names = area resref + 2 characters (never H, L, N or S first, so they can't clash with the area's own files). Zero-speed sequences (still variants) are not animations.
- The ARE writer now writes the animations section (0x4C per entry, count/offset at 0xAC/0xB0).

## v33 — language on the start screen
- The start screen has an «Idioma · Language» switch (Español / English, with flags drawn in SVG so they also show on Windows). It is the same switch as in ℹ️ Information: the choice is remembered and both places stay in step.

## v32 — BG1 / BG2 icons on the toolbar
- Every toolbar button now shows an icon from Baldur's Gate EE instead of an emoji, cut from the game's own interface and item BAMs (BG-Database): action bar (GUIBTACT: arrows for undo/redo, sword = cut, party = copy, bag = paste, four arrows = resize, star = align), left-side buttons of BG2 EE (GUILS10: book = open, quill = save, portrait = export picture, book with arrow = export area, compass = open a game area, exchange arrows = flip, closed eye = background, question mark = info), the store/inventory and difficulty pictures (hand = move, crate = objects, gate = area mode, dragon = creature → BAM), the world map button (GUIMAPWC) and item icons (bag of holding = Data folder, worn map = new map, annotated map = import .zax, feather = terrain, mirror = viewer, crystal = recolour). The tree's ⊞ / ⊟ use the red + / − buttons (GUIOSW).
- 48 px PNGs in `assets/icons/`, shown at 26 px; the emoji stays as the image's alt text. Hover glow in gold, pressed and disabled states. The MDL16 → BAM, creature and world map windows use the same icons in their titles.

## v31 — world map editor (🗺️) for EET + BP-BGT-Worldmap
- **🗺️ World map** (toolbar): opens the WMP of the loaded game folder or BG-Database copy (WORLDMAP.WMP, BGMAP, WORLDM25…) with its picture (MOS V1/V2, drawn in 512 px pieces, 1/8 overview filled in the background), every area icon (BAM V2 from its PVRZ pages), names from dialog.tlk (also read straight from BG-Database's dialog.zip) and links (coloured by edge: north, east, south, west; incoming dashed).
- **Areas**: «➕ New area» + click places one (free LH#### resref, name, tooltip, icon, the 4 flags, script name, loading screen); existing areas can be dragged, re-flagged or given another icon. Icon gallery with every icon of the map + **own icons from PNG** (several PNGs = animated icon).
- **Links**: «🔗 Connect» + click two areas (optionally both ways); the edge is taken from the direction on the map, the hours from the map's own scale. Each link: edge, destination, **entrance where the party appears** (list from the destination's ARE + its minimap with the entrances: click one), travel hours, default edge, 5 random-encounter areas and the chance. Each area shows its arrivals (who comes in and at which entrance) on its own minimap.
- Undo / redo of everything; search by resref or name.
- **Export for the mod**, the way BP-BGT-Worldmap asks (Modder's Notes for EET): `Worldmap/areas_bp_bgt.tbl` + `links_bp_bgt.tbl` (or `areas.tbl` / `links.tbl` for another map), `worldmap.tra`, own icons as `Worldmap/ee/icon.bam` (BAM V2) + `mos0000.pvrz` (DXT5), the functions `ADD_WORLDMAP_TBL` / `ADD_MAP_ICONS_EE` in `lib/` (unchanged) and `worldmap_instalar.tpa` that calls them (own icons are numbered 9000… and remapped to their real numbers on install; `patch_bp_files` and `patch_mastarea` on). Optionally the whole WMP to try at once in override. Into a chosen folder or a ZIP.
- Original links are shown read-only (the install function only adds links). For a changed original area with its own tooltip the text is copied (the function would write a numeric tooltip over the name).
- `ie/ie_wmp.js`: WMP reader/writer (the three WMPs of BG-Database are written back byte-identical), BAM V1/V2 icon reader, BAM V2 + PVRZ (DXT5) writer, .tbl/.tra writers.

## v30 — MDL16 → BAM with a model browser
- **🎞️ MDL16 → BAM now opens a browser of the loaded Data folder**: folders on the left (with how many models each holds), the folder's subfolders and models as cards in the middle, each with its picture and **how many pictures its animation has** (▶ 8 pictures · 2 anim.). «Animated only» (on by default) hides the still models; a search box looks through all of Data.
- **Preview before generating**: the chosen model plays (at its own speed) with every picture in a strip below (click one to stop on it), the big picture count, and a menu to pick **which animation** of the model to export when it has several (each with its picture count). Anchor (click the view), merged shadow, EE alpha and the resource name as before; then «💾 Generate .BAM».
- A model with several directions says that only the first one is exported here and points to 🐉 for creatures.
- Without the Data folder the window offers to load it, and a single .mdl16 / .frm16 can still be dropped in.
- The content viewer's «🎞️→BAM» opens this window on that model (it refused every model before: it checked the name without its extension).

## v29 — creature converter ready for Test Your Mettle!'s animation system
- **Install like Test Your Mettle!** (Argent77), which uses the same G-table scheme: the converter now writes a `7xxx.ini` template and a WeiDU snippet that, when the mod is installed, claims a **free «monster» animation slot** with `FIND_FREE_ANIMATION_SLOT`, copies the INI as `<slot>.ini`, appends the symbol to `ANIMATE.IDS` and leaves the number in `slot_<folder>` for the `.CRE` files (`WRITE_LONG 0x28`). Argent77's `lib/a7#anim_slots.tph` (public domain) is shipped with it, unchanged. Files are laid out as in that mod: `creatures/animations/<folder>/` + `lib/` + the snippet. The old way (fixed ID, loose files for override) stays as «Plain override».
- **Slots checked against the engine** (NearInfinity's decoder and Test Your Mettle!'s BAMs): G1 9-17 is the **combat stance** and G12 18-26 the **idle**, so «Stand» now goes to G12 and «Ready (combat)» to G1; G14 also carries the dead pose at 45-53 (as Test Your Mettle! does), besides hit 27-35 and die 36-44 (die is also used for sleep and, backwards, for getting up); G23 / G24 are attacks 4 and 5 (ranged).
- **Unused cycles are empty** and BAMs are **zlib-compressed (BAMC)** by default, as in Test Your Mettle! (can be switched off).
- **BAM resource up to 5 characters** (`A7#CH` style: 5 + `G26` = 8), ANIMATE.IDS symbol and folder name of your choice, a name for the INI comment.
- **Sounds in the INI**: attack (also slash / backslash / jab), damage, die, battle cry, selection, fall and steps (`walk_sound`), with their `_frame` lists; `light_source=0` and `sound_freq=9` as in the mod's INIs.
- The save buttons sit under the action table so they are always in view.

## v28 — BG scale for new maps + creature converter
- **📏 BG scale** (🏰 mode, new maps): Lionheart is drawn bigger than BG1/BG2, so a map can be exported at a scale, like resizing a picture (10–150 %, or type up to 200 %). The panel shows the size the area will have in BG (pixels and tiles).
- **Reference character**: a BG-sized character (AlleyV's BG1 template, 27×63 px; any picture can replace it) drawn on the map at the size it will have once exported. Drag it (🖐 or Alt+drag) next to a Lionheart character or door and move the scale until they match. It is kept with the map.
- **Everything follows the scale**: the picture is reduced (in halving steps, so it stays sharp), and walls with their baselines, exits, entrances and the search / height / light maps go out at the same scale. The grid on screen already shows the real BG 16×12 cells, so what is painted is what the game gets. Moving the slider back and forth never blurs what was painted (one undo step per change). Game areas are not affected.
- **🐉 Creature → BAM (BG)** (toolbar): turns a Lionheart creature (.mdl16 with rotations, or .png frames) into a BG creature animation with AlleyV's G table — type 7000 `[monster]` `split_bams=1`, as the game's own split monsters (checked on MAIR, MASG, MEAE, MFIE):
  - 13 BAMs `<RES>G1`, `G11`–`G15` (54 cycles) and `<RES>G2`, `G21`–`G26` (63 cycles); each action = 9 cycles, one per direction S → N through the west (the engine mirrors the east): G1 9-17 stand · G11 0-8 walk · G12 18-26 ready · G13 27-35 hit · G14 27-35 hit + 36-44 die · G15 45-53 dead · G2 0-8 attack · G21 9-17 attack 2 · G22 18-26 attack 3 · G23 27-35 ranged · G24 36-44 ranged 2 · G25 45-53 conjure · G26 54-62 cast; unused cycles hold one empty frame, as in the game's files.
  - Animations are matched to actions by name (Idle, Walk, Attack, Hit, Death, Cast…), changeable per action; a missing action borrows the closest one (ready ← stand, dead ← last frame of die, attack 2 ← attack 1…).
  - Model rotations → the 9 IE directions with «rotation facing south» and the turning sense; 9 thumbnails and an animated preview next to the reference character to check size and facing.
  - Same scale as the map; palette index 1 = the creature's shadow (black, as in BG); optional soft edges (EE alpha).
  - Writes `<ID>.INI` (ellipse, personal space, speed, blood colour, translucent) and a WeiDU snippet that appends the animation to `ANIMATE.IDS`. Saved into a folder you choose or as a ZIP.
- The BAM writer now does several cycles (the MDL16 → BAM tool is unchanged).

## v27 — save game areas as override files (phase 4)
- **💾 Save the area** (⚙ Area tab, the 📦 button or the panel's save button): the area is written as loose files — as they go in `override` — into **a folder you choose** (Chrome / Edge; other browsers get one ZIP). You decide afterwards what goes into your mod. The name can be changed to save it as another area.
- **Only what changed is ticked**: the editor takes a fingerprint of the area when it opens it. Always the ARE; the WED (+ night WED) when tiles, walls or doors changed; each BMP map (SR, HT, LM, LN) only if it was painted; TIS (+ night TIS) with the new tiles and new **PVRZ pages** (DXT1, EE) or palette tiles (classic); the **MOS** minimap redrawn when the picture changed.
- **Nothing is lost**: every ARE record starts from its original bytes (unknown fields, text after names, embedded CREs, projectile trap effects kept); the original bounding boxes stay unless an outline changed. Checked on six real areas (BG2 EE, BG1 and IWD in EET): every record reads back identical; walls, doors, tile maps, water layers and BMP maps too; wall groups hold every wall the original lists (boxes include the baseline, as in the game's files; door walls included).
- **New texts** typed in the editor go to `<AREA>_textos_nuevos.tpa`, a WeiDU snippet with `SAY` at the exact offset of each field (override files cannot add strings to dialog.tlk).
- **Night version**: the night tileset gets the new tiles darkened; if it has a different number of tiles, the night WED points at the right ones.
- The saved files are read back before finishing; the dialog lists what was written and what to do next.
- Fixes: height maps (4-bit) are read by palette index; wall boxes of new maps include the baseline too.


## v26 — tiles, WED doors and maps of game areas (phase 3)
- **🧩 Tiles tool (G)** for game areas: click a tile or drag a rectangle (Shift+click extends). For the chosen cells: set the normal tile or the alternative (door) tile by number, pick one from a **tileset browser** with thumbnails, copy another cell's tile with the **eyedropper**, mark the **water / lava** layers that show under transparent tiles, remove alternative tiles.
- **Import a picture as tiles**: it is cut into 64×64 tiles over the selection (fitted if the size differs) as normal or alternative tiles. New tiles are kept in the map file and drawn like the game's own.
- **New doors**: choose tiles → «Create a door with these tiles» makes the WED door (its tiles), the ARE door (outline, use points, blocked cells) and selects it. Then «Import the picture of the other position…» gives it its closed / open picture. Doors can now be deleted (their WED door and tiles are freed).
- **WED door data in the door's panel**: name in the WED (renames the ARE link too), which state the normal tiles show, choose the door's tiles on the map, its **WED walls** (open / closed) with point editing, add / remove walls.
- **Cells a door blocks** (search map 16×12, open and closed) are read from the ARE, drawn red / green, can be marked on the map (click or drag) or calculated from the outline.
- **Night light map (LN)**: 🌙 tool to paint it, for areas that have one.
- **WED water and lava tilesets** (overlays 1-4) editable in ⚙ Area.
- Undo covers tiles, WED doors and blocked cells; no empty undo steps when a field is left unchanged.
- Opened game areas are still not exported (phase 4).


## v25 — edit everything in a game area's ARE (phase 2)
- **Every ARE record can be edited**: creatures, activators, info points, exits, entrances, containers and their items, doors, animations, ambient sounds, spawn points, map notes, projectile traps, rest encounters, music and ambience, neighbouring areas (with their party flags), area rules and variables.
- **On the map** (🖐 tool): click to select, drag to move (a creature's destination follows it); drag the white points of an outline, Shift+click an edge to add a point, Alt+click a point to remove it; drag use points, launch points, door points and an ambient sound's radius; 🎯 next to any position picks it on the map. Arrows nudge 1 px (Shift 10), Ctrl+D duplicates, Ctrl+C / Ctrl+V copy and paste at the mouse, Del deletes, Ctrl+Z undoes everything.
- **Add new records**: creatures, animations, sounds, spawn points, notes and traps with one click; activators, info points and containers by clicking their corners (double-click or Enter finishes). Doors stay tied to the WED tiles: new doors come with phase 3.
- **A roomy inspector** in four tabs — 🔍 Object · 📚 List · 👁 View · ⚙ Area — with large text, one field per line, collapsible cards, named options instead of bit numbers, a 24-hour schedule grid, facing by name, ✓/⚠ next to every resource (found in the game or not), the dialog.tlk text under every string number and a box for new text (added when installing, phase 4). Activators and info points can switch type.
- **The right panel can be resized**: drag its left edge (double-click resets). Game areas open it wider (460 px) by default; the width is remembered.
- Every record keeps its original bytes (and embedded CREs), so saving back to the game later loses nothing the editor does not show.
- Opened game areas are still not exported (phase 4); the map saves and opens with all the edits.


## v24 — open the game's own areas (phase 1 of the DLTCEP-style area editor: view)
- **🏯 Open a game area.** Pick the game folder (BG1 EE / BG2 EE / EET / IWD EE: `chitin.key` + `data/*.bif` + `override` + `lang/<xx>/dialog.tlk`) or an exported folder (NearInfinity / DLTCEP export, BG-Database). The editor indexes every resource the way the engine does (override > loose files > BIF; plain `BIFF`, `BIFC` and `BIF V1.0` archives; tilesets stored in BIFs) and lists the areas with their names (world map + dialog.tlk, or `_INDICE/areas.tsv`). Nothing is read until it is needed.
- **The area is drawn from its own tiles**: WED overlay 0 + TIS (EE PVRZ pages with DXT1/DXT5, or classic palette tiles), water/lava overlays under the cells that show them, door tiles open or closed like the engine (`state = open ? !closedIndex : closedIndex`), and a 🌙 day/night switch when the area has an N version. New terrain layer kind `ietiles`; decoded pages are shared between maps (reopening an area is instant).
- **Editable right away in 🏰 mode**: search, height and light maps (from the SR/HT/LM BMPs), WED wall polygons (baselines kept), exits (travel regions), entrances, area flags, weather, script and music.
- **Everything else in the ARE is shown and inspected**: creatures (name, CRE, facing), activators, info points, containers with their items, doors (open/closed outlines, locks, flags), animations, ambient sounds (with radius), spawn points, map notes (texts from dialog.tlk), projectile traps, rest encounters, songs, variables. Switches to show/hide each kind (walls start hidden), names when zoomed in, click (🖐) to see every field, lists to jump to any item, "show open/closed" for doors.
- Opened game areas cannot be exported yet (that would overwrite the original area with only part of its data): saving back to the game comes in phase 4. The map itself can be saved/opened as usual (the tiles come back from the game folder).
- Fix: since v23 the 🏰 overlay (walls, exits, entrances, painted maps), the terrain brush cursor and the selection rectangle were no longer drawn.
- Checked on BG2 EE (AR0700, AR2600, AR0602), BG1 in EET (BG0100, BG2600) and IWD in EET (IW1000), and on a synthetic game folder (KEY + BIFF + BIFC + override + TLK).


## v23 — models read and placed as the game does, no more "layers"
- **The old frame "layers" are gone.** «,» / «.» showed the raw frames of a file one by one and «S» shifted them: a workaround from the first days, when frames could not be composed. Objects now always show the real model.
  - «,» / «.» now change the object's **state** (Idle, Open, Closed, Broken…) — the sequences that start a chain. The entity position stays; the box follows the new frame.
  - «D» prints the model's sequence table (parts, ground/shadow flags, sort offsets, cutting lines) in the console.
  - Maps saved with a frame layer open with the real model again (same centre).
- **The model's own sort position** ("Debug/Sorting Y", CModel+0x44) is now read from every model (all 4 835 files of the game; it sits at the middle of the model's footprint). Every object sorts at *Position Y + model offset + sequence/strip offset*. This was the missing piece: the back row of houses in Gate District now stands in front of the city wall with its doors and flags, and the hay bales no longer float in front of the towers.
- Previews, thumbnails, BAM export and the recolour tool use the same composition as the map (every part of the state, in its place; BAM gets the whole animation of the state).
- The frame decoder keeps only the engine's layout; the old guessing helpers (auto shift, crack filling, "headerless layers") are removed. All 18 872 frames of the game decode (object pixels + soft-edge pixels with alpha; no other kinds exist).
- Save format v9 (older saves are re-sorted on load, manual moves kept).

## v22 — checked against the real game files (200 maps, 4 787 models)
- **Composite models are drawn whole.** The field after the sequence flags is not "the shadow": it is the NEXT sequence to render with this one, and it chains. Buildings are several parts (e.g. `Houses`: Idle → Idle Front → Idle Mid → Idle Middle → Idle Railing → Idle Shadow; `WoodGate 1`: floor → gate → gate shadow → lights → torches). Before, only the first part was drawn: half the houses were missing and their shadows showed as big black holes.
- Every part keeps its own offset, ground flag and sort offset, and is sorted on its own.
- **Cutting lines** read with their real layout (20 bytes: tag 27.0, 36.0, 0, x from the hotspot, strip sort offset). Each part is split into vertical strips that sort separately: wall towers now sit in front of their walls, and pieces hidden behind walls show again.
- **No more duplicated trees.** Maps place a tree's shadow as its own entity with *Cur Sequence = Idle Shadow*; it was replaced by "Idle", which drew a second tree. The sequence the map asks for is now always used, shadows included.
- All 200 maps of the game import with an empty report (no errors, no missing sequences); Gate District 3 s, Port District 3 s.

## v21
- **Fix of a v20 regression.** v20 darkened every sequence flagged *Is Shadow* or using *Blend Black Bias*: street patterns (`Rethgorad/Town/Street/pattern1-3`) and `smoke 4` turned into dark stains. A closer look at `Lionheart.exe` shows that in 16-bit colour *Blend Black Bias* and *Blend Test Light* are the same blender class (0x4c44a0) and draw with plain alpha; shadows are dark only because their frames are black + alpha. Those sequences are now drawn as stored, as the game does.
- Shadow-flagged sequences that the map uses on their own (street patterns, decals) stay on the ground layer, under every upright object.
- *Blend Amplify Light* unchanged (`dst·(1+src)`).

## v20
- **Special blenders of the sequences** (read from `Lionheart.exe`):
  - *Is Shadow* and the *Blend Black Bias* blender are one switch in the engine. Models whose only sequence is like this (scorch marks, burn decals) used to be painted as plain colour — grey clouds on the ground. They now darken what is below, like the game, and sit on the ground layer.
  - *Blend Amplify Light* (glows, glints): `dst·(1+src)` per channel, from the engine's 16-bit tables — brightens what is below and adds nothing over black. Same result on screen and in every export.
- **A map can no longer freeze the editor.** An error while drawing stopped the render loop for good (blank or frozen map). Now each object is drawn on its own: one that fails is skipped and reported, the rest of the map keeps drawing. Import steps are guarded the same way.
- **Import report** (📜 › 🩺): missing files, models that could not be read or drawn, sequences the map asks for that the model lacks, sequences with special blenders, models without a sequence table, every error caught, timings. One button copies it. It opens by itself when a map had errors.
- Auto walls skip on-ground objects, decals and glows.
- Tested: all 109 LionheartFixt maps import with an empty error log; new checks for decals, light blending, a corrupt model, a missing sequence and forced errors in the renderer.

## v19
- **Original maps (`.zax`) load completely and in the right order.**
  - Each object now shows only the **sequence it is in** (`Cur Sequence`: Idle, Closed, Open…) plus the shadow sequence that one links to. Before, every frame of the model was merged — all states and animation frames piled up in one spot. The model's sequence table (`CRotationSequence`) is read from the `.mdl16` (`objects/mdl_seq.js`), layout taken from the exe and checked on real files.
  - **Rendering Height**: torches on walls, pots on boxes, signs, chimney smoke… are drawn raised as in the game; they keep sorting by their ground position.
  - **Draw order like the engine**: sequences marked *Render On Ground* (rugs, decals, floor traps) and every **shadow** go on a ground layer under all upright objects; the rest sort by Position Y + the sequence's *Sorting Y Offset*. *Editor Only* sequences are hidden.
  - **Big maps**: the same sprite was decoded again and again while the map loaded (minutes and huge memory on maps with hundreds of models); now once. Pixel rows are no longer kept in memory after drawing. A 300-model, 1500-object test map places in ~6 s instead of ~160 s.
  - **Ground polygons**: every Render Type is drawn (Trans Red/Blue/Green translucent fills, Animated Texture and Animated Texture Transparent from their sequence, Warped). The missing types crashed the ground of Crypt, Alamut, Sewers and Shrine maps; a broken ground can no longer take the map down.
  - Tested by importing all 109 maps shipped with LionheartFixt without errors.
- Saves are now v7 (keep sequence, rendering height and order). Imported objects in older saves are re-anchored on their sequence, keeping any manual move.

## v18
- **New terrain engine**: layers of type texture / solid colour / Lionheart ground, each with visibility, lock, opacity, 15 blend modes, texture scale/rotation/offset and colour adjustments; drag to reorder, duplicate, rename; panel with layer + mask thumbnails and a properties section.
- **Full-resolution masks** (`terrain/masks.js`): 8-bit coverage per map pixel in 256-px tiles (empty/full tiles cost nothing). Fill, clear, invert, soften, procedural noise patches.
- **Brush engine** (`terrain/brush_engine.js`): Photoshop flow/opacity model (16-bit stroke buffer), spacing, angle, roundness, scatter, jitters, follow-direction, grain, stabilizer, pressure, coalesced pointer events; tools brush, eraser, soften, gradient (linear/radial, Ctrl erases), layer picker; Shift+click lines; keyboard shortcuts.
- **Brush library** (`terrain/brushes.js`): 14 presets + import of PNG/JPG/WebP and Photoshop `.abr` (v1, v2, v6–v10, raw and PackBits); stored in IndexedDB. Verified against a real 31-brush Photoshop file (identical to an independent decoder).
- **One renderer** (`terrain/terrain_view.js`) for screen chunks, minimap and export; invalidated chunks stay visible until redrawn (no flicker while painting).
- **Fix: dark exports.** Unpainted or partly painted terrain used to be transparent, so viewers and converters showed it black. The map now has an opaque background colour, the first layer fills the map, and the export says how much of the map has no terrain.
- **Develop** (`terrain/develop.js`): final colour grade (levels, exposure, midtones, contrast, warmth, saturation, Auto) shown live through an SVG filter and baked identically into the export.
- **IE area mode (🏰) and export (📦)** (`map/area.js`, `map/ie_writers.js`): search / height / light maps on the engine grid, wall polygons (manual, or automatic from object silhouettes with the baseline at the object's foot), entrances, travel regions, area flags, weather, music, optional night version. ZIP with ARE, WED, TIS, MOS, SR/HT/LM BMPs (+ N files), reference PNGs and a WeiDU `.tp2`.
- Save format v6 (opens v1–v5; old low-resolution masks are upscaled).
- Fix: the render loop could start before every script had loaded.

## v17
- **Real `.zax` import** of the original Lionheart maps, with their assets:
  - Parser for Lionheart's text object format (`map/zax_parser.js`), latin-1 safe.
  - Objects placed exactly like the engine: frame top-left = `Position − stored hotspot`, drawn in ascending `Position Y`. Sorted into folders (Scenery / Effects / Markers); effects, editor markers and hidden objects are optional.
  - Import dialog lists every map found under `Data/Levels` (filterable) or takes a loose `.zax`; options are remembered.
  - If the Data folder is loaded after the map, paths are resolved again and the models placed automatically.
- **Original ground (`Plasma Ground`, `CPlasmaTileMap`)** rebuilt from `Lionheart.exe` and verified bit-for-bit against the exe's own code under x86 emulation (`terrain/lh_ground.js`):
  - `Elevations` is a texture **selector**, not a height; inside each 64-px tile it is a **plasma fractal** (midpoint displacement, R250 generator seeded `0xE6CEF`, reset per edge so tiles join seamlessly).
  - 256-slot texture table from the declared textures and `Blending` (crossfade between neighbouring textures, x87 single-precision maths), 565 blending.
  - `Light Overlay` (B,G,R per vertex, 128 neutral): flat / bilinear per tile with the engine's clamp tables.
  - `CRenderablePolygon` (floors, water, black areas, shadows) drawn into the ground — approximate, not yet verified.
  - Shown as a non-paintable terrain layer (🗺); painted layers can go on top.
- **No size cap**: maps keep their real pixel size (e.g. 7500×4000, not rounded to 128); *New* accepts up to 512×512 tiles.
- **Hi-res terrain view** (`terrain/terrain_view.js`): when the 1024-px composite is too coarse for the zoom, the screen is drawn from cached 512-px chunks at the zoom's resolution level (time-budgeted, centre first). Small maps keep the old path.
- PNG export renders the terrain chunk by chunk at full resolution (less memory on big maps); objects off screen are skipped while drawing.
- Fix: RAW `.frm16` ground textures were read from byte 32 instead of 36 (end of the 36-byte header), shifting them 2 px with 2 black pixels per tile.
- Fix: *New* left the previous map's terrain composite on screen.
- Save format v5 (backward compatible): exact map size, imported ground layer, object anchors.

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

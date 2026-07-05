# Lionheart Map Editor

Editor de mapas en navegador para reutilizar los assets de **Lionheart: Legacy of the Crusader** (formatos propietarios **MDL16** y **FRM16**) como mapas estáticos para el **Infinity Engine** (BG2:EE / EET y compatibles).

Decodifica los sprites y modelos de Lionheart directamente en el navegador —sin conversión previa ni herramientas externas— y permite pintar terreno por capas, colocar objetos MDL16 con su sombra, y exportar el mapa como un único PNG listo para importar a tu pipeline (TIS/BAM, DLTCEP, NearInfinity).

Nace como utillaje del mod **Myth Drannor** (reutilización de ~4.000 assets de Lionheart en mapas estáticos de BG2:EE).

---

## Para qué sirve

- Explorar y previsualizar los assets de Lionheart (`.mdl16`, `.frm16`, `.seq16`) sin descompilar nada.
- Componer mapas estáticos: terreno pintado por capas + objetos colocados a mano.
- Exportar el resultado como PNG de alta resolución, base para un área del Infinity Engine.
- Servir de decodificador de referencia de MDL16/FRM16, con la especificación de formato incluida (Python) descargable desde la propia UI.

No es un editor de áreas del IE en sí (no genera `.are`/`.tis`/`.wed`): produce la **imagen del mapa**, que luego montas con DLTCEP / NearInfinity / WeiDU como en cualquier área custom.

---

## Qué hace

**Decodificación de formatos Lionheart (nativa, en el navegador)**
- **FRM16**: cabecera de 36 bytes, hasta 5 capas por frame, RLE de 3 casos (SKIP / LITERAL / RUN) sobre RGB565, con tabla de offsets por fila. Soporta frames embebidos en MDL16 (`01 32 10`) y FRM16 sueltos (`32 10`), tanto RAW (texturas de terreno) como comprimidos.
- **MDL16**: composición multi-frame como el juego —objeto (slot 0) + silueta/sombra (slot 4 con su alfa en el slot 3)— con el blending derivado de los decompiles del motor (alfa lineal `a·v/255`, sombras `Blend_Black_Bias` ≈ *multiply*).

**Terreno**
- Sistema de capas tipo *splatmap*: cada capa es una textura repetida enmascarada por un mapa de pintura.
- Pinceles redondos suaves (tamaño, flujo, dureza), goma de borrar, opacidad y visibilidad por capa, relleno/limpieza de capa, deshacer.
- Atajos: `[` / `]` tamaño de pincel, `B` / `E` pincel/goma.

**Objetos MDL16**
- Colocación, movimiento, escala, volteo H/V.
- **Multiselección**: Ctrl+clic, marco con Shift+arrastre, mover en grupo, Supr, Ctrl+C/X/V, Ctrl+A; carpetas de capas reordenables por arrastre y capas de terreno con ▲/▼.
- Modo **capas** (`,` / `.`): recorrer los frames del modelo o ver todo unido.
- Modo **shift** (`S`, luego `,` / `.`): ajuste fino del desplazamiento de fila en vivo sobre el terreno.
- Sombra **unida** al objeto en un solo lienzo, compuesta correctamente sobre el terreno.

**Mapa y exportación**
- Rejilla configurable (tile de 128 px por defecto).
- Guardar / abrir proyecto en JSON propio (`format: "lionheart-map"`, versión 3, retrocompatible).
- Importar `.zax`, exportar el mapa completo a **PNG** sin rejilla ni costuras.
- Minimapa, visualizador de assets, modales de créditos y atajos, interfaz bilingüe **ES/EN**.

**Exportación a Infinity Engine**
- **MDL16 → BAM V1**: todos los frames de animación como cycle, sombra fusionada opcional, ancla (0,0) automática y ajustable, alfa en paleta (EE) o modo clásico, paleta 256 median-cut y RLE. Formato replicado del código de DLTCEP y validado con round-trip.

**Diagnóstico**
- Tecla `D` sobre un objeto MDL16: vuelca en consola (F12) las firmas `01 32 10` crudas frente a los frames realmente aceptados, con posición, tamaños de slot, opacidad y marca de sombra/duplicado. Pensado para depurar assets problemáticos.

---

## Instalación

No hay instalación ni build. Es un conjunto de archivos estáticos (HTML + CSS + JS clásico) que corren en local.

1. Descarga o clona el repositorio.
2. Abre `index.html` en un navegador moderno (Chrome / Edge / Firefox).
3. Usa el botón de carga para seleccionar tu carpeta `Cache` de Lionheart (la que contiene `Textures`, `Models`, `Environments`, …).
   - **Modo Terreno** muestra los assets de `Textures`.
   - **Modo Objetos** muestra los de `Models` / `Environments`.

> **Nota:** la carga de carpetas usa la API del navegador (`webkitdirectory`), disponible en Chrome/Edge y Firefox recientes. Todo el procesamiento es local; no se sube nada a ningún servidor.

Opcional: para servirlo desde un servidor local (por ejemplo si tu navegador restringe `file://`):

```bash
# Python
python -m http.server 8000
# luego abre http://localhost:8000
```

---

## Estructura del proyecto

Antes era un único HTML de ~3.000 líneas; ahora está modularizado en carpetas por sección para facilitar el mantenimiento:

```
index.html                  esqueleto + carga de scripts en orden
estilos/                    CSS
nucleo/                     estado, i18n (ES/EN), constantes
carga/                      carga de la carpeta Cache + árbol de archivos
decodificador/              FRM16, caché de imágenes, spec Python del decoder
objetos/                    MDL16: capas, shift, sombra, bucle de render
terreno/                    splatmaps y pinceles
interfaz/                   minimapa, ratón, drag-drop, panel de capas,
                            modos, modales, visualizador, teclado, init
mapa/                       deshacer, nuevo/guardar/abrir, importar .zax, exportar PNG
herramientas/               herramientas MDL16, guardado a disco, ajustador
                            de shift, extractor/conversor, recolor, tamaño
```

---

## Novedades de esta versión (v12)

Esta versión resuelve los defectos de renderizado de sombras que afectaban sobre todo a los objetos con mucha silueta (árboles/pinos), verificados contra archivos reales.

### Reparado

- **Sombras con líneas negras / ondulación (`decodeSilhouette`).**
  El canal alfa de la silueta (slot 3) se estaba consumiendo **1 byte por píxel** también en los tramos RLE tipo RUN. La regla correcta es **1 byte de alfa por operación**, compartido por todos los píxeles del RUN. El desfase hacía que píxeles oscuros leyeran alfas ajenos altos → vetas negras opacas y ondulación.
  *Validado fila a fila contra las tablas reales de `Pine3_A.mdl16`: 363/363 filas, incluidas las 79 filas discriminantes con RUN>1.*

- **Motas negras de frames sombra residuales.**
  Los frames de sombra ahora honran su alfa real. En `Pine3_A` el frame residual (39 px, alfa ≤ 8) queda imperceptible en lugar de pintarse como puntos negros opacos.

- **Sombra unida al objeto.**
  La sombra se compone en el **mismo lienzo** que el objeto (horneada como negro translúcido, equivalente exacto al *multiply* de `Blend_Black_Bias` para grises), de modo que el objeto y su sombra van juntos en mapa, visualizador y export PNG.

- **Falsos frames de geometría (`_tableOK`).**
  Una firma `01 32 10` puede aparecer por azar dentro de los datos RLE. Ahora se exige que la tabla de filas sea monótona y que sus offsets quepan en la capa; los pseudo-frames se descartan, eliminando líneas distorsionadas.

- **Variantes de animación apiladas.**
  Los modelos animados (árboles que se mecen) traen varios frames casi idénticos. Apilarlos superponía N sombras desplazadas. Ahora solo se pinta una por grupo (criterio estructural: mismo tamaño y posición ±2 px); el resto siguen accesibles como capas.

- **Elección del frame principal.**
  Un frame de sombra grande podía tener más píxeles que el objeto y "robar" la caja/ancla. Ahora los frames no-sombra tienen prioridad al elegir la imagen principal.

### Principios de diseño

- **Genérico, sin casos especiales.** Toda la lógica es estructural y funciona con *cualquier* MDL16/FRM16; no hay configuraciones por nombre de archivo.
- **Fidelidad al formato.** El blending y el consumo de alfa se derivan de los decompiles del motor (Ghidra), no de aproximaciones visuales.
- **Autocontenido.** Solo archivos estáticos; sin dependencias ni build.
- **Indicador de versión.** Hay un sello visible en la esquina de la UI para descartar copias en caché o builds antiguos de un vistazo.

---

## Créditos y licencia

- **Myth Drannor** — reutilización de assets de *Lionheart: Legacy of the Crusader* para mapas estáticos del Infinity Engine.
- Especificación de FRM16 basada en ingeniería inversa del formato (esquema RLE de Edheldil como punto de partida) y en decompiles del motor.

*Lionheart: Legacy of the Crusader* es propiedad de sus respectivos titulares. Esta herramienta no distribuye assets del juego; solo los lee desde tu copia local. Añade aquí la licencia que decidas para el código del editor (por ejemplo MIT).

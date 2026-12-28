# Curio Cove · complete bright illustrated rooms

Four fixed-camera full-room 2.5D static illustrations replace the concept of a single massive tabletop or isolated little decorative platforms. Each depicts a physically connected room with architectural walls, daylight, true furniture, and a connected open floor. All gameplay objects remain independently rendered; no collectible-looking loose props or UI are painted into these backgrounds.

| Scene ID | World | Natural dimensions | Runtime WebP | Measured zones |
| --- | --- | --- | ---: | ---: |
| classroom-room | Sunny Classroom | 1086×1448 portrait 3:4 | 144,832 bytes | 8 |
| craft-room | Rainbow Craft Studio | 1254×1254 square | 161,190 bytes | 8 |
| bakery-room | Cozy Bakery | 1448×1086 landscape 4:3 | 209,218 bytes | 8 |
| toy-room | Clever Toy Workshop | 1254×1254 square | 300,828 bytes | 8 |

Total 816,068 bytes. Natural aspect ratios preserved. All four room illustrations are original OpenAI image-generation outputs from four bounded generation jobs performed for the owner's authorized artwork.

| Scene | Original source job |
| --- | --- |
| classroom-room | 3b0e1689-cb20-4b27-9f72-6f2859f80f36 |
| craft-room | 59e037de-2d59-4bd1-9eba-418af46ffdbd |
| bakery-room | 1d6bdc52-b583-4381-9b4b-3349de6d20d4 |
| toy-room | b600932b-2e4b-4fb5-965e-999640ea57ad |

Immutable full-size PNGs, submitted prompts, original generation IDs, source/runtime SHA-256 and measured dimensions, source-coordinate zone rectangles, and labeled zone review images retained in ignored `asset-sources/rooms-bright/`. Source copies were byte-compared to original provider files. No external stock or trademarks. No programmatic drawing except labeled QA overlays showing exact placement geometry.

## Placement contract

The scratch `scenes.json` manifest has id, themeId, relative public asset path, width/height, and eight independently measured normalized zones per room. Each rectangle is top-left based, values normalized in the original full artwork's coordinate space. Preserve the natural scene dimensions and aspect when rendering.

- Desks and counters marked `contact: true` are actual flat top surfaces. For each independently placed object, constrain its opaque bottom contact anchor to the rectangle. The object's upper portion can project above the tabletop boundary as appropriate to the elevated three-quarter camera. Do not treat the front face as a playable surface.
- Shelf zones are the measured visible empty compartment interior, not the thin shelf lip; these are strict sprite-containment rectangles. The narrowest can legitimately be skipped when the engine cannot fit an entire item without crossing into architecture.
- Floor zones are strict containment, measured across uninterrupted open floor avoiding furniture fronts, legs and architecture. Particle/shadow polish is separate from gameplay hit detection.

All zone boxes were individually inspected on rendered room artwork (see `*-zone-review.jpg`: blue desks, purple counters, red shelves, green floors). All paths resolve, dimensions were decoded, all rectangles finite and within the original scene bounds, all scenes contain at least three contact-enabled furniture areas. The runtime/WebP candidates contain no baked QA marks. Final gameplay acceptance depends on contact-aware engine placement, pile solvability, screen-size-specific usability and in-browser visual QA.

## Reproduce

From project root, after copying the ignored source archive:
```
uv run --no-project --with pillow python asset-sources/rooms-bright/derive.py
```
Source images fit within 1536px maximum dimension, no upscaling or cropping; quality 81 WebP. Script derives runtime assets, manifest, hash report and QA-only overlays, leaves source PNGs unchanged. Merge the four manifest entries into the central registry only after approval; no main project edits or public deployment were performed by this art batch.

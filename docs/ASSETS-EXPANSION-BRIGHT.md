# Curio Cove · bright expansion collection (staged)

The second bright production batch contains **three independent play surfaces and 48 hand-painted sprites**, 24 new findable categories and two different paintings per category. None is a stock icon or flattened play screenshot. Category membership is recognizable by silhouette and shape; the different colors and patterns are variants, not separate category rules.

| Collection | Artwork | Categories | 17-file encoded size |
| --- | --- | --- | ---: |
| Clever Toy Workshop (`toy-shop`) | Rich retro toy shop; pale patchwork play mat and empty colorful shelving | Toy cars, spinning tops, toy planes, teddy bears, rubber ducks, dice, toy robots, puzzle pieces | 272,260 bytes |
| Market Day Kitchen (`kitchen`) | Sage, copper, cobalt and cream; tiled backsplash over linen and prep counter | Mugs, teapots, tomatoes, pasta packets, kitchen timers, colanders, ladles, cutting boards | 236,824 bytes |
| Petal & Leaf (`garden-shop`) | Airy greenhouse florist; a botanical-edged pale sage work mat | Succulents, trowels, watering cans, garden gloves, daisies, plant misters, pruning shears, seed packets | 417,398 bytes |

Total staged runtime: **926,482 bytes**. The six source originals are kept out of the public directory. Illustrative decoration is constrained to above or around the usable play surface. Explicit normalized playArea bounds in the catalog avoid objects resting on painted wall/shelves, while retaining a large game region.

## Provenance

Six bounded OpenAI image generation jobs, requested specifically as adult casual illustrated game assets, during the user's authorized expansion of original artwork. Independent 4:5 scene and native-alpha 4×4 object sprite atlas for each theme. No external stock, trademark, brand markings or third-party reference images used in these six generation jobs. Source PNG copies were byte-compared with the original provider files.

| Collection | Background source generation | Atlas source generation |
| --- | --- | --- |
| toy-shop | a35af392-95bd-4260-9b66-bd8fff083a82 | ed9dd0da-b1c9-44d5-aac3-0ece695b504c |
| kitchen | e29407b6-ed77-40dc-a79e-5b278d8b5273 | 946d47be-33d2-43bc-a3bb-5e23f2b50601 |
| garden-shop | ffb7b5d6-6da0-4e45-ba45-0371040ecb7f | 898d7b4d-3404-42f5-9709-821cd6b9b41c |

The immutable originals, item map and art direction (`brief.json`), exact submitted prompts (`requests.json`), provider file identifiers, repeatable processing script, source/runtime hashes and crop records (`evidence.json`) and 48-item mobile-size compositing review are stored under `asset-sources/expansion-bright/`, outside the runtime bundle. This source archive should be retained during expansion integration, not publicly served.

## Reproducibility and inspection

From the project root, after copying the source archive (and keeping it ignored):
```
uv run --no-project --with pillow --with numpy --with scipy python asset-sources/expansion-bright/derive.py
```

The atlas pipeline finds 16 large 8-connected alpha components with threshold 110, maps their centers to exactly one item/variant each in the row-major atlas, and isolates each component with three pixels of original antialiased alpha margin. Near-transparent detached artifacts are removed; near-opaque pixels are snapped opaque. Source PNGs are not altered. Sprites fit within 176×176 and are centered inside 192×192 transparent WebP, quality 86; backgrounds fit within 1056×1320 pixels, quality 79. Each derivative was decoded and checked for meaningful transparent/opaque coverage and completely clear five-pixel perimeter padding. All 51 paths referenced by the exported catalog were checked for existence, uniqueness and byte counts. All 48 sprites, with both variants side by side, were visually inspected on their actual WebP backgrounds at 68px size. No wrong-type objects, visible opaque matte rectangles, disconnected gutters, or clipped component boundaries were found.

## Application integration

After the prior release and review, copy the three new asset subdirectories from `public/assets` into the main project, together with `src/themes-expansion-bright.ts`, this document, and the ignored source records. Append `expansionBrightThemes` from its module to the central list. Preserve old IDs, variant ordering and saved game compatibility. Ensure level generation and UI remain valid for the 3 explicit play areas (normalized 0–1) and that PWA caching includes the new assets. Asset-only QA is not final gameplay/browser/device acceptance; do not claim published until separately verified. No application or live configuration was changed by this staged expansion.

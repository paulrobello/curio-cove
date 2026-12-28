# Curio Cove · bright illustrated collections

The runtime catalog is `brightThemes` in `src/themes-bright.ts`. Each collection has its own empty illustrated surface, eight findable categories and two genuinely different paintings per category. Background scenery is not a hidden item. Nothing interactive is painted into the surface or labeled by color alone.

| Collection | Look | Categories | Runtime transfer, all 17 files |
| --- | --- | --- | ---: |
| Sunny Classroom (`classroom`) | Sunlit teal cabinets, warm maple desk, bright gouache stationery | Crayons, glue bottles, scissors, rulers, notebooks, erasers, apples, desk bells | 217,310 bytes |
| Rainbow Craft Studio (`craft`) | Lilac shelves, lavender weave, vivid ink and fiber | Spools, buttons, yarn balls, palettes, paintbrushes, tape rolls, ribbon bows, clothespins | 474,420 bytes |
| Cozy Bakery (`bakery`) | Pastel patisserie, pale rose stone, soft pastry illustration | Croissants, cupcakes, macarons, pretzels, whisks, rolling pins, oven mitts, strawberries | 249,112 bytes |

Total: 48 isolated sprites, 3 backgrounds, **940,842 bytes**. Variants are intentionally matched by outline as well as vocabulary: e.g. both cupcakes have fluted wrappers and frosting; both spools have visible end caps. Hue differences provide variety, not rules. No font, UI, trademark, or external stock is used in the images.

## Art provenance and acceptance

Original game art generated with OpenAI image generation in six jobs (one background and one transparent 4×4 object atlas per collection). The direction follows the previously selected visual concepts 06, 07 and 09; none of their UI screenshots was reused as a playable surface. The game background and individual objects are independent files. The team retained the complete PNG outputs unchanged and byte-checked them against the provider files, separate from the distributable assets. The work is part of the owner's authorized image-generation batch; final release approval is separate.

| Collection | Source background job | Source atlas job |
| --- | --- | --- |
| classroom | 911e650d-642d-4318-a0d5-746c5e911ad6 | 27e02fe8-a45e-4689-8d10-40820bc7d555 |
| craft | e31e3cf8-056a-4246-a1d3-f1c3a2580930 | 56747294-4a18-46f0-a2ce-24b35e6b45d0 |
| bakery | c6271420-5bf5-4681-92b3-487d714cd4dd | e98d5d90-adb3-4d40-bfb9-081884d1b494 |

## Repeatable pack recipe

1. Choose eight noun categories with different outlines and two illustrated variants of each. Use singular stable IDs, a short plural label and a row-major cell map: **row 1 = types 1–2, row 2 = types 3–4**, each as two consecutive variants. Never change an existing category ID or variant order in a shipped pack; append or version instead.
2. Generate an upper-edge environmental vignette above a large, quiet, empty work surface. Generate a **separate**, transparent atlas: exactly four equally spaced columns × four equally spaced rows, no text/numerals/grid/shadow puddles. Explicitly describe the 16 items in row order. Keep noninteractive decoration to the shallow depth behind the table, not among the objects.
3. Archive the unmodified PNGs, exact categories/visual brief, provider identifiers, and hashes in ignored asset source storage. These batches are under `asset-sources/bright/`: `brief.json`, `provider-files.json`, six original PNGs, `derive.py`, `evidence.json`, and `runtime-review.jpg`. Never ship originals with the PWA.
4. From the project root with these sources present, rebuild with `uv run --no-project --with pillow --with numpy --with scipy python asset-sources/bright/derive.py`. The script finds each large 8-connected alpha component (threshold 110), maps by center to a unique grid cell, preserves an extra three pixels around its feathered original outline and original interior holes, removes near-transparent loose flecks, and snaps near-opaque surfaces to opaque. A trimmed sprite is fit inside 176×176 and centered on transparent 192×192. Runtime RGBA WebP: quality 86. Background WebP: fit within 1056×1320, quality 81; RGB only.
5. Verify 16 distinct components, exactly one per cell, correct noun/variant by sight; reject wrong objects. Decode each output to assert real alpha, a fully clear outer five-pixel border, and reasonable painted coverage. Visual review used all 48 exported items at 65 pixels on their respective game backgrounds; no neighboring fragments, visible rectangular mattes or clipped edges were observed. Hashes, bytes, dimensions and source crops are in `evidence.json`. Real gameplay/device acceptance belongs to the integrating application.

Runtime URL pattern: `assets/{collection}/background.webp` and `assets/{collection}/{itemType}-{1|2}.webp`. Treat two variants as members of the same quota category, not as separate quotas.

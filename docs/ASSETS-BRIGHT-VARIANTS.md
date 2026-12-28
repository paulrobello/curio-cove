# Curio Cove · bright collections, variants 3–4

This additive art batch doubles each of the original three bright themes' object inventory to four distinct illustrated variants per category. The existing item IDs and original two variant files have not been modified. There are no replacement backgrounds, new item types, scene changes, or flattened board images.

| Collection | Added variations | New sprite bytes |
| --- | --- | ---: |
| Sunny Classroom | Violet and lime crayons, fresh glue bottle colors, yellow and violet scissors, coral and lilac rulers, moon and heart notebooks, new eraser colors, golden and blushed apples, silver and violet-handled bells | 153,026 |
| Rainbow Craft Studio | Jade and blue spools, embossed cobalt and mint buttons, variegated and golden wool, rose and orange palettes, jade and violet brushes, zig-zag and square-patterned washi tape, yellow and green bows, purple and orange clothespins | 201,672 |
| Cozy Bakery | Sugar-dusted and chocolate-drizzled croissants, lavender and chocolate cupcakes, pistachio and lemon macarons, poppy and dark toasted pretzels, yellow and blue whisks, new rolling pins, yellow and blue mitts, pineberry and crimson strawberries | 191,148 |

**48 new isolated sprite files; 545,846 encoded bytes.** Original source assets and the first release working tree were not edited.

## Provenance and verification

Three bounded OpenAI image generation jobs, explicitly authorized original artwork, independently painted transparent 4×4 object sheets with category and row-major pair order. Each complete provider PNG was copied byte-for-byte; no external stock or borrowed image assets.

| Theme | Atlas source generation |
| --- | --- |
| classroom | 5f4dce16-aa65-4e4d-b9c3-61551eb6e70f |
| craft | 7c8c1480-4487-4a0f-a35f-c534226e1486 |
| bakery | 4bd55b6c-6b25-4515-8356-5a264b282def |

The ignored `asset-sources/bright-variants/` archive includes exact submitted prompts (`requests.json`), design/cell brief, original source PNGs, source job files, deterministic derive script, crop/hash/byte-count evidence and the `variant-append.json` manifest. Each new atlas contained exactly 16 distinct large alpha components, one per cell. Component silhouettes were isolated while retaining intrinsic holes and 3-pixel antialiasing margin, fit to maximum 176px inside transparent 192px square, quality 86 WebP. Actual decoded sprites passed alpha range, non-opaque gutter, reasonable painted coverage and size checks. Review `runtime-review-all-variants.jpg` compares the existing two original sprites with the two new sprites for every category at 64px on the actual game backgrounds. The 48 added sprites are recognizably distinct, consistent with original categories and materials, no misclassified props or visible matte rectangles observed.

Rebuild only added versions from project root:
```
uv run --no-project --with pillow --with numpy --with scipy python asset-sources/bright-variants/derive.py
```

## Integration

Copy the 48 `*-3.webp` and `*-4.webp` files from this scratch project's `public/assets/{classroom,craft,bakery}/` to the same directories in the app. Retain the source archive separately and this documentation. Append the two URLs in order to each matching item type's existing variants array; the machine-readable append map is `asset-sources/bright-variants/variant-append.json`. Preserve existing array indices 0 and 1 so existing saves continue to resolve the same artwork. Re-run app-side level generation/replay, browser QA and cache inclusion before deployment. No deployment or main repository mutation occurs from this batch.

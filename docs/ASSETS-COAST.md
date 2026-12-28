# Curio Cove · Antique Shop & Poolside Picnic

These are live game pieces, not flattened screenshot mockups. Each world supplies an empty background and sixteen independent transparent item sprites across eight two-variant categories. World metadata and append-only variant ordering live in `src/themes-coast.ts`.

| Antique Shop · hand-painted coastal collectibles | Poolside Picnic · sunlit resort poster |
| --- | --- |
| Ornate skeleton keys | Heart and square sunglasses |
| Scallop and spiral shells | Ribboned straw sunhats |
| Painted china teacups | Printed flip-flops |
| Enamel pocket watches | Illustrated sunscreen tubes |
| Thread spools | Refillable water bottles |
| Four-hole sewing buttons | Rolled striped towels |
| Stoppered perfume bottles | Paneled beach balls |
| Eyeglasses | Red and yellow melon wedges |

- The vintage background is a nearly empty sea-green shop counter with a thin, illustrated maritime rim. Poolside is a warm apricot deck; the water and architecture stay off the main playfield.
- Each object is hand-art-directed, generated with OpenAI image generation, cropped from a four-by-four transparent atlas, trimmed, and centered in a square with clear outer padding. No manual color key, white backing, emoji or runtime segmentation. Each world has its own consistent visual treatment.
- The two optically different frames for each category are alternatives, not game-state indicators. Paired variants must keep their indices because board saves refer to them. New variants go at the end of the array.
- Sprite WebPs: 256×256 RGBA, compressed color plus lossless alpha. Independently drawn backgrounds: 1122×1402 RGB WebP. All URLs are repository-relative so they work under both a GitHub Pages project path and the custom domain.
- Authoring sources and reproducible derivative script: local `asset-sources/coast/` (intentionally excluded from public deployment). Images were created for this game, not downloaded as stock photographs. No names, likenesses or reference screenshots are embedded in the shipped art.

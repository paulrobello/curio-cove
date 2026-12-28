# Curio Cove · modular illustrated raised surfaces

Eight original hand-painted alpha WebP surfaces, staged separately from the game until integrated and visually approved. Art direction matches the cozy bright gouache sprite packs. All surfaces are genuinely empty; all collectible items remain separately rendered objects. The angle uses a shallow three-quarter axonometric perspective with horizontal front/rear edges and visible vertical thickness for depth.

| Asset | Type |
| --- | --- |
| wood-riser.webp | Honey-maple solid raised top |
| wood-tray.webp | Shallow maple tray with light inset |
| linen-riser.webp | Warm wood box with checked linen top |
| pastel-riser.webp | Teal-sided block with cream top |
| pastel-tray.webp | Pastel lilac shallow open tray |
| cloth-display.webp | Rose-painted block with quiet gingham top |
| wood-step.webp | Two-level wood display riser (optional) |
| pastel-step.webp | Two-level coral, mint and cream display (optional) |

All eight files occupy 264,652 bytes. The six single-level assets are appropriate for the current single rectangular top-plane engine. The two stepped forms are **not** included in the direct-match manifest: each has two independent tops, which would require explicit support for two raised placements. Keep those assets and geometry separately in the source archive until supported.

## Provenance and derivation

Two original OpenAI image-generation sheets, four objects per transparent atlas; generated during owner-authorized visual work:
- Wood atlas: c8b24a70-f93f-4ac5-ac08-766089235f47
- Pastel atlas: fdcd3919-7b8d-4548-88de-54e921f948f8

The immutable originals, exact submitted brief, provider identifiers, hand-calibrated source polygon coordinates, deterministic derivation code, crop evidence and geometry review are under `asset-sources/depth-bright/` (ignored/private source materials). The painted shape has not been procedurally substituted: only alpha extraction, cropping, resize and reviewer overlays were computed. Source PNGs were verified byte-identical to provider outputs.

Re-create derivatives from project root:
```
uv run --no-project --with pillow --with numpy --with scipy python asset-sources/depth-bright/derive.py
```

The script identifies each dominant 8-connected opaque component, removes unrelated alpha flecks, preserves soft outline and fills near-opaque pixels; it fits each native-aspect object into a 512×432 maximum image area, pads every side by 10 pixels, and encodes WebP quality 88. All eight assets decode RGBA, include true transparency, clear outer padding, and have fully opaque/calibrated face vertex pixels. The QA-only `geometry-review.jpg` shows a blue outline for the four measured top vertices, red corner markers and a green conservative top-face rectangle, all hand-inspected against the actual final sprites. No outlines or measurement lines are baked into the delivered runtime images.

## Integration contract

The six single-top `src/platform-art.json` entries contain public-relative path, natural padded pixel width/height, clockwise top quadrilateral (back-left, back-right, front-right, front-left) in normalized [0,1] asset coordinates, matching theme IDs, and kind. All coordinates are relative to the full transparent padded image, not its opaque silhouette. The more detailed `asset-sources/depth-bright/platform-geometry.json` also has both top planes for each additional stepped display and an array of all eight props.

When aligning an asset to an engine-provided rectangular platform, fit against the conservative axis-aligned inscribed rectangle in its top polygon:
- left: max(back-left.u, front-left.u); right: min(back-right.u, front-right.u)
- back: max(back-left.v, back-right.v); front: min(front-left.v, front-right.v)

For arbitrary footprint ratios use this area as an illustrated material reference for the geometry-driven rendering; direct sprite fitting is appropriate only when the resulting aspect and vertical height agree. Never drop real gameplay pieces onto the unsupported side face or outside the tray interior. Keep elevation rendering purely decorative and selection hit regions unchanged except where actual engine-provided overlap logic dictates. Verify the rendered mobile board and item/support alignment before release. No main project changes or public deployment were performed by this asset batch.

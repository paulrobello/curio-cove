# Curio Cove · Lost Property, Holiday Workshop, Record & Rhythm

Second content batch for Curio Cove. Three fully distinct illustrated item packs designed for modular, procedurally populated levels. Exported as `expansionCoastThemes` from `src/themes-expansion-coast.ts`. Each pack has one empty play-surface scene and sixteen actual transparent collectible cutouts. These are live tappable game pieces, not flattened screen concepts.

| Lost Property | Holiday Workshop | Record & Rhythm |
| --- | --- | --- |
| Carry-on suitcases | Wrapped presents | Electric guitars |
| Folded umbrellas | Hanging ornaments | Stage microphones |
| Passports | Candy canes | Padded headphones |
| Film cameras | Candles | Keyboard synths |
| Travel headphones | Gingerbread cookies | Effects pedals |
| Neck pillows | Wool mittens | Snare drums with sticks |
| Souvenir ship magnets | Jingle bells | Vinyl records |
| Folded maps | Decorative stars | Cassette tapes |

- **Lost Property:** warm ivory, station green, vintage travel-poster textures; a nearly empty railway sorting table with two shallow recessed linen trays.
- **Holiday Workshop:** Nordic storybook/woodcut-inspired festive collectibles; pale birch/oatmeal wrapping mat and empty wood trays with subtle holly and cranberry accents on the rim.
- **Record & Rhythm:** distinctive colorful modern studio illustration with a quiet lavender tabletop and walnut/teal framing.
- All cutouts are independently generated and isolated. The alpha-bearing 4×4 originals were cropped by connected components to preserve silhouettes despite irregular atlas spacing; each grid cell had exactly one significant opaque component. Any isolated one-pixel alpha noise was discarded. Sprites retain their semitransparent antialiased edge pixels and 6px or more of transparent outer padding.
- Runtime assets: 256×256 RGBA WebP sprites with lossless alpha; optimized 1122×1402 scene WebPs. URL paths are relative. Source PNGs, checksums and rendering recipe are in local `asset-sources/coast-expansion/`, never the public bundle.
- Preserve IDs and append variant arrays rather than reordering existing entries. New themes append to the catalog so saved puzzle references stay intact. The exported metadata uses category-specific IDs within each theme.
- Image direction and artwork generated specifically for Curio Cove with OpenAI image generation. No recognizable brands, real product photographs, commercial album art or external stock.

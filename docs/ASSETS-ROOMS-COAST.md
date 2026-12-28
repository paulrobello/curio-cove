# Curio Cove · Complete illustrated rooms

Four original full-room scenes unify walls, furniture, continuous floors and real spatial depth, rather than scattering display trays around a flat background. These are the next iteration for Aimee's preference for integrated 2D/isometric environments. The existing individual collectible assets are unchanged. No puzzle objects or controls are baked into the room art.

| Scene | Theme | Natural dimensions |
| --- | --- | --- |
| antique-room | Antique Shop | 1122 × 1402 |
| poolside-room | Poolside Picnic | 1374 × 1145 |
| garden-shop-room | Garden Shop | 1448 × 1086 |
| kitchen-room | Market Day Kitchen | 1122 × 1402 |

The harbor shop has an aged oak floor, carved buffet and side display counter. Poolside is a complete sunlit vintage swimming-club deck with pool, service bar, picnic table and lounge surface. The garden nursery features beautiful glass greenhouse architecture, potting counter and attached real display shelving. The cottage kitchen combines sage cabinetry, arched window, warm tiled floor and a broad kitchen island.

`scenes.json` contains independent metadata ready to merge into the game's room manifest. The normalized zone rectangles are measured conservatively from actual painted surfaces and are non-overlapping. Each specifies `id`, `kind` (`floor`, `counter`, `desk`, `shelf`), and `x,y,width,height` in the entire image. Ten physically shallow furniture tops include `contact:true`: a rotated alpha contact/bottom anchor can sit on the visible top rather than unrealistically requiring a whole object sprite to fit into a narrow foreshortened horizontal strip. Floors, broader tops, and shelving retain full-sprite containment. Some narrow shelves are intentionally too small for most pieces and should be omitted by size-aware placement, not widened beyond the real depth. Do not place things over the wall, furniture front, basin, oven or pool. The zone positions were hand-inspected against the finished art; review overlays are stored in ignored authoring sources.

Each optimized full-scene RGB WebP retains its natural aspect ratio and original resolution, quality 84. No unneeded scaling; image extends throughout entire room content. The underlying hand-painted scenes are entirely distinct from the earlier flat tabletop art. All provider originals and generation IDs, review overlays, exact transformation/zone recipe and hashes retained in ignored `asset-sources/rooms-coast/`.

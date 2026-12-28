# Curio Cove · Raised 2.5D surfaces

Eight original transparent modular environment props, separate from the existing backgrounds and tappable collectible sprites. Each visible top is empty, shown in a matched orthographic three-quarter overhead view with a shallow shaded front/base. Warm wood/felt/wicker traditional surfaces and brighter contemporary painted trays support different visual themes.

| Sprite | Type | Appearance |
|---|---|---|
| dresser.webp | riser | Antique oak drawer riser, broad warm wood top |
| wicker-tray.webp | tray | Curved shallow woven oval basket |
| green-felt-tray.webp | tray | Vintage brass-edged olive felt display tray |
| wood-steps.webp | riser | Dark walnut rectangular riser, inset front step |
| coastal-platform.webp | riser | Coastal turquoise box/platform and muted coral top |
| raised-board.webp | riser | Warm maple broad low countertop/chopping board |
| studio-tray.webp | tray | Navy-lipped lavender and turquoise media-studio tray |
| garden-crate.webp | box | Golden wood shallow garden-market green crate |

`src/platform-art.json` is an independent platform metadata array for merging into the game. Each entry contains a relative `path`, exact natural WebP pixel `width` and `height`, a four-point clockwise normalized polygon `top` (top-left, top-right, bottom-right, bottom-left), recommended `themes` and `kind`. Coordinates use the full transparent image as their reference rectangle, not the alpha bbox. Manually chosen conservative top polygons sit inside the actual illustrated top surface, away from the raised rims/front face. The wicker oval's quadrilateral intentionally covers only the usable middle floor. Geometry is a placement aid, not a collectible hit area.

Keep the assets display-only and noninteractive. Retain natural aspect ratios wherever possible, and map support coordinates to the supplied tops. Keep items on the upper plane rather than visibly floating over the front body; allow additional edge insets for huge item shapes. Any platform overlap/occlusion geometry must be separately coordinated with the game-state solution and actual collectible sprite masks.

Sixteen overlapping object images are not baked into these scenes. Eight independent environment silhouettes came from two original ImageGen sheets. Connected component extraction retained true alpha contours; WebP compression uses quality 87 with lossless alpha. All tops were reviewed with overlay guides. Source PNG, conversion recipe, metadata provenance, and review contact sheet remain outside the deployed bundle under `asset-sources/depth-coast/`.

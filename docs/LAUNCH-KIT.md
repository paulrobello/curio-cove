# Curio Cove launch kit

**Identity:** A hinged scallop shell keepsake box opens to reveal the golden key. Coral lacquer, sea glass teal and golden amber link the antique and contemporary worlds without locking the game into a sepia palette.

| File in public/ | Usage |
| --- | --- |
| icons/favicon.png | 32×32 desktop/browser favicon |
| icons/apple-touch-icon.png | 180×180 PNG for iOS Add to Home Screen |
| icons/icon-192.png, icons/icon-512.png | Normal full-bleed PNG install icons |
| icons/maskable-192.png, icons/maskable-512.png | Dedicated maskable icons with smaller centered emblem; use purpose=maskable |
| og.webp | 1200×630 landscape social-sharing art, with baked-in Curio Cove title for shares that show the thumbnail alone |

The generated launch art is original: one square open-shell/key illustration and a separate landscape sharing illustration. The social illustration combines the harbor shop and swimming-club setting, with type composed by hand in the quiet dark area. Suggested alt text: **Curio Cove. A coral shell opens onto a golden key between a seaside antique shop and a sunny pool.**

iOS and the manifest should use the supplied PNGs rather than rendering an SVG or packaging an unmasked thumbnail as maskable. Set explicit Open Graph width, height and alt, and an absolute custom-domain URL for the preview image. The PWA uses `display: standalone`; no separate login is needed for guest play.

Originals, render recipe and generation provenance remain outside the bundle in the ignored local `asset-sources/coast/` directory.

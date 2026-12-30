# Additional item categories

Curio Cove 0.11.0 adds eight genuine collectible categories to every one of the eleven worlds (88 new categories; 176 original transparent sprite variants). Existing artworks and variant indexes remain untouched.

All assets are original user-authorized Higgsfield generations (GPT Image 2.5 or Nano Banana 3) using only prior owned Curio Cove art style references. Each produced an independent 2K native-alpha paired-variant atlas. Atlas cells were inspected and extracted independently, cleaned using actual alpha (not color-keying), and normalized to 192×192 alpha WebP with clear perimeter padding. No external stock content or trademarks were supplied.

Original atlases, exact prompts, provider job records, source SHA-256, crop records and derivation scripts are retained in the project’s ignored asset-sources archive. The public [runtime asset manifest](expanded-categories-assets.json) records generation IDs and hashes of the accepted originals and runtime files.

| Theme | New categories | New sprites | Provider job |
| --- | ---: | ---: | --- |
| classroom | 8 | 16 | 4c61fd9a-3c02-4dc6-b573-c5a1c08ee414 |
| antique | 8 | 16 | 38d56273-59f2-4559-a16c-60693d43a4d0 |
| craft | 8 | 16 | 61c3f80e-fe55-427a-af84-8ba7e6960059 |
| poolside | 8 | 16 | b361c141-6a36-4b09-a23d-9b0206e181cb |
| bakery | 8 | 16 | be754d80-bf24-46e9-9d86-79f1929b1170 |
| toy-shop | 8 | 16 | e177d76e-c9ee-46cc-88c9-e7536e0bbbc3 |
| kitchen | 8 | 16 | 015137d2-9f5d-420c-974f-a2ddbd6e7d1f |
| garden-shop | 8 | 16 | 61e60d5c-0c7d-48fb-ba0e-3a0c8170d065 |
| lost-property | 8 | 16 | 98a7d916-bcef-4697-b670-4b7bb737fef7 |
| holiday | 8 | 16 | 79665aa7-f72f-46b2-9a55-ecf2accc88a9 |
| music-studio | 8 | 16 | 896c0f31-c43a-43c3-8cf9-4a4952a569da |

The category catalog declares natural scale and upright hints in src/themes-extra.ts. Regenerate the silhouette masks after changing an asset with uv run --no-project --with pillow python scripts/generate-sprite-masks.py. Every newly generated authored room draws 14–15 genuine categories from the 16-type theme catalog, at 80–100 items total. No purchased boosters are required. Original saved board definitions remain authoritative.

# Curio Cove

**Find treasures. Fill the baskets. Clear a cozy room, at your own pace.** Curio Cove is a colorful, mobile-first hidden-object and sorting puzzle game with endlessly varied illustrated rooms.

**[Play Curio Cove](https://curio.pardev.net/)**

[![CI and Pages](https://github.com/paulrobello/curio-cove/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/paulrobello/curio-cove/actions/workflows/pages.yml)
[![Play online](https://img.shields.io/badge/play-curio.pardev.net-07665d)](https://curio.pardev.net/)
![Platform](https://img.shields.io/badge/platform-iOS%20%7C%20Android%20%7C%20Desktop-blue)
![Built with TypeScript, Vite and Bun](https://img.shields.io/badge/built%20with-TypeScript%20%7C%20Vite%20%7C%20Bun-orange)
![PWA](https://img.shields.io/badge/PWA-offline%20ready-5A0FC8)
[![License MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[![Curio Cove](public/og.webp)](https://curio.pardev.net/)

[How to play](#how-to-play) · [Features](#features) · [Saving progress](#saving-progress) · [Development](#development) · [Documentation](#documentation)

[!["Buy Me A Coffee"](https://www.buymeacoffee.com/assets/img/custom_images/orange_img.png)](https://buymeacoffee.com/probello3)

## Screenshots

<img src="docs/gameplay.webp" width="340" alt="Actual mobile Sunny Classroom with objects on desks, cabinet and floor (Fit view)"> <img src="docs/gameplay-depth.webp" width="340" alt="Sunny Classroom default zoom view with objects integrated into the scene">

## How to play

Tap a visible item to sort it into a matching basket. Each active basket requests four or five items in new rooms and shows up to three actual patterns still in the room. Fill it and a new basket appears. Categories can return in later baskets but never appear simultaneously. A +number in the pattern preview means additional designs also count. Items without an active basket go in the holding tray, which has five slots. When the correct basket opens, matching held items are sorted automatically. Clear the room to earn coins and continue.

- Explore both horizontally and vertically as rooms grow wider and taller. Pinch to zoom, use the zoom controls, or use Fit to view the entire room.
- Start with 80 differently sized objects across a rotating 14–15-category assortment from each world’s 16 genuine object types. Large and small objects scatter and overlap across continuous, irregular floor and furniture outlines, without artificial rows or isolated strips; some targets sit under items meant for later baskets. Park those in the tray and choose which basket to finish first. Later rooms grow to 100 items.
- Every generated room has a verified solution using the original five slots, without spending coins.
- If you get stuck, use free undo or restart the room. Settings includes a separately confirmed New Game action. Optional hints and extra holding slots cost in-game coins, earned by completing rooms.
- No timers, ads, mandatory tutorials, energy bars or cutscenes. Take as long as you like.

## Features

- Deterministic, modular puzzle generation, independently illustrated objects, rotating quota baskets, and more challenging rooms with naturally overlapping collectibles integrated into illustrated room furniture and floor areas, with matching objects spread around the room.
- Eleven modular illustrated worlds with 16 different object categories each and 432 distinctive collectible sprites, including classrooms, antique shops, craft studios, poolside picnics, bakeries, toy workshops, kitchens, flower shops, lost property, holiday workshops and music studios.
- Compact, high-contrast mobile controls that leave room for the search scene, light, dark and automatic appearance, and independent sound/music controls.
- Installable PWA with a first-play installation offer, an install option in Settings, and offline play after the initial load.
- Local-first progress with optional Google social sign-in when cloud saves are configured. No login is required to play.
- Optional Play stats in Settings: device-local lifetime active play time, sessions, items sorted, rooms finished and more. New Game keeps your stats.

## Install the app

The first visit offers an optional home-screen installation. On browsers that support app installation, tap **Install** and confirm the browser prompt. On iPhone or iPad, use Safari’s Share menu, select **Add to Home Screen**, enable **Open as Web App** if shown, then tap **Add**. If you dismiss the offer, you can return to it in **Settings**. Play can continue in the browser without installation.

## Saving progress

Curio Cove saves the current room and exact puzzle state on the device. The first visit offers optional Google sign-in when cloud saves are available. Players can dismiss the offer and sign in from Settings later. Cloud sync uses the shared [PAR Game Saves library](https://github.com/paulrobello/par-game-saves). A signed-in player can sync their own progress between supported devices; when two copies diverge, choose which one to keep. Cloud saves are private to the player's account.

## Development

Requires [Bun](https://bun.sh/) and Git.

```sh
bun install --frozen-lockfile
make dev
make checkall-ci
# Optional comprehensive authored-room release audit (2,002 rooms):
bun scripts/audit-scenes.ts
```

The development server runs on loopback. Production hosting builds the static site for GitHub Pages; configure only the public game-save origin/database in the build environment (see `.env.example`). Never put OAuth secrets or administrative credentials in the client repository.

## Documentation

- [Game design](docs/DESIGN.md)
- [Implementation contract](docs/CONTRACT.md)
- [Bright world asset packs](docs/ASSETS-BRIGHT.md)
- [Coast world asset packs](docs/ASSETS-COAST.md)
- [Bright expansion packs](docs/ASSETS-EXPANSION-BRIGHT.md)
- [Coast expansion packs](docs/ASSETS-EXPANSION-COAST.md)
- [Expanded collectible categories and provenance](docs/ASSETS-EXPANDED-CATEGORIES.md)
- [Bright raised-surface art](docs/ASSETS-DEPTH-BRIGHT.md) and [coastal raised-surface art](docs/ASSETS-DEPTH-COAST.md)
- Full illustrated rooms: [Bright](docs/ASSETS-ROOMS-BRIGHT.md), [Coastal](docs/ASSETS-ROOMS-COAST.md), [Workshop and studio](docs/ASSETS-ROOMS-REVIEW.md)
- [Cloud save design](docs/CLOUD.md)
- [Audio](docs/AUDIO.md)
- [Launch kit](docs/LAUNCH-KIT.md)

## License

MIT. See [LICENSE](LICENSE). Runtime game art and audio are original generated assets; their provenance is documented with the respective asset notes.

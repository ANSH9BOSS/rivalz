# Known Limitations & Changelog

## Known Limitations
1. **Unverified External Spec & Reference Images**: `RIVALZ_WEBSITE_INTEGRATION_EXPORT` and the visual reference screenshots referenced in the brief were not present in the imported workspace. REST/WebSocket endpoint schemas in `rivalzContractConfig.ts` await confirmation against the deployed Rivalz Core server.
2. **RankedSMPX #21–#30 Perks**: Per backend integrity policy, ranks `#21–#30` render `perksAvailable: false` without extrapolating unverified heart/multiplier perks.
3. **Browser Screenshot Suite**: No headless Chromium or Playwright installation existed in the build container, so pixel-level screenshots must be verified in a local desktop/mobile browser against the deployed preview.

## Changelog
- Preserved existing Home, Corrupted SMP, Ranked SMP, Weapons SMP, Official Rules, Kit Rules, Custom Recipes, Apply, top-level navigation identity, and cinematic transition engine.
- Added centralized typed REST client (`rivalzApiClient.ts`), runtime validators (`rivalzValidators.ts`), WebSocket reconciliation client (`rivalzWsClient.ts`), and strict URL/text sanitization (`security.ts`).
- Built `MinecraftSkinEngine` (Steve 4px / Alex 3px UVs, overlay layers, nearest-neighbor skins, pose blending) and `MinecraftBannerTexture`.
- Built **The Rivalz Ascension** (`/leaderboards`) 3D vertical obsidian fortress with 4 authoritative leaderboard categories (`Ranked Players`, `Player ELO`, `Most Playtime`, `Team ELO`) and Quick Profile inspection.
- Built 10-tab **Player Profile** (`/players/:identifier`), **Team Profile** (`/teams/:teamId`), **Head-to-Head Compare** (`/compare`), **Hall of Fame** (`/hall-of-fame`), **Server Status** (`/status`), and **Global Search** (`Cmd/Ctrl+K`).
- Added dynamic SEO metadata (`seo.ts`), `public/robots.txt`, and `public/sitemap.xml`.

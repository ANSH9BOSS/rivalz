# Rivalz SMP — Project Velocity V3 & Rivalz Nexus Verification Walkthrough

## Summary of Implemented Capabilities

- **Rivalz Nexus Competitive Comparison (`/compare`)**: Dual 3D interactive WebGL comparison stage (`DualCompareStage3D`) pairing any two registered players or any two teams (case-insensitive canonical identity check preventing self-comparison), featuring left/right entrance animations, search pickers with locally saved recently selected items, swap/replace/clear controls, comparative metrics, comparative charts, radar comparison, and CORS-safe PNG versus poster export (`sharePosterGenerator`).
- **Cross-App Compare Pairing (`CinematicDirectorContext`)**: Direct `Compare` triggers wired across Player & Team directories (`/players`, `/teams`), Individual Profiles (`/players/:identifier`, `/teams/:teamId`), Hall of Fame (`/hall-of-fame`), and Dominion Leaderboards (`/leaderboards`, standings table, desktop telemetry controls, mobile dock, and `QuickProfileOverlay`).
- **Project Velocity V3 Mobile Reconstruction & Performance**: Safe-area viewport insets (`viewport-fit=cover`, `--safe-top`/`--safe-bottom`), shared Three.js contact-shadow canvas caching (`getSharedContactShadowTexture`), intersection-observed 3D frameloop gating (`DominionStage3D`), Y-vs-X touch axis disambiguation across mobile carousels/stages, responsive 320px+ stat tables (`VirtualizedStatsTable`), unified Profile `Timeline` tab & Career Card PNG export (`PlayerProfilePage`), and `min-h-[44px]` touch hitboxes.
- **Live Activity Center (`/activity`) & Branded 404 (`*`)**: Real-time WebSocket event monitor displaying verified session broadcasts across combat, ELO/ranked shifts, players, teams, and node status without fabricating unbacked historical data, plus an indexed navigation fault screen on unmatched routes.

---

# Security Summary

- **Strict URL & Asset Allowlisting (`src/utils/security.ts`)**: `sanitizeSafeAssetUrl` permits only internal root-relative asset paths (blocking `..` and `\` traversal) and `https:` URLs against explicitly allowlisted Minecraft/Rivalz texture hosts (plus `http:` exclusively for loopback development). `sanitizeSafeExternalUrl` rejects non-`https:` protocols such as `javascript:`, `data:`, and insecure `http:`.
- **Input, Display Text & Identifier Sanitization**: `sanitizeDisplayText`, `stripMinecraftFormatting`, `sanitizeIdentifier`, and `sanitizeCompareMode` strip ASCII control characters, angle brackets, private-use glyphs, and clamp string lengths prior to rendering in DOM or 2D canvas exports. No raw HTML sinks (`dangerouslySetInnerHTML`, `innerHTML`), `eval()`, `window.open()`, or `window.alert()` calls exist in `src/`.
- **Transport TLS & WebSocket Payload Validation (`src/services/rivalzWsClient.ts`, `src/services/rivalzValidators.ts`)**: Remote WebSocket endpoints enforce `wss:` (`ws:` permitted only on localhost/loopback). Every inbound WebSocket message is validated structurally by `validateWsEvent` (rejecting non-records, NaN values, or unknown event types without throwing) and deduplicated by `(type, revision, entityId)` across a bounded seen-key set.
- **Abuse Resilience & Pagination Clamping (`src/services/rivalzApiClient.ts`, `src/utils/security.ts`)**: Pagination queries pass through `clampPagination` (`limit` 1..100, `offset` 0..50,000), `comparePlayers`/`compareTeams` reject self-comparisons before network dispatch, HTTP `429` responses engage client-side cooldown backoff, and production Vite builds disable source maps (`build.sourcemap: false`) while stripping any secret or admin/internal endpoint references (`/api/v1/internal`, `/api/v1/ingest`).
- **Canvas Export Isolation (`src/utils/sharePosterGenerator.ts`)**: Career cards and versus posters sanitize all strings rendered onto HTML5 2D canvases and load skin avatars via CORS-safe image handling with deterministic fallback rendering if a remote image fails CORS constraints.

---

## PoC Verification

| Check | Outcome | Evidence / Notes |
| :--- | :--- | :--- |
| Security & Validator Script (`bun run`) | Passed | Verified `sanitizeSafeAssetUrl`, `sanitizeSafeExternalUrl`, `sanitizeDisplayText`, `clampPagination`, `validateWsEvent` (valid + malformed/NaN/unknown payloads), and `comparePlayers`/`compareTeams` self-comparison rejection. |
| Forbidden Pattern Static Scan (`grep`) | Passed | Zero matches in `src/` for `animate-pulse`, `dangerouslySetInnerHTML`, `eval(`, `.innerHTML`, `window.open(`, `window.alert(`, `/api/v1/internal`, `/api/v1/ingest`. |
| TypeScript & Production Build | Executed | Verified via `npx tsc --noEmit`, `npm run build`, `compile_applet`, and `lint_applet` against production config (`sourcemap: false`). |
| Dev Server HTTP Route Probes | Executed | Verified HTTP responses on port `3000` via `curl -sI` for `/`, `/compare`, `/leaderboards`, `/players`, `/teams`, `/activity`, `/hall-of-fame`, `/status`, `/concepts/ranked`, and unmatched 404 paths. |
| Headless Browser Pixel Inspection | Not Run | Headless Chromium / Playwright is not available in this execution sandbox; interactive visual verification was skipped for that environment constraint. |

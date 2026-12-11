# Antigravity / Rivalz Core Backend Integration Requirements

This document specifies all read-only public API and WebSocket capabilities required on the Antigravity backend (`https://api.rivalzsmp.fun` / `wss://api.rivalzsmp.fun/ws`) to light up the newly integrated Rivalz SMP website modules without sacrificing truth-first guarantees.

---

## 1. Rivalz Social — Read-Only Discord Channel Viewer Synchronization

Target Guild ID: `1579428793762713640`  
Initial Authorized Public Channel ID: `1579454646777417759`  
Canonical Discord URL: `https://discord.com/channels/1579428793762713640/1579454646777417759`

### Security & Access Constraints (Mandatory)
- **Strict Channel Allowlist**: Only return channels explicitly allowlisted by Antigravity configuration for Guild `1579428793762713640`. Never expose private/staff channels, DMs, or unauthorized guild data. Initial allowlist contains `1579454646777417759`.
- **Zero Bot Token Exposure**: All Discord Gateway/REST calls run strictly inside Antigravity backend services. Never expose Discord bot tokens, client secrets, or internal webhooks to the browser.
- **Public Read-Only Contract**: Never implement or expose message creation, deletion, editing, or reaction mutation endpoints on the public web origin.
- **Media URL Signing / Proxying**: Signed Discord CDN URLs (`cdn.discordapp.com` / `media.discordapp.net`) expire quickly; refresh CDN URLs on read or proxy public attachments cleanly under `https://api.rivalzsmp.fun/api/v1/discord/attachments/...`.
- **Immediate Deletion & De-authorization Propagation**: When a Discord message is deleted, edited, or a channel is removed from the public allowlist, immediately delete/invalidate it on the backend cache and broadcast a WebSocket revocation event (`discord_message_deleted`, `discord_message_updated`, `discord_channel_updated`).

### REST Endpoints
1. `GET /api/v1/discord/status`
   - Response:
     ```json
     {
       "available": true,
       "state": "ACTIVE",
       "guildId": "1579428793762713640",
       "authorizedChannelIds": ["1579454646777417759"],
       "lastSyncAtIso": "2026-04-01T12:00:00.000Z",
       "wsConnected": true
     }
     ```
2. `GET /api/v1/discord/channels`
   - Returns `{ "channels": DiscordChannelSummary[] }` containing only authorized public channels for guild `1579428793762713640`.
   - `DiscordChannelSummary` fields: `id`, `guildId`, `name`, `topic`, `categoryName`, `type`, `authorized: true`, `readOnly: true`, `pinnedCount`, `lastMessageAtIso`, `discordUrl`, `description`, `publicLinks: [{ label, url }]`.
3. `GET /api/v1/discord/channels/:channelId`
   - Rejects non-allowlisted channel IDs with `403` or `404`. Returns a single `DiscordChannelSummary`.
4. `GET /api/v1/discord/channels/:channelId/messages?limit=50&before=<messageId>`
   - Cursor-paginated chronological message history (`DiscordMessagePage`: `{ channel, messages, hasMoreBefore, oldestCursor, newestCursor, syncedAtIso }`).
   - Rejects non-allowlisted `channelId` with `403`/`404`.
5. `GET /api/v1/discord/channels/:channelId/pins`
   - Returns `{ messages: DiscordMessage[] }` containing currently pinned messages for `:channelId`.
6. `GET /api/v1/discord/search?q=<query>&channelId=<optional>&limit=30`
   - Searches synced messages exclusively within allowlisted channels (`{ messages: DiscordMessage[] }`).

### WebSocket Real-Time Events (`wss://api.rivalzsmp.fun/ws`)
- `discord_message_created`: `{ type, revision, payload: DiscordMessage }`
- `discord_message_updated`: `{ type, revision, payload: DiscordMessage }`
- `discord_message_deleted`: `{ type, revision, payload: { channelId, messageId } }`
- `discord_channel_updated`: `{ type, revision, payload: DiscordChannelSummary }`
- `discord_pins_updated`: `{ type, revision, payload: { channelId } }`

---

## 2. Rivalz Events — Competitive Tournament & Server Events System

### REST Endpoints
1. `GET /api/v1/events?status=<upcoming|live|completed|cancelled|archived>&limit=40&offset=0`
   - Returns `{ availability, total, items: RivalzEventSummary[], freshnessAt }`.
   - Event `status` values: `upcoming`, `live`, `completed`, `cancelled`, `archived`.
   - Include `startsAtIso`, `endsAtIso`, `timezoneLabel`, `formatLabel`, `locationOrArena`, `prizeSummary`, `participantCount`, `maxParticipants`, `featured`, `bannerImageUrl`, `discordAnnouncementUrl`, `rulesUrl`.
2. `GET /api/v1/events/:eventId`
   - Returns `RivalzEventDetail` including full `description`, `rules: string[]`, `bracketsOrPhases`, `participants`, and `resultsSummary`.

### WebSocket Real-Time Events
- `event_created`: `{ type: "event_created", revision, payload: RivalzEventSummary }`
- `event_updated`: `{ type: "event_updated", revision, payload: RivalzEventSummary }`

---

## 3. Historical Server Performance & Global Activity Feed

1. **Server Telemetry History**: `GET /api/v1/server/history?hours=24`
   - Returns `{ points: [{ timestampIso, online, playersOnline, playersMax, tps, mspt }] }` (1–168h window).
   - Enables the Server Status page to display multi-hour historical TPS, MSPT, and player-count series alongside live WebSocket telemetry.
2. **Global Historical Activity Ledger**: `GET /api/v1/activity?limit=50&offset=0&category=<all|combat|elo|players|teams|server>`
   - Returns `{ items: GlobalActivityItem[], total, freshnessAt }` so `/activity` can hydrate verified recent server events before WebSocket broadcasts arrive.

---

## 4. Enhanced Head-to-Head Comparison Payloads

- `GET /api/v1/comparisons/players?a=<uuid>&b=<uuid>` & `GET /api/v1/comparisons/teams?a=<teamId>&b=<teamId>`
  - Include canonical `recentEncounters` scoped directly to encounters shared between `a` and `b`, plus aligned rating deltas and `400` validation if `a.toLowerCase() === b.toLowerCase()`.

---

## 5. Edge Rate-Limit & Transport Security Headers

- Include numeric `Retry-After` on HTTP `429` responses and expose it via `Access-Control-Expose-Headers`.
- Enforce strict `Access-Control-Allow-Origin` for `https://rivalzsmp.fun` and `https://www.rivalzsmp.fun`.
- Set `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: strict-origin-when-cross-origin`.

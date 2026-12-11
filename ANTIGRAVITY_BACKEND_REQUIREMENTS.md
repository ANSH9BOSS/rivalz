# Antigravity / Rivalz Core Backend Integration Requirements

This document captures optional read-only API and HTTP edge enhancements identified during Rivalz Nexus and Project Velocity V3 integration so backend services stay strictly aligned with public web client capabilities.

## 1. Global Historical Activity Ledger
- **Endpoint**: `GET /api/v1/activity?limit=<1..100>&category=<all|combat|elo|players|teams|server>`
- **Purpose**: Allow `/activity` (`ActivityCenterPage`) to hydrate verified recent global server events on initial page load instead of displaying only live WebSocket events observed after the visitor opens the tab.
- **Expected Envelope**: `{ items: ActivityEventItem[], limit, offset, total, freshnessAt }` aligned with existing `RivalzWsEvent` event schemas.

## 2. Enhanced Head-to-Head Comparison Payloads
- **Endpoints**:
  - `GET /api/v1/comparisons/players?a=<uuid>&b=<uuid>`
  - `GET /api/v1/comparisons/teams?a=<teamId>&b=<teamId>`
- **Requested Enhancements**:
  - Include canonical `recentEncounters` filtered directly to shared H2H encounters between entity `a` and entity `b` (eliminating client pagination truncation on prolific profiles).
  - Include aligned `eloHistory` series (or daily team ELO snapshots) and shared teammate/member match breakdowns for `CompareCharts`.
  - Reject identical identifiers (`a.toLowerCase() === b.toLowerCase()`) with HTTP `400` and structured error details.

## 3. Standard `Retry-After` Header on Rate Limits
- Include a standard numeric/HTTP-date `Retry-After` response header on all `429 Too Many Requests` responses (and expose it in `Access-Control-Expose-Headers` when cross-origin) so `rivalzApiClient` honors exact server cooldown windows.

## 4. Edge Security & Transport Headers
- Enforce strict CORS `Access-Control-Allow-Origin` matching official Rivalz SMP web origins (avoid wildcard `*` if authenticated admin endpoints share the host).
- Configure reverse-proxy headers across public web and API responses:
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - Explicit `Content-Security-Policy` restricting `connect-src` and `img-src` to official Rivalz Core origins and Minecraft skin CDNs (`textures.minecraft.net`, `crafatar.com`, `minotar.net`, `mc-heads.net`).

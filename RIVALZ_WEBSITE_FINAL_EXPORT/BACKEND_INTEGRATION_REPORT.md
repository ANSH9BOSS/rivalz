# Backend Integration & API Compatibility Report

## Status Summary

- **REST Client**: Implemented in `/src/services/rivalzApiClient.ts` with configurable `VITE_RIVALZ_API_BASE_URL`, `AbortController` request cancellation, in-flight deduplication, 15s TTL caching, bounded retry backoff, stale-cache fallback, and strict runtime payload validation (`/src/services/rivalzValidators.ts`).
- **Endpoint Adapter**: Isolated in `/src/services/rivalzContractConfig.ts` (`RIVALZ_API_PATHS`).
- **Authoritative Spec Notice**: The uploaded workspace did not include `RIVALZ_WEBSITE_INTEGRATION_EXPORT` (OpenAPI/AsyncAPI specification). Accordingly, `RIVALZ_CORE_CONFIG.contractVerifiedFromExport` is explicitly set to `false` (`contractPendingVerification: true` in `ApiMeta`), and production builds never substitute fictional data when the live API is unavailable.

## Contract Alignment Steps Before Go-Live

1. Compare `RIVALZ_API_PATHS` in `/src/services/rivalzContractConfig.ts` against the deployed Rivalz Core REST routes (`/v1/public/status`, `/v1/public/config`, `/v1/public/statistics/registry`, `/v1/public/leaderboards/:category`, `/v1/public/players/:identifier`, `/v1/public/encounters/:id`, `/v1/public/teams/:teamId`, `/v1/public/compare/*`, `/v1/public/hall-of-fame`, `/v1/public/search`).
2. Verify CORS headers allow `GET` requests from `https://rivalzsmp.fun`.
3. Confirm skin texture URLs reside on allowlisted hosts (`textures.minecraft.net`, `crafatar.com`, `minotar.net`, `mc-heads.net`, `api.rivalzsmp.fun`, `cdn.rivalzsmp.fun`, or same-origin relative paths).

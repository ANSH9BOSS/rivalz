# Real-Time Synchronization Report

Implemented in `/src/services/rivalzWsClient.ts`:

- **Configurable Endpoint**: Connects to `VITE_RIVALZ_WS_URL` (default `wss://api.rivalzsmp.fun/ws`).
- **Connection Reference Counting**: Automatically connects when active listeners subscribe on `/leaderboards`, `/status`, `/players/:identifier`, or `/teams/:teamId`, and disconnects cleanly when listeners unmount.
- **Bounded Reconnect Backoff**: Reconnects cleanly with exponential backoff capped at 30 seconds (`1s -> 2s -> 4s -> 8s -> 16s -> 30s`).
- **Revision Reconciliation & Gap Handling**: Tracks monotonic `revision` numbers; stale out-of-order frames are discarded, and any detected `revision_gap` immediately invalidates affected REST cache entries and triggers an authoritative REST re-fetch.
- **Supported Event Types**: `hello`, `server_status`, `player_presence`, `ranked_update`, `elo_update`, `team_elo_update`, `team_membership`, `encounter_recorded`, `stats_update`, and `revision_gap`.

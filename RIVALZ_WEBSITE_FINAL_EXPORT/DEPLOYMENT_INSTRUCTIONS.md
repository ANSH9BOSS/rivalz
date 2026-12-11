# RIVALZ LIVE — Deployment Instructions

## Environment Variables

Configure the following public client environment variables before building for production (see `/.env.example`):

- `VITE_RIVALZ_API_BASE_URL` — Public Rivalz Core REST API base URL (default: `https://api.rivalzsmp.fun`)
- `VITE_RIVALZ_WS_URL` — Public Rivalz Core WebSocket URL (default: `wss://api.rivalzsmp.fun/ws`)
- `VITE_ENABLE_DEV_FIXTURES` — Must remain `false` (strictly ignored and tree-shaken out of production bundles via `import.meta.env.DEV`)

Never place private backend secrets, admin tokens, or database credentials in `VITE_*` variables.

## Build & Hosting

```bash
npm install
npm run lint
npm run build
```

Deploy the generated `dist/` directory to your CDN / static host with SPA history fallback configured (`/* -> /index.html`). Ensure `dist/robots.txt` and `dist/sitemap.xml` are served from the root domain.

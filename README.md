# DocSearch v2 Frontend

React + TypeScript frontend for the DocSearch v2 enterprise knowledge workspace. The production bundle includes local IBM Plex fonts and local Apache ECharts assets; it does not load UI libraries or fonts from CDNs.

## Local development

```sh
npm ci
npm run dev
npm test -- --run
npm run typecheck
npm run build
npm run check:offline
npm run preview
# in another terminal, while the preview is running:
npm run check:offline:browser
```

Copy `.env.example` to `.env.local` to choose an API endpoint or turn off the deterministic mock adapter. In mock mode, sign-in uses any email and a password with at least eight characters. The mock adapter does not call the network.

## DGX Spark static image

The multi-stage Dockerfile builds the Vite bundle and serves it from Nginx on port 8080. Set Vite values at image build time:

```sh
docker build \
  --build-arg VITE_API_BASE_URL=http://localhost:8000 \
  --build-arg VITE_USE_MOCK_API=false \
  -t docsearch-frontend:local .
```

`npm run check:offline` scans `dist/` for CDN hosts, external asset URLs, and literal external network API references. `npm run check:offline:browser` opens the production preview in headless Chrome/Edge and records page requests; mock mode must produce zero external requests and mount the app. Mock mode is intended for disconnected demonstration and produces no API requests. Real mode calls the configured Engineer 2 API when users sign in or use workspace features.

## Authentication and API keys

User Bearer tokens are kept in `sessionStorage` behind `src/lib/authStorage.ts`, cleared on logout or a 401, and sent to user-session routes. External API keys are held in memory for the current tab and sent as `X-Api-Key`; the frontend never persists their plaintext. The key supplied to chat must include the `dg_live_` value created for query scope.

## Backend readiness notes

The current inspected Engineer 2 source does not enforce authorization on quota, document upload/delete, or API-key CRUD routes. The UI hides write controls by role for usability, but these checks do not secure the underlying APIs. The quota response also omits plan and query counters, so those values are presented as unavailable until the backend returns them.

The current document listing and deletion routes are tenant-wide, without a project filter or project ID in the list response. The Storage screen labels this scope and confirms the shared impact before deletion. Project-scoped storage requires a backend contract change.

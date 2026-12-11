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

`npm run check:offline` scans `dist/` for CDN hosts, external asset URLs, and literal external network API references. For production browser verification, build the image and run Nginx before calling the browser check (the check also verifies the production security headers and CSP):

```sh
docker build --tag docsearch-frontend:local .
docker run --rm -d --name docsearch-visual-qa -p 8080:8080 \
  -e API_CONNECT_SRC=http://localhost:8000 docsearch-frontend:local
npm run check:offline:browser
docker stop docsearch-visual-qa
```

The headless Chrome/Edge check verifies the offline Mock Mode journeys and records page requests; Mock Mode must produce zero external requests and mount the app. Mock mode is intended for disconnected demonstration and makes no API requests. Real mode calls the configured Engineer 2 API when users sign in or use workspace features.

## Authentication and API keys

User Bearer tokens are kept in `sessionStorage` behind `src/lib/authStorage.ts`, cleared on logout or a 401, and sent to user-session routes. External API keys are held in memory for the current tab and sent as `X-Api-Key`; the frontend never persists their plaintext. The key supplied to chat must include the `dg_live_` value created for query scope.

## Backend integration and production headers

The frontend is aligned with Engineer 2 master `9f6a191`: user Bearer auth protects tenant quota, document list/upload/delete, project, member, settings, chat-log, and API-key routes. The backend remains the authority for role enforcement; client role checks only shape the available UI. Document list and upload support optional `project_id` (Migration 006), while storage totals and document deletion remain tenant-wide because a file can be shared across projects.

The quota widget uses the live `plan_type`, monthly query counters, and GiB storage fields when present. Nginx adds a self-only CSP and security headers. Configure the runtime `API_CONNECT_SRC` container variable to match the backend API origin; it defaults to `http://localhost:8000`. Mock mode uses no network.

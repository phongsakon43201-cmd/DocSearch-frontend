# Live Backend E2E

The live script targets `http://127.0.0.1:8000` by default and requires the Engineer 2 API with PostgreSQL running. From `C:\Users\Tle\Projects\docguru-backend`, start the backend with its documented command:

```powershell
.\.venv\Scripts\python.exe -m uvicorn docguru_backend.api:app --app-dir src --host 127.0.0.1 --port 8000
```

Then from the frontend repository run:

```powershell
npm run test:e2e:live
```

To use another local API origin:

```powershell
$env:DOCSEARCH_LIVE_BASE_URL = 'http://127.0.0.1:8000'
npm run test:e2e:live
```

Each run creates uniquely named synthetic owner and viewer accounts, a tenant, project, test API key, and a Markdown fixture. Engineer 2 exposes no tenant or account deletion route, so those synthetic records remain in the local test database. The script prints only the generated tenant ID and never prints tokens, passwords, or API key values.

The journey covers tenant creation and signup/login/`/me`, an invalid-token 401, project creation, the five live quota fields, project-scoped upload/list, duplicate `SKIP_REEMBED`, query response handling including Thai abstention or the expected GPU `EMBEDDER_UNAVAILABLE` 503, viewer 403 responses for document upload/delete and API-key create/list/revoke/delete, owner delete, and quota refresh. The backend does not expose a logout endpoint; `npm run check:offline:browser` verifies the client logout flow returns to Login and clears `sessionStorage`.

Local backend availability check on 2026-12-11: `http://127.0.0.1:8000/openapi.json` was unreachable, so the live journey was not run in this pass.

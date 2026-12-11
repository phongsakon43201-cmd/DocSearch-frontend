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

## Latest live run (2026-12-11)

Backend was at Engineer 2 commit `9323e0f0b1300f62706faa669d049bd8e13afcb8`; `GET /readyz` returned HTTP 200 with PostgreSQL, Qdrant, and Valkey marked `ok`. `node --check scripts/test-e2e-live.mjs` passed. The final `npm run test:e2e:live` run reported **5 PASS, 0 FAIL, 0 NOT RUN**:

| Journey | Result | Evidence |
| --- | --- | --- |
| 1. Auth lifecycle | **PASS** | Tenant creation, signup, login, `/me`, and invalid-token 401 all returned expected statuses. |
| 2. Projects and quota | **PASS** | Project creation and live plan, monthly query, and GiB storage quota fields passed. |
| 3. Documents | **PASS** | Project-scoped Markdown upload/list, duplicate `SKIP_REEMBED`, owner delete, and quota refresh passed. |
| 4. Chat | **PASS** | The journey uploads its own owner-visible CSV after Journey 3 cleanup. Query returned 2 sources and Markdown + table A2UI blocks; high-threshold Thai abstention returned empty sources and the supported refusal `ไม่พบในเอกสาร`. |
| 5. Viewer RBAC | **PASS** | Viewer document upload/delete and API-key list/create/revoke/delete returned real HTTP 403 responses. |

Diagnosis: the earlier chat failure was in the live test fixture, not Engineer 2. Journey 3 deleted its document before Journey 4, and the original chat fixture had `allowed_roles=employee` while project-scoped Bearer auth replaces request roles with the authenticated tenant role `owner`. Qdrant therefore correctly returned no sources (`top_score: 0`, `abstained: true`). The backend fields matched the client expectations (`answer`, `abstained`, `sources`, `a2ui_blocks`); the backend's documented refusal literal is `ไม่พบในเอกสาร`, while the initial test only accepted `ไม่พบข้อมูลในเอกสาร`.

The test now uploads a fresh `.csv` fixture with `allowed_roles=owner`, asserts citations and a table block, accepts either supported Thai refusal message, and deletes the fixture in `finally`. The normal query returned HTTP 200, `abstained: false`, `top_score: 1`, `threshold: 0.3`, 2 sources, and Markdown + table blocks. The abstention query returned HTTP 200, `answer: "ไม่พบในเอกสาร"`, `abstained: true`, `top_score: 0.5`, `threshold: 0.99`, `sources: []`, and no A2UI blocks. The local deterministic CSV fallback was active because the LLM was unavailable; this did not prevent the journey from verifying citations and A2UI.

Runs create synthetic tenants, users, projects, and API keys. The backend exposes no tenant/account cleanup routes, so those records may remain; uploaded documents are deleted by the test. No token, password, or API-key plaintext was recorded here.

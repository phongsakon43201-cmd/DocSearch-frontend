Status: ready-for-agent
Triage label: ready-for-agent

# DocSearch v2 Production Frontend

## Problem Statement

DocSearch v2 needs a production-ready Engineer 3 frontend that connects the Enterprise AI Knowledge and A2UI experience to the implemented Engineer 2 FastAPI service. The provided HTML prototype is useful for its three-column workspace, interaction flow, and six project settings tabs, but it contains prototype assumptions that conflict with the API contract and cannot be shipped as an offline-capable production application.

The frontend must support local authentication, tenant and project workspaces, chat and references, document storage, quota visibility, member management, API keys, chat-log export, and project prompt/retrieval settings. It must work from an air-gapped static bundle without third-party network calls, and it must validate untrusted A2UI payloads before rendering them.

## Solution

Build a strict TypeScript React application with Vite, Tailwind CSS, Zod, Apache ECharts, lucide-react, and locally bundled IBM Plex Sans Thai and IBM Plex Mono. Provide an authentication screen, a responsive three-column workspace, chat and A2UI rendering, a reference panel, enterprise quota display, and all six project settings tabs. Package the production build with a multi-stage Dockerfile and Nginx static serving. Make the default mock mode usable without a backend request and provide an explicit build check for external URLs and requests.

## User Stories

1. As an enterprise user, I want to sign up and log in with email and password, so that I can enter my tenant workspace.
2. As a signed-in user, I want my Bearer access token to survive a page reload within the same tab, so that I can continue my session without logging in again.
3. As a user whose session has expired, I want a 401 response to clear the session and return me to Login with an explanation, so that I know why the workspace closed.
4. As a user, I want to log out and clear the tab-scoped session, so that the next person using the tab cannot continue as me.
5. As an enterprise user, I want to see my own projects separately from shared projects, so that I can choose the correct knowledge workspace.
6. As a workspace user, I want a three-column shell with project navigation, chat, and references, so that answers and their sources remain visible together.
7. As an Owner or Admin, I want to create, rename, share, and delete projects, so that I can organize knowledge work.
8. As a workspace user, I want a quota widget without a Point balance, so that I can understand enterprise query and storage usage.
9. As a Cloud tenant user, I want query and storage usage with an Upgrade action, so that I can see plan limits and the next step.
10. As an on-premise tenant user, I want unlimited query usage and no Upgrade action, so that the interface reflects the deployment mode.
11. As a workspace user, I want a paginated list of active documents with file sizes and update dates, so that I can find and manage knowledge sources.
12. As an Owner or Admin, I want to upload supported text, office, spreadsheet, PDF, PST, Markdown, and HTML files up to 20 MB, so that the project can index its supported sources.
13. As a user, I want duplicate content to show the backend's `SKIP_REEMBED` result, so that I understand the file was recognized without being indexed again.
14. As an Owner or Admin, I want deleting a file to refresh the quota and document list, so that released storage appears immediately.
15. As a workspace user, I want to submit a question and stop an in-flight query, so that I can control long-running requests.
16. As a user approaching a query limit, I want quota/rate-limit errors and `Retry-After` guidance to be understandable, so that I know when I can retry.
17. As a workspace user, I want Markdown answers to render safely and structured Table, Card, and ECharts blocks to render only after schema validation, so that backend output is useful without executing injected code.
18. As a user, I want an abstained answer or the prescribed Thai no-document message to show a polite refusal with no A2UI blocks, so that unsupported information is not presented as a chart or table.
19. As a user, I want backend-provided references and scores in the Reference panel, so that I can trace an answer to its source without fabricated pages or scores.
20. As a user, I want answer similarity scores displayed as percentages with tabular numerals, so that scores are easy to compare.
21. As a user viewing a wide spreadsheet table, I want horizontal scrolling, a sticky first column from five columns onward, and a full-screen view, so that merged-cell results remain readable.
22. As a user, I want charts to resize when the sidebar or Reference panel opens or closes, so that visualizations stay legible.
23. As an Owner or Admin, I want to invite members, update assignable roles, and remove members, so that tenant access can be managed.
24. As a tenant member, I want to see role badges for Owner, Admin, Manager, Employee, and Viewer, so that access responsibilities are clear.
25. As a tenant member, I want Owner rows to be read-only in the UI, so that controls reflect the backend's non-assignable Owner role.
26. As a tenant member with a read-only role, I want clear notices in restricted settings, so that I understand which controls require Owner or Admin privileges.
27. As a user, I want to review chat logs, mark or unmark a response as disliked, and delete logs, so that feedback and history can be maintained.
28. As an Owner or Admin, I want to export filtered chat logs as a UTF-8 BOM CSV, so that Thai text opens correctly in spreadsheet software.
29. As an Owner or Admin, I want to create, list, revoke, and delete API keys, so that external clients can be managed.
30. As an API-key administrator, I want the plaintext key shown only at creation and the tutorial to use `X-Api-Key: dg_live_…`, so that the key can be copied once and used with the correct header.
31. As an integration user, I want MCP tools, tool-call, and JSON-RPC support through the API client, so that compatible clients can query the knowledge service.
32. As an Owner or Admin, I want to edit system prompt, answer language, top-k, threshold, and memory settings, so that project retrieval preferences persist.
33. As a project administrator, I want the threshold stored and sent as a decimal from 0.00 to 1.00 and loaded from project settings, so that it matches Engineer 2 `threshold` semantics.
34. As a user without a saved backend threshold, I want the specified 0.30 fallback identified as a `bge-reranker-v2-m3` sigmoid score, so that its meaning is explicit and never confused with a percentage value.
35. As an on-premise administrator, I want the application and fonts to load entirely from the static bundle, so that the frontend works in a disconnected network.
36. As an installer, I want a multi-stage Nginx image and an environment example, so that the same static application can be packaged for DGX Spark.
37. As an engineer, I want repeatable unit tests and a distribution scan for external URLs, so that core safety and offline requirements are verifiable.

## Implementation Decisions

- Use React, strict TypeScript, Vite, Tailwind CSS, Zod, Apache ECharts, and lucide-react. Bundle IBM Plex Sans Thai and IBM Plex Mono locally; do not load assets from CDNs or hosted font services.
- Keep the application in the separate `docsearch-frontend` repository. Use local Markdown under `.scratch/docsearch-v2/` as its issue tracker, with the standard triage vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`).
- Use `VITE_API_BASE_URL` with the documented local default and `VITE_USE_MOCK_API` to select the mock adapter. The example environment enables mock mode. The mock adapter must be deterministic and must not make network requests.
- Keep the session Bearer token in `sessionStorage` behind a single storage module. Use `Authorization: Bearer <access_token>` for auth, tenant membership, projects, members, chat logs, and project settings where the backend contract requires it. Clear the token on logout or any 401. Keep API-key authentication independent and send `X-Api-Key` for external query/MCP calls; never reuse a user token as an API key.
- Match the confirmed FastAPI contracts: Auth at `/v1/auth/signup`, `/v1/auth/login`, and `/v1/auth/me`; documents listing at `/v1/tenants/{tenant_id}/documents` with `limit`/`offset` and `documents`, `storage_used_bytes`, `storage_limit_bytes`; Projects and Members under `/v1/tenants/{tenant_id}`; Chat Logs under `/v1/tenants/{tenant_id}/chat-logs`; settings under `/v1/tenants/{tenant_id}/projects/{project_id}/settings`; and core tenant, quota, document mutation, query, export, API-key, and MCP methods as implemented in Engineer 2.
- The backend's assignable member values are lowercase `admin`, `manager`, `employee`, and `viewer`; `owner` is assigned at tenant creation. Render all five role badges, default invitation to `employee`, send the exact lowercase backend values, and make Owner rows read-only. Owner and Admin see write affordances; other roles see read-only notices. This is only UX; authorization must remain a backend responsibility.
- Provide typed methods for the full contract: tenant create/quota, document list/upload/delete, query with AbortSignal, chat-log export, API-key CRUD, MCP, Signup/Login/Me, Projects CRUD, Members CRUD, Chat Logs GET/dislike/delete, and Project Settings GET/PATCH. The provided API client currently covers the core set only and must be extended. Include `ingest` among API-key scopes where the backend accepts it.
- Validate upload extensions client-side for `.txt`, `.docx`, `.csv`, `.xlsx`, `.pdf`, `.pst`, `.md`, `.html`, and `.htm`; reject files over 20 MiB. Preserve HTTP 200 `SKIP_REEMBED` as a distinct success result. Use backend storage values after mutations rather than calculating authoritative quota locally.
- Load `system_prompt`, `answer_language`, `top_k`, `threshold`, `memory_enabled`, and `memory_turns` from project settings. Keep threshold in decimal scale 0–1. If the threshold is absent, use 0.30 as the documented fallback and label it as a `bge-reranker-v2-m3` sigmoid score. For missing non-threshold settings, defer to backend values rather than inventing values.
- Display backend `confidence_score` when present, otherwise the E2 `top_score`, using `score <= 1 ? score * 100 : score` with `tabular-nums`. Preserve the original field and never manufacture scores, references, citations, page numbers, or other source metadata. E2 `/v1/query` supplies `answer`, `abstained`, `top_score`, `threshold`, `sources`, and optional `a2ui_blocks`; E1 `/ask` supplies `answer_text`, `confidence_score`, `citations`, and `blocks`.
- Normalize A2UI with `a2ui_blocks ?? blocks ?? []`; keep Markdown at `blocks[0]`, followed in backend order by strict Zod `table`, `card`, `echarts`, and `diagram` shapes from Engineer 1's v0.1.0 sample. Every non-Markdown block requires its own `fallback_markdown`. Render diagrams using local SVG only. ECharts must be pure JSON, contain no callbacks or HTML, pass the option allowlist, and resize through `ResizeObserver`.
- Treat `abstained: true`, either exact Thai no-document message, or backend `confidence_score`/`top_score < threshold` as refusal states: display a polite refusal, set `blocks` and citations/references to `[]`, and do not render empty table/chart shells. Render Markdown without raw HTML; wide tables use keyboard-scrollable horizontal overflow, a sticky first column at five or more columns, and a full-screen control.
- Keep all six settings tabs: Member, Storage, Export Data, API Key Setting, Prompt Setting, and Advance Setting. The quota widget has no Point bar. Cloud mode shows query/storage values and Upgrade; on-premise mode shows unlimited queries and omits Upgrade.
- Use responsive, semantic controls and keyboard-accessible tabs/dialogs; support Thai text and IME-safe chat submission. Follow widely available web platform features; bundle CSS/JS/fonts locally.
- Build a multi-stage Docker image that compiles the app and serves only static assets with Nginx. Include an environment example with the requested API URL and mock setting. Provide a script that scans built output for external URL/CDN references and a production mock-mode browser check that reports zero outbound requests.
- Do not implement document authorization, RBAC security, AI prompting, retrieval, answer generation, score derivation, or source generation in the frontend. The backend remains authoritative for those behaviors.

## Testing Decisions

- Tests should exercise caller-visible behavior at the highest practical seam. Prefer pure-function tests for validation and parsing, and exercise API behavior through the typed client with an injected fetch implementation rather than testing private helpers.
- Test `parseA2UIWithFallback` with valid examples for all five block types and with an unsafe ECharts JavaScript callback; the latter must show the block's own safe Markdown fallback.
- Test `validateUploadFile` for every supported extension, including `.md`, `.html`, and `.htm`, plus an upload above 20 MiB.
- Test the UTF-8 Thai Abstention Gate and low-score gate (`confidence_score` or E2 `top_score` below `threshold`); both must suppress all A2UI blocks and citations/references.
- Test API-client contract behavior for bearer versus API-key headers, route/method/body shapes, project setting threshold scale, query AbortSignal, 401 session clearing, rate-limit metadata, and CSV download behavior.
- Test externally observable UI behavior for Login/session expiry, role-based affordances, Cloud/on-prem quota presentation, file upload/delete refresh, Stop, chart/table resizing, safe Markdown, and all six tabs using accessible queries.
- Run `npm run build`, the Vitest suite, the built-output external URL scan, and a production-build browser/network check in mock mode. Report each result separately. No third-party outbound requests should occur when opening the production build in mock mode.
- There is no existing frontend test prior art because the repository currently contains only the supplied A2UI schema and API client source files. Use the behaviors documented in the Engineer 3 manual and the confirmed Engineer 2 implementation as the contract baseline.

## Out of Scope

- Changes to Engineer 2 backend implementation, database migrations, FastAPI authorization, Qdrant filtering, retrieval, rate limiting, or AI generation.
- Creating or changing Engineer 1 prompts, A2UI generation prompts, references, confidence scores, page numbers, or answer content.
- Treating frontend role visibility as an access-control mechanism.
- Publishing/deploying the frontend or pushing commits without owner approval.

## Further Notes

- The current backend source confirms that Signup/Login return a Bearer token and `/v1/auth/me` requires Bearer auth. Project/member/chat-log/settings routes also use Bearer auth. The inspected implementation of quota, document upload/delete, and API-key CRUD currently has no authorization dependency or app-wide auth middleware, although the requested product behavior expects Owner/Admin-gated writes with backend enforcement. This is a production-readiness blocker for those operations; the frontend must not claim that role-based UI checks secure them. Engineer 2 should add and test authorization before production rollout.
- The current quota endpoint returns storage totals, transactions, and file versions, but it does not return `plan_type` or monthly query counters. Until Engineer 2 adds those fields, the UI can display storage usage but must show plan/query status as unavailable rather than guessing Cloud or on-premise mode.
- The current document listing and deletion routes are tenant-wide; the list response has no project ID or project filter. The Storage screen must label this scope clearly and warn before deletion because a file may be used by multiple projects. Project-scoped storage requires a backend contract change.
- The frozen backend commit `c1a6949` returns `top_score` and `sources`; the Engineer 1 sample v0.1.0 returns `confidence_score` and `citations`. The client accepts both while preserving whichever backend fields were actually returned.
- The frozen backend `/chat-logs/export` accepts date, dislike, limit, and offset filters but does not accept `project_id`. Do not send an ignored project filter or present the CSV as project-scoped until Engineer 2 adds it.
- Backend settings are persisted and forwarded as context, but Engineer 2 does not generate answers or implement conversation memory. The frontend may edit and save those settings but must not claim that this API itself changes generated answers or memory behavior.
- The backend supports the streaming UTF-8 BOM CSV response; the client should download it without altering the BOM or Thai content.

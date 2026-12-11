# DocSearch v2 Frontend Code Review

Date: 2026-12-11

## Review scope

- Repository: `C:\Users\Tle\Projects\docsearch-frontend`
- Fixed point: empty Git tree `4b825dc642cb6eb9a060e54bf8d69288fbee4904`; the repository had no earlier commit. Scope includes all first-commit files and final contract-alignment fixes.
- Spec: `.scratch/docsearch-v2/spec.md` and tickets 01–07.
- Integration contract: Engineer 2 `c1a6949957939a45c3163efa8c9298ed55dd44ff` (`src/docguru_backend/api.py`, `docs/contracts/HANDOFF_SUMMARY.md`) and Engineer 1 `a2ui_sample_for_e3.json` v0.1.0.

## Standards

The standards-axis reviewer initially flagged role strings as a possible Primitive Obsession. UI role state, membership type, permission helpers, and role props now use `MemberRole`; the reviewer verified that the finding is resolved. No remaining confirmed Standards findings.

## Spec

The spec-axis reviewer initially found three gaps. All three are resolved:

- E1 `blocks` keeps strict validation and requires each non-Markdown block's own `fallback_markdown`. The adapter only translates the documented E2 `a2ui_blocks` table/ECharts shape into canonical blocks, preserving the strict Zod schema.
- Chat Enter submission checks `nativeEvent.isComposing`, preventing a premature Thai IME submission.
- IBM Plex Sans Thai and IBM Plex Mono are imported from local `@fontsource` packages and emitted as local WOFF/WOFF2 assets in `dist/assets`.

No remaining confirmed frontend Spec findings. CSV export stays tenant-wide because the frozen backend export route has no `project_id`; the UI identifies that scope.

## Integration risk outside the frontend diff

The inspected Engineer 2 c1a6949 API exposes document upload/delete, quota, and API-key CRUD routes without `Authorization` or tenant-membership dependencies. Frontend role gating is UX only and cannot secure these endpoints. Treat production rollout as blocked until Engineer 2 adds and verifies backend authorization for those routes. The frontend does not claim this is fixed.

## Verification evidence

- `npm run test -- --run`: **19 files, 60 tests passed**.
- `npm run typecheck`: passed.
- `npm run build`: passed. Vite emits non-fatal Zod annotation and ECharts chunk-size warnings; the ECharts chunk is 1,134.54 kB (381.49 kB gzip).
- `npm run check:offline`: passed; scanned **52** built assets including local fonts, with no CDN or external asset URLs.
- `npm run check:offline:browser`: passed; app mounted, **0 external requests** (5 page resources).
- `docker build --tag docsearch-frontend:final .`: passed; image build runs the build and offline asset scan.
- Docker Nginx SPA smoke: **HTTP 200**, `DocSearch v2` HTML served on the configured container port 8080.
- `git diff --check`: passed (Git reported only expected LF-to-CRLF working-copy notices).

## Modern Web Guidance

- Mode: **Baseline Widely available**. `overscroll-behavior` uses an `@supports` fallback; no Origin Trial or newly available-only API is required.
- Local production browser network gate passed. Preview Lighthouse/CWV and deployed Preview CSP are **NOT RUN** because this repository has no configured Preview deployment.

## Result

- Standards: **0 remaining findings**.
- Spec: **0 remaining frontend findings**.
- External integration: **1 production authorization blocker** in the inspected Engineer 2 backend, described above.
- One local commit is authorized; no push, merge, or deployment is authorized or performed.

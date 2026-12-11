# 07: Package and verify the DGX Spark offline frontend

**What to build:** An installer can build and serve the completed frontend as an Nginx static bundle on DGX Spark, and an engineer can verify that the default production mock build works without external network requests.

**Blocked by:** 01–06: All preceding user-facing slices.

**Status:** ready-for-human

- [x] Add a multi-stage Docker build that compiles the frontend and serves the static bundle with Nginx.
- [x] Confirm the production bundle includes all fonts, icons, styling, React code, and ECharts assets locally.
- [x] Scan `dist/` for external URL references and forbidden CDN/font hosts; report findings and exit non-zero if any are found.
- [x] Open the production build in mock mode and verify external network request count is zero.
- [x] Run the complete Vitest suite and production build; report results separately and confirm the six settings tabs and required workspace flows remain reachable.
- [x] Complete the two-axis standards/spec code review and record any finding that prevents production readiness, including the outstanding backend authorization gap for quota, document mutation, and API-key CRUD.

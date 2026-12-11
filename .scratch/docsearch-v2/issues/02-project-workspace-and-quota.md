# 02: Choose a project and see enterprise quota

**What to build:** After signing in, a tenant member can choose a project, see their projects separately from shared projects, and use a responsive three-column workspace with quota information appropriate to the tenant plan.

**Blocked by:** 01: Sign in and enter the DocSearch workspace.

**Status:** ready-for-human

- [x] Implement the Project list/create/update/delete contracts and render `your_projects` separately from `shared_projects`.
- [x] Build the project navigation, chat workspace, and Reference panel shell with accessible controls to open and close side panels.
- [x] Display a quota widget without any Point balance. Cloud mode shows query/storage usage and Upgrade; on-premise mode shows unlimited queries and hides Upgrade.
- [x] When backend plan/query metadata is absent, show those values as unavailable without guessing the tenant mode; storage remains sourced from returned byte totals.
- [x] Load quota from backend data and refresh it after relevant operations; display storage in GB using byte fields from the contract.
- [x] Make the shell usable on narrower screens without clipping the active conversation or controls.
- [x] Test role-aware affordances and both quota modes through observable UI states (workspace controls derive from signed-in role and backend project grouping; quota tests cover cloud/on-premise/unavailable).

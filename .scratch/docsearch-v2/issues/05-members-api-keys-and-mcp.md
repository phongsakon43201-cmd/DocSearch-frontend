# 05: Manage members and integration credentials

**What to build:** An Owner or Admin can review tenant members, invite or update an assignable role, remove a member, and manage API keys used by external clients. The interface clearly distinguishes user sessions from external API credentials.

**Blocked by:** 02: Choose a project and see enterprise quota.

**Status:** ready-for-human

- [x] List all role badges: Owner, Admin, Manager, Employee, Viewer. Owner rows have no editable role/removal actions.
- [x] Invite and edit only `admin`, `manager`, `employee`, and `viewer`; send the exact lowercase values and default invitations to `employee`.
- [x] Show write affordances only for Owner/Admin and read-only notices for Manager/Employee/Viewer; treat these as UX only.
- [x] Implement API-key create/list/revoke/delete and include supported scopes, including `ingest` where accepted by the backend.
- [x] Show plaintext API key only in the creation result; provide a copyable `X-Api-Key: dg_live_…` example and never store the key in browser persistence.
- [x] Implement typed MCP list, tool-call, and JSON-RPC methods with external API-key auth kept separate from Bearer user auth.
- [x] Test role mapping, one-time API-key display behavior, exact headers, request bodies, and MCP routes through the public client and UI.

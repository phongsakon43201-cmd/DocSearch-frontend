# 03: Manage project documents and storage

**What to build:** An Owner or Admin can review tenant-wide documents, upload supported knowledge files to the active project, understand duplicate-file results, delete a tenant document with a clear warning that it may be used in several projects, and see the backend storage quota refresh immediately. Project-scoped listing requires a backend route/response change.

**Blocked by:** 02: Choose a project and see enterprise quota.

**Status:** ready-for-human

- [x] Label the list as tenant-wide; paginate and show filename, size, version, access roles, and last update from the backend response.
- [x] Validate `.txt`, `.docx`, `.csv`, `.xlsx`, `.pdf`, `.pst`, `.md`, `.html`, and `.htm` client-side; reject files larger than 20 MiB.
- [x] Upload with the tenant/project identifiers expected by the backend and show `SKIP_REEMBED` as a successful duplicate result.
- [x] Confirm tenant-wide document deletion with a multi-project use warning, then refresh the list and quota from backend responses.
- [x] Provide drag-and-drop and Browse interactions with keyboard-accessible validation feedback; show read-only notices for non-writers.
- [x] Test all allowed extensions and the size limit through `validateUploadFile` and verify upload/delete client contracts and deletion confirmation/refresh in the UI.

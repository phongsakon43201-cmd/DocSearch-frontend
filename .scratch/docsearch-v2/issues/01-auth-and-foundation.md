# 01: Sign in and enter the DocSearch workspace

**What to build:** A user can open the local application, sign up or log in, keep the Bearer session for the current tab, and enter a usable workspace shell. In mock mode this path works without any network request.

**Blocked by:** None (can start immediately).

**Status:** ready-for-human

- [x] Set up React, strict TypeScript, Vite, Tailwind CSS, Zod, ECharts, lucide-react, Vitest, and locally bundled IBM Plex Sans Thai and IBM Plex Mono.
- [x] Provide Signup, Login, and Me flows using the confirmed `/v1/auth/*` contract and a thin `sessionStorage` auth module.
- [x] Clear session on Logout or any 401, then return to Login with a clear session-expired notice.
- [x] Keep Bearer auth separate from `X-Api-Key` and add a switchable deterministic mock adapter controlled by `VITE_USE_MOCK_API`.
- [x] Include `.env.example` with the requested API base URL and mock enabled; include accessible form states and safe Markdown rendering setup.
- [x] Test login/session behavior through the auth and API-client public interfaces; confirm mock startup makes zero requests.

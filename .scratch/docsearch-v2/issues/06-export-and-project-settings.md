# 06: Review chat history and save project settings

**What to build:** A tenant member can review chat logs and feedback, while an Owner or Admin can export or delete logs and persist prompt and retrieval settings for a project.

**Blocked by:** 02: Choose a project and see enterprise quota; 05: Manage members and integration credentials.

**Status:** ready-for-human

- [x] Complete the six settings tabs: Member, Storage, Export Data, API Key Setting, Prompt Setting, and Advance Setting, integrating the tabs delivered by earlier tickets.
- [x] List chat logs, toggle dislike, delete all logs or project-specific logs, and export the backend's streaming UTF-8 BOM CSV without damaging Thai text.
- [x] Load and patch `system_prompt`, `answer_language`, `top_k`, `threshold`, `memory_enabled`, and `memory_turns` from project settings.
- [x] Keep `threshold` in decimal scale 0–1; use the configured value, or the documented 0.30 `bge-reranker-v2-m3` sigmoid fallback only when absent.
- [x] Show saved/error states and read-only notices by role; do not claim these settings change answer generation or memory behavior in the Engineer 2 service.
- [x] Test chat-log actions, CSV BOM/Thai output, settings persistence, and threshold request values through public behavior.
- [x] Keep CSV export tenant-wide per Engineer 2's frozen route and state that scope in the UI.

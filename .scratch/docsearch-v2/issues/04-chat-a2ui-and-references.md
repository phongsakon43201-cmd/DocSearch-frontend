# 04: Ask questions and render trusted answers

**What to build:** A workspace user can ask a question, stop an in-flight query, inspect backend references, and see either validated A2UI blocks or a safe Markdown answer. Abstentions never display empty charts or tables.

**Blocked by:** 02: Choose a project and see enterprise quota.

**Status:** ready-for-human

- [x] Send the confirmed `/v1/query` payload, project settings, and AbortSignal; expose Stop and handle `QUERY_QUOTA_EXCEEDED`, `RATE_LIMIT_EXCEEDED`, and `Retry-After` feedback.
- [x] Preserve E2 `top_score` and E1 `confidence_score`/citations; render the returned score as a percentage without fabricating metadata.
- [x] Pass all A2UI payloads through `parseA2UIWithFallback`; pass every ECharts option through `sanitizeEChartsOption`; render Markdown without raw HTML.
- [x] Treat `abstained`, either exact Thai no-document phrase, or returned score below threshold as refusal; clear citations/references and force `blocks: []`.
- [x] Normalize E2 `a2ui_blocks` and E1 `/ask` `blocks`; validate ordered markdown/table/card/echarts/diagram blocks and use each block's own Markdown fallback.
- [x] Render TableBlock with horizontal scrolling, sticky first column at five or more columns, and a full-screen view; resize charts with ResizeObserver when panels change.
- [x] Display similarity scores as percentages (`score <= 1 ? score * 100 : score`) with tabular numerals.
- [x] Test valid and unsafe A2UI, abstention, safe fallback, query cancellation, rate-limit feedback, wide tables, and chart resizing through public behavior.

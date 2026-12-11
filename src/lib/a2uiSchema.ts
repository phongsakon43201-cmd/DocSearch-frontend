import { z } from "zod";

export const OFFLINE_THAI_FONT_FAMILY = '"IBM Plex Sans Thai", "Noto Sans Thai", Inter, system-ui, sans-serif';
export const ENTERPRISE_ECHARTS_PALETTE = ["#2563EB", "#0D9488", "#D97706", "#7C3AED", "#E11D48", "#475569"] as const;
export const ALLOWED_ECHARTS_OPTION_KEYS = new Set([
  "title", "tooltip", "legend", "grid", "xAxis", "yAxis", "polar", "radiusAxis", "angleAxis", "radar",
  "dataZoom", "visualMap", "dataset", "series", "color", "backgroundColor",
]);

const callbackPattern = /\bfunction\s*\(|=>|\beval\s*\(|new\s+Function\b/i;
const htmlPattern = /<\/?[a-z][^>]*>/i;

function isSafePureJson(value: unknown): boolean {
  if (value === null || typeof value === "boolean" || typeof value === "number") return Number.isFinite(value as number) || typeof value !== "number";
  if (typeof value === "string") return !callbackPattern.test(value) && !htmlPattern.test(value) && !/^\s*javascript:/i.test(value);
  if (Array.isArray(value)) return value.every(isSafePureJson);
  if (typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return false;
  return Object.entries(value as Record<string, unknown>).every(([key, child]) => !/^on[a-z]+$/i.test(key) && key.toLowerCase() !== "html" && isSafePureJson(child));
}

const PureJsonSchema: z.ZodType<unknown> = z.lazy(() => z.union([
  z.string(), z.number().finite(), z.boolean(), z.null(), z.array(PureJsonSchema), z.record(z.string(), PureJsonSchema),
]));

export const MarkdownBlockSchema = z.object({ type: z.literal("markdown"), markdown: z.string() }).strict();
export const TableBlockSchema = z.object({
  type: z.literal("table"),
  columns: z.array(z.string()),
  rows: z.array(z.array(z.union([z.string(), z.number().finite(), z.null()]))),
  fallback_markdown: z.string(),
}).strict();
export const CardBlockSchema = z.object({
  type: z.literal("card"),
  title: z.string(),
  fields: z.array(z.object({ label: z.string(), value: z.string() }).strict()),
  fallback_markdown: z.string(),
}).strict();
export const EChartsBlockSchema = z.object({
  type: z.literal("echarts"),
  option: z.record(z.string(), PureJsonSchema).refine(isSafePureJson, "ECharts options must be safe pure JSON without callbacks or HTML"),
  fallback_markdown: z.string(),
}).strict();
export const DiagramBlockSchema = z.object({
  type: z.literal("diagram"),
  kind: z.literal("flow"),
  nodes: z.array(z.object({ id: z.string().min(1), label: z.string() }).strict()),
  edges: z.array(z.object({ from: z.string().min(1), to: z.string().min(1), label: z.string() }).strict()),
  fallback_markdown: z.string(),
}).strict().refine((block) => {
  const ids = block.nodes.map((node) => node.id);
  return new Set(ids).size === ids.length && block.edges.every((edge) => ids.includes(edge.from) && ids.includes(edge.to));
}, "Flow diagrams require unique node IDs and edges that point to known nodes");

export const A2UIBlockSchema = z.discriminatedUnion("type", [
  MarkdownBlockSchema, TableBlockSchema, CardBlockSchema, EChartsBlockSchema, DiagramBlockSchema,
]);
export const DocSearchA2UIResponseSchema = z.object({ answer_text: z.string(), blocks: z.array(A2UIBlockSchema) }).strict();

export type MarkdownBlock = z.infer<typeof MarkdownBlockSchema>;
export type TableBlock = z.infer<typeof TableBlockSchema>;
export type CardBlock = z.infer<typeof CardBlockSchema>;
export type EChartsBlock = z.infer<typeof EChartsBlockSchema>;
export type DiagramBlock = z.infer<typeof DiagramBlockSchema>;
export type A2UIBlock = z.infer<typeof A2UIBlockSchema>;
export type DocSearchA2UIResponse = z.infer<typeof DocSearchA2UIResponseSchema>;

export const ReferenceItemSchema = z.object({
  doc_id: z.string().optional(), file_path: z.string().optional(), source: z.string().optional(), heading: z.string().optional(),
  page_number: z.number().int().optional(), chunk_text: z.string().optional(), excerpt: z.string().optional(),
  score: z.number().min(0).max(100).optional(), rerank_score: z.number().optional(), pageindex_doc_id: z.string().optional(),
});
export type ReferenceItem = z.infer<typeof ReferenceItemSchema>;

export interface ParsedA2UIResult {
  valid: boolean;
  fallbackUsed: boolean;
  data: DocSearchA2UIResponse;
  errorReason?: string;
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function tableFallbackMarkdown(block: Record<string, unknown>): string | undefined {
  const columns = block.columns;
  const rows = block.rows;
  if (!Array.isArray(columns) || !columns.every((column) => typeof column === "string") || !Array.isArray(rows)) return undefined;
  const cell = (value: unknown) => String(value ?? "").replaceAll("|", "\\|").replace(/[\r\n]+/g, " ");
  const header = `| ${columns.map(cell).join(" | ")} |`;
  const separator = `| ${columns.map(() => "---").join(" | ")} |`;
  const body = rows.map((row) => `| ${columns.map((_, index) => cell(Array.isArray(row) ? row[index] : undefined)).join(" | ")} |`);
  return [header, separator, ...body].join("\n");
}

/** Accepts both E2 `a2ui_blocks` and E1 `/ask` `blocks`, preserving order and replacing invalid blocks with their own safe fallback. */
export function parseA2UIWithFallback(raw: unknown): ParsedA2UIResult {
  const root = recordOf(raw);
  const nested = recordOf(root?.a2ui);
  const answer = typeof root?.answer_text === "string" ? root.answer_text
    : typeof root?.answer === "string" ? root.answer
      : typeof nested?.answer_text === "string" ? nested.answer_text
        : typeof raw === "string" ? raw : "";
  const rawBlocks = root?.a2ui_blocks ?? root?.blocks ?? nested?.blocks;
  const isE2Contract = Array.isArray(root?.a2ui_blocks);
  const sourceBlocks = Array.isArray(rawBlocks) ? rawBlocks.map((candidate) => {
    const block = recordOf(candidate);
    if (!isE2Contract || !block || block.type === "markdown" || typeof block.fallback_markdown === "string") return candidate;

    // E2 v1.0.0-e2-handoff emits table/echarts without the E1 fallback field.
    // Adapt only those documented E2 shapes here; the canonical Zod schema
    // remains strict, and E1 `blocks` without their own fallback are rejected.
    if (block.type === "table") {
      const fallback = tableFallbackMarkdown(block);
      return fallback === undefined ? candidate : { ...block, fallback_markdown: fallback };
    }
    if (block.type === "echarts") {
      return { ...block, fallback_markdown: answer || "This chart is unavailable in the current view." };
    }
    return candidate;
  }) : [];
  const firstMarkdown = sourceBlocks[0] && recordOf(sourceBlocks[0])?.type === "markdown"
    ? MarkdownBlockSchema.safeParse(sourceBlocks[0]) : undefined;
  const markdown: MarkdownBlock = firstMarkdown?.success
    ? firstMarkdown.data
    : { type: "markdown", markdown: answer };
  const blocks: A2UIBlock[] = [markdown];
  const issues: string[] = [];

  for (const [index, candidate] of sourceBlocks.entries()) {
    if (index === 0 && firstMarkdown?.success) continue;
    const parsed = A2UIBlockSchema.safeParse(candidate);
    if (parsed.success && parsed.data.type !== "markdown") {
      blocks.push(parsed.data);
      continue;
    }
    const fallback = recordOf(candidate)?.fallback_markdown;
    if (typeof fallback === "string") blocks.push({ type: "markdown", markdown: fallback });
    issues.push(`blocks[${index}]: ${parsed.success ? "markdown is only valid at index 0" : parsed.error.issues.map((issue) => issue.message).join(", ")}`);
  }

  const result = { answer_text: answer || markdown.markdown, blocks };
  return {
    valid: issues.length === 0 && (firstMarkdown?.success === true || root?.a2ui_blocks !== undefined),
    fallbackUsed: issues.length > 0 || (firstMarkdown !== undefined && !firstMarkdown.success),
    data: result,
    ...(issues.length ? { errorReason: issues.join("; ") } : {}),
  };
}

export function sanitizeEChartsOption(rawOption: Record<string, unknown>): Record<string, unknown> {
  const safeOption: Record<string, unknown> = {
    color: [...ENTERPRISE_ECHARTS_PALETTE],
    textStyle: { fontFamily: OFFLINE_THAI_FONT_FAMILY, color: "#334155" },
  };
  for (const [key, value] of Object.entries(rawOption)) {
    if (ALLOWED_ECHARTS_OPTION_KEYS.has(key) && isSafePureJson(value)) safeOption[key] = value;
  }
  return safeOption;
}

export function isAbstainedAnswer(answerText: string, confidenceScore?: number, threshold?: number): boolean {
  const answer = answerText.trim();
  if (answer === "ไม่พบในเอกสาร" || answer === "ไม่พบข้อมูลในเอกสาร") return true;
  return typeof confidenceScore === "number" && Number.isFinite(confidenceScore)
    && typeof threshold === "number" && Number.isFinite(threshold) && confidenceScore < threshold;
}

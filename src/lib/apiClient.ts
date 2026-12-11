import {
  type DocSearchA2UIResponse,
  type ParsedA2UIResult,
  type ReferenceItem,
  isAbstainedAnswer,
  parseA2UIWithFallback,
} from "./a2uiSchema";
import { createAuthStorage, type AuthStorage } from "./authStorage";

/**
 * DocSearch v2 — Production Frontend API Client (Engineer 3)
 *
 * Matches Engineer 2 FastAPI contract (`endpoints/api.py` & `endpoints/mcp_server.py`,
 * tag `v1.0.0-e2-handoff`):
 * - Auth header: `X-Api-Key: dg_live_...`
 * - Tenants & Quota: POST /v1/tenants, GET /v1/tenants/{tenant_id}/quota
 * - Storage: POST /v1/tenants/{tenant_id}/documents, DELETE /v1/tenants/{tenant_id}/documents/{file_id}
 * - Query: POST /v1/query
 * - Export Data: GET /v1/tenants/{tenant_id}/chat-logs/export (Streaming UTF-8 BOM CSV)
 * - API Keys: POST/GET /v1/tenants/{tenant_id}/api-keys, POST .../revoke, DELETE .../{key_id}
 * - MCP: GET /mcp/tools, POST /mcp/tools/call, POST /mcp
 */

export const SUPPORTED_FILE_EXTENSIONS = [
  "txt",
  "docx",
  "csv",
  "xlsx",
  "pdf",
  "pst",
  "md",
  "html",
  "htm",
] as const;

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB per file

export type PlanType = "cloud" | "on_premise" | "cloud_saas" | "on_prem_dgx";
export type ApiKeyScope = "query" | "ingest" | "admin";
export type MemberRole = "owner" | "admin" | "manager" | "employee" | "viewer";
export type AssignableMemberRole = Exclude<MemberRole, "owner">;

export interface MemberRecord {
  email: string;
  role: MemberRole;
  user_id?: string | null;
  created_at?: string;
}

export interface MemberListResponse { members: MemberRecord[] }

export interface ChatLogRecord {
  chat_id: number;
  user_id: string;
  session_id: string;
  project_id?: string | null;
  question: string;
  answer: string;
  dislike: boolean;
  abstained: boolean;
  top_score?: number | null;
  threshold?: number | null;
  created_at: string;
}

export interface ChatLogListResponse {
  chat_logs: ChatLogRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface ProjectSettings {
  system_prompt: string;
  answer_language: string;
  top_k: number;
  threshold: number;
  memory_enabled: boolean;
  memory_turns: number;
  updated_at?: string;
}

export type ProjectSettingsPatch = Partial<Omit<ProjectSettings, "updated_at">>;

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface AuthUser {
  user_id: string;
  email: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: "bearer";
  user: AuthUser;
}

export interface Membership {
  tenant_id: string;
  role: MemberRole;
}

export interface MeResponse extends AuthUser {
  memberships: Membership[];
}

export interface RateLimitInfo {
  limit?: number;
  remaining?: number;
  resetAfter?: number;
  retryAfter?: number;
  backend?: string;
}

export class DocSearchApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly rateLimit?: RateLimitInfo;

  constructor(status: number, code: string, message?: string, rateLimit?: RateLimitInfo) {
    super(message || code);
    this.name = "DocSearchApiError";
    this.status = status;
    this.code = code;
    this.rateLimit = rateLimit;
  }
}

export function apiErrorMessage(error: unknown): string {
  if (!(error instanceof DocSearchApiError)) return error instanceof Error ? error.message : "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง";
  if (error.status === 401) return "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่";
  if (error.status === 403) return "คุณไม่มีสิทธิ์ดำเนินการนี้ กรุณาติดต่อ Owner หรือ Admin ของพื้นที่ทำงาน";
  if (error.status === 503 && error.code === "EMBEDDER_UNAVAILABLE") return "บริการค้นหาเอกสารยังไม่พร้อมใช้งาน ระบบ GPU embedder อาจออฟไลน์ กรุณาลองอีกครั้งภายหลัง";
  return `คำขอไม่สำเร็จ (${error.status}): ${error.code}`;
}

// ============================================================================
// Request & Response Types (Aligned 1-to-1 with endpoints/api.py)
// ============================================================================

export interface CreateTenantRequest {
  tenant_id: string;
  storage_limit_bytes: number;
  plan_type?: PlanType;
  query_limit_monthly?: number | null;
}

export interface QuotaResponse {
  tenant_id: string;
  plan_type?: PlanType;
  storage_used_bytes: number;
  storage_limit_bytes: number;
  storage_used_gb?: number;
  storage_limit_gb?: number;
  storage_remaining_bytes?: number;
  queries_used_monthly?: number;
  query_limit_monthly?: number | null;
  transactions?: Array<{ amount_bytes: number; kind: string }>;
  versions?: Array<{
    file_id: string;
    version: number;
    filename: string;
    content_hash: string;
    size_bytes: number;
  }>;
  [key: string]: unknown;
}

export type ProjectVisibility = "private" | "shared";

export interface ProjectRecord {
  project_id: string;
  tenant_id: string;
  owner_user_id?: string;
  name: string;
  description?: string;
  visibility: ProjectVisibility;
  created_at?: string;
  updated_at?: string;
}

export interface ProjectListResponse {
  projects: ProjectRecord[];
  your_projects: ProjectRecord[];
  shared_projects: ProjectRecord[];
}

export interface ProjectMutation {
  name: string;
  description?: string;
  visibility?: ProjectVisibility;
}

export interface UploadDocumentResponse {
  action: "CREATED" | "UPDATED" | "SKIP_REEMBED" | string;
  file_id: string;
  version?: number;
  content_hash?: string;
  size_bytes?: number;
  storage_used_bytes?: number;
  [key: string]: unknown;
}

export interface DeleteDocumentResponse {
  deleted?: boolean;
  file_id?: string;
  refunded_bytes?: number;
  storage_used_bytes?: number;
  [key: string]: unknown;
}

export interface DocumentRecord {
  file_id: string;
  project_id?: string | null;
  filename: string;
  size_bytes: number;
  file_version: number;
  content_hash: string;
  allowed_roles: string[];
  updated_at: string;
}

export interface DocumentListResponse {
  documents: DocumentRecord[];
  storage_used_bytes: number;
  storage_limit_bytes: number;
}

export interface ListDocumentsParams {
  limit?: number;
  offset?: number;
  project_id?: string;
}

export interface UploadDocumentOptions {
  project_id?: string;
  allowed_roles?: string[];
}

export interface QueryRequestPayload {
  tenant_id: string;
  question: string;
  user_id?: string | null;
  session_id?: string | null;
  user_roles?: string[];
  file_path_prefix?: string | null;
  limit?: number; // 1..100 (maps to UI `k`)
  project_id?: string;
  system_prompt?: string;
  answer_language?: string;
  threshold?: number;
  memory_enabled?: boolean;
  memory_turns?: number;
}

export interface QueryApiResponse {
  answer?: string;
  answer_text?: string;
  abstained: boolean;
  top_score?: number;
  confidence_score?: number;
  threshold?: number;
  references?: ReferenceItem[];
  sources?: ReferenceItem[];
  a2ui?: DocSearchA2UIResponse;
  blocks?: unknown[];
  parsedA2UI: ParsedA2UIResult;
  rateLimit?: RateLimitInfo;
  raw: Record<string, unknown>;
}

export interface AskRequestPayload {
  question: string;
  groups?: string[];
  top_k?: number;
}

export function normalizeQueryResponse(data: Record<string, unknown>, fallbackThreshold = 0.3, rateLimit?: RateLimitInfo): QueryApiResponse {
  const parsedA2UI = parseA2UIWithFallback(data);
  const answer = typeof data.answer_text === "string" ? data.answer_text
    : typeof data.answer === "string" ? data.answer : parsedA2UI.data.answer_text;
  const topScore = typeof data.top_score === "number" ? data.top_score : undefined;
  const confidenceScore = typeof data.confidence_score === "number" ? data.confidence_score : topScore;
  const threshold = typeof data.threshold === "number" ? data.threshold : fallbackThreshold;
  const abstained = Boolean(data.abstained) || isAbstainedAnswer(answer, confidenceScore, threshold);
  const gatedA2UI = abstained ? { ...parsedA2UI, data: { ...parsedA2UI.data, blocks: [] } } : parsedA2UI;
  const references = Array.isArray(data.references) ? data.references
    : Array.isArray(data.sources) ? data.sources
      : Array.isArray(data.citations) ? data.citations : [];
  return {
    answer,
    answer_text: gatedA2UI.data.answer_text,
    abstained,
    top_score: topScore,
    ...(typeof data.confidence_score === "number" ? { confidence_score: data.confidence_score } : {}),
    threshold,
    references: abstained ? [] : references as ReferenceItem[],
    parsedA2UI: gatedA2UI,
    rateLimit,
    raw: data,
  };
}

export interface ApiKeyRecord {
  key_id: string;
  tenant_id: string;
  api_key?: string; // Returned once on creation (dg_live_...)
  prefix?: string;
  key_prefix?: string;
  scopes: ApiKeyScope[];
  revoked?: boolean;
  created_at?: string;
  [key: string]: unknown;
}

export interface ExportChatLogsParams {
  start_date?: string; // YYYY-MM-DD
  end_date?: string;   // YYYY-MM-DD
  dislike?: boolean;
  limit?: number;      // 1..10000
  offset?: number;
}

export interface McpToolCallRequest {
  name: "search_knowledge_base" | string;
  arguments: {
    tenant_id: string;
    question: string;
    user_id?: string;
    session_id?: string;
    file_path_prefix?: string;
    limit?: number;
  };
}

export interface ClientFileValidationResult {
  valid: boolean;
  errorCode?: "UNSUPPORTED_FILE_TYPE" | "UPLOAD_TOO_LARGE";
  message?: string;
}

// ============================================================================
// Client-Side Pre-Upload Validator (Matches E2 Storage Rules)
// ============================================================================

export function validateUploadFile(file: Pick<File, "name" | "size">): ClientFileValidationResult {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!(SUPPORTED_FILE_EXTENSIONS as readonly string[]).includes(ext)) {
    return {
      valid: false,
      errorCode: "UNSUPPORTED_FILE_TYPE",
      message: `ไม่รองรับนามสกุล .${ext} (รองรับ: ${SUPPORTED_FILE_EXTENSIONS.map((e) => `.${e}`).join(", ")})`,
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      errorCode: "UPLOAD_TOO_LARGE",
      message: `ไฟล์ "${file.name}" มีขนาดเกิน 20 MB`,
    };
  }
  return { valid: true };
}

// ============================================================================
// DocSearchApiClient
// ============================================================================

export interface DocSearchClientConfig {
  baseUrl: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
  authStorage?: AuthStorage;
  onUnauthorized?: () => void;
}

type AuthMode = "apiKey" | "apiKeyAndBearer" | "bearer" | "none";

export class DocSearchApiClient {
  private baseUrl: string;
  private apiKey?: string;
  private fetchImpl: typeof fetch;
  private authStorage: AuthStorage;
  private onUnauthorized?: () => void;

  constructor(config: DocSearchClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.apiKey = config.apiKey;
    this.fetchImpl = config.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.authStorage = config.authStorage ?? createAuthStorage();
    this.onUnauthorized = config.onUnauthorized;
  }

  setApiKey(apiKey: string | undefined): void {
    this.apiKey = apiKey;
  }

  setActiveApiKey(apiKey: string | undefined): void { this.setApiKey(apiKey); }
  hasActiveApiKey(): boolean { return Boolean(this.apiKey); }

  setUnauthorizedHandler(handler: (() => void) | undefined): void {
    this.onUnauthorized = handler;
  }

  private buildHeaders(
    extra?: HeadersInit,
    includeJsonContentType = true,
    authMode: AuthMode = "apiKey",
  ): Headers {
    const headers = new Headers(extra);
    if (includeJsonContentType && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if ((authMode === "apiKey" || authMode === "apiKeyAndBearer") && this.apiKey && !headers.has("X-Api-Key")) {
      headers.set("X-Api-Key", this.apiKey);
    }
    if (authMode === "bearer" || authMode === "apiKeyAndBearer") {
      if (authMode === "bearer") headers.delete("X-Api-Key");
      const token = this.authStorage.getToken();
      if (token) headers.set("Authorization", `Bearer ${token}`);
    }
    if (authMode === "none") {
      headers.delete("X-Api-Key");
      headers.delete("Authorization");
    }
    return headers;
  }

  private extractRateLimit(headers: Headers): RateLimitInfo | undefined {
    const limit = headers.get("X-RateLimit-Limit");
    const remaining = headers.get("X-RateLimit-Remaining");
    const reset = headers.get("X-RateLimit-Reset");
    const retryAfter = headers.get("Retry-After");
    const backend = headers.get("X-RateLimit-Backend") ?? undefined;
    if (!limit && !remaining && !reset && !retryAfter) return undefined;
    return {
      limit: limit ? Number(limit) : undefined,
      remaining: remaining ? Number(remaining) : undefined,
      resetAfter: reset ? Number(reset) : undefined,
      retryAfter: retryAfter ? Number(retryAfter) : undefined,
      backend,
    };
  }

  private async requestJson<T>(
    path: string,
    init: RequestInit = {},
    includeJsonContentType = true,
    authMode: AuthMode = "apiKey",
  ): Promise<{ data: T; status: number; rateLimit?: RateLimitInfo }> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers: this.buildHeaders(init.headers, includeJsonContentType, authMode),
    });

    const rateLimit = this.extractRateLimit(res.headers);

    if (res.status === 204) {
      return { data: undefined as T, status: res.status, rateLimit };
    }

    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }

    if (!res.ok) {
      const errObj = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
      const code = String(errObj.error ?? errObj.detail ?? `HTTP_${res.status}`);
      if (res.status === 401 && this.authStorage.getToken()) {
        this.authStorage.clear();
        this.onUnauthorized?.();
      }
      throw new DocSearchApiError(res.status, code, `DocSearch API error (${res.status}): ${code}`, rateLimit);
    }

    return { data: body as T, status: res.status, rateLimit };
  }

  async signup(payload: AuthCredentials & { tenant_id?: string }): Promise<AuthResponse> {
    const { data } = await this.requestJson<AuthResponse>(
      "/v1/auth/signup",
      { method: "POST", body: JSON.stringify(payload) },
      true,
      "none",
    );
    this.acceptAuthResponse(data);
    return data;
  }

  async login(payload: AuthCredentials): Promise<AuthResponse> {
    const { data } = await this.requestJson<AuthResponse>(
      "/v1/auth/login",
      { method: "POST", body: JSON.stringify(payload) },
      true,
      "none",
    );
    this.acceptAuthResponse(data);
    return data;
  }

  async me(): Promise<MeResponse> {
    const { data } = await this.requestJson<MeResponse>(
      "/v1/auth/me",
      { method: "GET" },
      false,
      "bearer",
    );
    return data;
  }

  logout(): void {
    this.authStorage.clear();
    this.apiKey = undefined;
  }

  private acceptAuthResponse(data: AuthResponse): void {
    if (data.token_type !== "bearer" || !data.access_token) {
      throw new DocSearchApiError(502, "INVALID_AUTH_RESPONSE");
    }
    this.authStorage.setToken(data.access_token);
  }

  // --------------------------------------------------------------------------
  // Tenants & Quota
  // --------------------------------------------------------------------------

  async createTenant(payload: CreateTenantRequest): Promise<QuotaResponse> {
    const { data } = await this.requestJson<QuotaResponse>("/v1/tenants", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return data;
  }

  async getQuota(tenantId: string): Promise<QuotaResponse> {
    const { data } = await this.requestJson<QuotaResponse>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/quota`,
      { method: "GET" },
      false,
      "bearer",
    );
    return data;
  }

  async listProjects(tenantId: string): Promise<ProjectListResponse> {
    const { data } = await this.requestJson<ProjectListResponse>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/projects`,
      { method: "GET" },
      false,
      "bearer",
    );
    return data;
  }

  async createProject(tenantId: string, payload: ProjectMutation): Promise<ProjectRecord> {
    const { data } = await this.requestJson<ProjectRecord>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/projects`,
      { method: "POST", body: JSON.stringify(payload) },
      true,
      "bearer",
    );
    return data;
  }

  async updateProject(tenantId: string, projectId: string, payload: Partial<ProjectMutation>): Promise<ProjectRecord> {
    const { data } = await this.requestJson<ProjectRecord>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/projects/${encodeURIComponent(projectId)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      true,
      "bearer",
    );
    return data;
  }

  async deleteProject(tenantId: string, projectId: string): Promise<void> {
    await this.requestJson<void>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/projects/${encodeURIComponent(projectId)}`,
      { method: "DELETE" },
      false,
      "bearer",
    );
  }

  async listMembers(tenantId: string): Promise<MemberListResponse> {
    const { data } = await this.requestJson<MemberListResponse>(`/v1/tenants/${encodeURIComponent(tenantId)}/members`, { method: "GET" }, false, "bearer");
    return data;
  }

  async inviteMember(tenantId: string, email: string, role: AssignableMemberRole = "employee"): Promise<MemberRecord> {
    const { data } = await this.requestJson<MemberRecord>(`/v1/tenants/${encodeURIComponent(tenantId)}/members`, { method: "POST", body: JSON.stringify({ email, role }) }, true, "bearer");
    return data;
  }

  async updateMemberRole(tenantId: string, email: string, role: AssignableMemberRole): Promise<MemberRecord> {
    const { data } = await this.requestJson<MemberRecord>(`/v1/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(email)}`, { method: "PATCH", body: JSON.stringify({ role }) }, true, "bearer");
    return data;
  }

  async removeMember(tenantId: string, email: string): Promise<void> {
    await this.requestJson<void>(`/v1/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(email)}`, { method: "DELETE" }, false, "bearer");
  }

  async listChatLogs(tenantId: string, params: { limit?: number; offset?: number; project_id?: string } = {}): Promise<ChatLogListResponse> {
    const query = new URLSearchParams();
    if (params.limit !== undefined) query.set("limit", String(params.limit));
    if (params.offset !== undefined) query.set("offset", String(params.offset));
    if (params.project_id) query.set("project_id", params.project_id);
    const suffix = query.size ? `?${query.toString()}` : "";
    const { data } = await this.requestJson<ChatLogListResponse>(`/v1/tenants/${encodeURIComponent(tenantId)}/chat-logs${suffix}`, { method: "GET" }, false, "bearer");
    return data;
  }

  async setChatLogDislike(tenantId: string, chatId: number, dislike?: boolean): Promise<{ chat_id: number; dislike: boolean }> {
    const { data } = await this.requestJson<{ chat_id: number; dislike: boolean }>(`/v1/tenants/${encodeURIComponent(tenantId)}/chat-logs/${encodeURIComponent(chatId)}/dislike`, { method: "PATCH", body: JSON.stringify(dislike === undefined ? {} : { dislike }) }, true, "bearer");
    return data;
  }

  async deleteChatLogs(tenantId: string, projectId?: string): Promise<{ deleted_count: number }> {
    const query = projectId ? `?project_id=${encodeURIComponent(projectId)}` : "";
    const { data } = await this.requestJson<{ deleted_count: number }>(`/v1/tenants/${encodeURIComponent(tenantId)}/chat-logs${query}`, { method: "DELETE" }, false, "bearer");
    return data;
  }

  async getProjectSettings(tenantId: string, projectId: string): Promise<ProjectSettings> {
    const { data } = await this.requestJson<ProjectSettings>(`/v1/tenants/${encodeURIComponent(tenantId)}/projects/${encodeURIComponent(projectId)}/settings`, { method: "GET" }, false, "bearer");
    return data;
  }

  async patchProjectSettings(tenantId: string, projectId: string, values: ProjectSettingsPatch): Promise<ProjectSettings> {
    const { data } = await this.requestJson<ProjectSettings>(`/v1/tenants/${encodeURIComponent(tenantId)}/projects/${encodeURIComponent(projectId)}/settings`, { method: "PATCH", body: JSON.stringify(values) }, true, "bearer");
    return data;
  }

  // --------------------------------------------------------------------------
  // Storage (Upload with SHA-256 skip + Delete with Atomic GB Quota Refund)
  // --------------------------------------------------------------------------

  async uploadDocument(
    tenantId: string,
    fileId: string,
    file: File,
    signal?: AbortSignal,
    options: UploadDocumentOptions = {},
  ): Promise<{ status: number; result: UploadDocumentResponse }> {
    const validation = validateUploadFile(file);
    if (!validation.valid) {
      throw new DocSearchApiError(
        validation.errorCode === "UPLOAD_TOO_LARGE" ? 413 : 415,
        validation.errorCode!,
        validation.message
      );
    }

    const form = new FormData();
    form.append("file_id", fileId);
    form.append("file", file, file.name);
    if (options.project_id) form.append("project_id", options.project_id);
    for (const role of options.allowed_roles ?? ["employee"]) form.append("allowed_roles", role);

    const { data, status } = await this.requestJson<UploadDocumentResponse>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/documents`,
      {
        method: "POST",
        body: form,
        signal,
      },
      false, // Let browser set multipart boundary automatically
      "bearer",
    );

    return { status, result: data };
  }

  async listDocuments(tenantId: string, params: ListDocumentsParams = {}): Promise<DocumentListResponse> {
    const query = new URLSearchParams();
    if (params.limit !== undefined) query.set("limit", String(params.limit));
    if (params.offset !== undefined) query.set("offset", String(params.offset));
    if (params.project_id) query.set("project_id", params.project_id);
    const suffix = query.size ? `?${query.toString()}` : "";
    const { data } = await this.requestJson<DocumentListResponse>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/documents${suffix}`,
      { method: "GET" },
      false,
      "bearer",
    );
    return data;
  }

  async deleteDocument(tenantId: string, fileId: string): Promise<DeleteDocumentResponse> {
    const { data } = await this.requestJson<DeleteDocumentResponse>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/documents/${encodeURIComponent(fileId)}`,
      { method: "DELETE" },
      false,
      "bearer",
    );
    return data;
  }

  // --------------------------------------------------------------------------
  // Chat Query (POST /v1/query — supports AbortSignal for Stop button)
  // --------------------------------------------------------------------------

  async query(payload: QueryRequestPayload, signal?: AbortSignal): Promise<QueryApiResponse> {
    if (payload.threshold !== undefined && (!Number.isFinite(payload.threshold) || payload.threshold < 0 || payload.threshold > 1)) {
      throw new DocSearchApiError(400, "INVALID_THRESHOLD", "Threshold must be between 0.00 and 1.00.");
    }
    const { data, rateLimit } = await this.requestJson<Record<string, unknown>>("/v1/query", {
      method: "POST",
      body: JSON.stringify({
        tenant_id: payload.tenant_id,
        question: payload.question,
        user_id: payload.user_id ?? null,
        session_id: payload.session_id ?? null,
        user_roles: payload.user_roles ?? [],
        file_path_prefix: payload.file_path_prefix ?? null,
        limit: payload.limit ?? 10,
        project_id: payload.project_id,
        system_prompt: payload.system_prompt,
        answer_language: payload.answer_language,
        threshold: payload.threshold,
        memory_enabled: payload.memory_enabled,
        memory_turns: payload.memory_turns,
      }),
      signal,
    }, true, payload.project_id ? "apiKeyAndBearer" : "apiKey");

    return normalizeQueryResponse(data, payload.threshold ?? 0.3, rateLimit);
  }

  /** Engineer 1's standalone `/ask` adapter uses the same strict A2UI normalizer as Engineer 2 `/v1/query`. */
  async ask(payload: AskRequestPayload, signal?: AbortSignal): Promise<QueryApiResponse> {
    const { data, rateLimit } = await this.requestJson<Record<string, unknown>>("/ask", {
      method: "POST",
      body: JSON.stringify({ question: payload.question, groups: payload.groups ?? ["all"], top_k: payload.top_k ?? 5 }),
      signal,
    }, true, "none");
    return normalizeQueryResponse(data, 0.3, rateLimit);
  }

  // --------------------------------------------------------------------------
  // Export Data (Streaming UTF-8 BOM CSV)
  // --------------------------------------------------------------------------

  async exportChatLogsCsv(tenantId: string, params: ExportChatLogsParams = {}): Promise<Blob> {
    const qs = new URLSearchParams();
    if (params.start_date) qs.set("start_date", params.start_date);
    if (params.end_date) qs.set("end_date", params.end_date);
    if (typeof params.dislike === "boolean") qs.set("dislike", String(params.dislike));
    if (typeof params.limit === "number") qs.set("limit", String(params.limit));
    if (typeof params.offset === "number") qs.set("offset", String(params.offset));

    const queryStr = qs.toString();
    const url = `${this.baseUrl}/v1/tenants/${encodeURIComponent(tenantId)}/chat-logs/export${
      queryStr ? `?${queryStr}` : ""
    }`;

    const res = await this.fetchImpl(url, {
      method: "GET",
      headers: this.buildHeaders(undefined, false, "bearer"),
    });

    if (!res.ok) {
      if (res.status === 401 && this.authStorage.getToken()) {
        this.authStorage.clear();
        this.onUnauthorized?.();
      }
      let code = `HTTP_${res.status}`;
      try {
        const err = (await res.json()) as Record<string, unknown>;
        code = String(err.error ?? err.detail ?? code);
      } catch {
        // ignore JSON parse failure on non-JSON error
      }
      throw new DocSearchApiError(res.status, code);
    }

    return await res.blob();
  }

  // --------------------------------------------------------------------------
  // API Key CRUD (dg_live_ keys + Revoke + Delete)
  // --------------------------------------------------------------------------

  async createApiKey(tenantId: string, scopes: ApiKeyScope[] = ["query"]): Promise<ApiKeyRecord> {
    const { data } = await this.requestJson<ApiKeyRecord>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/api-keys`,
      {
        method: "POST",
        body: JSON.stringify({ scopes }),
      },
      true,
      "bearer",
    );
    return data;
  }

  async listApiKeys(tenantId: string): Promise<ApiKeyRecord[]> {
    const { data } = await this.requestJson<ApiKeyRecord[]>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/api-keys`,
      { method: "GET" },
      false,
      "bearer"
    );
    return data;
  }

  async revokeApiKey(tenantId: string, keyId: string): Promise<{ revoked: boolean }> {
    const { data } = await this.requestJson<{ revoked: boolean }>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/api-keys/${encodeURIComponent(keyId)}/revoke`,
      { method: "POST" },
      false,
      "bearer"
    );
    return data;
  }

  async deleteApiKey(tenantId: string, keyId: string): Promise<void> {
    await this.requestJson<void>(
      `/v1/tenants/${encodeURIComponent(tenantId)}/api-keys/${encodeURIComponent(keyId)}`,
      { method: "DELETE" },
      false,
      "bearer"
    );
  }

  // --------------------------------------------------------------------------
  // MCP Server Endpoints (/mcp/tools, /mcp/tools/call, /mcp JSON-RPC 2.0)
  // --------------------------------------------------------------------------

  async listMcpTools(tenantId: string): Promise<{ tools: Record<string, unknown>[] }> {
    const { data } = await this.requestJson<{ tools: Record<string, unknown>[] }>(
      `/mcp/tools?tenant_id=${encodeURIComponent(tenantId)}`,
      { method: "GET" },
      false
    );
    return data;
  }

  async callMcpTool(payload: McpToolCallRequest): Promise<Record<string, unknown>> {
    const { data } = await this.requestJson<Record<string, unknown>>("/mcp/tools/call", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return data;
  }

  async mcpJsonRpc(
    id: string | number,
    method: "tools/list" | "tools/call",
    params: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const { data } = await this.requestJson<Record<string, unknown>>("/mcp", {
      method: "POST",
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    });
    return data;
  }

  // --------------------------------------------------------------------------
  // Health / Scope Verification
  // --------------------------------------------------------------------------

  async ping(): Promise<{ status: string }> {
    const { data } = await this.requestJson<{ status: string }>("/v1/protected/ping", { method: "GET" }, false);
    return data;
  }

  async pingAdmin(): Promise<{ status: string }> {
    const { data } = await this.requestJson<{ status: string }>("/v1/protected/admin", { method: "GET" }, false);
    return data;
  }
}

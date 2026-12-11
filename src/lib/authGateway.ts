import {
  DocSearchApiClient,
  DocSearchApiError,
  type AuthCredentials,
  type AuthResponse,
  type ApiKeyRecord,
  type ApiKeyScope,
  type AssignableMemberRole,
  type ChatLogListResponse,
  type ChatLogRecord,
  type DeleteDocumentResponse,
  type DocumentListResponse,
  type ListDocumentsParams,
  type MeResponse,
  type MemberListResponse,
  type MemberRecord,
  type ProjectListResponse,
  type ProjectMutation,
  type ProjectRecord,
  type ProjectSettings,
  type ProjectSettingsPatch,
  type QueryApiResponse,
  type QueryRequestPayload,
  type QuotaResponse,
  type UploadDocumentOptions,
  type UploadDocumentResponse,
} from "./apiClient";
import { createAuthStorage, type AuthStorage } from "./authStorage";
import { parseA2UIWithFallback } from "./a2uiSchema";

export interface AuthGateway {
  signup(payload: AuthCredentials & { tenant_id?: string }): Promise<AuthResponse>;
  login(payload: AuthCredentials): Promise<AuthResponse>;
  me(): Promise<MeResponse>;
  logout(): void;
  setUnauthorizedHandler(handler: (() => void) | undefined): void;
}

export interface WorkspaceGateway extends AuthGateway {
  getQuota(tenantId: string): Promise<QuotaResponse>;
  listProjects(tenantId: string): Promise<ProjectListResponse>;
  createProject(tenantId: string, payload: ProjectMutation): Promise<ProjectRecord>;
  updateProject(tenantId: string, projectId: string, payload: Partial<ProjectMutation>): Promise<ProjectRecord>;
  deleteProject(tenantId: string, projectId: string): Promise<void>;
  listDocuments(tenantId: string, params?: ListDocumentsParams): Promise<DocumentListResponse>;
  uploadDocument(tenantId: string, fileId: string, file: File, signal?: AbortSignal, options?: UploadDocumentOptions): Promise<{ status: number; result: UploadDocumentResponse }>;
  deleteDocument(tenantId: string, fileId: string): Promise<DeleteDocumentResponse>;
  query(payload: QueryRequestPayload, signal?: AbortSignal): Promise<QueryApiResponse>;
  listMembers(tenantId: string): Promise<MemberListResponse>;
  inviteMember(tenantId: string, email: string, role?: AssignableMemberRole): Promise<MemberRecord>;
  updateMemberRole(tenantId: string, email: string, role: AssignableMemberRole): Promise<MemberRecord>;
  removeMember(tenantId: string, email: string): Promise<void>;
  listChatLogs(tenantId: string, params?: { limit?: number; offset?: number; project_id?: string }): Promise<ChatLogListResponse>;
  setChatLogDislike(tenantId: string, chatId: number, dislike?: boolean): Promise<{ chat_id: number; dislike: boolean }>;
  deleteChatLogs(tenantId: string, projectId?: string): Promise<{ deleted_count: number }>;
  getProjectSettings(tenantId: string, projectId: string): Promise<ProjectSettings>;
  patchProjectSettings(tenantId: string, projectId: string, values: ProjectSettingsPatch): Promise<ProjectSettings>;
  exportChatLogsCsv(tenantId: string, params?: { start_date?: string; end_date?: string; dislike?: boolean; limit?: number; offset?: number }): Promise<Blob>;
  createApiKey(tenantId: string, scopes?: ApiKeyScope[]): Promise<ApiKeyRecord>;
  listApiKeys(tenantId: string): Promise<ApiKeyRecord[]>;
  revokeApiKey(tenantId: string, keyId: string): Promise<{ revoked: boolean }>;
  deleteApiKey(tenantId: string, keyId: string): Promise<void>;
  listMcpTools(tenantId: string): Promise<{ tools: Record<string, unknown>[] }>;
  callMcpTool(payload: { name: string; arguments: { tenant_id: string; question: string; user_id?: string; session_id?: string; file_path_prefix?: string; limit?: number } }): Promise<Record<string, unknown>>;
  setActiveApiKey(apiKey: string | undefined): void;
  hasActiveApiKey(): boolean;
}

export interface AuthRuntime {
  gateway: WorkspaceGateway;
  storage: AuthStorage;
  isMock: boolean;
}

export function createMockQueryResponse(question: string): QueryApiResponse {
  const abstained = /unknown|not found|ไม่พบ/i.test(question);
  if (abstained) {
    const answer = "ไม่พบข้อมูลในเอกสาร";
    const raw = { answer, answer_text: answer, abstained: true, threshold: 0.3, top_score: 0.02, a2ui_blocks: [], sources: [] };
    const parsed = parseA2UIWithFallback(raw);
    return { answer, answer_text: answer, abstained: true, threshold: 0.3, top_score: 0.02, parsedA2UI: { ...parsed, data: { ...parsed.data, blocks: [] } }, raw, references: [] };
  }

  if (!/example|sample|demo|visual|ตัวอย่าง/i.test(question)) {
    const answer = "I found sample guidance in the project documents.";
    const raw = {
      answer, answer_text: answer, abstained: false, threshold: 0.3, top_score: 0.87,
      a2ui_blocks: [{ type: "markdown", markdown: answer }],
      sources: [{ doc_id: "mock-operations-guide", source: "Operations Guide.md", file_path: "Operations Guide.md", page_number: 2, chunk_text: "Mock citation for local interface testing.", score: 0.87 }],
    };
    return { answer, answer_text: answer, abstained: false, threshold: 0.3, top_score: 0.87, parsedA2UI: parseA2UIWithFallback(raw), raw, references: raw.sources };
  }

  const answer = "ตัวอย่างผลลัพธ์จากเอกสารสำหรับตรวจสอบการแสดงผลทั้ง 5 แบบใน Mock Mode";
  const raw = {
    answer, answer_text: answer, abstained: false, threshold: 0.3, top_score: 0.92,
    a2ui_blocks: [
      { type: "markdown", markdown: answer },
      { type: "table", columns: ["ขั้นตอน", "ผู้รับผิดชอบ", "สถานะ"], rows: [["รับคำขอ", "ทีมบริการ", "ครบถ้วน"], ["ตรวจเอกสาร", "เจ้าหน้าที่", "กำลังดำเนินการ"]] },
      { type: "card", title: "คู่มือบริการ", fields: [{ label: "ฉบับ", value: "2026.12" }, { label: "หน่วยงาน", value: "ทีมบริการลูกค้า" }], fallback_markdown: "คู่มือบริการ · ฉบับ 2026.12" },
      { type: "echarts", option: { title: { text: "จำนวนคำขอรายเดือน" }, tooltip: { trigger: "axis" }, xAxis: { type: "category", data: ["ต.ค.", "พ.ย.", "ธ.ค."] }, yAxis: { type: "value" }, series: [{ type: "bar", data: [12, 18, 15] }] }, fallback_markdown: "จำนวนคำขอ: ต.ค. 12, พ.ย. 18, ธ.ค. 15" },
      { type: "diagram", kind: "flow", nodes: [{ id: "request", label: "รับคำขอ" }, { id: "review", label: "ตรวจสอบ" }, { id: "done", label: "แจ้งผล" }], edges: [{ from: "request", to: "review", label: "ส่งต่อ" }, { from: "review", to: "done", label: "ยืนยัน" }], fallback_markdown: "รับคำขอ → ตรวจสอบ → แจ้งผล" },
    ],
    sources: [{ doc_id: "mock-service-guide", source: "คู่มือการให้บริการ.md", file_path: "คู่มือการให้บริการ.md", page_number: 4, chunk_text: "ตัวอย่างแหล่งอ้างอิงสำหรับตรวจ Reference Card แบบออฟไลน์", score: 0.92 }],
  };
  return { answer, answer_text: answer, abstained: false, threshold: 0.3, top_score: 0.92, parsedA2UI: parseA2UIWithFallback(raw), raw, references: raw.sources };
}

class MockAuthGateway implements WorkspaceGateway {
  private readonly storage: AuthStorage;
  private projects: ProjectRecord[] = [
    { project_id: "project-ops", tenant_id: "demo-tenant", owner_user_id: "mock-user", name: "Operations Guide", description: "Internal service workflows", visibility: "private" },
    { project_id: "project-compliance", tenant_id: "demo-tenant", owner_user_id: "shared-user", name: "Compliance Library", description: "Policies shared with the team", visibility: "shared" },
  ];
  private nextProjectNumber = 1;
  private members: MemberRecord[] = [{ email: "owner@docsearch.local", user_id: "mock-user", role: "owner", created_at: "2026-11-20T09:00:00Z" }];
  private chatLogs: ChatLogRecord[] = [];
  private projectSettings = new Map<string, ProjectSettings>();
  private apiKeys: ApiKeyRecord[] = [];
  private nextApiKey = 1;
  private activeApiKey = "dg_live_mock-session";
  private documents: DocumentListResponse = {
    documents: [
      { file_id: "guide-employee-handbook", project_id: "project-ops", filename: "employee-handbook.md", size_bytes: 184320, file_version: 1, content_hash: "mock-hash-1", allowed_roles: ["employee"], updated_at: "2026-11-20T09:00:00Z" },
      { file_id: "guide-support", project_id: "project-compliance", filename: "support-playbook.pdf", size_bytes: 2097152, file_version: 2, content_hash: "mock-hash-2", allowed_roles: ["manager", "employee"], updated_at: "2026-11-18T07:30:00Z" },
    ],
    storage_used_bytes: 2_684_354_560,
    storage_limit_bytes: 53_687_091_200,
  };

  constructor(storage: AuthStorage) {
    this.storage = storage;
  }

  async signup(payload: AuthCredentials & { tenant_id?: string }): Promise<AuthResponse> {
    return this.startMockSession(payload.email);
  }

  async login(payload: AuthCredentials): Promise<AuthResponse> {
    return this.startMockSession(payload.email);
  }

  async me(): Promise<MeResponse> {
    if (!this.storage.getToken()) {
      throw new DocSearchApiError(401, "SESSION_EXPIRED");
    }
    const email = sessionStorage.getItem("docsearch.mock_email") ?? "owner@docsearch.local";
    return {
      user_id: "mock-user",
      email,
      memberships: [{ tenant_id: "demo-tenant", role: "owner" }],
    };
  }

  async getQuota(tenantId: string): Promise<QuotaResponse> {
    return {
      tenant_id: tenantId,
      plan_type: "cloud",
      queries_used_monthly: 125,
      query_limit_monthly: 1_000,
      storage_used_bytes: 2_684_354_560,
      storage_limit_bytes: 53_687_091_200,
      storage_used_gb: 2.5,
      storage_limit_gb: 50,
      transactions: [],
      versions: [],
    };
  }

  async listProjects(tenantId: string): Promise<ProjectListResponse> {
    const projects = this.projects.filter((project) => project.tenant_id === tenantId);
    const yourProjects = projects.filter((project) => project.owner_user_id === "mock-user");
    const sharedProjects = projects.filter((project) => project.owner_user_id !== "mock-user");
    return { projects, your_projects: yourProjects, shared_projects: sharedProjects };
  }

  async createProject(tenantId: string, payload: ProjectMutation): Promise<ProjectRecord> {
    const project: ProjectRecord = {
      project_id: `project-new-${this.nextProjectNumber++}`,
      tenant_id: tenantId,
      owner_user_id: "mock-user",
      name: payload.name,
      description: payload.description ?? "",
      visibility: payload.visibility ?? "private",
    };
    this.projects = [project, ...this.projects];
    return project;
  }

  async updateProject(tenantId: string, projectId: string, payload: Partial<ProjectMutation>): Promise<ProjectRecord> {
    const current = this.projects.find((project) => project.tenant_id === tenantId && project.project_id === projectId);
    if (!current) throw new DocSearchApiError(404, "PROJECT_NOT_FOUND");
    const updated = { ...current, ...payload };
    this.projects = this.projects.map((project) => project.project_id === projectId ? updated : project);
    return updated;
  }

  async deleteProject(tenantId: string, projectId: string): Promise<void> {
    this.projects = this.projects.filter((project) => !(project.tenant_id === tenantId && project.project_id === projectId));
  }

  async listDocuments(_tenantId: string, params: ListDocumentsParams = {}): Promise<DocumentListResponse> {
    const filtered = params.project_id ? this.documents.documents.filter((document) => document.project_id === params.project_id) : this.documents.documents;
    const start = params.offset ?? 0;
    const end = start + (params.limit ?? 50);
    return { ...this.documents, documents: filtered.slice(start, end) };
  }

  async uploadDocument(tenantId: string, fileId: string, file: File, _signal?: AbortSignal, options: UploadDocumentOptions = {}): Promise<{ status: number; result: UploadDocumentResponse }> {
    const previous = this.documents.documents.find((document) => document.file_id === fileId);
    const action = previous ? "SKIP_REEMBED" : "CREATED";
    if (!previous) {
      this.documents = {
        ...this.documents,
        documents: [{ file_id: fileId, project_id: options.project_id, filename: file.name, size_bytes: file.size, file_version: 1, content_hash: "mock-content-hash", allowed_roles: options.allowed_roles ?? ["employee"], updated_at: new Date().toISOString() }, ...this.documents.documents],
        storage_used_bytes: this.documents.storage_used_bytes + file.size,
      };
    }
    return { status: action === "SKIP_REEMBED" ? 200 : 201, result: { action, file_id: fileId, size_bytes: file.size, tenant_id: tenantId } };
  }

  async deleteDocument(_tenantId: string, fileId: string): Promise<DeleteDocumentResponse> {
    const target = this.documents.documents.find((document) => document.file_id === fileId);
    if (!target) return { deleted: false, file_id: fileId };
    this.documents = {
      ...this.documents,
      documents: this.documents.documents.filter((document) => document.file_id !== fileId),
      storage_used_bytes: Math.max(0, this.documents.storage_used_bytes - target.size_bytes),
    };
    return { deleted: true, file_id: fileId, refunded_bytes: target.size_bytes, storage_used_bytes: this.documents.storage_used_bytes };
  }

  async query(payload: QueryRequestPayload, signal?: AbortSignal): Promise<QueryApiResponse> {
    if (signal?.aborted) throw new DOMException("The request was aborted.", "AbortError");
    return createMockQueryResponse(payload.question);
  }

  async listMembers(): Promise<MemberListResponse> { return { members: [...this.members] }; }
  async inviteMember(_tenantId: string, email: string, role: AssignableMemberRole = "employee"): Promise<MemberRecord> {
    const member = { email, role, user_id: null, created_at: new Date().toISOString() };
    this.members = [...this.members.filter((existing) => existing.email !== email), member];
    return member;
  }
  async updateMemberRole(_tenantId: string, email: string, role: AssignableMemberRole): Promise<MemberRecord> {
    const member = this.members.find((item) => item.email === email);
    if (!member || member.role === "owner") throw new DocSearchApiError(404, "MEMBER_NOT_FOUND");
    member.role = role;
    return member;
  }
  async removeMember(_tenantId: string, email: string): Promise<void> { this.members = this.members.filter((item) => item.email !== email || item.role === "owner"); }
  async listChatLogs(_tenantId: string, params: { limit?: number; offset?: number; project_id?: string } = {}): Promise<ChatLogListResponse> {
    const rows = params.project_id ? this.chatLogs.filter((log) => log.project_id === params.project_id) : this.chatLogs;
    const offset = params.offset ?? 0;
    const limit = params.limit ?? 50;
    return { chat_logs: rows.slice(offset, offset + limit), total: rows.length, limit, offset };
  }
  async setChatLogDislike(_tenantId: string, chatId: number, dislike?: boolean): Promise<{ chat_id: number; dislike: boolean }> {
    const log = this.chatLogs.find((item) => item.chat_id === chatId);
    if (!log) throw new DocSearchApiError(404, "CHAT_LOG_NOT_FOUND");
    log.dislike = dislike ?? !log.dislike;
    return { chat_id: chatId, dislike: log.dislike };
  }
  async deleteChatLogs(_tenantId: string, projectId?: string): Promise<{ deleted_count: number }> {
    const before = this.chatLogs.length;
    this.chatLogs = projectId ? this.chatLogs.filter((log) => log.project_id !== projectId) : [];
    return { deleted_count: before - this.chatLogs.length };
  }
  async getProjectSettings(_tenantId: string, projectId: string): Promise<ProjectSettings> {
    return this.projectSettings.get(projectId) ?? { system_prompt: "", answer_language: "Thai", top_k: 10, threshold: 0.3, memory_enabled: false, memory_turns: 3 };
  }
  async patchProjectSettings(_tenantId: string, projectId: string, values: ProjectSettingsPatch): Promise<ProjectSettings> {
    const updated = { ...await this.getProjectSettings(_tenantId, projectId), ...values, updated_at: new Date().toISOString() };
    this.projectSettings.set(projectId, updated);
    return updated;
  }
  async exportChatLogsCsv(): Promise<Blob> { return new Blob(["\uFEFFchat_id,question,answer\r\n"], { type: "text/csv;charset=utf-8" }); }
  async createApiKey(tenantId: string, scopes: ApiKeyScope[] = ["query"]): Promise<ApiKeyRecord> {
    const key = { key_id: `mock-key-${this.nextApiKey++}`, tenant_id: tenantId, prefix: "dg_live_mock", scopes, created_at: new Date().toISOString(), api_key: `dg_live_mock-${this.nextApiKey}` };
    this.apiKeys = [key, ...this.apiKeys];
    return key;
  }
  async listApiKeys(): Promise<ApiKeyRecord[]> { return this.apiKeys.map(({ api_key: _secret, ...metadata }) => metadata); }
  async revokeApiKey(_tenantId: string, keyId: string): Promise<{ revoked: boolean }> { this.apiKeys = this.apiKeys.map((key) => key.key_id === keyId ? { ...key, revoked: true } : key); return { revoked: true }; }
  async deleteApiKey(_tenantId: string, keyId: string): Promise<void> { this.apiKeys = this.apiKeys.filter((key) => key.key_id !== keyId); }
  async listMcpTools(): Promise<{ tools: Record<string, unknown>[] }> { return { tools: [{ name: "search_knowledge_base", description: "Search project documents" }] }; }
  async callMcpTool(): Promise<Record<string, unknown>> { return { content: [{ type: "text", text: "Mock MCP response" }], isError: false }; }
  setActiveApiKey(apiKey: string | undefined): void { this.activeApiKey = apiKey ?? ""; }
  hasActiveApiKey(): boolean { return Boolean(this.activeApiKey); }

  logout(): void {
    this.storage.clear();
    sessionStorage.removeItem("docsearch.mock_email");
    this.activeApiKey = "";
  }

  setUnauthorizedHandler(_handler: (() => void) | undefined): void {
  }

  private startMockSession(email: string): AuthResponse {
    this.activeApiKey = "dg_live_mock-session";
    sessionStorage.setItem("docsearch.mock_email", email);
    const response: AuthResponse = {
      access_token: "docsearch-mock-session",
      token_type: "bearer",
      user: { user_id: "mock-user", email },
    };
    this.storage.setToken(response.access_token);
    return response;
  }
}

export function createAuthRuntime(): AuthRuntime {
  const storage = createAuthStorage();
  const isMock = import.meta.env.VITE_USE_MOCK_API !== "false";
  if (isMock) return { gateway: new MockAuthGateway(storage), storage, isMock };

  const gateway = new DocSearchApiClient({
    baseUrl: import.meta.env.VITE_API_BASE_URL || "http://localhost:8000",
    authStorage: storage,
  });
  return { gateway, storage, isMock };
}

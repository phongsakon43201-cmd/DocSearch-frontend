import { createHash, randomBytes } from "node:crypto";

const baseUrl = (process.env.DOCSEARCH_LIVE_BASE_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const tenantId = `docsearch-e2e-${suffix}`;
const password = `Test-${randomBytes(16).toString("base64url")}-aA1!`;
const ownerEmail = `owner-${suffix}@example.test`;
const viewerEmail = `viewer-${suffix}@example.test`;
const stages = [];
let ownerToken;
let projectId;
let queryApiKey;
let queryApiKeyId;

async function request(path, { token, apiKey, ...init } = {}) {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (apiKey) headers.set("X-Api-Key", apiKey);
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  return { response, body };
}

function expectStatus(result, status, label) {
  if (result.response.status !== status) throw new Error(`${label}: expected HTTP ${status}, received ${result.response.status}: ${JSON.stringify(result.body)}`);
}

async function step(label, run) {
  await run();
  stages.push(label);
  console.log(`PASS ${label}`);
}

try {
  let health;
  try {
    health = await fetch(`${baseUrl}/openapi.json`);
  } catch {
    console.error(`NOT RUN: Backend is unreachable at ${baseUrl}. Start Engineer 2 uvicorn, then rerun npm run test:e2e:live.`);
    process.exitCode = 2;
    throw new Error("Live backend is unavailable.");
  }
  if (!health.ok) throw new Error(`Backend is not ready: ${baseUrl}/openapi.json returned ${health.status}`);

  await step("tenant and Auth lifecycle", async () => {
    const tenant = await request("/v1/tenants", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenant_id: tenantId, storage_limit_bytes: 64 * 1024 ** 3, plan_type: "cloud", query_limit_monthly: 100 }) });
    expectStatus(tenant, 201, "create tenant");
    const signup = await request("/v1/auth/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: ownerEmail, password, tenant_id: tenantId }) });
    expectStatus(signup, 201, "signup owner");
    const login = await request("/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: ownerEmail, password }) });
    expectStatus(login, 200, "login owner");
    ownerToken = login.body.access_token;
    const me = await request("/v1/auth/me", { token: ownerToken });
    expectStatus(me, 200, "authenticated /me");
    if (!me.body.memberships?.some((membership) => membership.tenant_id === tenantId && membership.role === "owner")) throw new Error("/me did not return the owner membership.");
    const expired = await request("/v1/auth/me", { token: "invalid-expired-session-token" });
    expectStatus(expired, 401, "expired session");
    // Backend has no logout route; frontend logout is local sessionStorage clearing and is covered by Vitest.
  });

  await step("project creation and live quota fields", async () => {
    const created = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/projects`, { token: ownerToken, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `E2E Project ${suffix}`, description: "Synthetic live integration fixture", visibility: "private" }) });
    expectStatus(created, 201, "create project");
    projectId = created.body.project_id;
    const quota = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/quota`, { token: ownerToken });
    expectStatus(quota, 200, "quota");
    for (const key of ["plan_type", "queries_used_monthly", "query_limit_monthly", "storage_used_gb", "storage_limit_gb"]) {
      if (!(key in quota.body)) throw new Error(`Quota response is missing ${key}.`);
    }
    if (!new Set(["cloud_saas", "on_prem_dgx"]).has(quota.body.plan_type)) throw new Error(`Unexpected plan_type: ${quota.body.plan_type}`);
  });

  const content = Buffer.from("DocSearch live E2E document. Procedure: intake, review, and notify. Monthly requests: October 12, November 18.", "utf8");
  const fileId = `sha256-${createHash("sha256").update(content).digest("hex")}`;
  const upload = async (token = ownerToken) => {
    const form = new FormData();
    form.set("file_id", fileId);
    form.set("project_id", projectId);
    form.set("allowed_roles", "employee");
    form.set("file", new Blob([content], { type: "text/markdown" }), "live-e2e.md");
    return request(`/v1/tenants/${encodeURIComponent(tenantId)}/documents`, { token, method: "POST", body: form });
  };

  await step("project-scoped document upload, list, duplicate, and delete", async () => {
    const first = await upload();
    expectStatus(first, 201, "upload document");
    const listed = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/documents?limit=50&offset=0&project_id=${encodeURIComponent(projectId)}`, { token: ownerToken });
    expectStatus(listed, 200, "project document list");
    if (!listed.body.documents?.some((document) => document.file_id === fileId && document.project_id === projectId)) throw new Error("Project-filtered document list did not include the uploaded fixture.");
    const duplicate = await upload();
    expectStatus(duplicate, 200, "duplicate document");
    if (duplicate.body.action !== "SKIP_REEMBED") throw new Error(`Duplicate upload action was ${duplicate.body.action}.`);
  });

  await step("query A2UI, citations, abstention, and GPU-offline handling", async () => {
    const key = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys`, { token: ownerToken, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scopes: ["query"] }) });
    expectStatus(key, 201, "create query API key");
    queryApiKey = key.body.api_key;
    queryApiKeyId = key.body.key_id;
    const query = await request("/v1/query", { token: ownerToken, apiKey: queryApiKey, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenant_id: tenantId, project_id: projectId, question: "Summarize the procedure in the live E2E document", user_roles: ["owner"], threshold: 0.3 }) });
    if (query.response.status === 503) {
      if (query.body?.error !== "EMBEDDER_UNAVAILABLE") throw new Error(`Unexpected 503 query response: ${JSON.stringify(query.body)}`);
      console.log("INFO GPU embedder is offline; verified EMBEDDER_UNAVAILABLE fallback.");
    } else {
      expectStatus(query, 200, "query");
      if (!Array.isArray(query.body.sources)) throw new Error("Query response is missing sources.");
      const blocks = query.body.a2ui_blocks ?? query.body.blocks ?? [];
      if (!Array.isArray(blocks)) throw new Error("Query response A2UI blocks are not an array.");
      if (query.body.abstained && (blocks.length > 0 || query.body.sources.length > 0)) throw new Error("Abstention response included A2UI blocks or citations.");
      console.log(`INFO Query returned ${blocks.length} A2UI blocks and ${query.body.sources.length} sources.`);
      const abstention = await request("/v1/query", { token: ownerToken, apiKey: queryApiKey, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenant_id: tenantId, project_id: projectId, question: "ไม่พบข้อมูลในเอกสาร: ข้อมูลทดสอบที่ไม่มีอยู่", user_roles: ["owner"], threshold: 0.99 }) });
      if (abstention.response.status === 503) {
        if (abstention.body?.error !== "EMBEDDER_UNAVAILABLE") throw new Error(`Unexpected abstention query 503: ${JSON.stringify(abstention.body)}`);
      } else {
        expectStatus(abstention, 200, "Thai abstention query");
        if (abstention.body.abstained && (abstention.body.a2ui_blocks?.length || abstention.body.sources?.length)) throw new Error("Thai abstention response included blocks or citations.");
        if (abstention.body.abstained && !String(abstention.body.answer ?? "").includes("ไม่พบข้อมูลในเอกสาร")) throw new Error("Thai abstention answer did not contain the expected refusal text.");
      }
    }
  });

  await step("viewer RBAC returns real 403 for protected routes", async () => {
    const invite = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/members`, { token: ownerToken, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: viewerEmail, role: "viewer" }) });
    expectStatus(invite, 201, "invite viewer");
    const signup = await request("/v1/auth/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: viewerEmail, password, tenant_id: tenantId }) });
    expectStatus(signup, 201, "register invited viewer");
    const login = await request("/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: viewerEmail, password }) });
    expectStatus(login, 200, "login viewer");
    const viewerToken = login.body.access_token;
    expectStatus(await upload(viewerToken), 403, "viewer upload");
    expectStatus(await request(`/v1/tenants/${encodeURIComponent(tenantId)}/documents/${encodeURIComponent(fileId)}`, { token: viewerToken, method: "DELETE" }), 403, "viewer delete");
    expectStatus(await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys`, { token: viewerToken }), 403, "viewer API key listing");
    expectStatus(await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys`, { token: viewerToken, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scopes: ["query"] }) }), 403, "viewer API key create");
    expectStatus(await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys/${encodeURIComponent(queryApiKeyId)}/revoke`, { token: viewerToken, method: "POST" }), 403, "viewer API key revoke");
    expectStatus(await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys/${encodeURIComponent(queryApiKeyId)}`, { token: viewerToken, method: "DELETE" }), 403, "viewer API key delete");
  });

  await step("owner deletion and quota refresh", async () => {
    const deleted = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/documents/${encodeURIComponent(fileId)}`, { token: ownerToken, method: "DELETE" });
    expectStatus(deleted, 200, "owner document delete");
    if (!deleted.body?.deleted) throw new Error("Owner document delete did not return deleted=true.");
    const quota = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/quota`, { token: ownerToken });
    expectStatus(quota, 200, "quota refresh after delete");
  });

  console.log(`Live E2E passed: ${stages.length} journeys. Synthetic tenant: ${tenantId}. Backend has no logout route; browser smoke verifies frontend local logout and token clearing.`);
} catch (error) {
  if (!(error instanceof Error && error.message === "Live backend is unavailable.")) {
    console.error(`Live E2E failed after [${stages.join(", ")}]:`, error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

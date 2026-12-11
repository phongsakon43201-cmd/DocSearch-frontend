import { createHash, randomBytes } from "node:crypto";

const baseUrl = (process.env.DOCSEARCH_LIVE_BASE_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const tenantId = `docsearch-e2e-${suffix}`;
const password = `Test-${randomBytes(16).toString("base64url")}-aA1!`;
const ownerEmail = `owner-${suffix}@example.test`;
const viewerEmail = `viewer-${suffix}@example.test`;
const results = [];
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
  if (result.response.status !== status) {
    throw new Error(`${label}: expected HTTP ${status}, received ${result.response.status}: ${JSON.stringify(result.body)}`);
  }
}

async function step(label, run) {
  try {
    await run();
    results.push({ label, status: "PASS" });
    console.log(`PASS ${label}`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    results.push({ label, status: "FAIL", message });
    console.error(`FAIL ${label}: ${message}`);
    return false;
  }
}

function skip(label, reason) {
  results.push({ label, status: "NOT RUN", reason });
  console.log(`NOT RUN ${label}: ${reason}`);
}

function printSummary() {
  const passed = results.filter((result) => result.status === "PASS").length;
  const failed = results.filter((result) => result.status === "FAIL").length;
  const notRun = results.filter((result) => result.status === "NOT RUN").length;
  console.log(`Live E2E summary: ${passed} PASS, ${failed} FAIL, ${notRun} NOT RUN.`);
  console.log(JSON.stringify(results));
}

let health;
try {
  health = await fetch(`${baseUrl}/openapi.json`);
} catch {
  console.error(`NOT RUN: Backend is unreachable at ${baseUrl}. Start Engineer 2 uvicorn, then rerun npm run test:e2e:live.`);
  process.exitCode = 2;
}

if (!health || !health.ok) {
  if (health) console.error(`NOT RUN: Backend readiness check returned HTTP ${health.status} at ${baseUrl}/openapi.json.`);
} else {
  const authReady = await step("1 Auth lifecycle (tenant/signup/login/me/401)", async () => {
    const tenant = await request("/v1/tenants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenant_id: tenantId, storage_limit_bytes: 64 * 1024 ** 3, plan_type: "cloud", query_limit_monthly: 100 }),
    });
    expectStatus(tenant, 201, "create tenant");
    const signup = await request("/v1/auth/signup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: ownerEmail, password, tenant_id: tenantId }),
    });
    expectStatus(signup, 201, "signup owner");
    const login = await request("/v1/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: ownerEmail, password }),
    });
    expectStatus(login, 200, "login owner");
    ownerToken = login.body.access_token;
    const me = await request("/v1/auth/me", { token: ownerToken });
    expectStatus(me, 200, "authenticated /me");
    if (!me.body.memberships?.some((membership) => membership.tenant_id === tenantId && membership.role === "owner")) {
      throw new Error("/me did not return the owner membership.");
    }
    const expired = await request("/v1/auth/me", { token: "invalid-expired-session-token" });
    expectStatus(expired, 401, "expired session");
    // Backend has no logout route; browser smoke verifies local logout and sessionStorage clearing.
  });

  let projectReady = false;
  if (authReady) {
    projectReady = await step("2 Projects and live quota", async () => {
      const created = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/projects`, {
        token: ownerToken, method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: `E2E Project ${suffix}`, description: "Synthetic live integration fixture", visibility: "private" }),
      });
      expectStatus(created, 201, "create project");
      projectId = created.body.project_id;
      const quota = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/quota`, { token: ownerToken });
      expectStatus(quota, 200, "quota");
      for (const key of ["plan_type", "queries_used_monthly", "query_limit_monthly", "storage_used_gb", "storage_limit_gb"]) {
        if (!(key in quota.body)) throw new Error(`Quota response is missing ${key}.`);
      }
      if (!new Set(["cloud_saas", "on_prem_dgx"]).has(quota.body.plan_type)) throw new Error(`Unexpected plan_type: ${quota.body.plan_type}`);
    });
  } else {
    skip("2 Projects and live quota", "Auth lifecycle failed.");
  }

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

  let documentReady = false;
  if (projectReady) {
    documentReady = await step("3 Documents (project_id/SKIP_REEMBED/delete/quota)", async () => {
      const first = await upload();
      expectStatus(first, 201, "upload document");
      const listed = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/documents?limit=50&offset=0&project_id=${encodeURIComponent(projectId)}`, { token: ownerToken });
      expectStatus(listed, 200, "project document list");
      if (!listed.body.documents?.some((document) => document.file_id === fileId && document.project_id === projectId)) {
        throw new Error("Project-filtered document list did not include the uploaded fixture.");
      }
      const duplicate = await upload();
      expectStatus(duplicate, 200, "duplicate document");
      if (duplicate.body.action !== "SKIP_REEMBED") throw new Error(`Duplicate upload action was ${duplicate.body.action}.`);
      const deleted = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/documents/${encodeURIComponent(fileId)}`, { token: ownerToken, method: "DELETE" });
      expectStatus(deleted, 200, "owner document delete");
      if (!deleted.body?.deleted) throw new Error("Owner document delete did not return deleted=true.");
      const quota = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/quota`, { token: ownerToken });
      expectStatus(quota, 200, "quota refresh after delete");
    });
  } else {
    skip("3 Documents (project_id/SKIP_REEMBED/delete/quota)", "Project creation or quota check failed.");
  }

  if (projectReady) {
    await step("4 Chat (A2UI/citations/abstention/GPU 503)", async () => {
      const key = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys`, {
        token: ownerToken, method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scopes: ["query"] }),
      });
      expectStatus(key, 201, "create query API key");
      queryApiKey = key.body.api_key;
      queryApiKeyId = key.body.key_id;
      const chatContent = Buffer.from("month,requests\nOctober,12\nNovember,18\n", "utf8");
      const chatFileId = `sha256-${createHash("sha256").update(chatContent).digest("hex")}`;
      let chatFixtureUploaded = false;
      try {
        const form = new FormData();
        form.set("file_id", chatFileId);
        form.set("project_id", projectId);
        form.set("allowed_roles", "owner");
        form.set("file", new Blob([chatContent], { type: "text/csv" }), "chat-e2e.csv");
        const uploadResult = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/documents`, {
          token: ownerToken, method: "POST", body: form,
        });
        expectStatus(uploadResult, 201, "upload chat fixture after document cleanup");
        chatFixtureUploaded = true;

        const query = await request("/v1/query", {
          token: ownerToken, apiKey: queryApiKey, method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenant_id: tenantId, project_id: projectId, question: "Summarize monthly requests by month in a table", user_roles: ["owner"], threshold: 0.3 }),
        });
        if (query.response.status === 503) {
          if (query.body?.error !== "EMBEDDER_UNAVAILABLE") throw new Error(`Unexpected 503 query response: ${JSON.stringify(query.body)}`);
          console.log("INFO verified EMBEDDER_UNAVAILABLE fallback.");
          return;
        }
        expectStatus(query, 200, "query");
        if (!Array.isArray(query.body.sources)) throw new Error("Query response is missing sources.");
        const blocks = query.body.a2ui_blocks ?? query.body.blocks ?? [];
        if (!Array.isArray(blocks)) throw new Error("Query response A2UI blocks are not an array.");
        if (query.body.sources.length === 0) throw new Error("Chat fixture was not returned as a citation.");
        if (!blocks.some((block) => block?.type === "table")) throw new Error("CSV query did not return an A2UI table block.");
        if (query.body.abstained && (blocks.length > 0 || query.body.sources.length > 0)) throw new Error("Abstention response included A2UI blocks or citations.");
        console.log(`INFO Query returned ${blocks.length} A2UI blocks and ${query.body.sources.length} sources.`);
        const abstention = await request("/v1/query", {
          token: ownerToken, apiKey: queryApiKey, method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenant_id: tenantId, project_id: projectId, question: "ข้อมูลทดสอบที่ไม่มีอยู่ในเอกสาร", user_roles: ["owner"], threshold: 0.99 }),
        });
        if (abstention.response.status === 503) {
          if (abstention.body?.error !== "EMBEDDER_UNAVAILABLE") throw new Error(`Unexpected abstention query 503: ${JSON.stringify(abstention.body)}`);
        } else {
          expectStatus(abstention, 200, "Thai abstention query");
          if (abstention.body.abstained && (abstention.body.a2ui_blocks?.length || abstention.body.sources?.length)) throw new Error("Thai abstention response included blocks or citations.");
          const refusalAnswers = ["ไม่พบในเอกสาร", "ไม่พบข้อมูลในเอกสาร"];
          if (abstention.body.abstained && !refusalAnswers.includes(String(abstention.body.answer ?? ""))) {
            throw new Error(`Thai abstention answer did not match a supported refusal message: ${JSON.stringify(abstention.body.answer)}`);
          }
        }
      } finally {
        if (chatFixtureUploaded) {
          const cleanup = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/documents/${encodeURIComponent(chatFileId)}`, {
            token: ownerToken, method: "DELETE",
          });
          expectStatus(cleanup, 200, "delete chat fixture");
        }
      }
    });
  } else {
    skip("4 Chat (A2UI/citations/abstention/GPU 503)", "Project creation or quota check failed.");
  }

  if (authReady) {
    await step("5 RBAC (viewer document/API-key writes return 403)", async () => {
      if (!queryApiKeyId) {
        const key = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys`, {
          token: ownerToken, method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scopes: ["query"] }),
        });
        expectStatus(key, 201, "create RBAC fixture API key");
        queryApiKeyId = key.body.key_id;
      }
      const invite = await request(`/v1/tenants/${encodeURIComponent(tenantId)}/members`, {
        token: ownerToken, method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: viewerEmail, role: "viewer" }),
      });
      expectStatus(invite, 201, "invite viewer");
      const signup = await request("/v1/auth/signup", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: viewerEmail, password, tenant_id: tenantId }),
      });
      expectStatus(signup, 201, "register invited viewer");
      const login = await request("/v1/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: viewerEmail, password }),
      });
      expectStatus(login, 200, "login viewer");
      const viewerToken = login.body.access_token;
      expectStatus(await upload(viewerToken), 403, "viewer upload");
      expectStatus(await request(`/v1/tenants/${encodeURIComponent(tenantId)}/documents/${encodeURIComponent(fileId)}`, { token: viewerToken, method: "DELETE" }), 403, "viewer delete");
      expectStatus(await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys`, { token: viewerToken }), 403, "viewer API key listing");
      expectStatus(await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys`, {
        token: viewerToken, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scopes: ["query"] }),
      }), 403, "viewer API key create");
      expectStatus(await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys/${encodeURIComponent(queryApiKeyId)}/revoke`, { token: viewerToken, method: "POST" }), 403, "viewer API key revoke");
      expectStatus(await request(`/v1/tenants/${encodeURIComponent(tenantId)}/api-keys/${encodeURIComponent(queryApiKeyId)}`, { token: viewerToken, method: "DELETE" }), 403, "viewer API key delete");
    });
  } else {
    skip("5 RBAC (viewer document/API-key writes return 403)", "Auth lifecycle failed.");
  }
}

printSummary();
if (results.some((result) => result.status === "FAIL")) process.exitCode = 1;

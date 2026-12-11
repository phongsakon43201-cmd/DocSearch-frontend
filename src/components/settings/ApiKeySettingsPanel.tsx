import { useCallback, useEffect, useState } from "react";
import { Check, Copy, KeyRound, Plus, Shield, Trash2 } from "lucide-react";
import type { ApiKeyRecord, ApiKeyScope, MemberRole } from "../../lib/apiClient";
import type { WorkspaceGateway } from "../../lib/authGateway";
import { canManageTenantSettings } from "../../lib/permissions";

const scopes: ApiKeyScope[] = ["query", "ingest", "admin"];

export function ApiKeySettingsPanel({ gateway, tenantId, role }: { gateway: WorkspaceGateway; tenantId: string; role: MemberRole }) {
  const canManage = canManageTenantSettings(role);
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [selectedScopes, setSelectedScopes] = useState<ApiKeyScope[]>(["query"]);
  const [newSecret, setNewSecret] = useState("");
  const [activeKeyInput, setActiveKeyInput] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [tools, setTools] = useState<Record<string, unknown>[]>([]);
  const refresh = useCallback(async () => {
    try { setKeys(await gateway.listApiKeys(tenantId)); } catch (cause) { setError(cause instanceof Error ? cause.message : "API keys could not be loaded."); }
  }, [gateway, tenantId]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { void gateway.listMcpTools(tenantId).then((result) => setTools(result.tools)).catch(() => setTools([])); }, [gateway, tenantId]);

  function toggleScope(scope: ApiKeyScope) {
    setSelectedScopes((current) => current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]);
  }
  async function createKey() {
    setBusy(true); setError("");
    try { const created = await gateway.createApiKey(tenantId, selectedScopes); setNewSecret(created.api_key ?? ""); if (created.api_key) gateway.setActiveApiKey(created.api_key); setNotice("Copy this key now. It is active for chat in this tab and is not saved across tabs or reloads."); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "API key could not be created."); }
    finally { setBusy(false); }
  }
  async function copyKey() {
    if (!newSecret) return;
    await navigator.clipboard.writeText(newSecret);
    setCopied(true);
  }
  async function revoke(key: ApiKeyRecord) {
    setBusy(true); setError("");
    try { await gateway.revokeApiKey(tenantId, key.key_id); setNotice("API key revoked."); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "API key could not be revoked."); }
    finally { setBusy(false); }
  }
  async function remove(key: ApiKeyRecord) {
    setBusy(true); setError("");
    try { await gateway.deleteApiKey(tenantId, key.key_id); setNotice("API key deleted."); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "API key could not be deleted."); }
    finally { setBusy(false); }
  }

  return <section className="settings-panel" aria-labelledby="api-key-title">
    <header className="settings-panel-header"><div><p className="settings-eyebrow">External integrations</p><h2 id="api-key-title">API Key Setting</h2><p>Manage external API and MCP credentials. Keys are sent using the X-Api-Key header.</p></div><span className="settings-icon"><KeyRound size={17} /></span></header>
    <div className="active-query-key"><label className="settings-field grow"><span>Active query key for this tab</span><input autoComplete="off" onChange={(event) => setActiveKeyInput(event.target.value)} placeholder="dg_live_…" type="password" value={activeKeyInput} /></label><button className="secondary-button" disabled={!activeKeyInput.trim()} onClick={() => { gateway.setActiveApiKey(activeKeyInput.trim()); setActiveKeyInput(""); setNotice("API key is active for this tab. It is held in memory only."); }} type="button">Use key</button><span className={gateway.hasActiveApiKey() ? "active-key-status is-ready" : "active-key-status"}>{gateway.hasActiveApiKey() ? "Ready for chat" : "Key required for chat"}</span></div>
    {!canManage ? <div className="readonly-notice"><Shield size={16} />Your {role} role can view API key metadata. Only Owners and Admins can create or revoke keys.</div> : <div className="api-key-create">
      <div className="scope-options"><span>Scopes</span>{scopes.map((scope) => <label key={scope}><input checked={selectedScopes.includes(scope)} onChange={() => toggleScope(scope)} type="checkbox" />{scope}</label>)}</div>
      <button className="primary-button" disabled={busy || selectedScopes.length === 0} onClick={() => void createKey()} type="button"><Plus size={14} />Create API key</button>
    </div>}
    {newSecret ? <div className="new-api-key" role="status"><div><strong>Copy this key now</strong><code>{newSecret}</code></div><div className="flex gap-2"><button className="secondary-button" onClick={() => void copyKey()} type="button">{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copied" : "Copy key"}</button><button className="secondary-button" onClick={() => setNewSecret("")} type="button">Hide</button></div></div> : null}
    {error ? <p className="settings-alert" role="alert">{error}</p> : null}{notice ? <p className="settings-success" role="status">{notice}</p> : null}
    <div className="api-key-list">{keys.length ? keys.map((key) => <article className="api-key-row" key={key.key_id}><div><strong>{String(key.prefix ?? key.key_prefix ?? key.key_id)}</strong><span>{key.scopes.join(" · ")} · Created {key.created_at ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(key.created_at)) : "—"}</span></div><span className={`key-status ${key.revoked || key.revoked_at ? "is-revoked" : ""}`}>{key.revoked || key.revoked_at ? "Revoked" : "Active"}</span>{canManage ? <div className="flex gap-1"><button className="secondary-button" disabled={busy || Boolean(key.revoked || key.revoked_at)} onClick={() => void revoke(key)} type="button">Revoke</button><button aria-label={`Delete key ${key.key_id}`} className="icon-button" disabled={busy} onClick={() => void remove(key)} type="button"><Trash2 size={14} /></button></div> : null}</article>) : <p className="settings-empty">No API keys have been created.</p>}</div>
    <details className="curl-tutorial"><summary>API key request example</summary><pre><code>{`curl -X POST "$API_BASE_URL/v1/query" \\\n  -H "Content-Type: application/json" \\\n  -H "X-Api-Key: dg_live_..." \\\n  -d '{"tenant_id":"$TENANT_ID","question":"Summarize this policy"}'`}</code></pre></details>
    <div className="mcp-tools"><strong>MCP tools</strong>{tools.length ? tools.map((tool, index) => <span key={String(tool.name ?? index)}>{String(tool.name ?? "MCP tool")}</span>) : <span>Tool list unavailable</span>}</div>
  </section>;
}

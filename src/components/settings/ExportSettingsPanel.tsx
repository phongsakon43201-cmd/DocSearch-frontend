import { useCallback, useEffect, useState } from "react";
import { Download, Frown, LoaderCircle, RefreshCw, ThumbsDown, Trash2 } from "lucide-react";
import type { ChatLogRecord, MemberRole } from "../../lib/apiClient";
import type { WorkspaceGateway } from "../../lib/authGateway";
import { canManageTenantSettings } from "../../lib/permissions";

export function ExportSettingsPanel({ gateway, tenantId, projectId, role }: { gateway: WorkspaceGateway; tenantId: string; projectId?: string; role: MemberRole }) {
  const canManage = canManageTenantSettings(role);
  const [rows, setRows] = useState<ChatLogRecord[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [onlyDisliked, setOnlyDisliked] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setError("");
    try { setRows((await gateway.listChatLogs(tenantId, { limit: 50, offset: 0, project_id: projectId })).chat_logs); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Chat logs could not be loaded."); }
  }, [gateway, tenantId, projectId]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function exportCsv() {
    setBusy(true); setError("");
    try {
      const response = await gateway.exportChatLogsCsv(tenantId, { start_date: startDate || undefined, end_date: endDate || undefined, dislike: onlyDisliked ? true : undefined, limit: 10000 });
      const contents = await response.text();
      const blob = new Blob([contents.startsWith("\uFEFF") ? contents : `\uFEFF${contents}`], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "docsearch-chat-logs.csv"; anchor.click(); URL.revokeObjectURL(url);
      setNotice("Chat logs exported as UTF-8 CSV.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Chat logs could not be exported."); }
    finally { setBusy(false); }
  }
  async function toggleDislike(log: ChatLogRecord) {
    setBusy(true); setError("");
    try { const result = await gateway.setChatLogDislike(tenantId, log.chat_id); setRows((current) => current.map((item) => item.chat_id === log.chat_id ? { ...item, dislike: result.dislike } : item)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Feedback could not be saved."); }
    finally { setBusy(false); }
  }
  async function deleteAll() {
    if (!canManage || !window.confirm("Delete all chat logs for this project? This cannot be undone.")) return;
    setBusy(true); setError("");
    try { const result = await gateway.deleteChatLogs(tenantId, projectId); setRows([]); setNotice(`${result.deleted_count} chat logs deleted.`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Chat logs could not be deleted."); }
    finally { setBusy(false); }
  }

  return <section className="settings-panel" aria-labelledby="export-title">
    <header className="settings-panel-header"><div><p className="settings-eyebrow">Conversation records</p><h2 id="export-title">Export Data</h2><p>Review chat log history and export a UTF-8 BOM CSV file.</p></div><button aria-label="Refresh chat logs" className="icon-button" onClick={() => void refresh()} type="button"><RefreshCw size={15} /></button></header>
    <p className="readonly-notice">CSV export includes all chat logs in this tenant.{projectId ? " The list below is filtered by the current project." : ""}</p>
    {!canManage ? <div className="readonly-notice"><Frown size={16} />Your {role} role can review and provide feedback on chat logs. Only Owners and Admins can export or delete data.</div> : null}
    <div className="export-filters">
      <label className="settings-field"><span>From</span><input onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} /></label>
      <label className="settings-field"><span>To</span><input onChange={(event) => setEndDate(event.target.value)} type="date" value={endDate} /></label>
      <label className="filter-checkbox"><input checked={onlyDisliked} onChange={(event) => setOnlyDisliked(event.target.checked)} type="checkbox" />Disliked only</label>
      <div className="flex flex-wrap gap-2">{canManage ? <button className="primary-button" disabled={busy} onClick={() => void exportCsv()} type="button"><Download size={14} />Export CSV</button> : null}{canManage ? <button className="danger-button" disabled={busy} onClick={() => void deleteAll()} type="button"><Trash2 size={14} />Delete all</button> : null}</div>
    </div>
    {error ? <p className="settings-alert" role="alert">{error}</p> : null}{notice ? <p className="settings-success" role="status">{notice}</p> : null}
    <div className="chat-log-list">{rows.length ? rows.map((log) => <article className="chat-log-row" key={log.chat_id}><div className="chat-log-copy"><p><strong>Q</strong>{log.question}</p><p><strong>A</strong>{log.answer}</p><span>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(log.created_at))}{log.abstained ? " · Abstained" : ""}</span></div><button aria-pressed={log.dislike} aria-label={`${log.dislike ? "Remove dislike from" : "Dislike"} ${log.question}`} className={`feedback-button ${log.dislike ? "is-active" : ""}`} disabled={busy} onClick={() => void toggleDislike(log)} type="button"><ThumbsDown size={14} /></button></article>) : <div className="settings-empty">No chat logs for this project yet.</div>}</div>
    {busy ? <span className="sr-only" role="status"><LoaderCircle className="animate-spin" size={14} />Working</span> : null}
  </section>;
}

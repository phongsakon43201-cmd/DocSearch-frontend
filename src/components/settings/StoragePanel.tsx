import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, FilePlus2, FileText, LoaderCircle, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import type { DocumentListResponse, MemberRole } from "../../lib/apiClient";
import { apiErrorMessage, validateUploadFile } from "../../lib/apiClient";
import type { WorkspaceGateway } from "../../lib/authGateway";
import { ConfirmDialog } from "../layout/ConfirmDialog";

interface StoragePanelProps {
  gateway: WorkspaceGateway;
  tenantId: string;
  projectId?: string;
  role: MemberRole;
}

async function contentAddressedFileId(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `sha256-${hex}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 ** 2)).toFixed(2)} MB`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

export function StoragePanel({ gateway, tenantId, projectId, role }: StoragePanelProps) {
  const canWrite = role === "owner" || role === "admin";
  const inputRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<DocumentListResponse | null>(null);
  const [busyFile, setBusyFile] = useState<string>();
  const [deletingId, setDeletingId] = useState<string>();
  const [confirmingDocumentId, setConfirmingDocumentId] = useState<string>();
  const deleteTriggerRef = useRef<HTMLElement | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [offset, setOffset] = useState(0);
  const pageSize = 50;

  const refresh = useCallback(async () => {
    setError("");
    try {
      const result = await gateway.listDocuments(tenantId, { limit: pageSize, offset, project_id: projectId });
      setData(result);
    } catch (cause) {
      setError(apiErrorMessage(cause));
    }
  }, [gateway, tenantId, offset, projectId]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function handleFiles(files: FileList | File[]) {
    const selected = Array.from(files);
    setMessage("");
    setError("");
    for (const file of selected) {
      const validation = validateUploadFile(file);
      if (!validation.valid) {
        setError(`${file.name}: ${validation.message ?? "This file cannot be uploaded."}`);
        continue;
      }
      setBusyFile(file.name);
      try {
        const fileId = await contentAddressedFileId(file);
        const outcome = await gateway.uploadDocument(tenantId, fileId, file, undefined, {
          project_id: projectId,
          allowed_roles: ["employee"],
        });
        setMessage(outcome.result.action === "SKIP_REEMBED"
          ? `${file.name} already has the same SHA-256 content. The backend skipped re-embedding.`
          : `${file.name} was uploaded successfully.`);
      } catch (cause) {
        setError(apiErrorMessage(cause));
      } finally {
        setBusyFile(undefined);
        await refresh();
        try {
          const quota = await gateway.getQuota(tenantId);
          setData((current) => current ? { ...current, storage_used_bytes: quota.storage_used_bytes, storage_limit_bytes: quota.storage_limit_bytes } : current);
        } catch { /* The document list remains usable if quota refresh fails. */ }
      }
    }
    if (inputRef.current) inputRef.current.value = "";
  }

  async function removeDocument(fileId: string) {
    setDeletingId(fileId);
    setError("");
    setMessage("");
    try {
      await gateway.deleteDocument(tenantId, fileId);
      setMessage("Document deleted and storage quota refreshed.");
      await refresh();
      const quota = await gateway.getQuota(tenantId);
      setData((current) => current ? { ...current, storage_used_bytes: quota.storage_used_bytes, storage_limit_bytes: quota.storage_limit_bytes } : current);
    } catch (cause) {
      setError(apiErrorMessage(cause));
    } finally {
      setDeletingId(undefined);
    }
  }

  return (
    <section aria-labelledby="storage-title" className="settings-panel">
      <header className="settings-panel-header">
        <div>
          <p className="settings-eyebrow">Tenant storage · all projects</p>
          <h2 id="storage-title">Storage</h2>
          <p>Documents and storage totals are tenant-wide. A file may be used by more than one project.</p>
        </div>
        <button aria-label="Refresh documents" className="icon-button" onClick={() => void refresh()} type="button"><RefreshCw size={15} /></button>
      </header>

      {data ? <div className="storage-summary">
        <div><span>Used</span><strong className="tabular-nums">{(data.storage_used_bytes / 1024 ** 3).toFixed(2)} GB</strong></div>
        <div><span>Limit</span><strong className="tabular-nums">{data.storage_limit_bytes > 0 ? `${(data.storage_limit_bytes / 1024 ** 3).toFixed(2)} GB` : "Unavailable"}</strong></div>
        <div><span>Files on this page</span><strong className="tabular-nums">{data.documents.length}</strong></div>
      </div> : null}

      {!canWrite ? <div className="readonly-notice"><AlertCircle size={16} />Your {role} role can review documents. Ask an Owner or Admin to upload or delete files.</div> : (
        <div
          className={`upload-dropzone ${dragActive ? "is-dragging" : ""}`}
          onDragEnter={(event) => { event.preventDefault(); setDragActive(true); }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => { if (event.currentTarget === event.target) setDragActive(false); }}
          onDrop={(event) => { event.preventDefault(); setDragActive(false); void handleFiles(event.dataTransfer.files); }}
        >
          <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><UploadCloud size={20} /></span>
          <div><p>Drop documents here or <button className="inline-link" onClick={() => inputRef.current?.click()} type="button">browse files</button></p><span>TXT, DOCX, CSV, XLSX, PDF, PST, MD, HTML, HTM · up to 20 MB per file</span></div>
          <input accept=".txt,.docx,.csv,.xlsx,.pdf,.pst,.md,.html,.htm" aria-label="Choose documents to upload" className="sr-only" multiple onChange={(event) => { if (event.target.files) void handleFiles(event.target.files); }} ref={inputRef} type="file" />
        </div>
      )}

      {error ? <div className="settings-alert" role="alert"><AlertCircle size={15} />{error}</div> : null}
      {message ? <div className="settings-success" role="status"><Check size={15} />{message}</div> : null}
      {busyFile ? <div className="upload-progress" role="status"><LoaderCircle className="animate-spin" size={14} />Uploading {busyFile}…</div> : null}

      <div className="storage-table-wrap">
        <table className="storage-table">
          <thead><tr><th>Document</th><th>Size</th><th>Version</th><th>Allowed roles</th><th>Updated</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {data?.documents.map((document) => <tr key={document.file_id}>
              <th scope="row"><span className="document-name"><FileText size={15} />{document.filename}</span></th>
              <td className="tabular-nums">{formatBytes(document.size_bytes)}</td>
              <td className="tabular-nums">v{document.file_version}</td>
              <td><div className="role-chip-list">{document.allowed_roles.map((item) => <span className="role-chip" key={item}>{item}</span>)}</div></td>
              <td>{formatDate(document.updated_at)}</td>
              <td>{canWrite ? <button aria-label={`Delete ${document.filename}`} className="icon-button storage-delete" disabled={deletingId === document.file_id} onClick={(event) => { deleteTriggerRef.current = event.currentTarget; setConfirmingDocumentId(document.file_id); }} type="button">{deletingId === document.file_id ? <LoaderCircle className="animate-spin" size={14} /> : <Trash2 size={14} />}</button> : null}</td>
            </tr>)}
            {data && data.documents.length === 0 ? <tr><td className="storage-empty" colSpan={6}><FilePlus2 size={17} />No documents uploaded yet.</td></tr> : null}
            {!data && !error ? <tr><td className="storage-empty" colSpan={6}><LoaderCircle className="animate-spin" size={16} />Loading documents…</td></tr> : null}
          </tbody>
        </table>
      </div>
      <div className="storage-pagination"><span className="tabular-nums">Showing {offset + 1}–{offset + (data?.documents.length ?? 0)}{(data?.documents.length ?? 0) === pageSize ? "+" : ""}</span><div><button className="secondary-button" disabled={offset === 0} onClick={() => setOffset((current) => Math.max(0, current - pageSize))} type="button">Previous</button><button className="secondary-button" disabled={(data?.documents.length ?? 0) < pageSize} onClick={() => setOffset((current) => current + pageSize)} type="button">Next</button></div></div>
      {confirmingDocumentId ? <ConfirmDialog
        confirmLabel="Delete document"
        message="This removes the document from tenant storage. Other projects may also use this file."
        returnFocusElement={deleteTriggerRef.current}
        onCancel={() => setConfirmingDocumentId(undefined)}
        onConfirm={() => { const id = confirmingDocumentId; setConfirmingDocumentId(undefined); void removeDocument(id); }}
        title={`Delete ${data?.documents.find((item) => item.file_id === confirmingDocumentId)?.filename ?? "this document"}?`}
      /> : null}
    </section>
  );
}

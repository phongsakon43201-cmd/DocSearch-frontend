import { useState, type FormEvent } from "react";
import type { ProjectMutation, ProjectRecord } from "../../lib/apiClient";
import { X } from "lucide-react";
import { useDialogAccessibility } from "../../lib/useDialogAccessibility";

interface ProjectDialogProps {
  project?: ProjectRecord;
  onCancel: () => void;
  onSave: (values: ProjectMutation) => Promise<void>;
}

export function ProjectDialog({ project, onCancel, onSave }: ProjectDialogProps) {
  const dialogRef = useDialogAccessibility<HTMLElement>(onCancel);
  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [visibility, setVisibility] = useState(project?.visibility ?? "private");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError("");
    try {
      await onSave({ name: name.trim(), description: description.trim(), visibility });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Project could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section aria-labelledby="project-dialog-title" aria-modal="true" className="dialog-card" ref={dialogRef} role="dialog" tabIndex={-1}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-blue-700">Workspace project</p>
            <h2 className="mt-1 text-lg font-semibold text-slate-950" id="project-dialog-title">{project ? "Edit project" : "Create project"}</h2>
          </div>
          <button aria-label="Close dialog" className="icon-button" onClick={onCancel} type="button"><X size={16} /></button>
        </div>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          {error ? <p className="settings-alert" role="alert">{error}</p> : null}
          <div>
            <label className="form-label" htmlFor="project-name">Project name</label>
            <input autoFocus className="form-input" id="project-name" maxLength={200} onChange={(event) => setName(event.currentTarget.value)} required value={name} />
          </div>
          <div>
            <label className="form-label" htmlFor="project-description">Description</label>
            <textarea className="form-input min-h-24 resize-y py-2.5" id="project-description" onChange={(event) => setDescription(event.currentTarget.value)} value={description} />
          </div>
          <div>
            <label className="form-label" htmlFor="project-visibility">Visibility</label>
            <select className="form-input" id="project-visibility" onChange={(event) => setVisibility(event.currentTarget.value as "private" | "shared")} value={visibility}>
              <option value="private">Private — only you and administrators</option>
              <option value="shared">Shared — available to tenant members</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button className="secondary-button" onClick={onCancel} type="button">Cancel</button>
            <button className="primary-button" disabled={busy || !name.trim()} type="submit">{busy ? "Saving…" : project ? "Save changes" : "Create project"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

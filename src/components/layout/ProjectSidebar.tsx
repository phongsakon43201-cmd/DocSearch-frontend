import { FolderKanban, FolderOpen, Pencil, Plus, Share2, Trash2 } from "lucide-react";
import type { ProjectRecord, QuotaResponse } from "../../lib/apiClient";
import { QuotaWidget } from "./QuotaWidget";

interface ProjectSidebarProps {
  yourProjects: ProjectRecord[];
  sharedProjects: ProjectRecord[];
  selectedProjectId?: string;
  quota: QuotaResponse | null;
  canCreate: boolean;
  canManage: (project: ProjectRecord) => boolean;
  onSelect: (project: ProjectRecord) => void;
  onCreate: () => void;
  onEdit: (project: ProjectRecord) => void;
  onDelete: (project: ProjectRecord) => void;
  onUpgrade: () => void;
}

function ProjectRow({ project, selected, canManage, onSelect, onEdit, onDelete }: {
  project: ProjectRecord;
  selected: boolean;
  canManage: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className={`project-row ${selected ? "is-selected" : ""}`}>
      <button aria-current={selected ? "page" : undefined} className="project-row-select" onClick={onSelect} type="button">
        {project.visibility === "shared" ? <Share2 aria-hidden="true" size={15} /> : <FolderKanban aria-hidden="true" size={15} />}
        <span className="truncate">{project.name}</span>
      </button>
      {canManage ? (
        <div className="project-row-actions">
          <button aria-label={`Edit ${project.name}`} className="project-row-icon" onClick={onEdit} type="button"><Pencil size={13} /></button>
          <button aria-label={`Delete ${project.name}`} className="project-row-icon project-row-delete" onClick={onDelete} type="button"><Trash2 size={13} /></button>
        </div>
      ) : null}
    </div>
  );
}

export function ProjectSidebar({
  yourProjects,
  sharedProjects,
  selectedProjectId,
  quota,
  canCreate,
  canManage,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
  onUpgrade,
}: ProjectSidebarProps) {
  return (
    <aside aria-label="Project navigation" className="project-sidebar">
      <div className="flex items-center justify-between px-4 pb-3 pt-5">
        <h2 className="text-[11px] font-semibold uppercase tracking-[.14em] text-slate-500">Projects</h2>
        {canCreate ? <button aria-label="Add project" className="project-add-button" onClick={onCreate} type="button"><Plus size={15} /></button> : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        <section aria-labelledby="your-projects-label">
          <h3 className="section-label" id="your-projects-label">Your Projects <span className="tabular-nums">{yourProjects.length}</span></h3>
          {yourProjects.length ? yourProjects.map((project) => (
            <ProjectRow key={project.project_id} project={project} selected={selectedProjectId === project.project_id} canManage={canManage(project)} onSelect={() => onSelect(project)} onEdit={() => onEdit(project)} onDelete={() => onDelete(project)} />
          )) : <p className="project-list-empty">No projects yet.</p>}
        </section>
        <section aria-labelledby="shared-projects-label" className="mt-5">
          <h3 className="section-label" id="shared-projects-label">Shared Projects <span className="tabular-nums">{sharedProjects.length}</span></h3>
          {sharedProjects.length ? sharedProjects.map((project) => (
            <ProjectRow key={project.project_id} project={project} selected={selectedProjectId === project.project_id} canManage={canManage(project)} onSelect={() => onSelect(project)} onEdit={() => onEdit(project)} onDelete={() => onDelete(project)} />
          )) : <p className="project-list-empty">No shared projects.</p>}
        </section>
        {canCreate ? <button className="sidebar-create-link" onClick={onCreate} type="button"><Plus size={14} />Create project</button> : null}
      </div>
      <div className="border-t border-slate-200 p-3">
        <QuotaWidget onUpgrade={onUpgrade} quota={quota} />
      </div>
      <div className="flex items-center gap-2 border-t border-slate-200 px-4 py-3 text-[10px] text-slate-400">
        <FolderOpen size={13} /><span className="truncate">Knowledge workspace</span>
      </div>
    </aside>
  );
}

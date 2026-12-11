import { useCallback, useEffect, useMemo, useState } from "react";
import { FileSearch, FolderOpen, LoaderCircle, LockKeyhole, MessageSquareText, PanelLeftClose, PanelRight } from "lucide-react";
import { apiErrorMessage, type AuthUser, type MemberRole, type ProjectListResponse, type ProjectMutation, type ProjectRecord, type ProjectSettings, type QuotaResponse } from "../lib/apiClient";
import type { ReferenceItem } from "../lib/a2uiSchema";
import type { WorkspaceGateway } from "../lib/authGateway";
import { canManageTenantSettings } from "../lib/permissions";
import { ConfirmDialog } from "../components/layout/ConfirmDialog";
import { ProjectDialog } from "../components/layout/ProjectDialog";
import { ProjectSidebar } from "../components/layout/ProjectSidebar";
import { ReferenceSidebar } from "../components/layout/ReferenceSidebar";
import { WorkspaceHeader } from "../components/layout/WorkspaceHeader";
import { StoragePanel } from "../components/settings/StoragePanel";
import { ChatPanel } from "../components/chat/ChatPanel";
import { ProjectSettingsPage } from "./ProjectSettingsPage";

interface WorkspacePageProps {
  user: AuthUser;
  gateway: WorkspaceGateway;
  isMock: boolean;
  onLogout: () => void;
}

export function WorkspacePage({ user, gateway, isMock, onLogout }: WorkspacePageProps) {
  const [tenantId, setTenantId] = useState<string>();
  const [role, setRole] = useState<MemberRole>();
  const [projectData, setProjectData] = useState<ProjectListResponse>({ projects: [], your_projects: [], shared_projects: [] });
  const [quota, setQuota] = useState<QuotaResponse | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showProjectDialog, setShowProjectDialog] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord>();
  const [deletingProject, setDeletingProject] = useState<ProjectRecord>();
  const [projectNavOpen, setProjectNavOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(max-width: 767px)").matches === true);
  const [referencesOpen, setReferencesOpen] = useState(() => typeof window === "undefined" || window.matchMedia?.("(max-width: 767px)").matches !== true);
  const [activeSection, setActiveSection] = useState<"workspace" | "storage" | "settings">("workspace");
  const [references, setReferences] = useState<ReferenceItem[]>([]);
  const [querySettings, setQuerySettings] = useState<ProjectSettings>();

  const selectedProject = useMemo(
    () => projectData.projects.find((project) => project.project_id === selectedProjectId),
    [projectData.projects, selectedProjectId],
  );
  const canCreateProject = canManageTenantSettings(role);
  const canManageProject = useCallback((_project: ProjectRecord) => canManageTenantSettings(role), [role]);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const me = await gateway.me();
      const membership = me.memberships[0];
      if (!membership) {
        setTenantId(undefined);
        setRole(undefined);
        setProjectData({ projects: [], your_projects: [], shared_projects: [] });
        setQuota(null);
        return;
      }
      setTenantId(membership.tenant_id);
      setRole(membership.role);
      const [nextProjects, nextQuota] = await Promise.all([
        gateway.listProjects(membership.tenant_id),
        gateway.getQuota(membership.tenant_id),
      ]);
      setProjectData(nextProjects);
      setQuota(nextQuota);
      setSelectedProjectId((current) => {
        if (current && nextProjects.projects.some((project) => project.project_id === current)) return current;
        return nextProjects.your_projects[0]?.project_id ?? nextProjects.shared_projects[0]?.project_id;
      });
    } catch (cause) {
      setError(apiErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [gateway]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia("(max-width: 767px)");
    const updateViewport = (event: MediaQueryListEvent) => {
      setIsMobileViewport(event.matches);
      setReferencesOpen(!event.matches);
    };
    setIsMobileViewport(media.matches);
    setReferencesOpen(!media.matches);
    media.addEventListener("change", updateViewport);
    return () => media.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    if (!tenantId || !selectedProjectId) { setQuerySettings(undefined); return; }
    let active = true;
    gateway.getProjectSettings(tenantId, selectedProjectId).then((settings) => { if (active) setQuerySettings(settings); }).catch(() => { if (active) setQuerySettings(undefined); });
    return () => { active = false; };
  }, [gateway, tenantId, selectedProjectId]);

  function replaceProject(updated: ProjectRecord) {
    setProjectData((current) => {
      const projects = current.projects.map((project) => project.project_id === updated.project_id ? updated : project);
      const yourProjects = projects.filter((project) => project.owner_user_id === user.user_id);
      const sharedProjects = projects.filter((project) => project.owner_user_id !== user.user_id);
      return { projects, your_projects: yourProjects, shared_projects: sharedProjects };
    });
  }

  async function saveProject(values: ProjectMutation) {
    if (!tenantId) return;
    setError("");
    try {
      if (editingProject) {
        const updated = await gateway.updateProject(tenantId, editingProject.project_id, values);
        replaceProject(updated);
        setSelectedProjectId(updated.project_id);
      } else {
        const created = await gateway.createProject(tenantId, values);
        setProjectData((current) => ({
          projects: [created, ...current.projects],
          your_projects: [created, ...current.your_projects],
          shared_projects: current.shared_projects,
        }));
        setSelectedProjectId(created.project_id);
      }
      setShowProjectDialog(false);
      setEditingProject(undefined);
      setNotice("");
    } catch (cause) {
      setError(apiErrorMessage(cause));
      throw cause;
    }
  }

  async function deleteProject() {
    if (!tenantId || !deletingProject) return;
    const deletedId = deletingProject.project_id;
    try {
      await gateway.deleteProject(tenantId, deletedId);
      setDeletingProject(undefined);
      await loadWorkspace();
    } catch (cause) {
      setError(apiErrorMessage(cause));
      setDeletingProject(undefined);
    }
  }

  function openCreateProject() {
    setEditingProject(undefined);
    setShowProjectDialog(true);
  }

  function openEditProject(project: ProjectRecord) {
    setEditingProject(project);
    setShowProjectDialog(true);
  }

  return (
    <div className="workspace-app">
      <WorkspaceHeader
        isMock={isMock}
        onCreateProject={openCreateProject}
        onLogout={onLogout}
        onOpenSettings={() => selectedProject ? setActiveSection("settings") : setNotice("Choose a project before opening project settings.")}
        onOpenStorage={() => setActiveSection("storage")}
        onToggleProjects={() => setProjectNavOpen((open) => !open)}
        onToggleReferences={() => setReferencesOpen((open) => !open)}
        projectsOpen={projectNavOpen}
        referencesOpen={referencesOpen}
        role={role}
        canCreateProject={canCreateProject}
        tenantId={tenantId}
        user={user}
      />

      <div className={`workspace-layout ${projectNavOpen ? "projects-open" : ""} ${referencesOpen ? "references-open" : "references-closed"}`}>
        {projectNavOpen ? <button aria-label="Close project navigation" className="mobile-drawer-scrim" onClick={() => setProjectNavOpen(false)} type="button" /> : null}
        <ProjectSidebar
          canCreate={canCreateProject}
          canManage={canManageProject}
          onCreate={openCreateProject}
          onDelete={setDeletingProject}
          onEdit={openEditProject}
          onSelect={(project) => { setSelectedProjectId(project.project_id); setProjectNavOpen(false); }}
          onUpgrade={() => setNotice("Contact your workspace administrator to change the Cloud plan.")}
          quota={quota}
          selectedProjectId={selectedProjectId}
          sharedProjects={projectData.shared_projects}
          yourProjects={projectData.your_projects}
        />

        <main className="workspace-main">
          {activeSection === "workspace" ? <div className="workspace-project-heading">
            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[.13em] text-slate-400"><FileSearch size={12} />Knowledge project</div>
              <h1 className="truncate text-lg font-semibold tracking-tight text-slate-950">{selectedProject?.name ?? "Your knowledge workspace"}</h1>
              <p className="mt-1 truncate text-xs text-slate-500">{selectedProject?.description || (selectedProject ? "Search this project’s documents and shared knowledge." : "Select a project to start exploring its knowledge.")}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {selectedProject ? <span className="project-visibility"><LockKeyhole size={11} />{selectedProject.visibility}</span> : null}
              <button aria-label="Toggle references" aria-expanded={referencesOpen} className="desktop-reference-toggle" onClick={() => setReferencesOpen((open) => !open)} type="button"><PanelRight size={15} /></button>
            </div>
          </div> : null}

          {error ? <div className="workspace-alert" role="alert">{error}<button onClick={() => void loadWorkspace()} type="button">Retry</button></div> : null}
          {notice ? <div className="workspace-notice" role="status">{notice}<button aria-label="Dismiss message" onClick={() => setNotice("")} type="button">×</button></div> : null}
          {activeSection === "storage" && tenantId ? <div className="workspace-settings-content"><button className="back-link" onClick={() => setActiveSection("workspace")} type="button">Back to workspace</button><StoragePanel gateway={gateway} projectId={selectedProjectId} role={role ?? "viewer"} tenantId={tenantId} /></div> : activeSection === "settings" && tenantId && selectedProject ? <div className="workspace-settings-content"><ProjectSettingsPage gateway={gateway} onBack={() => setActiveSection("workspace")} onSettingsChanged={setQuerySettings} projectId={selectedProject.project_id} projectName={selectedProject.name} role={role ?? "viewer"} tenantId={tenantId} /></div> : <div aria-live="polite" className="workspace-content">
            {loading ? (
              <div className="grid h-full place-items-center text-slate-400"><span className="flex items-center gap-2 text-xs"><LoaderCircle className="animate-spin" size={15} />Loading workspace…</span></div>
            ) : !tenantId ? (
              <div className="workspace-empty-state">
                <span className="empty-icon"><MessageSquareText size={20} /></span>
                <h2>No tenant membership yet</h2>
                <p>Ask a workspace Owner to invite this account before opening project knowledge.</p>
              </div>
            ) : selectedProject ? (
              <ChatPanel gateway={gateway} isMock={isMock} onReferences={setReferences} projectId={selectedProject.project_id} projectName={selectedProject.name} settings={querySettings} tenantId={tenantId} userId={user.user_id} userRole={role ?? "viewer"} />
            ) : (
              <div className="workspace-empty-state">
                <span className="empty-icon"><FolderOpen size={20} /></span>
                <h2>Choose a project</h2>
                <p>Select a project from the left panel or create one to open its knowledge workspace.</p>
                {canCreateProject ? <button className="primary-button mt-2" onClick={openCreateProject} type="button">Create project</button> : null}
              </div>
            )}
          </div>}
        </main>

        <ReferenceSidebar mobile={isMobileViewport} onClose={() => setReferencesOpen(false)} open={referencesOpen} references={references} />
        {projectNavOpen ? <div className="mobile-close-projects"><button aria-label="Close project navigation" className="icon-button" onClick={() => setProjectNavOpen(false)} type="button"><PanelLeftClose size={16} /></button></div> : null}
      </div>

      {showProjectDialog ? <ProjectDialog key={editingProject?.project_id ?? "new"} onCancel={() => { setShowProjectDialog(false); setEditingProject(undefined); }} onSave={saveProject} project={editingProject} /> : null}
      {deletingProject ? <ConfirmDialog
        confirmLabel="Delete project"
        message={`“${deletingProject.name}” and its project settings will be removed. This action cannot be undone.`}
        onCancel={() => setDeletingProject(undefined)}
        onConfirm={() => void deleteProject()}
        title="Delete this project?"
      /> : null}
    </div>
  );
}

import { ChevronDown, Files, LogOut, PanelRight, Plus, Search, Settings2, Sparkles, Users } from "lucide-react";
import type { AuthUser, MemberRole } from "../../lib/apiClient";

interface WorkspaceHeaderProps {
  user: AuthUser;
  tenantId?: string;
  role?: MemberRole;
  canCreateProject: boolean;
  isMock: boolean;
  projectsOpen: boolean;
  referencesOpen: boolean;
  onLogout: () => void;
  onToggleProjects: () => void;
  onToggleReferences: () => void;
  onCreateProject: () => void;
  onOpenSettings: () => void;
  onOpenStorage: () => void;
}

export function WorkspaceHeader({
  user,
  tenantId,
  role,
  canCreateProject,
  isMock,
  projectsOpen,
  referencesOpen,
  onLogout,
  onToggleProjects,
  onToggleReferences,
  onCreateProject,
  onOpenSettings,
  onOpenStorage,
}: WorkspaceHeaderProps) {
  return (
    <header className="workspace-topbar">
      <div className="flex min-w-0 items-center gap-2.5">
        <button aria-label="Open projects" aria-expanded={projectsOpen} className="mobile-nav-button" onClick={onToggleProjects} type="button"><PanelRight className="rotate-180" size={18} /></button>
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-600 text-white"><Sparkles size={17} /></span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight text-slate-950">DocSearch</span>
            <span className="hidden rounded-md bg-blue-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-blue-700 sm:inline">Enterprise</span>
          </div>
          <div className="flex min-w-0 items-center gap-1 text-[10px] text-slate-500">
            <span className="max-w-40 truncate">{tenantId ?? "No tenant selected"}</span><ChevronDown aria-hidden="true" size={11} />
            {role ? <><Users aria-hidden="true" size={11} /><span className="capitalize">{role}</span></> : null}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {canCreateProject ? <button className="topbar-action hidden sm:inline-flex" onClick={onCreateProject} type="button"><Plus size={15} />New project</button> : null}
        <button aria-label="Open storage" className="icon-button" onClick={onOpenStorage} type="button"><Files size={16} /></button>
        <button aria-label="Project settings" className="icon-button" onClick={onOpenSettings} type="button"><Settings2 size={16} /></button>
        <button aria-label="Open references" aria-expanded={referencesOpen} className="mobile-nav-button" id="open-references-button" onClick={onToggleReferences} type="button"><Search size={17} /></button>
        {isMock ? <span className="hidden rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-semibold text-amber-900 md:inline">Mock data</span> : null}
        <span className="hidden max-w-40 truncate text-xs text-slate-500 lg:inline">{user.email}</span>
        <button aria-label="Log out" className="icon-button" onClick={onLogout} type="button"><LogOut size={16} /></button>
      </div>
    </header>
  );
}

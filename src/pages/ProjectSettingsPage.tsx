import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, LoaderCircle, Users, Database, Download, KeyRound, MessageSquareText, SlidersHorizontal } from "lucide-react";
import type { MemberRole, ProjectSettings, ProjectSettingsPatch } from "../lib/apiClient";
import type { WorkspaceGateway } from "../lib/authGateway";
import { ApiKeySettingsPanel } from "../components/settings/ApiKeySettingsPanel";
import { ExportSettingsPanel } from "../components/settings/ExportSettingsPanel";
import { MemberSettingsPanel } from "../components/settings/MemberSettingsPanel";
import { PromptSettingPanel, AdvanceSettingPanel } from "../components/settings/ProjectPreferencesPanels";
import { StoragePanel } from "../components/settings/StoragePanel";

type TabKey = "members" | "storage" | "export" | "api-keys" | "prompt" | "advanced";
const tabs: Array<{ key: TabKey; label: string; icon: typeof Users }> = [
  { key: "members", label: "Member", icon: Users },
  { key: "storage", label: "Storage", icon: Database },
  { key: "export", label: "Export Data", icon: Download },
  { key: "api-keys", label: "API Key Setting", icon: KeyRound },
  { key: "prompt", label: "Prompt Setting", icon: MessageSquareText },
  { key: "advanced", label: "Advance Setting", icon: SlidersHorizontal },
];

interface ProjectSettingsPageProps {
  gateway: WorkspaceGateway;
  tenantId: string;
  projectId: string;
  projectName: string;
  role: MemberRole;
  onBack: () => void;
  onSettingsChanged?: (settings: ProjectSettings) => void;
}

export function ProjectSettingsPage({ gateway, tenantId, projectId, projectName, role, onBack, onSettingsChanged }: ProjectSettingsPageProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeTab, setActiveTab] = useState<TabKey>("members");
  const [settings, setSettings] = useState<ProjectSettings>();
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadSettings = useCallback(async (isActive: () => boolean = () => true) => {
    setLoadingSettings(true);
    setError("");
    try {
      const result = await gateway.getProjectSettings(tenantId, projectId);
      if (isActive()) setSettings({ ...result, threshold: typeof result.threshold === "number" ? result.threshold : 0.3 });
    } catch (cause) {
      if (isActive()) setError(cause instanceof Error ? cause.message : "Project settings could not be loaded.");
    } finally { if (isActive()) setLoadingSettings(false); }
  }, [gateway, tenantId, projectId]);

  useEffect(() => {
    let active = true;
    setSettings(undefined);
    void loadSettings(() => active);
    return () => { active = false; };
  }, [loadSettings]);

  async function saveSettings(patch: ProjectSettingsPatch) {
    setSaving(true); setError("");
    try { const updated = await gateway.patchProjectSettings(tenantId, projectId, patch); setSettings(updated); onSettingsChanged?.(updated); }
    catch (cause) { const message = cause instanceof Error ? cause.message : "Project settings could not be saved."; setError(message); throw cause; }
    finally { setSaving(false); }
  }

  function renderTab() {
    if (activeTab === "members") return <MemberSettingsPanel gateway={gateway} role={role} tenantId={tenantId} />;
    if (activeTab === "storage") return <StoragePanel gateway={gateway} projectId={projectId} role={role} tenantId={tenantId} />;
    if (activeTab === "export") return <ExportSettingsPanel gateway={gateway} projectId={projectId} role={role} tenantId={tenantId} />;
    if (activeTab === "api-keys") return <ApiKeySettingsPanel gateway={gateway} role={role} tenantId={tenantId} />;
    if (loadingSettings) return <div className="settings-loading" role="status"><LoaderCircle className="animate-spin" size={16} />Loading project settings…</div>;
    if (!settings) return <div className="settings-error" role="alert"><p>{error || "Project settings are unavailable."}</p><button className="secondary-button" onClick={() => void loadSettings()} type="button">Retry</button></div>;
    const props = { settings, busy: saving, error, onSave: saveSettings, role };
    return activeTab === "prompt" ? <PromptSettingPanel {...props} /> : <AdvanceSettingPanel {...props} />;
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | undefined;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index + tabs.length - 1) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    if (nextIndex === undefined) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;
    setActiveTab(nextTab.key);
    tabRefs.current[nextIndex]?.focus();
  }

  return <div className="settings-page">
    <header className="settings-page-heading">
      <button aria-label="Back to workspace" className="icon-button" onClick={onBack} type="button"><ArrowLeft size={16} /></button>
      <div><p className="settings-eyebrow">Project settings</p><h1>{projectName}</h1></div>
    </header>
    <div aria-label="Project settings tabs" aria-orientation="horizontal" className="settings-tabs" role="tablist">
      {tabs.map(({ key, label, icon: Icon }, index) => <button aria-controls={`settings-panel-${key}`} aria-selected={activeTab === key} className={`settings-tab ${activeTab === key ? "is-active" : ""}`} id={`settings-tab-${key}`} key={key} onClick={() => setActiveTab(key)} onKeyDown={(event) => handleTabKeyDown(event, index)} ref={(element) => { tabRefs.current[index] = element; }} role="tab" tabIndex={activeTab === key ? 0 : -1} type="button"><Icon size={15} /><span>{label}</span></button>)}
    </div>
    <div aria-labelledby={`settings-tab-${activeTab}`} className="settings-tab-content" id={`settings-panel-${activeTab}`} role="tabpanel" tabIndex={0}>
      {error && (activeTab === "members" || activeTab === "storage" || activeTab === "export" || activeTab === "api-keys") ? <p className="settings-alert" role="alert">{error}</p> : null}
      {renderTab()}
    </div>
  </div>;
}

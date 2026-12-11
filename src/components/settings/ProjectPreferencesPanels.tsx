import { useState } from "react";
import { Check, Save } from "lucide-react";
import type { MemberRole, ProjectSettings, ProjectSettingsPatch } from "../../lib/apiClient";
import { canManageTenantSettings } from "../../lib/permissions";

interface Props { settings: ProjectSettings; busy: boolean; error: string; onSave: (patch: ProjectSettingsPatch) => Promise<void>; role: MemberRole }
const promptSettingsAvailable = (settings: ProjectSettings) =>
  typeof settings.system_prompt === "string" && typeof settings.answer_language === "string";

export function PromptSettingPanel({ settings, busy, error, onSave, role }: Props) {
  const [systemPrompt, setSystemPrompt] = useState(settings.system_prompt ?? "");
  const [language, setLanguage] = useState(settings.answer_language ?? "");
  const [saved, setSaved] = useState(false);
  const canManage = canManageTenantSettings(role);
  const settingsAvailable = promptSettingsAvailable(settings);
  async function save(event: React.FormEvent) {
    event.preventDefault(); setSaved(false);
    try { await onSave({ system_prompt: systemPrompt, answer_language: language }); setSaved(true); } catch { setSaved(false); }
  }
  return <section className="settings-panel" aria-labelledby="prompt-title"><header className="settings-panel-header"><div><p className="settings-eyebrow">Project response preferences</p><h2 id="prompt-title">Prompt Setting</h2><p>These values are sent to the project settings API and query context.</p></div></header>
    {!canManage ? <div className="readonly-notice">Your {role} role can view prompt preferences. Only Owners and Admins can change them.</div> : !settingsAvailable ? <div className="readonly-notice" role="status">Waiting for prompt settings from the backend. No values will be saved until both fields are returned.</div> : <form className="preference-form" onSubmit={(event) => void save(event)}>
      <label className="settings-field"><span>System prompt</span><textarea maxLength={12000} onChange={(event) => setSystemPrompt(event.target.value)} placeholder="Set project-specific response guidance" rows={8} value={systemPrompt} /></label>
      <label className="settings-field"><span>Answer language</span><select onChange={(event) => setLanguage(event.target.value)} value={language}><option value="">Backend default</option><option value="Thai">Thai</option><option value="English">English</option><option value="Japanese">Japanese</option></select></label>
      {error ? <p className="settings-alert" role="alert">{error}</p> : null}{saved ? <p className="settings-success" role="status"><Check size={14} />Settings saved.</p> : null}
      <button className="primary-button" disabled={busy} type="submit"><Save size={14} />Save prompt settings</button>
    </form>}
  </section>;
}

export function AdvanceSettingPanel({ settings, busy, error, onSave, role }: Props) {
  const [topK, setTopK] = useState<number | undefined>(Number.isFinite(settings.top_k) ? settings.top_k : undefined);
  const [threshold, setThreshold] = useState(settings.threshold ?? 0.3);
  const [memoryEnabled, setMemoryEnabled] = useState<boolean | undefined>(typeof settings.memory_enabled === "boolean" ? settings.memory_enabled : undefined);
  const [memoryTurns, setMemoryTurns] = useState<number | undefined>(Number.isFinite(settings.memory_turns) ? settings.memory_turns : undefined);
  const [saved, setSaved] = useState(false);
  const canManage = canManageTenantSettings(role);
  async function save(event: React.FormEvent) {
    event.preventDefault(); setSaved(false);
    const patch: ProjectSettingsPatch = { threshold };
    if (topK !== undefined) patch.top_k = topK;
    if (memoryEnabled !== undefined) patch.memory_enabled = memoryEnabled;
    if (memoryTurns !== undefined) patch.memory_turns = memoryTurns;
    try { await onSave(patch); setSaved(true); } catch { setSaved(false); }
  }
  return <section className="settings-panel" aria-labelledby="advanced-title"><header className="settings-panel-header"><div><p className="settings-eyebrow">Retrieval controls</p><h2 id="advanced-title">Advance Setting</h2><p>Values are saved on the backend and used as project query defaults.</p></div></header>
    {!canManage ? <div className="readonly-notice">Your {role} role can view advanced preferences. Only Owners and Admins can change them.</div> : <form className="preference-form" onSubmit={(event) => void save(event)}>
      <label className="settings-field"><span>Top K</span>{topK === undefined ? <span role="status">Not returned by project settings.</span> : <input max={100} min={1} onChange={(event) => setTopK(Number(event.target.value))} type="number" value={topK} />}</label>
      <label className="settings-field"><span>Reranker threshold <strong className="tabular-nums">{threshold.toFixed(2)}</strong></span><input max={1} min={0} onChange={(event) => setThreshold(Number(event.target.value))} step={0.01} type="range" value={threshold} /><input aria-label="Threshold value from 0 to 1" max={1} min={0} onChange={(event) => setThreshold(Number(event.target.value))} step={0.01} type="number" value={threshold.toFixed(2)} /></label>
      <p className="threshold-help">Threshold uses the backend’s 0.00–1.00 sigmoid scale. If settings do not provide a value, the UI falls back to 0.30, a `bge-reranker-v2-m3` reranker score.</p>
      <label className="settings-toggle"><input checked={memoryEnabled ?? false} disabled={memoryEnabled === undefined} onChange={(event) => setMemoryEnabled(event.target.checked)} type="checkbox" /><span><strong>Conversation memory</strong><small>{memoryEnabled === undefined ? "Not returned by project settings." : "Pass the project memory preference to the query API."}</small></span></label>
      <label className="settings-field"><span>Memory turns</span>{memoryTurns === undefined ? <span role="status">Not returned by project settings.</span> : <input disabled={!memoryEnabled} max={20} min={1} onChange={(event) => setMemoryTurns(Number(event.target.value))} type="number" value={memoryTurns} />}</label>
      {error ? <p className="settings-alert" role="alert">{error}</p> : null}{saved ? <p className="settings-success" role="status"><Check size={14} />Settings saved.</p> : null}
      <button className="primary-button" disabled={busy} type="submit"><Save size={14} />Save advanced settings</button>
    </form>}
  </section>;
}

import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, MailPlus, Shield, Trash2, UserRoundCog } from "lucide-react";
import type { AssignableMemberRole, MemberRecord, MemberRole } from "../../lib/apiClient";
import type { WorkspaceGateway } from "../../lib/authGateway";
import { canManageTenantSettings } from "../../lib/permissions";

const roles: AssignableMemberRole[] = ["admin", "manager", "employee", "viewer"];

export function MemberSettingsPanel({ gateway, tenantId, role }: { gateway: WorkspaceGateway; tenantId: string; role: MemberRole }) {
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<AssignableMemberRole>("employee");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const canManage = canManageTenantSettings(role);
  const refresh = useCallback(async () => {
    setLoading(true);
    try { setMembers((await gateway.listMembers(tenantId)).members); } catch (cause) { setError(cause instanceof Error ? cause.message : "Members could not be loaded."); }
    finally { setLoading(false); }
  }, [gateway, tenantId]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try { await gateway.inviteMember(tenantId, email.trim(), inviteRole); setEmail(""); setNotice("Member invited."); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Member could not be invited."); }
    finally { setBusy(false); }
  }
  async function changeRole(member: MemberRecord, nextRole: AssignableMemberRole) {
    setBusy(true); setError("");
    try { const updated = await gateway.updateMemberRole(tenantId, member.email, nextRole); setMembers((current) => current.map((item) => item.email === updated.email ? updated : item)); setNotice("Member role updated."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Member role could not be changed."); }
    finally { setBusy(false); }
  }
  async function remove(member: MemberRecord) {
    if (member.role === "owner" || !window.confirm(`Remove ${member.email} from this tenant?`)) return;
    setBusy(true); setError("");
    try { await gateway.removeMember(tenantId, member.email); setMembers((current) => current.filter((item) => item.email !== member.email)); setNotice("Member removed."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Member could not be removed."); }
    finally { setBusy(false); }
  }

  return <section className="settings-panel" aria-labelledby="members-title">
    <header className="settings-panel-header"><div><p className="settings-eyebrow">Tenant access</p><h2 id="members-title">Members</h2><p>Roles shown here mirror the backend membership records.</p></div><span className="settings-icon"><UserRoundCog size={17} /></span></header>
    {!canManage ? <div className="readonly-notice"><Shield size={16} />Your {role} role can view members. Only Owners and Admins can invite, change roles, or remove members.</div> : <form className="member-invite-form" onSubmit={(event) => void invite(event)}>
      <label className="settings-field grow"><span>Invite by email</span><input autoComplete="email" onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" required type="email" value={email} /></label>
      <label className="settings-field"><span>Role</span><select onChange={(event) => setInviteRole(event.target.value as AssignableMemberRole)} value={inviteRole}>{roles.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <button className="primary-button" disabled={busy || !email.trim()} type="submit"><MailPlus size={14} />Invite member</button>
    </form>}
    {error ? <p className="settings-alert" role="alert">{error}</p> : null}{notice ? <p className="settings-success" role="status">{notice}</p> : null}
    <div className="member-table-wrap"><table className="member-table"><thead><tr><th>Member</th><th>Role</th><th>Joined</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
      {members.map((member) => <tr key={member.email}><th scope="row"><span>{member.email}</span>{!member.user_id ? <small>Pending invite</small> : null}</th><td><span className={`member-role-badge role-${member.role}`}><span />{member.role}</span></td><td>{member.created_at ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(member.created_at)) : "—"}</td><td className="member-actions">{canManage && member.role !== "owner" ? <><label className="sr-only" htmlFor={`role-${member.email}`}>Change role for {member.email}</label><select aria-label={`Change role for ${member.email}`} disabled={busy} id={`role-${member.email}`} onChange={(event) => void changeRole(member, event.target.value as AssignableMemberRole)} value={member.role}>{roles.map((item) => <option key={item} value={item}>{item}</option>)}</select><button aria-label={`Remove ${member.email}`} className="icon-button" disabled={busy} onClick={() => void remove(member)} type="button"><Trash2 size={14} /></button></> : member.role === "owner" ? <span className="owner-readonly">Owner · fixed</span> : null}</td></tr>)}
      {members.length === 0 ? <tr><td colSpan={4} className="settings-empty">{loading ? <><LoaderCircle className="animate-spin" size={14} />Loading member records…</> : "No tenant members were returned."}</td></tr> : null}
    </tbody></table></div>
  </section>;
}
